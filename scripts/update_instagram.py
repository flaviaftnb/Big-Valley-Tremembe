"""
Script de sincronização diária do feed do Instagram do Big Valley Flag Football.
Executado automaticamente pelo GitHub Actions todos os dias às 07:00 (Horário de Brasília / UTC-3).

Estratégias suportadas (em ordem de prioridade):
1. BEHOLD_FEED_URL (secret): Feed JSON oficial via Behold.so (plano gratuito, 100% confiável).
2. INSTAGRAM_TOKEN (secret): Instagram Graph API oficial.
3. Instaloader (público): Busca os posts públicos de @bigvalleytremembe.
4. Página pública/embed do Instagram: Extrai posts públicos embutidos no HTML/JSON.

Segurança contra corrupção:
- Nunca sobrescreve posts.json nem as imagens existentes se nenhuma fonte retornar posts válidos.
"""

import html
import json
import os
import re
import sys
import urllib.parse

import requests

INSTAGRAM_USERNAME = "bigvalleytremembe"
MAX_POSTS = 4

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INSTA_DIR = os.path.join(BASE_DIR, "assets", "instagram")
POSTS_JSON = os.path.join(INSTA_DIR, "posts.json")
INDEX_HTML = os.path.join(BASE_DIR, "index.html")

os.makedirs(INSTA_DIR, exist_ok=True)

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
}


def clean_caption(text):
    if not text:
        return "Tremembé Big Valley - Carcará do Vale"
    single_line = " ".join(str(text).split())
    return single_line[:140]


def fetch_via_behold(feed_url):
    print("Tentando buscar posts via Behold.so JSON Feed...")
    resp = requests.get(feed_url, headers=DEFAULT_HEADERS, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    raw_posts = data.get("posts", data) if isinstance(data, dict) else data
    if not isinstance(raw_posts, list):
        return []

    posts = []
    for item in raw_posts[:MAX_POSTS]:
        sizes = item.get("sizes") or {}
        img_url = (
            (sizes.get("medium") or {}).get("mediaUrl")
            or (sizes.get("large") or {}).get("mediaUrl")
            or item.get("thumbnailUrl")
            or item.get("mediaUrl")
        )
        if not img_url:
            continue
        posts.append({
            "id": str(item.get("id") or item.get("shortcode") or len(posts) + 1),
            "permalink": item.get("permalink") or f"https://www.instagram.com/{INSTAGRAM_USERNAME}/",
            "caption": clean_caption(item.get("caption") or item.get("prunedCaption")),
            "image_url": img_url,
        })
    return posts


def fetch_via_graph_api(token):
    print("Tentando buscar posts via Instagram Graph API Token...")
    url = (
        "https://graph.instagram.com/me/media"
        f"?fields=id,caption,media_type,media_url,permalink,thumbnail_url,timestamp"
        f"&access_token={urllib.parse.quote(token)}&limit={MAX_POSTS}"
    )
    resp = requests.get(url, headers=DEFAULT_HEADERS, timeout=20)
    resp.raise_for_status()
    data = resp.json()

    posts = []
    for item in data.get("data", [])[:MAX_POSTS]:
        img_url = item.get("thumbnail_url") or item.get("media_url")
        if not img_url:
            continue
        posts.append({
            "id": str(item.get("id")),
            "permalink": item.get("permalink") or f"https://www.instagram.com/{INSTAGRAM_USERNAME}/",
            "caption": clean_caption(item.get("caption")),
            "image_url": img_url,
        })
    return posts


def fetch_via_instaloader():
    print(f"Tentando buscar posts públicos via Instaloader (@{INSTAGRAM_USERNAME})...")
    import instaloader

    loader = instaloader.Instaloader(
        download_pictures=False,
        download_videos=False,
        download_video_thumbnails=False,
        download_geotags=False,
        download_comments=False,
        save_metadata=False,
        quiet=True,
    )
    profile = instaloader.Profile.from_username(loader.context, INSTAGRAM_USERNAME)
    posts = []
    for post in profile.get_posts():
        kind = "reel" if post.is_video else "p"
        posts.append({
            "id": post.shortcode,
            "permalink": f"https://www.instagram.com/{INSTAGRAM_USERNAME}/{kind}/{post.shortcode}/",
            "caption": clean_caption(post.caption),
            "image_url": post.url,
        })
        if len(posts) >= MAX_POSTS:
            break
    return posts


def fetch_via_public_embed():
    print(f"Tentando buscar posts públicos via página embed (@{INSTAGRAM_USERNAME})...")
    url = f"https://www.instagram.com/{INSTAGRAM_USERNAME}/embed/"
    resp = requests.get(url, headers=DEFAULT_HEADERS, timeout=20)
    resp.raise_for_status()
    body = resp.text

    # Tenta encontrar blocos edge_owner_to_timeline_media / shortcode + display_url no HTML/JS do embed
    posts = []
    seen = set()

    # Padrão 1: objetos JSON com shortcode e display_url/thumbnail_src
    matches = re.finditer(
        r'"shortcode"\s*:\s*"([A-Za-z0-9_-]+)".{0,1500}?"(?:display_url|thumbnail_src)"\s*:\s*"([^"]+)"',
        body,
        re.DOTALL,
    )
    for m in matches:
        code = m.group(1)
        if code in seen:
            continue
        seen.add(code)
        raw_url = m.group(2).encode("utf-8").decode("unicode_escape").replace("\\/", "/")
        posts.append({
            "id": code,
            "permalink": f"https://www.instagram.com/p/{code}/",
            "caption": "Tremembé Big Valley - Carcará do Vale",
            "image_url": raw_url,
        })
        if len(posts) >= MAX_POSTS:
            break

    return posts


def is_valid_image_bytes(content):
    if not content or len(content) < 1000:
        return False
    # JPEG, PNG, WEBP, GIF magic bytes
    return (
        content.startswith(b"\xff\xd8\xff")
        or content.startswith(b"\x89PNG\r\n\x1a\n")
        or (content[:4] == b"RIFF" and content[8:12] == b"WEBP")
        or content.startswith(b"GIF8")
    )


def update_index_html(saved_posts):
    if not os.path.exists(INDEX_HTML):
        return
    with open(INDEX_HTML, "r", encoding="utf-8") as f:
        content = f.read()

    start_marker = "<!-- INSTA_FEED_START -->"
    end_marker = "<!-- INSTA_FEED_END -->"
    if start_marker not in content or end_marker not in content:
        return

    cards = []
    for idx, p in enumerate(saved_posts[:MAX_POSTS], start=1):
        permalink = html.escape(p["permalink"], quote=True)
        caption = html.escape(p["caption"], quote=True)
        ver = urllib.parse.quote(str(p["id"]), safe="")
        img_src = f'{html.escape(p["image"], quote=True)}?v={ver}'
        cards.append(f"""          <!-- Post {idx} -->
          <article class="insta-post-card">
            <a href="{permalink}" target="_blank" rel="noopener noreferrer" class="insta-card-link" aria-label="Ver Post {idx} no Instagram">
              <img src="{img_src}" alt="{caption}" class="insta-post-img" loading="lazy">
              <div class="insta-img-overlay">
                <svg class="insta-card-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                </svg>
                <span class="insta-view-label">Ver no Instagram →</span>
              </div>
            </a>
          </article>""")

    new_block = start_marker + "\n" + "\n\n".join(cards) + "\n          " + end_marker
    pattern = re.compile(
        re.escape(start_marker) + r".*?" + re.escape(end_marker),
        re.DOTALL,
    )
    updated = pattern.sub(new_block, content, count=1)
    if updated != content:
        with open(INDEX_HTML, "w", encoding="utf-8") as f:
            f.write(updated)
        print("index.html atualizado com os posts mais recentes.")


def download_and_save(posts):
    downloaded = []
    for idx, p in enumerate(posts[:MAX_POSTS], start=1):
        img_url = p.get("image_url")
        if not img_url:
            continue
        try:
            resp = requests.get(img_url, headers=DEFAULT_HEADERS, timeout=20)
            resp.raise_for_status()
            if not is_valid_image_bytes(resp.content):
                print(f"Aviso: conteúdo inválido para imagem {idx} ({len(resp.content)} bytes).")
                continue
            downloaded.append((idx, p, resp.content))
        except Exception as e:
            print(f"Aviso ao baixar imagem {idx}: {e}")

    if not downloaded:
        print("ERRO: Nenhuma imagem válida foi baixada. Mantendo posts existentes intactos.")
        return False

    saved_posts = []
    for new_idx, (_, p, img_bytes) in enumerate(downloaded, start=1):
        filename = f"post_{new_idx}.jpg"
        filepath = os.path.join(INSTA_DIR, filename)
        rel_path = f"assets/instagram/{filename}"
        with open(filepath, "wb") as f_img:
            f_img.write(img_bytes)
        print(f"Foto salva com sucesso: {filename} ({len(img_bytes)} bytes)")
        saved_posts.append({
            "id": p["id"],
            "permalink": p["permalink"],
            "image": rel_path,
            "caption": p["caption"],
        })

    with open(POSTS_JSON, "w", encoding="utf-8") as f:
        json.dump(saved_posts, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"Feed JSON atualizado com sucesso ({len(saved_posts)} posts) em: {POSTS_JSON}")

    update_index_html(saved_posts)
    return True


def main():
    strategies = []

    behold_url = (os.environ.get("BEHOLD_FEED_URL") or "").strip()
    if behold_url:
        strategies.append(("Behold.so", lambda: fetch_via_behold(behold_url)))

    token = (os.environ.get("INSTAGRAM_TOKEN") or "").strip()
    if token:
        strategies.append(("Instagram Graph API", lambda: fetch_via_graph_api(token)))

    strategies.append(("Instaloader", fetch_via_instaloader))
    strategies.append(("Embed Público", fetch_via_public_embed))

    posts = []
    for name, fn in strategies:
        try:
            posts = fn()
            if posts:
                print(f"Sucesso via {name}: {len(posts)} post(s) encontrado(s).")
                break
            print(f"{name}: nenhum post retornado.")
        except Exception as e:
            print(f"Falha via {name}: {e}")

    if not posts:
        print(
            "ERRO: Não foi possível coletar posts do Instagram por nenhuma fonte.\n"
            "Os posts atuais no site foram PRESERVADOS sem alteração.\n"
            "Recomendação: configure o secret BEHOLD_FEED_URL (gratuito em https://behold.so) "
            "ou INSTAGRAM_TOKEN nas configurações do repositório GitHub."
        )
        sys.exit(1)

    ok = download_and_save(posts)
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()

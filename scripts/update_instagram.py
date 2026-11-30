"""
Script de sincronização diária do feed do Instagram do Big Valley Flag Football.
Executado automaticamente pelo GitHub Actions às 10:00 da manhã (BRT).
"""

import os
import json
import urllib.request
import urllib.error

INSTAGRAM_USERNAME = "bigvalleytremembe"
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INSTA_DIR = os.path.join(BASE_DIR, "assets", "instagram")
POSTS_JSON = os.path.join(INSTA_DIR, "posts.json")

os.makedirs(INSTA_DIR, exist_ok=True)

def fetch_via_token(token):
    print("Tentando buscar posts via Instagram Graph API Token...")
    url = f"https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,permalink,thumbnail_url,timestamp&access_token={token}&limit=4"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=15) as res:
        data = json.loads(res.read().decode("utf-8"))
        posts = []
        for item in data.get("data", [])[:4]:
            img_url = item.get("thumbnail_url") or item.get("media_url")
            posts.append({
                "id": item.get("id"),
                "permalink": item.get("permalink", f"https://www.instagram.com/{INSTAGRAM_USERNAME}/"),
                "caption": (item.get("caption") or "Tremembé Big Valley")[:120],
                "image_url": img_url
            })
        return posts

def download_and_save(posts):
    saved_posts = []
    for idx, p in enumerate(posts, start=1):
        filename = f"post_{idx}.jpg"
        filepath = os.path.join(INSTA_DIR, filename)
        rel_path = f"assets/instagram/{filename}"
        
        img_url = p.get("image_url")
        if img_url:
            try:
                req = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as resp:
                    with open(filepath, "wb") as f_img:
                        f_img.write(resp.read())
                print(f"Foto salva com sucesso: {filename}")
            except Exception as e:
                print(f"Aviso ao baixar imagem {idx}: {e}")
                
        saved_posts.append({
            "id": p.get("id", str(idx)),
            "permalink": p.get("permalink", f"https://www.instagram.com/{INSTAGRAM_USERNAME}/"),
            "image": rel_path if os.path.exists(filepath) else "",
            "caption": p.get("caption", "Tremembé Big Valley")
        })
    
    with open(POSTS_JSON, "w", encoding="utf-8") as f:
        json.dump(saved_posts, f, indent=2, ensure_ascii=False)
    print(f"Feed JSON atualizado com sucesso em: {POSTS_JSON}")

def main():
    token = os.environ.get("INSTAGRAM_TOKEN")
    posts = []
    if token:
        try:
            posts = fetch_via_token(token)
        except Exception as e:
            print(f"Falha ao consultar Graph API: {e}")

    # Fallback seguro: se não tiver token ou API indisponível, mantém a estrutura limpa
    if not posts:
        print("Usando fallback de links diretos do perfil @bigvalleytremembe.")
        posts = [
            {
                "id": str(i),
                "permalink": f"https://www.instagram.com/{INSTAGRAM_USERNAME}/",
                "caption": "Tremembé Big Valley - Carcará do Vale",
                "image_url": None
            }
            for i in range(1, 5)
        ]

    download_and_save(posts)

if __name__ == "__main__":
    main()

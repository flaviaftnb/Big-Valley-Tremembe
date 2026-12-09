/* ============================================================================
   POP-UP DE CAMPANHA DA RIFA - TREMEMBÉ BIG VALLEY
   - Ativo até 20/12/2026 às 23:59:59 (horário de Brasília, UTC-3)
   - Aparece após 3 segundos TODAS as vezes que o visitante entra no site
   - Busca imagem/título atualizados da rifa ativa no Supabase (com fallback)
   ============================================================================ */

(function () {
  const CAMPAIGN_END = new Date("2026-12-20T23:59:59-03:00");
  const DELAY_MS = 3000;

  // Para automaticamente após 20/12/2026
  if (Date.now() > CAMPAIGN_END.getTime()) return;

  const FALLBACK_CAMPAIGN = {
    subtitle: "NATAL SOLIDÁRIO",
    title: "RIFA BENEFICENTE BIG VALLEY",
    banner_url: "https://cpfdhhuoiftlzdwfhlyb.supabase.co/storage/v1/object/public/raffle-media/banners/d64f39a7-302b-4ebe-bdd0-4d5b8bc6eb30.png",
    href: "natalsolidario/"
  };

  const CFG = window.BIG_VALLEY_RIFA_CONFIG || {
    SUPABASE_URL: "https://cpfdhhuoiftlzdwfhlyb.supabase.co",
    SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNwZmRoaHVvaWZ0bHpkd2ZobHliIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDY2MTksImV4cCI6MjExMjMyMjYxOX0.EETlSKljV_Dm1TK6sx5nvSSKwE4X6HThaQTasVovMGE"
  };

  function resolveRaffleHref(slug) {
    if (!slug || slug === "natalsolidario") return "natalsolidario/";
    return `rifa.html?r=${encodeURIComponent(slug)}`;
  }

  async function fetchActiveCampaign() {
    try {
      const endpoint = `${CFG.SUPABASE_URL}/rest/v1/raffles?status=eq.active&select=slug,subtitle,title,banner_url&order=created_at.desc&limit=1`;
      const res = await fetch(endpoint, {
        headers: {
          apikey: CFG.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${CFG.SUPABASE_ANON_KEY}`
        }
      });
      if (!res.ok) return FALLBACK_CAMPAIGN;
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) return FALLBACK_CAMPAIGN;
      const r = rows[0];
      return {
        subtitle: (r.subtitle || FALLBACK_CAMPAIGN.subtitle).trim(),
        title: (r.title || FALLBACK_CAMPAIGN.title).trim(),
        banner_url: r.banner_url || FALLBACK_CAMPAIGN.banner_url,
        href: resolveRaffleHref(r.slug)
      };
    } catch (_) {
      return FALLBACK_CAMPAIGN;
    }
  }

  function createPopup(data) {
    const backdrop = document.createElement("div");
    backdrop.className = "bv-campaign-backdrop";
    backdrop.id = "bvCampaignPopup";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "bvCampaignPopupTitle");

    const modal = document.createElement("div");
    modal.className = "bv-campaign-modal";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "bv-campaign-close";
    closeBtn.setAttribute("aria-label", "Fechar aviso da campanha");
    closeBtn.innerHTML = "&times;";

    const mediaLink = document.createElement("a");
    mediaLink.href = data.href;
    mediaLink.className = "bv-campaign-media-link";
    mediaLink.setAttribute("aria-label", `${data.title} - Ir para a rifa`);

    const img = document.createElement("img");
    img.src = data.banner_url;
    img.alt = data.title;
    img.className = "bv-campaign-img";
    mediaLink.appendChild(img);

    const body = document.createElement("div");
    body.className = "bv-campaign-body";

    if (data.subtitle) {
      const eyebrow = document.createElement("span");
      eyebrow.className = "bv-campaign-eyebrow";
      eyebrow.textContent = data.subtitle;
      body.appendChild(eyebrow);
    }

    const title = document.createElement("h2");
    title.className = "bv-campaign-title";
    title.id = "bvCampaignPopupTitle";
    title.textContent = data.title;
    body.appendChild(title);

    const cta = document.createElement("a");
    cta.href = data.href;
    cta.className = "bv-campaign-cta";
    cta.innerHTML = `<span>PARTICIPAR DA RIFA</span><span aria-hidden="true">&rarr;</span>`;
    body.appendChild(cta);

    modal.appendChild(closeBtn);
    modal.appendChild(mediaLink);
    modal.appendChild(body);
    backdrop.appendChild(modal);

    function closePopup() {
      backdrop.classList.remove("is-open");
      document.body.style.overflow = "";
      window.setTimeout(() => {
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      }, 300);
      document.removeEventListener("keydown", onEsc);
    }

    function onEsc(e) {
      if (e.key === "Escape") closePopup();
    }

    closeBtn.addEventListener("click", closePopup);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closePopup();
    });
    document.addEventListener("keydown", onEsc);

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        backdrop.classList.add("is-open");
        document.body.style.overflow = "hidden";
      });
    });
  }

  // Inicia o carregamento já na entrada e exibe exatamente após 3 segundos
  const campaignPromise = fetchActiveCampaign();
  window.setTimeout(async () => {
    const data = await campaignPromise;
    createPopup(data);
  }, DELAY_MS);
})();

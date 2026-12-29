/* ============================================================================
   MENU LISTA SUSPENSA DE PAINÉIS - TREMEMBÉ BIG VALLEY
   Controla a lista suspensa "Painéis ▾" nos painéis internos e no rodapé do site
   ============================================================================ */

(function () {
  function closeAllDropdowns(except) {
    document.querySelectorAll(".bv-dropdown.open, .footer-panels-dropdown.open").forEach((el) => {
      if (el !== except) {
        el.classList.remove("open");
        const btn = el.querySelector("[aria-expanded]");
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
    });
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-bv-dropdown-trigger]");
    if (trigger) {
      e.preventDefault();
      e.stopPropagation();
      const box = trigger.closest(".bv-dropdown, .footer-panels-dropdown");
      if (!box) return;
      const willOpen = !box.classList.contains("open");
      closeAllDropdowns(box);
      box.classList.toggle("open", willOpen);
      trigger.setAttribute("aria-expanded", String(willOpen));
      return;
    }

    // Fecha ao clicar em um item interno de ação (ex.: trocar módulo no admin)
    if (e.target.closest(".bv-dropdown-item")) {
      closeAllDropdowns(null);
      return;
    }

    // Fecha ao clicar fora
    if (!e.target.closest(".bv-dropdown, .footer-panels-dropdown")) {
      closeAllDropdowns(null);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllDropdowns(null);
  });

  // Helper para atualizar o texto do botão da lista suspensa no Admin
  window.setBvDropdownLabel = function setBvDropdownLabel(triggerId, text) {
    const el = document.getElementById(triggerId);
    if (el) el.textContent = text;
  };
})();

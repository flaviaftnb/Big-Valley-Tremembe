/* ============================================================================
   CONTROLADOR DA PÁGINA PÚBLICA DE RIFAS & PERFIL DO CLIENTE (rifa.html)
   ============================================================================ */

(function () {
  const Store = window.RifaStore;
  const U = Store.utils;

  // Estado da tela
  const state = {
    raffles: [],
    activeRaffle: null,
    occupiedMap: new Map(), // number -> { status, order_id }
    selected: new Set(),
    filter: "all",
    receiptFile: null,
    lastCustomerCreds: null
  };

  // Elementos
  const $ = (id) => document.getElementById(id);

  // Header mobile toggle
  const toggle = $("mobileToggle");
  const nav = $("headerNav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      toggle.classList.toggle("active");
      nav.classList.toggle("active");
    });
  }

  // Banner de modo demo
  if (!Store.isSupabase) {
    $("demoBanner").classList.remove("rf-hidden");
  }

  /* ---------------- Troca de Abas ---------------- */
  function switchTab(tab) {
    const isBuy = tab === "buy";
    $("tabBuyBtn").classList.toggle("active", isBuy);
    $("tabProfileBtn").classList.toggle("active", !isBuy);
    $("tabBuyBtn").setAttribute("aria-selected", String(isBuy));
    $("tabProfileBtn").setAttribute("aria-selected", String(!isBuy));
    $("viewBuy").classList.toggle("rf-hidden", !isBuy);
    $("viewProfile").classList.toggle("rf-hidden", isBuy);

    if (!isBuy) {
      $("checkoutBar").classList.remove("visible");
      tryAutoLoadCustomer();
    } else {
      updateCheckoutBar();
    }
  }

  $("tabBuyBtn").addEventListener("click", () => switchTab("buy"));
  $("tabProfileBtn").addEventListener("click", () => switchTab("profile"));

  /* ---------------- Carregamento de Rifas ---------------- */
  async function init() {
    try {
      state.raffles = await Store.listRaffles(false);
      if (state.raffles.length === 0) {
        $("raffleTitle").textContent = "Nenhuma rifa disponível no momento";
        $("rafflePrize").textContent = "Acompanhe nosso Instagram para novidades!";
        $("raffleDesc").textContent = "";
        $("numbersGrid").innerHTML = `<div class="rf-empty" style="grid-column:1/-1;">Em breve uma nova rifa do Tremembé Big Valley estará aberta aqui.</div>`;
        return;
      }

      // Verifica parâmetro ?r=<slug-ou-id> ou window.RIFA_INITIAL_SLUG (rotas curtas como /natalsolidario)
      const params = new URLSearchParams(window.location.search);
      const paramR = (params.get("r") || window.RIFA_INITIAL_SLUG || "").trim().toLowerCase();
      let chosen = paramR
        ? state.raffles.find(r => (r.slug || "").toLowerCase() === paramR || r.id === paramR)
        : state.raffles.find(r => r.status === "active") || state.raffles[0];
      if (!chosen) chosen = state.raffles.find(r => r.status === "active") || state.raffles[0];

      renderRaffleSwitcher(chosen.id);
      await selectRaffle(chosen);

      if (params.get("aba") === "perfil") {
        switchTab("profile");
      }
    } catch (err) {
      $("raffleTitle").textContent = "Erro ao carregar rifa";
      $("raffleDesc").textContent = err.message || "Tente atualizar a página.";
    }
  }

  function renderRaffleSwitcher(activeId) {
    const wrap = $("raffleSwitcher");
    if (state.raffles.length <= 1) {
      wrap.classList.add("rf-hidden");
      return;
    }
    wrap.classList.remove("rf-hidden");
    wrap.innerHTML = state.raffles
      .map(r => {
        const isAct = r.id === activeId;
        const badge = r.status === "closed" ? " (Encerrada)" : "";
        return `<button type="button" class="rf-raffle-pill ${isAct ? "active" : ""}" data-raffle-id="${U.escapeHTML(r.id)}">${U.escapeHTML(r.title)}${badge}</button>`;
      })
      .join("");

    wrap.querySelectorAll(".rf-raffle-pill").forEach(btn => {
      btn.addEventListener("click", async () => {
        const target = state.raffles.find(r => r.id === btn.dataset.raffleId);
        if (target) {
          renderRaffleSwitcher(target.id);
          await selectRaffle(target);
        }
      });
    });
  }

  async function selectRaffle(raffle) {
    state.activeRaffle = raffle;
    state.selected.clear();
    updateCheckoutBar();

    // Recolhe a cartela inicialmente até o clique em "PARTICIPAR DESSA RIFA"
    const boardSection = $("raffleBoardSection");
    if (boardSection) boardSection.classList.add("rf-hidden");

    // Preenche Banner 1x1 à esquerda
    const bannerWrap = $("raffleBannerWrap");
    if (raffle.banner_url) {
      bannerWrap.classList.add("is-zoomable");
      bannerWrap.innerHTML = `<img src="${U.escapeHTML(raffle.banner_url)}" alt="${U.escapeHTML(raffle.title)}" class="rf-campaign-banner-img">`;
      bannerWrap.onclick = () => openReceiptModal(raffle.banner_url, raffle.title, raffle.subtitle || "");
    } else {
      const assetBase = window.RIFA_ASSET_BASE || "";
      bannerWrap.classList.remove("is-zoomable");
      bannerWrap.onclick = null;
      bannerWrap.innerHTML = `
        <div class="rf-banner-placeholder">
          <img src="${assetBase}assets/Logotipo.png" alt="Escudo Tremembé Big Valley" class="rf-banner-fallback-logo">
          <span class="rf-banner-fallback-tag">#CarcaráDoVale</span>
        </div>
      `;
    }

    // Preenche card de informações à direita
    const isClosed = raffle.status !== "active";
    const statusBadge = $("raffleStatusBadge");
    statusBadge.textContent = isClosed ? "Rifa Encerrada" : "Rifa Ativa";
    statusBadge.className = "rf-status-badge " + (isClosed ? "rf-status-badge--closed" : "rf-status-badge--active");

    const subtitleEl = $("raffleSubtitle");
    if (raffle.subtitle) {
      subtitleEl.textContent = raffle.subtitle;
      subtitleEl.classList.remove("rf-hidden");
    } else {
      subtitleEl.textContent = "";
      subtitleEl.classList.add("rf-hidden");
    }

    $("raffleTitle").textContent = raffle.title;
    $("raffleDesc").textContent = raffle.description || "";
    $("rafflePrice").textContent = `${U.formatMoney(raffle.price_per_number)} / número`;

    // Prêmios estruturados com miniatura clicável para expandir
    const prizeEl = $("rafflePrize");
    const prizesList = Store.getPrizesList(raffle);
    if (prizesList.length > 0) {
      const cardsHtml = prizesList.map((p, idx) => {
        const hasImg = Boolean(p.image_url);
        const thumbHtml = hasImg
          ? `<img src="${U.escapeHTML(p.image_url)}" alt="${U.escapeHTML(p.place + " - " + p.name)}" loading="lazy">`
          : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>`;
        const zoomHint = hasImg ? `<span class="rf-prize-zoom-hint">Ampliar ↗</span>` : "";
        return `
          <div class="rf-prize-item ${hasImg ? "is-clickable" : ""}" data-prize-idx="${idx}" ${hasImg ? 'role="button" tabindex="0"' : ""}>
            <div class="rf-prize-thumb">${thumbHtml}</div>
            <div class="rf-prize-info">
              <span class="rf-prize-place">${U.escapeHTML(p.place)}</span>
              <span class="rf-prize-name">${U.escapeHTML(p.name)}</span>
            </div>
            ${zoomHint}
          </div>
        `;
      }).join("");

      prizeEl.innerHTML = `<span class="rf-prize-heading">Prêmios</span><div class="rf-prize-cards">${cardsHtml}</div>`;
      prizeEl.classList.remove("rf-hidden");

      prizeEl.querySelectorAll(".rf-prize-item.is-clickable").forEach(el => {
        const idx = Number(el.dataset.prizeIdx);
        const item = prizesList[idx];
        const openPrize = () => openReceiptModal(item.image_url, item.place, item.name);
        el.addEventListener("click", openPrize);
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPrize();
          }
        });
      });
    } else {
      prizeEl.innerHTML = "";
      prizeEl.classList.add("rf-hidden");
    }

    const drawInfo = raffle.draw_date ? ` • Sorteio: ${U.formatDateBR(raffle.draw_date)}` : "";
    $("raffleMeta").textContent = `Cartela de 01 a ${raffle.total_numbers}${drawInfo}`;

    // Botão PARTICIPAR DESSA RIFA
    const partBtn = $("btnParticipateRaffle");
    if (partBtn) {
      partBtn.innerHTML = isClosed
        ? `<span>VER CARTELA DESTA RIFA</span><span aria-hidden="true">→</span>`
        : `<span>PARTICIPAR DESSA RIFA</span><span aria-hidden="true">→</span>`;
    }

    // Banner de ganhadores / números sorteados (somente leitura na página pública)
    const winnerBanner = $("raffleWinnerBanner");
    const drawnList = Store.getDrawnNumbers(raffle);
    if (drawnList.length > 0) {
      winnerBanner.classList.remove("rf-hidden");
      winnerBanner.innerHTML = drawnList.map(item => `
        <div style="display:flex;align-items:center;gap:0.85rem;margin-right:1.25rem;">
          <span class="rf-winner-num">${U.padNum(item.number, raffle.total_numbers)}</span>
          <div>
            <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.14em;color:var(--rf-gold);font-weight:800;">${U.escapeHTML(item.label || "Número Sorteado")}</div>
            <div style="font-size:1.05rem;font-weight:700;color:#fff;">${U.escapeHTML(item.buyer_name || "Ganhador(a) oficial")}</div>
          </div>
        </div>
      `).join("");
    } else {
      winnerBanner.classList.add("rf-hidden");
      winnerBanner.innerHTML = "";
    }

    await refreshBoard();
  }

  // Abre a cartela de números ao clicar em "PARTICIPAR DESSA RIFA"
  function openRaffleBoard() {
    const boardSection = $("raffleBoardSection");
    if (!boardSection) return;
    boardSection.classList.remove("rf-hidden");
    boardSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const participateBtn = $("btnParticipateRaffle");
  if (participateBtn) {
    participateBtn.addEventListener("click", openRaffleBoard);
  }

  async function refreshBoard() {
    if (!state.activeRaffle) return;
    const grid = $("numbersGrid");
    grid.innerHTML = `<div class="rf-empty" style="grid-column:1/-1;">Carregando cartela...</div>`;

    const occupied = await Store.getOccupiedNumbers(state.activeRaffle.id);
    state.occupiedMap.clear();
    occupied.forEach(item => {
      state.occupiedMap.set(Number(item.number), item);
      state.selected.delete(Number(item.number));
    });

    renderBoard();
    updateCheckoutBar();
  }

  function renderBoard() {
    const r = state.activeRaffle;
    if (!r) return;
    const total = Number(r.total_numbers) || 100;
    const isClosed = r.status !== "active";

    let paidCount = 0;
    let pendingCount = 0;
    state.occupiedMap.forEach(v => {
      if (v.status === "paid") paidCount++;
      else pendingCount++;
    });
    const usedCount = paidCount + pendingCount;
    const freeCount = Math.max(0, total - usedCount);
    const pct = Math.round((usedCount / total) * 100);

    $("countFree").textContent = freeCount;
    $("countPending").textContent = pendingCount;
    $("countPaid").textContent = paidCount;
    $("progressText").textContent = `${usedCount} de ${total} números reservados (${paidCount} confirmados)`;
    $("progressPct").textContent = `${pct}%`;
    $("progressFill").style.width = `${pct}%`;

    const frag = document.createDocumentFragment();
    for (let n = 1; n <= total; n++) {
      const occ = state.occupiedMap.get(n);
      const isSelected = state.selected.has(n);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rf-num-btn";
      btn.dataset.num = String(n);

      let subLabel = "";
      if (occ) {
        btn.disabled = true;
        if (occ.status === "paid") {
          btn.classList.add("is-paid");
          subLabel = "Pago";
        } else {
          btn.classList.add("is-pending");
          subLabel = "Reserv.";
        }
        if (state.filter === "free") btn.classList.add("is-hidden");
      } else {
        if (isClosed) btn.disabled = true;
        if (isSelected) btn.classList.add("is-selected");
      }

      btn.innerHTML = `<span>${U.padNum(n, total)}</span>${subLabel ? `<span class="rf-num-sub">${subLabel}</span>` : ""}`;

      if (!occ && !isClosed) {
        btn.addEventListener("click", () => toggleNumber(n, btn));
      }
      frag.appendChild(btn);
    }

    const grid = $("numbersGrid");
    grid.innerHTML = "";
    grid.appendChild(frag);
  }

  function toggleNumber(n, btnEl) {
    if (state.selected.has(n)) {
      state.selected.delete(n);
      btnEl.classList.remove("is-selected");
    } else {
      state.selected.add(n);
      btnEl.classList.add("is-selected");
    }
    updateCheckoutBar();
  }

  function updateCheckoutBar() {
    const bar = $("checkoutBar");
    const r = state.activeRaffle;
    if (!r || state.selected.size === 0 || $("viewBuy").classList.contains("rf-hidden")) {
      bar.classList.remove("visible");
      return;
    }
    const nums = [...state.selected].sort((a, b) => a - b);
    const totalVal = nums.length * Number(r.price_per_number);
    const preview = nums.slice(0, 8).map(n => U.padNum(n, r.total_numbers)).join(", ") + (nums.length > 8 ? ` +${nums.length - 8}` : "");

    $("checkoutCountText").innerHTML = `<strong>${nums.length} ${nums.length === 1 ? "número" : "números"}</strong> selecionado(s): ${preview}`;
    $("checkoutTotalText").textContent = U.formatMoney(totalVal);
    bar.classList.add("visible");
  }

  // Filtros e botões da barra de ferramentas
  document.querySelectorAll(".rf-filter-btn[data-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".rf-filter-btn[data-filter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.filter = btn.dataset.filter;
      renderBoard();
    });
  });

  $("btnRandomNum").addEventListener("click", () => {
    const r = state.activeRaffle;
    if (!r || r.status !== "active") return;
    const freeNums = [];
    for (let n = 1; n <= r.total_numbers; n++) {
      if (!state.occupiedMap.has(n) && !state.selected.has(n)) freeNums.push(n);
    }
    if (freeNums.length === 0) return;
    const pick = freeNums[Math.floor(Math.random() * freeNums.length)];
    state.selected.add(pick);
    renderBoard();
    updateCheckoutBar();
  });

  $("btnRefreshBoard").addEventListener("click", () => refreshBoard());

  $("btnClearSelection").addEventListener("click", () => {
    state.selected.clear();
    renderBoard();
    updateCheckoutBar();
  });

  /* ---------------- Modal de Checkout & Pix ---------------- */
  function openCheckoutModal() {
    const r = state.activeRaffle;
    if (!r || state.selected.size === 0) return;
    const nums = [...state.selected].sort((a, b) => a - b);
    const totalVal = nums.length * Number(r.price_per_number);

    $("checkoutFormStep").classList.remove("rf-hidden");
    $("checkoutSuccessStep").classList.add("rf-hidden");
    showAlert("checkoutError", "");

    $("modalSelectedChips").innerHTML = nums
      .map(n => `<span class="rf-chip">${U.padNum(n, r.total_numbers)}</span>`)
      .join("");
    $("modalPixAmount").textContent = U.formatMoney(totalVal);
    $("modalPixKey").textContent = r.pix_key || "(12) 99175-7869";

    // Pré-preenche se já houver sessão do cliente
    const sess = Store.getCustomerSession();
    if (sess) {
      if (!$("buyerCpf").value) $("buyerCpf").value = U.formatCPF(sess.cpf);
      if (!$("buyerBirth").value) $("buyerBirth").value = sess.birthDate;
    }

    // Reseta o comprovante e trava o botão até anexar o print obrigatório
    resetReceiptUI();

    $("checkoutModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeCheckoutModal() {
    $("checkoutModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnOpenCheckout").addEventListener("click", openCheckoutModal);
  $("closeCheckoutModal").addEventListener("click", closeCheckoutModal);
  $("checkoutModal").addEventListener("click", (e) => {
    if (e.target === $("checkoutModal")) closeCheckoutModal();
  });

  // Máscaras e validação em tempo real de CPF e WhatsApp
  const validateBuyerCpf = U.attachLiveCPFValidation($("buyerCpf"), $("buyerCpfFeedback"));
  const validateLoginCpf = U.attachLiveCPFValidation($("loginCpf"), $("loginCpfFeedback"));
  $("buyerWhatsapp").addEventListener("input", (e) => { e.target.value = U.formatPhone(e.target.value); });

  // Copiar Chave Pix Telefone
  $("btnCopyPixPhone").addEventListener("click", async () => {
    const key = (state.activeRaffle && state.activeRaffle.pix_key) || "(12) 99175-7869";
    await copyText(key, $("btnCopyPixPhone"), "Chave Copiada!");
  });

  // Copiar Pix Copia e Cola EMV com valor exato
  $("btnCopyPixEmv").addEventListener("click", async () => {
    const r = state.activeRaffle;
    if (!r) return;
    const totalVal = state.selected.size * Number(r.price_per_number);
    const payload = U.generatePixPayload({
      pixKey: r.pix_key,
      amount: totalVal,
      merchantName: r.pix_holder || "TREMEMBE BIG VALLEY",
      txid: "RIFABV"
    });
    await copyText(payload, $("btnCopyPixEmv"), "Pix Copia e Cola Copiado!");
  });

  async function copyText(text, btn, feedback) {
    const orig = btn.textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    btn.textContent = feedback;
    setTimeout(() => { btn.textContent = orig; }, 2200);
  }

  // Upload do Comprovante (Obrigatório para liberar o botão finalizar)
  const uploadZone = $("uploadZone");
  const receiptInput = $("receiptInput");
  const receiptFeedback = $("receiptFeedback");
  const submitReceiptHint = $("submitReceiptHint");

  function syncReceiptRequirementUI() {
    const submitBtn = $("btnSubmitOrder");
    const hasFile = Boolean(state.receiptFile);
    if (submitBtn) submitBtn.disabled = !hasFile;
    if (uploadZone) {
      uploadZone.classList.toggle("is-attached", hasFile);
      if (hasFile) uploadZone.classList.remove("is-invalid");
    }
    if (submitReceiptHint) {
      submitReceiptHint.classList.toggle("is-ready", hasFile);
      submitReceiptHint.textContent = hasFile
        ? "✓ Print do comprovante anexado! Clique acima para finalizar sua reserva."
        : "Anexe o print do comprovante Pix acima para liberar a finalização.";
    }
  }

  function resetReceiptUI() {
    state.receiptFile = null;
    if (receiptInput) receiptInput.value = "";
    if ($("uploadPreview")) $("uploadPreview").classList.remove("visible");
    if ($("uploadPreviewImg")) $("uploadPreviewImg").style.display = "none";
    if ($("uploadFileName")) $("uploadFileName").textContent = "";
    if ($("uploadLabel")) $("uploadLabel").textContent = "Clique aqui para anexar o print do comprovante Pix";
    if (uploadZone) uploadZone.classList.remove("is-attached", "is-invalid");
    if (receiptFeedback) {
      receiptFeedback.classList.remove("is-valid", "is-invalid");
      receiptFeedback.textContent = "";
    }
    syncReceiptRequirementUI();
  }

  uploadZone.addEventListener("click", () => receiptInput.click());
  receiptInput.addEventListener("change", () => {
    const file = receiptInput.files && receiptInput.files[0];
    if (!file) {
      resetReceiptUI();
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      resetReceiptUI();
      if (uploadZone) uploadZone.classList.add("is-invalid");
      if (receiptFeedback) {
        receiptFeedback.classList.add("is-invalid");
        receiptFeedback.textContent = "O arquivo do comprovante deve ter no máximo 5 MB.";
      }
      showAlert("checkoutError", "O arquivo do comprovante deve ter no máximo 5 MB.");
      return;
    }
    showAlert("checkoutError", "");
    state.receiptFile = file;
    $("uploadLabel").textContent = "✓ Comprovante anexado (clique para trocar)";
    $("uploadFileName").textContent = file.name;
    $("uploadPreview").classList.add("visible");
    if (receiptFeedback) {
      receiptFeedback.classList.remove("is-invalid");
      receiptFeedback.classList.add("is-valid");
      receiptFeedback.textContent = "✓ Print do comprovante pronto para envio";
    }

    const img = $("uploadPreviewImg");
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        img.src = ev.target.result;
        img.style.display = "block";
      };
      reader.readAsDataURL(file);
    } else {
      img.style.display = "none";
    }
    syncReceiptRequirementUI();
  });

  // Submeter Compra
  $("checkoutForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    showAlert("checkoutError", "");
    const btn = $("btnSubmitOrder");
    const origHTML = btn.innerHTML;

    const r = state.activeRaffle;
    const nums = [...state.selected].sort((a, b) => a - b);
    const buyerName = $("buyerName").value.trim();
    const buyerWhatsapp = $("buyerWhatsapp").value.trim();
    const buyerCpf = $("buyerCpf").value.trim();
    const buyerBirthDate = $("buyerBirth").value;

    if (!validateBuyerCpf()) {
      showAlert("checkoutError", "CPF inválido. Verifique os dígitos informados.");
      $("buyerCpf").focus();
      return;
    }
    if (!state.receiptFile) {
      if (uploadZone) {
        uploadZone.classList.add("is-invalid");
        uploadZone.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (receiptFeedback) {
        receiptFeedback.classList.remove("is-valid");
        receiptFeedback.classList.add("is-invalid");
        receiptFeedback.textContent = "É obrigatório anexar o print do comprovante Pix para finalizar.";
      }
      showAlert("checkoutError", "É obrigatório anexar o print do comprovante Pix para finalizar a reserva.");
      return;
    }

    btn.disabled = true;
    btn.innerHTML = "<span>Enviando reserva e comprovante...</span>";

    try {
      await Store.createOrder({
        raffleId: r.id,
        buyerName,
        buyerWhatsapp,
        buyerCpf,
        buyerBirthDate,
        numbers: nums,
        receiptFile: state.receiptFile
      });

      // Salva sessão do cliente para ir direto ao perfil
      Store.saveCustomerSession(buyerCpf, buyerBirthDate);
      state.lastCustomerCreds = { cpf: U.onlyDigits(buyerCpf), birthDate: buyerBirthDate };

      // Limpa seleção e arquivo
      state.selected.clear();
      $("checkoutForm").reset();
      resetReceiptUI();

      // Exibe tela de sucesso
      $("checkoutFormStep").classList.add("rf-hidden");
      $("checkoutSuccessStep").classList.remove("rf-hidden");
      $("successNumbersChips").innerHTML = nums
        .map(n => `<span class="rf-chip">${U.padNum(n, r.total_numbers)}</span>`)
        .join("");

      await refreshBoard();
    } catch (err) {
      showAlert("checkoutError", err.message || "Não foi possível finalizar a reserva.");
      await refreshBoard();
    } finally {
      btn.innerHTML = origHTML;
      syncReceiptRequirementUI();
    }
  });

  $("btnGoToMyProfile").addEventListener("click", () => {
    closeCheckoutModal();
    switchTab("profile");
  });

  /* ---------------- Área do Cliente (Meus Números) ---------------- */
  async function tryAutoLoadCustomer() {
    const sess = Store.getCustomerSession();
    if (!sess) {
      $("customerLoginCard").classList.remove("rf-hidden");
      $("customerDashboard").classList.add("rf-hidden");
      return;
    }
    await loadCustomerProfile(sess.cpf, sess.birthDate, true);
  }

  $("customerLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    showAlert("customerLoginError", "");
    if (!validateLoginCpf()) {
      showAlert("customerLoginError", "CPF inválido. Verifique os números digitados.");
      $("loginCpf").focus();
      return;
    }
    const cpf = $("loginCpf").value;
    const birth = $("loginBirth").value;
    await loadCustomerProfile(cpf, birth, false);
  });

  async function loadCustomerProfile(cpf, birthDate, silent) {
    const btn = $("btnCustomerLogin");
    const orig = btn.innerHTML;
    if (!silent) {
      btn.disabled = true;
      btn.innerHTML = "<span>Buscando seus números...</span>";
    }
    try {
      const res = await Store.getCustomerOrders(cpf, birthDate);
      if (!res || !res.found) {
        if (!silent) {
          showAlert("customerLoginError", "Nenhuma compra encontrada com este CPF e data de nascimento. Verifique os dados informados.");
        } else {
          Store.clearCustomerSession();
          $("customerLoginCard").classList.remove("rf-hidden");
          $("customerDashboard").classList.add("rf-hidden");
        }
        return;
      }

      Store.saveCustomerSession(cpf, birthDate);
      renderCustomerDashboard(res.profile, res.orders || []);
    } catch (err) {
      if (!silent) showAlert("customerLoginError", err.message || "Erro ao consultar seus números.");
    } finally {
      if (!silent) {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }
  }

  function renderCustomerDashboard(profile, orders) {
    $("customerLoginCard").classList.add("rf-hidden");
    $("customerDashboard").classList.remove("rf-hidden");

    const initials = (profile.buyer_name || "BV")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(s => s[0].toUpperCase())
      .join("");

    let totalPaidNums = 0;
    let totalPendingNums = 0;
    orders.forEach(o => {
      const len = (o.numbers || []).length;
      if (o.status === "paid") totalPaidNums += len;
      else if (o.status === "pending") totalPendingNums += len;
    });

    $("profileAvatar").textContent = initials;
    $("profileName").textContent = profile.buyer_name;
    $("profileCpf").textContent = `CPF: ${U.maskCPF(profile.buyer_cpf)}`;
    $("profileWhatsapp").textContent = `WhatsApp: ${U.formatPhone(profile.buyer_whatsapp)}`;
    $("profileStats").textContent = `${totalPaidNums} confirmado(s) • ${totalPendingNums} aguardando`;

    const list = $("customerOrdersList");
    if (orders.length === 0) {
      list.innerHTML = `<div class="rf-empty">Você ainda não reservou nenhum número.</div>`;
      return;
    }

    list.innerHTML = orders.map(o => {
      const pillClass = o.status === "paid" ? "rf-pill--paid" : o.status === "rejected" ? "rf-pill--rejected" : "rf-pill--pending";
      const statusText = o.status === "paid" ? "Confirmado / Pago" : o.status === "rejected" ? "Recusado" : "Aguardando confirmação";
      const chipClass = o.status === "rejected" ? "rf-chip rf-chip--muted" : "rf-chip";
      const chips = (o.numbers || []).map(n => `<span class="${chipClass}">${U.padNum(n)}</span>`).join("");

      const rejectionNote = o.status === "rejected" && o.rejection_reason
        ? `<div style="margin-top:0.5rem;font-size:0.84rem;color:#FCA5A5;">Motivo: ${U.escapeHTML(o.rejection_reason)}</div>`
        : "";

      const winnerNote = o.raffle_winner_number
        ? `<div style="margin-top:0.5rem;font-size:0.85rem;color:var(--rf-gold);font-weight:700;">Número sorteado nesta rifa: ${U.padNum(o.raffle_winner_number)}</div>`
        : "";

      const receiptBtn = o.receipt_url
        ? `<button type="button" class="rf-btn-outline btn-view-receipt" data-url="${U.escapeHTML(o.receipt_url)}" style="padding:0.55rem 1rem;font-size:0.76rem;">Ver Comprovante</button>`
        : `<span style="font-size:0.8rem;color:var(--rf-muted);">Cadastro presencial / sem anexo</span>`;

      const compactPrize = o.raffle_prize
        ? String(o.raffle_prize).split(/\r?\n/).map(s => s.trim()).filter(Boolean).join(" • ")
        : "";

      return `
        <article class="rf-order-card">
          <div class="rf-order-top">
            <div>
              <h3 class="rf-order-raffle">${U.escapeHTML(o.raffle_title)}</h3>
              <div class="rf-order-date">${compactPrize ? U.escapeHTML(compactPrize) + " • " : ""}Pedido em ${U.formatDateTimeBR(o.created_at)}</div>
            </div>
            <span class="rf-pill ${pillClass}">${statusText}</span>
          </div>
          <div class="rf-number-chips">${chips}</div>
          ${rejectionNote}
          ${winnerNote}
          <div class="rf-order-footer">
            <div class="rf-order-value">Total: <strong>${U.formatMoney(o.total_amount)}</strong> (${(o.numbers || []).length} ${(o.numbers || []).length === 1 ? "número" : "números"})</div>
            ${receiptBtn}
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".btn-view-receipt").forEach(btn => {
      btn.addEventListener("click", () => openReceiptModal(btn.dataset.url));
    });
  }

  $("btnBuyMore").addEventListener("click", () => {
    switchTab("buy");
    openRaffleBoard();
  });
  $("btnCustomerLogout").addEventListener("click", () => {
    Store.clearCustomerSession();
    $("customerLoginForm").reset();
    $("customerLoginCard").classList.remove("rf-hidden");
    $("customerDashboard").classList.add("rf-hidden");
  });

  /* ---------------- Modal Visualizador de Imagem / Comprovante / Prêmio ---------------- */
  function openReceiptModal(url, title = "COMPROVANTE PIX", caption = "") {
    const titleEl = $("receiptModalTitle");
    if (titleEl) titleEl.textContent = title || "VISUALIZAR IMAGEM";

    const body = $("receiptModalBody");
    const captionHtml = caption
      ? `<p style="color:#E5E5E5;font-size:0.95rem;font-weight:600;margin:0 0 0.9rem;">${U.escapeHTML(caption)}</p>`
      : "";
    const isPdf = String(url || "").toLowerCase().includes(".pdf") || String(url || "").startsWith("data:application/pdf");
    if (isPdf) {
      body.innerHTML = `${captionHtml}<iframe src="${U.escapeHTML(url)}" style="width:100%;height:65vh;border:1px solid var(--rf-border);border-radius:10px;background:#fff;"></iframe>
        <div style="margin-top:0.85rem;"><a href="${U.escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="rf-btn-outline">Abrir PDF em nova aba</a></div>`;
    } else {
      body.innerHTML = `${captionHtml}<img src="${U.escapeHTML(url)}" alt="${U.escapeHTML(caption || title)}" class="rf-receipt-viewer-img">
        <div style="margin-top:0.85rem;"><a href="${U.escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="rf-btn-outline">Abrir imagem original</a></div>`;
    }
    $("receiptModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeReceiptModal() {
    $("receiptModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("closeReceiptModal").addEventListener("click", closeReceiptModal);
  $("receiptModal").addEventListener("click", (e) => {
    if (e.target === $("receiptModal")) closeReceiptModal();
  });

  function showAlert(id, msg) {
    const el = $(id);
    if (!el) return;
    if (!msg) {
      el.classList.remove("visible");
      el.textContent = "";
    } else {
      el.textContent = msg;
      el.classList.add("visible");
    }
  }

  init();
})();

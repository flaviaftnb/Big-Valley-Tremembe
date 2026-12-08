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

      // Verifica parâmetro ?r=<slug-ou-id>
      const params = new URLSearchParams(window.location.search);
      const paramR = params.get("r");
      let chosen = paramR
        ? state.raffles.find(r => r.slug === paramR || r.id === paramR)
        : state.raffles.find(r => r.status === "active") || state.raffles[0];
      if (!chosen) chosen = state.raffles[0];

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

    // Preenche card de informações
    const isClosed = raffle.status !== "active";
    const statusBadge = $("raffleStatusBadge");
    statusBadge.textContent = isClosed ? "Rifa Encerrada" : "Rifa Ativa";
    statusBadge.className = "rf-status-badge " + (isClosed ? "rf-status-badge--closed" : "rf-status-badge--active");

    $("raffleTitle").textContent = raffle.title;
    $("raffleDesc").textContent = raffle.description || "";

    const prizeEl = $("rafflePrize");
    if (raffle.prize) {
      const lines = String(raffle.prize).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const listItems = lines.map(line => {
        const match = line.match(/^([^:]{2,20}:)\s*(.*)$/);
        if (match) {
          return `<li><strong>${U.escapeHTML(match[1])}</strong> ${U.escapeHTML(match[2])}</li>`;
        }
        return `<li>${U.escapeHTML(line)}</li>`;
      }).join("");
      prizeEl.innerHTML = `<span class="rf-prize-heading">Prêmios</span><ul class="rf-prize-list">${listItems}</ul>`;
      prizeEl.classList.remove("rf-hidden");
    } else {
      prizeEl.innerHTML = "";
      prizeEl.classList.add("rf-hidden");
    }

    $("rafflePrice").textContent = U.formatMoney(raffle.price_per_number);

    const drawInfo = raffle.draw_date ? ` • Sorteio: ${U.formatDateBR(raffle.draw_date)}` : "";
    $("raffleMeta").textContent = `Cartela de 01 a ${raffle.total_numbers}${drawInfo} • Pix: ${raffle.pix_key}`;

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

  // Upload do Comprovante
  const uploadZone = $("uploadZone");
  const receiptInput = $("receiptInput");
  uploadZone.addEventListener("click", () => receiptInput.click());
  receiptInput.addEventListener("change", () => {
    const file = receiptInput.files && receiptInput.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showAlert("checkoutError", "O arquivo do comprovante deve ter no máximo 5 MB.");
      receiptInput.value = "";
      return;
    }
    showAlert("checkoutError", "");
    state.receiptFile = file;
    $("uploadLabel").textContent = "Comprovante selecionado (clique para trocar)";
    $("uploadFileName").textContent = file.name;
    $("uploadPreview").classList.add("visible");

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
      showAlert("checkoutError", "Por favor, anexe o comprovante do Pix para concluir a reserva.");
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
      state.receiptFile = null;
      $("checkoutForm").reset();
      $("uploadPreview").classList.remove("visible");
      $("uploadLabel").textContent = "Clique aqui para anexar o comprovante do Pix";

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
      btn.disabled = false;
      btn.innerHTML = origHTML;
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

  $("btnBuyMore").addEventListener("click", () => switchTab("buy"));
  $("btnCustomerLogout").addEventListener("click", () => {
    Store.clearCustomerSession();
    $("customerLoginForm").reset();
    $("customerLoginCard").classList.remove("rf-hidden");
    $("customerDashboard").classList.add("rf-hidden");
  });

  /* ---------------- Modal Visualizador de Comprovante ---------------- */
  function openReceiptModal(url) {
    const body = $("receiptModalBody");
    const isPdf = String(url || "").toLowerCase().includes(".pdf") || String(url || "").startsWith("data:application/pdf");
    if (isPdf) {
      body.innerHTML = `<iframe src="${U.escapeHTML(url)}" style="width:100%;height:65vh;border:1px solid var(--rf-border);border-radius:10px;background:#fff;"></iframe>
        <div style="margin-top:0.85rem;"><a href="${U.escapeHTML(url)}" target="_blank" rel="noopener noreferrer" class="rf-btn-outline">Abrir PDF em nova aba</a></div>`;
    } else {
      body.innerHTML = `<img src="${U.escapeHTML(url)}" alt="Comprovante Pix" class="rf-receipt-viewer-img">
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

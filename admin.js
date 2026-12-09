/* ============================================================================
   CONTROLADOR DO PAINEL INTERNO ADMIN - RIFAS TREMEMBÉ BIG VALLEY
   Administradoras autorizadas: flavia.ftnb@gmail.com, tremembebigvalley@gmail.com
   ============================================================================ */

(function () {
  const Store = window.RifaStore;
  const U = Store.utils;
  const $ = (id) => document.getElementById(id);

  const state = {
    admin: null,
    raffles: [],
    activeRaffle: null,
    orders: [],
    orderStatusFilter: "all",
    orderSearch: "",
    manualSelected: new Set(),
    pendingDrawnWinner: null
  };

  if (!Store.isSupabase) {
    $("adminDemoBanner").classList.remove("rf-hidden");
  }

  /* ---------------- Inicialização & Sessão ---------------- */
  async function init() {
    const sess = await Store.getAdminSession();
    if (sess) {
      await enterDashboard(sess);
    } else {
      showLoginScreen();
    }
  }

  function showLoginScreen() {
    $("adminLoginScreen").classList.remove("rf-hidden");
    $("adminDashboardScreen").classList.add("rf-hidden");
  }

  async function enterDashboard(sess) {
    state.admin = sess;
    $("loggedAdminEmail").textContent = sess.email;
    $("adminLoginScreen").classList.add("rf-hidden");
    $("adminDashboardScreen").classList.remove("rf-hidden");
    window.dispatchEvent(new CustomEvent("bv-admin-logged-in", { detail: sess }));
    await loadRafflesAndData();
  }

  // Login E-mail e Senha
  $("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAlert("adminLoginError", "");
    setAlert("adminLoginSuccess", "");
    const btn = $("btnAdminLogin");
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = "<span>Autenticando...</span>";

    try {
      const sess = await Store.adminSignIn($("adminEmail").value, $("adminPassword").value);
      await enterDashboard(sess);
    } catch (err) {
      setAlert("adminLoginError", err.message || "Falha no login.");
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  // Link Mágico
  $("btnMagicLink").addEventListener("click", async () => {
    setAlert("adminLoginError", "");
    setAlert("adminLoginSuccess", "");
    const email = $("adminEmail").value.trim();
    if (!email) {
      setAlert("adminLoginError", "Digite seu e-mail de administradora acima primeiro.");
      return;
    }
    try {
      await Store.adminSendMagicLink(email);
      setAlert("adminLoginSuccess", `Link de acesso enviado para ${email}! Verifique sua caixa de entrada e clique no link.`);
    } catch (err) {
      setAlert("adminLoginError", err.message);
    }
  });

  // Sair
  $("btnAdminLogout").addEventListener("click", async () => {
    await Store.adminSignOut();
    state.admin = null;
    $("adminLoginForm").reset();
    showLoginScreen();
  });

  /* ---------------- Carregamento de Rifas e Pedidos ---------------- */
  async function loadRafflesAndData(preferredRaffleId) {
    state.raffles = await Store.listRaffles(true);
    const sel = $("adminRaffleSelect");

    if (state.raffles.length === 0) {
      sel.innerHTML = `<option value="">Nenhuma rifa criada ainda</option>`;
      state.activeRaffle = null;
      state.orders = [];
      renderAll();
      return;
    }

    const keepId = preferredRaffleId || (state.activeRaffle && state.activeRaffle.id);
    const target = state.raffles.find(r => r.id === keepId) || state.raffles[0];
    state.activeRaffle = target;

    sel.innerHTML = state.raffles
      .map(r => {
        const tag = r.status === "active" ? "ATIVA" : r.status === "closed" ? "ENCERRADA" : "RASCUNHO";
        return `<option value="${U.escapeHTML(r.id)}" ${r.id === target.id ? "selected" : ""}>[${tag}] ${U.escapeHTML(r.title)}</option>`;
      })
      .join("");

    await reloadOrders();
  }

  async function reloadOrders() {
    if (!state.activeRaffle) return;
    state.orders = await Store.adminListOrders(state.activeRaffle.id);
    state.manualSelected.clear();
    renderAll();
  }

  $("adminRaffleSelect").addEventListener("change", async (e) => {
    const chosen = state.raffles.find(r => r.id === e.target.value);
    if (chosen) {
      state.activeRaffle = chosen;
      await reloadOrders();
    }
  });

  $("btnRefreshAdmin").addEventListener("click", () => reloadOrders());

  // Copiar link curto da rifa (ex.: /natalsolidario)
  $("btnCopyRaffleLink").addEventListener("click", async () => {
    if (!state.activeRaffle) return;
    const baseDir = window.location.href.replace(/admin\.html.*$/, "");
    const slug = state.activeRaffle.slug || "";
    const url = slug ? `${baseDir}${encodeURIComponent(slug)}` : `${baseDir}rifa.html?r=${encodeURIComponent(state.activeRaffle.id)}`;
    const btn = $("btnCopyRaffleLink");
    const orig = btn.textContent;
    try { await navigator.clipboard.writeText(url); } catch (_) {}
    btn.textContent = "Link Copiado!";
    setTimeout(() => { btn.textContent = orig; }, 2000);
  });

  /* ---------------- Renderização Geral ---------------- */
  function getOccupiedByNumber() {
    const map = new Map();
    state.orders.forEach(o => {
      if (o.status === "pending" || o.status === "paid") {
        (o.numbers || []).forEach(n => map.set(Number(n), o));
      }
    });
    return map;
  }

  function renderAll() {
    renderKpis();
    renderOrdersList();
    renderAdminMap();
    renderManualGrid();
    renderDrawSection();
    renderSellerSummary();
  }

  function renderSellerSummary() {
    const wrap = $("adminSellerSummary");
    if (!wrap) return;
    const stats = new Map();
    state.orders
      .filter(o => o.status === "paid" || o.status === "pending")
      .forEach(o => {
        const key = (o.seller_name || "").trim() || "Sem vendedor informado";
        const cur = stats.get(key) || { seller: key, paid: 0, pending: 0, revenue: 0 };
        const qty = (o.numbers || []).length;
        if (o.status === "paid") {
          cur.paid += qty;
          cur.revenue += Number(o.total_amount || 0);
        } else {
          cur.pending += qty;
        }
        stats.set(key, cur);
      });

    const rows = [...stats.values()].sort((a, b) => (b.paid + b.pending) - (a.paid + a.pending));
    if (rows.length === 0) {
      wrap.innerHTML = `<div style="font-size:0.86rem;color:var(--ad-muted);padding:0.5rem 0;">Nenhuma venda registrada nesta rifa ainda.</div>`;
      return;
    }

    wrap.innerHTML = rows.map(row => `
      <div class="ad-drawn-item">
        <div class="ad-drawn-left">
          <span class="ad-drawn-num">${row.paid + row.pending}</span>
          <div class="ad-drawn-meta">
            <span class="ad-drawn-name">${U.escapeHTML(row.seller)}</span>
            <span class="ad-drawn-label">${row.paid} pago(s) • ${row.pending} pendente(s)</span>
          </div>
        </div>
        <strong style="color:var(--ad-gold);font-size:0.95rem;white-space:nowrap;">${U.formatMoney(row.revenue)}</strong>
      </div>
    `).join("");
  }

  function renderKpis() {
    const r = state.activeRaffle;
    if (!r) return;

    let paidNums = 0, paidVal = 0, pendNums = 0, pendVal = 0, pendOrders = 0;
    state.orders.forEach(o => {
      const qty = (o.numbers || []).length;
      if (o.status === "paid") {
        paidNums += qty;
        paidVal += Number(o.total_amount || 0);
      } else if (o.status === "pending") {
        pendNums += qty;
        pendVal += Number(o.total_amount || 0);
        pendOrders++;
      }
    });

    const total = Number(r.total_numbers) || 100;
    const free = Math.max(0, total - paidNums - pendNums);
    const pct = Math.round(((paidNums + pendNums) / total) * 100);

    $("kpiRevenue").textContent = U.formatMoney(paidVal);
    $("kpiPaidCount").textContent = `${paidNums} número(s) confirmado(s)`;
    $("kpiPendingValue").textContent = U.formatMoney(pendVal);
    $("kpiPendingCount").textContent = `${pendOrders} pedido(s) • ${pendNums} número(s)`;
    $("kpiFreeCount").textContent = free;
    $("kpiTotalNumbers").textContent = `de ${total} números`;
    $("kpiProgressPct").textContent = `${pct}%`;
    $("kpiRaffleMeta").textContent = `${U.formatMoney(r.price_per_number)} / número • Pix: ${r.pix_key}`;

    const badge = $("pendingTabBadge");
    if (pendOrders > 0) {
      badge.textContent = pendOrders;
      badge.classList.remove("rf-hidden");
    } else {
      badge.classList.add("rf-hidden");
    }
  }

  /* ---------------- Aba 1: Pedidos & Comprovantes ---------------- */
  function renderOrdersList() {
    const list = $("adminOrdersList");
    const q = state.orderSearch.trim().toLowerCase();

    const filtered = state.orders.filter(o => {
      if (state.orderStatusFilter !== "all" && o.status !== state.orderStatusFilter) return false;
      if (!q) return true;
      const hay = [
        o.buyer_name,
        o.buyer_whatsapp,
        o.buyer_cpf,
        o.seller_name || "",
        (o.numbers || []).map(n => U.padNum(n)).join(" ")
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhum pedido encontrado neste filtro.</div>`;
      return;
    }

    list.innerHTML = filtered.map(o => {
      const cardCls = `ad-order-card ad-order-card--${o.status}`;
      const pillCls = o.status === "paid" ? "rf-pill--paid" : o.status === "rejected" ? "rf-pill--rejected" : "rf-pill--pending";
      const statusTxt = o.status === "paid" ? "Confirmado / Pago" : o.status === "rejected" ? "Recusado" : "Aguardando Aprovação";
      const numsText = (o.numbers || []).map(n => U.padNum(n)).join(", ");
      const waMsg = encodeURIComponent(
        `Olá ${o.buyer_name}! Aqui é do Tremembé Big Valley. Sobre sua participação na ${state.activeRaffle.title} (números: ${numsText}): `
      );
      const waLink = `https://wa.me/55${U.onlyDigits(o.buyer_whatsapp)}?text=${waMsg}`;

      const chips = (o.numbers || [])
        .map(n => `<span class="rf-chip ${o.status === "rejected" ? "rf-chip--muted" : ""}">${U.padNum(n)}</span>`)
        .join("");

      const receiptBtn = o.receipt_url
        ? `<button type="button" class="rf-btn-outline btn-ad-receipt" data-url="${U.escapeHTML(o.receipt_url)}" style="padding:0.55rem 0.95rem;font-size:0.76rem;">Ver Comprovante</button>`
        : "";

      let actionBtns = "";
      if (o.status === "pending") {
        actionBtns = `
          <button type="button" class="ad-btn-approve" data-act="approve" data-id="${U.escapeHTML(o.id)}">Confirmar Pago</button>
          <button type="button" class="ad-btn-reject" data-act="reject" data-id="${U.escapeHTML(o.id)}">Recusar e Liberar</button>
        `;
      } else if (o.status === "paid") {
        actionBtns = `
          <button type="button" class="ad-btn-reject" data-act="reject" data-id="${U.escapeHTML(o.id)}">Cancelar e Liberar</button>
        `;
      } else {
        actionBtns = `
          <button type="button" class="ad-btn-approve" data-act="approve" data-id="${U.escapeHTML(o.id)}">Reaprovar</button>
        `;
      }

      const sellerDisplay = (o.seller_name || "").trim();
      const sellerHtml = sellerDisplay
        ? `<span style="color:var(--ad-gold);font-weight:700;">Vendedor: ${U.escapeHTML(sellerDisplay)}</span>`
        : `<span style="color:var(--ad-muted);">Vendedor: Não informado</span>`;
      const sellerBtnLabel = sellerDisplay ? "Editar Vendedor" : "+ Adicionar Vendedor";

      return `
        <article class="${cardCls}">
          <div class="ad-order-header">
            <div>
              <h3 class="ad-buyer-name">${U.escapeHTML(o.buyer_name)} ${o.is_manual ? `<span style="font-size:0.7rem;color:var(--ad-gold);font-weight:700;margin-left:0.4rem;">[MANUAL]</span>` : ""}</h3>
              <div class="ad-buyer-meta">
                <span>WhatsApp: <a href="${waLink}" target="_blank" rel="noopener noreferrer">${U.formatPhone(o.buyer_whatsapp)} ↗</a></span>
                <span>CPF: ${U.formatCPF(o.buyer_cpf)}</span>
                <span>Nasc.: ${U.formatDateBR(o.buyer_birth_date)}</span>
                ${sellerHtml}
                <span>${U.formatDateTimeBR(o.created_at)}</span>
              </div>
            </div>
            <span class="rf-pill ${pillCls}">${statusTxt}</span>
          </div>

          <div class="rf-number-chips" style="margin:0;">${chips}</div>

          ${o.rejection_reason ? `<div style="font-size:0.82rem;color:#FCA5A5;">Motivo da recusa: ${U.escapeHTML(o.rejection_reason)}</div>` : ""}

          <div class="ad-order-actions">
            <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
              <strong style="color:var(--ad-gold);font-size:1.05rem;">${U.formatMoney(o.total_amount)}</strong>
              <button type="button" class="rf-btn-outline btn-edit-seller" data-id="${U.escapeHTML(o.id)}" data-seller="${U.escapeHTML(sellerDisplay)}" style="padding:0.48rem 0.85rem;font-size:0.74rem;">${sellerBtnLabel}</button>
              ${receiptBtn}
            </div>
            <div class="ad-btn-group">${actionBtns}</div>
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".btn-ad-receipt").forEach(btn => {
      btn.addEventListener("click", () => openReceiptPreview(btn.dataset.url));
    });

    list.querySelectorAll(".btn-edit-seller").forEach(btn => {
      btn.addEventListener("click", () => handleEditSeller(btn.dataset.id, btn.dataset.seller || ""));
    });

    list.querySelectorAll("[data-act]").forEach(btn => {
      btn.addEventListener("click", () => handleReviewAction(btn.dataset.id, btn.dataset.act));
    });
  }

  async function handleEditSeller(orderId, currentSeller) {
    const input = window.prompt("Informe o nome do vendedor / atleta que indicou esta venda (deixe vazio para limpar):", currentSeller || "");
    if (input === null) return;
    try {
      await Store.adminUpdateOrderSeller(orderId, input.trim());
      closeDetailModal();
      await reloadOrders();
    } catch (err) {
      alert(err.message || "Erro ao atualizar vendedor.");
    }
  }

  async function handleReviewAction(orderId, action) {
    let reason = "";
    if (action === "reject") {
      const input = window.prompt("Motivo da recusa/cancelamento (os números serão liberados na cartela):", "Comprovante não confirmado pelo financeiro.");
      if (input === null) return;
      reason = input;
    }
    try {
      await Store.adminReviewOrder(orderId, action, reason);
      closeDetailModal();
      await reloadOrders();
    } catch (err) {
      alert(err.message || "Erro ao atualizar pedido.");
    }
  }

  document.querySelectorAll("[data-ostatus]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-ostatus]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.orderStatusFilter = btn.dataset.ostatus;
      renderOrdersList();
    });
  });

  $("orderSearchInput").addEventListener("input", (e) => {
    state.orderSearch = e.target.value;
    renderOrdersList();
  });

  /* ---------------- Aba 2: Mapa dos 100 Números ---------------- */
  function renderAdminMap() {
    const r = state.activeRaffle;
    const grid = $("adminMapGrid");
    if (!r) { grid.innerHTML = ""; return; }

    const occMap = getOccupiedByNumber();
    const total = Number(r.total_numbers) || 100;
    const frag = document.createDocumentFragment();

    for (let n = 1; n <= total; n++) {
      const order = occMap.get(n);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rf-num-btn";
      let sub = "";
      if (order) {
        btn.classList.add(order.status === "paid" ? "is-paid" : "is-pending");
        const firstName = (order.buyer_name || "").trim().split(" ")[0].slice(0, 7);
        sub = firstName || (order.status === "paid" ? "Pago" : "Pend.");
      }
      btn.innerHTML = `<span>${U.padNum(n, total)}</span>${sub ? `<span class="rf-num-sub">${U.escapeHTML(sub)}</span>` : ""}`;

      btn.addEventListener("click", () => {
        if (order) {
          openOrderDetailModal(n, order);
        } else {
          state.manualSelected.add(n);
          switchAdminTab("manual");
          renderManualGrid();
        }
      });
      frag.appendChild(btn);
    }

    grid.innerHTML = "";
    grid.appendChild(frag);
  }

  function openOrderDetailModal(num, order) {
    $("detailModalTitle").textContent = `NÚMERO ${U.padNum(num, state.activeRaffle.total_numbers)}`;
    const statusTxt = order.status === "paid" ? "Confirmado / Pago" : "Aguardando Aprovação";
    const waLink = `https://wa.me/55${U.onlyDigits(order.buyer_whatsapp)}`;
    const receiptHtml = order.receipt_url
      ? `<div style="margin:1rem 0;text-align:center;">
           <img src="${U.escapeHTML(order.receipt_url)}" alt="Comprovante" class="rf-receipt-viewer-img" style="max-height:340px;">
         </div>`
      : "";

    $("detailModalBody").innerHTML = `
      <div style="display:flex;flex-direction:column;gap:0.45rem;font-size:0.92rem;color:#E5E5E5;">
        <div><strong>Comprador:</strong> ${U.escapeHTML(order.buyer_name)}</div>
        <div><strong>WhatsApp:</strong> <a href="${waLink}" target="_blank" rel="noopener noreferrer" style="color:#4ADE80;">${U.formatPhone(order.buyer_whatsapp)} ↗</a></div>
        <div><strong>CPF:</strong> ${U.formatCPF(order.buyer_cpf)} • <strong>Nasc.:</strong> ${U.formatDateBR(order.buyer_birth_date)}</div>
        <div><strong>Vendedor / Atleta:</strong> <span style="color:var(--ad-gold);font-weight:700;">${U.escapeHTML((order.seller_name || "").trim() || "Não informado")}</span></div>
        <div><strong>Números do pedido:</strong> ${(order.numbers || []).map(x => U.padNum(x)).join(", ")}</div>
        <div><strong>Total:</strong> <span style="color:var(--ad-gold);font-weight:700;">${U.formatMoney(order.total_amount)}</span> • <strong>Status:</strong> ${statusTxt}</div>
      </div>
      ${receiptHtml}
      <div class="ad-btn-group" style="margin-top:1rem;">
        <button type="button" class="rf-btn-outline" id="modalEditSellerBtn" style="padding:0.55rem 0.95rem;font-size:0.76rem;">Editar Vendedor</button>
        ${order.status !== "paid" ? `<button type="button" class="ad-btn-approve" id="modalApproveBtn">Confirmar Pago</button>` : ""}
        <button type="button" class="ad-btn-reject" id="modalRejectBtn">Recusar e Liberar Números</button>
      </div>
    `;

    $("modalEditSellerBtn").addEventListener("click", () => handleEditSeller(order.id, order.seller_name || ""));
    const appBtn = $("modalApproveBtn");
    if (appBtn) appBtn.addEventListener("click", () => handleReviewAction(order.id, "approve"));
    $("modalRejectBtn").addEventListener("click", () => handleReviewAction(order.id, "reject"));

    $("adminDetailModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function openReceiptPreview(url) {
    $("detailModalTitle").textContent = "COMPROVANTE PIX";
    const isPdf = String(url || "").toLowerCase().includes(".pdf") || String(url || "").startsWith("data:application/pdf");
    $("detailModalBody").innerHTML = isPdf
      ? `<iframe src="${U.escapeHTML(url)}" style="width:100%;height:65vh;border-radius:10px;background:#fff;"></iframe>`
      : `<img src="${U.escapeHTML(url)}" alt="Comprovante Pix" class="rf-receipt-viewer-img">`;
    $("adminDetailModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeDetailModal() {
    $("adminDetailModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("closeDetailModal").addEventListener("click", closeDetailModal);
  $("adminDetailModal").addEventListener("click", (e) => {
    if (e.target === $("adminDetailModal")) closeDetailModal();
  });

  /* ---------------- Aba 3: Cadastro de Venda Manual ---------------- */
  const validateManualCpf = U.attachLiveCPFValidation($("manualCpf"), $("manualCpfFeedback"));
  $("manualWhatsapp").addEventListener("input", (e) => { e.target.value = U.formatPhone(e.target.value); });

  function renderManualGrid() {
    const r = state.activeRaffle;
    const grid = $("manualNumbersGrid");
    if (!r) { grid.innerHTML = ""; return; }

    const occMap = getOccupiedByNumber();
    const total = Number(r.total_numbers) || 100;
    const frag = document.createDocumentFragment();

    for (let n = 1; n <= total; n++) {
      const occ = occMap.get(n);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rf-num-btn";
      btn.textContent = U.padNum(n, total);

      if (occ) {
        btn.disabled = true;
        btn.classList.add(occ.status === "paid" ? "is-paid" : "is-pending");
        state.manualSelected.delete(n);
      } else {
        if (state.manualSelected.has(n)) btn.classList.add("is-selected");
        btn.addEventListener("click", () => {
          if (state.manualSelected.has(n)) {
            state.manualSelected.delete(n);
            btn.classList.remove("is-selected");
          } else {
            state.manualSelected.add(n);
            btn.classList.add("is-selected");
          }
          updateManualSummary();
        });
      }
      frag.appendChild(btn);
    }

    grid.innerHTML = "";
    grid.appendChild(frag);
    updateManualSummary();
  }

  function updateManualSummary() {
    const r = state.activeRaffle;
    if (!r) return;
    const nums = [...state.manualSelected].sort((a, b) => a - b);
    $("manualSelectedSummary").textContent = nums.length
      ? `${nums.length} selecionado(s): ${nums.map(n => U.padNum(n, r.total_numbers)).join(", ")}`
      : "nenhum selecionado";
    $("manualTotalText").textContent = U.formatMoney(nums.length * Number(r.price_per_number));
  }

  $("manualOrderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAlert("manualError", "");
    setAlert("manualSuccess", "");
    const r = state.activeRaffle;
    if (!r) return;

    if (!validateManualCpf()) {
      setAlert("manualError", "CPF inválido. Verifique os números digitados.");
      $("manualCpf").focus();
      return;
    }

    const nums = [...state.manualSelected].sort((a, b) => a - b);
    if (nums.length === 0) {
      setAlert("manualError", "Selecione pelo menos um número disponível na grade.");
      return;
    }

    const btn = $("btnSubmitManual");
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Registrando...";

    try {
      const file = $("manualReceipt").files && $("manualReceipt").files[0] || null;
      await Store.createOrder({
        raffleId: r.id,
        buyerName: $("manualName").value,
        buyerWhatsapp: $("manualWhatsapp").value,
        buyerCpf: $("manualCpf").value,
        buyerBirthDate: $("manualBirth").value,
        sellerName: ($("manualSeller") && $("manualSeller").value) || "",
        numbers: nums,
        receiptFile: file,
        isManual: true,
        initialStatus: $("manualStatus").value
      });

      $("manualOrderForm").reset();
      state.manualSelected.clear();
      setAlert("manualSuccess", `Venda registrada com sucesso para os números: ${nums.map(n => U.padNum(n, r.total_numbers)).join(", ")}!`);
      await reloadOrders();
    } catch (err) {
      setAlert("manualError", err.message || "Erro ao registrar venda.");
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  /* ---------------- Aba 4: Sorteio & CSV ---------------- */
  function renderDrawSection() {
    const r = state.activeRaffle;
    if (!r) return;
    state.pendingDrawnWinner = null;
    $("btnConfirmWinner").classList.add("rf-hidden");

    const drawn = Store.getDrawnNumbers(r);
    const labelInput = $("drawPrizeLabel");
    if (labelInput) {
      labelInput.value = `${drawn.length + 1}º Lugar`;
    }

    if (drawn.length > 0) {
      const last = drawn[drawn.length - 1];
      $("drawNumberDisplay").textContent = U.padNum(last.number, r.total_numbers);
      $("drawWinnerDisplay").textContent = `Último sorteado (${last.label || "Prêmio"}): ${last.buyer_name || "Registrado"}`;
    } else {
      $("drawNumberDisplay").textContent = "--";
      $("drawWinnerDisplay").textContent = "Aguardando sorteio";
    }

    const listEl = $("adminDrawnList");
    const clearBtn = $("btnClearAllDrawn");
    if (drawn.length === 0) {
      clearBtn.classList.add("rf-hidden");
      listEl.innerHTML = `<div style="font-size:0.86rem;color:var(--ad-muted);padding:0.75rem 0;">Nenhum número sorteado nesta rifa ainda.</div>`;
    } else {
      clearBtn.classList.remove("rf-hidden");
      listEl.innerHTML = drawn.map(item => `
        <div class="ad-drawn-item">
          <div class="ad-drawn-left">
            <span class="ad-drawn-num">${U.padNum(item.number, r.total_numbers)}</span>
            <div class="ad-drawn-meta">
              <span class="ad-drawn-label">${U.escapeHTML(item.label || "Sorteado")}</span>
              <span class="ad-drawn-name">${U.escapeHTML(item.buyer_name || "Não informado")}</span>
            </div>
          </div>
          <button type="button" class="ad-btn-reject btn-remove-drawn" data-drawn-num="${item.number}" style="padding:0.45rem 0.85rem;font-size:0.74rem;">Excluir</button>
        </div>
      `).join("");

      listEl.querySelectorAll(".btn-remove-drawn").forEach(btn => {
        btn.addEventListener("click", async () => {
          const num = Number(btn.dataset.drawnNum);
          if (!window.confirm(`Deseja excluir o número sorteado ${U.padNum(num, r.total_numbers)} da lista de ganhadores?`)) return;
          try {
            await Store.adminRemoveDrawnNumber(r, num);
            await loadRafflesAndData(r.id);
          } catch (err) {
            alert(err.message || "Erro ao excluir número sorteado.");
          }
        });
      });
    }
  }

  $("btnClearAllDrawn").addEventListener("click", async () => {
    const r = state.activeRaffle;
    if (!r) return;
    if (!window.confirm("Deseja excluir TODOS os números já sorteados desta rifa?")) return;
    try {
      await Store.adminClearDrawnNumbers(r.id);
      await loadRafflesAndData(r.id);
    } catch (err) {
      alert(err.message || "Erro ao limpar números sorteados.");
    }
  });

  $("btnRunRandomDraw").addEventListener("click", () => {
    const r = state.activeRaffle;
    if (!r) return;
    const alreadyDrawn = new Set(Store.getDrawnNumbers(r).map(x => Number(x.number)));
    const paidEntries = [];
    state.orders
      .filter(o => o.status === "paid")
      .forEach(o => (o.numbers || []).forEach(n => {
        if (!alreadyDrawn.has(Number(n))) {
          paidEntries.push({ number: Number(n), buyer_name: o.buyer_name });
        }
      }));

    if (paidEntries.length === 0) {
      alert(
        alreadyDrawn.size > 0
          ? "Todos os números pagos já foram sorteados! Exclua algum número sorteado se quiser sortear novamente."
          : "Ainda não há números confirmados (Pagos) nesta rifa para sortear."
      );
      return;
    }

    let ticks = 0;
    const display = $("drawNumberDisplay");
    const timer = setInterval(() => {
      const rnd = paidEntries[Math.floor(Math.random() * paidEntries.length)];
      display.textContent = U.padNum(rnd.number, r.total_numbers);
      ticks++;
      if (ticks >= 18) {
        clearInterval(timer);
        const winner = paidEntries[Math.floor(Math.random() * paidEntries.length)];
        display.textContent = U.padNum(winner.number, r.total_numbers);
        $("drawWinnerDisplay").textContent = `Sorteado: ${winner.buyer_name} (clique em Salvar para oficializar)`;
        state.pendingDrawnWinner = winner;
        $("btnConfirmWinner").classList.remove("rf-hidden");
      }
    }, 70);
  });

  $("btnConfirmWinner").addEventListener("click", async () => {
    if (!state.pendingDrawnWinner || !state.activeRaffle) return;
    const r = state.activeRaffle;
    const w = state.pendingDrawnWinner;
    const label = ($("drawPrizeLabel") && $("drawPrizeLabel").value.trim()) || "";
    try {
      await Store.adminAddDrawnNumber(r, w.number, w.buyer_name, label, false);
      await loadRafflesAndData(r.id);
      alert(`Número sorteado salvo: Nº ${U.padNum(w.number, r.total_numbers)} — ${w.buyer_name}!`);
    } catch (err) {
      alert(err.message || "Erro ao salvar número sorteado.");
    }
  });

  $("btnSaveManualWinner").addEventListener("click", async () => {
    const r = state.activeRaffle;
    if (!r) return;
    const num = Number($("manualWinnerInput").value);
    if (!num || num < 1 || num > r.total_numbers) {
      alert(`Digite um número válido entre 1 e ${r.total_numbers}.`);
      return;
    }
    const occ = getOccupiedByNumber().get(num);
    const name = occ ? occ.buyer_name : window.prompt("Este número não consta como vendido no sistema. Informe o nome do ganhador(a):", "") || "Não informado";
    const label = ($("drawPrizeLabel") && $("drawPrizeLabel").value.trim()) || "";
    try {
      await Store.adminAddDrawnNumber(r, num, name, label, false);
      $("manualWinnerInput").value = "";
      await loadRafflesAndData(r.id);
      alert(`Número sorteado ${U.padNum(num, r.total_numbers)} (${name}) salvo na rifa!`);
    } catch (err) {
      alert(err.message || "Erro ao salvar número sorteado.");
    }
  });

  $("btnExportCsv").addEventListener("click", () => {
    const r = state.activeRaffle;
    if (!r) return;
    const rows = [
      ["Rifa", "Comprador", "WhatsApp", "CPF", "Data Nascimento", "Vendedor / Atleta", "Numeros", "Qtd", "Valor Total", "Status", "Data Pedido"]
    ];
    state.orders.forEach(o => {
      rows.push([
        r.title,
        o.buyer_name,
        U.formatPhone(o.buyer_whatsapp),
        U.formatCPF(o.buyer_cpf),
        U.formatDateBR(o.buyer_birth_date),
        (o.seller_name || "").trim(),
        (o.numbers || []).map(n => U.padNum(n, r.total_numbers)).join(" - "),
        (o.numbers || []).length,
        Number(o.total_amount || 0).toFixed(2).replace(".", ","),
        o.status === "paid" ? "Pago" : o.status === "rejected" ? "Recusado" : "Pendente",
        U.formatDateTimeBR(o.created_at)
      ]);
    });
    const csv = "\uFEFF" + rows.map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${r.slug || "rifa-big-valley"}.csv`;
    a.click();
  });

  /* ---------------- Modal Criar / Editar Rifa ---------------- */
  let modalBannerUrl = "";
  let modalBannerFile = null;
  let modalPrizesDraft = []; // [{ place, name, image_url, file }]

  function renderBannerPreview() {
    const box = $("rfBannerPreview");
    const rmBtn = $("btnRemoveBanner");
    if (modalBannerUrl) {
      box.innerHTML = `<img src="${U.escapeHTML(modalBannerUrl)}" alt="Banner 1x1">`;
      rmBtn.classList.remove("rf-hidden");
    } else {
      box.textContent = "1x1";
      rmBtn.classList.add("rf-hidden");
    }
  }

  $("btnPickBanner").addEventListener("click", () => $("rfBannerInput").click());
  $("rfBannerInput").addEventListener("change", () => {
    const file = $("rfBannerInput").files && $("rfBannerInput").files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setAlert("raffleFormError", "A imagem do banner deve ter no máximo 5 MB.");
      return;
    }
    modalBannerFile = file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      modalBannerUrl = ev.target.result;
      renderBannerPreview();
    };
    reader.readAsDataURL(file);
  });

  $("btnRemoveBanner").addEventListener("click", () => {
    modalBannerUrl = "";
    modalBannerFile = null;
    $("rfBannerInput").value = "";
    renderBannerPreview();
  });

  function renderPrizesBuilder() {
    const wrap = $("rfPrizesBuilder");
    wrap.innerHTML = "";

    modalPrizesDraft.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = "ad-prize-row";

      const thumbBtn = document.createElement("button");
      thumbBtn.type = "button";
      thumbBtn.className = "ad-prize-thumb-btn";
      thumbBtn.title = "Clique para enviar/trocar foto do prêmio";
      thumbBtn.innerHTML = p.image_url
        ? `<img src="${U.escapeHTML(p.image_url)}" alt="${U.escapeHTML(p.place)}">`
        : `<span>+ Foto</span>`;

      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/jpeg,image/png,image/webp";
      fileInput.style.display = "none";
      thumbBtn.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        if (f.size > 5 * 1024 * 1024) {
          setAlert("raffleFormError", "A foto do prêmio deve ter no máximo 5 MB.");
          return;
        }
        p.file = f;
        const reader = new FileReader();
        reader.onload = (ev) => {
          p.image_url = ev.target.result;
          renderPrizesBuilder();
        };
        reader.readAsDataURL(f);
      });

      const placeInput = document.createElement("input");
      placeInput.type = "text";
      placeInput.className = "rf-input";
      placeInput.value = p.place;
      placeInput.placeholder = `${idx + 1}º Lugar`;
      placeInput.style.padding = "0.62rem 0.7rem";
      placeInput.style.fontSize = "0.85rem";
      placeInput.addEventListener("input", () => { p.place = placeInput.value; });

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "rf-input ad-prize-name-input";
      nameInput.value = p.name;
      nameInput.placeholder = "Descrição do prêmio (ex.: Kit Boticário)";
      nameInput.style.padding = "0.62rem 0.75rem";
      nameInput.style.fontSize = "0.88rem";
      nameInput.addEventListener("input", () => { p.name = nameInput.value; });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "ad-btn-reject";
      removeBtn.style.padding = "0.52rem 0.72rem";
      removeBtn.textContent = "×";
      removeBtn.title = "Remover prêmio";
      removeBtn.addEventListener("click", () => {
        modalPrizesDraft.splice(idx, 1);
        if (modalPrizesDraft.length === 0) {
          modalPrizesDraft.push({ place: "1º Lugar", name: "", image_url: "", file: null });
        }
        renderPrizesBuilder();
      });

      row.appendChild(thumbBtn);
      row.appendChild(fileInput);
      row.appendChild(placeInput);
      row.appendChild(nameInput);
      row.appendChild(removeBtn);
      wrap.appendChild(row);
    });
  }

  $("btnAddPrizeRow").addEventListener("click", () => {
    modalPrizesDraft.push({
      place: `${modalPrizesDraft.length + 1}º Lugar`,
      name: "",
      image_url: "",
      file: null
    });
    renderPrizesBuilder();
  });

  function openRaffleModal(raffle) {
    setAlert("raffleFormError", "");
    $("raffleModalTitle").textContent = raffle ? "EDITAR RIFA" : "CRIAR NOVA RIFA";
    $("rfEditId").value = raffle ? raffle.id : "";
    $("rfSubtitle").value = raffle ? (raffle.subtitle || "") : "";
    $("rfTitle").value = raffle ? raffle.title : "";
    $("rfSlug").value = raffle ? (raffle.slug || "") : "";
    $("rfDesc").value = raffle ? (raffle.description || "") : "";
    $("rfTotalNumbers").value = raffle ? raffle.total_numbers : 100;
    $("rfPrice").value = raffle ? Number(raffle.price_per_number).toFixed(2) : "10.00";
    $("rfPixKey").value = raffle ? raffle.pix_key : "(12) 99175-7869";
    $("rfDrawDate").value = raffle && raffle.draw_date ? raffle.draw_date : "";
    $("rfStatus").value = raffle ? raffle.status : "active";

    modalBannerUrl = raffle && raffle.banner_url ? raffle.banner_url : "";
    modalBannerFile = null;
    $("rfBannerInput").value = "";
    renderBannerPreview();

    const existingPrizes = raffle ? Store.getPrizesList(raffle) : [];
    modalPrizesDraft = existingPrizes.length > 0
      ? existingPrizes.map(p => ({ place: p.place, name: p.name, image_url: p.image_url || "", file: null }))
      : [
          { place: "1º Lugar", name: "", image_url: "", file: null },
          { place: "2º Lugar", name: "", image_url: "", file: null },
          { place: "3º Lugar", name: "", image_url: "", file: null }
        ];
    renderPrizesBuilder();

    $("raffleFormModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeRaffleModal() {
    $("raffleFormModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnNewRaffle").addEventListener("click", () => openRaffleModal(null));
  $("btnEditRaffle").addEventListener("click", () => {
    if (state.activeRaffle) openRaffleModal(state.activeRaffle);
  });
  $("closeRaffleModal").addEventListener("click", closeRaffleModal);
  $("raffleFormModal").addEventListener("click", (e) => {
    if (e.target === $("raffleFormModal")) closeRaffleModal();
  });

  $("raffleForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAlert("raffleFormError", "");
    const btn = $("btnSaveRaffle");
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Salvando imagens e rifa...";
    try {
      let finalBannerUrl = modalBannerUrl;
      if (modalBannerFile) {
        finalBannerUrl = await Store.uploadRaffleMedia("banners", modalBannerFile);
      }

      const finalPrizes = [];
      for (const p of modalPrizesDraft) {
        if (!p.name.trim()) continue;
        let imgUrl = p.image_url || "";
        if (p.file) {
          imgUrl = await Store.uploadRaffleMedia("prizes", p.file);
        }
        finalPrizes.push({
          place: p.place.trim() || `${finalPrizes.length + 1}º Lugar`,
          name: p.name.trim(),
          image_url: imgUrl
        });
      }

      if (finalPrizes.length === 0) {
        throw new Error("Cadastre pelo menos 1 prêmio com descrição.");
      }

      const saved = await Store.adminSaveRaffle({
        id: $("rfEditId").value || null,
        slug: $("rfSlug").value,
        subtitle: $("rfSubtitle").value,
        title: $("rfTitle").value,
        description: $("rfDesc").value,
        banner_url: finalBannerUrl,
        prizes: finalPrizes,
        total_numbers: Number($("rfTotalNumbers").value),
        price_per_number: Number($("rfPrice").value),
        pix_key: $("rfPixKey").value,
        draw_date: $("rfDrawDate").value || null,
        status: $("rfStatus").value
      });
      closeRaffleModal();
      await loadRafflesAndData(saved.id);
    } catch (err) {
      setAlert("raffleFormError", err.message || "Erro ao salvar rifa.");
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  /* ---------------- Troca de Abas do Admin ---------------- */
  function switchAdminTab(tab) {
    document.querySelectorAll(".ad-tab").forEach(b => b.classList.toggle("active", b.dataset.adtab === tab));
    $("adTabOrders").classList.toggle("rf-hidden", tab !== "orders");
    $("adTabMap").classList.toggle("rf-hidden", tab !== "map");
    $("adTabManual").classList.toggle("rf-hidden", tab !== "manual");
    $("adTabDraw").classList.toggle("rf-hidden", tab !== "draw");
  }

  document.querySelectorAll(".ad-tab").forEach(btn => {
    btn.addEventListener("click", () => switchAdminTab(btn.dataset.adtab));
  });

  function setAlert(id, msg) {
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

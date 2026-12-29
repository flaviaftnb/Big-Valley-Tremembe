/* ============================================================================
   CONTROLADOR DO MÓDULO FINANCEIRO & PRESTAÇÃO DE CONTAS NO PAINEL ADMIN
   ============================================================================ */

(function () {
  const FStore = window.FinanceStore;
  const U = window.RifaStore.utils;
  const FU = FStore.utils;
  const $ = (id) => document.getElementById(id);

  const CATEGORIES = {
    expense: [
      "Equipamentos e Bolas",
      "Uniformes e Flags",
      "Campo e Treinos",
      "Hidratação e Alimentação",
      "Campeonatos e Taxas",
      "Primeiros Socorros",
      "Tendas e Estrutura",
      "Marketing e Impressão",
      "Ação Social",
      "Outros"
    ],
    income: [
      "Rifa Beneficente / Oficial",
      "Patrocínio / Apoio",
      "Doação",
      "Evento / Ação",
      "Venda de Produtos",
      "Mensalidade Atleta",
      "Outras Entradas"
    ]
  };

  const fState = {
    loaded: false,
    activeModule: "rifas",
    activeFinTab: "tx",
    periodMonth: FU.currentYearMonth(), // Padrão: mês vigente (pode alterar no filtro)
    txFilter: "all",
    txSearch: "",
    feeMonth: FU.currentYearMonth(),
    portalFilter: "all",
    athletes: [],
    transactions: [],
    portalUsers: []
  };

  /* ---------------- Seletor de Módulo via Lista Suspensa (Acessos | Financeiro | Rifas | Inventário) ---------------- */
  const MODULE_LABELS = {
    access: "Painéis: Aprovar Acessos",
    finance: "Painéis: Financeiro & Contas",
    rifas: "Painéis: Gestão de Rifas",
    inventory: "Painéis: Inventário & Empréstimos"
  };

  function updatePendingBannerVisibility() {
    const banner = $("adminPendingBanner");
    if (!banner) return;
    const pendingList = fState.portalUsers.filter(u => u.status === "pending");
    if (pendingList.length > 0 && fState.activeModule !== "access") {
      const names = pendingList.slice(0, 3).map(u => `${u.full_name} (${u.role === "coach" ? "Coach" : "Atleta"})`).join(", ");
      const extra = pendingList.length > 3 ? ` e mais ${pendingList.length - 3}` : "";
      $("adminPendingBannerTitle").textContent = `${pendingList.length} acesso(s) aguardando sua aprovação`;
      $("adminPendingBannerSub").textContent = `${names}${extra}`;
      banner.classList.remove("rf-hidden");
    } else {
      banner.classList.add("rf-hidden");
    }
  }

  function switchModule(mod) {
    fState.activeModule = mod;
    document.querySelectorAll(".ad-module-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.module === mod);
    });
    if ($("moduleAccess")) $("moduleAccess").classList.toggle("rf-hidden", mod !== "access");
    $("moduleRifas").classList.toggle("rf-hidden", mod !== "rifas");
    $("moduleFinance").classList.toggle("rf-hidden", mod !== "finance");
    if ($("moduleInventory")) $("moduleInventory").classList.toggle("rf-hidden", mod !== "inventory");

    if ($("adminCurrentModuleLabel")) {
      $("adminCurrentModuleLabel").textContent = MODULE_LABELS[mod] || "Painéis";
    }

    if ((mod === "finance" || mod === "access") && !fState.loaded) {
      loadFinanceData();
    }
    updatePendingBannerVisibility();
    window.dispatchEvent(new CustomEvent("bv-admin-module-change", { detail: mod }));
  }

  document.querySelectorAll(".ad-module-btn").forEach(btn => {
    btn.addEventListener("click", () => switchModule(btn.dataset.module));
  });

  if ($("btnGoApprovePending")) {
    $("btnGoApprovePending").addEventListener("click", () => switchModule("access"));
  }
  if ($("btnRefreshAccess")) {
    $("btnRefreshAccess").addEventListener("click", () => loadFinanceData());
  }

  // Permite abrir direto em um módulo via ?mod=acessos | financeiro | inventario | rifas
  const initParams = new URLSearchParams(window.location.search);
  const initMod = initParams.get("mod");
  if (initMod === "acessos") {
    switchModule("access");
  } else if (initMod === "financeiro") {
    switchModule("finance");
  } else if (initMod === "inventario") {
    switchModule("inventory");
  }

  // Escuta login único do admin
  window.addEventListener("bv-admin-logged-in", () => {
    loadFinanceData();
  });

  /* ---------------- Carregamento de Dados Financeiros ---------------- */
  async function loadFinanceData() {
    try {
      const [athletes, transactions, portalUsers] = await Promise.all([
        FStore.listAthletes(),
        FStore.listTransactions(),
        FStore.listPortalUsers()
      ]);
      fState.athletes = athletes;
      fState.transactions = transactions;
      fState.portalUsers = portalUsers;
      fState.loaded = true;

      if ($("finFeeMonthInput") && !$("finFeeMonthInput").value) {
        $("finFeeMonthInput").value = fState.feeMonth;
      }

      populateMonthFilter();
      renderAllFinance();
    } catch (err) {
      console.error("Erro ao carregar módulo financeiro:", err);
      const list = $("finTxList");
      if (list) {
        list.innerHTML = `<div class="rf-empty">Erro ao carregar dados financeiros: ${U.escapeHTML(err.message)}</div>`;
      }
    }
  }

  function populateMonthFilter() {
    const sel = $("finMonthFilter");
    if (!sel) return;
    const nowYm = FU.currentYearMonth();
    const monthsSet = new Set([nowYm]);
    fState.transactions.forEach(t => {
      const ym = t.reference_month || String(t.transaction_date || "").slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) monthsSet.add(ym);
    });
    const sorted = [...monthsSet].sort().reverse();
    const current = fState.periodMonth;
    sel.innerHTML =
      sorted.map(m => {
        const label = m === nowYm ? `${FU.formatMonthLabel(m)} (Mês atual)` : FU.formatMonthLabel(m);
        return `<option value="${m}" ${m === current ? "selected" : ""}>${label}</option>`;
      }).join("") +
      `<option value="" ${current === "" ? "selected" : ""}>Todos os períodos (Geral)</option>`;
  }

  function getTransactionsInPeriod() {
    if (!fState.periodMonth) return fState.transactions;
    return fState.transactions.filter(t => {
      const m = t.reference_month || String(t.transaction_date || "").slice(0, 7);
      return m === fState.periodMonth;
    });
  }

  function computeSummary() {
    let totalIncomeAll = 0;
    let totalExpenseAll = 0;

    fState.transactions.forEach(t => {
      const v = Number(t.amount || 0);
      if (t.type === "income" && t.status === "paid") totalIncomeAll += v;
      if (t.type === "expense" && t.status === "paid") totalExpenseAll += v;
    });

    const periodTxs = getTransactionsInPeriod();
    let periodIncome = 0, periodIncomeCount = 0;
    let periodExpense = 0, periodExpenseCount = 0;
    let periodPendingExpenses = 0, periodPendingCount = 0;
    periodTxs.forEach(t => {
      const v = Number(t.amount || 0);
      if (t.type === "income" && t.status === "paid") {
        periodIncome += v;
        periodIncomeCount++;
      } else if (t.type === "expense" && t.status === "paid") {
        periodExpense += v;
        periodExpenseCount++;
      } else if (t.type === "expense" && t.status === "pending") {
        periodPendingExpenses += v;
        periodPendingCount++;
      }
    });

    return {
      cashBalance: totalIncomeAll - totalExpenseAll,
      totalIncomeAll,
      totalExpenseAll,
      pendingExpensesAll: periodPendingExpenses,
      pendingExpensesCount: periodPendingCount,
      periodIncome,
      periodIncomeCount,
      periodExpense,
      periodExpenseCount,
      periodTxs
    };
  }

  function renderAllFinance() {
    renderFinanceKpis();
    renderTxList();
    renderAthletesList();
    renderPortalUsersList();
  }

  function renderFinanceKpis() {
    const s = computeSummary();
    $("finKpiCash").textContent = U.formatMoney(s.cashBalance);
    $("finKpiCashSub").textContent = `Total: ${U.formatMoney(s.totalIncomeAll)} entradas − ${U.formatMoney(s.totalExpenseAll)} saídas`;
    $("finKpiIncome").textContent = U.formatMoney(s.periodIncome);
    $("finKpiIncomeSub").textContent = `${s.periodIncomeCount} entrada(s) confirmada(s)`;
    $("finKpiExpense").textContent = U.formatMoney(s.periodExpense);
    $("finKpiExpenseSub").textContent = `${s.periodExpenseCount} saída(s) paga(s)`;
    $("finKpiPending").textContent = U.formatMoney(s.pendingExpensesAll);
    const periodTag = fState.periodMonth ? `em ${FU.formatMonthLabel(fState.periodMonth)}` : "no geral";
    $("finKpiPendingSub").textContent = `${s.pendingExpensesCount} conta(s) / parcela(s) ${periodTag}`;

    const pendingAccounts = fState.portalUsers.filter(u => u.status === "pending").length;
    const approvedCoaches = fState.portalUsers.filter(u => u.status === "approved" && u.role === "coach").length;
    const approvedAthletes = fState.portalUsers.filter(u => u.status === "approved" && u.role !== "coach").length;

    if ($("accKpiPending")) $("accKpiPending").textContent = String(pendingAccounts);
    if ($("accKpiCoaches")) $("accKpiCoaches").textContent = String(approvedCoaches);
    if ($("accKpiAthletes")) $("accKpiAthletes").textContent = String(approvedAthletes);

    [$("modFinanceBadge"), $("finPortalPendingBadge"), $("modAccessBadge"), $("adminDropdownPendingBadge")].forEach(badge => {
      if (!badge) return;
      if (pendingAccounts > 0) {
        badge.textContent = pendingAccounts;
        badge.classList.remove("rf-hidden");
      } else {
        badge.classList.add("rf-hidden");
      }
    });
    updatePendingBannerVisibility();
  }

  /* ---------------- Sub-aba 1: Lançamentos & Parcelas ---------------- */
  function renderTxList() {
    const list = $("finTxList");
    if (!list) return;
    const q = fState.txSearch.trim().toLowerCase();
    const base = getTransactionsInPeriod();

    const filtered = base.filter(t => {
      if (fState.txFilter === "income" && t.type !== "income") return false;
      if (fState.txFilter === "expense" && t.type !== "expense") return false;
      if (fState.txFilter === "pending" && t.status !== "pending") return false;
      if (!q) return true;
      const hay = [t.description, t.category, t.notes, t.athlete && t.athlete.full_name].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhum lançamento encontrado neste filtro. Clique em <strong>+ Novo Lançamento</strong> para registrar entradas, despesas ou parcelas.</div>`;
      return;
    }

    list.innerHTML = filtered.map(t => {
      const isInc = t.type === "income";
      const isPend = t.status === "pending";
      const cardCls = isPend
        ? "fin-row-card fin-row-card--pending"
        : isInc ? "fin-row-card fin-row-card--income" : "fin-row-card fin-row-card--expense";
      const amtCls = isInc ? "fin-amount fin-amount--income" : "fin-amount fin-amount--expense";
      const sign = isInc ? "+" : "−";
      const pill = isPend
        ? `<span class="rf-pill rf-pill--pending">A Pagar / Pendente</span>`
        : `<span class="rf-pill rf-pill--paid">${isInc ? "Recebido" : "Pago"}</span>`;

      const toggleBtn = isPend
        ? `<button type="button" class="ad-btn-approve btn-tx-toggle" data-id="${t.id}" data-next="paid">Marcar Pago</button>`
        : `<button type="button" class="rf-btn-outline btn-tx-toggle" data-id="${t.id}" data-next="pending" style="padding:0.45rem 0.8rem;font-size:0.72rem;">Pendente</button>`;

      return `
        <article class="${cardCls}">
          <div class="fin-row-main">
            <div class="fin-row-title">${U.escapeHTML(t.description)}</div>
            <div class="fin-row-meta">
              <span class="fin-cat-tag">${U.escapeHTML(t.category)}</span>
              <span>Data: ${U.formatDateBR(t.transaction_date)}</span>
              ${t.notes ? `<span>Obs.: ${U.escapeHTML(t.notes)}</span>` : ""}
              ${pill}
            </div>
          </div>
          <div class="fin-row-right">
            <span class="${amtCls}">${sign} ${U.formatMoney(t.amount)}</span>
            <div class="ad-btn-group">
              ${toggleBtn}
              <button type="button" class="rf-btn-outline btn-tx-edit" data-id="${t.id}" style="padding:0.45rem 0.8rem;font-size:0.72rem;">Editar</button>
              <button type="button" class="ad-btn-reject btn-tx-del" data-id="${t.id}" style="padding:0.48rem 0.78rem;font-size:0.72rem;">Excluir</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".btn-tx-toggle").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          await FStore.updateTransaction(btn.dataset.id, { status: btn.dataset.next });
          await loadFinanceData();
        } catch (err) {
          alert(err.message);
        }
      });
    });

    list.querySelectorAll(".btn-tx-edit").forEach(btn => {
      btn.addEventListener("click", () => {
        const tx = fState.transactions.find(x => x.id === btn.dataset.id);
        if (tx) openEditTxModal(tx);
      });
    });

    list.querySelectorAll(".btn-tx-del").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Deseja excluir este lançamento financeiro?")) return;
        try {
          await FStore.deleteTransaction(btn.dataset.id);
          await loadFinanceData();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  /* ---------------- Sub-aba 2: Mensalidades das Atletas (até Dia 10) ---------------- */
  function renderAthletesList() {
    const list = $("finAthletesList");
    if (!list) return;

    const month = fState.feeMonth || FU.currentYearMonth();
    const activeAthletes = fState.athletes.filter(a => a.active);
    const inactiveAthletes = fState.athletes.filter(a => !a.active);

    // Mapeia pagamentos de mensalidade deste mês por athlete_id
    const paidMap = new Map();
    fState.transactions.forEach(t => {
      if (t.type === "income" && t.status === "paid" && t.athlete_id && t.reference_month === month) {
        paidMap.set(t.athlete_id, t);
      }
    });

    const paidCount = activeAthletes.filter(a => paidMap.has(a.id)).length;
    $("finFeeMonthSummary").textContent = `${paidCount} de ${activeAthletes.length} atletas ativas pagas em ${FU.formatMonthLabel(month)}`;

    if (fState.athletes.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhuma atleta cadastrada ainda. Clique em <strong>+ Cadastrar Atleta</strong> para iniciar o controle de mensalidades (vencimento dia 10).</div>`;
      return;
    }

    const today = new Date();
    const [refY, refM] = month.split("-").map(Number);

    const renderCard = (a) => {
      const payment = paidMap.get(a.id);
      const dueDate = new Date(refY, refM - 1, Number(a.due_day) || 10, 23, 59, 59);
      const isLate = !payment && a.active && today > dueDate;
      const suggestedVal = isLate ? 65.0 : Number(a.monthly_fee || 50.0);

      let badgeHtml = "";
      let cardCls = "fin-row-card";
      if (!a.active) {
        badgeHtml = `<span class="rf-pill" style="background:rgba(255,255,255,0.08);color:#A3A3A3;">Inativa</span>`;
      } else if (payment) {
        badgeHtml = `<span class="rf-pill rf-pill--paid">Pago em ${U.formatDateBR(payment.transaction_date)} (${U.formatMoney(payment.amount)})</span>`;
        cardCls += " fin-row-card--income";
      } else if (isLate) {
        badgeHtml = `<span class="rf-pill rf-pill--rejected">Atrasado (após dia ${a.due_day})</span>`;
        cardCls += " fin-row-card--expense";
      } else {
        badgeHtml = `<span class="rf-pill rf-pill--pending">Em aberto (vence dia ${a.due_day})</span>`;
        cardCls += " fin-row-card--pending";
      }

      const waLink = a.whatsapp
        ? `<a href="https://wa.me/55${U.onlyDigits(a.whatsapp)}" target="_blank" rel="noopener noreferrer" style="color:#4ADE80;text-decoration:none;font-weight:600;">${U.formatPhone(a.whatsapp)} ↗</a>`
        : "";

      const payAction = payment
        ? `<button type="button" class="ad-btn-reject btn-fee-undo" data-tx-id="${payment.id}" style="padding:0.48rem 0.85rem;font-size:0.74rem;">Estornar Pagamento</button>`
        : a.active
          ? `<button type="button" class="ad-btn-approve btn-fee-pay" data-athlete-id="${a.id}" data-val="${suggestedVal}">Registrar Pago (${U.formatMoney(suggestedVal)})</button>`
          : "";

      return `
        <article class="${cardCls}">
          <div class="fin-row-main">
            <div class="fin-row-title">${U.escapeHTML(a.full_name)}</div>
            <div class="fin-row-meta">
              <span>Mensalidade: ${U.formatMoney(a.monthly_fee)} • Vence dia ${a.due_day}</span>
              ${waLink}
              ${badgeHtml}
            </div>
          </div>
          <div class="fin-row-right">
            <div class="ad-btn-group">
              ${payAction}
              <button type="button" class="rf-btn-outline btn-ath-edit" data-athlete-id="${a.id}" style="padding:0.46rem 0.8rem;font-size:0.74rem;">Editar</button>
              <button type="button" class="ad-btn-reject btn-ath-del" data-athlete-id="${a.id}" style="padding:0.46rem 0.72rem;font-size:0.74rem;">×</button>
            </div>
          </div>
        </article>
      `;
    };

    list.innerHTML = [...activeAthletes, ...inactiveAthletes].map(renderCard).join("");

    list.querySelectorAll(".btn-fee-pay").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ath = fState.athletes.find(x => x.id === btn.dataset.athleteId);
        if (!ath) return;
        const valStr = window.prompt(
          `Confirmar pagamento da mensalidade de ${ath.full_name} (${FU.formatMonthLabel(month)})?\nInforme o valor pago em R$ (até dia 10: R$ 50,00 | após dia 10: R$ 65,00):`,
          Number(btn.dataset.val).toFixed(2).replace(".", ",")
        );
        if (valStr === null) return;
        const parsedVal = Number(valStr.replace(/[^\d.,]/g, "").replace(",", "."));
        if (!parsedVal || parsedVal <= 0) {
          alert("Valor inválido.");
          return;
        }
        try {
          await FStore.recordAthleteFeePayment({
            athlete: ath,
            referenceMonth: month,
            amount: parsedVal
          });
          await loadFinanceData();
        } catch (err) {
          alert(err.message);
        }
      });
    });

    list.querySelectorAll(".btn-fee-undo").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Deseja estornar e remover este registro de pagamento de mensalidade?")) return;
        try {
          await FStore.deleteTransaction(btn.dataset.txId);
          await loadFinanceData();
        } catch (err) {
          alert(err.message);
        }
      });
    });

    list.querySelectorAll(".btn-ath-edit").forEach(btn => {
      btn.addEventListener("click", () => {
        const ath = fState.athletes.find(x => x.id === btn.dataset.athleteId);
        if (ath) openAthleteModal(ath);
      });
    });

    list.querySelectorAll(".btn-ath-del").forEach(btn => {
      btn.addEventListener("click", async () => {
        const ath = fState.athletes.find(x => x.id === btn.dataset.athleteId);
        if (!ath) return;
        if (!window.confirm(`Remover a atleta "${ath.full_name}" do cadastro? (Pagamentos já lançados continuam no caixa.)`)) return;
        try {
          await FStore.deleteAthlete(ath.id);
          await loadFinanceData();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  /* ---------------- Módulo Dedicado: Aprovar Acessos (Coaches & Atletas) ---------------- */
  function renderPortalUsersList() {
    const list = $("finPortalUsersList");
    if (!list) return;

    const filtered = fState.portalUsers.filter(u => {
      if (fState.portalFilter === "all") return true;
      if (fState.portalFilter === "coach") return u.role === "coach";
      if (fState.portalFilter === "athlete") return u.role !== "coach";
      return u.status === fState.portalFilter;
    });

    if (filtered.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhuma solicitação encontrada neste filtro. Compartilhe os links do <strong>Portal do Coach</strong> ou <strong>Portal da Atleta</strong> acima para que criem suas contas.</div>`;
      return;
    }

    const athleteOptions = (selectedId) =>
      `<option value="">— Vincular à atleta do elenco (opcional) —</option>` +
      fState.athletes.map(a => `<option value="${a.id}" ${a.id === selectedId ? "selected" : ""}>${U.escapeHTML(a.full_name)}</option>`).join("");

    list.innerHTML = filtered.map(u => {
      const roleVal = u.role === "coach" ? "coach" : "athlete";
      const rolePill = roleVal === "coach"
        ? `<span class="fin-cat-tag" style="background:rgba(212,160,23,0.24);color:#F2C94C;">COACH</span>`
        : `<span class="fin-cat-tag">ATLETA</span>`;

      const pill = u.status === "approved"
        ? `<span class="rf-pill rf-pill--paid">Aprovado</span>`
        : u.status === "rejected"
          ? `<span class="rf-pill rf-pill--rejected">Bloqueado</span>`
          : `<span class="rf-pill rf-pill--pending">Aguardando Aprovação</span>`;

      const cardCls = u.status === "approved"
        ? "fin-row-card fin-row-card--income"
        : u.status === "rejected"
          ? "fin-row-card fin-row-card--expense"
          : "fin-row-card fin-row-card--pending";

      const approveLabel = roleVal === "coach" ? "✓ Aprovar como Coach" : "✓ Aprovar como Atleta";

      return `
        <article class="${cardCls}">
          <div class="fin-row-main">
            <div class="fin-row-title" style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
              <span>${U.escapeHTML(u.full_name)}</span>
              ${rolePill}
              ${pill}
            </div>
            <div class="fin-row-meta">
              <span>${U.escapeHTML(u.email)}</span>
              ${u.whatsapp ? `<span>WhatsApp: ${U.formatPhone(u.whatsapp)}</span>` : ""}
              <span>Solicitado em ${U.formatDateTimeBR(u.created_at)}</span>
            </div>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.65rem;align-items:center;">
              <select class="rf-input portal-role-sel" data-id="${u.id}" style="width:auto;padding:0.38rem 0.68rem;font-size:0.78rem;">
                <option value="athlete" ${roleVal === "athlete" ? "selected" : ""}>Perfil: Atleta</option>
                <option value="coach" ${roleVal === "coach" ? "selected" : ""}>Perfil: Coach (Comissão Técnica)</option>
              </select>
              <select class="rf-input portal-ath-sel ${roleVal === "coach" ? "rf-hidden" : ""}" data-id="${u.id}" style="width:auto;max-width:260px;padding:0.38rem 0.68rem;font-size:0.78rem;">
                ${athleteOptions(u.athlete_id)}
              </select>
              <button type="button" class="rf-btn-outline btn-portal-save" data-id="${u.id}" data-status="${u.status}" style="padding:0.38rem 0.72rem;font-size:0.72rem;">Salvar Perfil</button>
            </div>
          </div>
          <div class="fin-row-right">
            <div class="ad-btn-group">
              ${u.status !== "approved" ? `<button type="button" class="ad-btn-approve btn-portal-rev" data-id="${u.id}" data-status="approved">${approveLabel}</button>` : ""}
              ${u.status !== "rejected" ? `<button type="button" class="ad-btn-reject btn-portal-rev" data-id="${u.id}" data-status="rejected">Bloquear</button>` : ""}
            </div>
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".portal-role-sel").forEach(sel => {
      sel.addEventListener("change", () => {
        const athSel = list.querySelector(`.portal-ath-sel[data-id="${sel.dataset.id}"]`);
        if (athSel) athSel.classList.toggle("rf-hidden", sel.value === "coach");
        const appBtn = list.querySelector(`.btn-portal-rev[data-id="${sel.dataset.id}"][data-status="approved"]`);
        if (appBtn) appBtn.textContent = sel.value === "coach" ? "✓ Aprovar como Coach" : "✓ Aprovar como Atleta";
      });
    });

    const applyReview = async (portalId, status) => {
      const roleSel = list.querySelector(`.portal-role-sel[data-id="${portalId}"]`);
      const athSel = list.querySelector(`.portal-ath-sel[data-id="${portalId}"]`);
      const role = roleSel ? roleSel.value : "athlete";
      const athleteId = (role !== "coach" && athSel && athSel.value) ? athSel.value : null;
      try {
        if (window.PlatformStore && window.PlatformStore.reviewPortalUserEx) {
          await window.PlatformStore.reviewPortalUserEx({ portalId, status, role, athleteId });
        } else {
          await FStore.reviewPortalUser(portalId, status);
        }
        await loadFinanceData();
      } catch (err) {
        alert(err.message);
      }
    };

    list.querySelectorAll(".btn-portal-rev").forEach(btn => {
      btn.addEventListener("click", () => applyReview(btn.dataset.id, btn.dataset.status));
    });
    list.querySelectorAll(".btn-portal-save").forEach(btn => {
      btn.addEventListener("click", () => applyReview(btn.dataset.id, btn.dataset.status));
    });
  }

  /* ---------------- Emissão de Prestação de Contas em PDF ---------------- */
  function triggerPDF(anonymize) {
    const s = computeSummary();
    const label = fState.periodMonth ? FU.formatMonthLabel(fState.periodMonth) : "Geral (Todos os periodos)";
    window.exportFinancePDF({
      periodLabel: label,
      cashBalance: s.cashBalance,
      periodIncome: s.periodIncome,
      periodExpense: s.periodExpense,
      pendingExpenses: s.pendingExpensesAll,
      transactions: s.periodTxs,
      anonymizeAthletes: anonymize
    });
  }

  $("btnFinPdfTransparency").addEventListener("click", () => triggerPDF(true));
  $("btnReportPdfTransp").addEventListener("click", () => triggerPDF(true));
  $("btnFinPdfFull").addEventListener("click", () => triggerPDF(false));
  $("btnReportPdfAdmin").addEventListener("click", () => triggerPDF(false));

  /* ---------------- Modal Novo / Editar Lançamento / Parcelas ---------------- */
  function populateTxCategories(selectedCategory) {
    const type = $("ftType").value;
    const baseList = CATEGORIES[type] || CATEGORIES.expense;
    const list = selectedCategory && !baseList.includes(selectedCategory)
      ? [selectedCategory, ...baseList]
      : baseList;
    $("ftCategory").innerHTML = list.map(c => `<option value="${U.escapeHTML(c)}">${U.escapeHTML(c)}</option>`).join("");
    if (selectedCategory) $("ftCategory").value = selectedCategory;
  }

  function updateInstallmentPreview() {
    if ($("ftEditId").value) {
      $("ftInstallmentOptions").classList.add("rf-hidden");
      return;
    }
    const n = Number($("ftInstallments").value) || 1;
    const box = $("ftInstallmentOptions");
    if (n <= 1) {
      box.classList.add("rf-hidden");
      return;
    }
    box.classList.remove("rf-hidden");
    const val = Number($("ftAmount").value) || 0;
    const mode = $("ftAmountMode").value;
    if (val > 0) {
      const per = mode === "per_installment" ? val : val / n;
      const tot = mode === "per_installment" ? val * n : val;
      $("ftInstallmentPreview").textContent = `Serão criadas ${n} parcelas mensais de ${U.formatMoney(per)} (Total: ${U.formatMoney(tot)}).`;
    } else {
      $("ftInstallmentPreview").textContent = `Serão geradas ${n} parcelas mensais automáticas a partir da data informada.`;
    }
  }

  $("ftType").addEventListener("change", () => populateTxCategories());
  $("ftInstallments").addEventListener("change", updateInstallmentPreview);
  $("ftAmount").addEventListener("input", updateInstallmentPreview);
  $("ftAmountMode").addEventListener("change", updateInstallmentPreview);

  function openNewTxModal() {
    $("finTxForm").reset();
    $("ftEditId").value = "";
    $("ftEditGroupId").value = "";
    $("ftEditInstallmentNum").value = "";
    $("finTxModalTitle").textContent = "NOVO LANÇAMENTO FINANCEIRO";
    $("ftDateLabel").textContent = "Data (ou 1º vencimento) *";
    $("ftStatusLabel").textContent = "Status (1ª parcela / lançamento)";
    $("btnSaveFinTx").textContent = "Salvar Lançamento →";
    $("ftInstallmentsField").classList.remove("rf-hidden");
    $("ftStatusRow").style.gridTemplateColumns = "";
    $("ftEditScopeBox").classList.add("rf-hidden");
    $("ftType").value = "expense";
    populateTxCategories();
    $("ftDate").value = FU.todayISO();
    $("ftInstallments").value = "1";
    $("ftStatus").value = "paid";
    updateInstallmentPreview();
    $("finTxError").classList.remove("visible");
    $("finTxModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function openEditTxModal(tx) {
    $("finTxForm").reset();
    $("ftEditId").value = tx.id;
    $("ftEditGroupId").value = tx.installment_group_id || "";
    $("ftEditInstallmentNum").value = tx.installment_number || "";
    $("finTxModalTitle").textContent = "EDITAR LANÇAMENTO FINANCEIRO";
    $("ftDateLabel").textContent = "Data do lançamento *";
    $("ftStatusLabel").textContent = "Status";
    $("btnSaveFinTx").textContent = "Salvar Alterações →";
    $("ftInstallmentsField").classList.add("rf-hidden");
    $("ftStatusRow").style.gridTemplateColumns = "1fr";
    $("ftInstallmentOptions").classList.add("rf-hidden");

    const hasFutureGroup = Boolean(tx.installment_group_id && Number(tx.installment_total) > 1 && Number(tx.installment_number) < Number(tx.installment_total));
    $("ftEditScopeBox").classList.toggle("rf-hidden", !hasFutureGroup);
    $("ftEditScope").value = "single";

    $("ftType").value = tx.type || "expense";
    populateTxCategories(tx.category || "");
    $("ftDesc").value = tx.description || "";
    $("ftAmount").value = Number(tx.amount || 0).toFixed(2);
    $("ftDate").value = String(tx.transaction_date || "").slice(0, 10);
    $("ftStatus").value = tx.status || "paid";
    $("ftNotes").value = tx.notes || "";

    $("finTxError").classList.remove("visible");
    $("finTxModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeNewTxModal() {
    $("finTxModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnOpenNewTx").addEventListener("click", openNewTxModal);
  $("closeFinTxModal").addEventListener("click", closeNewTxModal);
  $("finTxModal").addEventListener("click", (e) => {
    if (e.target === $("finTxModal")) closeNewTxModal();
  });

  $("finTxForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("finTxError").classList.remove("visible");
    const btn = $("btnSaveFinTx");
    btn.disabled = true;
    try {
      const editId = $("ftEditId").value.trim();
      const type = $("ftType").value;
      const category = $("ftCategory").value;
      const description = $("ftDesc").value.trim();
      const amount = Number($("ftAmount").value);
      const txDate = $("ftDate").value;
      const status = $("ftStatus").value;
      const notes = $("ftNotes").value.trim();

      if (!description) throw new Error("Informe a descrição / destinação do lançamento.");
      if (!amount || amount <= 0) throw new Error("Informe um valor maior que zero.");
      if (!txDate) throw new Error("Informe a data do lançamento.");

      if (editId) {
        const isAthleteFee = type === "income" && String(category).toLowerCase().includes("mensalidade");
        await FStore.updateTransaction(editId, {
          type,
          category,
          description,
          amount: Number(amount.toFixed(2)),
          transaction_date: txDate,
          reference_month: txDate.slice(0, 7),
          status,
          is_athlete_fee: isAthleteFee,
          notes
        });

        const groupId = $("ftEditGroupId").value.trim();
        const instNum = Number($("ftEditInstallmentNum").value) || 0;
        if (groupId && $("ftEditScope").value === "future") {
          await FStore.updateFutureInstallments(groupId, instNum, {
            type,
            category,
            amount: Number(amount.toFixed(2)),
            is_athlete_fee: isAthleteFee,
            notes
          });
        }
      } else {
        await FStore.createTransactionOrInstallments({
          type,
          category,
          description,
          amount,
          transactionDate: txDate,
          status,
          installments: Number($("ftInstallments").value) || 1,
          amountMode: $("ftAmountMode").value,
          firstPaid: status === "paid",
          notes
        });
      }
      closeNewTxModal();
      await loadFinanceData();
    } catch (err) {
      $("finTxError").textContent = err.message || "Erro ao salvar lançamento.";
      $("finTxError").classList.add("visible");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------------- Modal Cadastrar / Editar Atleta ---------------- */
  $("faWhatsapp").addEventListener("input", (e) => { e.target.value = U.formatPhone(e.target.value); });

  function openAthleteModal(ath) {
    $("finAthleteError").classList.remove("visible");
    $("finAthleteModalTitle").textContent = ath ? "EDITAR ATLETA" : "CADASTRAR ATLETA";
    $("faEditId").value = ath ? ath.id : "";
    $("faName").value = ath ? ath.full_name : "";
    $("faWhatsapp").value = ath ? U.formatPhone(ath.whatsapp || "") : "";
    $("faFee").value = ath ? Number(ath.monthly_fee).toFixed(2) : "50.00";
    $("faDueDay").value = ath ? ath.due_day : 10;
    $("faActive").value = ath ? String(ath.active !== false) : "true";
    $("finAthleteModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeAthleteModal() {
    $("finAthleteModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnOpenNewAthlete").addEventListener("click", () => openAthleteModal(null));
  $("closeFinAthleteModal").addEventListener("click", closeAthleteModal);
  $("finAthleteModal").addEventListener("click", (e) => {
    if (e.target === $("finAthleteModal")) closeAthleteModal();
  });

  $("finAthleteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("finAthleteError").classList.remove("visible");
    const btn = $("btnSaveAthlete");
    btn.disabled = true;
    try {
      await FStore.saveAthlete({
        id: $("faEditId").value || null,
        full_name: $("faName").value,
        whatsapp: $("faWhatsapp").value,
        monthly_fee: Number($("faFee").value),
        due_day: Number($("faDueDay").value),
        active: $("faActive").value === "true"
      });
      closeAthleteModal();
      await loadFinanceData();
    } catch (err) {
      $("finAthleteError").textContent = err.message || "Erro ao salvar atleta.";
      $("finAthleteError").classList.add("visible");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------------- Controles de Sub-abas e Filtros ---------------- */
  document.querySelectorAll("[data-fintab]").forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.fintab;
      fState.activeFinTab = tab;
      document.querySelectorAll("[data-fintab]").forEach(b => b.classList.toggle("active", b.dataset.fintab === tab));
      $("finTabTx").classList.toggle("rf-hidden", tab !== "tx");
      $("finTabAthletes").classList.toggle("rf-hidden", tab !== "athletes");
      if ($("finTabPortal")) $("finTabPortal").classList.toggle("rf-hidden", tab !== "portal");
      $("finTabReports").classList.toggle("rf-hidden", tab !== "reports");
    });
  });

  document.querySelectorAll("[data-txfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-txfilter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      fState.txFilter = btn.dataset.txfilter;
      renderTxList();
    });
  });

  document.querySelectorAll("[data-pfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-pfilter]").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      fState.portalFilter = btn.dataset.pfilter;
      renderPortalUsersList();
    });
  });

  $("finMonthFilter").addEventListener("change", (e) => {
    fState.periodMonth = e.target.value;
    renderAllFinance();
  });

  $("finTxSearch").addEventListener("input", (e) => {
    fState.txSearch = e.target.value;
    renderTxList();
  });

  $("finFeeMonthInput").addEventListener("change", (e) => {
    fState.feeMonth = e.target.value || FU.currentYearMonth();
    renderAthletesList();
  });

  $("btnRefreshFinance").addEventListener("click", () => loadFinanceData());

  if ($("btnCopyPortalLink")) {
    $("btnCopyPortalLink").addEventListener("click", async () => {
      const url = window.location.href.replace(/admin\.html.*$/, "transparencia.html");
      const btn = $("btnCopyPortalLink");
      const orig = btn.textContent;
      try { await navigator.clipboard.writeText(url); } catch (_) {}
      btn.textContent = "Link Copiado!";
      setTimeout(() => { btn.textContent = orig; }, 2200);
    });
  }

  if ($("btnCopyCoachLink")) {
    $("btnCopyCoachLink").addEventListener("click", async () => {
      const url = window.location.href.replace(/admin\.html.*$/, "coach.html");
      const btn = $("btnCopyCoachLink");
      const orig = btn.textContent;
      try { await navigator.clipboard.writeText(url); } catch (_) {}
      btn.textContent = "Link Copiado!";
      setTimeout(() => { btn.textContent = orig; }, 2200);
    });
  }
})();

/* ============================================================================
   CONTROLADOR DO PORTAL DA TRANSPARÊNCIA - TREMEMBÉ BIG VALLEY
   ============================================================================ */

(function () {
  const FS = window.FinanceStore;
  if (!FS) return;

  const state = {
    status: null,
    selectedMonth: "",
    activeFilter: "all",
    report: null
  };

  /* === UTILITÁRIOS === */
  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtMoney(v) {
    return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function fmtDate(iso) {
    if (!iso) return "-";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }

  function maskPhone(val) {
    const d = String(val || "").replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }

  function getInitials(name) {
    const parts = String(name || "BV").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "BV";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* === ELEMENTOS === */
  const authView = document.getElementById("tpAuthView");
  const statusView = document.getElementById("tpStatusView");
  const dashboardView = document.getElementById("tpDashboardView");

  const tabLogin = document.getElementById("tpTabLogin");
  const tabSignup = document.getElementById("tpTabSignup");
  const loginForm = document.getElementById("tpLoginForm");
  const signupForm = document.getElementById("tpSignupForm");
  const authError = document.getElementById("tpAuthError");
  const authSuccess = document.getElementById("tpAuthSuccess");

  function clearAlerts() {
    authError.textContent = "";
    authError.classList.remove("show");
    authSuccess.textContent = "";
    authSuccess.classList.remove("show");
  }

  function showError(msg) {
    authSuccess.classList.remove("show");
    authError.textContent = msg;
    authError.classList.add("show");
  }

  function showSuccess(msg) {
    authError.classList.remove("show");
    authSuccess.textContent = msg;
    authSuccess.classList.add("show");
  }

  function showView(viewName) {
    authView.classList.toggle("tp-hidden", viewName !== "auth");
    statusView.classList.toggle("tp-hidden", viewName !== "status");
    dashboardView.classList.toggle("tp-hidden", viewName !== "dashboard");
  }

  /* === MENU MOBILE === */
  const mobileToggle = document.getElementById("mobileToggle");
  const headerNav = document.getElementById("headerNav");
  if (mobileToggle && headerNav) {
    mobileToggle.addEventListener("click", () => {
      mobileToggle.classList.toggle("active");
      headerNav.classList.toggle("active");
    });
    headerNav.querySelectorAll(".nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        mobileToggle.classList.remove("active");
        headerNav.classList.remove("active");
      });
    });
  }

  /* === ABAS LOGIN / CRIAR CONTA === */
  function switchAuthTab(tab) {
    clearAlerts();
    const isLogin = tab === "login";
    tabLogin.classList.toggle("active", isLogin);
    tabLogin.setAttribute("aria-selected", String(isLogin));
    tabSignup.classList.toggle("active", !isLogin);
    tabSignup.setAttribute("aria-selected", String(!isLogin));
    loginForm.classList.toggle("tp-hidden", !isLogin);
    signupForm.classList.toggle("tp-hidden", isLogin);
  }

  tabLogin.addEventListener("click", () => switchAuthTab("login"));
  tabSignup.addEventListener("click", () => switchAuthTab("signup"));

  const waInput = document.getElementById("tpSignWhatsapp");
  if (waInput) {
    waInput.addEventListener("input", () => {
      waInput.value = maskPhone(waInput.value);
    });
  }

  /* === STATUS CARD === */
  function renderStatusView(statusType, customMsg) {
    const iconEl = document.getElementById("tpStatusIcon");
    const titleEl = document.getElementById("tpStatusTitle");
    const textEl = document.getElementById("tpStatusText");

    if (statusType === "rejected") {
      iconEl.classList.add("tp-status-icon--rejected");
      iconEl.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
      titleEl.textContent = "ACESSO NÃO AUTORIZADO";
      textEl.textContent = customMsg || "Sua solicitação de acesso não foi aprovada pela Diretoria. Caso seja atleta ativa do elenco, entre em contato com o Financeiro do Tremembé Big Valley.";
    } else {
      iconEl.classList.remove("tp-status-icon--rejected");
      iconEl.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
      titleEl.textContent = "AGUARDANDO APROVAÇÃO DA DIRETORIA";
      textEl.textContent = customMsg || "Seu cadastro no Portal da Transparência foi recebido com sucesso! Assim que a Diretoria aprovar seu acesso, você poderá acompanhar todas as entradas, saídas e o saldo em caixa por aqui.";
    }

    showView("status");
  }

  /* === CARREGAR RELATÓRIO DA TRANSPARÊNCIA === */
  async function loadReport() {
    const listEl = document.getElementById("tpTxList");
    listEl.innerHTML = `<div class="tp-empty">Carregando movimentações financeiras...</div>`;

    try {
      const report = await FS.getTransparencyReport(state.selectedMonth || null);
      state.report = report;
      renderReport(report);
    } catch (err) {
      listEl.innerHTML = `<div class="tp-empty" style="color:#FCA5A5;">Não foi possível carregar a prestação de contas: ${esc(err.message)}</div>`;
    }
  }

  function renderReport(report) {
    const cash = Number(report.cash_balance || 0);
    const periodIncome = Number(report.period_income || 0);
    const periodExpense = Number(report.period_expense || 0);
    const periodBalance = Number(report.period_balance || 0);
    const pendingExp = Number(report.pending_expenses || 0);
    const totalIncomeAll = Number(report.total_income_all || 0);
    const totalExpenseAll = Number(report.total_expense_all || 0);

    document.getElementById("tpKpiCash").textContent = fmtMoney(cash);
    document.getElementById("tpKpiCashSub").textContent = `Total entradas ${fmtMoney(totalIncomeAll)} − saídas ${fmtMoney(totalExpenseAll)}`;
    document.getElementById("tpKpiIncome").textContent = fmtMoney(periodIncome);
    document.getElementById("tpKpiExpense").textContent = fmtMoney(periodExpense);
    document.getElementById("tpKpiPending").textContent = fmtMoney(pendingExp);

    const resPrefix = periodBalance >= 0 ? "+" : "";
    const resEl = document.getElementById("tpPeriodResult");
    resEl.textContent = `Resultado do período: ${resPrefix}${fmtMoney(periodBalance)}`;
    resEl.style.color = periodBalance >= 0 ? "#4ADE80" : "#F87171";

    // Popular meses disponíveis preservando a seleção atual
    const selectEl = document.getElementById("tpMonthSelect");
    const months = Array.isArray(report.months) ? report.months : [];
    const currentVal = state.selectedMonth || "";
    selectEl.innerHTML = `<option value="">Todos os períodos</option>` + months
      .map((m) => `<option value="${esc(m)}" ${m === currentVal ? "selected" : ""}>${esc(FS.utils.formatMonthLabel(m))}</option>`)
      .join("");

    renderTransactionsList();
  }

  function renderTransactionsList() {
    const listEl = document.getElementById("tpTxList");
    const allTx = (state.report && Array.isArray(state.report.transactions)) ? state.report.transactions : [];

    const filtered = allTx
      .filter((t) => {
        if (state.activeFilter === "income") return t.type === "income";
        if (state.activeFilter === "expense") return t.type === "expense" && t.status === "paid";
        if (state.activeFilter === "pending") return t.status === "pending";
        return true;
      })
      .sort((a, b) => {
        const da = String(a.transaction_date || "");
        const db = String(b.transaction_date || "");
        if (da !== db) return da.localeCompare(db);
        return String(a.created_at || "").localeCompare(String(b.created_at || ""));
      });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="tp-empty">Nenhum lançamento encontrado para este filtro/período.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((t) => {
      const isIncome = t.type === "income";
      const isPending = t.status === "pending";
      // Garantia extra no cliente (já anonimizado no Postgres): nunca exibir nome em mensalidade
      const isFee = isIncome && (t.is_athlete_fee || String(t.category || "").toLowerCase().includes("mensalidade"));
      const catLabel = isFee ? "Mensalidade Atleta" : (t.category || (isIncome ? "Entrada" : "Despesa"));
      const descLabel = isFee ? "Mensalidade Atleta" : (t.description || catLabel);

      const cardMod = isPending ? "tp-tx-card--pending" : (isIncome ? "" : "tp-tx-card--expense");
      const badgeClass = isPending
        ? "tp-tx-badge--pending"
        : (isIncome ? "tp-tx-badge--income" : "tp-tx-badge--expense");
      const badgeText = isPending
        ? (isIncome ? "A receber" : "A pagar")
        : (isIncome ? "Entrada" : "Saída");
      const amountClass = isPending
        ? "tp-tx-amount--pending"
        : (isIncome ? "tp-tx-amount--income" : "tp-tx-amount--expense");
      const sign = isIncome ? "+" : "−";

      const installmentTag = t.installment_total && Number(t.installment_total) > 1
        ? `<span class="tp-tx-cat" style="background:rgba(255,255,255,0.08);color:#E5E5E5;">Parcela ${Number(t.installment_number)}/${Number(t.installment_total)}</span>`
        : "";

      const notesHtml = !isFee && t.notes
        ? `<div class="tp-tx-notes">${esc(t.notes)}</div>`
        : "";

      return `
        <article class="tp-tx-card ${cardMod}">
          <div class="tp-tx-main">
            <div class="tp-tx-top">
              <span class="tp-tx-date">${esc(fmtDate(t.transaction_date))}</span>
              <span class="tp-tx-badge ${badgeClass}">${badgeText}</span>
              <span class="tp-tx-cat">${esc(catLabel)}</span>
              ${installmentTag}
            </div>
            <div class="tp-tx-desc">${esc(descLabel)}</div>
            ${notesHtml}
          </div>
          <div class="tp-tx-amount ${amountClass}">${sign} ${fmtMoney(t.amount)}</div>
        </article>
      `;
    }).join("");
  }

  /* === VERIFICAR SESSÃO E STATUS === */
  async function syncSession() {
    try {
      const info = await FS.getMyPortalStatus();
      state.status = info;

      if (!info || !info.authenticated) {
        showView("auth");
        return;
      }

      if (info.is_admin || info.status === "approved") {
        const displayName = info.full_name || (info.is_admin ? "Diretoria Big Valley" : "Atleta Big Valley");
        document.getElementById("tpUserAvatar").textContent = getInitials(displayName);
        document.getElementById("tpUserName").textContent = displayName;
        document.getElementById("tpUserEmail").textContent = info.email || "";

        const rolePill = document.getElementById("tpUserRolePill");
        const adminBtn = document.getElementById("tpAdminShortcut");
        if (info.is_admin) {
          rolePill.textContent = "Diretoria / Admin";
          rolePill.classList.add("tp-role-pill--admin");
          adminBtn.classList.remove("tp-hidden");
        } else {
          rolePill.textContent = "Atleta Aprovada";
          rolePill.classList.remove("tp-role-pill--admin");
          adminBtn.classList.add("tp-hidden");
        }

        showView("dashboard");
        await loadReport();
        return;
      }

      if (info.status === "rejected") {
        renderStatusView("rejected");
        return;
      }

      renderStatusView("pending");
    } catch (err) {
      showView("auth");
      showError(err.message || "Erro ao verificar acesso.");
    }
  }

  /* === LOGIN === */
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlerts();
    const btn = document.getElementById("btnTpLogin");
    const email = document.getElementById("tpLoginEmail").value.trim();
    const password = document.getElementById("tpLoginPassword").value;

    btn.disabled = true;
    btn.querySelector("span").textContent = "Entrando...";
    try {
      await FS.athleteSignIn(email, password);
      await syncSession();
    } catch (err) {
      showError(err.message || "Não foi possível entrar.");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Entrar no Portal";
    }
  });

  /* === CRIAR CONTA (ATLETA) === */
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlerts();

    const fullName = document.getElementById("tpSignName").value.trim();
    const email = document.getElementById("tpSignEmail").value.trim();
    const whatsapp = document.getElementById("tpSignWhatsapp").value.trim();
    const password = document.getElementById("tpSignPassword").value;
    const confirm = document.getElementById("tpSignPasswordConfirm").value;

    if (password !== confirm) {
      showError("As senhas não conferem. Digite a mesma senha nos dois campos.");
      return;
    }

    const btn = document.getElementById("btnTpSignup");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Enviando cadastro...";
    try {
      const res = await FS.athleteSignUp({ fullName, email, whatsapp, password });
      signupForm.reset();

      if (res && res.session) {
        await syncSession();
      } else {
        renderStatusView(
          "pending",
          `Cadastro de ${fullName} enviado com sucesso! A Diretoria do Tremembé Big Valley já recebeu sua solicitação. Assim que for aprovada, entre usando seu e-mail e senha.`
        );
      }
    } catch (err) {
      showError(err.message || "Não foi possível criar a conta.");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Solicitar Acesso";
    }
  });

  /* === LOGOUT & ATUALIZAR STATUS === */
  async function doLogout() {
    await FS.athleteSignOut();
    state.report = null;
    state.selectedMonth = "";
    state.activeFilter = "all";
    clearAlerts();
    showView("auth");
    switchAuthTab("login");
  }

  document.getElementById("btnTpLogout").addEventListener("click", doLogout);
  document.getElementById("btnTpStatusLogout").addEventListener("click", doLogout);
  document.getElementById("btnTpRefreshStatus").addEventListener("click", syncSession);

  /* === FILTROS, MÊS E PDF === */
  document.getElementById("tpMonthSelect").addEventListener("change", (e) => {
    state.selectedMonth = e.target.value;
    loadReport();
  });

  document.querySelectorAll(".tp-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".tp-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.activeFilter = pill.getAttribute("data-filter") || "all";
      renderTransactionsList();
    });
  });

  document.getElementById("btnTpDownloadPdf").addEventListener("click", () => {
    if (!state.report) return;
    const periodLabel = state.selectedMonth
      ? FS.utils.formatMonthLabel(state.selectedMonth)
      : "Todos os periodos";

    window.exportFinancePDF({
      periodLabel,
      cashBalance: state.report.cash_balance,
      periodIncome: state.report.period_income,
      periodExpense: state.report.period_expense,
      pendingExpenses: state.report.pending_expenses,
      transactions: state.report.transactions || [],
      anonymizeAthletes: true
    });
  });

  // Inicializa
  syncSession();
})();

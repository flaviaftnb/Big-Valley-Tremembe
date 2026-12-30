/* ============================================================================
   CONTROLADOR DO PORTAL DA ATLETA - TREMEMBÉ BIG VALLEY
   - Transparência travada exclusivamente no mês atual (+ PDF do mês atual)
   - Assiduidade de Treinos (Sábado 80% / Semana 50% / Estudos 75% -> Campeonatos)
   - Calendário visual mensal de presenças
   ============================================================================ */

(function () {
  const FS = window.FinanceStore;
  const PS = window.PlatformStore;
  if (!FS) return;

  const now = new Date();
  const state = {
    status: null,
    activePortalTab: "transparency",
    currentMonth: FS.utils.currentYearMonth(),
    activeFilter: "all",
    report: null,
    attendance: null,
    calYear: now.getFullYear(),
    calMonth: now.getMonth() // 0..11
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

  const TYPE_LABELS = {
    saturday: "Treino de Sábado",
    weekday: "Treino de Semana",
    study: "Estudo"
  };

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

  /* === ABAS INTERNAS DO PORTAL DA ATLETA === */
  let studyNetflixCtrl = null;
  let playbooksCtrl = null;

  function switchPortalTab(tab) {
    state.activePortalTab = tab;
    document.querySelectorAll("[data-portaltab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.portaltab === tab);
    });
    document.getElementById("tpPanelTransparency").classList.toggle("tp-hidden", tab !== "transparency");
    document.getElementById("tpPanelAttendance").classList.toggle("tp-hidden", tab !== "attendance");
    document.getElementById("tpPanelStudy").classList.toggle("tp-hidden", tab !== "study");
    document.getElementById("tpPanelPlaybooks").classList.toggle("tp-hidden", tab !== "playbooks");

    if (tab === "attendance" && !state.attendance) {
      loadAttendance();
    } else if (tab === "study") {
      if (!studyNetflixCtrl && window.initAthleteStudyNetflix) {
        studyNetflixCtrl = window.initAthleteStudyNetflix("athleteStudyMount");
      }
      if (studyNetflixCtrl && studyNetflixCtrl.load) studyNetflixCtrl.load();
    } else if (tab === "playbooks") {
      if (!playbooksCtrl && window.initAthletePlaybooks) {
        playbooksCtrl = window.initAthletePlaybooks("athletePlaybooksMount");
      }
      if (playbooksCtrl && playbooksCtrl.load) playbooksCtrl.load();
    }
  }

  document.querySelectorAll("[data-portaltab]").forEach((btn) => {
    btn.addEventListener("click", () => switchPortalTab(btn.dataset.portaltab));
  });

  /* === STATUS CARD === */
  function renderStatusView(statusType, customMsg) {
    const iconEl = document.getElementById("tpStatusIcon");
    const titleEl = document.getElementById("tpStatusTitle");
    const textEl = document.getElementById("tpStatusText");

    if (statusType === "rejected") {
      iconEl.classList.add("tp-status-icon--rejected");
      iconEl.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
      titleEl.textContent = "ACESSO NÃO AUTORIZADO";
      textEl.textContent = customMsg || "Sua solicitação de acesso não foi aprovada pela Diretoria. Caso faça parte do elenco ou comissão técnica, entre em contato com a Diretoria do Tremembé Big Valley.";
    } else {
      iconEl.classList.remove("tp-status-icon--rejected");
      iconEl.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
      titleEl.textContent = "AGUARDANDO APROVAÇÃO DA DIRETORIA";
      textEl.textContent = customMsg || "Seu cadastro no Portal foi recebido com sucesso! Assim que a Diretoria aprovar seu acesso, você poderá acompanhar tudo por aqui.";
    }
    showView("status");
  }

  /* === ABA 1: TRANSPARÊNCIA (EXCLUSIVAMENTE MÊS ATUAL) === */
  async function loadReport() {
    const listEl = document.getElementById("tpTxList");
    listEl.innerHTML = `<div class="tp-empty">Carregando movimentações do mês atual...</div>`;

    try {
      const ym = FS.utils.currentYearMonth();
      state.currentMonth = ym;
      const report = await FS.getTransparencyReport(ym);
      if (report && report.current_month) {
        state.currentMonth = report.current_month;
      }
      state.report = report;
      renderReport(report);
    } catch (err) {
      listEl.innerHTML = `<div class="tp-empty" style="color:#FCA5A5;">Não foi possível carregar a prestação de contas: ${esc(err.message)}</div>`;
    }
  }

  function renderReport(report) {
    const monthLabel = FS.utils.formatMonthLabel(state.currentMonth);
    const pillEl = document.getElementById("tpCurrentMonthPill");
    if (pillEl) pillEl.textContent = `Mês Vigente: ${monthLabel}`;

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
    resEl.textContent = `Resultado de ${monthLabel}: ${resPrefix}${fmtMoney(periodBalance)}`;
    resEl.style.color = periodBalance >= 0 ? "#4ADE80" : "#F87171";

    renderTransactionsList();
  }

  function renderTransactionsList() {
    const listEl = document.getElementById("tpTxList");
    const allTx = (state.report && Array.isArray(state.report.transactions)) ? state.report.transactions : [];

    // Garantia extra no cliente: somente mês atual + ordem crescente de data
    const filtered = allTx
      .filter((t) => {
        const refM = t.reference_month || String(t.transaction_date || "").slice(0, 7);
        if (refM !== state.currentMonth) return false;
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
      listEl.innerHTML = `<div class="tp-empty">Nenhum lançamento encontrado em ${esc(FS.utils.formatMonthLabel(state.currentMonth))} para este filtro.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((t) => {
      const isIncome = t.type === "income";
      const isPending = t.status === "pending";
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

      const installmentTag = !isFee && t.installment_total && Number(t.installment_total) > 1
        ? `<span class="tp-tx-cat" style="background:rgba(255,255,255,0.08);color:#E5E5E5;">Parcela ${Number(t.installment_number)}/${Number(t.installment_total)}</span>`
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
          </div>
          <div class="tp-tx-amount ${amountClass}">${sign} ${fmtMoney(t.amount)}</div>
        </article>
      `;
    }).join("");
  }

  /* === ABA 2: ASSIDUIDADE DE TREINOS & APTIDÃO PARA CAMPEONATOS === */
  async function loadAttendance() {
    if (!PS) return;
    try {
      const data = await PS.getMyAttendanceDashboard();
      state.attendance = data;
      renderAttendance(data);
    } catch (err) {
      const banner = document.getElementById("attEligibilityBanner");
      banner.className = "att-status-banner att-status-banner--warn";
      document.getElementById("attEligibilityTitle").textContent = "ASSIDUIDADE INDISPONÍVEL";
      document.getElementById("attEligibilitySub").textContent = err.message || "Erro ao consultar frequência.";
    }
  }

  function renderMetric(prefix, obj) {
    const total = Number(obj.total || 0);
    const present = Number(obj.present || 0);
    const pct = total > 0 ? Number(obj.pct || 0) : 0;
    const minReq = Number(obj.min || 0);
    const ok = Boolean(obj.ok);

    const pctEl = document.getElementById(`att${prefix}Pct`);
    const barEl = document.getElementById(`att${prefix}Bar`);
    const cntEl = document.getElementById(`att${prefix}Count`);
    const flgEl = document.getElementById(`att${prefix}Flag`);

    pctEl.textContent = total > 0 ? `${pct}%` : "Sem registros";
    pctEl.style.color = total === 0 ? "#A3A3A3" : (ok ? "#4ADE80" : "#F87171");
    barEl.style.width = `${Math.min(100, pct)}%`;
    barEl.className = `att-bar-fill ${ok ? "att-bar-fill--ok" : "att-bar-fill--no"}`;
    cntEl.textContent = `${present} de ${total} presença(s)`;
    flgEl.textContent = total === 0 ? "Aguardando chamadas" : (ok ? `Meta ${minReq}% atingida ✓` : `Abaixo de ${minReq}%`);
    flgEl.style.color = total === 0 ? "#A3A3A3" : (ok ? "#4ADE80" : "#F87171");
  }

  function renderAttendance(data) {
    const banner = document.getElementById("attEligibilityBanner");
    const titleEl = document.getElementById("attEligibilityTitle");
    const subEl = document.getElementById("attEligibilitySub");

    if (!data || !data.linked) {
      banner.className = "att-status-banner att-status-banner--warn";
      titleEl.textContent = "CONTA AINDA NÃO VINCULADA AO ELENCO";
      subEl.textContent = "Peça à Diretoria ou ao Coach para vincular sua conta ao seu cadastro de atleta no elenco para exibir seu histórico individual de presenças.";
    } else if (!data.has_records) {
      banner.className = "att-status-banner att-status-banner--warn";
      titleEl.textContent = "AGUARDANDO REGISTROS DE TREINOS";
      subEl.textContent = `Olá, ${data.athlete_name}! Assim que a Comissão Técnica lançar as chamadas de treinos e estudos, seu percentual e status para campeonatos aparecerão aqui.`;
    } else if (data.eligible) {
      banner.className = "att-status-banner att-status-banner--ok";
      titleEl.textContent = "APTA PARA CAMPEONATOS ✓";
      subEl.textContent = `Parabéns, ${data.athlete_name}! Você está cumprindo todas as metas de assiduidade exigidas (Sábado ≥ 80%, Semana ≥ 50% e Estudos ≥ 75%).`;
    } else {
      const missing = [];
      if (!data.saturday.ok) missing.push(`Sábado (${data.saturday.pct}% / mín. 80%)`);
      if (!data.weekday.ok) missing.push(`Semana (${data.weekday.pct}% / mín. 50%)`);
      if (!data.study.ok) missing.push(`Estudos (${data.study.pct}% / mín. 75%)`);
      banner.className = "att-status-banner att-status-banner--no";
      titleEl.textContent = "NÃO APTA PARA CAMPEONATOS NO MOMENTO";
      subEl.textContent = `Atenção, ${data.athlete_name}: é necessário atingir a meta em ${missing.join(", ")} para estar apta à convocação.`;
    }

    renderMetric("Sat", (data && data.saturday) || { present: 0, total: 0, pct: 0, min: 80, ok: true });
    renderMetric("Wk",  (data && data.weekday)  || { present: 0, total: 0, pct: 0, min: 50, ok: true });
    renderMetric("St",  (data && data.study)    || { present: 0, total: 0, pct: 0, min: 75, ok: true });

    renderAttendanceCalendar();
    renderAttendanceHistory();
  }

  function renderAttendanceCalendar() {
    const grid = document.getElementById("attCalGrid");
    const label = document.getElementById("attCalMonthLabel");
    if (!grid || !label) return;

    const monthsPT = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
    label.textContent = `${monthsPT[state.calMonth]} / ${state.calYear}`;

    const sessions = (state.attendance && Array.isArray(state.attendance.sessions)) ? state.attendance.sessions : [];
    const byDate = new Map();
    sessions.forEach((s) => {
      const key = String(s.session_date || "").slice(0, 10);
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(s);
    });

    const firstDow = new Date(state.calYear, state.calMonth, 1).getDay();
    const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
    const todayIso = FS.utils.todayISO();

    const dows = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
    let html = dows.map((d) => `<div class="att-cal-dow">${d}</div>`).join("");

    for (let i = 0; i < firstDow; i++) {
      html += `<div class="att-cal-day att-cal-day--empty"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${state.calYear}-${String(state.calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const list = byDate.get(iso) || [];
      const isToday = iso === todayIso;
      const dots = list.map((s) => {
        const st = s.status || "unmarked";
        const tip = `${TYPE_LABELS[s.session_type] || s.session_type}${s.title ? " - " + s.title : ""}: ${st === "present" ? "Presente" : st === "absent" ? "Falta" : st === "justified" ? "Justificada" : "Sem chamada"}`;
        return `<span class="att-dot att-dot--${esc(st)}" title="${esc(tip)}"></span>`;
      }).join("");

      html += `
        <div class="att-cal-day ${isToday ? "att-cal-day--today" : ""}">
          <span>${day}</span>
          <div class="att-cal-dots">${dots}</div>
        </div>
      `;
    }
    grid.innerHTML = html;
  }

  function renderAttendanceHistory() {
    const listEl = document.getElementById("attHistoryList");
    if (!listEl) return;
    const sessions = (state.attendance && Array.isArray(state.attendance.sessions)) ? state.attendance.sessions : [];
    const marked = sessions.filter((s) => s.status && s.status !== "unmarked");

    if (marked.length === 0) {
      listEl.innerHTML = `<div class="tp-empty">Nenhuma chamada registrada para você ainda.</div>`;
      return;
    }

    listEl.innerHTML = marked.map((s) => {
      const st = s.status;
      const badgeCls = st === "present" ? "tp-tx-badge--income" : st === "justified" ? "tp-tx-badge--pending" : "tp-tx-badge--expense";
      const badgeTxt = st === "present" ? "Presente" : st === "justified" ? "Justificada" : "Falta";
      const cardMod = st === "present" ? "" : st === "justified" ? "tp-tx-card--pending" : "tp-tx-card--expense";

      return `
        <article class="tp-tx-card ${cardMod}" style="padding:0.85rem 1rem;">
          <div class="tp-tx-main">
            <div class="tp-tx-top">
              <span class="tp-tx-date">${esc(fmtDate(s.session_date))}</span>
              <span class="tp-tx-cat">${esc(TYPE_LABELS[s.session_type] || s.session_type)}</span>
              <span class="tp-tx-badge ${badgeCls}">${badgeTxt}</span>
            </div>
            ${s.title ? `<div class="tp-tx-desc" style="font-size:0.88rem;">${esc(s.title)}</div>` : ""}
            ${s.notes ? `<div class="tp-tx-notes">${esc(s.notes)}</div>` : ""}
          </div>
        </article>
      `;
    }).join("");
  }

  document.getElementById("btnAttCalPrev").addEventListener("click", () => {
    state.calMonth--;
    if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
    renderAttendanceCalendar();
  });

  document.getElementById("btnAttCalNext").addEventListener("click", () => {
    state.calMonth++;
    if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
    renderAttendanceCalendar();
  });

  document.getElementById("btnRefreshAttendance").addEventListener("click", loadAttendance);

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
        // Se for Coach (não admin) e entrou direto em transparencia.html sem ?view=atleta, redireciona ao Portal do Coach completo!
        const qs = new URLSearchParams(window.location.search);
        if ((info.is_coach || info.role === "coach") && !info.is_admin && qs.get("view") !== "atleta") {
          window.location.replace("coach.html");
          return;
        }

        const displayName = info.full_name || (info.is_admin ? "Diretoria Big Valley" : "Atleta Big Valley");
        document.getElementById("tpUserAvatar").textContent = getInitials(displayName);
        document.getElementById("tpUserName").textContent = displayName;
        document.getElementById("tpUserEmail").textContent = info.email || "";

        const rolePill = document.getElementById("tpUserRolePill");
        const adminBtn = document.getElementById("tpAdminShortcut");
        const coachBtn = document.getElementById("tpCoachShortcut");

        if (info.is_admin) {
          rolePill.textContent = "Diretoria / Admin";
          rolePill.classList.add("tp-role-pill--admin");
          adminBtn.classList.remove("tp-hidden");
          coachBtn.classList.remove("tp-hidden");
        } else if (info.is_coach || info.role === "coach") {
          rolePill.textContent = "Coach / Comissão Técnica";
          rolePill.classList.add("tp-role-pill--admin");
          adminBtn.classList.add("tp-hidden");
          coachBtn.classList.remove("tp-hidden");
        } else {
          rolePill.textContent = "Atleta Aprovada";
          rolePill.classList.remove("tp-role-pill--admin");
          adminBtn.classList.add("tp-hidden");
          coachBtn.classList.add("tp-hidden");
        }

        showView("dashboard");
        await loadReport();
        if (state.activePortalTab === "attendance") {
          await loadAttendance();
        }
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

  /* === CRIAR CONTA (ATLETA OU COACH) === */
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlerts();

    const requestedRole = document.getElementById("tpSignRole").value || "athlete";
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
      const res = PS
        ? await PS.portalSignUp({ fullName, email, whatsapp, password, requestedRole })
        : await FS.athleteSignUp({ fullName, email, whatsapp, password });
      signupForm.reset();

      if (res && res.session) {
        await syncSession();
      } else {
        const label = requestedRole === "coach" ? "Coach" : "Atleta";
        renderStatusView(
          "pending",
          `Cadastro de ${fullName} (${label}) enviado com sucesso! A Diretoria do Tremembé Big Valley já recebeu sua solicitação. Assim que for aprovada, entre usando seu e-mail e senha.`
        );
      }
    } catch (err) {
      showError(err.message || "Não foi possível criar a conta.");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Solicitar Acesso";
    }
  });

  /* === LOGOUT & STATUS === */
  async function doLogout() {
    await FS.athleteSignOut();
    state.report = null;
    state.attendance = null;
    state.activeFilter = "all";
    clearAlerts();
    showView("auth");
    switchAuthTab("login");
  }

  document.getElementById("btnTpLogout").addEventListener("click", doLogout);
  document.getElementById("btnTpStatusLogout").addEventListener("click", doLogout);
  document.getElementById("btnTpRefreshStatus").addEventListener("click", syncSession);

  /* === FILTROS E PDF (SOMENTE MÊS ATUAL) === */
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
    const periodLabel = FS.utils.formatMonthLabel(state.currentMonth);
    const currentMonthTx = (state.report.transactions || []).filter((t) => {
      const refM = t.reference_month || String(t.transaction_date || "").slice(0, 7);
      return refM === state.currentMonth;
    });

    window.exportFinancePDF({
      periodLabel,
      cashBalance: state.report.cash_balance,
      periodIncome: state.report.period_income,
      periodExpense: state.report.period_expense,
      pendingExpenses: state.report.pending_expenses,
      transactions: currentMonthTx,
      anonymizeAthletes: true
    });
  });

  syncSession();
})();

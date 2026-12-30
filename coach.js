/* ============================================================================
   CONTROLADOR DO PORTAL DO COACH - TREMEMBÉ BIG VALLEY
   - Login / Solicitação de conta de Coach (aprovada pelo Admin)
   - Cadastro de atletas com geração automática de mensalidade R$ 50,00 (dia 10)
   - Controle de frequência (Sábado 80% / Semana 50% / Estudos 75% -> Campeonatos)
   ============================================================================ */

(function () {
  const FS = window.FinanceStore;
  const PS = window.PlatformStore;
  if (!FS || !PS) return;

  const $ = (id) => document.getElementById(id);

  const cState = {
    user: null,
    athletes: [],
    sessions: [],
    attendance: [],
    activeTab: "roster",
    rosterFilter: "all",
    rosterSearch: "",
    sessionFilter: "all",
    selectedSessionId: null,
    rollDraft: new Map() // athlete_id -> 'present' | 'absent' | 'justified'
  };

  const TYPE_LABELS = {
    saturday: "Sábado (80%)",
    weekday: "Semana (50%)",
    study: "Estudo (75%)"
  };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
    if (!parts.length) return "BV";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function showView(v) {
    $("coachAuthView").classList.toggle("tp-hidden", v !== "auth");
    $("coachStatusView").classList.toggle("tp-hidden", v !== "status");
    $("coachDashboardView").classList.toggle("tp-hidden", v !== "dashboard");
  }

  function flashSuccess(msg) {
    const el = $("coachFlashSuccess");
    el.textContent = msg;
    el.classList.add("show");
    window.setTimeout(() => el.classList.remove("show"), 5000);
  }

  function showAuthError(msg) {
    $("coachAuthSuccess").classList.remove("show");
    $("coachAuthError").textContent = msg;
    $("coachAuthError").classList.add("show");
  }

  function clearAuthAlerts() {
    $("coachAuthError").classList.remove("show");
    $("coachAuthSuccess").classList.remove("show");
  }

  /* === MENU MOBILE === */
  const mobileToggle = $("mobileToggle");
  const headerNav = $("headerNav");
  if (mobileToggle && headerNav) {
    mobileToggle.addEventListener("click", () => {
      mobileToggle.classList.toggle("active");
      headerNav.classList.toggle("active");
    });
  }

  /* === ABAS LOGIN / CADASTRO === */
  function switchAuthTab(tab) {
    clearAuthAlerts();
    const isLogin = tab === "login";
    $("coachTabLogin").classList.toggle("active", isLogin);
    $("coachTabSignup").classList.toggle("active", !isLogin);
    $("coachLoginForm").classList.toggle("tp-hidden", !isLogin);
    $("coachSignupForm").classList.toggle("tp-hidden", isLogin);
  }

  $("coachTabLogin").addEventListener("click", () => switchAuthTab("login"));
  $("coachTabSignup").addEventListener("click", () => switchAuthTab("signup"));
  $("coachSignWhatsapp").addEventListener("input", (e) => { e.target.value = maskPhone(e.target.value); });
  $("caWhatsapp").addEventListener("input", (e) => { e.target.value = maskPhone(e.target.value); });

  /* === CÁLCULO DE ASSIDUIDADE POR ATLETA (SÁB 80% / SEM 50% / EST 75%) === */
  function computeAthleteStats(athleteId) {
    const sessionTypeById = new Map(cState.sessions.map((s) => [s.id, s.session_type]));
    const counts = {
      saturday: { present: 0, total: 0 },
      weekday: { present: 0, total: 0 },
      study: { present: 0, total: 0 }
    };

    cState.attendance.forEach((a) => {
      if (a.athlete_id !== athleteId) return;
      const t = sessionTypeById.get(a.session_id);
      if (!t || !counts[t]) return;
      counts[t].total++;
      if (a.status === "present") counts[t].present++;
    });

    const satPct = counts.saturday.total ? Math.round((counts.saturday.present / counts.saturday.total) * 1000) / 10 : null;
    const wkPct = counts.weekday.total ? Math.round((counts.weekday.present / counts.weekday.total) * 1000) / 10 : null;
    const stPct = counts.study.total ? Math.round((counts.study.present / counts.study.total) * 1000) / 10 : null;

    const satOk = satPct === null || satPct >= 80;
    const wkOk = wkPct === null || wkPct >= 50;
    const stOk = stPct === null || stPct >= 75;
    const hasRecords = (counts.saturday.total + counts.weekday.total + counts.study.total) > 0;

    return {
      counts,
      satPct,
      wkPct,
      stPct,
      satOk,
      wkOk,
      stOk,
      hasRecords,
      eligible: satOk && wkOk && stOk
    };
  }

  /* === CARREGAR DADOS DO COACH === */
  async function loadCoachData() {
    try {
      const [athletes, sessions, attendance] = await Promise.all([
        FS.listAthletes(),
        PS.listTrainingSessions(),
        PS.listAllAttendance()
      ]);
      cState.athletes = athletes;
      cState.sessions = sessions;
      cState.attendance = attendance;

      if (!cState.selectedSessionId && sessions.length > 0) {
        cState.selectedSessionId = sessions[0].id;
      } else if (cState.selectedSessionId && !sessions.some((s) => s.id === cState.selectedSessionId)) {
        cState.selectedSessionId = sessions.length ? sessions[0].id : null;
      }

      renderCoachKpis();
      renderRosterList();
      renderSessionsList();
      renderRollCall();
    } catch (err) {
      $("coachRosterList").innerHTML = `<div class="tp-empty" style="color:#FCA5A5;">Erro ao carregar dados do Coach: ${esc(err.message)}</div>`;
    }
  }

  function renderCoachKpis() {
    const active = cState.athletes.filter((a) => a.active);
    let eligibleCount = 0;
    let notEligibleCount = 0;

    active.forEach((a) => {
      const st = computeAthleteStats(a.id);
      if (st.eligible) eligibleCount++;
      else notEligibleCount++;
    });

    const satSess = cState.sessions.filter((s) => s.session_type === "saturday").length;
    const wkSess = cState.sessions.filter((s) => s.session_type === "weekday").length;
    const stSess = cState.sessions.filter((s) => s.session_type === "study").length;

    $("ckpiActive").textContent = String(active.length);
    $("ckpiTotalSub").textContent = `${cState.athletes.length} cadastrada(s) no elenco`;
    $("ckpiEligible").textContent = String(eligibleCount);
    $("ckpiNotEligible").textContent = String(notEligibleCount);
    $("ckpiSessions").textContent = String(cState.sessions.length);
    $("ckpiSessionsSub").textContent = `${satSess} sáb • ${wkSess} sem • ${stSess} est`;
  }

  function renderRosterList() {
    const listEl = $("coachRosterList");
    const q = cState.rosterSearch.trim().toLowerCase();

    const filtered = cState.athletes.filter((a) => {
      const st = computeAthleteStats(a.id);
      if (cState.rosterFilter === "eligible" && (!a.active || !st.eligible)) return false;
      if (cState.rosterFilter === "not_eligible" && (!a.active || st.eligible)) return false;
      if (!q) return true;
      return [a.full_name, a.position, a.jersey_number, a.email].join(" ").toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="tp-empty">Nenhuma atleta encontrada. Clique em <strong>+ Cadastrar Nova Atleta</strong> para adicionar ao elenco (já gera mensalidade R$ 50,00 automática todo mês).</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((a) => {
      const st = computeAthleteStats(a.id);
      const cardMod = !a.active ? "" : (st.eligible ? "" : "tp-tx-card--expense");
      const eligBadge = !a.active
        ? `<span class="tp-tx-badge" style="background:rgba(255,255,255,0.08);color:#A3A3A3;">Inativa</span>`
        : !st.hasRecords
          ? `<span class="tp-tx-badge tp-tx-badge--pending">Sem chamadas</span>`
          : st.eligible
            ? `<span class="tp-tx-badge tp-tx-badge--income">Apta p/ Campeonatos ✓</span>`
            : `<span class="tp-tx-badge tp-tx-badge--expense">Abaixo da Meta</span>`;

      const posTag = a.position ? `<span class="tp-tx-cat">${esc(a.position)}${a.jersey_number ? " #" + esc(a.jersey_number) : ""}</span>` : (a.jersey_number ? `<span class="tp-tx-cat">#${esc(a.jersey_number)}</span>` : "");
      const waHtml = a.whatsapp
        ? `<a href="https://wa.me/55${String(a.whatsapp).replace(/\D/g, "")}" target="_blank" rel="noopener noreferrer" style="color:#4ADE80;text-decoration:none;font-size:0.78rem;font-weight:700;">${esc(maskPhone(a.whatsapp))} ↗</a>`
        : "";

      const satText = st.satPct === null ? "Sáb: —" : `Sáb: ${st.satPct}% (${st.counts.saturday.present}/${st.counts.saturday.total})`;
      const wkText = st.wkPct === null ? "Sem: —" : `Sem: ${st.wkPct}% (${st.counts.weekday.present}/${st.counts.weekday.total})`;
      const stText = st.stPct === null ? "Est: —" : `Est: ${st.stPct}% (${st.counts.study.present}/${st.counts.study.total})`;

      const avatarInner = a.photo_url
        ? `<img src="${esc(a.photo_url)}" alt="${esc(a.full_name)}">`
        : esc(getInitials(a.full_name));

      return `
        <article class="tp-tx-card ${cardMod}">
          <div class="tp-tx-main">
            <div class="tp-tx-top">
              <button type="button" class="coach-athlete-link btn-coach-view-ath" data-id="${a.id}" title="Ver ficha completa da atleta">
                <span class="coach-mini-avatar">${avatarInner}</span>
                <span class="coach-athlete-link-name">${esc(a.full_name)}</span>
              </button>
              ${posTag}
              ${eligBadge}
              ${waHtml}
            </div>
            <div class="coach-roster-pills">
              <span class="coach-mini-pill ${st.satPct !== null ? (st.satOk ? "coach-mini-pill--ok" : "coach-mini-pill--no") : ""}">${satText}</span>
              <span class="coach-mini-pill ${st.wkPct !== null ? (st.wkOk ? "coach-mini-pill--ok" : "coach-mini-pill--no") : ""}">${wkText}</span>
              <span class="coach-mini-pill ${st.stPct !== null ? (st.stOk ? "coach-mini-pill--ok" : "coach-mini-pill--no") : ""}">${stText}</span>
              <span class="coach-mini-pill">Mensalidade: R$ ${Number(a.monthly_fee || 50).toFixed(2).replace(".", ",")} (dia ${a.due_day || 10})</span>
            </div>
          </div>
          <button type="button" class="tp-btn-outline btn-coach-edit-ath" data-id="${a.id}" style="padding:0.48rem 0.9rem;font-size:0.74rem;">Editar</button>
        </article>
      `;
    }).join("");

    listEl.querySelectorAll(".btn-coach-view-ath").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ath = cState.athletes.find((x) => x.id === btn.dataset.id);
        if (ath) openAthleteCardPopup(ath);
      });
    });

    listEl.querySelectorAll(".btn-coach-edit-ath").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ath = cState.athletes.find((x) => x.id === btn.dataset.id);
        if (ath) openAthleteModal(ath);
      });
    });
  }

  /* === SESSÕES & CHAMADA === */
  function renderSessionsList() {
    const listEl = $("coachSessionsList");
    const filtered = cState.sessions.filter((s) => cState.sessionFilter === "all" || s.session_type === cState.sessionFilter);

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="tp-empty">Nenhuma sessão encontrada. Clique em <strong>+ Nova Chamada</strong>.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((s) => {
      const isSelected = s.id === cState.selectedSessionId;
      const markedCount = cState.attendance.filter((a) => a.session_id === s.id).length;
      const presentCount = cState.attendance.filter((a) => a.session_id === s.id && a.status === "present").length;

      return `
        <div class="coach-session-item ${isSelected ? "active" : ""}" data-sid="${s.id}">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
              <strong style="font-size:0.88rem;color:#fff;">${esc(fmtDate(s.session_date))}</strong>
              <span class="tp-tx-cat">${esc(TYPE_LABELS[s.session_type] || s.session_type)}</span>
            </div>
            <div style="font-size:0.78rem;color:var(--tp-muted);margin-top:0.25rem;">
              ${s.title ? esc(s.title) + " • " : ""}${presentCount}/${markedCount} presente(s)
            </div>
          </div>
          <button type="button" class="tp-btn-outline btn-del-session" data-sid="${s.id}" title="Excluir sessão" style="padding:0.32rem 0.55rem;font-size:0.75rem;border-color:rgba(239,68,68,0.4);color:#FCA5A5;">×</button>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".coach-session-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest(".btn-del-session")) return;
        cState.selectedSessionId = el.dataset.sid;
        renderSessionsList();
        renderRollCall();
      });
    });

    listEl.querySelectorAll(".btn-del-session").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!window.confirm("Deseja excluir esta sessão e todos os registros de presença dela?")) return;
        try {
          await PS.deleteTrainingSession(btn.dataset.sid);
          await loadCoachData();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  function renderRollCall() {
    const sess = cState.sessions.find((s) => s.id === cState.selectedSessionId);
    const listEl = $("coachRollList");
    const actionsEl = $("coachRollActions");

    if (!sess) {
      $("coachRollTitle").textContent = "SELECIONE OU CRIE UMA SESSÃO";
      $("coachRollSub").textContent = "Crie uma chamada (Sábado, Semana ou Estudos) para marcar a frequência do elenco.";
      actionsEl.classList.add("tp-hidden");
      listEl.innerHTML = `<div class="tp-empty">Nenhuma sessão selecionada.</div>`;
      return;
    }

    $("coachRollTitle").textContent = `CHAMADA • ${fmtDate(sess.session_date)} (${TYPE_LABELS[sess.session_type] || sess.session_type})`;
    $("coachRollSub").textContent = sess.title || "Marque Presente, Falta ou Justificada para cada atleta e clique em Salvar Chamada.";
    actionsEl.classList.remove("tp-hidden");

    const activeAthletes = cState.athletes.filter((a) => a.active);
    if (activeAthletes.length === 0) {
      listEl.innerHTML = `<div class="tp-empty">Nenhuma atleta ativa cadastrada ainda. Cadastre na aba Elenco &amp; Cadastro.</div>`;
      return;
    }

    // Popula rascunho da chamada atual a partir do banco
    cState.rollDraft = new Map();
    const existingMap = new Map();
    cState.attendance.forEach((a) => {
      if (a.session_id === sess.id) existingMap.set(a.athlete_id, a.status);
    });
    activeAthletes.forEach((a) => {
      cState.rollDraft.set(a.id, existingMap.get(a.id) || "present");
    });

    renderRollRows(activeAthletes);
  }

  function renderRollRows(activeAthletes) {
    const listEl = $("coachRollList");
    listEl.innerHTML = activeAthletes.map((a) => {
      const st = cState.rollDraft.get(a.id) || "present";
      return `
        <div class="coach-roll-row" data-aid="${a.id}">
          <div>
            <div class="coach-roll-name">${esc(a.full_name)}</div>
            <div class="coach-roll-sub">${esc(a.position || "Atleta")}${a.jersey_number ? " • #" + esc(a.jersey_number) : ""}</div>
          </div>
          <div class="coach-status-group">
            <button type="button" class="coach-st-btn ${st === "present" ? "active-present" : ""}" data-aid="${a.id}" data-st="present">Presente</button>
            <button type="button" class="coach-st-btn ${st === "absent" ? "active-absent" : ""}" data-aid="${a.id}" data-st="absent">Falta</button>
            <button type="button" class="coach-st-btn ${st === "justified" ? "active-justified" : ""}" data-aid="${a.id}" data-st="justified">Justificada</button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".coach-st-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        cState.rollDraft.set(btn.dataset.aid, btn.dataset.st);
        const row = btn.closest(".coach-roll-row");
        row.querySelectorAll(".coach-st-btn").forEach((b) => {
          b.classList.remove("active-present", "active-absent", "active-justified");
        });
        btn.classList.add(`active-${btn.dataset.st}`);
      });
    });
  }

  $("btnMarkAllPresent").addEventListener("click", () => {
    const activeAthletes = cState.athletes.filter((a) => a.active);
    activeAthletes.forEach((a) => cState.rollDraft.set(a.id, "present"));
    renderRollRows(activeAthletes);
  });

  $("btnSaveRollCall").addEventListener("click", async () => {
    if (!cState.selectedSessionId) return;
    const btn = $("btnSaveRollCall");
    btn.disabled = true;
    btn.textContent = "Salvando...";
    try {
      const records = [];
      cState.rollDraft.forEach((status, athlete_id) => {
        records.push({ athlete_id, status });
      });
      await PS.upsertAttendanceBatch(cState.selectedSessionId, records);
      await loadCoachData();
      flashSuccess("Chamada salva com sucesso! O dashboard de assiduidade das atletas foi atualizado automaticamente.");
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Salvar Chamada →";
    }
  });

  /* === POP-UP CARD / FICHA DA ATLETA === */
  let viewingAthlete = null;

  function calcAge(birthIso, directAge) {
    if (birthIso && /^\d{4}-\d{2}-\d{2}/.test(birthIso)) {
      const [y, m, d] = birthIso.slice(0, 10).split("-").map(Number);
      const today = new Date();
      let age = today.getFullYear() - y;
      if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) {
        age--;
      }
      if (age > 0 && age < 110) return String(age);
    }
    if (directAge && Number(directAge) > 0) return String(directAge);
    return "—";
  }

  function openAthleteCardPopup(ath) {
    viewingAthlete = ath;
    const jerseyStr = ath.jersey_number ? ` <span>#${esc(ath.jersey_number)}</span>` : "";
    $("acCardTitle").innerHTML = `${esc(ath.full_name)}${jerseyStr}`;

    $("acCardPhoto").innerHTML = ath.photo_url
      ? `<img src="${esc(ath.photo_url)}" alt="${esc(ath.full_name)}">`
      : esc(getInitials(ath.full_name));

    $("acCardPos").textContent = ath.position || "—";
    $("acCardHeight").textContent = ath.height || "—";
    $("acCardAge").textContent = calcAge(ath.birth_date, ath.age);

    const tests = Array.isArray(ath.physical_tests) ? ath.physical_tests.filter((t) => t && (t.name || t.value)) : [];
    const testsGrid = $("acCardTestsGrid");
    if (tests.length === 0) {
      testsGrid.innerHTML = `<div style="grid-column:1/-1;font-size:0.82rem;color:#94A3B8;padding:0.5rem 0;">Nenhum teste físico lançado ainda. Clique em <strong>Editar Ficha / Foto</strong> para adicionar os testes.</div>`;
    } else {
      testsGrid.innerHTML = tests.map((t) => `
        <div class="ath-test-box">
          <span class="ath-test-name">${esc(t.name || "Teste")}</span>
          <span class="ath-test-val">${esc(t.value || "—")}</span>
        </div>
      `).join("");
    }

    const extraParts = [];
    if (ath.whatsapp) {
      extraParts.push(`<a href="https://wa.me/55${String(ath.whatsapp).replace(/\D/g, "")}" target="_blank" rel="noopener noreferrer" style="color:#4ADE80;text-decoration:none;font-weight:700;">WhatsApp: ${esc(maskPhone(ath.whatsapp))} ↗</a>`);
    }
    if (ath.email) extraParts.push(esc(ath.email));
    $("acCardExtraMeta").innerHTML = extraParts.join(" • ") || "Big Valley • Ficha Individual";

    $("coachAthleteCardModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeAthleteCardPopup() {
    $("coachAthleteCardModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  if ($("closeCoachAthleteCardModal")) $("closeCoachAthleteCardModal").addEventListener("click", closeAthleteCardPopup);
  if ($("btnAcCardClose")) $("btnAcCardClose").addEventListener("click", closeAthleteCardPopup);
  if ($("coachAthleteCardModal")) {
    $("coachAthleteCardModal").addEventListener("click", (e) => { if (e.target === $("coachAthleteCardModal")) closeAthleteCardPopup(); });
  }
  if ($("btnAcCardEdit")) {
    $("btnAcCardEdit").addEventListener("click", () => {
      const ath = viewingAthlete;
      closeAthleteCardPopup();
      if (ath) openAthleteModal(ath);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("coachAthleteCardModal") && $("coachAthleteCardModal").classList.contains("open")) {
      closeAthleteCardPopup();
    }
  });

  /* === EDITOR DE TESTES FÍSICOS + FOTO NO MODAL DE ATLETA === */
  function appendPhysicalTestRow(name = "", value = "") {
    const wrap = $("caPhysicalTestsRows");
    const row = document.createElement("div");
    row.className = "ath-test-edit-row";
    row.innerHTML = `
      <input type="text" class="tp-input ca-test-name" placeholder="Ex.: 40 jardas, Salto, Shuttle..." value="${esc(name)}" style="padding:0.45rem 0.65rem;font-size:0.8rem;">
      <input type="text" class="tp-input ca-test-val" placeholder="Resultado" value="${esc(value)}" style="padding:0.45rem 0.65rem;font-size:0.8rem;">
      <button type="button" class="tp-btn-outline btn-rem-test" title="Remover" style="padding:0.4rem;font-size:0.8rem;color:#FCA5A5;border-color:rgba(239,68,68,0.4);">×</button>
    `;
    row.querySelector(".btn-rem-test").addEventListener("click", () => row.remove());
    wrap.appendChild(row);
  }

  function collectPhysicalTests() {
    const out = [];
    document.querySelectorAll("#caPhysicalTestsRows .ath-test-edit-row").forEach((row) => {
      const name = row.querySelector(".ca-test-name").value.trim();
      const value = row.querySelector(".ca-test-val").value.trim();
      if (name || value) out.push({ name, value });
    });
    return out;
  }

  if ($("btnAddPhysicalTest")) {
    $("btnAddPhysicalTest").addEventListener("click", () => appendPhysicalTestRow("", ""));
  }

  if ($("caPhotoFile")) {
    $("caPhotoFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      $("caPhotoPreview").innerHTML = `<img src="${url}" alt="Prévia">`;
    });
  }

  /* === MODAL ATLETA (CADASTRO COM MENSALIDADE AUTOMÁTICA R$ 50 + FICHA/FOTO/TESTES) === */
  function openAthleteModal(ath) {
    $("coachAthleteError").classList.remove("show");
    $("coachAthleteForm").reset();
    $("caEditId").value = ath ? ath.id : "";
    $("caPhotoUrl").value = ath ? (ath.photo_url || "") : "";
    $("caPhotoPreview").innerHTML = (ath && ath.photo_url)
      ? `<img src="${esc(ath.photo_url)}" alt="${esc(ath.full_name)}">`
      : esc(getInitials(ath ? ath.full_name : "BV"));

    $("coachAthleteModalTitle").textContent = ath ? "EDITAR FICHA DA ATLETA" : "CADASTRAR NOVA ATLETA";
    $("caName").value = ath ? ath.full_name : "";
    $("caWhatsapp").value = ath ? maskPhone(ath.whatsapp || "") : "";
    $("caEmail").value = ath ? (ath.email || "") : "";
    $("caPosition").value = ath ? (ath.position || "") : "";
    $("caJersey").value = ath ? (ath.jersey_number || "") : "";
    $("caHeight").value = ath ? (ath.height || "") : "";
    $("caAge").value = ath && ath.age ? ath.age : "";
    $("caBirthDate").value = ath && ath.birth_date ? String(ath.birth_date).slice(0, 10) : "";
    $("caFee").value = ath ? Number(ath.monthly_fee || 50).toFixed(2) : "50.00";
    $("caDueDay").value = ath ? (ath.due_day || 10) : 10;
    $("caStartMonth").value = FS.utils.currentYearMonth();
    $("caMonthsCount").value = "12";
    $("caActive").value = ath ? String(ath.active !== false) : "true";

    $("caPhysicalTestsRows").innerHTML = "";
    const existingTests = (ath && Array.isArray(ath.physical_tests) && ath.physical_tests.length)
      ? ath.physical_tests
      : [{ name: "Teste 1", value: "" }, { name: "Teste 2", value: "" }, { name: "Teste 3", value: "" }];
    existingTests.forEach((t) => appendPhysicalTestRow(t.name || "", t.value || ""));

    $("caAutoFeeBox").classList.toggle("tp-hidden", Boolean(ath));
    $("caActiveField").classList.toggle("tp-hidden", !ath);
    $("btnSaveCoachAthlete").querySelector("span").textContent = ath ? "Salvar Alterações →" : "Salvar e Gerar Mensalidades →";

    $("coachAthleteModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeAthleteModal() {
    $("coachAthleteModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnCoachNewAthlete").addEventListener("click", () => openAthleteModal(null));
  $("closeCoachAthleteModal").addEventListener("click", closeAthleteModal);
  $("coachAthleteModal").addEventListener("click", (e) => { if (e.target === $("coachAthleteModal")) closeAthleteModal(); });

  $("coachAthleteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("coachAthleteError").classList.remove("show");
    const btn = $("btnSaveCoachAthlete");
    btn.disabled = true;
    try {
      let photoUrl = $("caPhotoUrl").value.trim();
      const photoFile = $("caPhotoFile") && $("caPhotoFile").files && $("caPhotoFile").files[0];
      if (photoFile && window.PhasesStore && window.PhasesStore.uploadTeamMedia) {
        photoUrl = await window.PhasesStore.uploadTeamMedia("athletes", photoFile, photoFile.name, photoFile.type);
      }

      const physicalTests = collectPhysicalTests();
      const height = $("caHeight").value.trim();
      const birthDate = $("caBirthDate").value || null;
      const age = $("caAge").value ? parseInt($("caAge").value, 10) : null;

      const editId = $("caEditId").value.trim();
      if (editId) {
        await PS.updateAthleteProfile(editId, {
          full_name: $("caName").value,
          whatsapp: $("caWhatsapp").value,
          email: $("caEmail").value,
          position: $("caPosition").value,
          jersey_number: $("caJersey").value,
          photo_url: photoUrl,
          height,
          birth_date: birthDate,
          age,
          physical_tests: physicalTests,
          monthly_fee: $("caFee").value,
          due_day: $("caDueDay").value,
          active: $("caActive").value === "true"
        });
        closeAthleteModal();
        await loadCoachData();
        flashSuccess("Ficha da atleta atualizada com sucesso!");
      } else {
        const res = await PS.createAthleteWithAutoFees({
          fullName: $("caName").value,
          whatsapp: $("caWhatsapp").value,
          email: $("caEmail").value,
          position: $("caPosition").value,
          jerseyNumber: $("caJersey").value,
          monthlyFee: $("caFee").value,
          dueDay: $("caDueDay").value,
          monthsCount: $("caMonthsCount").value,
          startMonth: $("caStartMonth").value
        });
        if (res && res.athlete && res.athlete.id && (photoUrl || height || birthDate || age || physicalTests.length)) {
          await PS.updateAthleteProfile(res.athlete.id, {
            full_name: $("caName").value,
            whatsapp: $("caWhatsapp").value,
            email: $("caEmail").value,
            position: $("caPosition").value,
            jersey_number: $("caJersey").value,
            photo_url: photoUrl,
            height,
            birth_date: birthDate,
            age,
            physical_tests: physicalTests,
            monthly_fee: $("caFee").value,
            due_day: $("caDueDay").value,
            active: true
          });
        }
        closeAthleteModal();
        await loadCoachData();
        flashSuccess(`Atleta cadastrada! ${res.generated_fees || 12} mensalidades automáticas de R$ ${Number($("caFee").value || 50).toFixed(2).replace(".", ",")} (dia ${$("caDueDay").value || 10}) foram geradas no Financeiro.`);
      }
    } catch (err) {
      $("coachAthleteError").textContent = err.message || "Erro ao salvar atleta.";
      $("coachAthleteError").classList.add("show");
    } finally {
      btn.disabled = false;
    }
  });

  /* === MODAL NOVA SESSÃO === */
  function openSessionModal() {
    $("coachSessionError").classList.remove("show");
    $("coachSessionForm").reset();
    $("csDate").value = PS.todayISO();
    const dow = new Date().getDay();
    $("csType").value = dow === 6 ? "saturday" : "weekday";
    $("coachSessionModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeSessionModal() {
    $("coachSessionModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  $("btnCoachNewSession").addEventListener("click", openSessionModal);
  $("closeCoachSessionModal").addEventListener("click", closeSessionModal);
  $("coachSessionModal").addEventListener("click", (e) => { if (e.target === $("coachSessionModal")) closeSessionModal(); });

  $("coachSessionForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("coachSessionError").classList.remove("show");
    const btn = $("btnSaveCoachSession");
    btn.disabled = true;
    try {
      const created = await PS.createTrainingSession({
        sessionDate: $("csDate").value,
        sessionType: $("csType").value,
        title: $("csTitle").value
      });
      cState.selectedSessionId = created.id;
      closeSessionModal();
      await loadCoachData();
    } catch (err) {
      $("coachSessionError").textContent = err.message || "Erro ao criar sessão.";
      $("coachSessionError").classList.add("show");
    } finally {
      btn.disabled = false;
    }
  });

  /* === MÓDULOS FASES 2, 3 E 4 === */
  let studyCtrl = null;
  let playbookCtrl = null;
  let videoInited = false;

  function ensureModuleMounted(tab) {
    if (tab === "study") {
      if (!studyCtrl && window.initCoachStudyManager) {
        studyCtrl = window.initCoachStudyManager("coachStudyMount");
      }
      if (studyCtrl && studyCtrl.load) studyCtrl.load();
    } else if (tab === "playbook") {
      if (!playbookCtrl && window.initCoachPlaybookStudio) {
        playbookCtrl = window.initCoachPlaybookStudio("coachPlaybookMount");
      }
      if (playbookCtrl && playbookCtrl.load) playbookCtrl.load();
    } else if (tab === "video") {
      if (!videoInited && window.initCoachVideoStudio) {
        window.initCoachVideoStudio("coachVideoMount");
        videoInited = true;
      }
    }
  }

  const COACH_TAB_LABELS = {
    roster: "Painéis: Elenco & Cadastro",
    attendance: "Painéis: Frequência & Chamada",
    study: "Painéis: Espaço de Estudo",
    playbook: "Painéis: Jogadas & Wrist",
    video: "Painéis: Estúdio de Vídeo"
  };

  function switchCoachTab(tab) {
    cState.activeTab = tab;
    document.querySelectorAll("[data-coachtab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.coachtab === tab);
    });
    $("coachPanelRoster").classList.toggle("tp-hidden", tab !== "roster");
    $("coachPanelAttendance").classList.toggle("tp-hidden", tab !== "attendance");
    $("coachPanelStudy").classList.toggle("tp-hidden", tab !== "study");
    $("coachPanelPlaybook").classList.toggle("tp-hidden", tab !== "playbook");
    $("coachPanelVideo").classList.toggle("tp-hidden", tab !== "video");
    if ($("coachKpiGrid")) {
      $("coachKpiGrid").classList.toggle("tp-hidden", tab !== "roster" && tab !== "attendance");
    }
    if ($("coachDropdownLabel")) {
      $("coachDropdownLabel").textContent = COACH_TAB_LABELS[tab] || "Painéis: Portal do Coach";
    }
    ensureModuleMounted(tab);
  }

  /* === ABAS & FILTROS === */
  document.querySelectorAll("[data-coachtab]").forEach((btn) => {
    btn.addEventListener("click", () => switchCoachTab(btn.dataset.coachtab));
  });

  document.querySelectorAll("[data-rfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-rfilter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      cState.rosterFilter = btn.dataset.rfilter;
      renderRosterList();
    });
  });

  $("coachRosterSearch").addEventListener("input", (e) => {
    cState.rosterSearch = e.target.value;
    renderRosterList();
  });

  document.querySelectorAll("[data-sfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-sfilter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      cState.sessionFilter = btn.dataset.sfilter;
      renderSessionsList();
    });
  });

  /* === VERIFICAR SESSÃO === */
  async function syncSession() {
    try {
      const info = await FS.getMyPortalStatus();
      cState.user = info;

      if (!info || !info.authenticated) {
        showView("auth");
        return;
      }

      if (info.is_admin || info.is_coach) {
        const displayName = info.full_name || "Comissão Técnica";
        $("coachUserAvatar").textContent = getInitials(displayName);
        $("coachUserName").textContent = displayName;
        $("coachUserEmail").textContent = info.email || "";
        $("coachRolePill").textContent = info.is_admin ? "Diretoria / Admin" : "Coach Aprovado";
        $("coachAdminShortcut").classList.toggle("tp-hidden", !info.is_admin);
        if ($("coachDropdownAdminLink")) {
          $("coachDropdownAdminLink").classList.toggle("tp-hidden", !info.is_admin);
        }
        showView("dashboard");
        await loadCoachData();
        return;
      }

      if (info.status === "approved" && info.role === "athlete") {
        $("coachStatusTitle").textContent = "ACESSO EXCLUSIVO PARA COACH / DIRETORIA";
        $("coachStatusText").textContent = "Sua conta tem perfil de Atleta. Para acessar Transparência, Assiduidade, Estudos e Playbooks, clique em 'Ir para Portal da Atleta'.";
        showView("status");
        return;
      }

      if (info.status === "rejected") {
        $("coachStatusIcon").classList.add("tp-status-icon--rejected");
        $("coachStatusTitle").textContent = "ACESSO NÃO AUTORIZADO";
        $("coachStatusText").textContent = "Sua solicitação de acesso não foi aprovada pela Diretoria.";
        showView("status");
        return;
      }

      $("coachStatusIcon").classList.remove("tp-status-icon--rejected");
      $("coachStatusTitle").textContent = "AGUARDANDO APROVAÇÃO DA DIRETORIA";
      $("coachStatusText").textContent = "Seu cadastro de Coach foi enviado. Assim que a Diretoria aprovar seu perfil no Painel Admin, o Portal do Coach será liberado.";
      showView("status");
    } catch (err) {
      showView("auth");
      showAuthError(err.message || "Erro ao verificar acesso.");
    }
  }

  $("coachLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAuthAlerts();
    const btn = $("btnCoachLogin");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Entrando...";
    try {
      await FS.athleteSignIn($("coachLoginEmail").value.trim(), $("coachLoginPassword").value);
      await syncSession();
    } catch (err) {
      showAuthError(err.message || "Não foi possível entrar.");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Entrar no Portal do Coach";
    }
  });

  $("coachSignupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAuthAlerts();
    const pwd = $("coachSignPassword").value;
    if (pwd !== $("coachSignPasswordConfirm").value) {
      showAuthError("As senhas não conferem.");
      return;
    }
    const btn = $("btnCoachSignup");
    btn.disabled = true;
    btn.querySelector("span").textContent = "Enviando...";
    try {
      const res = await PS.portalSignUp({
        fullName: $("coachSignName").value.trim(),
        email: $("coachSignEmail").value.trim(),
        whatsapp: $("coachSignWhatsapp").value.trim(),
        password: pwd,
        requestedRole: "coach"
      });
      $("coachSignupForm").reset();
      if (res && res.session) {
        await syncSession();
      } else {
        $("coachStatusTitle").textContent = "SOLICITAÇÃO DE COACH ENVIADA";
        $("coachStatusText").textContent = "Seu cadastro de Comissão Técnica foi enviado para aprovação da Diretoria no Painel Admin. Assim que aprovado, entre com seu e-mail e senha.";
        showView("status");
      }
    } catch (err) {
      showAuthError(err.message || "Erro ao criar conta.");
    } finally {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Solicitar Acesso Coach";
    }
  });

  async function doLogout() {
    await FS.athleteSignOut();
    clearAuthAlerts();
    showView("auth");
    switchAuthTab("login");
  }

  $("btnCoachLogout").addEventListener("click", doLogout);
  $("btnCoachStatusLogout").addEventListener("click", doLogout);
  $("btnCoachRefreshStatus").addEventListener("click", syncSession);

  syncSession();
})();

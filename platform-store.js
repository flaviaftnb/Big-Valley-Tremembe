/* ============================================================================
   CAMADA DE DADOS DA PLATAFORMA - TREMEMBÉ BIG VALLEY (FASE 1)
   Inventário & Empréstimos (Admin) | Elenco & Frequência (Coach) | Assiduidade (Atleta)
   Reutiliza a instância Supabase de window.FinanceStore para compartilhar a sessão.
   ============================================================================ */

(function () {
  function getClient() {
    if (window.FinanceStore && window.FinanceStore.client) {
      return window.FinanceStore.client;
    }
    const CFG = window.BIG_VALLEY_RIFA_CONFIG || { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" };
    if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase) {
      return window.supabase.createClient(CFG.SUPABASE_URL.trim(), CFG.SUPABASE_ANON_KEY.trim());
    }
    throw new Error("Supabase não configurado em rifa-config.js.");
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  const PlatformStore = {
    todayISO,

    /* ==================== PORTAL SIGNUP & REVIEW (ATLETA / COACH) ==================== */
    async portalSignUp({ fullName, email, whatsapp, password, requestedRole = "athlete" }) {
      const sb = getClient();
      const cleanName = String(fullName || "").trim();
      const cleanEmail = String(email || "").trim().toLowerCase();
      const cleanWa = String(whatsapp || "").replace(/\D/g, "");
      if (cleanName.length < 3) throw new Error("Informe seu nome completo.");
      if (!cleanEmail.includes("@")) throw new Error("Informe um e-mail válido.");
      if (!password || password.length < 6) throw new Error("A senha deve ter no mínimo 6 caracteres.");

      const portalRole = requestedRole === "coach" ? "coach_portal" : "athlete_portal";
      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            portal_role: portalRole,
            full_name: cleanName,
            whatsapp: cleanWa
          }
        }
      });
      if (error) {
        if (String(error.message).toLowerCase().includes("already registered")) {
          throw new Error("Este e-mail já está cadastrado. Use a aba Entrar.");
        }
        throw new Error(error.message);
      }
      return data;
    },

    async reviewPortalUserEx({ portalId, status, role = null, athleteId = null }) {
      const sb = getClient();
      const { data, error } = await sb.rpc("admin_review_athlete_portal", {
        p_portal_id: portalId,
        p_status: status,
        p_role: role || null,
        p_athlete_id: athleteId || null
      });
      if (error) throw new Error(error.message);
      return data;
    },

    /* ==================== INVENTÁRIO & EMPRÉSTIMOS (ADMIN) ==================== */
    async listInventoryItems() {
      const sb = getClient();
      const { data, error } = await sb
        .from("inventory_items")
        .select("*")
        .order("code", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async listInventoryLoans() {
      const sb = getClient();
      const { data, error } = await sb
        .from("inventory_loans")
        .select("*, item:inventory_items(id, code, name)")
        .order("status", { ascending: true })
        .order("loan_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async saveInventoryItem(payload) {
      const sb = getClient();
      const record = {
        code: String(payload.code || "").trim().toUpperCase(),
        name: String(payload.name || "").trim(),
        category: String(payload.category || "Equipamento").trim(),
        quantity: Math.max(0, parseInt(payload.quantity, 10) || 0),
        condition: ["novo", "bom", "avariado"].includes(payload.condition) ? payload.condition : "novo",
        is_championship_item: Boolean(payload.is_championship_item),
        can_lend: Boolean(payload.can_lend),
        notes: String(payload.notes || "").trim(),
        updated_at: new Date().toISOString()
      };
      if (!record.code) throw new Error("Informe o código do item (ex.: BV-001).");
      if (!record.name) throw new Error("Informe o nome do item.");

      if (payload.id) {
        const { data, error } = await sb
          .from("inventory_items")
          .update(record)
          .eq("id", payload.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      const { data, error } = await sb
        .from("inventory_items")
        .insert(record)
        .select()
        .single();
      if (error) {
        if (String(error.message).toLowerCase().includes("duplicate")) {
          throw new Error(`Já existe um item cadastrado com o código "${record.code}".`);
        }
        throw new Error(error.message);
      }
      return data;
    },

    async deleteInventoryItem(id) {
      const sb = getClient();
      const { error } = await sb.from("inventory_items").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    },

    async createInventoryLoan({ itemId, borrowerName, borrowerWhatsapp = "", quantity = 1, loanDate, dueDate = null, notes = "" }) {
      const sb = getClient();
      const cleanName = String(borrowerName || "").trim();
      const qty = Math.max(1, parseInt(quantity, 10) || 1);
      if (!itemId) throw new Error("Item inválido.");
      if (cleanName.length < 2) throw new Error("Informe o nome de quem está pegando o item emprestado.");

      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";

      const { data, error } = await sb
        .from("inventory_loans")
        .insert({
          item_id: itemId,
          borrower_name: cleanName,
          borrower_whatsapp: String(borrowerWhatsapp || "").replace(/\D/g, ""),
          quantity: qty,
          loan_date: loanDate || todayISO(),
          due_date: dueDate || null,
          status: "loaned",
          notes: String(notes || "").trim(),
          created_by: actor
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async returnInventoryLoan(loanId, returnCondition = "") {
      const sb = getClient();
      const { data, error } = await sb
        .from("inventory_loans")
        .update({
          status: "returned",
          returned_at: new Date().toISOString(),
          return_condition: String(returnCondition || "").trim()
        })
        .eq("id", loanId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteInventoryLoan(loanId) {
      const sb = getClient();
      const { error } = await sb.from("inventory_loans").delete().eq("id", loanId);
      if (error) throw new Error(error.message);
      return true;
    },

    /* ==================== COACH: ELENCO + GERAÇÃO AUTOMÁTICA MENSALIDADES ==================== */
    async createAthleteWithAutoFees({
      fullName,
      whatsapp = "",
      position = "",
      jerseyNumber = "",
      email = "",
      monthlyFee = 50.0,
      dueDay = 10,
      monthsCount = 12,
      startMonth = null
    }) {
      const sb = getClient();
      const { data, error } = await sb.rpc("coach_create_athlete_with_fees", {
        p_full_name: fullName,
        p_whatsapp: whatsapp,
        p_position: position,
        p_jersey_number: jerseyNumber,
        p_email: email,
        p_monthly_fee: Number(monthlyFee) || 50.0,
        p_due_day: Number(dueDay) || 10,
        p_months_count: Number(monthsCount) || 12,
        p_start_month: startMonth || null
      });
      if (error) throw new Error(error.message);
      return data;
    },

    async updateAthleteProfile(id, payload) {
      const sb = getClient();
      const record = {
        full_name: String(payload.full_name || "").trim(),
        whatsapp: String(payload.whatsapp || "").replace(/\D/g, ""),
        position: String(payload.position || "").trim(),
        jersey_number: String(payload.jersey_number || "").trim(),
        email: String(payload.email || "").trim().toLowerCase(),
        monthly_fee: Number(payload.monthly_fee) || 50.0,
        due_day: Math.min(28, Math.max(1, Number(payload.due_day) || 10)),
        active: payload.active !== false,
        updated_at: new Date().toISOString()
      };
      if (payload.photo_url !== undefined) record.photo_url = String(payload.photo_url || "").trim();
      if (payload.height !== undefined) record.height = String(payload.height || "").trim();
      if (payload.birth_date !== undefined) record.birth_date = payload.birth_date ? String(payload.birth_date).slice(0, 10) : null;
      if (payload.age !== undefined) {
        const n = parseInt(payload.age, 10);
        record.age = Number.isFinite(n) && n > 0 ? n : null;
      }
      if (Array.isArray(payload.physical_tests)) {
        record.physical_tests = payload.physical_tests
          .map((t) => ({ name: String(t.name || "").trim(), value: String(t.value || "").trim() }))
          .filter((t) => t.name || t.value);
      }

      const { data, error } = await sb
        .from("finance_athletes")
        .update(record)
        .eq("id", id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    /* ==================== COACH & ATLETA: TREINOS E ASSIDUIDADE ==================== */
    async listTrainingSessions() {
      const sb = getClient();
      const { data, error } = await sb
        .from("training_sessions")
        .select("*")
        .order("session_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async createTrainingSession({ sessionDate, sessionType, title = "", notes = "" }) {
      const sb = getClient();
      if (!sessionDate) throw new Error("Informe a data da atividade.");
      if (!["saturday", "weekday", "study"].includes(sessionType)) {
        throw new Error("Selecione o tipo (Sábado, Semana ou Estudos).");
      }
      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";

      const { data, error } = await sb
        .from("training_sessions")
        .insert({
          session_date: sessionDate,
          session_type: sessionType,
          title: String(title || "").trim(),
          notes: String(notes || "").trim(),
          created_by: actor
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteTrainingSession(sessionId) {
      const sb = getClient();
      const { error } = await sb.from("training_sessions").delete().eq("id", sessionId);
      if (error) throw new Error(error.message);
      return true;
    },

    async listAllAttendance() {
      const sb = getClient();
      const { data, error } = await sb
        .from("training_attendance")
        .select("*");
      if (error) throw new Error(error.message);
      return data || [];
    },

    async upsertAttendanceBatch(sessionId, records) {
      const sb = getClient();
      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";
      const nowIso = new Date().toISOString();

      const rows = records.map((r) => ({
        session_id: sessionId,
        athlete_id: r.athlete_id,
        status: r.status,
        notes: String(r.notes || "").trim(),
        marked_by: actor,
        updated_at: nowIso
      }));

      if (rows.length === 0) return [];
      const { data, error } = await sb
        .from("training_attendance")
        .upsert(rows, { onConflict: "session_id,athlete_id" })
        .select();
      if (error) throw new Error(error.message);
      return data || [];
    },

    async getMyAttendanceDashboard(athleteId = null) {
      const sb = getClient();
      const { data, error } = await sb.rpc("get_my_attendance_dashboard", {
        p_athlete_id: athleteId || null
      });
      if (error) throw new Error(error.message);
      return data;
    }
  };

  window.PlatformStore = PlatformStore;
})();

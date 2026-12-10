/* ============================================================================
   CAMADA DE DADOS FINANCEIRA & PORTAL DA TRANSPARÊNCIA - TREMEMBÉ BIG VALLEY
   Compartilha a mesma instância/configuração Supabase de rifa-config.js.
   ============================================================================ */

(function () {
  const CFG = window.BIG_VALLEY_RIFA_CONFIG || { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" };
  const IS_SUPABASE = Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
  const sb = IS_SUPABASE
    ? window.supabase.createClient(CFG.SUPABASE_URL.trim(), CFG.SUPABASE_ANON_KEY.trim())
    : null;

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function addMonthsISO(isoDate, monthsToAdd) {
    const parts = String(isoDate || "").split("-").map(Number);
    if (parts.length !== 3) return isoDate;
    const [y, m, d] = parts;
    const targetMonthIndex = (m - 1) + monthsToAdd;
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    const clampedDay = Math.min(d, lastDayOfMonth);
    return `${targetYear}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
  }

  function formatMonthLabel(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || "Todos os períodos";
    const [y, m] = ym.split("-");
    const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    return `${months[Number(m) - 1] || m}/${y}`;
  }

  function currentYearMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function ensureSupabase() {
    if (!IS_SUPABASE) {
      throw new Error("Supabase não configurado em rifa-config.js.");
    }
  }

  const FinanceStore = {
    isSupabase: IS_SUPABASE,
    client: sb,
    utils: {
      addMonthsISO,
      formatMonthLabel,
      currentYearMonth,
      todayISO
    },

    /* === ATLETAS (MENSALIDADES) === */
    async listAthletes() {
      ensureSupabase();
      const { data, error } = await sb
        .from("finance_athletes")
        .select("*")
        .order("active", { ascending: false })
        .order("full_name", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async saveAthlete(payload) {
      ensureSupabase();
      const record = {
        full_name: String(payload.full_name || "").trim(),
        whatsapp: String(payload.whatsapp || "").replace(/\D/g, ""),
        due_day: Math.min(28, Math.max(1, Number(payload.due_day) || 10)),
        monthly_fee: Number(payload.monthly_fee) || 50.0,
        active: payload.active !== false,
        notes: String(payload.notes || "").trim(),
        updated_at: new Date().toISOString()
      };
      if (record.full_name.length < 2) throw new Error("Informe o nome da atleta.");

      if (payload.id) {
        const { data, error } = await sb
          .from("finance_athletes")
          .update(record)
          .eq("id", payload.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await sb
        .from("finance_athletes")
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteAthlete(id) {
      ensureSupabase();
      const { error } = await sb.from("finance_athletes").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    },

    /* === LANÇAMENTOS FINANCEIROS (ENTRADAS, SAÍDAS, PARCELAS, MENSALIDADES) === */
    async listTransactions() {
      ensureSupabase();
      const { data, error } = await sb
        .from("finance_transactions")
        .select("*, athlete:finance_athletes(id, full_name)")
        .order("transaction_date", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async recordAthleteFeePayment({ athlete, referenceMonth, amount, paymentDate }) {
      ensureSupabase();
      const session = (await sb.auth.getSession()).data.session;
      const adminEmail = session && session.user ? session.user.email : "";
      const refMonth = referenceMonth || currentYearMonth();
      const txDate = paymentDate || todayISO();
      const value = Number(amount) || Number(athlete.monthly_fee) || 50.0;

      const { data, error } = await sb
        .from("finance_transactions")
        .insert({
          type: "income",
          category: "Mensalidade Atleta",
          description: `Mensalidade ${formatMonthLabel(refMonth)} — ${athlete.full_name}`,
          amount: value,
          transaction_date: txDate,
          reference_month: refMonth,
          status: "paid",
          athlete_id: athlete.id,
          is_athlete_fee: true,
          created_by: adminEmail
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async createTransactionOrInstallments({
      type,
      category,
      description,
      amount,
      transactionDate,
      status = "paid",
      installments = 1,
      amountMode = "total", // 'total' (divide) ou 'per_installment'
      firstPaid = true,
      notes = ""
    }) {
      ensureSupabase();
      const session = (await sb.auth.getSession()).data.session;
      const adminEmail = session && session.user ? session.user.email : "";

      const cleanDesc = String(description || "").trim();
      const cleanCat = String(category || "").trim();
      const numInstallments = Math.min(36, Math.max(1, parseInt(installments, 10) || 1));
      const baseAmount = Number(amount);

      if (!cleanDesc) throw new Error("Informe a descrição / destinação do lançamento.");
      if (!cleanCat) throw new Error("Informe a categoria.");
      if (!baseAmount || baseAmount <= 0) throw new Error("Informe um valor maior que zero.");

      const baseDate = transactionDate || todayISO();
      const rows = [];

      if (numInstallments === 1) {
        rows.push({
          type,
          category: cleanCat,
          description: cleanDesc,
          amount: Number(baseAmount.toFixed(2)),
          transaction_date: baseDate,
          reference_month: baseDate.slice(0, 7),
          status,
          is_athlete_fee: type === "income" && cleanCat.toLowerCase().includes("mensalidade"),
          notes: String(notes || "").trim(),
          created_by: adminEmail
        });
      } else {
        const groupId = uuid();
        const perInstallment = amountMode === "per_installment"
          ? Number(baseAmount.toFixed(2))
          : Number((baseAmount / numInstallments).toFixed(2));

        let remainder = amountMode === "total"
          ? Number((baseAmount - perInstallment * numInstallments).toFixed(2))
          : 0;

        const isAthleteFeeCategory = type === "income" && cleanCat.toLowerCase().includes("mensalidade");
        for (let i = 1; i <= numInstallments; i++) {
          let dt = addMonthsISO(baseDate, i - 1);
          if (isAthleteFeeCategory && i >= 2) {
            dt = `${dt.slice(0, 7)}-10`;
          }
          const val = i === numInstallments ? Number((perInstallment + remainder).toFixed(2)) : perInstallment;
          const itemStatus = i === 1 ? (firstPaid ? "paid" : "pending") : "pending";
          rows.push({
            type,
            category: cleanCat,
            description: `${cleanDesc} (Parcela ${i}/${numInstallments})`,
            amount: val,
            transaction_date: dt,
            reference_month: dt.slice(0, 7),
            status: itemStatus,
            is_athlete_fee: isAthleteFeeCategory,
            installment_group_id: groupId,
            installment_number: i,
            installment_total: numInstallments,
            notes: String(notes || "").trim(),
            created_by: adminEmail
          });
        }
      }

      const { data, error } = await sb.from("finance_transactions").insert(rows).select();
      if (error) throw new Error(error.message);
      return data || [];
    },

    async updateTransaction(id, patch) {
      ensureSupabase();
      const { data, error } = await sb
        .from("finance_transactions")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async updateFutureInstallments(groupId, afterNumber, patch) {
      ensureSupabase();
      if (!groupId) return [];
      const { data, error } = await sb
        .from("finance_transactions")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("installment_group_id", groupId)
        .gt("installment_number", Number(afterNumber) || 0)
        .select();
      if (error) throw new Error(error.message);
      return data || [];
    },

    async deleteTransaction(id) {
      ensureSupabase();
      const { error } = await sb.from("finance_transactions").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    },

    /* === APROVAÇÃO DE CONTAS DAS ATLETAS (PORTAL DA TRANSPARÊNCIA) === */
    async listPortalUsers() {
      ensureSupabase();
      const { data, error } = await sb
        .from("athlete_portal_users")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async reviewPortalUser(portalId, status) {
      ensureSupabase();
      const { data, error } = await sb.rpc("admin_review_athlete_portal", {
        p_portal_id: portalId,
        p_status: status
      });
      if (error) throw new Error(error.message);
      return data;
    },

    /* === PORTAL DA TRANSPARÊNCIA (LADO ATLETA) === */
    async athleteSignUp({ fullName, email, whatsapp, password }) {
      ensureSupabase();
      const cleanName = String(fullName || "").trim();
      const cleanEmail = String(email || "").trim().toLowerCase();
      const cleanWa = String(whatsapp || "").replace(/\D/g, "");
      if (cleanName.length < 3) throw new Error("Informe seu nome completo.");
      if (!cleanEmail.includes("@")) throw new Error("Informe um e-mail válido.");
      if (!password || password.length < 6) throw new Error("A senha deve ter no mínimo 6 caracteres.");

      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            portal_role: "athlete_portal",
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

    async athleteSignIn(email, password) {
      ensureSupabase();
      const cleanEmail = String(email || "").trim().toLowerCase();
      const { data, error } = await sb.auth.signInWithPassword({
        email: cleanEmail,
        password
      });
      if (error) {
        if (String(error.message).toLowerCase().includes("email not confirmed")) {
          throw new Error("Seu cadastro ainda está aguardando aprovação da Diretoria. Assim que for aprovado, seu acesso será liberado!");
        }
        if (error.message === "Invalid login credentials") {
          throw new Error("E-mail ou senha incorretos.");
        }
        throw new Error(error.message);
      }
      return data;
    },

    async athleteSignOut() {
      if (IS_SUPABASE) await sb.auth.signOut();
    },

    async getMyPortalStatus() {
      ensureSupabase();
      const { data: sData } = await sb.auth.getSession();
      if (!sData || !sData.session) return { authenticated: false };
      const { data, error } = await sb.rpc("get_my_portal_status");
      if (error) throw new Error(error.message);
      return data || { authenticated: false };
    },

    async getTransparencyReport(month = null) {
      ensureSupabase();
      const { data, error } = await sb.rpc("get_transparency_report", {
        p_month: month || null
      });
      if (error) throw new Error(error.message);
      return data;
    }
  };

  window.FinanceStore = FinanceStore;
})();

/* ============================================================================
   CAMADA DE DADOS & UTILITÁRIOS - SISTEMA DE RIFAS TREMEMBÉ BIG VALLEY
   Suporta Supabase (produção em tempo real) e fallback local de demonstração
   enquanto SUPABASE_URL / SUPABASE_ANON_KEY não forem preenchidos.
   ============================================================================ */

(function () {
  const CFG = window.BIG_VALLEY_RIFA_CONFIG || {
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    ADMIN_EMAILS: ["flavia.ftnb@gmail.com", "tremembebigvalley@gmail.com"],
    DEFAULTS: {
      TOTAL_NUMBERS: 100,
      PRICE_PER_NUMBER: 10.0,
      PIX_KEY: "(12) 99175-7869",
      PIX_KEY_EMV: "+5512991757869",
      PIX_HOLDER: "TREMEMBE BIG VALLEY",
      PIX_CITY: "TREMEMBE"
    }
  };

  const IS_SUPABASE = Boolean(
    CFG.SUPABASE_URL &&
    CFG.SUPABASE_URL.trim() &&
    CFG.SUPABASE_ANON_KEY &&
    CFG.SUPABASE_ANON_KEY.trim() &&
    window.supabase
  );

  const sb = IS_SUPABASE
    ? window.supabase.createClient(CFG.SUPABASE_URL.trim(), CFG.SUPABASE_ANON_KEY.trim())
    : null;

  const DEMO_DB_KEY = "bv_rifas_demo_db_v1";
  const DEMO_ADMIN_SESSION_KEY = "bv_rifas_demo_admin_v1";
  const CUSTOMER_SESSION_KEY = "bv_rifas_customer_session_v1";

  /* ---------------- Utilitários ---------------- */
  function onlyDigits(str) {
    return String(str || "").replace(/\D/g, "");
  }

  function formatCPF(val) {
    const d = onlyDigits(val).slice(0, 11);
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }

  function maskCPF(val) {
    const d = onlyDigits(val);
    if (d.length !== 11) return formatCPF(val);
    return `${d.slice(0, 3)}.***.***-${d.slice(9, 11)}`;
  }

  function isValidCPF(cpf) {
    const d = onlyDigits(cpf);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(d[i], 10) * (10 - i);
    let rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    if (rev !== parseInt(d[9], 10)) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(d[i], 10) * (11 - i);
    rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    return rev === parseInt(d[10], 10);
  }

  function attachLiveCPFValidation(inputEl, feedbackEl) {
    if (!inputEl) return () => true;

    function validate(showIncompleteError) {
      inputEl.value = formatCPF(inputEl.value);
      const digits = onlyDigits(inputEl.value);

      inputEl.classList.remove("is-valid", "is-invalid");
      if (feedbackEl) {
        feedbackEl.classList.remove("is-valid", "is-invalid");
        feedbackEl.textContent = "";
      }

      if (digits.length === 0) {
        inputEl.setCustomValidity("");
        return false;
      }

      if (digits.length < 11) {
        if (showIncompleteError) {
          inputEl.classList.add("is-invalid");
          inputEl.setCustomValidity("CPF incompleto. Digite os 11 números.");
          if (feedbackEl) {
            feedbackEl.classList.add("is-invalid");
            feedbackEl.textContent = "CPF incompleto. Digite todos os 11 números.";
          }
        } else {
          inputEl.setCustomValidity("");
        }
        return false;
      }

      if (isValidCPF(digits)) {
        inputEl.classList.add("is-valid");
        inputEl.setCustomValidity("");
        if (feedbackEl) {
          feedbackEl.classList.add("is-valid");
          feedbackEl.textContent = "✓ CPF válido";
        }
        return true;
      }

      inputEl.classList.add("is-invalid");
      inputEl.setCustomValidity("CPF inválido. Verifique os números digitados.");
      if (feedbackEl) {
        feedbackEl.classList.add("is-invalid");
        feedbackEl.textContent = "CPF inválido. Verifique os números digitados.";
      }
      return false;
    }

    inputEl.addEventListener("input", () => validate(false));
    inputEl.addEventListener("blur", () => validate(true));
    return () => validate(true);
  }

  function formatPhone(val) {
    const d = onlyDigits(val).slice(0, 11);
    if (d.length <= 10) {
      return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
    }
    return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
  }

  function formatMoney(v) {
    return Number(v || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
  }

  function padNum(n, total = 100) {
    const width = total >= 1000 ? 4 : 2;
    return String(n).padStart(width, "0");
  }

  function formatDateBR(isoDate) {
    if (!isoDate) return "A definir";
    const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate;
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatDateTimeBR(isoStr) {
    if (!isoStr) return "";
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function slugify(str) {
    return String(str || "rifa")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) + "-" + Math.random().toString(36).slice(2, 6);
  }

  function isAllowedAdminEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    return (CFG.ADMIN_EMAILS || []).map(e => e.toLowerCase()).includes(clean);
  }

  /* ---------------- Gerador Pix EMV (Copia e Cola) ---------------- */
  function emvField(id, value) {
    const v = String(value);
    return id + String(v.length).padStart(2, "0") + v;
  }

  function crc16CCITT(payload) {
    let crc = 0xFFFF;
    for (let i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function normalizePixKeyForEMV(rawKey) {
    const raw = String(rawKey || "").trim();
    const digits = onlyDigits(raw);
    if (raw.includes("@") || raw.length === 36) return raw;
    if (digits.length === 11 && !raw.startsWith("+")) return "+55" + digits;
    if (digits.length === 13 && digits.startsWith("55")) return "+" + digits;
    return raw || CFG.DEFAULTS.PIX_KEY_EMV;
  }

  function generatePixPayload({ pixKey, amount, merchantName, merchantCity, txid }) {
    const key = normalizePixKeyForEMV(pixKey || CFG.DEFAULTS.PIX_KEY);
    const name = String(merchantName || CFG.DEFAULTS.PIX_HOLDER || "TREMEMBE BIG VALLEY")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 25) || "BIG VALLEY";
    const city = String(merchantCity || CFG.DEFAULTS.PIX_CITY || "TREMEMBE")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 15) || "TREMEMBE";
    const ref = String(txid || "BIGVALLEY").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "BIGVALLEY";

    const gui = emvField("00", "br.gov.bcb.pix");
    const chave = emvField("01", key);
    const mai = emvField("26", gui + chave);

    let payload =
      emvField("00", "01") +
      mai +
      emvField("52", "0000") +
      emvField("53", "986") +
      (Number(amount) > 0 ? emvField("54", Number(amount).toFixed(2)) : "") +
      emvField("58", "BR") +
      emvField("59", name) +
      emvField("60", city) +
      emvField("62", emvField("05", ref)) +
      "6304";

    return payload + crc16CCITT(payload);
  }

  /* ---------------- Compressão leve de imagem / leitura de arquivo ---------------- */
  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      if (file.type === "application/pdf" || !file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Erro ao ler o arquivo do comprovante."));
        reader.readAsDataURL(file);
        return;
      }
      // Redimensiona imagens grandes em modo demo para caber confortavelmente no localStorage
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 960;
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w > h) { h = Math.round((h * maxSide) / w); w = maxSide; }
            else { w = Math.round((w * maxSide) / h); h = maxSide; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.onerror = () => resolve(ev.target.result);
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error("Erro ao ler a imagem."));
      reader.readAsDataURL(file);
    });
  }

  /* ---------------- Armazenamento Local (Modo Demonstração) ---------------- */
  const DEFAULT_RAFFLE_DATA = {
    slug: "natalsolidario",
    subtitle: "NATAL SOLIDÁRIO",
    title: "RIFA BENEFICENTE BIG VALLEY",
    description:
      "Cada número comprado ajuda a levar alegria e esperança para crianças de Tremembé neste Natal! 🎄❤️\n\n" +
      "Sua participação contribui para tornar nossa primeira ação social possível. Juntos, podemos transformar o Natal de muitas crianças!",
    banner_url: "",
    prize:
      "1º Lugar: 150 reais em produtos Cacau Show\n" +
      "2º Lugar: Kit Deleite Natal Boticário\n" +
      "3º Lugar: 1 Sessão de Massagem",
    prizes: [
      { place: "1º Lugar", name: "150 reais em produtos Cacau Show", image_url: "" },
      { place: "2º Lugar", name: "Kit Deleite Natal Boticário", image_url: "" },
      { place: "3º Lugar", name: "1 Sessão de Massagem", image_url: "" }
    ],
    total_numbers: 100,
    price_per_number: 10.0,
    pix_key: "(12) 99175-7869",
    pix_holder: "Tremembé Big Valley"
  };

  function loadDemoDB() {
    try {
      const raw = localStorage.getItem(DEMO_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = (parsed.raffles || []).find(
          r => r.id === "demo-rifa-01" && (
            r.title === "Rifa Oficial Tremembé Big Valley" ||
            r.title === "NATAL SOLIDÁRIO — RIFA BENEFICENTE BIG VALLEY" ||
            !Array.isArray(r.prizes)
          )
        );
        if (def) {
          Object.assign(def, DEFAULT_RAFFLE_DATA);
          saveDemoDB(parsed);
        }
        return parsed;
      }
    } catch (_) {}

    const initial = {
      raffles: [
        {
          id: "demo-rifa-01",
          ...DEFAULT_RAFFLE_DATA,
          draw_date: null,
          status: "active",
          winner_number: null,
          winner_name: null,
          created_at: new Date().toISOString()
        }
      ],
      orders: []
    };
    saveDemoDB(initial);
    return initial;
  }

  function saveDemoDB(db) {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  /* ---------------- API Unificada (Supabase ou Demo Local) ---------------- */
  const RifaStore = {
    isSupabase: IS_SUPABASE,
    config: CFG,
    utils: {
      onlyDigits,
      formatCPF,
      maskCPF,
      isValidCPF,
      attachLiveCPFValidation,
      formatPhone,
      formatMoney,
      padNum,
      formatDateBR,
      formatDateTimeBR,
      escapeHTML,
      slugify,
      isAllowedAdminEmail,
      generatePixPayload
    },

    /* === RIFAS === */
    async listRaffles(includeDrafts = false) {
      if (IS_SUPABASE) {
        let q = sb.from("raffles").select("*").order("created_at", { ascending: false });
        if (!includeDrafts) q = q.in("status", ["active", "closed"]);
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return data || [];
      }
      const db = loadDemoDB();
      return includeDrafts
        ? db.raffles
        : db.raffles.filter(r => r.status === "active" || r.status === "closed");
    },

    async getOccupiedNumbers(raffleId) {
      if (IS_SUPABASE) {
        const { data, error } = await sb
          .from("raffle_numbers")
          .select("number, status, order_id")
          .eq("raffle_id", raffleId);
        if (error) throw new Error(error.message);
        return data || [];
      }
      const db = loadDemoDB();
      const map = [];
      db.orders
        .filter(o => o.raffle_id === raffleId && (o.status === "pending" || o.status === "paid"))
        .forEach(o => {
          (o.numbers || []).forEach(n => {
            map.push({ number: n, status: o.status, order_id: o.id });
          });
        });
      return map;
    },

    async uploadReceipt(raffleId, file) {
      if (!file) return { path: null, url: null };
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("O comprovante deve ter no máximo 5 MB.");
      }

      if (IS_SUPABASE) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${raffleId}/${uuid()}.${ext}`;
        const { error: upErr } = await sb.storage
          .from("receipts")
          .upload(path, file, { cacheControl: "3600", upsert: false });
        if (upErr) throw new Error("Falha ao enviar comprovante: " + upErr.message);

        const { data: pub } = sb.storage.from("receipts").getPublicUrl(path);
        return { path, url: pub ? pub.publicUrl : null };
      }

      const dataUrl = await fileToDataURL(file);
      return { path: `demo/${file.name}`, url: dataUrl };
    },

    async createOrder({
      raffleId,
      buyerName,
      buyerWhatsapp,
      buyerCpf,
      buyerBirthDate,
      sellerName = "",
      numbers,
      receiptFile,
      isManual = false,
      initialStatus = "pending"
    }) {
      const cleanCpf = onlyDigits(buyerCpf);
      const cleanWa = onlyDigits(buyerWhatsapp);
      const cleanSeller = String(sellerName || "").trim();
      const uniqueNums = [...new Set(numbers.map(Number))].sort((a, b) => a - b);

      if (!buyerName || buyerName.trim().length < 3) throw new Error("Informe o nome completo.");
      if (cleanWa.length < 10) throw new Error("Informe um WhatsApp válido com DDD.");
      if (!isValidCPF(cleanCpf)) throw new Error("Informe um CPF válido.");
      if (!buyerBirthDate) throw new Error("Informe a data de nascimento.");
      if (uniqueNums.length === 0) throw new Error("Selecione pelo menos um número.");

      const uploaded = receiptFile ? await this.uploadReceipt(raffleId, receiptFile) : { path: null, url: null };

      if (IS_SUPABASE) {
        const { data, error } = await sb.rpc("create_raffle_order", {
          p_raffle_id: raffleId,
          p_buyer_name: buyerName.trim(),
          p_buyer_whatsapp: cleanWa,
          p_buyer_cpf: cleanCpf,
          p_buyer_birth_date: buyerBirthDate,
          p_numbers: uniqueNums,
          p_receipt_path: uploaded.path,
          p_receipt_url: uploaded.url,
          p_is_manual: isManual,
          p_initial_status: initialStatus,
          p_seller_name: cleanSeller
        });
        if (error) throw new Error(error.message);
        return data;
      }

      // Modo Demonstração Local
      const db = loadDemoDB();
      const raffle = db.raffles.find(r => r.id === raffleId);
      if (!raffle) throw new Error("Rifa não encontrada.");

      const taken = new Set();
      db.orders
        .filter(o => o.raffle_id === raffleId && o.status !== "rejected")
        .forEach(o => o.numbers.forEach(n => taken.add(n)));

      const conflict = uniqueNums.find(n => taken.has(n));
      if (conflict !== undefined) {
        throw new Error(`O número ${padNum(conflict, raffle.total_numbers)} já foi escolhido por outra pessoa.`);
      }

      const status = isManual ? (initialStatus === "paid" ? "paid" : "pending") : "pending";
      const total = uniqueNums.length * Number(raffle.price_per_number);
      const order = {
        id: uuid(),
        raffle_id: raffleId,
        buyer_name: buyerName.trim(),
        buyer_whatsapp: cleanWa,
        buyer_cpf: cleanCpf,
        buyer_birth_date: buyerBirthDate,
        seller_name: cleanSeller,
        numbers: uniqueNums,
        total_amount: total,
        receipt_path: uploaded.path,
        receipt_url: uploaded.url,
        status,
        rejection_reason: null,
        is_manual: isManual,
        reviewed_by: status === "paid" ? (this.getDemoAdminEmail() || "admin") : null,
        reviewed_at: status === "paid" ? new Date().toISOString() : null,
        created_at: new Date().toISOString()
      };
      db.orders.unshift(order);
      saveDemoDB(db);
      return { order_id: order.id, numbers: uniqueNums, total_amount: total, status };
    },

    /* === PERFIL DO CLIENTE (CPF + DATA DE NASCIMENTO) === */
    async getCustomerOrders(cpf, birthDate) {
      const cleanCpf = onlyDigits(cpf);
      if (!isValidCPF(cleanCpf)) throw new Error("Digite um CPF válido.");
      if (!birthDate) throw new Error("Informe sua data de nascimento.");

      if (IS_SUPABASE) {
        const { data, error } = await sb.rpc("get_customer_orders", {
          p_cpf: cleanCpf,
          p_birth_date: birthDate
        });
        if (error) throw new Error(error.message);
        return data;
      }

      const db = loadDemoDB();
      const matched = db.orders.filter(
        o => o.buyer_cpf === cleanCpf && o.buyer_birth_date === birthDate
      );
      if (matched.length === 0) {
        return { found: false, orders: [] };
      }
      const latest = matched[0];
      const orders = matched.map(o => {
        const r = db.raffles.find(x => x.id === o.raffle_id) || {};
        return {
          id: o.id,
          raffle_id: o.raffle_id,
          raffle_title: r.title || "Rifa Big Valley",
          raffle_prize: r.prize || "",
          raffle_draw_date: r.draw_date || null,
          raffle_status: r.status || "active",
          raffle_winner_number: r.winner_number || null,
          raffle_drawn_numbers: Array.isArray(r.drawn_numbers) ? r.drawn_numbers : [],
          numbers: o.numbers,
          total_amount: o.total_amount,
          status: o.status,
          receipt_url: o.receipt_url,
          rejection_reason: o.rejection_reason,
          created_at: o.created_at
        };
      });
      return {
        found: true,
        profile: {
          buyer_name: latest.buyer_name,
          buyer_whatsapp: latest.buyer_whatsapp,
          buyer_cpf: latest.buyer_cpf,
          buyer_birth_date: latest.buyer_birth_date
        },
        orders
      };
    },

    saveCustomerSession(cpf, birthDate) {
      try {
        sessionStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify({ cpf: onlyDigits(cpf), birthDate }));
      } catch (_) {}
    },

    getCustomerSession() {
      try {
        const raw = sessionStorage.getItem(CUSTOMER_SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    },

    clearCustomerSession() {
      try {
        sessionStorage.removeItem(CUSTOMER_SESSION_KEY);
      } catch (_) {}
    },

    /* === AUTENTICAÇÃO ADMIN === */
    getDemoAdminEmail() {
      try {
        return sessionStorage.getItem(DEMO_ADMIN_SESSION_KEY);
      } catch (_) {
        return null;
      }
    },

    async getAdminSession() {
      if (IS_SUPABASE) {
        const { data, error } = await sb.auth.getSession();
        if (error || !data || !data.session) return null;
        const email = (data.session.user && data.session.user.email || "").toLowerCase();
        if (!isAllowedAdminEmail(email)) {
          await sb.auth.signOut();
          return null;
        }
        return { email, user: data.session.user };
      }
      const email = this.getDemoAdminEmail();
      return email && isAllowedAdminEmail(email) ? { email } : null;
    },

    async adminSignIn(email, password) {
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!isAllowedAdminEmail(cleanEmail)) {
        throw new Error("Este e-mail não tem permissão de administrador.");
      }
      if (!password || password.length < 6) {
        throw new Error("Digite sua senha (mínimo 6 caracteres).");
      }

      if (IS_SUPABASE) {
        const { data, error } = await sb.auth.signInWithPassword({
          email: cleanEmail,
          password
        });
        if (error) {
          throw new Error(
            error.message === "Invalid login credentials"
              ? "E-mail ou senha incorretos."
              : error.message
          );
        }
        return { email: cleanEmail, user: data.user };
      }

      sessionStorage.setItem(DEMO_ADMIN_SESSION_KEY, cleanEmail);
      return { email: cleanEmail };
    },

    async adminSendMagicLink(email) {
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!isAllowedAdminEmail(cleanEmail)) {
        throw new Error("Este e-mail não tem permissão de administrador.");
      }
      if (!IS_SUPABASE) {
        throw new Error("O link mágico por e-mail funciona após conectar o Supabase em rifa-config.js.");
      }
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await sb.auth.signInWithOtp({
        email: cleanEmail,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: false }
      });
      if (error) throw new Error(error.message);
      return true;
    },

    async adminSignOut() {
      if (IS_SUPABASE) {
        await sb.auth.signOut();
      } else {
        sessionStorage.removeItem(DEMO_ADMIN_SESSION_KEY);
      }
    },

    /* === OPERAÇÕES ADMIN === */
    async adminListOrders(raffleId) {
      if (IS_SUPABASE) {
        const { data, error } = await sb
          .from("raffle_orders")
          .select("*")
          .eq("raffle_id", raffleId)
          .order("created_at", { ascending: false });
        if (error) throw new Error(error.message);
        return data || [];
      }
      const db = loadDemoDB();
      return db.orders.filter(o => o.raffle_id === raffleId);
    },

    async adminReviewOrder(orderId, action, reason = "") {
      if (IS_SUPABASE) {
        const { data, error } = await sb.rpc("admin_review_order", {
          p_order_id: orderId,
          p_action: action,
          p_reason: reason || null
        });
        if (error) throw new Error(error.message);
        return data;
      }

      const db = loadDemoDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) throw new Error("Pedido não encontrado.");

      if (action === "approve") {
        if (order.status === "rejected") {
          const taken = new Set();
          db.orders
            .filter(o => o.raffle_id === order.raffle_id && o.id !== order.id && o.status !== "rejected")
            .forEach(o => o.numbers.forEach(n => taken.add(n)));
          const conflict = order.numbers.find(n => taken.has(n));
          if (conflict !== undefined) {
            throw new Error(`Não é possível aprovar: o número ${padNum(conflict)} já foi vendido em outro pedido.`);
          }
        }
        order.status = "paid";
        order.rejection_reason = null;
      } else if (action === "reject") {
        order.status = "rejected";
        order.rejection_reason = reason.trim() || "Comprovante não confirmado pelo financeiro.";
      } else if (action === "reopen") {
        order.status = "pending";
        order.rejection_reason = null;
      }
      order.reviewed_by = this.getDemoAdminEmail() || "admin";
      order.reviewed_at = new Date().toISOString();
      saveDemoDB(db);
      return { ok: true };
    },

    async adminUpdateOrderSeller(orderId, sellerName) {
      const clean = String(sellerName || "").trim();
      if (IS_SUPABASE) {
        const { data, error } = await sb
          .from("raffle_orders")
          .update({ seller_name: clean })
          .eq("id", orderId)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      const db = loadDemoDB();
      const order = db.orders.find(o => o.id === orderId);
      if (!order) throw new Error("Pedido não encontrado.");
      order.seller_name = clean;
      saveDemoDB(db);
      return order;
    },

    getPrizesList(raffle) {
      if (!raffle) return [];
      if (Array.isArray(raffle.prizes) && raffle.prizes.length > 0) {
        return raffle.prizes.map((p, idx) => ({
          place: String(p.place || `${idx + 1}º Lugar`).trim(),
          name: String(p.name || "").trim(),
          image_url: String(p.image_url || "").trim()
        })).filter(p => p.name);
      }
      if (raffle.prize) {
        return String(raffle.prize)
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(Boolean)
          .map((line, idx) => {
            const m = line.match(/^([^:]{2,20}):\s*(.*)$/);
            if (m) return { place: m[1].trim(), name: m[2].trim(), image_url: "" };
            return { place: `${idx + 1}º Lugar`, name: line, image_url: "" };
          });
      }
      return [];
    },

    async uploadRaffleMedia(folder, file) {
      if (!file) return "";
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("A imagem deve ter no máximo 5 MB.");
      }
      if (!file.type.startsWith("image/")) {
        throw new Error("Envie uma imagem válida (JPG, PNG ou WEBP).");
      }

      if (IS_SUPABASE) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${folder}/${uuid()}.${ext}`;
        const { error } = await sb.storage
          .from("raffle-media")
          .upload(path, file, { cacheControl: "3600", upsert: false });
        if (error) throw new Error("Falha ao enviar imagem: " + error.message);
        const { data: pub } = sb.storage.from("raffle-media").getPublicUrl(path);
        return pub ? pub.publicUrl : "";
      }

      return fileToDataURL(file);
    },

    async adminSaveRaffle(payload) {
      const prizesClean = (Array.isArray(payload.prizes) ? payload.prizes : [])
        .map((p, idx) => ({
          place: String(p.place || `${idx + 1}º Lugar`).trim(),
          name: String(p.name || "").trim(),
          image_url: String(p.image_url || "").trim()
        }))
        .filter(p => p.name);

      const prizeSummary = prizesClean.length > 0
        ? prizesClean.map(p => `${p.place}: ${p.name}`).join("\n")
        : String(payload.prize || "").trim();

      const customSlug = String(payload.slug || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "")
        .replace(/(^-|-$)/g, "")
        .slice(0, 48);

      const record = {
        subtitle: String(payload.subtitle || "").trim(),
        title: String(payload.title || "").trim(),
        description: String(payload.description || "").trim(),
        banner_url: String(payload.banner_url || "").trim() || null,
        prize: prizeSummary,
        prizes: prizesClean,
        total_numbers: Number(payload.total_numbers) || CFG.DEFAULTS.TOTAL_NUMBERS,
        price_per_number: Number(payload.price_per_number) || CFG.DEFAULTS.PRICE_PER_NUMBER,
        pix_key: String(payload.pix_key || CFG.DEFAULTS.PIX_KEY).trim(),
        pix_holder: String(payload.pix_holder || CFG.DEFAULTS.PIX_HOLDER).trim(),
        draw_date: payload.draw_date || null,
        status: payload.status || "active"
      };
      if (customSlug) record.slug = customSlug;
      if (!record.title) throw new Error("Informe o título da rifa.");
      if (prizesClean.length === 0 && !record.prize) throw new Error("Cadastre pelo menos um prêmio para a rifa.");

      if (IS_SUPABASE) {
        if (payload.id) {
          record.updated_at = new Date().toISOString();
          const { data, error } = await sb
            .from("raffles")
            .update(record)
            .eq("id", payload.id)
            .select()
            .single();
          if (error) throw new Error(error.message);
          return data;
        } else {
          if (!record.slug) record.slug = slugify(record.title);
          const { data, error } = await sb
            .from("raffles")
            .insert(record)
            .select()
            .single();
          if (error) throw new Error(error.message);
          return data;
        }
      }

      const db = loadDemoDB();
      if (payload.id) {
        const idx = db.raffles.findIndex(r => r.id === payload.id);
        if (idx === -1) throw new Error("Rifa não encontrada.");
        db.raffles[idx] = { ...db.raffles[idx], ...record, updated_at: new Date().toISOString() };
        saveDemoDB(db);
        return db.raffles[idx];
      }
      const created = {
        id: uuid(),
        slug: slugify(record.title),
        ...record,
        winner_number: null,
        winner_name: null,
        drawn_numbers: [],
        created_at: new Date().toISOString()
      };
      db.raffles.unshift(created);
      saveDemoDB(db);
      return created;
    },

    getDrawnNumbers(raffle) {
      if (!raffle) return [];
      if (Array.isArray(raffle.drawn_numbers) && raffle.drawn_numbers.length > 0) {
        return raffle.drawn_numbers;
      }
      if (raffle.winner_number) {
        return [{
          number: Number(raffle.winner_number),
          buyer_name: raffle.winner_name || "Ganhador(a)",
          label: "1º Lugar",
          drawn_at: raffle.updated_at || new Date().toISOString()
        }];
      }
      return [];
    },

    async adminSaveDrawnNumbers(raffleId, drawnList, statusOverride = null) {
      const cleanList = (Array.isArray(drawnList) ? drawnList : []).map(item => ({
        number: Number(item.number),
        buyer_name: String(item.buyer_name || "Não informado").trim(),
        label: String(item.label || "").trim(),
        drawn_at: item.drawn_at || new Date().toISOString()
      }));
      const first = cleanList[0] || null;
      const update = {
        drawn_numbers: cleanList,
        winner_number: first ? first.number : null,
        winner_name: first ? first.buyer_name : null,
        updated_at: new Date().toISOString()
      };
      if (statusOverride) update.status = statusOverride;

      if (IS_SUPABASE) {
        const { data, error } = await sb
          .from("raffles")
          .update(update)
          .eq("id", raffleId)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      const db = loadDemoDB();
      const r = db.raffles.find(x => x.id === raffleId);
      if (!r) throw new Error("Rifa não encontrada.");
      Object.assign(r, update);
      saveDemoDB(db);
      return r;
    },

    async adminAddDrawnNumber(raffle, winnerNumber, winnerName, label, closeRaffle = false) {
      const num = Number(winnerNumber);
      const current = this.getDrawnNumbers(raffle);
      if (current.some(item => Number(item.number) === num)) {
        throw new Error(`O número ${padNum(num, raffle.total_numbers)} já está na lista de sorteados.`);
      }
      const nextLabel = (label && label.trim()) || `${current.length + 1}º Lugar`;
      const updated = [
        ...current,
        {
          number: num,
          buyer_name: String(winnerName || "Não informado").trim(),
          label: nextLabel,
          drawn_at: new Date().toISOString()
        }
      ];
      return this.adminSaveDrawnNumbers(raffle.id, updated, closeRaffle ? "closed" : null);
    },

    async adminRemoveDrawnNumber(raffle, numberToRemove) {
      const num = Number(numberToRemove);
      const current = this.getDrawnNumbers(raffle);
      const updated = current.filter(item => Number(item.number) !== num);
      return this.adminSaveDrawnNumbers(raffle.id, updated, null);
    },

    async adminClearDrawnNumbers(raffleId) {
      return this.adminSaveDrawnNumbers(raffleId, [], null);
    },

    async adminSaveWinner(raffleId, winnerNumber, winnerName, closeRaffle = true) {
      const list = [{
        number: Number(winnerNumber),
        buyer_name: String(winnerName || "").trim(),
        label: "1º Lugar",
        drawn_at: new Date().toISOString()
      }];
      return this.adminSaveDrawnNumbers(raffleId, list, closeRaffle ? "closed" : null);
    }
  };

  window.RifaStore = RifaStore;
})();

/* ============================================================================
   CAMADA DE DADOS - FASES 2 & 3 (ESTUDOS NETFLIX + PLAYBOOKS & FORMAÇÕES)
   TREMEMBÉ BIG VALLEY
   Reutiliza a sessão Supabase de window.FinanceStore.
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

  function extractYouTubeId(url) {
    const s = String(url || "").trim();
    if (!s) return "";
    const patterns = [
      /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
      /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
      /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
      /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/
    ];
    for (const re of patterns) {
      const m = s.match(re);
      if (m && m[1]) return m[1];
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    return "";
  }

  function getYouTubeThumb(url) {
    const id = extractYouTubeId(url);
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
  }

  function safeExt(fileName, fallback = "bin") {
    const m = String(fileName || "").toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    return m ? m[1] : fallback;
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  const PhasesStore = {
    extractYouTubeId,
    getYouTubeThumb,

    /* ==================== UPLOAD STORAGE (team-media) ==================== */
    async uploadTeamMedia(folder, fileOrBlob, fileName = "arquivo.jpg", contentType = "") {
      const sb = getClient();
      const ext = safeExt(fileName, contentType.includes("pdf") ? "pdf" : "jpg");
      const path = `${folder}/${uuid()}.${ext}`;
      const opts = { upsert: true };
      if (contentType) opts.contentType = contentType;
      const { error } = await sb.storage.from("team-media").upload(path, fileOrBlob, opts);
      if (error) throw new Error(`Erro no upload: ${error.message}`);
      const { data } = sb.storage.from("team-media").getPublicUrl(path);
      return data.publicUrl;
    },

    /* ==================== ESPAÇO DE ESTUDO (FASE 2) ==================== */
    async listStudyMaterials() {
      const sb = getClient();
      const { data, error } = await sb
        .from("study_materials")
        .select("*")
        .order("is_featured", { ascending: false })
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async saveStudyMaterial(payload) {
      const sb = getClient();
      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";

      const type = ["youtube", "pdf", "presentation", "playbook"].includes(payload.material_type)
        ? payload.material_type
        : "youtube";
      const contentUrl = String(payload.content_url || "").trim();
      let coverUrl = String(payload.cover_url || "").trim();
      if (!coverUrl && type === "youtube") {
        coverUrl = getYouTubeThumb(contentUrl);
      }

      const record = {
        title: String(payload.title || "").trim(),
        module_name: String(payload.module_name || "Fundamentos").trim() || "Fundamentos",
        material_type: type,
        description: String(payload.description || "").trim(),
        content_url: contentUrl,
        cover_url: coverUrl,
        duration_label: String(payload.duration_label || "").trim(),
        is_featured: Boolean(payload.is_featured),
        published: payload.published !== false,
        sort_order: parseInt(payload.sort_order, 10) || 0,
        updated_at: new Date().toISOString()
      };
      if (!record.title) throw new Error("Informe o título do material.");
      if (!record.content_url) throw new Error("Informe o link ou envie o arquivo do material.");

      if (payload.id) {
        const { data, error } = await sb
          .from("study_materials")
          .update(record)
          .eq("id", payload.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      record.created_by = actor;
      const { data, error } = await sb
        .from("study_materials")
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteStudyMaterial(id) {
      const sb = getClient();
      const { error } = await sb.from("study_materials").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    },

    async listMyStudyProgress() {
      const sb = getClient();
      const { data, error } = await sb.from("study_progress").select("material_id, completed");
      if (error) return [];
      return data || [];
    },

    async toggleStudyCompleted(materialId, completed) {
      const sb = getClient();
      const session = (await sb.auth.getSession()).data.session;
      if (!session || !session.user) return false;
      const { error } = await sb
        .from("study_progress")
        .upsert(
          {
            user_id: session.user.id,
            material_id: materialId,
            completed: Boolean(completed),
            updated_at: new Date().toISOString()
          },
          { onConflict: "user_id,material_id" }
        );
      if (error) throw new Error(error.message);
      return true;
    },

    /* ==================== PLAYBOOKS & FORMAÇÕES (FASE 3) ==================== */
    async listFormations() {
      const sb = getClient();
      const { data, error } = await sb
        .from("playbook_formations")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async saveFormation({ id = null, name, side = "offense", players = [] }) {
      const sb = getClient();
      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";
      const cleanName = String(name || "").trim();
      if (!cleanName) throw new Error("Informe o nome da formação.");

      const record = {
        name: cleanName,
        side: side === "defense" ? "defense" : "offense",
        players,
        updated_at: new Date().toISOString()
      };

      if (id) {
        const { data, error } = await sb
          .from("playbook_formations")
          .update(record)
          .eq("id", id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      record.created_by = actor;
      const { data, error } = await sb
        .from("playbook_formations")
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteFormation(id) {
      const sb = getClient();
      const { error } = await sb.from("playbook_formations").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    },

    async listPlays() {
      const sb = getClient();
      const { data, error } = await sb
        .from("playbook_plays")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async savePlay(payload) {
      const sb = getClient();
      const session = (await sb.auth.getSession()).data.session;
      const actor = session && session.user ? session.user.email : "";
      const cleanName = String(payload.name || "").trim();
      if (!cleanName) throw new Error("Informe o nome da jogada.");

      const record = {
        name: cleanName,
        formation_id: payload.formation_id || null,
        formation_name: String(payload.formation_name || "").trim(),
        category: String(payload.category || "Ataque").trim(),
        side: payload.side === "defense" ? "defense" : "offense",
        notes: String(payload.notes || "").trim(),
        canvas_data: payload.canvas_data || {},
        image_url: String(payload.image_url || "").trim(),
        published: payload.published !== false,
        updated_at: new Date().toISOString()
      };

      if (payload.id) {
        const { data, error } = await sb
          .from("playbook_plays")
          .update(record)
          .eq("id", payload.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data;
      }

      record.created_by = actor;
      const { data, error } = await sb
        .from("playbook_plays")
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deletePlay(id) {
      const sb = getClient();
      const { error } = await sb.from("playbook_plays").delete().eq("id", id);
      if (error) throw new Error(error.message);
      return true;
    }
  };

  window.PhasesStore = PhasesStore;
})();

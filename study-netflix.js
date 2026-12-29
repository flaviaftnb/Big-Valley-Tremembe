/* ============================================================================
   ESPAÇO DE ESTUDO ESTILO NETFLIX (ATLETA & COACH) - TREMEMBÉ BIG VALLEY
   - Portal da Atleta: Área de membros estilo Netflix (Hero + Trilhas + Player + Progresso)
   - Portal do Coach: Cadastro/Upload/Edição/Exclusão de PDFs, Slides, YouTube e Playbooks
   ============================================================================ */

(function () {
  const PS = window.PhasesStore;
  if (!PS) return;

  const TYPE_INFO = {
    youtube: { label: "Vídeo YouTube", cls: "nf-badge--youtube", icon: "▶" },
    pdf: { label: "Material PDF", cls: "nf-badge--pdf", icon: "PDF" },
    presentation: { label: "Apresentação", cls: "nf-badge--presentation", icon: "SLIDES" },
    playbook: { label: "Playbook", cls: "nf-badge--playbook", icon: "PLAYBOOK" }
  };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildEmbedUrl(mat) {
    const url = String(mat.content_url || "").trim();
    if (mat.material_type === "youtube") {
      const id = PS.extractYouTubeId(url);
      return id ? `https://www.youtube.com/embed/${id}?rel=0` : url;
    }
    // Google Drive / Docs / Slides preview automático
    if (url.includes("docs.google.com/presentation")) {
      return url.replace(/\/(edit|view).*$/, "/embed?start=false&loop=false&delayms=5000");
    }
    if (url.includes("drive.google.com/file/d/")) {
      const m = url.match(/\/file\/d\/([^/]+)/);
      if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    }
    if (url.includes("canva.com/design/") && !url.includes("embed")) {
      return url.split("?")[0].replace(/\/(edit|view).*$/, "/view?embed");
    }
    return url;
  }

  /* ============================================================================
     MODO 1: PORTAL DA ATLETA (ÁREA DE MEMBROS ESTILO NETFLIX)
     ============================================================================ */
  window.initAthleteStudyNetflix = function initAthleteStudyNetflix(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const st = {
      loaded: false,
      materials: [],
      completedSet: new Set(),
      filterType: "all",
      search: "",
      activeMaterial: null
    };

    root.innerHTML = `
      <div id="nfHeroMount"></div>
      <div class="nf-progress-strip">
        <span id="nfProgressText">Carregando seu progresso de estudos...</span>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
          <input type="search" id="nfSearchInput" class="tp-input" style="max-width:230px;padding:0.45rem 0.8rem;font-size:0.8rem;" placeholder="Buscar aula, PDF ou módulo...">
          <button type="button" class="tp-pill active" data-nftype="all">Todos</button>
          <button type="button" class="tp-pill" data-nftype="youtube">Vídeos</button>
          <button type="button" class="tp-pill" data-nftype="pdf">PDFs</button>
          <button type="button" class="tp-pill" data-nftype="presentation">Apresentações</button>
          <button type="button" class="tp-pill" data-nftype="playbook">Playbooks</button>
        </div>
      </div>
      <div id="nfRowsMount"><div class="tp-empty">Carregando Espaço de Estudo...</div></div>

      <!-- MODAL PLAYER NETFLIX -->
      <div class="nf-player-backdrop" id="nfPlayerBackdrop" role="dialog" aria-modal="true">
        <div class="nf-player-modal">
          <button type="button" class="coach-modal-close" id="nfPlayerClose" aria-label="Fechar">&times;</button>
          <div style="margin-bottom:0.85rem;padding-right:2.5rem;">
            <div class="nf-hero-badges" id="nfPlayerBadges"></div>
            <h3 class="nf-hero-title" id="nfPlayerTitle" style="font-size:2rem;margin:0;"></h3>
          </div>
          <div class="nf-player-stage" id="nfPlayerStage"></div>
          <p class="nf-hero-desc" id="nfPlayerDesc" style="margin-bottom:1rem;"></p>
          <div class="nf-player-footer">
            <button type="button" class="tp-btn-gold" id="nfBtnToggleComplete">Marcar como Concluído ✓</button>
            <a href="#" target="_blank" rel="noopener noreferrer" class="tp-btn-outline" id="nfBtnOpenExternal">Abrir em Nova Aba / Baixar ↗</a>
          </div>
        </div>
      </div>
    `;

    const backdrop = root.querySelector("#nfPlayerBackdrop");
    const closePlayer = () => {
      backdrop.classList.remove("open");
      root.querySelector("#nfPlayerStage").innerHTML = "";
      document.body.style.overflow = "";
      st.activeMaterial = null;
    };

    root.querySelector("#nfPlayerClose").addEventListener("click", closePlayer);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closePlayer(); });

    function openPlayer(mat) {
      st.activeMaterial = mat;
      const ti = TYPE_INFO[mat.material_type] || TYPE_INFO.youtube;
      const isDone = st.completedSet.has(mat.id);

      root.querySelector("#nfPlayerBadges").innerHTML = `
        <span class="nf-badge nf-badge--gold">${esc(mat.module_name)}</span>
        <span class="nf-badge ${ti.cls}">${ti.label}</span>
        ${mat.duration_label ? `<span class="nf-badge" style="background:rgba(255,255,255,0.08);color:#ddd;">${esc(mat.duration_label)}</span>` : ""}
        ${isDone ? `<span class="nf-badge nf-badge--done">Concluído ✓</span>` : ""}
      `;
      root.querySelector("#nfPlayerTitle").textContent = mat.title;
      root.querySelector("#nfPlayerDesc").textContent = mat.description || "";
      root.querySelector("#nfBtnOpenExternal").href = mat.content_url;

      const toggleBtn = root.querySelector("#nfBtnToggleComplete");
      toggleBtn.textContent = isDone ? "Concluído ✓ (Desmarcar)" : "Marcar como Concluído ✓";

      const stage = root.querySelector("#nfPlayerStage");
      const embedUrl = buildEmbedUrl(mat);
      const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(mat.content_url);

      if (mat.material_type === "youtube") {
        stage.className = "nf-player-stage";
        stage.innerHTML = `<iframe src="${esc(embedUrl)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
      } else if (isImg) {
        stage.className = "nf-player-stage nf-player-stage--doc";
        stage.innerHTML = `<img src="${esc(mat.content_url)}" alt="${esc(mat.title)}" style="width:100%;height:100%;object-fit:contain;background:#0a0a0a;">`;
      } else {
        stage.className = "nf-player-stage nf-player-stage--doc";
        stage.innerHTML = `<iframe src="${esc(embedUrl)}" allowfullscreen></iframe>`;
      }

      backdrop.classList.add("open");
      document.body.style.overflow = "hidden";
    }

    root.querySelector("#nfBtnToggleComplete").addEventListener("click", async () => {
      if (!st.activeMaterial) return;
      const id = st.activeMaterial.id;
      const next = !st.completedSet.has(id);
      try {
        await PS.toggleStudyCompleted(id, next);
        if (next) st.completedSet.add(id);
        else st.completedSet.delete(id);
        openPlayer(st.activeMaterial);
        renderAll();
      } catch (err) {
        alert(err.message);
      }
    });

    function renderAll() {
      const heroEl = root.querySelector("#nfHeroMount");
      const rowsEl = root.querySelector("#nfRowsMount");
      const progEl = root.querySelector("#nfProgressText");

      const total = st.materials.length;
      const doneCount = st.materials.filter((m) => st.completedSet.has(m.id)).length;
      const pct = total ? Math.round((doneCount / total) * 100) : 0;
      progEl.innerHTML = `<strong>Seu progresso:</strong> ${doneCount} de ${total} material(is) concluído(s) (${pct}%)`;

      if (total === 0) {
        heroEl.innerHTML = "";
        rowsEl.innerHTML = `<div class="tp-empty">Nenhum material de estudo publicado ainda. Assim que a Comissão Técnica subir vídeos, PDFs ou apresentações no Portal do Coach, eles aparecerão aqui no formato Netflix!</div>`;
        return;
      }

      // Hero em destaque
      const featured = st.materials.find((m) => m.is_featured) || st.materials[0];
      const fType = TYPE_INFO[featured.material_type] || TYPE_INFO.youtube;
      const fThumb = featured.cover_url || (featured.material_type === "youtube" ? PS.getYouTubeThumb(featured.content_url) : "");
      heroEl.innerHTML = `
        <div class="nf-hero">
          ${fThumb ? `<div class="nf-hero-bg" style="background-image:url('${esc(fThumb)}');"></div>` : ""}
          <div class="nf-hero-grad"></div>
          <div class="nf-hero-content">
            <div class="nf-hero-badges">
              <span class="nf-badge nf-badge--gold">DESTAQUE • ${esc(featured.module_name)}</span>
              <span class="nf-badge ${fType.cls}">${fType.label}</span>
              ${featured.duration_label ? `<span class="nf-badge" style="background:rgba(255,255,255,0.1);color:#fff;">${esc(featured.duration_label)}</span>` : ""}
            </div>
            <h2 class="nf-hero-title">${esc(featured.title)}</h2>
            ${featured.description ? `<p class="nf-hero-desc">${esc(featured.description)}</p>` : ""}
            <div class="nf-hero-actions">
              <button type="button" class="tp-btn-gold" id="nfHeroPlayBtn">
                <span>${featured.material_type === "youtube" ? "Assistir Agora ▶" : "Abrir Material →"}</span>
              </button>
            </div>
          </div>
        </div>
      `;
      heroEl.querySelector("#nfHeroPlayBtn").addEventListener("click", () => openPlayer(featured));

      // Filtragem
      const q = st.search.trim().toLowerCase();
      const filtered = st.materials.filter((m) => {
        if (st.filterType !== "all" && m.material_type !== st.filterType) return false;
        if (!q) return true;
        return [m.title, m.module_name, m.description].join(" ").toLowerCase().includes(q);
      });

      if (filtered.length === 0) {
        rowsEl.innerHTML = `<div class="tp-empty">Nenhum material encontrado para este filtro/busca.</div>`;
        return;
      }

      // Agrupar em trilhas/fileiras por module_name
      const groups = new Map();
      filtered.forEach((m) => {
        const mod = m.module_name || "Geral";
        if (!groups.has(mod)) groups.set(mod, []);
        groups.get(mod).push(m);
      });

      rowsEl.innerHTML = [...groups.entries()].map(([modName, items]) => `
        <div class="nf-row">
          <div class="nf-row-head">
            <h3 class="nf-row-title">${esc(modName)}</h3>
            <span style="font-size:0.75rem;color:#888;font-family:'Montserrat',sans-serif;">${items.length} item(ns)</span>
          </div>
          <div class="nf-row-track">
            ${items.map((m) => {
              const ti = TYPE_INFO[m.material_type] || TYPE_INFO.youtube;
              const thumb = m.cover_url || (m.material_type === "youtube" ? PS.getYouTubeThumb(m.content_url) : "");
              const done = st.completedSet.has(m.id);
              return `
                <article class="nf-card" data-mid="${m.id}">
                  <div class="nf-card-thumb">
                    ${thumb ? `<img src="${esc(thumb)}" alt="${esc(m.title)}" loading="lazy">` : `<div class="nf-card-fallback-icon">${ti.icon}</div>`}
                    <div class="nf-card-top-badges">
                      <span class="nf-badge ${ti.cls}">${ti.label}</span>
                      ${done ? `<span class="nf-badge nf-badge--done">✓ Visto</span>` : ""}
                    </div>
                    <div class="nf-card-play"><div class="nf-card-play-circle">${m.material_type === "youtube" ? "▶" : "↗"}</div></div>
                  </div>
                  <div class="nf-card-body">
                    <div class="nf-card-title">${esc(m.title)}</div>
                    ${m.description ? `<div class="nf-card-desc">${esc(m.description)}</div>` : ""}
                    <div class="nf-card-meta">
                      <span>${esc(m.duration_label || ti.label)}</span>
                      <span>Estudar →</span>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        </div>
      `).join("");

      rowsEl.querySelectorAll(".nf-card").forEach((card) => {
        card.addEventListener("click", () => {
          const mat = st.materials.find((x) => x.id === card.dataset.mid);
          if (mat) openPlayer(mat);
        });
      });
    }

    root.querySelectorAll("[data-nftype]").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-nftype]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        st.filterType = btn.dataset.nftype;
        renderAll();
      });
    });

    root.querySelector("#nfSearchInput").addEventListener("input", (e) => {
      st.search = e.target.value;
      renderAll();
    });

    return {
      async load() {
        try {
          const [materials, progress] = await Promise.all([
            PS.listStudyMaterials(),
            PS.listMyStudyProgress()
          ]);
          st.materials = materials;
          st.completedSet = new Set(progress.filter((p) => p.completed).map((p) => p.material_id));
          st.loaded = true;
          renderAll();
        } catch (err) {
          root.querySelector("#nfRowsMount").innerHTML = `<div class="tp-empty" style="color:#FCA5A5;">Espaço de Estudo aguardando execução do SQL da Fase 2 ou erro: ${esc(err.message)}</div>`;
        }
      }
    };
  };

  /* ============================================================================
     MODO 2: PORTAL DO COACH (GERENCIAMENTO DO ESPAÇO DE ESTUDO)
     ============================================================================ */
  window.initCoachStudyManager = function initCoachStudyManager(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const st = { materials: [], filter: "all" };

    root.innerHTML = `
      <div class="tp-toolbar">
        <div class="tp-toolbar-left">
          <button type="button" class="tp-pill active" data-csf="all">Todos</button>
          <button type="button" class="tp-pill" data-csf="youtube">Vídeos YouTube</button>
          <button type="button" class="tp-pill" data-csf="pdf">PDFs</button>
          <button type="button" class="tp-pill" data-csf="presentation">Apresentações</button>
          <button type="button" class="tp-pill" data-csf="playbook">Playbooks</button>
        </div>
        <button type="button" class="tp-btn-gold" id="btnCoachNewStudy">+ Publicar Material de Estudo</button>
      </div>

      <div class="tp-tx-list" id="coachStudyList">
        <div class="tp-empty">Carregando materiais do Espaço de Estudo...</div>
      </div>

      <!-- MODAL NOVO / EDITAR MATERIAL -->
      <div class="coach-modal-backdrop" id="coachStudyModal" role="dialog" aria-modal="true">
        <div class="coach-modal" style="max-width:620px;">
          <button type="button" class="coach-modal-close" id="closeCoachStudyModal" aria-label="Fechar">&times;</button>
          <h3 class="tp-form-title" id="coachStudyModalTitle" style="margin-bottom:0.85rem;">PUBLICAR MATERIAL DE ESTUDO</h3>
          <div class="tp-alert tp-alert--error" id="coachStudyError"></div>

          <form id="coachStudyForm">
            <input type="hidden" id="smEditId">
            <div class="tp-field">
              <label for="smTitle">Título da Aula / Material *</label>
              <input type="text" id="smTitle" class="tp-input" placeholder="Ex.: Rotas Básicas de Flag Football, Gravação Treino 14/12..." required>
            </div>

            <div class="tp-field-grid">
              <div class="tp-field">
                <label for="smModule">Trilha / Módulo (Fileira Netflix) *</label>
                <input type="text" id="smModule" class="tp-input" list="smModulePresets" placeholder="Ex.: Fundamentos, Ataque, Defesa..." required>
                <datalist id="smModulePresets">
                  <option value="Fundamentos do Flag Football">
                  <option value="Ataque & Rotas">
                  <option value="Defesa & Coberturas">
                  <option value="Gravações de Treinos & Jogos">
                  <option value="Regras CBFA / APFA">
                  <option value="Playbooks Oficiais">
                </datalist>
              </div>
              <div class="tp-field">
                <label for="smType">Tipo de Material *</label>
                <select id="smType" class="tp-select" required>
                  <option value="youtube">Gravação / Vídeo (YouTube)</option>
                  <option value="pdf">Material em PDF</option>
                  <option value="presentation">Apresentação (Slides / Canva / PDF)</option>
                  <option value="playbook">Playbook (PDF / Imagem)</option>
                </select>
              </div>
            </div>

            <div class="tp-field">
              <label for="smUrl">Link do YouTube, Google Slides, Canva ou PDF *</label>
              <input type="url" id="smUrl" class="tp-input" placeholder="https://www.youtube.com/watch?v=... ou envie um arquivo abaixo">
            </div>

            <div class="tp-field">
              <label for="smFileUpload">Ou enviar arquivo direto (PDF, Imagem ou Slides) — preenche o link automaticamente</label>
              <input type="file" id="smFileUpload" class="tp-input" accept=".pdf,image/png,image/jpeg,image/webp">
            </div>

            <div class="tp-field-grid">
              <div class="tp-field">
                <label for="smDuration">Duração / Detalhe (opcional)</label>
                <input type="text" id="smDuration" class="tp-input" placeholder="Ex.: 18 min, 12 páginas, Aula 01">
              </div>
              <div class="tp-field">
                <label for="smFeatured">Destacar no Banner Principal?</label>
                <select id="smFeatured" class="tp-select">
                  <option value="false">Não (aparece na trilha)</option>
                  <option value="true">Sim (Destaque topo estilo Netflix)</option>
                </select>
              </div>
            </div>

            <div class="tp-field">
              <label for="smCoverUrl">Capa Personalizada (URL opcional — vídeos YouTube já geram capa sozinhos)</label>
              <input type="url" id="smCoverUrl" class="tp-input" placeholder="https://... (opcional)">
            </div>

            <div class="tp-field">
              <label for="smDesc">Descrição / Resumo para as atletas</label>
              <textarea id="smDesc" class="tp-input" rows="3" placeholder="O que a atleta vai aprender neste material..."></textarea>
            </div>

            <button type="submit" class="tp-btn-gold" id="btnSaveCoachStudy" style="width:100%;">
              <span>Salvar e Publicar no Portal da Atleta →</span>
            </button>
          </form>
        </div>
      </div>
    `;

    const modal = root.querySelector("#coachStudyModal");
    const errEl = root.querySelector("#coachStudyError");

    function openModal(mat) {
      errEl.classList.remove("show");
      root.querySelector("#coachStudyForm").reset();
      root.querySelector("#smEditId").value = mat ? mat.id : "";
      root.querySelector("#coachStudyModalTitle").textContent = mat ? "EDITAR MATERIAL DE ESTUDO" : "PUBLICAR MATERIAL DE ESTUDO";
      root.querySelector("#smTitle").value = mat ? mat.title : "";
      root.querySelector("#smModule").value = mat ? mat.module_name : "Fundamentos do Flag Football";
      root.querySelector("#smType").value = mat ? mat.material_type : "youtube";
      root.querySelector("#smUrl").value = mat ? mat.content_url : "";
      root.querySelector("#smDuration").value = mat ? (mat.duration_label || "") : "";
      root.querySelector("#smFeatured").value = mat ? String(Boolean(mat.is_featured)) : "false";
      root.querySelector("#smCoverUrl").value = mat ? (mat.cover_url || "") : "";
      root.querySelector("#smDesc").value = mat ? (mat.description || "") : "";
      modal.classList.add("open");
      document.body.style.overflow = "hidden";
    }

    function closeModal() {
      modal.classList.remove("open");
      document.body.style.overflow = "";
    }

    root.querySelector("#btnCoachNewStudy").addEventListener("click", () => openModal(null));
    root.querySelector("#closeCoachStudyModal").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    function renderList() {
      const listEl = root.querySelector("#coachStudyList");
      const filtered = st.materials.filter((m) => st.filter === "all" || m.material_type === st.filter);
      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="tp-empty">Nenhum material cadastrado ainda. Clique em <strong>+ Publicar Material de Estudo</strong> para montar sua biblioteca estilo Netflix.</div>`;
        return;
      }

      listEl.innerHTML = filtered.map((m) => {
        const ti = TYPE_INFO[m.material_type] || TYPE_INFO.youtube;
        return `
          <article class="tp-tx-card">
            <div class="tp-tx-main">
              <div class="tp-tx-top">
                <span class="nf-badge nf-badge--gold">${esc(m.module_name)}</span>
                <span class="nf-badge ${ti.cls}">${ti.label}</span>
                ${m.is_featured ? `<span class="nf-badge nf-badge--done">★ Destaque</span>` : ""}
                ${m.duration_label ? `<span class="tp-tx-date">${esc(m.duration_label)}</span>` : ""}
              </div>
              <div class="tp-tx-desc">${esc(m.title)}</div>
              ${m.description ? `<div class="tp-tx-notes">${esc(m.description)}</div>` : ""}
            </div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
              <a href="${esc(m.content_url)}" target="_blank" rel="noopener noreferrer" class="tp-btn-outline" style="padding:0.45rem 0.78rem;font-size:0.72rem;">Abrir ↗</a>
              <button type="button" class="tp-btn-outline btn-sm-edit" data-id="${m.id}" style="padding:0.45rem 0.78rem;font-size:0.72rem;">Editar</button>
              <button type="button" class="tp-btn-outline btn-sm-del" data-id="${m.id}" style="padding:0.45rem 0.68rem;font-size:0.72rem;border-color:rgba(239,68,68,0.45);color:#FCA5A5;">×</button>
            </div>
          </article>
        `;
      }).join("");

      listEl.querySelectorAll(".btn-sm-edit").forEach((b) => {
        b.addEventListener("click", () => {
          const mat = st.materials.find((x) => x.id === b.dataset.id);
          if (mat) openModal(mat);
        });
      });

      listEl.querySelectorAll(".btn-sm-del").forEach((b) => {
        b.addEventListener("click", async () => {
          if (!window.confirm("Excluir este material do Espaço de Estudo?")) return;
          try {
            await PS.deleteStudyMaterial(b.dataset.id);
            await load();
          } catch (err) {
            alert(err.message);
          }
        });
      });
    }

    root.querySelector("#coachStudyForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.classList.remove("show");
      const btn = root.querySelector("#btnSaveCoachStudy");
      btn.disabled = true;
      btn.querySelector("span").textContent = "Salvando...";
      try {
        let contentUrl = root.querySelector("#smUrl").value.trim();
        const fileInput = root.querySelector("#smFileUpload");
        if (fileInput.files && fileInput.files[0]) {
          const file = fileInput.files[0];
          contentUrl = await PS.uploadTeamMedia("study", file, file.name, file.type);
        }
        if (!contentUrl) {
          throw new Error("Informe um link (YouTube/PDF/Slides) ou envie um arquivo.");
        }

        await PS.saveStudyMaterial({
          id: root.querySelector("#smEditId").value || null,
          title: root.querySelector("#smTitle").value,
          module_name: root.querySelector("#smModule").value,
          material_type: root.querySelector("#smType").value,
          content_url: contentUrl,
          cover_url: root.querySelector("#smCoverUrl").value,
          duration_label: root.querySelector("#smDuration").value,
          is_featured: root.querySelector("#smFeatured").value === "true",
          description: root.querySelector("#smDesc").value
        });
        closeModal();
        await load();
      } catch (err) {
        errEl.textContent = err.message || "Erro ao salvar material.";
        errEl.classList.add("show");
      } finally {
        btn.disabled = false;
        btn.querySelector("span").textContent = "Salvar e Publicar no Portal da Atleta →";
      }
    });

    root.querySelectorAll("[data-csf]").forEach((b) => {
      b.addEventListener("click", () => {
        root.querySelectorAll("[data-csf]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        st.filter = b.dataset.csf;
        renderList();
      });
    });

    async function load() {
      try {
        st.materials = await PS.listStudyMaterials();
        renderList();
      } catch (err) {
        root.querySelector("#coachStudyList").innerHTML = `<div class="tp-empty" style="color:#FCA5A5;">Aguardando execução do SQL da Fase 2 ou erro: ${esc(err.message)}</div>`;
      }
    }

    return { load };
  };
})();

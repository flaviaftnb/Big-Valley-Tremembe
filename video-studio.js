/* ============================================================================
   ESTÚDIO DE VÍDEO DO COACH (YOUTUBE + TELESTRATOR + COMPILADOR LOCAL) - FASE 4
   TREMEMBÉ BIG VALLEY
   ============================================================================ */

(function () {
  const PS = window.PhasesStore;

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pickBestMimeType() {
    const candidates = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    if (!window.MediaRecorder) return "";
    for (const m of candidates) {
      if (MediaRecorder.isTypeSupported(m)) return m;
    }
    return "";
  }

  window.initCoachVideoStudio = function initCoachVideoStudio(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const st = {
      subtab: "telestrator", // 'telestrator' | 'compiler'
      sourceType: "none",    // 'none' | 'youtube' | 'local'
      drawEnabled: true,
      tool: "pen",           // 'pen' | 'arrow' | 'line' | 'circle' | 'rect' | 'text'
      color: "#FACC15",
      lineWidth: 4,
      shapes: [],
      draft: null,
      localVideoUrl: null,
      recording: false,
      recStream: null,
      recRecorder: null,
      recRaf: null,
      clips: [], // { id, file, url, name, duration, start, end }
      compiling: false
    };

    root.innerHTML = `
      <div class="pb-subtabs">
        <button type="button" class="tp-pill active" data-vssub="telestrator">YouTube / Vídeo + Desenhar por Cima</button>
        <button type="button" class="tp-pill" data-vssub="compiler">Compilar / Juntar Vídeos e Exportar</button>
      </div>

      <!-- ==================== SUB-ABA 1: TELESTRATOR (YOUTUBE OU LOCAL) ==================== -->
      <div id="vsSubTelestrator">
        <div class="coach-card" style="margin-bottom:1.1rem;">
          <div style="display:flex;gap:0.65rem;flex-wrap:wrap;align-items:flex-end;">
            <div class="tp-field" style="flex:1 1 320px;margin-bottom:0;">
              <label for="vsYoutubeUrl">Abrir Vídeo do YouTube (cole o link)</label>
              <input type="url" id="vsYoutubeUrl" class="tp-input" placeholder="https://www.youtube.com/watch?v=...">
            </div>
            <button type="button" class="tp-btn-gold" id="btnVsLoadYt" style="padding:0.78rem 1.15rem;">Abrir YouTube →</button>
            <label class="tp-btn-outline" style="padding:0.78rem 1.1rem;cursor:pointer;">
              <span>Ou Abrir Vídeo Local (.mp4/.webm)</span>
              <input type="file" id="vsLocalFile" accept="video/mp4,video/webm,video/*" style="display:none;">
            </label>
          </div>
        </div>

        <div class="coach-card">
          <!-- Barra de Ferramentas de Desenho -->
          <div class="pb-tools-bar">
            <div class="pb-tool-group">
              <button type="button" class="pb-tool-btn active" id="btnVsModeToggle">✏ Desenhar por Cima: ATIVO</button>
              <button type="button" class="pb-tool-btn active" data-vstool="pen">Caneta</button>
              <button type="button" class="pb-tool-btn" data-vstool="arrow">↗ Seta</button>
              <button type="button" class="pb-tool-btn" data-vstool="line">／ Linha</button>
              <button type="button" class="pb-tool-btn" data-vstool="circle">◯ Círculo</button>
              <button type="button" class="pb-tool-btn" data-vstool="rect">▭ Zona</button>
              <button type="button" class="pb-tool-btn" data-vstool="text">T Texto</button>
            </div>
            <div class="pb-tool-group">
              <button type="button" class="vs-color-dot active" data-vscolor="#FACC15" style="background:#FACC15;" title="Amarelo Ouro"></button>
              <button type="button" class="vs-color-dot" data-vscolor="#EF4444" style="background:#EF4444;" title="Vermelho"></button>
              <button type="button" class="vs-color-dot" data-vscolor="#38BDF8" style="background:#38BDF8;" title="Azul"></button>
              <button type="button" class="vs-color-dot" data-vscolor="#22C55E" style="background:#22C55E;" title="Verde"></button>
              <button type="button" class="vs-color-dot" data-vscolor="#FFFFFF" style="background:#FFFFFF;" title="Branco"></button>
              <select id="vsLineWidth" class="tp-select" style="width:auto;padding:0.35rem 0.55rem;font-size:0.74rem;">
                <option value="3">Fino</option>
                <option value="4" selected>Médio</option>
                <option value="7">Grosso</option>
              </select>
              <button type="button" class="pb-tool-btn" id="btnVsUndo">↶ Desfazer</button>
              <button type="button" class="pb-tool-btn" id="btnVsClear">Limpar</button>
            </div>
          </div>

          <!-- Palco do Vídeo + Camada de Desenho -->
          <div class="vs-stage-wrap" id="vsStageWrap">
            <div class="vs-placeholder" id="vsPlaceholder">
              <strong style="color:#F2C94C;font-size:1.1rem;">Estúdio de Análise Tática Big Valley</strong>
              <span>Cole um link do YouTube ou abra um vídeo local (.mp4 / .webm) acima para assistir e desenhar rotas, setas e marcações por cima do vídeo!</span>
            </div>
            <iframe id="vsYtFrame" class="tp-hidden" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
            <video id="vsLocalVideo" class="tp-hidden" controls playsinline></video>
            <canvas id="vsDrawCanvas" class="vs-draw-canvas drawing" width="1280" height="720"></canvas>
          </div>

          <!-- Controles extras para vídeo local & dica de uso -->
          <div class="vs-controls-bar">
            <span style="font-size:0.78rem;color:#B0B0B0;font-family:'Montserrat',sans-serif;" id="vsStatusHint">
              Dica: alterne entre <strong>Desenhar por Cima</strong> e <strong>Controlar Vídeo</strong> (atalho tecla <code>D</code>) para pausar/avançar o YouTube e anotar no frame exato.
            </span>
            <div id="vsLocalControls" class="pb-tool-group tp-hidden">
              <button type="button" class="pb-tool-btn" data-speed="0.25">0.25x</button>
              <button type="button" class="pb-tool-btn" data-speed="0.5">0.5x</button>
              <button type="button" class="pb-tool-btn active" data-speed="1">1x</button>
              <button type="button" class="pb-tool-btn" id="btnVsSnapJpeg">📷 Print Anotado (JPEG)</button>
              <button type="button" class="tp-btn-gold" id="btnVsRecordLocal" style="padding:0.48rem 0.9rem;font-size:0.74rem;">● Gravar Análise</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== SUB-ABA 2: COMPILAR / JUNTAR VÍDEOS LOCAIS ==================== -->
      <div id="vsSubCompiler" class="tp-hidden">
        <div class="coach-card" style="margin-bottom:1.1rem;">
          <div class="coach-card-head">
            <div>
              <h3 class="coach-card-title">COMPILAR / JUNTAR VÍDEOS (.MP4 / .WEBM)</h3>
              <div style="font-size:0.82rem;color:#B0B0B0;margin-top:0.2rem;">
                Adicione os vídeos gravados no celular ou PC, escolha a ordem e os trechos (início/fim) e exporte um único vídeo compilado direto no navegador.
              </div>
            </div>
            <label class="tp-btn-gold" style="cursor:pointer;">
              <span>+ Adicionar Vídeos Locais</span>
              <input type="file" id="vsCompilerFiles" accept="video/mp4,video/webm,video/*" multiple style="display:none;">
            </label>
          </div>

          <div class="tp-tx-list" id="vsClipsList">
            <div class="tp-empty">Nenhum clipe adicionado ainda. Clique em <strong>+ Adicionar Vídeos Locais</strong> para escolher 2 ou mais vídeos (.mp4 / .webm).</div>
          </div>

          <div class="vs-controls-bar" style="margin-top:1.1rem;">
            <div class="pb-tool-group">
              <label for="vsCompRes" style="font-size:0.76rem;color:#B0B0B0;font-weight:700;">Resolução:</label>
              <select id="vsCompRes" class="tp-select" style="width:auto;padding:0.42rem 0.7rem;font-size:0.8rem;">
                <option value="1280x720" selected>HD 720p (1280×720 — recomendado)</option>
                <option value="854x480">480p Rápido (854×480)</option>
                <option value="1920x1080">Full HD 1080p (1920×1080)</option>
              </select>
              <input type="text" id="vsCompWatermark" class="tp-input" style="width:220px;padding:0.45rem 0.75rem;font-size:0.8rem;" value="TREMEMBÉ BIG VALLEY" placeholder="Texto no canto (opcional)">
            </div>
            <button type="button" class="tp-btn-gold" id="btnVsCompileExport">Compilar e Exportar Vídeo Único →</button>
          </div>

          <div id="vsCompProgressBox" class="tp-hidden" style="margin-top:0.9rem;">
            <div style="display:flex;justify-content:space-between;font-size:0.8rem;color:#F2C94C;font-weight:700;">
              <span id="vsCompProgressText">Preparando compilação...</span>
              <span id="vsCompProgressPct">0%</span>
            </div>
            <div class="vs-progress-bar"><div class="vs-progress-fill" id="vsCompProgressFill"></div></div>
          </div>

          <div id="vsCompResultBox" class="tp-hidden" style="margin-top:1rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;margin-bottom:0.75rem;">
              <strong style="color:#4ADE80;font-family:'Montserrat',sans-serif;font-size:0.88rem;">✓ Vídeo compilado pronto!</strong>
              <a id="vsCompDownloadLink" href="#" download="compilacao-big-valley.webm" class="tp-btn-gold" style="padding:0.55rem 1rem;font-size:0.78rem;">Baixar Vídeo Compilado →</a>
            </div>
            <video id="vsCompPreview" controls style="width:100%;max-height:420px;border-radius:12px;background:#000;"></video>
          </div>
        </div>
      </div>
    `;

    const drawCanvas = root.querySelector("#vsDrawCanvas");
    const dCtx = drawCanvas.getContext("2d");
    const localVideo = root.querySelector("#vsLocalVideo");
    const ytFrame = root.querySelector("#vsYtFrame");
    const placeholder = root.querySelector("#vsPlaceholder");

    /* === DESENHO NO CANVAS DO TELESTRATOR === */
    function drawShape(ctx, s) {
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (s.tool === "pen") {
        if (!s.points || s.points.length < 2) { ctx.restore(); return; }
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
        ctx.stroke();
      } else if (s.tool === "line" || s.tool === "arrow") {
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
        if (s.tool === "arrow") {
          const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
          const head = 16 + s.width * 1.6;
          ctx.beginPath();
          ctx.moveTo(s.x2, s.y2);
          ctx.lineTo(s.x2 - head * Math.cos(ang - Math.PI / 6), s.y2 - head * Math.sin(ang - Math.PI / 6));
          ctx.lineTo(s.x2 - head * Math.cos(ang + Math.PI / 6), s.y2 - head * Math.sin(ang + Math.PI / 6));
          ctx.closePath();
          ctx.fill();
        }
      } else if (s.tool === "circle") {
        const cx = (s.x1 + s.x2) / 2;
        const cy = (s.y1 + s.y2) / 2;
        const rx = Math.max(8, Math.abs(s.x2 - s.x1) / 2);
        const ry = Math.max(8, Math.abs(s.y2 - s.y1) / 2);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.tool === "rect") {
        ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
      } else if (s.tool === "text") {
        ctx.font = `800 ${20 + s.width * 2}px Montserrat, Arial, sans-serif`;
        ctx.shadowColor = "rgba(0,0,0,0.85)";
        ctx.shadowBlur = 6;
        ctx.fillText(s.text || "", s.x1, s.y1);
      }
      ctx.restore();
    }

    function redrawOverlay() {
      dCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
      st.shapes.forEach((s) => drawShape(dCtx, s));
      if (st.draft) drawShape(dCtx, st.draft);
    }

    function ptFromEvent(e) {
      const rect = drawCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * drawCanvas.width,
        y: ((e.clientY - rect.top) / rect.height) * drawCanvas.height
      };
    }

    drawCanvas.addEventListener("pointerdown", (e) => {
      if (!st.drawEnabled) return;
      const pt = ptFromEvent(e);
      if (st.tool === "text") {
        const txt = window.prompt("Digite a anotação para colocar sobre o vídeo:");
        if (txt && txt.trim()) {
          st.shapes.push({ tool: "text", color: st.color, width: st.lineWidth, x1: pt.x, y1: pt.y, text: txt.trim() });
          redrawOverlay();
        }
        return;
      }
      drawCanvas.setPointerCapture(e.pointerId);
      if (st.tool === "pen") {
        st.draft = { tool: "pen", color: st.color, width: st.lineWidth, points: [pt] };
      } else {
        st.draft = { tool: st.tool, color: st.color, width: st.lineWidth, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      }
      redrawOverlay();
    });

    drawCanvas.addEventListener("pointermove", (e) => {
      if (!st.draft) return;
      const pt = ptFromEvent(e);
      if (st.draft.tool === "pen") {
        st.draft.points.push(pt);
      } else {
        st.draft.x2 = pt.x;
        st.draft.y2 = pt.y;
      }
      redrawOverlay();
    });

    drawCanvas.addEventListener("pointerup", () => {
      if (!st.draft) return;
      st.shapes.push(st.draft);
      st.draft = null;
      redrawOverlay();
    });

    /* === MODO DESENHAR vs INTERAGIR COM VÍDEO === */
    function setDrawMode(on) {
      st.drawEnabled = on;
      drawCanvas.classList.toggle("drawing", on);
      drawCanvas.classList.toggle("passthrough", !on);
      const btn = root.querySelector("#btnVsModeToggle");
      btn.classList.toggle("active", on);
      btn.textContent = on ? "✏ Desenhar por Cima: ATIVO" : "▶ Controlar Vídeo (Desenho Pausado)";
    }

    root.querySelector("#btnVsModeToggle").addEventListener("click", () => setDrawMode(!st.drawEnabled));
    document.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() === "d" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        if (!root.closest(".tp-hidden")) setDrawMode(!st.drawEnabled);
      }
    });

    root.querySelectorAll("[data-vstool]").forEach((b) => {
      b.addEventListener("click", () => {
        st.tool = b.dataset.vstool;
        root.querySelectorAll("[data-vstool]").forEach((x) => x.classList.toggle("active", x.dataset.vstool === st.tool));
        setDrawMode(true);
      });
    });

    root.querySelectorAll("[data-vscolor]").forEach((b) => {
      b.addEventListener("click", () => {
        st.color = b.dataset.vscolor;
        root.querySelectorAll("[data-vscolor]").forEach((x) => x.classList.toggle("active", x.dataset.vscolor === st.color));
      });
    });

    root.querySelector("#vsLineWidth").addEventListener("change", (e) => { st.lineWidth = Number(e.target.value) || 4; });
    root.querySelector("#btnVsUndo").addEventListener("click", () => { st.shapes.pop(); redrawOverlay(); });
    root.querySelector("#btnVsClear").addEventListener("click", () => { st.shapes = []; st.draft = null; redrawOverlay(); });

    /* === CARREGAR YOUTUBE === */
    root.querySelector("#btnVsLoadYt").addEventListener("click", () => {
      const url = root.querySelector("#vsYoutubeUrl").value.trim();
      const id = PS ? PS.extractYouTubeId(url) : "";
      if (!id) {
        alert("Cole um link válido do YouTube (ex.: https://www.youtube.com/watch?v=...)");
        return;
      }
      st.sourceType = "youtube";
      placeholder.classList.add("tp-hidden");
      localVideo.classList.add("tp-hidden");
      localVideo.pause();
      ytFrame.classList.remove("tp-hidden");
      ytFrame.src = `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1`;
      root.querySelector("#vsLocalControls").classList.add("tp-hidden");
      setDrawMode(false); // começa liberando play no YouTube; 1 clique ativa desenho
    });

    /* === CARREGAR VÍDEO LOCAL === */
    root.querySelector("#vsLocalFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (st.localVideoUrl) URL.revokeObjectURL(st.localVideoUrl);
      st.localVideoUrl = URL.createObjectURL(file);
      st.sourceType = "local";
      placeholder.classList.add("tp-hidden");
      ytFrame.classList.add("tp-hidden");
      ytFrame.src = "";
      localVideo.src = st.localVideoUrl;
      localVideo.classList.remove("tp-hidden");
      root.querySelector("#vsLocalControls").classList.remove("tp-hidden");
      setDrawMode(false);
    });

    root.querySelectorAll("[data-speed]").forEach((b) => {
      b.addEventListener("click", () => {
        localVideo.playbackRate = parseFloat(b.dataset.speed) || 1;
        root.querySelectorAll("[data-speed]").forEach((x) => x.classList.toggle("active", x === b));
      });
    });

    /* === PRINT ANOTADO (FRAME DO VÍDEO LOCAL + DESENHOS) === */
    root.querySelector("#btnVsSnapJpeg").addEventListener("click", () => {
      if (st.sourceType !== "local") return;
      const out = document.createElement("canvas");
      out.width = 1280;
      out.height = 720;
      const ctx = out.getContext("2d");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(localVideo, 0, 0, out.width, out.height);
      ctx.drawImage(drawCanvas, 0, 0, out.width, out.height);
      const a = document.createElement("a");
      a.href = out.toDataURL("image/jpeg", 0.93);
      a.download = `analise-tatica-big-valley-${Date.now()}.jpg`;
      a.click();
    });

    /* === GRAVAR ANÁLISE (VÍDEO LOCAL + DESENHOS AO VIVO) === */
    const recBtn = root.querySelector("#btnVsRecordLocal");
    recBtn.addEventListener("click", () => {
      if (st.sourceType !== "local") return;
      if (st.recording) {
        st.recording = false;
        if (st.recRaf) cancelAnimationFrame(st.recRaf);
        if (st.recRecorder && st.recRecorder.state !== "inactive") st.recRecorder.stop();
        recBtn.innerHTML = "● Gravar Análise";
        return;
      }

      const comp = document.createElement("canvas");
      comp.width = 1280;
      comp.height = 720;
      const cCtx = comp.getContext("2d");
      const mime = pickBestMimeType();
      if (!mime) {
        alert("Seu navegador não suporta gravação de vídeo direta.");
        return;
      }

      const stream = comp.captureStream(30);
      const chunks = [];
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `analise-anotada-big-valley.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      };

      st.recording = true;
      st.recRecorder = recorder;
      recorder.start(250);
      recBtn.innerHTML = `<span class="vs-rec-dot"></span>Parar e Baixar`;

      const tick = () => {
        if (!st.recording) return;
        cCtx.fillStyle = "#000";
        cCtx.fillRect(0, 0, comp.width, comp.height);
        cCtx.drawImage(localVideo, 0, 0, comp.width, comp.height);
        cCtx.drawImage(drawCanvas, 0, 0, comp.width, comp.height);
        st.recRaf = requestAnimationFrame(tick);
      };
      tick();
    });

    /* ========================================================================
       SUB-ABA 2: COMPILAR / JUNTAR MÚLTIPLOS VÍDEOS LOCAIS E EXPORTAR
       ======================================================================== */
    function readVideoDuration(url) {
      return new Promise((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
        v.onerror = () => resolve(0);
        v.src = url;
      });
    }

    function renderClips() {
      const wrap = root.querySelector("#vsClipsList");
      if (st.clips.length === 0) {
        wrap.innerHTML = `<div class="tp-empty">Nenhum clipe adicionado ainda. Clique em <strong>+ Adicionar Vídeos Locais</strong> para escolher 2 ou mais vídeos (.mp4 / .webm).</div>`;
        return;
      }

      wrap.innerHTML = st.clips.map((c, idx) => `
        <div class="vs-clip-row">
          <div style="min-width:0;flex:1;">
            <strong style="color:#F2C94C;margin-right:0.4rem;">#${idx + 1}</strong>
            <strong style="color:#fff;font-size:0.88rem;">${esc(c.name)}</strong>
            <span style="font-size:0.75rem;color:#999;margin-left:0.5rem;">(Duração: ${c.duration.toFixed(1)}s)</span>
          </div>
          <div style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap;">
            <label style="font-size:0.72rem;color:#B0B0B0;">Início (s)
              <input type="number" class="tp-input vs-clip-start" data-idx="${idx}" value="${c.start.toFixed(1)}" min="0" max="${c.duration.toFixed(1)}" step="0.5" style="width:74px;padding:0.32rem 0.5rem;font-size:0.78rem;">
            </label>
            <label style="font-size:0.72rem;color:#B0B0B0;">Fim (s)
              <input type="number" class="tp-input vs-clip-end" data-idx="${idx}" value="${c.end.toFixed(1)}" min="0.5" max="${c.duration.toFixed(1)}" step="0.5" style="width:74px;padding:0.32rem 0.5rem;font-size:0.78rem;">
            </label>
            <button type="button" class="pb-tool-btn btn-clip-up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="pb-tool-btn btn-clip-dn" data-idx="${idx}" ${idx === st.clips.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="pb-tool-btn btn-clip-del" data-idx="${idx}" style="color:#FCA5A5;">×</button>
          </div>
        </div>
      `).join("");

      wrap.querySelectorAll(".vs-clip-start").forEach((inp) => {
        inp.addEventListener("change", () => {
          const c = st.clips[Number(inp.dataset.idx)];
          c.start = Math.max(0, Math.min(c.end - 0.3, parseFloat(inp.value) || 0));
          inp.value = c.start.toFixed(1);
        });
      });

      wrap.querySelectorAll(".vs-clip-end").forEach((inp) => {
        inp.addEventListener("change", () => {
          const c = st.clips[Number(inp.dataset.idx)];
          c.end = Math.max(c.start + 0.3, Math.min(c.duration, parseFloat(inp.value) || c.duration));
          inp.value = c.end.toFixed(1);
        });
      });

      wrap.querySelectorAll(".btn-clip-up").forEach((b) => {
        b.addEventListener("click", () => {
          const i = Number(b.dataset.idx);
          if (i <= 0) return;
          [st.clips[i - 1], st.clips[i]] = [st.clips[i], st.clips[i - 1]];
          renderClips();
        });
      });

      wrap.querySelectorAll(".btn-clip-dn").forEach((b) => {
        b.addEventListener("click", () => {
          const i = Number(b.dataset.idx);
          if (i >= st.clips.length - 1) return;
          [st.clips[i], st.clips[i + 1]] = [st.clips[i + 1], st.clips[i]];
          renderClips();
        });
      });

      wrap.querySelectorAll(".btn-clip-del").forEach((b) => {
        b.addEventListener("click", () => {
          const i = Number(b.dataset.idx);
          const [rem] = st.clips.splice(i, 1);
          if (rem && rem.url) URL.revokeObjectURL(rem.url);
          renderClips();
        });
      });
    }

    root.querySelector("#vsCompilerFiles").addEventListener("change", async (e) => {
      const files = [...(e.target.files || [])];
      for (const file of files) {
        const url = URL.createObjectURL(file);
        const dur = await readVideoDuration(url);
        st.clips.push({
          id: `${Date.now()}-${Math.random()}`,
          file,
          url,
          name: file.name,
          duration: dur || 5,
          start: 0,
          end: dur || 5
        });
      }
      e.target.value = "";
      renderClips();
    });

    root.querySelector("#btnVsCompileExport").addEventListener("click", async () => {
      if (st.compiling) return;
      if (st.clips.length === 0) {
        alert("Adicione pelo menos 1 vídeo local (.mp4 / .webm) para compilar.");
        return;
      }
      const mime = pickBestMimeType();
      if (!mime) {
        alert("Seu navegador não suporta exportação de vídeo (MediaRecorder). Use Chrome ou Edge atualizado.");
        return;
      }

      st.compiling = true;
      const btn = root.querySelector("#btnVsCompileExport");
      btn.disabled = true;
      btn.textContent = "Compilando vídeos...";

      const progBox = root.querySelector("#vsCompProgressBox");
      const progTxt = root.querySelector("#vsCompProgressText");
      const progPct = root.querySelector("#vsCompProgressPct");
      const progFill = root.querySelector("#vsCompProgressFill");
      const resBox = root.querySelector("#vsCompResultBox");
      progBox.classList.remove("tp-hidden");
      resBox.classList.add("tp-hidden");

      const [outW, outH] = (root.querySelector("#vsCompRes").value || "1280x720").split("x").map(Number);
      const watermark = root.querySelector("#vsCompWatermark").value.trim();

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");

      const player = document.createElement("video");
      player.playsInline = true;
      player.crossOrigin = "anonymous";

      // Captura áudio dos vídeos usando Web Audio API
      let audioCtx = null;
      let combinedStream = canvas.captureStream(30);
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtor();
        const srcNode = audioCtx.createMediaElementSource(player);
        const destNode = audioCtx.createMediaStreamDestination();
        srcNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((tr) => combinedStream.addTrack(tr));
      } catch (_) {
        // segue apenas com vídeo caso áudio não esteja disponível
      }

      const chunks = [];
      const recorder = new MediaRecorder(combinedStream, { mimeType: mime, videoBitsPerSecond: 4000000 });
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

      const totalSec = st.clips.reduce((acc, c) => acc + Math.max(0.2, c.end - c.start), 0);
      let elapsedBefore = 0;

      const recordDone = new Promise((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });

      recorder.start(250);

      try {
        for (let idx = 0; idx < st.clips.length; idx++) {
          const clip = st.clips[idx];
          progTxt.textContent = `Processando clipe ${idx + 1} de ${st.clips.length}: ${clip.name}`;

          await new Promise((resolve, reject) => {
            player.src = clip.url;
            player.onloadeddata = () => {
              player.currentTime = clip.start;
            };
            player.onseeked = async () => {
              player.onseeked = null;
              try {
                await player.play();
              } catch (err) {
                reject(err);
                return;
              }
              const drawLoop = () => {
                if (player.paused || player.ended || player.currentTime >= clip.end - 0.04) {
                  player.pause();
                  resolve();
                  return;
                }
                // Letterbox proporcional preservando proporção original do vídeo
                ctx.fillStyle = "#000000";
                ctx.fillRect(0, 0, outW, outH);
                const vw = player.videoWidth || outW;
                const vh = player.videoHeight || outH;
                const scale = Math.min(outW / vw, outH / vh);
                const dw = vw * scale;
                const dh = vh * scale;
                ctx.drawImage(player, (outW - dw) / 2, (outH - dh) / 2, dw, dh);

                if (watermark) {
                  ctx.fillStyle = "rgba(10,10,10,0.65)";
                  ctx.fillRect(16, outH - 42, ctx.measureText(watermark).width + 36, 28);
                  ctx.fillStyle = "#F2C94C";
                  ctx.font = "800 15px Montserrat, Arial, sans-serif";
                  ctx.fillText(watermark, 28, outH - 23);
                }

                const curProgress = elapsedBefore + Math.max(0, player.currentTime - clip.start);
                const pct = Math.min(99, Math.round((curProgress / totalSec) * 100));
                progPct.textContent = `${pct}%`;
                progFill.style.width = `${pct}%`;

                requestAnimationFrame(drawLoop);
              };
              requestAnimationFrame(drawLoop);
            };
            player.onerror = () => reject(new Error(`Erro ao ler vídeo: ${clip.name}`));
          });

          elapsedBefore += Math.max(0.2, clip.end - clip.start);
        }

        recorder.stop();
        const finalBlob = await recordDone;
        if (audioCtx) audioCtx.close().catch(() => {});

        progPct.textContent = "100%";
        progFill.style.width = "100%";
        progTxt.textContent = "Compilação finalizada com sucesso!";

        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const outUrl = URL.createObjectURL(finalBlob);
        root.querySelector("#vsCompPreview").src = outUrl;
        const dl = root.querySelector("#vsCompDownloadLink");
        dl.href = outUrl;
        dl.download = `compilacao-big-valley-${Date.now()}.${ext}`;
        resBox.classList.remove("tp-hidden");
      } catch (err) {
        alert(err.message || "Erro durante a compilação dos vídeos.");
        if (recorder.state !== "inactive") recorder.stop();
      } finally {
        st.compiling = false;
        btn.disabled = false;
        btn.textContent = "Compilar e Exportar Vídeo Único →";
      }
    });

    /* === SUB-ABAS === */
    root.querySelectorAll("[data-vssub]").forEach((b) => {
      b.addEventListener("click", () => {
        st.subtab = b.dataset.vssub;
        root.querySelectorAll("[data-vssub]").forEach((x) => x.classList.toggle("active", x.dataset.vssub === st.subtab));
        root.querySelector("#vsSubTelestrator").classList.toggle("tp-hidden", st.subtab !== "telestrator");
        root.querySelector("#vsSubCompiler").classList.toggle("tp-hidden", st.subtab !== "compiler");
      });
    });
  };
})();

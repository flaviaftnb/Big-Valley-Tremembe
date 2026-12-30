/* ============================================================================
   CRIADOR DE JOGADAS, FORMAÇÕES, JPEG PERSONALIZADO & GERADOR DE WRIST (FASE 3)
   TREMEMBÉ BIG VALLEY - FLAG FOOTBALL FEMININO 5x5
   ============================================================================ */

(function () {
  const PS = window.PhasesStore;
  if (!PS) return;

  /* === PADRÃO VISUAL OFICIAL BIG VALLEY (NOMES, CORES E ESPESSURA FIXAS) ===
     Ataque:
       S  = Snapper (Branco / borda preta | rota Azul Claro #0284C7)
       QB = Quarterback (Dourado #D4A017 | rota #B45309)
       Y  = Aberto na Esquerda (Verde #16A34A | rota #16A34A)
       X  = Solo na Direita (Laranja #EA580C | rota #EA580C) -> Vermelho reservado p/ Snap Lateral!
       H  = Híbrido (Roxo #9333EA | rota #9333EA)
     Snap Lateral: linha pontilhada Vermelha (#DC2626) saindo do S até a atleta escolhida.
  ============================================================================ */
  const BASE_W = 1000;
  const BASE_H = 640;
  const HEADER_H = 56;
  const LOS_Y = 475;
  const STD_LINE_WIDTH = 4.6;
  const PLAYER_RADIUS = 20;
  const LATERAL_SNAP_COLOR = "#DC2626";

  const PLAYERS_PRESET = {
    offense: [
      { id: "S",  label: "S",  name: "Snapper",      fill: "#FFFFFF", stroke: "#0A0A0A", text: "#0A0A0A", routeColor: "#0284C7", x: 500, y: LOS_Y },
      { id: "QB", label: "QB", name: "Quarterback",  fill: "#D4A017", stroke: "#0A0A0A", text: "#0A0A0A", routeColor: "#B45309", x: 500, y: LOS_Y + 62 },
      { id: "Y",  label: "Y",  name: "Aberto (Esq)", fill: "#16A34A", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#16A34A", x: 165, y: LOS_Y + 6 },
      { id: "H",  label: "H",  name: "Híbrido",      fill: "#9333EA", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#9333EA", x: 320, y: LOS_Y + 14 },
      { id: "X",  label: "X",  name: "Solo (Dir)",   fill: "#EA580C", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#EA580C", x: 840, y: LOS_Y + 6 }
    ],
    defense: [
      { id: "R",   label: "R",   name: "Rusher",    fill: "#DC2626", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#DC2626", x: 500, y: LOS_Y - 120 },
      { id: "CB1", label: "CB1", name: "Corner E.", fill: "#2563EB", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#2563EB", x: 185, y: LOS_Y - 85 },
      { id: "CB2", label: "CB2", name: "Corner D.", fill: "#9333EA", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#9333EA", x: 815, y: LOS_Y - 85 },
      { id: "S1",  label: "S1",  name: "Safety E.", fill: "#16A34A", stroke: "#FFFFFF", text: "#FFFFFF", routeColor: "#16A34A", x: 350, y: LOS_Y - 210 },
      { id: "S2",  label: "S2",  name: "Safety D.", fill: "#D4A017", stroke: "#0A0A0A", text: "#0A0A0A", routeColor: "#B45309", x: 650, y: LOS_Y - 210 }
    ]
  };

  const SITUATION_TAGS = {
    offense: [
      "1ª descida",
      "2ª descida longa",
      "2ª descida curta",
      "3ª descida longa",
      "3ª descida curta",
      "4ª descida curta",
      "4ª descida longa",
      "Especiais",
      "Redzone",
      "Conversão 1",
      "Conversão 2"
    ],
    defense: [
      "1ª descida",
      "2ª descida longa",
      "2ª descida curta",
      "3ª descida longa",
      "3ª descida curta",
      "4ª descida",
      "Redzone",
      "Conversão 1",
      "Conversão 2",
      "Blitz / Pressão",
      "Prevent / Fundo",
      "Especiais"
    ]
  };

  const BUILTIN_FORMATIONS = [
    { name: "Twins Left", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 155, y: 482 }, { id: "H", x: 310, y: 492 }, { id: "X", x: 840, y: 482 }
    ]},
    { name: "Twins Right", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 165, y: 482 }, { id: "H", x: 690, y: 492 }, { id: "X", x: 845, y: 482 }
    ]},
    { name: "Trips Left", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 130, y: 482 }, { id: "H", x: 250, y: 496 }, { id: "X", x: 360, y: 492 }
    ]},
    { name: "Trips Right", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 640, y: 492 }, { id: "H", x: 750, y: 496 }, { id: "X", x: 870, y: 482 }
    ]},
    { name: "Bunch Right", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 690, y: 482 }, { id: "H", x: 740, y: 512 }, { id: "X", x: 790, y: 482 }
    ]},
    { name: "Spread / Balanced", side: "offense", players: [
      { id: "S", x: 500, y: 475 }, { id: "QB", x: 500, y: 540 }, { id: "Y", x: 160, y: 482 }, { id: "H", x: 500, y: 598 }, { id: "X", x: 840, y: 482 }
    ]},
    { name: "Defesa 3-2 Cover 2", side: "defense", players: [
      { id: "R", x: 500, y: 355 }, { id: "CB1", x: 185, y: 388 }, { id: "CB2", x: 815, y: 388 }, { id: "S1", x: 335, y: 245 }, { id: "S2", x: 665, y: 245 }
    ]},
    { name: "Defesa 2-3 Cover 3", side: "defense", players: [
      { id: "R", x: 500, y: 355 }, { id: "CB1", x: 200, y: 295 }, { id: "CB2", x: 800, y: 295 }, { id: "S1", x: 500, y: 215 }, { id: "S2", x: 500, y: 410 }
    ]}
  ];

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Compatibilidade automática com jogadas antigas salvas com C->S e Z->H
  function normalizeLegacyPlayerId(id) {
    if (id === "C") return "S";
    if (id === "Z") return "H";
    return id;
  }

  function clonePlayers(side, coordsOverride) {
    const base = PLAYERS_PRESET[side === "defense" ? "defense" : "offense"];
    return base.map((p) => {
      let ov = null;
      if (Array.isArray(coordsOverride)) {
        ov = coordsOverride.find((c) => normalizeLegacyPlayerId(c.id) === p.id);
      }
      return { ...p, x: ov ? Number(ov.x) : p.x, y: ov ? Number(ov.y) : p.y };
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || "#3B82F6").replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* === DESENHO DE SETA LIMPA (LINHA TERMINA EXATAMENTE NA BASE DA PONTA DA SETA!) === */
  function drawCleanArrowPath(ctx, points, color, lineWidth, dashed, headLen, isDraft) {
    if (!points || points.length < 2) return;
    const p2 = points[points.length - 1];
    let p1 = points[points.length - 2];
    for (let i = points.length - 2; i >= 0; i--) {
      if (Math.hypot(p2.x - points[i].x, p2.y - points[i].y) > 4) {
        p1 = points[i];
        break;
      }
    }
    const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);

    // Recua o ponto final da linha até a base da ponta da seta para NÃO vazar pra fora
    const trim = Math.min(headLen * 0.78, Math.max(0, segLen - 2));
    const endX = p2.x - trim * Math.cos(angle);
    const endY = p2.y - trim * Math.sin(angle);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (dashed) ctx.setLineDash([10, 9]);
    else ctx.setLineDash([]);
    if (isDraft) ctx.globalAlpha = 0.78;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Triângulo nítido da ponta da seta exatamente no ponto final p2
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p2.x - headLen * Math.cos(angle - Math.PI / 6.2), p2.y - headLen * Math.sin(angle - Math.PI / 6.2));
    ctx.lineTo(p2.x - headLen * Math.cos(angle + Math.PI / 6.2), p2.y - headLen * Math.sin(angle + Math.PI / 6.2));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* === RENDERIZADOR VETORIAL DO QUADRO DE JOGADAS (CANVAS, JPEG E WRIST) === */
  function renderPlayToCanvas(canvas, scene, targetW = BASE_W, targetH = BASE_H, options = {}) {
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");

    const wristMode = Boolean(options.wristMode);
    const theme = scene.theme || "white";
    const bgColor = theme === "green" ? "#14532D" : theme === "dark" ? "#0E0E0E" : "#FFFFFF";
    const gridColor = theme === "white" ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.12)";
    const losColor = theme === "white" ? "#0F172A" : "#F2C94C";
    const headerBg = theme === "white" ? "#0A0A0A" : "#111111";

    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, targetW, targetH);

    // No modo Wrist, recorta as margens vazias do topo/laterais para dar ZOOM real nas rotas e atletas!
    let viewX = 0, viewY = 0, viewW = BASE_W, viewH = BASE_H;
    if (wristMode) {
      viewX = 45;
      viewY = HEADER_H + 10;
      viewW = BASE_W - 90;
      viewH = BASE_H - (HEADER_H + 22);
    }

    const scale = Math.min(targetW / viewW, targetH / viewH);
    const drawW = viewW * scale;
    const drawH = viewH * scale;
    const offX = (targetW - drawW) / 2;
    const offY = (targetH - drawH) / 2;
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
    ctx.translate(-viewX, -viewY);

    ctx.fillStyle = bgColor;
    ctx.fillRect(viewX, viewY, viewW, viewH);

    // Cabeçalho Padronizado: FORMAÇÃO: Nome | JOGADA: Nome
    if (!options.hideHeader) {
      ctx.fillStyle = headerBg;
      ctx.fillRect(0, 0, BASE_W, HEADER_H);
      ctx.fillStyle = "#D4A017";
      ctx.fillRect(0, HEADER_H - 3, BASE_W, 3);

      const formLabel = `FORMAÇÃO: ${(scene.formationName || "SEM FORMAÇÃO").toUpperCase()}`;
      const playLabel = (scene.playName || "NOVA JOGADA").toUpperCase();

      ctx.font = "bold 21px Montserrat, Arial, sans-serif";
      ctx.fillStyle = "#F2C94C";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(formLabel, 22, HEADER_H / 2);

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "right";
      ctx.fillText(playLabel, BASE_W - 22, HEADER_H / 2);
    }

    // Linhas de jardas (+5, +10, +15, +20)
    const yardStep = 85;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = wristMode ? 2 : 1.6;
    ctx.setLineDash([]);
    ctx.font = "700 13px Montserrat, Arial, sans-serif";
    ctx.fillStyle = theme === "white" ? "rgba(15,23,42,0.35)" : "rgba(255,255,255,0.32)";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    for (let y = LOS_Y - yardStep, yd = 5; y > HEADER_H + 15; y -= yardStep, yd += 5) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(BASE_W - 20, y);
      ctx.stroke();
      if (!wristMode) ctx.fillText(`+${yd} yds`, 24, y - 10);
    }

    // Linha de Scrimmage (LOS)
    ctx.strokeStyle = losColor;
    ctx.lineWidth = wristMode ? 3.5 : 2.8;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(20, LOS_Y);
    ctx.lineTo(BASE_W - 20, LOS_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!wristMode) {
      ctx.fillStyle = losColor;
      ctx.font = "800 12px Montserrat, Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("LOS", BASE_W - 24, LOS_Y - 10);
    }

    // Zonas de cobertura
    (scene.zones || []).forEach((z) => {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(z.cx, z.cy, Math.max(12, z.rx), Math.max(12, z.ry), 0, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(z.color || "#3B82F6", 0.22);
      ctx.fill();
      ctx.lineWidth = wristMode ? 3.5 : 2.5;
      ctx.strokeStyle = z.color || "#3B82F6";
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.restore();
    });

    const routeWidth = wristMode ? STD_LINE_WIDTH * 1.6 : STD_LINE_WIDTH;
    const arrowHead = wristMode ? 24 : 17;

    // Snap Lateral (linha pontilhada VERMELHA saindo do Snapper S até o alvo)
    if (scene.lateralSnap && scene.lateralSnap.targetId) {
      const snapper = (scene.players || []).find((p) => p.id === "S");
      const target = (scene.players || []).find((p) => p.id === scene.lateralSnap.targetId);
      if (snapper && target) {
        // Se o alvo tiver motion, aponta pro ponto final do motion; senão pro alvo direto
        const targetMotions = (scene.routes || []).filter((r) => normalizeLegacyPlayerId(r.playerId) === target.id && r.kind === "motion" && r.points && r.points.length >= 2);
        const dest = targetMotions.length
          ? targetMotions[targetMotions.length - 1].points[targetMotions[targetMotions.length - 1].points.length - 1]
          : { x: target.x, y: target.y };

        // Encurta levemente para encostar na borda do círculo do alvo
        const dist = Math.hypot(dest.x - snapper.x, dest.y - snapper.y);
        const ang = Math.atan2(dest.y - snapper.y, dest.x - snapper.x);
        const stopOffset = targetMotions.length ? 4 : (PLAYER_RADIUS + 4);
        const endPt = dist > stopOffset + 10
          ? { x: dest.x - stopOffset * Math.cos(ang), y: dest.y - stopOffset * Math.sin(ang) }
          : dest;

        drawCleanArrowPath(
          ctx,
          [{ x: snapper.x, y: snapper.y }, endPt],
          LATERAL_SNAP_COLOR,
          routeWidth,
          true,
          arrowHead,
          false
        );
      }
    }

    // Rotas e Motions
    (scene.routes || []).forEach((r) => {
      drawCleanArrowPath(ctx, r.points, r.color || "#EA580C", routeWidth, r.kind === "motion", arrowHead, false);
    });
    if (scene.draftRoute) {
      drawCleanArrowPath(ctx, scene.draftRoute.points, scene.draftRoute.color || "#EA580C", routeWidth, scene.draftRoute.kind === "motion", arrowHead, true);
    }

    // Jogadores
    const radius = wristMode ? PLAYER_RADIUS * 1.38 : PLAYER_RADIUS;
    const fontSz = wristMode ? 20 : 15;
    (scene.players || []).forEach((p) => {
      ctx.save();
      ctx.beginPath();
      if (p.id === "S") {
        const s = radius * 1.9;
        roundRect(ctx, p.x - s / 2, p.y - s / 2, s, s, 6);
      } else {
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = p.fill;
      ctx.fill();
      ctx.lineWidth = wristMode ? 4 : 3;
      ctx.strokeStyle = (theme === "white" && p.stroke === "#FFFFFF") ? "#0A0A0A" : p.stroke;
      ctx.stroke();

      ctx.fillStyle = p.text;
      ctx.font = `900 ${fontSz}px Montserrat, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.label, p.x, p.y + 1);
      ctx.restore();
    });

    if (!options.hideWatermark) {
      ctx.fillStyle = theme === "white" ? "rgba(10,10,10,0.38)" : "rgba(242,201,76,0.45)";
      ctx.font = "800 12px Montserrat, Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText("TREMEMBÉ BIG VALLEY • PLAYBOOK", BASE_W - 18, BASE_H - 12);
    }

    ctx.restore();
  }

  /* ============================================================================
     MODO 1: PORTAL DO COACH (CRIADOR DE JOGADAS + FORMAÇÕES + JPEG + WRIST)
     ============================================================================ */
  window.initCoachPlaybookStudio = function initCoachPlaybookStudio(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const st = {
      subtab: "designer",
      formations: [],
      plays: [],
      editingPlayId: null,
      side: "offense",
      theme: "white",
      tool: "route",
      activePlayerId: "Y",
      players: clonePlayers("offense"),
      routes: [],
      zones: [],
      lateralSnap: null, // { targetId: 'X' | 'Y' | 'H' | 'QB' }
      selectedTags: ["1ª descida"],
      routeLabels: {},   // { S: '...', QB: '...', Y: '...', H: '...', X: '...' }
      draftRoute: null,
      draggingPlayer: null,
      drawingFree: false,
      drawingZone: null,
      wristSelectedIds: []
    };

    root.innerHTML = `
      <div class="pb-subtabs">
        <button type="button" class="tp-pill active" data-pbsub="designer">Criar Jogada &amp; Formações</button>
        <button type="button" class="tp-pill" data-pbsub="library">Consultar Jogadas &amp; Formações</button>
        <button type="button" class="tp-pill" data-pbsub="wrist">Criar Wrist (Pulseira p/ Impressão)</button>
      </div>

      <!-- ==================== SUB-ABA 1: DESIGNER DE JOGADAS ==================== -->
      <div id="pbSubDesigner">
        <div class="pb-workspace">
          <!-- Lateral: Formação + Dados da Jogada -->
          <div class="pb-sidebar">
            <h3 class="coach-card-title" style="font-size:1.45rem;">CONFIGURAÇÃO DA JOGADA</h3>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="pbSide">Lado da Bola</label>
              <select id="pbSide" class="tp-select" style="padding:0.55rem 0.75rem;font-size:0.84rem;">
                <option value="offense">Ataque (S, QB, Y, H, X)</option>
                <option value="defense">Defesa (R, CB1, CB2, S1, S2)</option>
              </select>
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="pbFormationSelect">Carregar Formação (Padrão / Salvas)</label>
              <select id="pbFormationSelect" class="tp-select" style="padding:0.55rem 0.75rem;font-size:0.84rem;"></select>
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="pbFormationName">Formação: Nome *</label>
              <div style="display:flex;gap:0.4rem;">
                <input type="text" id="pbFormationName" class="tp-input" style="padding:0.55rem 0.75rem;font-size:0.84rem;" value="Twins Left" placeholder="Ex.: Twins Left">
                <button type="button" class="tp-btn-outline" id="btnPbSaveFormation" title="Salvar posicionamento atual como nova formação" style="padding:0.5rem 0.72rem;font-size:0.72rem;">Salvar Formação</button>
              </div>
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="pbPlayName">Nome da Jogada *</label>
              <input type="text" id="pbPlayName" class="tp-input" style="padding:0.55rem 0.75rem;font-size:0.84rem;" placeholder="Ex.: Carcará Flood, Slant &amp; Go...">
            </div>

            <!-- TAGS DE SITUAÇÃO (MÚLTIPLA ESCOLHA, CONDICIONADAS A ATAQUE/DEFESA) -->
            <div class="tp-field" style="margin-bottom:0;">
              <label>Situações / Tags (pode escolher várias)</label>
              <div class="pb-tags-wrap" id="pbTagsWrap"></div>
            </div>

            <!-- ROTA DE CADA ATLETA POR TEXTO (OPCIONAL) -->
            <div class="tp-field" style="margin-bottom:0;">
              <label>Rota / Função de cada atleta (opcional)</label>
              <div class="pb-route-text-grid" id="pbRouteTextGrid"></div>
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="pbNotes">Leitura / Observações da Jogada</label>
              <textarea id="pbNotes" class="tp-input" rows="2" style="padding:0.55rem 0.75rem;font-size:0.82rem;" placeholder="Ex.: 1ª leitura X no post, 2ª leitura H no flat..."></textarea>
            </div>

            <div style="display:flex;flex-direction:column;gap:0.55rem;margin-top:0.25rem;">
              <button type="button" class="tp-btn-gold" id="btnPbSavePlay" style="width:100%;">Salvar Jogada no Playbook →</button>
              <button type="button" class="tp-btn-outline" id="btnPbNewBlank" style="width:100%;padding:0.6rem;">Nova Jogada Limpa</button>
            </div>
            <div class="tp-alert tp-alert--success" id="pbSaveOk" style="margin:0;"></div>
            <div class="tp-alert tp-alert--error" id="pbSaveErr" style="margin:0;"></div>
          </div>

          <!-- Palco Principal: Quadro Tático + Exportar JPEG -->
          <div class="pb-stage-card">
            <div class="pb-tools-bar">
              <div class="pb-tool-group">
                <button type="button" class="pb-tool-btn" data-pbtool="move">✋ Mover Atletas</button>
                <button type="button" class="pb-tool-btn active" data-pbtool="route">↗ Rota (Pontos)</button>
                <button type="button" class="pb-tool-btn" data-pbtool="motion">⋯ Motion</button>
                <button type="button" class="pb-tool-btn" data-pbtool="free">✏ Mão Livre</button>
                <button type="button" class="pb-tool-btn" data-pbtool="zone">◯ Zona</button>
                <button type="button" class="pb-tool-btn pb-snap-btn" id="btnPbLateralSnap">⚡ Snap Lateral</button>
              </div>
              <div class="pb-tool-group">
                <button type="button" class="pb-tool-btn" id="btnPbFinishRoute">✓ Finalizar Rota</button>
                <button type="button" class="pb-tool-btn" id="btnPbUndo">↶ Desfazer</button>
                <button type="button" class="pb-tool-btn" id="btnPbClearRoutes">Limpar Rotas</button>
                <select id="pbTheme" class="tp-select" style="width:auto;padding:0.38rem 0.6rem;font-size:0.74rem;">
                  <option value="white">Fundo Branco (Impressão)</option>
                  <option value="green">Fundo Campo Verde</option>
                  <option value="dark">Fundo Big Valley Dark</option>
                </select>
              </div>
            </div>

            <!-- Seletor de Atleta Padronizado (cor & nome fixos) -->
            <div class="pb-player-chips" id="pbPlayerChips"></div>

            <!-- Quadro de Desenho -->
            <div class="pb-canvas-wrap">
              <canvas id="pbCanvas" class="pb-canvas" width="1000" height="640"></canvas>
            </div>

            <div class="pb-hint" id="pbToolHint">
              <strong>Modo Rota (Pontos):</strong> selecione a atleta acima, clique nos pontos da rota e dê <strong>duplo clique</strong> (ou <em>Finalizar Rota</em>). Se a atleta já tiver um <strong>Motion</strong>, a rota normal continua automaticamente a partir da ponta do motion!
            </div>

            <!-- Exportar JPEG com tamanho específico -->
            <div class="pb-export-box">
              <div>
                <div style="font-size:0.74rem;font-weight:800;color:#F2C94C;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:0.4rem;">Exportar em JPEG com Tamanho Específico (px)</div>
                <div class="pb-size-inputs">
                  <input type="number" id="pbExpW" class="tp-input" value="1200" min="200" max="4000" step="10" title="Largura em pixels">
                  <span style="color:#888;font-weight:700;">×</span>
                  <input type="number" id="pbExpH" class="tp-input" value="800" min="200" max="4000" step="10" title="Altura em pixels">
                  <button type="button" class="pb-tool-btn" data-expres="1200x800">1200×800</button>
                  <button type="button" class="pb-tool-btn" data-expres="1080x1080">1080×1080</button>
                  <button type="button" class="pb-tool-btn" data-expres="1920x1080">1920×1080</button>
                </div>
              </div>
              <button type="button" class="tp-btn-gold" id="btnPbExportJpeg">Baixar JPEG →</button>
            </div>
          </div>
        </div>
      </div>

      <!-- MINI POP-UP: SNAP LATERAL -->
      <div class="pb-mini-pop" id="pbSnapPopup" role="dialog" aria-modal="true">
        <div class="pb-mini-pop-card">
          <h4 style="font-family:'Bebas Neue',sans-serif;font-size:1.65rem;color:#FFFFFF;margin:0 0 0.35rem;letter-spacing:0.04em;">⚡ SNAP LATERAL</h4>
          <p style="font-size:0.8rem;color:#94A3B8;margin:0;">Escolha para qual atleta o Snapper (S) fará o snap lateral (linha pontilhada vermelha):</p>
          <div class="pb-mini-pop-targets" id="pbSnapTargets"></div>
          <div style="display:flex;gap:0.5rem;justify-content:center;">
            <button type="button" class="tp-btn-outline" id="btnPbSnapClear" style="padding:0.48rem 0.85rem;font-size:0.74rem;color:#FCA5A5;border-color:rgba(239,68,68,0.45);">Remover Snap Lateral</button>
            <button type="button" class="tp-btn-outline" id="btnPbSnapClose" style="padding:0.48rem 0.85rem;font-size:0.74rem;">Fechar</button>
          </div>
        </div>
      </div>

      <!-- ==================== SUB-ABA 2: CONSULTAR JOGADAS & FORMAÇÕES ==================== -->
      <div id="pbSubLibrary" class="tp-hidden">
        <div class="coach-card" style="margin-bottom:1.25rem;">
          <div class="coach-card-head">
            <h3 class="coach-card-title">FORMAÇÕES SALVAS</h3>
          </div>
          <div id="pbFormationsLibrary" style="display:flex;gap:0.65rem;flex-wrap:wrap;"></div>
        </div>

        <div class="tp-toolbar">
          <div class="tp-toolbar-left">
            <input type="search" id="pbLibSearch" class="tp-input" style="max-width:260px;padding:0.5rem 0.85rem;font-size:0.84rem;" placeholder="Buscar jogada, formação ou tag...">
            <select id="pbLibSideFilter" class="tp-select" style="width:auto;padding:0.5rem 0.85rem;font-size:0.84rem;">
              <option value="">Ataque &amp; Defesa</option>
              <option value="offense">Somente Ataque</option>
              <option value="defense">Somente Defesa</option>
            </select>
            <select id="pbLibTagFilter" class="tp-select" style="width:auto;padding:0.5rem 0.85rem;font-size:0.84rem;"></select>
          </div>
          <button type="button" class="tp-btn-gold" id="btnPbGoCreate">+ Criar Nova Jogada</button>
        </div>

        <div class="pb-gallery-grid" id="pbPlaysLibrary"></div>
      </div>

      <!-- ==================== SUB-ABA 3: CRIAR WRIST (WRISTBAND) ==================== -->
      <div id="pbSubWrist" class="tp-hidden">
        <div class="wrist-layout">
          <div class="pb-sidebar">
            <h3 class="coach-card-title" style="font-size:1.45rem;">CONFIGURAR WRIST</h3>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="wrTitle">Título na Wrist (opcional)</label>
              <input type="text" id="wrTitle" class="tp-input" value="BIG VALLEY • ATAQUE" style="padding:0.55rem 0.75rem;font-size:0.84rem;">
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label for="wrLayout">Estilo / Layout da Wrist</label>
              <select id="wrLayout" class="tp-select" style="padding:0.55rem 0.75rem;font-size:0.82rem;">
                <option value="minimal" selected>Minimalista Limpo (máximo espaço p/ rotas)</option>
                <option value="classic">Clássico Fino (barra escura compacta)</option>
                <option value="tactical">Card Tático (faixa dourada + formação)</option>
              </select>
            </div>

            <div class="tp-field-grid">
              <div class="tp-field" style="margin-bottom:0;">
                <label for="wrWidthCm">Largura Wrist (cm)</label>
                <input type="number" id="wrWidthCm" class="tp-input" value="10.5" min="4" max="20" step="0.5" style="padding:0.55rem 0.75rem;">
              </div>
              <div class="tp-field" style="margin-bottom:0;">
                <label for="wrHeightCm">Altura Wrist (cm)</label>
                <input type="number" id="wrHeightCm" class="tp-input" value="7.0" min="3" max="15" step="0.5" style="padding:0.55rem 0.75rem;">
              </div>
            </div>

            <div class="tp-field-grid">
              <div class="tp-field" style="margin-bottom:0;">
                <label for="wrGrid">Jogadas por Wrist</label>
                <select id="wrGrid" class="tp-select" style="padding:0.55rem 0.75rem;font-size:0.82rem;">
                  <option value="2x2">4 jogadas (2×2)</option>
                  <option value="3x2" selected>6 jogadas (3×2)</option>
                  <option value="4x2">8 jogadas (4×2)</option>
                  <option value="3x3">9 jogadas (3×3)</option>
                  <option value="4x3">12 jogadas (4×3)</option>
                </select>
              </div>
              <div class="tp-field" style="margin-bottom:0;">
                <label for="wrPerPage">Wrists por Página A4</label>
                <select id="wrPerPage" class="tp-select" style="padding:0.55rem 0.75rem;font-size:0.82rem;">
                  <option value="1">1 por página</option>
                  <option value="2">2 por página</option>
                  <option value="4" selected>4 por página</option>
                  <option value="6">6 por página</option>
                  <option value="8">8 por página</option>
                </select>
              </div>
            </div>

            <div class="tp-field" style="margin-bottom:0;">
              <label>Escolha as Jogadas da Wrist (<span id="wrSelCount">0</span> selecionadas)</label>
              <div id="wrPlaysPicker" style="display:flex;flex-direction:column;gap:0.4rem;max-height:240px;overflow-y:auto;"></div>
            </div>

            <div style="display:flex;flex-direction:column;gap:0.55rem;">
              <button type="button" class="tp-btn-gold" id="btnWrExportPdf" style="width:100%;">Baixar PDF A4 (Escala Real cm) →</button>
              <button type="button" class="tp-btn-outline" id="btnWrExportJpeg" style="width:100%;">Baixar Folha em JPEG (Alta Res.) →</button>
            </div>
          </div>

          <div class="wrist-preview-sheet">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.8rem;flex-wrap:wrap;gap:0.5rem;">
              <strong style="color:#F2C94C;font-family:'Montserrat',sans-serif;font-size:0.82rem;text-transform:uppercase;letter-spacing:0.08em;">Pré-visualização Folha A4 (21 × 29,7 cm)</strong>
              <span id="wrFitInfo" style="font-size:0.78rem;color:#B0B0B0;font-family:'Montserrat',sans-serif;"></span>
            </div>
            <canvas id="wrPreviewCanvas" class="wrist-preview-canvas" width="794" height="1123"></canvas>
          </div>
        </div>
      </div>
    `;

    const canvas = root.querySelector("#pbCanvas");

    function getScene() {
      return {
        side: st.side,
        theme: st.theme,
        formationName: root.querySelector("#pbFormationName").value.trim(),
        playName: root.querySelector("#pbPlayName").value.trim(),
        players: st.players,
        routes: st.routes,
        zones: st.zones,
        lateralSnap: st.lateralSnap,
        draftRoute: st.draftRoute
      };
    }

    function redraw() {
      renderPlayToCanvas(canvas, getScene(), BASE_W, BASE_H);
      const snapBtn = root.querySelector("#btnPbLateralSnap");
      if (snapBtn) {
        snapBtn.classList.toggle("tp-hidden", st.side !== "offense");
        snapBtn.classList.toggle("active", Boolean(st.lateralSnap && st.lateralSnap.targetId));
        snapBtn.textContent = (st.lateralSnap && st.lateralSnap.targetId)
          ? `⚡ Snap Lateral → ${st.lateralSnap.targetId}`
          : "⚡ Snap Lateral";
      }
    }

    function renderTagsSelector() {
      const wrap = root.querySelector("#pbTagsWrap");
      const options = SITUATION_TAGS[st.side] || SITUATION_TAGS.offense;
      wrap.innerHTML = options.map((tag) => {
        const active = st.selectedTags.includes(tag);
        return `<button type="button" class="pb-tag-chip ${active ? "active" : ""}" data-tag="${esc(tag)}">${esc(tag)}</button>`;
      }).join("");

      wrap.querySelectorAll(".pb-tag-chip").forEach((b) => {
        b.addEventListener("click", () => {
          const t = b.dataset.tag;
          const idx = st.selectedTags.indexOf(t);
          if (idx === -1) st.selectedTags.push(t);
          else st.selectedTags.splice(idx, 1);
          b.classList.toggle("active", idx === -1);
        });
      });
    }

    function renderRouteTextInputs() {
      const wrap = root.querySelector("#pbRouteTextGrid");
      wrap.innerHTML = st.players.map((p) => `
        <div class="pb-route-text-row">
          <span class="pb-route-text-badge" style="background:${p.fill};color:${p.text};border-color:${p.stroke === "#FFFFFF" ? "rgba(255,255,255,0.28)" : "#0A0A0A"};">${p.label}</span>
          <input type="text" class="tp-input pb-route-txt-inp" data-pid="${p.id}" value="${esc(st.routeLabels[p.id] || "")}" placeholder="${esc(p.name)} — ex.: Go, Slant, Flat..." style="padding:0.38rem 0.65rem;font-size:0.78rem;">
        </div>
      `).join("");

      wrap.querySelectorAll(".pb-route-txt-inp").forEach((inp) => {
        inp.addEventListener("input", () => {
          st.routeLabels[inp.dataset.pid] = inp.value;
        });
      });
    }

    function renderPlayerChips() {
      const wrap = root.querySelector("#pbPlayerChips");
      wrap.innerHTML = `<span style="font-size:0.72rem;font-weight:800;color:#B0B0B0;text-transform:uppercase;margin-right:0.25rem;">Atleta ativa:</span>` +
        st.players.map((p) => `
          <button type="button" class="pb-player-chip ${p.id === st.activePlayerId ? "active" : ""}" data-pid="${p.id}">
            <span class="pb-swatch" style="background:${p.routeColor};"></span>
            <span>${p.label} (${p.name})</span>
          </button>
        `).join("");

      wrap.querySelectorAll(".pb-player-chip").forEach((b) => {
        b.addEventListener("click", () => {
          finishDraftRoute();
          st.activePlayerId = b.dataset.pid;
          renderPlayerChips();
        });
      });
    }

    function populateFormationSelect() {
      const sel = root.querySelector("#pbFormationSelect");
      const custom = st.formations.filter((f) => f.side === st.side);
      const builtins = BUILTIN_FORMATIONS.filter((f) => f.side === st.side);
      sel.innerHTML = `<option value="">— Escolher formação —</option>` +
        (custom.length ? `<optgroup label="Minhas Formações Salvas">${custom.map((f) => `<option value="db:${f.id}">${esc(f.name)}</option>`).join("")}</optgroup>` : "") +
        `<optgroup label="Formações Padrão 5x5">${builtins.map((f, idx) => `<option value="bi:${idx}">${esc(f.name)}</option>`).join("")}</optgroup>`;
    }

    function populateLibTagFilter() {
      const sel = root.querySelector("#pbLibTagFilter");
      const allTags = [...new Set([...SITUATION_TAGS.offense, ...SITUATION_TAGS.defense])];
      sel.innerHTML = `<option value="">Todas as situações</option>` +
        allTags.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    }

    /* === PONTO DE PARTIDA DA ROTA: SE HOUVER MOTION ANTERIOR DA MESMA ATLETA, SEGUE DO FIM DO MOTION! === */
    function getStartPointForPlayer(player, kind) {
      if (kind !== "motion") {
        const motions = st.routes.filter((r) => normalizeLegacyPlayerId(r.playerId) === player.id && r.kind === "motion" && r.points && r.points.length >= 2);
        if (motions.length > 0) {
          const lastMotion = motions[motions.length - 1];
          const endPt = lastMotion.points[lastMotion.points.length - 1];
          return { x: endPt.x, y: endPt.y };
        }
      }
      return { x: player.x, y: player.y };
    }

    function finishDraftRoute() {
      if (st.draftRoute && st.draftRoute.points.length >= 2) {
        st.routes.push(st.draftRoute);
      }
      st.draftRoute = null;
      redraw();
    }

    function getCanvasPoint(e) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: Math.max(20, Math.min(BASE_W - 20, ((clientX - rect.left) / rect.width) * BASE_W)),
        y: Math.max(HEADER_H + 14, Math.min(BASE_H - 18, ((clientY - rect.top) / rect.height) * BASE_H))
      };
    }

    function findPlayerAt(pt) {
      return st.players.find((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= PLAYER_RADIUS + 10);
    }

    function activePlayer() {
      return st.players.find((p) => p.id === st.activePlayerId) || st.players[0];
    }

    function resetForNewPlay() {
      finishDraftRoute();
      st.editingPlayId = null;
      root.querySelector("#pbPlayName").value = "";
      root.querySelector("#pbNotes").value = "";
      st.routes = [];
      st.zones = [];
      st.lateralSnap = null;
      st.routeLabels = {};
      st.selectedTags = st.side === "defense" ? ["1ª descida"] : ["1ª descida"];
      st.draftRoute = null;
      renderTagsSelector();
      renderRouteTextInputs();
      redraw();
    }

    /* === INTERAÇÃO DO QUADRO (MOUSE & TOUCH) === */
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      const pt = getCanvasPoint(e);
      const hit = findPlayerAt(pt);

      if (st.tool === "move") {
        if (hit) {
          st.draggingPlayer = hit;
          st.activePlayerId = hit.id;
          renderPlayerChips();
        }
        return;
      }

      if (st.tool === "route" || st.tool === "motion") {
        if (hit && !st.draftRoute) {
          st.activePlayerId = hit.id;
          renderPlayerChips();
          const origin = getStartPointForPlayer(hit, st.tool);
          st.draftRoute = {
            playerId: hit.id,
            color: hit.routeColor,
            kind: st.tool,
            points: [origin]
          };
          redraw();
          return;
        }
        if (!st.draftRoute) {
          const ap = activePlayer();
          const origin = getStartPointForPlayer(ap, st.tool);
          st.draftRoute = {
            playerId: ap.id,
            color: ap.routeColor,
            kind: st.tool,
            points: [origin, pt]
          };
        } else {
          st.draftRoute.points.push(pt);
        }
        redraw();
        return;
      }

      if (st.tool === "free") {
        const ap = hit || activePlayer();
        st.activePlayerId = ap.id;
        renderPlayerChips();
        st.drawingFree = true;
        const origin = getStartPointForPlayer(ap, "route");
        st.draftRoute = {
          playerId: ap.id,
          color: ap.routeColor,
          kind: "route",
          points: [origin, pt]
        };
        redraw();
        return;
      }

      if (st.tool === "zone") {
        const ap = activePlayer();
        st.drawingZone = { startX: pt.x, startY: pt.y, cx: pt.x, cy: pt.y, rx: 25, ry: 20, color: ap.routeColor };
        st.zones.push(st.drawingZone);
        redraw();
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const pt = getCanvasPoint(e);
      if (st.draggingPlayer) {
        st.draggingPlayer.x = pt.x;
        st.draggingPlayer.y = pt.y;
        redraw();
      } else if (st.drawingFree && st.draftRoute) {
        const last = st.draftRoute.points[st.draftRoute.points.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) > 8) {
          st.draftRoute.points.push(pt);
          redraw();
        }
      } else if (st.drawingZone) {
        st.drawingZone.cx = (st.drawingZone.startX + pt.x) / 2;
        st.drawingZone.cy = (st.drawingZone.startY + pt.y) / 2;
        st.drawingZone.rx = Math.max(18, Math.abs(pt.x - st.drawingZone.startX) / 2);
        st.drawingZone.ry = Math.max(18, Math.abs(pt.y - st.drawingZone.startY) / 2);
        redraw();
      }
    });

    canvas.addEventListener("pointerup", () => {
      st.draggingPlayer = null;
      if (st.drawingFree) {
        st.drawingFree = false;
        finishDraftRoute();
      }
      if (st.drawingZone) {
        delete st.drawingZone.startX;
        delete st.drawingZone.startY;
        st.drawingZone = null;
        redraw();
      }
    });

    canvas.addEventListener("dblclick", () => {
      if (st.draftRoute) finishDraftRoute();
    });

    /* === MINI POP-UP: SNAP LATERAL === */
    const snapPop = root.querySelector("#pbSnapPopup");
    function openSnapPopup() {
      finishDraftRoute();
      const wrap = root.querySelector("#pbSnapTargets");
      const targets = st.players.filter((p) => p.id !== "S");
      wrap.innerHTML = targets.map((p) => {
        const isSel = st.lateralSnap && st.lateralSnap.targetId === p.id;
        return `
          <button type="button" class="tp-btn-outline btn-pick-snap" data-tid="${p.id}" style="padding:0.65rem 0.7rem;font-size:0.8rem;${isSel ? "border-color:#DC2626;background:rgba(220,38,38,0.2);color:#fff;" : ""}">
            <span class="pb-swatch" style="background:${p.fill};"></span>
            <span>${p.label} (${p.name})</span>
          </button>
        `;
      }).join("");

      wrap.querySelectorAll(".btn-pick-snap").forEach((b) => {
        b.addEventListener("click", () => {
          st.lateralSnap = { targetId: b.dataset.tid };
          snapPop.classList.remove("open");
          redraw();
        });
      });
      snapPop.classList.add("open");
    }

    root.querySelector("#btnPbLateralSnap").addEventListener("click", openSnapPopup);
    root.querySelector("#btnPbSnapClose").addEventListener("click", () => snapPop.classList.remove("open"));
    root.querySelector("#btnPbSnapClear").addEventListener("click", () => {
      st.lateralSnap = null;
      snapPop.classList.remove("open");
      redraw();
    });
    snapPop.addEventListener("click", (e) => { if (e.target === snapPop) snapPop.classList.remove("open"); });

    /* === FERRAMENTAS === */
    const HINTS = {
      move: "<strong>Modo Mover Atletas:</strong> arraste qualquer atleta pelo campo para montar sua formação e clique em <em>Salvar Formação</em>.",
      route: "<strong>Modo Rota (Pontos):</strong> selecione a atleta acima, clique nos pontos da rota e dê <strong>duplo clique</strong> (ou <em>Finalizar Rota</em>). Se houver <strong>Motion</strong> da atleta, a rota continua automaticamente da ponta do motion!",
      motion: "<strong>Modo Motion:</strong> desenha linha pontilhada de pré-snap. Depois troque para <em>Rota (Pontos)</em> para seguir a rota a partir do fim do motion!",
      free: "<strong>Modo Mão Livre:</strong> clique e arraste para desenhar uma rota curva livre com seta limpa.",
      zone: "<strong>Modo Zona:</strong> clique e arraste para criar uma zona de cobertura translúcida."
    };

    root.querySelectorAll("[data-pbtool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        finishDraftRoute();
        st.tool = btn.dataset.pbtool;
        root.querySelectorAll("[data-pbtool]").forEach((b) => b.classList.toggle("active", b.dataset.pbtool === st.tool));
        root.querySelector("#pbToolHint").innerHTML = HINTS[st.tool] || "";
      });
    });

    root.querySelector("#btnPbFinishRoute").addEventListener("click", finishDraftRoute);

    root.querySelector("#btnPbUndo").addEventListener("click", () => {
      if (st.draftRoute) st.draftRoute = null;
      else if (st.routes.length > 0) st.routes.pop();
      else if (st.zones.length > 0) st.zones.pop();
      else if (st.lateralSnap) st.lateralSnap = null;
      redraw();
    });

    root.querySelector("#btnPbClearRoutes").addEventListener("click", () => {
      st.draftRoute = null;
      st.routes = [];
      st.zones = [];
      st.lateralSnap = null;
      redraw();
    });

    root.querySelector("#pbTheme").addEventListener("change", (e) => { st.theme = e.target.value; redraw(); });
    root.querySelector("#pbFormationName").addEventListener("input", redraw);
    root.querySelector("#pbPlayName").addEventListener("input", redraw);

    root.querySelector("#pbSide").addEventListener("change", (e) => {
      finishDraftRoute();
      st.side = e.target.value;
      st.players = clonePlayers(st.side);
      st.activePlayerId = st.players[0].id;
      st.routes = [];
      st.zones = [];
      st.lateralSnap = null;
      st.routeLabels = {};
      st.selectedTags = ["1ª descida"];
      populateFormationSelect();
      renderTagsSelector();
      renderRouteTextInputs();
      renderPlayerChips();
      redraw();
    });

    // AO TROCAR FORMAÇÃO: APAGA AUTOMATICAMENTE O DESENHO ANTERIOR!
    root.querySelector("#pbFormationSelect").addEventListener("change", (e) => {
      const val = e.target.value;
      if (!val) return;
      finishDraftRoute();
      st.routes = [];
      st.zones = [];
      st.lateralSnap = null;
      st.draftRoute = null;

      if (val.startsWith("db:")) {
        const f = st.formations.find((x) => x.id === val.slice(3));
        if (f) {
          st.side = f.side;
          root.querySelector("#pbSide").value = f.side;
          st.players = clonePlayers(f.side, f.players);
          root.querySelector("#pbFormationName").value = f.name;
          renderTagsSelector();
          renderRouteTextInputs();
        }
      } else if (val.startsWith("bi:")) {
        const builtins = BUILTIN_FORMATIONS.filter((x) => x.side === st.side);
        const f = builtins[parseInt(val.slice(3), 10)];
        if (f) {
          st.players = clonePlayers(f.side, f.players);
          root.querySelector("#pbFormationName").value = f.name;
        }
      }
      st.activePlayerId = st.players[0].id;
      renderPlayerChips();
      redraw();
    });

    /* === SALVAR FORMAÇÃO & JOGADA === */
    function showFeedback(okMsg, errMsg) {
      const ok = root.querySelector("#pbSaveOk");
      const err = root.querySelector("#pbSaveErr");
      ok.classList.remove("show");
      err.classList.remove("show");
      if (okMsg) { ok.textContent = okMsg; ok.classList.add("show"); setTimeout(() => ok.classList.remove("show"), 4000); }
      if (errMsg) { err.textContent = errMsg; err.classList.add("show"); }
    }

    root.querySelector("#btnPbSaveFormation").addEventListener("click", async () => {
      const name = root.querySelector("#pbFormationName").value.trim();
      if (!name) return showFeedback(null, "Digite o nome da formação antes de salvar.");
      try {
        await PS.saveFormation({
          name,
          side: st.side,
          players: st.players.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y) }))
        });
        await loadAll();
        showFeedback(`Formação "${name}" salva com sucesso!`);
      } catch (err) {
        showFeedback(null, err.message);
      }
    });

    root.querySelector("#btnPbSavePlay").addEventListener("click", async () => {
      finishDraftRoute();
      const name = root.querySelector("#pbPlayName").value.trim();
      const formationName = root.querySelector("#pbFormationName").value.trim() || "Personalizada";
      if (!name) return showFeedback(null, "Informe o nome da jogada.");

      const btn = root.querySelector("#btnPbSavePlay");
      btn.disabled = true;
      btn.textContent = "Salvando jogada...";
      try {
        const expCanvas = document.createElement("canvas");
        renderPlayToCanvas(expCanvas, getScene(), 1200, 768);
        const blob = await new Promise((resolve) => expCanvas.toBlob(resolve, "image/jpeg", 0.92));
        const imageUrl = await PS.uploadTeamMedia("playbooks", blob, `${name}.jpg`, "image/jpeg");

        const sideLabel = st.side === "defense" ? "Defesa" : "Ataque";
        const tagsClean = [...st.selectedTags];
        const categorySummary = tagsClean.length ? `${sideLabel} • ${tagsClean.join(", ")}` : sideLabel;

        // Monta resumo limpo das rotas por texto (se preenchidas)
        const cleanRouteLabels = {};
        Object.entries(st.routeLabels).forEach(([k, v]) => {
          if (String(v || "").trim()) cleanRouteLabels[k] = String(v).trim();
        });

        const saved = await PS.savePlay({
          id: st.editingPlayId,
          name,
          formation_name: formationName,
          category: categorySummary,
          side: st.side,
          notes: root.querySelector("#pbNotes").value,
          image_url: imageUrl,
          published: true,
          canvas_data: {
            side: st.side,
            theme: st.theme,
            players: st.players.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y) })),
            routes: st.routes,
            zones: st.zones,
            lateralSnap: st.lateralSnap,
            tags: tagsClean,
            routeLabels: cleanRouteLabels
          }
        });
        st.editingPlayId = saved.id;
        await loadAll();
        showFeedback(`Jogada "${name}" salva e publicada no Portal da Atleta!`);
      } catch (err) {
        showFeedback(null, err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Salvar Jogada no Playbook →";
      }
    });

    root.querySelector("#btnPbNewBlank").addEventListener("click", resetForNewPlay);

    /* === EXPORTAR JPEG === */
    root.querySelectorAll("[data-expres]").forEach((b) => {
      b.addEventListener("click", () => {
        const [w, h] = b.dataset.expres.split("x");
        root.querySelector("#pbExpW").value = w;
        root.querySelector("#pbExpH").value = h;
      });
    });

    root.querySelector("#btnPbExportJpeg").addEventListener("click", () => {
      finishDraftRoute();
      const w = Math.max(200, Math.min(4000, parseInt(root.querySelector("#pbExpW").value, 10) || 1200));
      const h = Math.max(200, Math.min(4000, parseInt(root.querySelector("#pbExpH").value, 10) || 800));
      const expCanvas = document.createElement("canvas");
      renderPlayToCanvas(expCanvas, getScene(), w, h);
      const slug = (root.querySelector("#pbPlayName").value.trim() || "jogada-big-valley").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadDataUrl(expCanvas.toDataURL("image/jpeg", 0.94), `${slug}-${w}x${h}.jpg`);
    });

    /* === SUB-ABA 2: CONSULTAR JOGADAS & FORMAÇÕES === */
    function extractPlayTags(p) {
      const cd = p.canvas_data || {};
      if (Array.isArray(cd.tags) && cd.tags.length) return cd.tags;
      if (p.category) return [p.category];
      return [];
    }

    function renderLibrary() {
      const fWrap = root.querySelector("#pbFormationsLibrary");
      if (st.formations.length === 0) {
        fWrap.innerHTML = `<span style="font-size:0.84rem;color:#A3A3A3;">Nenhuma formação personalizada salva ainda. Use "Salvar Formação" na aba Criar Jogada.</span>`;
      } else {
        fWrap.innerHTML = st.formations.map((f) => `
          <div style="display:inline-flex;align-items:center;gap:0.45rem;padding:0.45rem 0.8rem;border-radius:10px;background:#0D0D0D;border:1px solid rgba(212,160,23,0.35);">
            <strong style="font-size:0.82rem;color:#fff;">${esc(f.name)}</strong>
            <span style="font-size:0.7rem;color:#F2C94C;">(${f.side === "defense" ? "Defesa" : "Ataque"})</span>
            <button type="button" class="pb-tool-btn btn-use-form" data-id="${f.id}" style="padding:0.25rem 0.55rem;font-size:0.7rem;">Abrir</button>
            <button type="button" class="pb-tool-btn btn-del-form" data-id="${f.id}" style="padding:0.25rem 0.45rem;font-size:0.7rem;color:#FCA5A5;">×</button>
          </div>
        `).join("");

        fWrap.querySelectorAll(".btn-use-form").forEach((b) => {
          b.addEventListener("click", () => {
            const f = st.formations.find((x) => x.id === b.dataset.id);
            if (!f) return;
            resetForNewPlay();
            st.side = f.side;
            root.querySelector("#pbSide").value = f.side;
            st.players = clonePlayers(f.side, f.players);
            root.querySelector("#pbFormationName").value = f.name;
            populateFormationSelect();
            renderTagsSelector();
            renderRouteTextInputs();
            renderPlayerChips();
            redraw();
            switchSubtab("designer");
          });
        });

        fWrap.querySelectorAll(".btn-del-form").forEach((b) => {
          b.addEventListener("click", async () => {
            if (!window.confirm("Excluir esta formação salva?")) return;
            await PS.deleteFormation(b.dataset.id);
            await loadAll();
          });
        });
      }

      const pWrap = root.querySelector("#pbPlaysLibrary");
      const q = root.querySelector("#pbLibSearch").value.trim().toLowerCase();
      const sideF = root.querySelector("#pbLibSideFilter").value;
      const tagF = root.querySelector("#pbLibTagFilter").value;

      const filtered = st.plays.filter((p) => {
        const pSide = (p.canvas_data && p.canvas_data.side) || p.side || "offense";
        if (sideF && pSide !== sideF) return false;
        const tags = extractPlayTags(p);
        if (tagF && !tags.some((t) => t.toLowerCase() === tagF.toLowerCase()) && !String(p.category || "").toLowerCase().includes(tagF.toLowerCase())) return false;
        if (!q) return true;
        return [p.name, p.formation_name, p.category, p.notes, tags.join(" ")].join(" ").toLowerCase().includes(q);
      });

      if (filtered.length === 0) {
        pWrap.innerHTML = `<div class="tp-empty" style="grid-column:1/-1;">Nenhuma jogada salva encontrada para este filtro.</div>`;
        return;
      }

      pWrap.innerHTML = filtered.map((p) => {
        const tags = extractPlayTags(p);
        const cd = p.canvas_data || {};
        const rl = cd.routeLabels || {};
        const rlSummary = Object.entries(rl).map(([k, v]) => `<strong>${esc(k)}:</strong> ${esc(v)}`).join(" • ");
        return `
          <article class="pb-play-card">
            <div class="pb-play-img-wrap">
              ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="tp-empty">Sem imagem</div>`}
            </div>
            <div class="pb-play-body">
              <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                <span class="nf-badge nf-badge--gold">${esc(p.formation_name || "Formação")}</span>
                ${tags.slice(0, 3).map((t) => `<span class="nf-badge nf-badge--playbook">${esc(t)}</span>`).join("")}
                ${tags.length > 3 ? `<span class="nf-badge" style="background:rgba(255,255,255,0.08);color:#ccc;">+${tags.length - 3}</span>` : ""}
              </div>
              <div class="pb-play-title">${esc(p.name)}</div>
              ${rlSummary ? `<div style="font-size:0.74rem;color:#CBD5E1;line-height:1.4;">${rlSummary}</div>` : ""}
              ${p.notes ? `<div style="font-size:0.76rem;color:#94A3B8;line-height:1.4;">${esc(p.notes)}</div>` : ""}
              <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:auto;padding-top:0.65rem;">
                <button type="button" class="pb-tool-btn btn-edit-play" data-id="${p.id}">Editar</button>
                <button type="button" class="pb-tool-btn btn-jpg-play" data-id="${p.id}">JPEG</button>
                <button type="button" class="pb-tool-btn btn-del-play" data-id="${p.id}" style="color:#FCA5A5;">Excluir</button>
              </div>
            </div>
          </article>
        `;
      }).join("");

      pWrap.querySelectorAll(".btn-edit-play").forEach((b) => {
        b.addEventListener("click", () => {
          const p = st.plays.find((x) => x.id === b.dataset.id);
          if (!p) return;
          const cd = p.canvas_data || {};
          st.editingPlayId = p.id;
          st.side = cd.side || p.side || "offense";
          st.theme = cd.theme || "white";
          root.querySelector("#pbSide").value = st.side;
          root.querySelector("#pbTheme").value = st.theme;
          root.querySelector("#pbFormationName").value = p.formation_name || "";
          root.querySelector("#pbPlayName").value = p.name || "";
          root.querySelector("#pbNotes").value = p.notes || "";
          st.players = clonePlayers(st.side, cd.players);
          st.routes = JSON.parse(JSON.stringify(cd.routes || []));
          st.zones = JSON.parse(JSON.stringify(cd.zones || []));
          st.lateralSnap = cd.lateralSnap ? { ...cd.lateralSnap } : null;
          st.selectedTags = Array.isArray(cd.tags) ? [...cd.tags] : [];
          st.routeLabels = cd.routeLabels ? { ...cd.routeLabels } : {};
          populateFormationSelect();
          renderTagsSelector();
          renderRouteTextInputs();
          renderPlayerChips();
          redraw();
          switchSubtab("designer");
        });
      });

      pWrap.querySelectorAll(".btn-jpg-play").forEach((b) => {
        b.addEventListener("click", () => {
          const p = st.plays.find((x) => x.id === b.dataset.id);
          if (!p) return;
          const cd = p.canvas_data || {};
          const w = parseInt(root.querySelector("#pbExpW").value, 10) || 1200;
          const h = parseInt(root.querySelector("#pbExpH").value, 10) || 800;
          const expC = document.createElement("canvas");
          renderPlayToCanvas(expC, {
            side: cd.side || p.side || "offense",
            theme: cd.theme || "white",
            formationName: p.formation_name,
            playName: p.name,
            players: clonePlayers(cd.side || p.side || "offense", cd.players),
            routes: cd.routes || [],
            zones: cd.zones || [],
            lateralSnap: cd.lateralSnap || null
          }, w, h);
          downloadDataUrl(expC.toDataURL("image/jpeg", 0.94), `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${w}x${h}.jpg`);
        });
      });

      pWrap.querySelectorAll(".btn-del-play").forEach((b) => {
        b.addEventListener("click", async () => {
          if (!window.confirm("Excluir esta jogada do Playbook?")) return;
          await PS.deletePlay(b.dataset.id);
          await loadAll();
        });
      });
    }

    root.querySelector("#pbLibSearch").addEventListener("input", renderLibrary);
    root.querySelector("#pbLibSideFilter").addEventListener("change", renderLibrary);
    root.querySelector("#pbLibTagFilter").addEventListener("change", renderLibrary);

    // CORRIGIDO: "+ Criar Nova Jogada" agora LIMPA tudo e inicia uma jogada nova sem sobrescrever a anterior!
    root.querySelector("#btnPbGoCreate").addEventListener("click", () => {
      resetForNewPlay();
      switchSubtab("designer");
    });

    /* === SUB-ABA 3: GERADOR DE WRIST (3 LAYOUTS LIMPOS + ZOOM NAS ROTAS) === */
    function fitTextToWidth(ctx, text, maxWidth, startSize, minSize, weight = "800") {
      let sz = startSize;
      ctx.font = `${weight} ${sz}px Montserrat, Arial, sans-serif`;
      while (sz > minSize && ctx.measureText(text).width > maxWidth) {
        sz -= 1;
        ctx.font = `${weight} ${sz}px Montserrat, Arial, sans-serif`;
      }
      let out = text;
      while (out.length > 3 && ctx.measureText(out).width > maxWidth) {
        out = out.slice(0, -1);
      }
      if (out !== text) out = out.trimEnd() + "…";
      return { text: out, size: sz };
    }

    function renderWristPicker() {
      const picker = root.querySelector("#wrPlaysPicker");
      if (st.plays.length === 0) {
        picker.innerHTML = `<div style="font-size:0.8rem;color:#A3A3A3;">Salve jogadas na aba Criar Jogada para montar sua Wrist!</div>`;
        root.querySelector("#wrSelCount").textContent = "0";
        renderWristPreview();
        return;
      }

      st.wristSelectedIds = st.wristSelectedIds.filter((id) => st.plays.some((p) => p.id === id));
      if (st.wristSelectedIds.length === 0) {
        st.wristSelectedIds = st.plays.slice(0, 6).map((p) => p.id);
      }

      root.querySelector("#wrSelCount").textContent = String(st.wristSelectedIds.length);
      picker.innerHTML = st.plays.map((p) => {
        const idx = st.wristSelectedIds.indexOf(p.id);
        const sel = idx !== -1;
        return `
          <div class="wrist-play-pick ${sel ? "selected" : ""}" data-id="${p.id}">
            <span>${sel ? `<strong style="color:#F2C94C;">#${idx + 1}</strong> ` : ""}${esc(p.name)} <small style="color:#999;">(${esc(p.formation_name)})</small></span>
            <span>${sel ? "✓" : "+"}</span>
          </div>
        `;
      }).join("");

      picker.querySelectorAll(".wrist-play-pick").forEach((el) => {
        el.addEventListener("click", () => {
          const id = el.dataset.id;
          const idx = st.wristSelectedIds.indexOf(id);
          if (idx === -1) st.wristSelectedIds.push(id);
          else st.wristSelectedIds.splice(idx, 1);
          renderWristPicker();
        });
      });
      renderWristPreview();
    }

    function drawSingleWristToCanvas(targetCanvas, playsList, wristTitle, cols, rows, pxW, pxH, layoutStyle = "minimal") {
      targetCanvas.width = pxW;
      targetCanvas.height = pxH;
      const ctx = targetCanvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, pxW, pxH);

      // Cabeçalho compacto e proporcional (sem texto gigante!)
      const hasTitle = Boolean(wristTitle);
      const headerH = hasTitle ? Math.max(14, Math.round(pxH * 0.075)) : 0;
      if (hasTitle) {
        ctx.fillStyle = "#0A0A0A";
        ctx.fillRect(0, 0, pxW, headerH);
        ctx.fillStyle = "#D4A017";
        ctx.fillRect(0, headerH - Math.max(1, Math.round(pxH * 0.006)), pxW, Math.max(1, Math.round(pxH * 0.006)));

        const fit = fitTextToWidth(ctx, wristTitle.toUpperCase(), pxW - 14, Math.round(headerH * 0.62), 7, "800");
        ctx.fillStyle = "#F2C94C";
        ctx.font = `800 ${fit.size}px Montserrat, Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(fit.text, pxW / 2, headerH / 2);
      }

      const bodyH = pxH - headerH;
      const cellW = pxW / cols;
      const cellH = bodyH / rows;
      const totalSlots = cols * rows;
      const accentColors = ["#D4A017", "#0284C7", "#16A34A", "#9333EA", "#EA580C", "#DC2626"];

      const tmpCanvas = document.createElement("canvas");
      for (let i = 0; i < totalSlots; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const x = c * cellW;
        const y = headerH + r * cellH;

        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = Math.max(1, pxW / 550);
        ctx.strokeRect(x, y, cellW, cellH);

        const play = playsList[i];
        if (!play) continue;

        let barH = Math.max(13, Math.round(cellH * 0.145));

        if (layoutStyle === "minimal") {
          // Layout 1: Minimalista Limpo (badge pequeno #1 + nome discreto no topo, máximo espaço p/ rotas)
          barH = Math.max(12, Math.round(cellH * 0.135));
          ctx.fillStyle = "#F8FAFC";
          ctx.fillRect(x + 1, y + 1, cellW - 2, barH);
          ctx.fillStyle = "#E2E8F0";
          ctx.fillRect(x + 1, y + barH, cellW - 2, 1);

          const numBoxW = Math.max(16, Math.round(barH * 1.35));
          ctx.fillStyle = "#0A0A0A";
          ctx.fillRect(x + 1, y + 1, numBoxW, barH - 1);
          ctx.fillStyle = "#F2C94C";
          ctx.font = `900 ${Math.max(7, Math.round(barH * 0.58))}px Montserrat, Arial, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1), x + 1 + numBoxW / 2, y + 1 + barH / 2);

          const fit = fitTextToWidth(ctx, play.name, cellW - numBoxW - 10, Math.round(barH * 0.56), 6, "800");
          ctx.fillStyle = "#0F172A";
          ctx.font = `800 ${fit.size}px Montserrat, Arial, sans-serif`;
          ctx.textAlign = "left";
          ctx.fillText(fit.text, x + numBoxW + 5, y + 1 + barH / 2);
        } else if (layoutStyle === "tactical") {
          // Layout 3: Card Tático (faixa colorida + nome + formação no canto)
          barH = Math.max(14, Math.round(cellH * 0.16));
          const acc = accentColors[i % accentColors.length];
          ctx.fillStyle = acc;
          ctx.fillRect(x + 1, y + 1, cellW - 2, Math.max(2, Math.round(barH * 0.18)));
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(x + 1, y + Math.max(2, Math.round(barH * 0.18)) + 1, cellW - 2, barH - Math.max(2, Math.round(barH * 0.18)));

          const label = `#${i + 1} ${play.name}`;
          const fit = fitTextToWidth(ctx, label, cellW * 0.68, Math.round(barH * 0.52), 6, "800");
          ctx.fillStyle = "#0F172A";
          ctx.font = `800 ${fit.size}px Montserrat, Arial, sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(fit.text, x + 4, y + barH * 0.6);

          if (play.formation_name) {
            const fitF = fitTextToWidth(ctx, play.formation_name, cellW * 0.28, Math.round(barH * 0.42), 5, "700");
            ctx.fillStyle = "#64748B";
            ctx.font = `700 ${fitF.size}px Montserrat, Arial, sans-serif`;
            ctx.textAlign = "right";
            ctx.fillText(fitF.text, x + cellW - 4, y + barH * 0.6);
          }
        } else {
          // Layout 2: Clássico Fino (barra escura compacta sem estourar texto)
          ctx.fillStyle = "#111827";
          ctx.fillRect(x + 1, y + 1, cellW - 2, barH);
          const label = `#${i + 1} ${play.name}`;
          const fit = fitTextToWidth(ctx, label, cellW - 10, Math.round(barH * 0.55), 6, "800");
          ctx.fillStyle = "#F2C94C";
          ctx.font = `800 ${fit.size}px Montserrat, Arial, sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(fit.text, x + 5, y + 1 + barH / 2);
        }

        const cd = play.canvas_data || {};
        renderPlayToCanvas(tmpCanvas, {
          side: cd.side || play.side || "offense",
          theme: "white",
          formationName: play.formation_name,
          playName: play.name,
          players: clonePlayers(cd.side || play.side || "offense", cd.players),
          routes: cd.routes || [],
          zones: cd.zones || [],
          lateralSnap: cd.lateralSnap || null
        }, Math.max(360, Math.round(cellW * 2.4)), Math.max(240, Math.round((cellH - barH) * 2.4)), {
          hideHeader: true,
          hideWatermark: true,
          wristMode: true
        });

        ctx.drawImage(tmpCanvas, x + 2, y + barH + 2, cellW - 4, cellH - barH - 4);
      }

      ctx.strokeStyle = "#0A0A0A";
      ctx.lineWidth = Math.max(1.4, pxW / 380);
      ctx.strokeRect(0, 0, pxW, pxH);
    }

    function getWristConfig() {
      const wCm = Math.max(4, Math.min(20, parseFloat(root.querySelector("#wrWidthCm").value) || 10.5));
      const hCm = Math.max(3, Math.min(15, parseFloat(root.querySelector("#wrHeightCm").value) || 7.0));
      const [cols, rows] = (root.querySelector("#wrGrid").value || "3x2").split("x").map(Number);
      const perPage = Math.max(1, parseInt(root.querySelector("#wrPerPage").value, 10) || 4);
      const title = root.querySelector("#wrTitle").value.trim();
      const layoutStyle = root.querySelector("#wrLayout").value || "minimal";
      const playsList = st.wristSelectedIds.map((id) => st.plays.find((p) => p.id === id)).filter(Boolean);
      return { wCm, hCm, cols, rows, perPage, title, layoutStyle, playsList };
    }

    function renderWristSheetToCanvas(sheetCanvas, dpi = 110) {
      const cfg = getWristConfig();
      const pxPerCm = dpi / 2.54;
      const a4W = Math.round(21.0 * pxPerCm);
      const a4H = Math.round(29.7 * pxPerCm);
      sheetCanvas.width = a4W;
      sheetCanvas.height = a4H;

      const ctx = sheetCanvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, a4W, a4H);

      const margin = Math.round(0.7 * pxPerCm);
      const gap = Math.round(0.45 * pxPerCm);
      const wPx = Math.round(cfg.wCm * pxPerCm);
      const hPx = Math.round(cfg.hCm * pxPerCm);

      const maxCols = Math.max(1, Math.floor((a4W - margin * 2 + gap) / (wPx + gap)));
      const maxRows = Math.max(1, Math.floor((a4H - margin * 2 + gap) / (hPx + gap)));
      const maxCapacity = maxCols * maxRows;
      const drawCount = Math.min(cfg.perPage, maxCapacity);

      const singleCanvas = document.createElement("canvas");
      drawSingleWristToCanvas(singleCanvas, cfg.playsList, cfg.title, cfg.cols, cfg.rows, wPx, hPx, cfg.layoutStyle);

      const usedCols = Math.min(maxCols, drawCount);
      const totalGridW = usedCols * wPx + (usedCols - 1) * gap;
      const startX = Math.max(margin, Math.round((a4W - totalGridW) / 2));

      for (let i = 0; i < drawCount; i++) {
        const c = i % usedCols;
        const r = Math.floor(i / usedCols);
        const x = startX + c * (wPx + gap);
        const y = margin + r * (hPx + gap);
        ctx.drawImage(singleCanvas, x, y, wPx, hPx);
      }

      return { cfg, drawCount, maxCapacity };
    }

    function renderWristPreview() {
      const prevCanvas = root.querySelector("#wrPreviewCanvas");
      const info = renderWristSheetToCanvas(prevCanvas, 110);
      root.querySelector("#wrFitInfo").textContent =
        `${info.drawCount} wrist(s) de ${info.cfg.wCm}×${info.cfg.hCm} cm na folha A4 (cabem até ${info.maxCapacity} nesse tamanho)`;
    }

    ["#wrTitle", "#wrLayout", "#wrWidthCm", "#wrHeightCm", "#wrGrid", "#wrPerPage"].forEach((sel) => {
      root.querySelector(sel).addEventListener("input", renderWristPreview);
      root.querySelector(sel).addEventListener("change", renderWristPreview);
    });

    root.querySelector("#btnWrExportJpeg").addEventListener("click", () => {
      const hiCanvas = document.createElement("canvas");
      const info = renderWristSheetToCanvas(hiCanvas, 260);
      downloadDataUrl(
        hiCanvas.toDataURL("image/jpeg", 0.96),
        `wrist-big-valley-${info.cfg.wCm}x${info.cfg.hCm}cm-${info.drawCount}por-pagina.jpg`
      );
    });

    root.querySelector("#btnWrExportPdf").addEventListener("click", () => {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("Biblioteca de PDF ainda carregando. Tente novamente em 2 segundos.");
        return;
      }
      const cfg = getWristConfig();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const wMm = cfg.wCm * 10;
      const hMm = cfg.hCm * 10;
      const marginMm = 7;
      const gapMm = 4.5;
      const maxCols = Math.max(1, Math.floor((210 - marginMm * 2 + gapMm) / (wMm + gapMm)));
      const maxRows = Math.max(1, Math.floor((297 - marginMm * 2 + gapMm) / (hMm + gapMm)));
      const drawCount = Math.min(cfg.perPage, maxCols * maxRows);

      const singleCanvas = document.createElement("canvas");
      drawSingleWristToCanvas(
        singleCanvas,
        cfg.playsList,
        cfg.title,
        cfg.cols,
        cfg.rows,
        Math.round(cfg.wCm * 130),
        Math.round(cfg.hCm * 130),
        cfg.layoutStyle
      );
      const imgData = singleCanvas.toDataURL("image/jpeg", 0.96);

      const usedCols = Math.min(maxCols, drawCount);
      const totalGridW = usedCols * wMm + (usedCols - 1) * gapMm;
      const startX = Math.max(marginMm, (210 - totalGridW) / 2);

      for (let i = 0; i < drawCount; i++) {
        const c = i % usedCols;
        const r = Math.floor(i / usedCols);
        const x = startX + c * (wMm + gapMm);
        const y = marginMm + r * (hMm + gapMm);
        doc.addImage(imgData, "JPEG", x, y, wMm, hMm);
      }
      doc.save(`wrist-big-valley-${cfg.wCm}x${cfg.hCm}cm.pdf`);
    });

    /* === SUB-ABAS === */
    function switchSubtab(sub) {
      st.subtab = sub;
      root.querySelectorAll("[data-pbsub]").forEach((b) => b.classList.toggle("active", b.dataset.pbsub === sub));
      root.querySelector("#pbSubDesigner").classList.toggle("tp-hidden", sub !== "designer");
      root.querySelector("#pbSubLibrary").classList.toggle("tp-hidden", sub !== "library");
      root.querySelector("#pbSubWrist").classList.toggle("tp-hidden", sub !== "wrist");
      if (sub === "library") renderLibrary();
      if (sub === "wrist") renderWristPicker();
    }

    root.querySelectorAll("[data-pbsub]").forEach((b) => {
      b.addEventListener("click", () => switchSubtab(b.dataset.pbsub));
    });

    async function loadAll() {
      try {
        const [formations, plays] = await Promise.all([PS.listFormations(), PS.listPlays()]);
        st.formations = formations;
        st.plays = plays;
        populateFormationSelect();
        renderLibrary();
        if (st.subtab === "wrist") renderWristPicker();
      } catch (err) {
        console.warn("Playbook aguardando SQL:", err.message);
      }
    }

    populateFormationSelect();
    populateLibTagFilter();
    renderTagsSelector();
    renderRouteTextInputs();
    renderPlayerChips();
    redraw();

    return { load: loadAll };
  };

  /* ============================================================================
     MODO 2: PORTAL DA ATLETA (GALERIA DE PLAYBOOKS PUBLICADOS)
     ============================================================================ */
  window.initAthletePlaybooks = function initAthletePlaybooks(containerId) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const st = { plays: [], side: "", tag: "", search: "" };

    root.innerHTML = `
      <div class="tp-toolbar">
        <div class="tp-toolbar-left">
          <input type="search" id="apbSearch" class="tp-input" style="max-width:250px;padding:0.5rem 0.85rem;font-size:0.84rem;" placeholder="Buscar jogada, formação ou tag...">
          <button type="button" class="tp-pill active" data-apbside="">Todas</button>
          <button type="button" class="tp-pill" data-apbside="offense">Ataque</button>
          <button type="button" class="tp-pill" data-apbside="defense">Defesa</button>
        </div>
      </div>
      <div class="pb-gallery-grid" id="apbGrid"><div class="tp-empty" style="grid-column:1/-1;">Carregando Playbooks...</div></div>

      <div class="nf-player-backdrop" id="apbModal" role="dialog" aria-modal="true">
        <div class="nf-player-modal" style="max-width:920px;">
          <button type="button" class="coach-modal-close" id="apbModalClose" aria-label="Fechar">&times;</button>
          <div id="apbModalBadges" class="nf-hero-badges" style="margin-bottom:0.5rem;"></div>
          <h3 class="nf-hero-title" id="apbModalTitle" style="font-size:2rem;margin:0 0 0.85rem;"></h3>
          <div style="background:#fff;border-radius:12px;overflow:hidden;margin-bottom:1rem;">
            <img id="apbModalImg" src="" alt="" style="width:100%;height:auto;display:block;">
          </div>
          <div id="apbModalRoutes" style="margin-bottom:0.85rem;font-size:0.84rem;color:#E2E8F0;line-height:1.55;"></div>
          <p id="apbModalNotes" class="nf-hero-desc" style="margin-bottom:1rem;"></p>
          <a id="apbModalDownload" href="#" download class="tp-btn-gold">Baixar Imagem da Jogada (JPEG) →</a>
        </div>
      </div>
    `;

    const modal = root.querySelector("#apbModal");
    const closeModal = () => { modal.classList.remove("open"); document.body.style.overflow = ""; };
    root.querySelector("#apbModalClose").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    function renderGrid() {
      const grid = root.querySelector("#apbGrid");
      const q = st.search.trim().toLowerCase();
      const filtered = st.plays.filter((p) => {
        const pSide = (p.canvas_data && p.canvas_data.side) || p.side || "offense";
        if (st.side && pSide !== st.side) return false;
        if (!q) return true;
        const tags = (p.canvas_data && Array.isArray(p.canvas_data.tags)) ? p.canvas_data.tags.join(" ") : "";
        return [p.name, p.formation_name, p.category, p.notes, tags].join(" ").toLowerCase().includes(q);
      });

      if (filtered.length === 0) {
        grid.innerHTML = `<div class="tp-empty" style="grid-column:1/-1;">Nenhuma jogada publicada no Playbook ainda. Assim que o Coach salvar novas jogadas no Portal do Coach, elas aparecerão aqui!</div>`;
        return;
      }

      grid.innerHTML = filtered.map((p) => {
        const tags = (p.canvas_data && Array.isArray(p.canvas_data.tags) && p.canvas_data.tags.length)
          ? p.canvas_data.tags
          : [p.category || "Ataque"];
        return `
          <article class="pb-play-card" data-pid="${p.id}" style="cursor:pointer;">
            <div class="pb-play-img-wrap">
              ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="tp-empty">Sem imagem</div>`}
            </div>
            <div class="pb-play-body">
              <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                <span class="nf-badge nf-badge--gold">${esc(p.formation_name || "Formação")}</span>
                ${tags.slice(0, 3).map((t) => `<span class="nf-badge nf-badge--playbook">${esc(t)}</span>`).join("")}
              </div>
              <div class="pb-play-title">${esc(p.name)}</div>
              ${p.notes ? `<div style="font-size:0.78rem;color:#A3A3A3;">${esc(p.notes)}</div>` : ""}
            </div>
          </article>
        `;
      }).join("");

      grid.querySelectorAll(".pb-play-card").forEach((c) => {
        c.addEventListener("click", () => {
          const p = st.plays.find((x) => x.id === c.dataset.pid);
          if (!p) return;
          const cd = p.canvas_data || {};
          const tags = Array.isArray(cd.tags) && cd.tags.length ? cd.tags : [p.category || "Ataque"];
          root.querySelector("#apbModalBadges").innerHTML = `
            <span class="nf-badge nf-badge--gold">Formação: ${esc(p.formation_name || "—")}</span>
            ${tags.map((t) => `<span class="nf-badge nf-badge--playbook">${esc(t)}</span>`).join("")}
          `;
          root.querySelector("#apbModalTitle").textContent = p.name;
          root.querySelector("#apbModalImg").src = p.image_url || "";

          const rl = cd.routeLabels || {};
          const rlEntries = Object.entries(rl).filter(([, v]) => v);
          root.querySelector("#apbModalRoutes").innerHTML = rlEntries.length
            ? `<strong style="color:#F2C94C;">Rotas:</strong> ` + rlEntries.map(([k, v]) => `<strong>${esc(k)}:</strong> ${esc(v)}`).join(" &nbsp;|&nbsp; ")
            : "";

          root.querySelector("#apbModalNotes").textContent = p.notes || "";
          const dl = root.querySelector("#apbModalDownload");
          dl.href = p.image_url || "#";
          dl.download = `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;
          modal.classList.add("open");
          document.body.style.overflow = "hidden";
        });
      });
    }

    root.querySelector("#apbSearch").addEventListener("input", (e) => { st.search = e.target.value; renderGrid(); });
    root.querySelectorAll("[data-apbside]").forEach((b) => {
      b.addEventListener("click", () => {
        root.querySelectorAll("[data-apbside]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        st.side = b.dataset.apbside;
        renderGrid();
      });
    });

    return {
      async load() {
        try {
          st.plays = await PS.listPlays();
          renderGrid();
        } catch (err) {
          root.querySelector("#apbGrid").innerHTML = `<div class="tp-empty" style="grid-column:1/-1;color:#FCA5A5;">Playbooks aguardando execução do SQL da Fase 3 ou erro: ${esc(err.message)}</div>`;
        }
      }
    };
  };
})();

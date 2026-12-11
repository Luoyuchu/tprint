"use strict";

const M1Templates = (() => {
  const DOTS_PER_MM = 8;
  const MAX_PRINT_WIDTH_DOTS = 384;
  const STORAGE_KEY = "hprt_m1_custom_templates_v1";
  const LAST_DOC_KEY = "hprt_m1_last_doc_v1";

  const VALID_TONES = ["black", "dark", "mid", "light", "pale"];
  const VALID_BG_TONES = ["none", "pale", "light", "mid", "dark", "black"];
  const VALID_TEXT_DITHERS = ["atkinson", "blueNoise", "bayer", "thermal5"];
  const VALID_EDGE_MODES = ["none", "dog", "sobel", "laplacian", "halo"];
  const VALID_FRAMES = ["none", "polaroid", "stamp", "film", "double", "circle", "tape", "macWindow"];
  const VALID_IMAGE_MODES = [
    "lineartAtkinson",
    "atkinson",
    "blueNoise",
    "stucki",
    "floyd",
    "halftone45",
    "bayer",
    "thermal5",
    "threshold",
    "manga",
    "lineart",
    "woodcut",
    "linocut",
    "engraving",
  ];

  const TONE_TO_SHADE = {
    black: 100,
    dark: 72,
    mid: 50,
    light: 30,
    pale: 15,
  };

  function shadeToTone(shade) {
    const s = clamp(Math.round(Number(shade)), 0, 100);
    if (s >= 86) return "black";
    if (s >= 61) return "dark";
    if (s >= 40) return "mid";
    if (s >= 22) return "light";
    return "pale";
  }

  function defaultCurvePoints() {
    return [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ];
  }

  function sanitizeCurvePoints(rawPoints) {
    if (!Array.isArray(rawPoints) || rawPoints.length < 2) {
      return defaultCurvePoints();
    }
    const cleaned = [];
    for (const pt of rawPoints) {
      if (!pt || typeof pt !== "object") continue;
      const x = Number(pt.x);
      const y = Number(pt.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      cleaned.push({
        x: clamp(Math.round(x), 0, 255),
        y: clamp(Math.round(y), 0, 255),
      });
    }
    if (cleaned.length < 2) return defaultCurvePoints();
    cleaned.sort((a, b) => a.x - b.x);
    const deduped = [];
    for (const pt of cleaned) {
      if (deduped.length > 0 && deduped[deduped.length - 1].x === pt.x) {
        deduped[deduped.length - 1].y = pt.y;
      } else {
        deduped.push(pt);
      }
    }
    if (deduped.length < 2) return defaultCurvePoints();
    return deduped.slice(0, 12);
  }

  function svgToDataUrl(svg) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
  }

  // Lightweight embedded multi-tone SVG sample illustrations for creative templates
  const SAMPLE_POLAROID_ART = svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 160" width="180" height="160">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#c4c4c4"/>
          <stop offset="65%" stop-color="#ececec"/>
          <stop offset="100%" stop-color="#f8f8f8"/>
        </linearGradient>
      </defs>
      <rect width="180" height="160" fill="url(#sky)"/>
      <circle cx="132" cy="40" r="20" fill="#ffffff" stroke="#333" stroke-width="2.5"/>
      <path d="M22 46 Q34 32 50 40 Q62 30 74 44 Q82 44 82 52 L16 52 Q16 46 22 46 Z" fill="#ffffff" stroke="#555" stroke-width="1.8"/>
      <path d="M-8 134 L54 74 L112 134 Z" fill="#8e8e8e" stroke="#222" stroke-width="2.2"/>
      <path d="M62 136 L124 62 L190 136 Z" fill="#646464" stroke="#181818" stroke-width="2.2"/>
      <path d="M124 62 L110 82 L120 79 L126 86 L133 78 L142 83 Z" fill="#ffffff"/>
      <rect y="128" width="180" height="32" fill="#2c2c2c"/>
      <ellipse cx="52" cy="126" rx="14" ry="11" fill="#111111"/>
      <circle cx="52" cy="112" r="9" fill="#111111"/>
      <polygon points="44,106 47,96 52,104" fill="#111111"/>
      <polygon points="52,104 58,96 60,106" fill="#111111"/>
      <path d="M65 126 Q78 122 76 112" fill="none" stroke="#111111" stroke-width="3.2" stroke-linecap="round"/>
    </svg>
  `);

  const SAMPLE_STAMP_ART = svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 160" width="140" height="160">
      <defs>
        <linearGradient id="stSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#b8b8b8"/>
          <stop offset="100%" stop-color="#f2f2f2"/>
        </linearGradient>
      </defs>
      <rect width="140" height="160" fill="url(#stSky)"/>
      <circle cx="70" cy="64" r="24" fill="#ffffff" stroke="#222" stroke-width="2.5"/>
      <path d="M0 104 Q25 94 50 104 T100 104 T140 104 L140 160 L0 160 Z" fill="#6e6e6e"/>
      <path d="M0 124 Q30 114 60 124 T120 124 T140 124 L140 160 L0 160 Z" fill="#3a3a3a"/>
      <path d="M0 142 Q35 134 70 142 T140 142 L140 160 L0 160 Z" fill="#1a1a1a"/>
      <polygon points="68,46 68,94 42,94" fill="#1c1c1c"/>
      <polygon points="72,56 72,94 94,94" fill="#ffffff" stroke="#1c1c1c" stroke-width="2"/>
      <path d="M36 96 L100 96 L92 106 L44 106 Z" fill="#111111"/>
    </svg>
  `);

  const SAMPLE_COLLAGE_ART = svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 180" width="160" height="180">
      <rect width="160" height="180" fill="#ececec"/>
      <rect x="14" y="14" width="132" height="92" rx="6" fill="#d4d4d4" stroke="#222" stroke-width="2.5"/>
      <circle cx="116" cy="40" r="14" fill="#ffffff" stroke="#222" stroke-width="2"/>
      <path d="M40 32 L42 38 L48 40 L42 42 L40 48 L38 42 L32 40 L38 38 Z" fill="#222"/>
      <path d="M72 68 Q66 56 74 46" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M88 66 Q82 54 90 44" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="0" y="120" width="160" height="60" fill="#b8b8b8"/>
      <line x1="0" y1="120" x2="160" y2="120" stroke="#222" stroke-width="2.5"/>
      <path d="M46 92 L114 92 L106 146 Q104 156 80 156 Q56 156 54 146 Z" fill="#ffffff" stroke="#181818" stroke-width="3"/>
      <path d="M111 102 Q132 102 132 120 Q132 136 108 136" fill="none" stroke="#181818" stroke-width="3.5"/>
      <ellipse cx="80" cy="158" rx="46" ry="9" fill="#525252" stroke="#181818" stroke-width="2"/>
      <ellipse cx="80" cy="92" rx="34" ry="7" fill="#3c3c3c" stroke="#181818" stroke-width="2"/>
    </svg>
  `);

  let uidCounter = 1;
  function makeId(prefix = "el") {
    return `${prefix}_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function paperToDots(paper) {
    const widthMm = clamp(Number(paper?.widthMm) || 40, 20, 50);
    const heightMm = clamp(Math.round(Number(paper?.heightMm) || 30), 20, 80);
    return {
      widthMm,
      heightMm,
      widthDots: Math.min(MAX_PRINT_WIDTH_DOTS, Math.round(widthMm * DOTS_PER_MM)),
      heightDots: Math.round(heightMm * DOTS_PER_MM),
    };
  }

  function defaultGrid() {
    return {
      enabled: false,
      rows: 2,
      cols: 2,
      marginMm: 1.5,
      gapMm: 0,
      lineStyle: "dashed", // dashed | dotted | solid | marks | none
      lineWidth: 1,
      lineTone: "black", // black | dark | mid | light | pale
      outerBorder: false,
    };
  }

  function computeGridGeometry(widthDots, heightDots, grid) {
    const rows = clamp(Math.round(Number(grid.rows) || 1), 1, 6);
    const cols = clamp(Math.round(Number(grid.cols) || 1), 1, 6);
    const margin = clamp((Number(grid.marginMm) || 0) * DOTS_PER_MM, 0, Math.min(widthDots, heightDots) * 0.25);
    const gap = clamp((Number(grid.gapMm) || 0) * DOTS_PER_MM, 0, 32);

    const innerX = margin;
    const innerY = margin;
    const innerW = Math.max(24, widthDots - margin * 2);
    const innerH = Math.max(24, heightDots - margin * 2);

    const totalGapX = gap * (cols - 1);
    const totalGapY = gap * (rows - 1);
    const cellW = Math.max(16, (innerW - totalGapX) / cols);
    const cellH = Math.max(16, (innerH - totalGapY) / rows);

    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = innerX + c * (cellW + gap);
        const y = innerY + r * (cellH + gap);
        cells.push({
          row: r,
          col: c,
          index: r * cols + c,
          x,
          y,
          w: cellW,
          h: cellH,
          cx: x + cellW / 2,
          cy: y + cellH / 2,
        });
      }
    }

    return {
      rows,
      cols,
      margin,
      gap,
      innerX,
      innerY,
      innerW,
      innerH,
      cellW,
      cellH,
      cellWMm: cellW / DOTS_PER_MM,
      cellHMm: cellH / DOTS_PER_MM,
      cells,
    };
  }

  function createTextElement(overrides = {}) {
    const hasShade = overrides.shade !== undefined && Number.isFinite(Number(overrides.shade));
    const hasTone = typeof overrides.tone === "string" && VALID_TONES.includes(overrides.tone);
    const shade = hasShade
      ? clamp(Math.round(Number(overrides.shade)), 0, 100)
      : hasTone
        ? (TONE_TO_SHADE[overrides.tone] ?? 100)
        : 100;
    const tone = hasTone ? overrides.tone : shadeToTone(shade);
    const dither = VALID_TEXT_DITHERS.includes(overrides.dither) ? overrides.dither : "atkinson";

    return {
      id: makeId("txt"),
      type: "text",
      text: "灵感文字",
      cx: 160,
      cy: 120,
      w: 220,
      h: 48,
      rotation: 0,
      skewX: 0,
      skewY: 0,
      fontFamily: "system", // system | song | kai | mono
      fontSize: 24,
      fontWeight: 600,
      italic: false,
      underline: false,
      align: "center", // left | center | right
      lineHeight: 1.25,
      letterSpacing: 0,
      vertical: false,
      bgTone: "none", // none | pale | light | mid | dark | black
      invert: false,
      border: false,
      borderWidth: 1.5,
      borderRadius: 4,
      padding: 4,
      autoFit: false,
      cell: null, // { row, col } when linked to grid cell
      visible: true,
      ...overrides,
      tone,
      shade,
      dither,
    };
  }

  function createShapeElement(overrides = {}) {
    return {
      id: makeId("shp"),
      type: "shape",
      shape: "rect", // rect | roundRect | filledRect | line | dashedLine
      cx: 160,
      cy: 120,
      w: 180,
      h: 60,
      rotation: 0,
      skewX: 0,
      skewY: 0,
      strokeWidth: 2,
      borderRadius: 8,
      tone: "black", // black | dark | mid | light | pale
      visible: true,
      ...overrides,
    };
  }

  function createImageElement(overrides = {}) {
    const mode = VALID_IMAGE_MODES.includes(overrides.mode) ? overrides.mode : "lineartAtkinson";
    const edgeMode = VALID_EDGE_MODES.includes(overrides.edgeMode) ? overrides.edgeMode : "none";
    const edgeStrength = clamp(Math.round(Number(overrides.edgeStrength) || 0), 0, 100);
    const frame = VALID_FRAMES.includes(overrides.frame) ? overrides.frame : "none";
    const curvePoints = overrides.curvePoints ? sanitizeCurvePoints(overrides.curvePoints) : defaultCurvePoints();

    return {
      id: makeId("img"),
      type: "image",
      dataUrl: "",
      naturalWidth: 100,
      naturalHeight: 100,
      cx: 160,
      cy: 120,
      w: 120,
      h: 120,
      rotation: 0,
      skewX: 0,
      skewY: 0,
      threshold: 170,
      contrast: 0,
      sharpen: true,
      invert: false,
      lockAspect: true,
      visible: true,
      ...overrides,
      mode,
      curvePoints,
      edgeMode,
      edgeStrength,
      frame,
    };
  }

  function buildGridCells(widthDots, heightDots, grid, existingTexts = [], stylePreset = {}) {
    const geom = computeGridGeometry(widthDots, heightDots, grid);
    const pad = Math.min(8, Math.max(3, Math.floor(Math.min(geom.cellW, geom.cellH) * 0.08)));
    const defaultSize = clamp(Math.round(Math.min(geom.cellW * 0.28, geom.cellH * 0.42)), 13, 30);

    return geom.cells.map((cell, idx) => {
      const text = existingTexts[idx] !== undefined ? existingTexts[idx] : `标签 ${idx + 1}`;
      return createTextElement({
        text,
        cx: cell.cx,
        cy: cell.cy,
        w: Math.max(16, cell.w - pad * 2),
        h: Math.max(16, cell.h - pad * 2),
        fontSize: stylePreset.fontSize || defaultSize,
        fontWeight: stylePreset.fontWeight || 600,
        fontFamily: stylePreset.fontFamily || "system",
        align: stylePreset.align || "center",
        rotation: stylePreset.rotation || 0,
        autoFit: true,
        padding: 2,
        cell: { row: cell.row, col: cell.col },
      });
    });
  }

  function buildFreeDoc(widthMm = 40, heightMm = 30, text = "TPrint\n灵感热敏贴") {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    return {
      schemaVersion: 1,
      name: "空白画布",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createTextElement({
          text,
          cx: widthDots / 2,
          cy: heightDots / 2,
          w: Math.max(80, widthDots - 28),
          h: Math.max(40, heightDots * 0.48),
          fontSize: Math.round(clamp(heightDots * 0.13, 20, 34)),
          fontWeight: 700,
        }),
      ],
    };
  }

  function buildPolaroidJournalDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const photoW = Math.round(clamp(widthDots * 0.47, 78, 178));
    const photoH = Math.round(clamp(heightDots * 0.78, 92, 220));
    return {
      schemaVersion: 1,
      name: "拍立得手账",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createImageElement({
          dataUrl: SAMPLE_POLAROID_ART,
          naturalWidth: 180,
          naturalHeight: 160,
          cx: Math.round(widthDots * 0.34),
          cy: Math.round(heightDots * 0.51),
          w: photoW,
          h: photoH,
          rotation: -5,
          mode: "atkinson",
          frame: "polaroid",
        }),
        createTextElement({
          text: "✦ ✧",
          cx: Math.round(widthDots * 0.78),
          cy: Math.round(heightDots * 0.21),
          w: Math.round(widthDots * 0.34),
          h: 28,
          fontSize: 20,
          fontWeight: 600,
          shade: 72,
          dither: "atkinson",
          autoFit: true,
        }),
        createTextElement({
          text: "2026.12\n今日份灵感",
          cx: Math.round(widthDots * 0.78),
          cy: Math.round(heightDots * 0.51),
          w: Math.round(widthDots * 0.38),
          h: Math.round(heightDots * 0.34),
          fontFamily: "kai",
          fontSize: 20,
          fontWeight: 600,
          lineHeight: 1.3,
          autoFit: true,
        }),
        createTextElement({
          text: "MEMO #01",
          cx: Math.round(widthDots * 0.78),
          cy: Math.round(heightDots * 0.80),
          w: Math.round(widthDots * 0.34),
          h: 26,
          fontFamily: "mono",
          fontSize: 12,
          fontWeight: 700,
          border: true,
          borderRadius: 4,
          padding: 3,
          autoFit: true,
        }),
      ],
    };
  }

  function buildVintageStampDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const stampW = Math.round(clamp(widthDots * 0.43, 72, 168));
    const stampH = Math.round(clamp(heightDots * 0.78, 88, 220));
    return {
      schemaVersion: 1,
      name: "复古邮票贴",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createImageElement({
          dataUrl: SAMPLE_STAMP_ART,
          naturalWidth: 140,
          naturalHeight: 160,
          cx: Math.round(widthDots * 0.30),
          cy: Math.round(heightDots * 0.50),
          w: stampW,
          h: stampH,
          mode: "atkinson",
          frame: "stamp",
        }),
        createTextElement({
          text: "〰〰〰\n〰〰〰",
          cx: Math.round(widthDots * 0.74),
          cy: Math.round(heightDots * 0.25),
          w: Math.round(widthDots * 0.40),
          h: Math.round(heightDots * 0.22),
          fontSize: 17,
          lineHeight: 1.05,
          shade: 50,
          dither: "atkinson",
          autoFit: true,
        }),
        createTextElement({
          text: "AIR MAIL",
          cx: Math.round(widthDots * 0.74),
          cy: Math.round(heightDots * 0.55),
          w: Math.round(widthDots * 0.42),
          h: 36,
          fontFamily: "mono",
          fontSize: 19,
          fontWeight: 800,
          border: true,
          borderWidth: 1.5,
          borderRadius: 3,
          padding: 4,
          autoFit: true,
        }),
        createTextElement({
          text: "2026 · POST",
          cx: Math.round(widthDots * 0.74),
          cy: Math.round(heightDots * 0.80),
          w: Math.round(widthDots * 0.40),
          h: 24,
          fontFamily: "mono",
          fontSize: 13,
          fontWeight: 600,
          shade: 72,
          dither: "atkinson",
          autoFit: true,
        }),
      ],
    };
  }

  function buildMacWindowDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const winW = Math.max(120, widthDots - 26);
    const winH = Math.max(96, heightDots - 24);
    const winCx = Math.round(widthDots / 2) - 2;
    const winCy = Math.round(heightDots / 2) - 2;
    const winLeft = winCx - winW / 2;
    const winTop = winCy - winH / 2;
    const titleH = clamp(Math.round(winH * 0.145), 22, 30);
    const stripeH = Math.max(8, titleH - 10);
    const titleMidY = Math.round(winTop + titleH / 2);
    const titleBoxW = clamp(Math.round(winW * 0.34), 68, 108);
    const leftStripeX0 = winLeft + 24;
    const leftStripeW = Math.max(10, winCx - titleBoxW / 2 - 4 - leftStripeX0);
    const rightStripeX0 = winCx + titleBoxW / 2 + 4;
    const rightStripeW = Math.max(10, winLeft + winW - 8 - rightStripeX0);

    return {
      schemaVersion: 1,
      name: "Mac 像素窗",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        // Classic 1-bit right & bottom drop shadow
        createShapeElement({
          shape: "filledRect",
          cx: Math.round(winLeft + winW + 2),
          cy: Math.round(winCy + 2),
          w: 4,
          h: winH,
          borderRadius: 0,
          tone: "black",
        }),
        createShapeElement({
          shape: "filledRect",
          cx: Math.round(winCx + 2),
          cy: Math.round(winTop + winH + 2),
          w: winW + 4,
          h: 4,
          borderRadius: 0,
          tone: "black",
        }),
        // Outer window frame
        createShapeElement({
          shape: "rect",
          cx: winCx,
          cy: winCy,
          w: winW,
          h: winH,
          strokeWidth: 2,
          borderRadius: 0,
          tone: "black",
        }),
        // Titlebar bottom divider
        createShapeElement({
          shape: "line",
          cx: winCx,
          cy: Math.round(winTop + titleH),
          w: winW - 2,
          h: 4,
          strokeWidth: 2,
          tone: "black",
        }),
        // Close box square
        createShapeElement({
          shape: "rect",
          cx: Math.round(winLeft + 13),
          cy: titleMidY,
          w: 11,
          h: 11,
          strokeWidth: 1.5,
          borderRadius: 0,
          tone: "black",
        }),
        // Left & right horizontal Macintosh pinstripes (tone: "mid" = 1px horizontal stripes)
        createShapeElement({
          shape: "filledRect",
          cx: Math.round(leftStripeX0 + leftStripeW / 2),
          cy: titleMidY,
          w: leftStripeW,
          h: stripeH,
          borderRadius: 0,
          tone: "mid",
        }),
        createShapeElement({
          shape: "filledRect",
          cx: Math.round(rightStripeX0 + rightStripeW / 2),
          cy: titleMidY,
          w: rightStripeW,
          h: stripeH,
          borderRadius: 0,
          tone: "mid",
        }),
        // Window title
        createTextElement({
          text: "TPRINT",
          cx: winCx,
          cy: titleMidY,
          w: titleBoxW,
          h: titleH - 4,
          fontFamily: "mono",
          fontSize: 13,
          fontWeight: 700,
          padding: 1,
          autoFit: true,
        }),
        // Retro pixel-mono body content
        createTextElement({
          text: "> HELLO STUDIO\nREADY TO PRINT _",
          cx: winCx,
          cy: Math.round(winTop + titleH + (winH - titleH) * 0.44),
          w: winW - 26,
          h: Math.round((winH - titleH) * 0.56),
          fontFamily: "mono",
          fontSize: 20,
          fontWeight: 700,
          align: "left",
          lineHeight: 1.35,
          autoFit: true,
        }),
        // Subtle status footer
        createTextElement({
          text: "203 DPI · 1-BIT STUDIO",
          cx: winCx,
          cy: Math.round(winTop + winH - 18),
          w: winW - 26,
          h: 20,
          fontFamily: "mono",
          fontSize: 11,
          fontWeight: 600,
          align: "right",
          shade: 50,
          dither: "atkinson",
          autoFit: true,
        }),
      ],
    };
  }

  function buildJournalCollageDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const imgW = Math.round(clamp(widthDots * 0.53, 86, 198));
    const imgH = Math.round(clamp(heightDots * 0.72, 86, 210));
    return {
      schemaVersion: 1,
      name: "手账拼贴双格",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createImageElement({
          dataUrl: SAMPLE_COLLAGE_ART,
          naturalWidth: 160,
          naturalHeight: 180,
          cx: Math.round(widthDots * 0.38),
          cy: Math.round(heightDots * 0.53),
          w: imgW,
          h: imgH,
          rotation: -2,
          mode: "lineartAtkinson",
          frame: "tape",
        }),
        createTextElement({
          text: "日常碎片",
          cx: Math.round(widthDots * 0.81),
          cy: Math.round(heightDots * 0.41),
          w: Math.round(clamp(widthDots * 0.16, 32, 52)),
          h: Math.round(heightDots * 0.56),
          fontFamily: "song",
          fontSize: 20,
          fontWeight: 700,
          vertical: true,
          lineHeight: 1.15,
          shade: 88,
          dither: "atkinson",
          autoFit: true,
        }),
        createTextElement({
          text: "12/12",
          cx: Math.round(widthDots * 0.81),
          cy: Math.round(heightDots * 0.82),
          w: Math.round(clamp(widthDots * 0.24, 54, 88)),
          h: 26,
          fontFamily: "mono",
          fontSize: 13,
          fontWeight: 700,
          border: true,
          borderRadius: 4,
          padding: 3,
          autoFit: true,
        }),
      ],
    };
  }

  function buildGridPresetDoc(name, rows, cols, widthMm, heightMm, options = {}) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const grid = {
      ...defaultGrid(),
      enabled: true,
      rows,
      cols,
      marginMm: options.marginMm ?? 1.2,
      gapMm: options.gapMm ?? 0,
      lineStyle: options.lineStyle || "dashed",
      lineWidth: options.lineWidth || 1,
      outerBorder: options.outerBorder ?? false,
    };
    const texts = options.texts || Array.from({ length: rows * cols }, (_, i) => `小标 ${i + 1}`);
    return {
      schemaVersion: 1,
      name,
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid,
      elements: buildGridCells(widthDots, heightDots, grid, texts, options.style || {}),
    };
  }

  function buildCableFoldDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const grid = {
      ...defaultGrid(),
      enabled: true,
      rows: 2,
      cols: 1,
      marginMm: 1.5,
      gapMm: 0,
      lineStyle: "dashed",
      lineWidth: 1,
      outerBorder: true,
    };
    const geom = computeGridGeometry(widthDots, heightDots, grid);
    const [top, bottom] = geom.cells;
    return {
      schemaVersion: 1,
      name: "线缆对折标",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid,
      elements: [
        createTextElement({
          text: "MacBook 电源",
          cx: top.cx,
          cy: top.cy,
          w: top.w - 14,
          h: top.h - 10,
          fontSize: 22,
          fontWeight: 700,
          autoFit: true,
          cell: { row: 0, col: 0 },
        }),
        createTextElement({
          text: "MacBook 电源",
          cx: bottom.cx,
          cy: bottom.cy,
          w: bottom.w - 14,
          h: bottom.h - 10,
          fontSize: 22,
          fontWeight: 700,
          rotation: 180,
          autoFit: true,
          cell: { row: 1, col: 0 },
        }),
      ],
    };
  }

  function buildStorageBoxDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    return {
      schemaVersion: 1,
      name: "收纳分类标",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createShapeElement({
          shape: "roundRect",
          cx: widthDots / 2,
          cy: heightDots / 2,
          w: widthDots - 16,
          h: heightDots - 16,
          strokeWidth: 2,
          borderRadius: 10,
        }),
        createTextElement({
          text: "收纳分类",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.25),
          w: widthDots - 36,
          h: 36,
          fontSize: 18,
          fontWeight: 700,
          invert: true,
          borderRadius: 5,
          padding: 5,
          autoFit: true,
        }),
        createTextElement({
          text: "Type-C 线与转接头",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.57),
          w: widthDots - 34,
          h: 42,
          fontSize: 22,
          fontWeight: 700,
          autoFit: true,
        }),
        createTextElement({
          text: "2026-12 · 书桌抽屉",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.81),
          w: widthDots - 36,
          h: 24,
          fontSize: 14,
          fontWeight: 500,
          shade: 72,
          dither: "atkinson",
          autoFit: true,
        }),
      ],
    };
  }

  function buildMiniBadgeDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    return {
      schemaVersion: 1,
      name: "斜角贴纸徽章",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        createTextElement({
          text: "LIMITED",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.42),
          w: Math.round(widthDots * 0.72),
          h: 52,
          fontSize: 32,
          fontWeight: 800,
          rotation: -8,
          skewX: -12,
          invert: true,
          borderRadius: 6,
          padding: 8,
        }),
        createTextElement({
          text: "✦ 灵感手作 · 限定贴纸 ✦",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.79),
          w: Math.round(widthDots * 0.84),
          h: 30,
          fontSize: 16,
          fontWeight: 600,
          shade: 80,
          dither: "atkinson",
          autoFit: true,
        }),
      ],
    };
  }

  function buildGrayscaleShowcaseDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const barW = Math.floor((widthDots - 28) / 5);
    const barY = Math.round(heightDots * 0.17);
    const barH = Math.max(18, Math.round(heightDots * 0.15));
    const startX = Math.round((widthDots - barW * 5) / 2);
    const tones = ["black", "dark", "mid", "light", "pale"];
    return {
      schemaVersion: 1,
      name: "五阶灰阶色卡",
      paper: { widthMm, heightMm },
      threshold: 170,
      concentration: 75,
      grid: defaultGrid(),
      elements: [
        ...tones.map((tone, i) =>
          createShapeElement({
            shape: "filledRect",
            cx: startX + barW * i + barW / 2,
            cy: barY,
            w: barW - 2,
            h: barH,
            borderRadius: 3,
            tone,
          })
        ),
        createTextElement({
          text: "GRAYSCALE · 5 TONES",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.52),
          w: widthDots - 24,
          h: Math.round(heightDots * 0.28),
          fontFamily: "mono",
          fontSize: 20,
          fontWeight: 700,
          tone: "black",
          shade: 100,
          bgTone: "pale",
          border: true,
          borderRadius: 6,
          padding: 4,
          autoFit: true,
        }),
        createTextElement({
          text: "纯黑 · 深灰 · 中灰 · 浅灰 · 淡灰",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.82),
          w: widthDots - 24,
          h: Math.round(heightDots * 0.20),
          fontSize: 14,
          fontWeight: 600,
          tone: "dark",
          shade: 72,
          dither: "atkinson",
          bgTone: "light",
          borderRadius: 4,
          padding: 3,
          autoFit: true,
        }),
      ],
    };
  }

  // Built-in quick grid buttons
  const QUICK_GRIDS = [
    { label: "自由", rows: 0, cols: 0 },
    { label: "1×2", rows: 1, cols: 2 },
    { label: "2×1", rows: 2, cols: 1 },
    { label: "2×2", rows: 2, cols: 2 },
    { label: "2×3", rows: 2, cols: 3 },
    { label: "3×2", rows: 3, cols: 2 },
    { label: "3×3", rows: 3, cols: 3 },
    { label: "1×3", rows: 3, cols: 1 },
    { label: "1×4", rows: 4, cols: 1 },
    { label: "2×4", rows: 2, cols: 4 },
  ];

  // Creative-first studio templates
  const CREATIVE_TEMPLATES = [
    {
      id: "creative_polaroid",
      name: "拍立得手账",
      category: "creative",
      tag: "手账",
      thumb: "polaroid",
      desc: "斜角拍立得相框 + 日期手写体",
      build: (w, h) => buildPolaroidJournalDoc(w, h),
    },
    {
      id: "creative_stamp",
      name: "复古邮票贴",
      category: "creative",
      tag: "邮票",
      thumb: "stamp",
      desc: "齿孔邮票框 + 波浪邮戳 + AIR MAIL",
      build: (w, h) => buildVintageStampDoc(w, h),
    },
    {
      id: "creative_mac_window",
      name: "Mac 像素窗",
      category: "creative",
      tag: "复古",
      thumb: "macWindow",
      desc: "经典 1-bit 像素窗 + 等宽字体",
      build: (w, h) => buildMacWindowDoc(w, h),
    },
    {
      id: "creative_badge",
      name: "斜角贴纸徽章",
      category: "creative",
      tag: "徽章",
      thumb: "badge",
      desc: "斜切反色贴纸徽章 + 副标题",
      build: (w, h) => buildMiniBadgeDoc(w, h),
    },
    {
      id: "creative_grayscale",
      name: "五阶灰阶色卡",
      category: "creative",
      tag: "灰阶",
      thumb: "grayscale",
      desc: "5 档灰阶色卡展示",
      build: (w, h) => buildGrayscaleShowcaseDoc(w, h),
    },
    {
      id: "creative_collage",
      name: "手账拼贴双格",
      category: "creative",
      tag: "拼贴",
      thumb: "collage",
      desc: "胶带相框 + 竖排标题拼贴",
      build: (w, h) => buildJournalCollageDoc(w, h),
    },
    {
      id: "creative_blank",
      name: "空白画布",
      category: "creative",
      tag: "自由",
      thumb: "blank",
      desc: "单文本框自由创作起步",
      build: (w, h) => buildFreeDoc(w, h),
    },
  ];

  // Practical organizer & cut-label templates
  const LABEL_TEMPLATES = [
    {
      id: "builtin_grid_2x3",
      name: "2×3 六格裁剪",
      category: "label",
      tag: "裁剪分格",
      thumb: "grid2x3",
      desc: "一张切成 6 块小贴纸",
      build: (w, h) =>
        buildGridPresetDoc("2×3 六格裁剪", 2, 3, w, h, {
          texts: ["充电器", "耳机", "网线", "HDMI", "鼠标", "备件"],
        }),
    },
    {
      id: "builtin_grid_2x2",
      name: "2×2 四格小标",
      category: "label",
      tag: "裁剪分格",
      thumb: "grid2x2",
      desc: "四等分大字小贴纸",
      build: (w, h) =>
        buildGridPresetDoc("2×2 四格小标", 2, 2, w, h, {
          texts: ["食盐", "白糖", "生抽", "胡椒"],
        }),
    },
    {
      id: "builtin_grid_3x3",
      name: "3×3 九格迷你",
      category: "label",
      tag: "裁剪分格",
      thumb: "grid3x3",
      desc: "9 块超小编号贴纸",
      build: (w, h) =>
        buildGridPresetDoc("3×3 九格迷你", 3, 3, w, h, {
          texts: ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"],
        }),
    },
    {
      id: "builtin_strips_4",
      name: "4 条细长贴",
      category: "label",
      tag: "裁剪分格",
      thumb: "strips4",
      desc: "4 条细长条标",
      build: (w, h) =>
        buildGridPresetDoc("4 条细长贴", 4, 1, w, h, {
          texts: ["客厅主灯开关", "玄关筒灯开关", "书房台灯电源", "路由器电源"],
          marginMm: 1,
        }),
    },
    {
      id: "builtin_cable_fold",
      name: "线缆对折标",
      category: "label",
      tag: "实用模板",
      thumb: "cable",
      desc: "上下反向对称双面线标",
      build: (w, h) => buildCableFoldDoc(w, h),
    },
    {
      id: "builtin_storage_box",
      name: "收纳分类标",
      category: "label",
      tag: "实用模板",
      thumb: "storage",
      desc: "反色标题 + 物品名 + 日期",
      build: (w, h) => buildStorageBoxDoc(w, h),
    },
  ];

  // Backwards-compatible unified template list
  const BUILTIN_TEMPLATES = [...CREATIVE_TEMPLATES, ...LABEL_TEMPLATES];

  function cloneDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
  }

  function sanitizeDoc(raw, fallbackPaper = { widthMm: 40, heightMm: 30 }) {
    if (!raw || typeof raw !== "object") {
      throw new Error("模板格式无效：需要 JSON 对象。");
    }
    const paperInfo = paperToDots(raw.paper || fallbackPaper);
    const grid = {
      ...defaultGrid(),
      ...(raw.grid && typeof raw.grid === "object" ? raw.grid : {}),
    };
    grid.rows = clamp(Math.round(Number(grid.rows) || 1), 1, 6);
    grid.cols = clamp(Math.round(Number(grid.cols) || 1), 1, 6);
    grid.marginMm = clamp(Number(grid.marginMm) || 0, 0, 10);
    grid.gapMm = clamp(Number(grid.gapMm) || 0, 0, 6);
    if (!["dashed", "dotted", "solid", "marks", "none"].includes(grid.lineStyle)) {
      grid.lineStyle = "dashed";
    }
    grid.lineWidth = clamp(Number(grid.lineWidth) || 1, 1, 3);
    grid.outerBorder = Boolean(grid.outerBorder);
    grid.enabled = Boolean(grid.enabled);
    if (!VALID_TONES.includes(grid.lineTone)) {
      grid.lineTone = "black";
    }

    const rawElements = Array.isArray(raw.elements) ? raw.elements : [];
    const elements = rawElements
      .filter((item) => item && typeof item === "object" && ["text", "image", "shape"].includes(item.type))
      .map((item) => {
        if (item.type === "text") {
          const hasShade = item.shade !== undefined && Number.isFinite(Number(item.shade));
          const safeTone = VALID_TONES.includes(item.tone)
            ? item.tone
            : hasShade
              ? shadeToTone(item.shade)
              : "black";
          const safeShade = hasShade
            ? clamp(Math.round(Number(item.shade)), 0, 100)
            : (TONE_TO_SHADE[safeTone] ?? 100);
          const safeDither = VALID_TEXT_DITHERS.includes(item.dither) ? item.dither : "atkinson";
          return createTextElement({
            ...item,
            id: typeof item.id === "string" && item.id ? item.id : makeId("txt"),
            text: typeof item.text === "string" ? item.text : "",
            cx: Number.isFinite(Number(item.cx)) ? Number(item.cx) : paperInfo.widthDots / 2,
            cy: Number.isFinite(Number(item.cy)) ? Number(item.cy) : paperInfo.heightDots / 2,
            w: clamp(Number(item.w) || 120, 16, 800),
            h: clamp(Number(item.h) || 36, 12, 800),
            rotation: clamp(Number(item.rotation) || 0, -180, 180),
            skewX: clamp(Number(item.skewX) || 0, -45, 45),
            skewY: clamp(Number(item.skewY) || 0, -30, 30),
            fontSize: clamp(Number(item.fontSize) || 22, 8, 140),
            fontWeight: clamp(Number(item.fontWeight) || 600, 300, 900),
            lineHeight: clamp(Number(item.lineHeight) || 1.25, 0.8, 2.5),
            letterSpacing: clamp(Number(item.letterSpacing) || 0, -2, 16),
            padding: clamp(Number(item.padding) ?? 4, 0, 24),
            tone: safeTone,
            shade: safeShade,
            dither: safeDither,
            bgTone: VALID_BG_TONES.includes(item.bgTone) ? item.bgTone : "none",
            visible: item.visible !== false,
          });
        }
        if (item.type === "shape") {
          return createShapeElement({
            ...item,
            id: typeof item.id === "string" && item.id ? item.id : makeId("shp"),
            cx: Number.isFinite(Number(item.cx)) ? Number(item.cx) : paperInfo.widthDots / 2,
            cy: Number.isFinite(Number(item.cy)) ? Number(item.cy) : paperInfo.heightDots / 2,
            w: clamp(Number(item.w) || 120, 8, 800),
            h: clamp(Number(item.h) || 40, 4, 800),
            rotation: clamp(Number(item.rotation) || 0, -180, 180),
            skewX: clamp(Number(item.skewX) || 0, -45, 45),
            skewY: clamp(Number(item.skewY) || 0, -30, 30),
            strokeWidth: clamp(Number(item.strokeWidth) || 2, 1, 10),
            borderRadius: clamp(Number(item.borderRadius) || 0, 0, 40),
            tone: VALID_TONES.includes(item.tone) ? item.tone : "black",
            visible: item.visible !== false,
          });
        }
        return createImageElement({
          ...item,
          id: typeof item.id === "string" && item.id ? item.id : makeId("img"),
          cx: Number.isFinite(Number(item.cx)) ? Number(item.cx) : paperInfo.widthDots / 2,
          cy: Number.isFinite(Number(item.cy)) ? Number(item.cy) : paperInfo.heightDots / 2,
          w: clamp(Number(item.w) || 100, 12, 800),
          h: clamp(Number(item.h) || 100, 12, 800),
          rotation: clamp(Number(item.rotation) || 0, -180, 180),
          skewX: clamp(Number(item.skewX) || 0, -45, 45),
          skewY: clamp(Number(item.skewY) || 0, -30, 30),
          mode: VALID_IMAGE_MODES.includes(item.mode) ? item.mode : "lineartAtkinson",
          threshold: clamp(Number(item.threshold) || 170, 30, 240),
          contrast: clamp(Number(item.contrast) || 0, -100, 100),
          curvePoints: sanitizeCurvePoints(item.curvePoints),
          edgeMode: VALID_EDGE_MODES.includes(item.edgeMode) ? item.edgeMode : "none",
          edgeStrength: clamp(Math.round(Number(item.edgeStrength) || 0), 0, 100),
          frame: VALID_FRAMES.includes(item.frame) ? item.frame : "none",
          visible: item.visible !== false,
        });
      });

    return {
      schemaVersion: 1,
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "未命名模板",
      paper: { widthMm: paperInfo.widthMm, heightMm: paperInfo.heightMm },
      threshold: clamp(Number(raw.threshold) || 170, 80, 230),
      concentration: clamp(Math.round(Number(raw.concentration) || 75), 35, 95),
      grid,
      elements,
    };
  }

  function loadCustomTemplates() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((entry) => {
          try {
            return {
              id: entry.id || makeId("tpl"),
              name: entry.name || entry.doc?.name || "自定义模板",
              savedAt: entry.savedAt || Date.now(),
              doc: sanitizeDoc(entry.doc || entry),
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveCustomTemplates(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  function saveLastDoc(doc) {
    try {
      localStorage.setItem(LAST_DOC_KEY, JSON.stringify(doc));
    } catch {
      // Ignore storage quota errors (e.g., very large embedded image)
    }
  }

  function loadLastDoc() {
    try {
      const raw = localStorage.getItem(LAST_DOC_KEY);
      if (!raw) return null;
      return sanitizeDoc(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  return {
    DOTS_PER_MM,
    MAX_PRINT_WIDTH_DOTS,
    TONE_TO_SHADE,
    QUICK_GRIDS,
    CREATIVE_TEMPLATES,
    LABEL_TEMPLATES,
    BUILTIN_TEMPLATES,
    makeId,
    clamp,
    shadeToTone,
    defaultCurvePoints,
    sanitizeCurvePoints,
    paperToDots,
    defaultGrid,
    computeGridGeometry,
    createTextElement,
    createShapeElement,
    createImageElement,
    buildGridCells,
    buildFreeDoc,
    buildGridPresetDoc,
    cloneDoc,
    sanitizeDoc,
    loadCustomTemplates,
    saveCustomTemplates,
    saveLastDoc,
    loadLastDoc,
  };
})();

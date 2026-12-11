"use strict";

const M1Templates = (() => {
  const DOTS_PER_MM = 8;
  const MAX_PRINT_WIDTH_DOTS = 384;
  const STORAGE_KEY = "hprt_m1_custom_templates_v1";
  const LAST_DOC_KEY = "hprt_m1_last_doc_v1";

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
    return {
      id: makeId("txt"),
      type: "text",
      text: "标签文字",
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
      tone: "black", // black | dark | mid | light | pale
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
      mode: "lineartAtkinson", // lineartAtkinson | atkinson | blueNoise | stucki | floyd | halftone45 | bayer | thermal5 | threshold | manga | lineart | woodcut | linocut | engraving
      threshold: 170,
      contrast: 0,
      sharpen: true,
      invert: false,
      lockAspect: true,
      visible: true,
      ...overrides,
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

  function buildFreeDoc(widthMm = 40, heightMm = 30, text = "汉印 M1\n自由排版标签") {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    return {
      schemaVersion: 1,
      name: "自由空白画布",
      paper: { widthMm, heightMm },
      threshold: 170,
      grid: defaultGrid(),
      elements: [
        createTextElement({
          text,
          cx: widthDots / 2,
          cy: heightDots / 2,
          w: Math.max(80, widthDots - 28),
          h: Math.max(40, heightDots * 0.45),
          fontSize: Math.round(clamp(heightDots * 0.13, 20, 34)),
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
      name: "线缆对折双面标",
      paper: { widthMm, heightMm },
      threshold: 170,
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
      name: "收纳物品 + 日期",
      paper: { widthMm, heightMm },
      threshold: 170,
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
          autoFit: true,
        }),
      ],
    };
  }

  function buildMiniBadgeDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    return {
      schemaVersion: 1,
      name: "创意斜角徽章",
      paper: { widthMm, heightMm },
      threshold: 170,
      grid: defaultGrid(),
      elements: [
        createTextElement({
          text: "FRAGILE",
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
          text: "小心轻放 · 勿压",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.78),
          w: Math.round(widthDots * 0.82),
          h: 30,
          fontSize: 18,
          fontWeight: 600,
        }),
      ],
    };
  }

  function buildGrayscaleShowcaseDoc(widthMm = 40, heightMm = 30) {
    const { widthDots, heightDots } = paperToDots({ widthMm, heightMm });
    const barW = Math.floor((widthDots - 28) / 5);
    const barY = Math.round(heightDots * 0.16);
    const barH = Math.max(18, Math.round(heightDots * 0.14));
    const startX = Math.round((widthDots - barW * 5) / 2);
    const tones = ["black", "dark", "mid", "light", "pale"];
    return {
      schemaVersion: 1,
      name: "灰阶层次标签",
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
          text: "主标题 · 纯黑清晰",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.51),
          w: widthDots - 24,
          h: Math.round(heightDots * 0.30),
          fontSize: 24,
          fontWeight: 700,
          tone: "black",
          bgTone: "pale",
          border: true,
          borderRadius: 6,
          padding: 4,
          autoFit: true,
        }),
        createTextElement({
          text: "备注信息 · 浅灰底纹衬托",
          cx: widthDots / 2,
          cy: Math.round(heightDots * 0.82),
          w: widthDots - 24,
          h: Math.round(heightDots * 0.20),
          fontSize: 15,
          fontWeight: 600,
          tone: "black",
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

  // Built-in curated templates
  const BUILTIN_TEMPLATES = [
    {
      id: "builtin_grid_2x3",
      name: "2×3 六格裁剪贴",
      tag: "裁剪分格",
      desc: "一张切成 6 块小贴纸，虚线裁剪",
      build: (w, h) =>
        buildGridPresetDoc("2×3 六格裁剪贴", 2, 3, w, h, {
          texts: ["充电器", "耳机", "网线", "HDMI", "鼠标", "备件"],
        }),
    },
    {
      id: "builtin_grid_2x2",
      name: "2×2 四格小标",
      tag: "裁剪分格",
      desc: "四等分大字小贴纸，清晰易剪",
      build: (w, h) =>
        buildGridPresetDoc("2×2 四格小标", 2, 2, w, h, {
          texts: ["食盐", "白糖", "生抽", "胡椒"],
        }),
    },
    {
      id: "builtin_grid_3x3",
      name: "3×3 九格迷你标",
      tag: "裁剪分格",
      desc: "9 块超小编号/开关/按键贴纸",
      build: (w, h) =>
        buildGridPresetDoc("3×3 九格迷你标", 3, 3, w, h, {
          texts: ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"],
        }),
    },
    {
      id: "builtin_strips_4",
      name: "4 条细长条标",
      tag: "裁剪分格",
      desc: "4 条细长贴纸，适合瓶身、文件夹与线夹",
      build: (w, h) =>
        buildGridPresetDoc("4 条细长条标", 4, 1, w, h, {
          texts: ["客厅主灯开关", "玄关筒灯开关", "书房台灯电源", "路由器电源"],
          marginMm: 1,
        }),
    },
    {
      id: "builtin_cable_fold",
      name: "线缆对折双面标",
      tag: "实用模板",
      desc: "上下反向对称，对折贴在数据线上两面可读",
      build: (w, h) => buildCableFoldDoc(w, h),
    },
    {
      id: "builtin_storage_box",
      name: "收纳箱标题 + 日期",
      tag: "实用模板",
      desc: "反色角标 + 主名称 + 备注日期",
      build: (w, h) => buildStorageBoxDoc(w, h),
    },
    {
      id: "builtin_grayscale",
      name: "灰阶层次标签",
      tag: "五阶灰度",
      desc: "实测校准灰阶：纯黑主字 + 极浅灰底纹 + 中灰横幅",
      build: (w, h) => buildGrayscaleShowcaseDoc(w, h),
    },
    {
      id: "builtin_skew_badge",
      name: "创意斜切贴纸",
      tag: "自由排版",
      desc: "旋转 + 倾斜 + 反色效果示例",
      build: (w, h) => buildMiniBadgeDoc(w, h),
    },
    {
      id: "builtin_free",
      name: "自由空白画布",
      tag: "自由排版",
      desc: "单文本框起步，自由拖拽、缩放、倾斜",
      build: (w, h) => buildFreeDoc(w, h),
    },
  ];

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
    const validTones = ["black", "dark", "mid", "light", "pale"];
    const validBgTones = ["none", "pale", "light", "mid", "dark", "black"];
    if (!validTones.includes(grid.lineTone)) {
      grid.lineTone = "black";
    }

    const rawElements = Array.isArray(raw.elements) ? raw.elements : [];
    const elements = rawElements
      .filter((item) => item && typeof item === "object" && ["text", "image", "shape"].includes(item.type))
      .map((item) => {
        if (item.type === "text") {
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
            tone: validTones.includes(item.tone) ? item.tone : "black",
            bgTone: validBgTones.includes(item.bgTone) ? item.bgTone : "none",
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
            tone: validTones.includes(item.tone) ? item.tone : "black",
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
          threshold: clamp(Number(item.threshold) || 170, 30, 240),
          contrast: clamp(Number(item.contrast) || 0, -100, 100),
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
    QUICK_GRIDS,
    BUILTIN_TEMPLATES,
    makeId,
    clamp,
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

"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const DOTS_PER_MM = M1Templates.DOTS_PER_MM;
  const SERVICE_ID = 0xff00;
  const RX_ID = 0xff01;
  const TX_ID = 0xff02;
  const FLOW_ID = 0xff03;
  const CALIBRATION_KEY = "hprt_m1_calibration_v1";
  const SAFE_ZONE_KEY = "hprt_m1_safe_zone_v1";
  const DEFAULT_CALIBRATION = { alignMode: "right", offsetXMm: 0, offsetYMm: 0 };
  const SAFE_BOTTOM_DOTS = 18; // ~2.25 mm bottom die-cut clip margin after 1D 66 C0 03

  // Unified crisp 14px SVG icons for dynamic lists (layers, custom templates)
  const SVG_ICONS = {
    text: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/></svg>',
    image: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M21 15.5l-5-4.5-6 6"/></svg>',
    shape: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/></svg>',
    doodle: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>',
    up: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>',
    down: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    eye: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/></svg>',
    eyeOff: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5"/><path d="M6.4 6.7C4 8.2 2 12 2 12s3.8 6 10 6c1.9 0 3.6-.5 5-1.3"/><path d="M14.2 6.3A10.7 10.7 0 0 1 22 12s-1.2 2-3.2 3.6"/></svg>',
    del: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    download: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M8 11l4 4 4-4"/><path d="M4 19h16"/></svg>',
    bringback: '<svg class="ico-sm" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  };

  const SHAPE_NAMES = {
    rect: "直角框",
    roundRect: "圆角框",
    filledRect: "实心块",
    line: "实线",
    dashedLine: "虚线",
    thoughtBubble: "思考气泡",
    speechBubble: "对话气泡",
    cloudBubble: "云朵气泡",
  };

  // Creative Stickers & Emoji catalog
  const STICKER_CATEGORIES = {
    emoji: {
      isEmoji: true,
      items: ["🌸", "🐱", "✨", "🍓", "🎨", "🌙", "☕", "🎵", "🔥", "💫"],
    },
    deco: {
      isEmoji: false,
      items: ["✦", "❖", "✿", "❋", "〰", "✂", "★", "♡"],
    },
    journal: {
      isEmoji: false,
      items: ["✉", "☎", "⚡", "⌘", "✎", "✿"],
    },
  };

  // Miniature layout SVG thumbnails for Creative & Label Templates
  const TEMPLATE_THUMBS = {
    polaroid: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <g transform="translate(8 4) rotate(-5 14 17)">
        <rect x="2" y="2" width="24" height="30" rx="1.5" fill="#fff" stroke="currentColor" stroke-width="1.5"/>
        <rect x="5" y="5" width="18" height="18" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="1"/>
        <circle cx="11" cy="11" r="2.2" fill="currentColor" opacity="0.55"/>
        <path d="M5 20l5-5 4 4 3-3 6 5" stroke="currentColor" stroke-width="1.1"/>
      </g>
      <path d="M39 13h16M39 19h12M39 27h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="54" cy="9" r="1.6" fill="#FF6B8E"/>
    </svg>`,
    stamp: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="6" y="5" width="52" height="32" rx="2" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2"/>
      <rect x="11" y="9" width="20" height="24" rx="1" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.2"/>
      <path d="M36 14h16M36 20h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M35 28q4-2.5 8 0t8 0" stroke="#FF6B8E" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
    macWindow: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="10" y="8" width="46" height="28" rx="1.5" fill="currentColor" opacity="0.18"/>
      <rect x="8" y="6" width="46" height="28" rx="1.5" fill="#fff" stroke="currentColor" stroke-width="1.5"/>
      <path d="M8 13h46" stroke="currentColor" stroke-width="1.3"/>
      <rect x="11" y="8.2" width="3.5" height="3" stroke="currentColor" stroke-width="1"/>
      <path d="M18 9.7h32" stroke="currentColor" stroke-width="1" stroke-dasharray="1.5 1.5"/>
      <path d="M14 20h18M14 26h26" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
    </svg>`,
    badge: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <g transform="rotate(-7 32 18)">
        <rect x="11" y="10" width="42" height="14" rx="3.5" fill="currentColor"/>
        <path d="M18 17h28" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
      </g>
      <path d="M16 33h32" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.55"/>
    </svg>`,
    grayscale: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="7" width="9" height="8" rx="1.5" fill="currentColor"/>
      <rect x="18" y="7" width="9" height="8" rx="1.5" fill="currentColor" opacity="0.72"/>
      <rect x="28" y="7" width="9" height="8" rx="1.5" fill="currentColor" opacity="0.48"/>
      <rect x="38" y="7" width="9" height="8" rx="1.5" fill="currentColor" opacity="0.28"/>
      <rect x="48" y="7" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.14"/>
      <rect x="8" y="19" width="48" height="9" rx="2.5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M16 23.5h32M19 34h26" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.75"/>
    </svg>`,
    collage: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="9" y="8" width="28" height="27" rx="1.5" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.3"/>
      <path d="M6 12l8-6M32 6l8 6" stroke="#FF6B8E" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M48 10v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <rect x="42" y="29" width="13" height="6" rx="1.5" stroke="currentColor" stroke-width="1.2"/>
    </svg>`,
    filmCollage: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="4" width="48" height="14" rx="1.5" fill="currentColor"/>
      <rect x="13" y="7" width="38" height="8" fill="#fff"/>
      <path d="M10.5 5.6h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2M10.5 16.4h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>
      <rect x="8" y="20" width="48" height="14" rx="1.5" fill="currentColor"/>
      <rect x="13" y="23" width="38" height="8" fill="#fff"/>
      <path d="M10.5 21.6h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2M10.5 32.4h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2m4 0h2" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M22 38h20" stroke="#FF6B8E" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,
    blank: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="6" width="48" height="30" rx="3" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 2.5" opacity="0.45"/>
      <path d="M22 18h20M26 24h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    grid2x3: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="50" height="30" rx="2.5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M7 21h50M23.7 6v30M40.3 6v30" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.5 2"/>
    </svg>`,
    grid2x2: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="50" height="30" rx="2.5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M7 21h50M32 6v30" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.5 2"/>
    </svg>`,
    grid3x3: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="50" height="30" rx="2.5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M7 16h50M7 26h50M23.7 6v30M40.3 6v30" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 2"/>
    </svg>`,
    strips4: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="50" height="30" rx="2.5" stroke="currentColor" stroke-width="1.3"/>
      <path d="M7 13.5h50M7 21h50M7 28.5h50" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2.5 2"/>
    </svg>`,
    cable: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="8" y="6" width="48" height="30" rx="2.5" stroke="currentColor" stroke-width="1.4"/>
      <path d="M8 21h48" stroke="#FF6B8E" stroke-width="1.4" stroke-dasharray="3 2"/>
      <path d="M20 13.5h24M20 28.5h24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
    storage: `<svg viewBox="0 0 64 42" fill="none" aria-hidden="true">
      <rect x="7" y="6" width="50" height="30" rx="3.5" stroke="currentColor" stroke-width="1.4"/>
      <rect x="12" y="10" width="40" height="7" rx="2" fill="currentColor"/>
      <path d="M16 23h32M22 30h20" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
    </svg>`,
  };

  // Visual SVG icons for the 8 Photo Frame templates
  const FRAME_ICONS = {
    none: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="4" y="3" width="20" height="16" rx="2" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2"/>
      <path d="M8 15l4-4 3 3 2-2 3 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
    </svg>`,
    polaroid: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="6" y="2" width="16" height="18" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
      <rect x="8.5" y="4.5" width="11" height="10" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="1"/>
    </svg>`,
    stamp: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="4" y="3" width="20" height="16" rx="1.5" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 1.8"/>
      <rect x="7.5" y="6" width="13" height="10" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="1"/>
    </svg>`,
    film: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="22" height="16" rx="1.5" fill="currentColor"/>
      <rect x="6" y="7" width="16" height="8" fill="#fff"/>
      <path d="M5.5 5h2m3.5 0h2m3.5 0h2m3.5 0h1M5.5 17h2m3.5 0h2m3.5 0h2m3.5 0h1" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`,
    double: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="3.5" y="2.5" width="21" height="17" rx="1" stroke="currentColor" stroke-width="1.4"/>
      <rect x="6.5" y="5.5" width="15" height="11" rx="0.5" stroke="currentColor" stroke-width="1.1"/>
      <rect x="8.5" y="7.5" width="11" height="7" fill="currentColor" opacity="0.16"/>
    </svg>`,
    circle: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <circle cx="14" cy="11" r="8.5" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.2 1.8"/>
      <circle cx="14" cy="11" r="6" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="1.2"/>
    </svg>`,
    tape: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="6" y="5" width="16" height="14" rx="1" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="1.3"/>
      <path d="M4 7.5l5.5-4.5M18.5 3l5.5 4.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
    macWindow: `<svg class="frame-icon" viewBox="0 0 28 22" fill="none" aria-hidden="true">
      <rect x="5.5" y="4.5" width="19" height="15" rx="1" fill="currentColor" opacity="0.25"/>
      <rect x="4" y="3" width="19" height="15" rx="1" fill="#fff" stroke="currentColor" stroke-width="1.4"/>
      <path d="M4 7.5h19" stroke="currentColor" stroke-width="1.2"/>
      <rect x="6" y="4.5" width="2.2" height="1.8" stroke="currentColor" stroke-width="0.9"/>
      <rect x="6.5" y="9.5" width="14" height="6.5" fill="currentColor" opacity="0.16"/>
    </svg>`,
  };

  // DOM References
  const appShell = $("app-shell");
  const connectButton = $("connect");
  const printButton = $("print");
  const testButton = $("test");
  const emptyPrintTestBtn = $("empty-print-test");
  const copiesInput = $("copies");
  const statusPill = $("status");
  const statusText = $("status-text");
  const widthSelect = $("width");
  const heightInput = $("height");
  const paperBar = $("paper-bar");
  const mobilePaperTrigger = $("btn-mobile-paper");
  const mobilePaperLabel = $("mobile-paper-label");
  const mobileSelBar = $("mobile-sel-bar");
  const mobileSheetTitle = $("mobile-sheet-title");
  const mobileExpandBtn = $("btn-mobile-sheet-expand");
  const mobileDockPropLabel = $("mobile-dock-prop-label");
  const mobileDockPropDot = $("mobile-dock-prop-dot");
  const mobileDockLayersDot = $("mobile-dock-layers-dot");
  const webviewBanner = $("webview-banner");

  const mobileQuery = window.matchMedia ? window.matchMedia("(max-width: 860px)") : { matches: false };
  function isMobileLayout() {
    return Boolean(mobileQuery.matches);
  }
  let mobileToastTimer = null;

  const stageSection = document.querySelector(".stage");
  const viewport = $("viewport");
  const paperSurface = $("paper-surface");
  const labelCanvas = $("label");
  const drawLiveCanvas = $("draw-live-canvas");
  const drawBar = $("draw-bar");
  const overlaySvg = $("overlay-svg");
  const handlesLayer = $("handles-layer");
  const inlineEditor = $("inline-editor");
  const hudBadge = $("hud-badge");
  const dropOverlay = $("drop-overlay");
  const rulerTop = $("ruler-top");
  const rulerLeft = $("ruler-left");
  const canvasStats = $("canvas-stats");
  const previewError = $("preview-error");

  const fileImageInput = $("file-image");
  const fileTemplateInput = $("file-template");

  // BLE state
  let printer = null;
  let transmitter = null;
  let receiver = null;
  let flowControl = null;
  let bleBusy = false;
  let printerBattery = null;
  let printerConcentration = null;
  let printerTempC = null;
  let pendingReplyResolve = null;
  let pendingFinishResolve = null;

  // FF03 flow-control state (M1 defaults: 4 credits, 170-byte chunks)
  let flowEnabled = false;
  let flowBurstPhase = false;
  let flowMaxCredits = 4;
  let flowCredits = 4;
  let flowChunkSize = 170;
  let creditWaiters = [];

  // Calibration & Editor state
  function sanitizeCalibration(raw) {
    const mode = raw?.alignMode === "center" || raw?.alignMode === "left" ? raw.alignMode : "right";
    const xRaw = Number(raw?.offsetXMm);
    const yRaw = Number(raw?.offsetYMm);
    const offsetXMm = Number.isFinite(xRaw) ? Math.round(M1Templates.clamp(xRaw, -6, 6) * 2) / 2 : 0;
    const offsetYMm = Number.isFinite(yRaw) ? Math.round(M1Templates.clamp(yRaw, -4, 6) * 2) / 2 : 0;
    return { alignMode: mode, offsetXMm, offsetYMm };
  }

  function loadCalibration() {
    try {
      const raw = localStorage.getItem(CALIBRATION_KEY);
      if (!raw) return { ...DEFAULT_CALIBRATION };
      return sanitizeCalibration(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_CALIBRATION };
    }
  }

  function saveCalibration(cal) {
    try {
      localStorage.setItem(CALIBRATION_KEY, JSON.stringify(cal));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadSafeZoneEnabled() {
    try {
      const v = localStorage.getItem(SAFE_ZONE_KEY);
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  }

  function saveSafeZoneEnabled(enabled) {
    try {
      localStorage.setItem(SAFE_ZONE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage quota errors
    }
  }

  let calibration = loadCalibration();
  let safeZoneEnabled = loadSafeZoneEnabled();
  let doc = M1Templates.loadLastDoc() || M1Templates.buildFreeDoc(40, 30);
  let selectedId = doc.elements[0]?.id || null;
  let hoveredId = null;
  let customTemplates = M1Templates.loadCustomTemplates();
  let lastRenderResult = null;
  let previewMode = "paper"; // paper | dots | smooth
  let snapEnabled = true;
  let autoFitZoom = true;
  let zoom = 2;
  let snapGuides = [];
  let replacingImageId = null;
  let inlineEditingId = null;
  let inlineEditingBeforeDoc = null;
  let inlineEditingOrigText = "";
  let activeStickerCategory = "emoji";
  let stickerCascadeStep = 0;
  let activeLibraryCategory = "all";
  let libraryManifest = null;
  let libraryBusyId = null;

  // Undo / Redo history
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 60;
  let pendingHistoryTimer = null;
  let pendingHistoryBefore = null;

  // Active pointer interaction on canvas
  let interaction = null;

  // Freehand Draw / Doodle Mode state (Wacom pen pressure + mouse velocity taper)
  let drawBrushSize = 3;
  let drawBrushShade = 100;
  let drawBrushDither = "atkinson";
  const drawSession = {
    active: false,
    targetDoodleId: null,
    createdNew: false,
    beforeDoc: null,
    addedCount: 0,
    activeStroke: null, // { pointerId, points: [{x, y, p}], lastTime, lastX, lastY, lastP }
  };

  // --- Helpers ---

  function report(message, type = "idle") {
    statusText.textContent = message;
    statusPill.toggleAttribute("data-error", type === "error");
    statusPill.toggleAttribute("data-connected", type === "connected");
    if (appShell) appShell.dataset.bleState = type;
    if (isMobileLayout() && statusPill) {
      statusPill.classList.add("is-toast-visible");
      clearTimeout(mobileToastTimer);
      if (type !== "error" && !bleBusy) {
        mobileToastTimer = setTimeout(() => {
          statusPill.classList.remove("is-toast-visible");
        }, 2800);
      }
    }
  }

  function getSelected() {
    return doc.elements.find((el) => el.id === selectedId) || null;
  }

  function toMm(dots) {
    return Number((dots / DOTS_PER_MM).toFixed(1));
  }

  function fromMm(mm) {
    return Number(mm) * DOTS_PER_MM;
  }

  function pushUndoSnapshot(beforeDoc) {
    undoStack.push(beforeDoc ? M1Templates.cloneDoc(beforeDoc) : M1Templates.cloneDoc(doc));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    updateToolbarButtons();
  }

  function commitChange(mutator) {
    flushPendingHistory();
    const before = M1Templates.cloneDoc(doc);
    mutator();
    pushUndoSnapshot(before);
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  function mutateSoft(mutator) {
    if (!pendingHistoryBefore) {
      pendingHistoryBefore = M1Templates.cloneDoc(doc);
    }
    mutator();
    clearTimeout(pendingHistoryTimer);
    pendingHistoryTimer = setTimeout(() => {
      flushPendingHistory();
    }, 450);
    M1Templates.saveLastDoc(doc);
    renderCanvasOnly();
    syncCellInputsValues();
  }

  function flushPendingHistory() {
    if (pendingHistoryTimer) {
      clearTimeout(pendingHistoryTimer);
      pendingHistoryTimer = null;
    }
    if (pendingHistoryBefore) {
      pushUndoSnapshot(pendingHistoryBefore);
      pendingHistoryBefore = null;
    }
  }

  function undo() {
    if (drawSession.active) {
      undoLastDrawStroke();
      return;
    }
    flushPendingHistory();
    if (!undoStack.length) return;
    redoStack.push(M1Templates.cloneDoc(doc));
    doc = undoStack.pop();
    if (!doc.elements.some((e) => e.id === selectedId)) {
      selectedId = doc.elements[0]?.id || null;
    }
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  function redo() {
    if (drawSession.active) exitDrawMode();
    flushPendingHistory();
    if (!redoStack.length) return;
    undoStack.push(M1Templates.cloneDoc(doc));
    doc = redoStack.pop();
    if (!doc.elements.some((e) => e.id === selectedId)) {
      selectedId = doc.elements[0]?.id || null;
    }
    M1Templates.saveLastDoc(doc);
    syncAllUI();
  }

  // --- BLE Printing (FF03 Credit Flow Control + LZO1X + Calibration) ---

  function updatePrinterControls() {
    const connected = Boolean(printer?.gatt.connected && transmitter);
    connectButton.disabled = bleBusy || !navigator.bluetooth;
    connectButton.textContent = connected ? "断开" : "连接";
    connectButton.classList.toggle("is-connected", connected);
    printButton.disabled = bleBusy || !connected || !lastRenderResult || lastRenderResult.isEmpty;
    const testDisabled = bleBusy || !connected || !heightInput.checkValidity();
    testButton.disabled = testDisabled;
    if (emptyPrintTestBtn) emptyPrintTestBtn.disabled = testDisabled;
  }

  function flushCreditWaiters(granted = false) {
    const waiters = creditWaiters;
    creditWaiters = [];
    for (const w of waiters) {
      clearTimeout(w.timer);
      w.resolve(granted);
    }
  }

  function resetBleState() {
    if (receiver) {
      try {
        receiver.removeEventListener("characteristicvaluechanged", onRxNotify);
      } catch {
        // Ignore
      }
    }
    if (flowControl) {
      try {
        flowControl.removeEventListener("characteristicvaluechanged", onFlowNotify);
      } catch {
        // Ignore
      }
    }
    transmitter = null;
    receiver = null;
    flowControl = null;
    printerBattery = null;
    printerConcentration = null;
    printerTempC = null;
    flowEnabled = false;
    flowBurstPhase = false;
    flowMaxCredits = 4;
    flowCredits = 4;
    flowChunkSize = 170;
    flushCreditWaiters(false);
    if (pendingReplyResolve) {
      const resolve = pendingReplyResolve;
      pendingReplyResolve = null;
      resolve(null);
    }
    if (pendingFinishResolve) {
      const resolve = pendingFinishResolve;
      pendingFinishResolve = null;
      resolve(false);
    }
  }

  function onDisconnected(event) {
    if (event.currentTarget !== printer) return;
    resetBleState();
    if (!bleBusy) report("已断开");
    updatePrinterControls();
  }

  function onFlowNotify(event) {
    const dv = event.target?.value;
    if (!dv || dv.byteLength < 2) return;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    if (bytes[0] === 0x01) {
      const inc = bytes[1];
      if (inc <= 0) return;
      if (flowBurstPhase) {
        // Initial fresh-link burst (e.g. 01 04): adopt advertised window size
        flowMaxCredits = Math.max(1, inc);
        flowCredits = flowMaxCredits;
      } else {
        if (inc > flowMaxCredits) flowMaxCredits = inc;
        flowCredits = Math.min(flowMaxCredits, flowCredits + inc);
      }
      while (flowCredits > 0 && creditWaiters.length > 0) {
        flowCredits--;
        const waiter = creditWaiters.shift();
        clearTimeout(waiter.timer);
        waiter.resolve(true);
      }
    } else if (bytes[0] === 0x02 && bytes.length >= 3) {
      const announced = bytes[1] | (bytes[2] << 8);
      if (announced >= 20) {
        // Clamp to 170 B (measured BLE radio optimum on M1: fits 2 pkts / 15ms CI)
        flowChunkSize = Math.min(announced, 170);
      }
    }
  }

  function acquireCredit(timeoutMs = 6000) {
    if (!flowEnabled) return Promise.resolve(true);
    if (flowCredits > 0) {
      flowCredits--;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const waiter = {
        resolve,
        timer: setTimeout(() => {
          const idx = creditWaiters.indexOf(waiter);
          if (idx >= 0) creditWaiters.splice(idx, 1);
          resolve(false);
        }, timeoutMs),
      };
      creditWaiters.push(waiter);
    });
  }

  function isDitheringFinish(bytes) {
    if (!bytes || bytes.length < 16) return false;
    const sig = "dithering_finish";
    for (let i = 0; i < sig.length; i++) {
      if (bytes[i] !== sig.charCodeAt(i)) return false;
    }
    return true;
  }

  function onRxNotify(event) {
    const dv = event.target?.value;
    if (!dv || dv.byteLength === 0) return;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    if (isDitheringFinish(bytes)) {
      if (pendingFinishResolve) {
        const resolve = pendingFinishResolve;
        pendingFinishResolve = null;
        resolve(true);
      }
      return;
    }
    if (pendingReplyResolve) {
      const resolve = pendingReplyResolve;
      pendingReplyResolve = null;
      resolve(bytes);
    }
  }

  function createFinishBarrier() {
    let arrived = false;
    let resolver = null;
    pendingFinishResolve = (ok) => {
      arrived = ok;
      if (resolver) {
        const fn = resolver;
        resolver = null;
        fn(ok);
      }
    };
    return {
      wait(timeoutMs = 5000) {
        if (!receiver) return sleep(700).then(() => false);
        if (arrived) return Promise.resolve(true);
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (resolver) {
              resolver = null;
              pendingFinishResolve = null;
              resolve(false);
            }
          }, timeoutMs);
          resolver = (ok) => {
            clearTimeout(timer);
            pendingFinishResolve = null;
            resolve(ok);
          };
        });
      },
      cancel() {
        pendingFinishResolve = null;
      },
    };
  }

  async function writeControlPacket(cmdBytes) {
    if (!transmitter) return;
    if (flowEnabled) {
      await acquireCredit(2500);
    }
    if (transmitter.properties.write) {
      await transmitter.writeValueWithResponse(cmdBytes);
    } else {
      await transmitter.writeValueWithoutResponse(cmdBytes);
    }
  }

  async function queryPrinter(cmdBytes, timeoutMs = 500) {
    if (!transmitter) return null;
    if (!receiver) {
      await writeControlPacket(cmdBytes);
      await sleep(120);
      return null;
    }
    return new Promise(async (resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (pendingReplyResolve === onReply) pendingReplyResolve = null;
        resolve(val);
      };
      const onReply = (bytes) => done(bytes);
      const timer = setTimeout(() => done(null), timeoutMs);
      pendingReplyResolve = onReply;
      try {
        await writeControlPacket(cmdBytes);
      } catch {
        done(null);
      }
    });
  }

  function connectedStatusText() {
    const name = printer?.name || "M1";
    const parts = [name];
    if (Number.isFinite(printerBattery)) parts.push(`${printerBattery}%`);
    if (Number.isFinite(printerTempC) && printerTempC > 0 && printerTempC < 95) {
      parts.push(`${printerTempC}°C`);
    }
    return parts.join(" · ");
  }

  connectButton.addEventListener("click", async () => {
    if (printer?.gatt.connected) {
      printer.gatt.disconnect();
      resetBleState();
      report("已断开");
      updatePrinterControls();
      return;
    }

    bleBusy = true;
    updatePrinterControls();
    report("选择蓝牙设备...");
    try {
      const chosen = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "M1-" }],
        optionalServices: [SERVICE_ID],
      });
      printer?.removeEventListener("gattserverdisconnected", onDisconnected);
      printer = chosen;
      printer.addEventListener("gattserverdisconnected", onDisconnected);
      const server = await printer.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_ID);
      transmitter = await service.getCharacteristic(TX_ID);
      if (!transmitter.properties.write && !transmitter.properties.writeWithoutResponse) {
        throw new Error("设备缺少写入通道");
      }

      // Subscribe to FF03 flow control FIRST (attach listener BEFORE startNotifications!)
      try {
        flowControl = await service.getCharacteristic(FLOW_ID);
        flowMaxCredits = 4;
        flowCredits = 4;
        flowChunkSize = 170;
        flowBurstPhase = true;
        flowControl.addEventListener("characteristicvaluechanged", onFlowNotify);
        await flowControl.startNotifications();
        flowEnabled = true;
        await sleep(150);
        flowBurstPhase = false;
      } catch {
        flowControl = null;
        flowEnabled = false;
        flowBurstPhase = false;
      }

      // Subscribe to FF01 notify channel (status, concentration, dithering_finish)
      try {
        receiver = await service.getCharacteristic(RX_ID);
        receiver.addEventListener("characteristicvaluechanged", onRxNotify);
        await receiver.startNotifications();

        const rawStatus = await queryPrinter(M1Raster.cmdGetStatus(), 500);
        const parsed = M1Raster.parseStatus(rawStatus);
        if (parsed) {
          if (Number.isFinite(parsed.battery)) printerBattery = parsed.battery;
          if (Number.isFinite(parsed.concentration) && parsed.concentration >= 35 && parsed.concentration <= 95) {
            printerConcentration = parsed.concentration;
          }
          if (Number.isFinite(parsed.tempC)) printerTempC = parsed.tempC;
        } else {
          const bat = await queryPrinter(M1Raster.cmdGetBattery(), 400);
          if (bat && bat.length > 0 && bat[0] <= 100) {
            printerBattery = bat[0];
          }
          const conc = await queryPrinter(M1Raster.cmdGetConcentration(), 400);
          if (conc && conc.length > 0 && conc[0] >= 35 && conc[0] <= 95) {
            printerConcentration = conc[0];
          }
        }
      } catch {
        receiver = null;
      }
      report(connectedStatusText(), "connected");
    } catch (error) {
      printer?.gatt.disconnect();
      resetBleState();
      const rawMsg = String(error?.message || "");
      if (error.name === "NotFoundError") {
        report("未选择设备");
      } else if (error.name === "NotAllowedError" || error.name === "SecurityError" || /permission|denied/i.test(rawMsg)) {
        report("请开启手机蓝牙并允许附近设备权限", "error");
      } else if (/adapter not available|bluetooth.*off|powered off/i.test(rawMsg)) {
        report("请先打开手机蓝牙开关", "error");
      } else {
        report(`连接失败：${rawMsg || error.name}`, "error");
      }
    } finally {
      bleBusy = false;
      updatePrinterControls();
    }
  });

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function sendPrintStream(streamBytes, prefix = "") {
    const total = streamBytes.length;
    let offset = 0;
    let useFastNoResp = Boolean(flowEnabled && transmitter.properties.writeWithoutResponse);
    let chunkSize = useFastNoResp ? Math.min(flowChunkSize, 170) : 168;
    let lastReportAt = 0;

    while (offset < total) {
      const end = Math.min(total, offset + chunkSize);
      const chunk = streamBytes.subarray(offset, end);

      if (useFastNoResp) {
        await acquireCredit(6000);
        try {
          await transmitter.writeValueWithoutResponse(chunk);
          offset = end;
        } catch (err) {
          if (flowEnabled) flowCredits = Math.min(flowMaxCredits, flowCredits + 1);
          if (!printer?.gatt.connected) throw err;
          useFastNoResp = false;
          chunkSize = Math.min(chunkSize, 168);
          continue;
        }
      } else {
        if (flowEnabled) {
          await acquireCredit(6000);
        }
        try {
          if (transmitter.properties.write) {
            await transmitter.writeValueWithResponse(chunk);
          } else {
            await transmitter.writeValueWithoutResponse(chunk);
          }
          offset = end;
        } catch (err) {
          if (flowEnabled) flowCredits = Math.min(flowMaxCredits, flowCredits + 1);
          if (!printer?.gatt.connected || chunkSize <= 20) throw err;
          chunkSize = 20;
          continue;
        }
      }

      const now = performance.now();
      if (offset >= total || now - lastReportAt >= 120) {
        lastReportAt = now;
        const pct = Math.min(100, Math.round((offset / total) * 100));
        report(`${prefix}发送 ${pct}%`, "connected");
      }
    }
  }

  async function printLabel(isTest) {
    if (bleBusy || !transmitter || !printer?.gatt.connected) return;
    if (drawSession.active) exitDrawMode();
    closeInlineEditor(true);
    bleBusy = true;
    updatePrinterControls();

    const copies = isTest ? 1 : M1Templates.clamp(Math.round(Number(copiesInput.value) || 1), 1, 20);
    copiesInput.value = String(copies);

    // Keep Android screen awake during multi-copy BLE transmission
    let wakeLock = null;
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
        wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch {
      wakeLock = null;
    }

    try {
      const result = isTest
        ? M1Renderer.renderTestLabel(doc.paper)
        : M1Renderer.renderDocument(doc, { previewMode: "dots" });
      if (!result || result.isEmpty) {
        report("空白画布", "error");
        return;
      }

      // Apply hardware concentration cleanly BEFORE starting print stream (never mid-label)
      const targetConc = M1Templates.clamp(Math.round(Number(doc.concentration) || 75), 35, 95);
      if (!isTest && printerConcentration !== targetConc) {
        const reply = await queryPrinter(M1Raster.cmdSetConcentration(targetConc), 450);
        if (!reply || (reply[0] === 0x4f && reply[1] === 0x4b)) {
          printerConcentration = targetConc;
        }
      }

      // Pack exact 0/255 monoRgba buffer into calibrated 384-dot (48 B/row) stream
      const rgba =
        result.monoRgba ||
        result.canvas
          .getContext("2d", { willReadFrequently: true })
          .getImageData(0, 0, result.widthDots, result.heightDots).data;
      const calibratedRaster = M1Raster.rasterize(rgba, result.widthDots, result.heightDots, calibration);
      const commands = M1Raster.printCommands(calibratedRaster);
      const streamBytes = M1Raster.concatCommands(commands);

      for (let copy = 1; copy <= copies; copy++) {
        const prefix = copies > 1 ? `${copy}/${copies} · ` : "";
        const finishBarrier = createFinishBarrier();
        try {
          report(`${prefix}发送 (${(streamBytes.length / 1024).toFixed(1)} KB)`, "connected");
          await sendPrintStream(streamBytes, prefix);
          report(copy < copies ? `${copy}/${copies} 走纸中...` : "出纸中...", "connected");
          await finishBarrier.wait(5000);
        } finally {
          finishBarrier.cancel();
        }
      }

      // Refresh status opportunistically after print (updates battery/tempC)
      if (receiver && printer?.gatt.connected) {
        const postStatus = M1Raster.parseStatus(await queryPrinter(M1Raster.cmdGetStatus(), 400));
        if (postStatus) {
          if (Number.isFinite(postStatus.battery)) printerBattery = postStatus.battery;
          if (Number.isFinite(postStatus.tempC)) printerTempC = postStatus.tempC;
        }
      }

      report(
        copies > 1 ? `完成 ${copies} 张 · ${connectedStatusText()}` : `完成 · ${connectedStatusText()}`,
        "connected"
      );
    } catch (error) {
      printer?.gatt.disconnect();
      resetBleState();
      report(`中断：${error.message}`, "error");
    } finally {
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
      bleBusy = false;
      renderCanvasOnly();
      updatePrinterControls();
    }
  }

  printButton.addEventListener("click", () => printLabel(false));
  testButton.addEventListener("click", () => printLabel(true));
  if (emptyPrintTestBtn) {
    emptyPrintTestBtn.addEventListener("click", () => printLabel(true));
  }

  // --- Zoom & Rulers ---

  function computeFitZoom() {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const mobile = isMobileLayout();
    const padX = mobile ? 66 : 132;
    const padY = mobile ? 76 : 132;
    const availW = Math.max(mobile ? 180 : 200, viewport.clientWidth - padX);
    const availH = Math.max(mobile ? 130 : 180, viewport.clientHeight - padY);
    const scale = Math.min(availW / widthDots, availH / heightDots);
    return M1Templates.clamp(Number(scale.toFixed(2)), mobile ? 0.55 : 0.75, 3.4);
  }

  function applyZoom() {
    if (autoFitZoom) {
      zoom = computeFitZoom();
    }
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const dispW = Math.round(widthDots * zoom);
    const dispH = Math.round(heightDots * zoom);

    paperSurface.style.width = `${dispW}px`;
    paperSurface.style.height = `${dispH}px`;
    labelCanvas.style.width = `${dispW}px`;
    labelCanvas.style.height = `${dispH}px`;
    if (drawLiveCanvas) {
      drawLiveCanvas.style.width = `${dispW}px`;
      drawLiveCanvas.style.height = `${dispH}px`;
    }

    $("zoom-fit").textContent = `${Math.round(zoom * 100)}%`;
    drawRulers(widthDots, heightDots, dispW, dispH);
    renderOverlayAndHandles();
  }

  function drawRulers(widthDots, heightDots, dispW, dispH) {
    const dpr = window.devicePixelRatio || 1;
    const thickness = 22;

    // Top ruler
    rulerTop.style.width = `${dispW}px`;
    rulerTop.style.height = `${thickness}px`;
    rulerTop.width = Math.round(dispW * dpr);
    rulerTop.height = Math.round(thickness * dpr);
    const tctx = rulerTop.getContext("2d");
    tctx.scale(dpr, dpr);
    tctx.clearRect(0, 0, dispW, thickness);
    tctx.strokeStyle = "#C4B5BC";
    tctx.fillStyle = "#5F606A";
    tctx.font = "600 9.5px system-ui, sans-serif";
    tctx.textAlign = "center";
    tctx.textBaseline = "top";

    const maxMmX = widthDots / DOTS_PER_MM;
    const labelStepX = zoom >= 1.7 ? 5 : 10;
    for (let mm = 0; mm <= maxMmX; mm++) {
      const x = Math.round(mm * DOTS_PER_MM * zoom) + 0.5;
      const isMajor = mm % labelStepX === 0;
      const isMid = mm % 5 === 0;
      const tickH = isMajor ? 9 : isMid ? 6 : 4;
      tctx.beginPath();
      tctx.moveTo(x, thickness);
      tctx.lineTo(x, thickness - tickH);
      tctx.stroke();
      if (isMajor && mm > 0 && x < dispW - 10) {
        tctx.fillText(String(mm), x, 2);
      }
    }

    // Left ruler
    rulerLeft.style.width = `${thickness}px`;
    rulerLeft.style.height = `${dispH}px`;
    rulerLeft.width = Math.round(thickness * dpr);
    rulerLeft.height = Math.round(dispH * dpr);
    const lctx = rulerLeft.getContext("2d");
    lctx.scale(dpr, dpr);
    lctx.clearRect(0, 0, thickness, dispH);
    lctx.strokeStyle = "#C4B5BC";
    lctx.fillStyle = "#5F606A";
    lctx.font = "600 9.5px system-ui, sans-serif";
    lctx.textAlign = "center";
    lctx.textBaseline = "middle";

    const maxMmY = heightDots / DOTS_PER_MM;
    const labelStepY = zoom >= 1.7 ? 5 : 10;
    for (let mm = 0; mm <= maxMmY; mm++) {
      const y = Math.round(mm * DOTS_PER_MM * zoom) + 0.5;
      const isMajor = mm % labelStepY === 0;
      const isMid = mm % 5 === 0;
      const tickW = isMajor ? 9 : isMid ? 6 : 4;
      lctx.beginPath();
      lctx.moveTo(thickness, y);
      lctx.lineTo(thickness - tickW, y);
      lctx.stroke();
      if (isMajor && mm > 0 && y < dispH - 8) {
        lctx.save();
        lctx.translate(7, y);
        lctx.rotate(-Math.PI / 2);
        lctx.fillText(String(mm), 0, 0);
        lctx.restore();
      }
    }
  }

  // --- Rendering ---

  function renderCanvasOnly() {
    try {
      if (!heightInput.checkValidity()) {
        throw new Error("纸高需为 20–80 mm");
      }
      lastRenderResult = M1Renderer.renderDocument(doc, {
        targetCanvas: labelCanvas,
        previewMode,
        onAsyncImageLoad: () => renderCanvasOnly(),
      });
      previewError.hidden = true;

      const { widthMm, heightMm, widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const pct = (lastRenderResult.inkRatio * 100).toFixed(1);
      const printableNote = widthMm === 50 ? " (48mm)" : "";
      canvasStats.textContent = `${widthMm}×${heightMm} mm${printableNote} · ${widthDots}×${heightDots} · 墨点 ${pct}%`;
    } catch (error) {
      lastRenderResult = null;
      previewError.textContent = error.message;
      previewError.hidden = false;
    }
    applyZoom();
    updatePrinterControls();
  }

  function getElementDisplayLabel(el) {
    if (!el) return "元素";
    if (el.type === "text") {
      const prefix = el.cell ? `[${el.cell.row * doc.grid.cols + el.cell.col + 1}] ` : "";
      return prefix + (el.text.replace(/\n/g, " ") || "空文本");
    }
    if (el.type === "image") {
      return el.labelName || `图片 ${toMm(el.w)}×${toMm(el.h)}`;
    }
    if (el.type === "doodle") {
      return `涂鸦 (${el.strokes?.length || 0} 笔)`;
    }
    return SHAPE_NAMES[el.shape] || "图形";
  }

  function getElementCompactTag(el) {
    if (!el) return "元素";
    if (el.type === "text") {
      const t = (el.text || "").replace(/\n/g, " ").trim();
      if (!t) return "文字";
      return t.length > 7 ? `${t.slice(0, 6)}…` : t;
    }
    if (el.type === "image") {
      return el.labelName || "图片";
    }
    if (el.type === "doodle") return "涂鸦";
    return SHAPE_NAMES[el.shape] || "图形";
  }

  function getElementPaperVisibility(el) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const b = M1Renderer.getWorldBounds(el);
    const ix0 = Math.max(0, b.minX);
    const iy0 = Math.max(0, b.minY);
    const ix1 = Math.min(widthDots, b.maxX);
    const iy1 = Math.min(heightDots, b.maxY);
    const interW = Math.max(0, ix1 - ix0);
    const interH = Math.max(0, iy1 - iy0);
    const totalArea = Math.max(1, b.w * b.h);
    const visibleRatio = (interW * interH) / totalArea;
    return {
      bounds: b,
      visibleRatio,
      completelyOff: interW <= 0 || interH <= 0,
      mostlyOff: visibleRatio < 0.3,
    };
  }

  function isElementOffCanvas(el) {
    if (!el) return false;
    return getElementPaperVisibility(el).completelyOff;
  }

  function clampToPasteboard(el, nx, ny) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const padX = Math.max(56, (el.w || 40) * 0.75);
    const padY = Math.max(56, (el.h || 40) * 0.75);
    return {
      cx: M1Templates.clamp(nx, -padX, widthDots + padX),
      cy: M1Templates.clamp(ny, -padY, heightDots + padY),
    };
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function renderOverlayAndHandles() {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const dispW = widthDots * zoom;
    const dispH = heightDots * zoom;

    overlaySvg.innerHTML = "";
    overlaySvg.setAttribute("viewBox", `0 0 ${dispW} ${dispH}`);
    handlesLayer.innerHTML = "";

    // 1. Non-printing faint cell guides when grid is enabled and lineStyle === 'none'
    if (doc.grid.enabled && doc.grid.lineStyle === "none") {
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      for (const cell of geom.cells) {
        overlaySvg.appendChild(
          svgEl("rect", {
            x: cell.x * zoom,
            y: cell.y * zoom,
            width: cell.w * zoom,
            height: cell.h * zoom,
            fill: "none",
            stroke: "rgba(212, 46, 98, 0.32)",
            "stroke-width": 1,
            "stroke-dasharray": "4 3",
          })
        );
      }
    }

    // 1b. Non-printing bottom ~2.2mm die-cut clip safe-zone guide (after 1D 66 C0 03 gap stop)
    if (safeZoneEnabled && heightDots > SAFE_BOTTOM_DOTS + 16) {
      const safeY = (heightDots - SAFE_BOTTOM_DOTS) * zoom;
      overlaySvg.appendChild(
        svgEl("rect", {
          x: 0,
          y: safeY,
          width: dispW,
          height: Math.max(0, dispH - safeY),
          fill: "rgba(255, 107, 142, 0.08)",
        })
      );
      overlaySvg.appendChild(
        svgEl("line", {
          x1: 0,
          y1: safeY,
          x2: dispW,
          y2: safeY,
          stroke: "rgba(212, 46, 98, 0.58)",
          "stroke-width": 1,
          "stroke-dasharray": "5 3",
        })
      );
      const labelNode = svgEl("text", {
        x: Math.max(4, dispW - 4),
        y: Math.max(10, safeY - 3),
        "text-anchor": "end",
        "font-size": 9,
        "font-weight": 600,
        fill: "rgba(212, 46, 98, 0.75)",
      });
      labelNode.textContent = dispW >= 210 ? "底部 ~2.2mm 安全线" : "安全线";
      overlaySvg.appendChild(labelNode);
    }

    // 2. Active snap guides
    for (const g of snapGuides) {
      if (g.type === "v") {
        overlaySvg.appendChild(
          svgEl("line", {
            x1: g.pos * zoom,
            y1: 0,
            x2: g.pos * zoom,
            y2: dispH,
            stroke: "#D42E62",
            "stroke-width": 1.2,
            "stroke-dasharray": "4 3",
          })
        );
      } else {
        overlaySvg.appendChild(
          svgEl("line", {
            x1: 0,
            y1: g.pos * zoom,
            x2: dispW,
            y2: g.pos * zoom,
            stroke: "#D42E62",
            "stroke-width": 1.2,
            "stroke-dasharray": "4 3",
          })
        );
      }
    }

    // 2b. Off-canvas pasteboard ghost boxes (so parked/bleeding elements never disappear on the drafting mat)
    if (!drawSession.active) {
      for (const el of doc.elements) {
        if (el.visible === false || el.id === inlineEditingId) continue;
        const vis = getElementPaperVisibility(el);
        if (!vis.completelyOff && !vis.mostlyOff) continue;

        const c = M1Renderer.getElementCorners(el);
        const pts = [c.nw, c.ne, c.se, c.sw].map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ");
        const isSel = el.id === selectedId;
        const ghostGroup = svgEl("g", {
          class: isSel ? "pasteboard-ghost is-selected" : "pasteboard-ghost",
          "data-ghost-id": el.id,
        });
        ghostGroup.appendChild(
          svgEl("polygon", {
            class: "pasteboard-ghost-rect",
            points: pts,
            fill: isSel ? "rgba(255, 107, 142, 0.14)" : "rgba(255, 107, 142, 0.10)",
            stroke: isSel ? "#D42E62" : "rgba(212, 46, 98, 0.72)",
            "stroke-width": isSel ? 1.5 : 1.35,
            "stroke-dasharray": "5 3",
          })
        );

        const tagText = getElementCompactTag(el);
        const cxPx = el.cx * zoom;
        const cyPx = el.cy * zoom;
        const pillW = Math.max(44, Math.min(132, tagText.length * 10 + 18));
        const pillH = 19;
        ghostGroup.appendChild(
          svgEl("rect", {
            class: "pasteboard-ghost-pill",
            x: cxPx - pillW / 2,
            y: cyPx - pillH / 2,
            width: pillW,
            height: pillH,
            rx: 9.5,
            fill: "rgba(255, 255, 255, 0.94)",
            stroke: "rgba(212, 46, 98, 0.48)",
            "stroke-width": 1,
          })
        );
        const pillLabel = svgEl("text", {
          class: "pasteboard-ghost-text",
          x: cxPx,
          y: cyPx + 0.5,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": 10,
          "font-weight": 600,
          fill: "#D42E62",
        });
        pillLabel.textContent = tagText;
        ghostGroup.appendChild(pillLabel);
        overlaySvg.appendChild(ghostGroup);
      }
    }

    // 3. Hover outline (when not selected)
    if (!drawSession.active && hoveredId && hoveredId !== selectedId && !interaction) {
      const hovered = doc.elements.find((e) => e.id === hoveredId);
      if (hovered && hovered.visible !== false) {
        const c = M1Renderer.getElementCorners(hovered);
        const pts = [c.nw, c.ne, c.se, c.sw].map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ");
        overlaySvg.appendChild(
          svgEl("polygon", {
            points: pts,
            fill: "rgba(255, 107, 142, 0.06)",
            stroke: "rgba(212, 46, 98, 0.45)",
            "stroke-width": 1,
            "stroke-dasharray": "3 3",
          })
        );
      }
    }

    // 4. Selected element bounding box + interactive resize & rotate handles
    const sel = getSelected();
    if (drawSession.active || !sel || sel.visible === false || inlineEditingId === sel.id) return;

    const c = M1Renderer.getElementCorners(sel);
    const pts = [c.nw, c.ne, c.se, c.sw].map((p) => `${p.x * zoom},${p.y * zoom}`).join(" ");
    overlaySvg.appendChild(
      svgEl("polygon", {
        points: pts,
        fill: "rgba(255, 107, 142, 0.05)",
        stroke: "#FF6B8E",
        "stroke-width": 1.5,
      })
    );

    // Rotation stem & lollipop handle positioned 24px outside top-center normal
    const topMid = { x: c.n.x * zoom, y: c.n.y * zoom };
    const rad = ((sel.rotation || 0) * Math.PI) / 180;
    const upX = Math.sin(rad);
    const upY = -Math.cos(rad);
    const rotPt = {
      x: topMid.x + upX * 24,
      y: topMid.y + upY * 24,
    };

    overlaySvg.appendChild(
      svgEl("line", {
        x1: topMid.x,
        y1: topMid.y,
        x2: rotPt.x,
        y2: rotPt.y,
        stroke: "#FF6B8E",
        "stroke-width": 1.5,
      })
    );

    const handleSpecs = [
      { key: "nw", pt: c.nw, cls: "handle-dot" },
      { key: "ne", pt: c.ne, cls: "handle-dot" },
      { key: "se", pt: c.se, cls: "handle-dot" },
      { key: "sw", pt: c.sw, cls: "handle-dot" },
      { key: "e", pt: c.e, cls: "handle-dot handle-side" },
      { key: "w", pt: c.w, cls: "handle-dot handle-side" },
      { key: "n", pt: c.n, cls: "handle-dot handle-side-v" },
      { key: "s", pt: c.s, cls: "handle-dot handle-side-v" },
    ];

    for (const h of handleSpecs) {
      const div = document.createElement("div");
      div.className = h.cls;
      div.dataset.handle = h.key;
      div.style.left = `${h.pt.x * zoom}px`;
      div.style.top = `${h.pt.y * zoom}px`;
      if (h.key === "e" || h.key === "w" || h.key === "n" || h.key === "s") {
        div.style.transform = `rotate(${sel.rotation || 0}deg)`;
      }
      div.title = ["nw", "ne", "se", "sw"].includes(h.key) ? "等比缩放" : "调整尺寸";
      handlesLayer.appendChild(div);
    }

    const rotHandle = document.createElement("div");
    rotHandle.className = "handle-dot handle-rotate";
    rotHandle.dataset.handle = "rotate";
    rotHandle.style.left = `${rotPt.x}px`;
    rotHandle.style.top = `${rotPt.y}px`;
    rotHandle.title = "旋转 (Shift 按 15° 吸附)";
    handlesLayer.appendChild(rotHandle);
  }

  function showHud(text, dotX, dotY) {
    hudBadge.textContent = text;
    hudBadge.style.left = `${dotX * zoom}px`;
    hudBadge.style.top = `${Math.max(-20, dotY * zoom - 12)}px`;
    hudBadge.hidden = false;
  }

  function hideHud() {
    hudBadge.hidden = true;
  }

  // --- Freehand Draw / Doodle Mode ---

  function updateDrawSizeDot() {
    const dot = $("draw-size-dot");
    if (!dot) return;
    const px = M1Templates.clamp(Math.round(drawBrushSize * 1.15 + 3), 4, 15);
    dot.style.width = `${px}px`;
    dot.style.height = `${px}px`;
    const g = Math.round(255 * (1 - drawBrushShade / 100));
    dot.style.background = `rgb(${g}, ${g}, ${g})`;
  }

  function syncDrawBarUI() {
    $("draw-size").value = String(drawBrushSize);
    $("val-draw-size").textContent = `${drawBrushSize}px`;
    $("draw-dither").checked = drawBrushDither !== "thermal5";
    document.querySelectorAll("#draw-shades button[data-draw-shade]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.drawShade) === drawBrushShade);
    });
    $("btn-draw-undo").disabled = drawSession.addedCount <= 0;
    $("tb-draw").classList.toggle("is-active", drawSession.active);
    $("tb-draw").setAttribute("aria-pressed", String(drawSession.active));
    document.querySelectorAll('[data-add="draw"]').forEach((b) => {
      b.classList.toggle("is-active", drawSession.active);
    });
    updateDrawSizeDot();
  }

  function clearDrawLiveCanvas() {
    const ctx = drawLiveCanvas.getContext("2d");
    ctx.clearRect(0, 0, drawLiveCanvas.width, drawLiveCanvas.height);
  }

  function renderDrawLiveStroke() {
    const active = drawSession.activeStroke;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const dpr = window.devicePixelRatio || 1;
    const dispW = Math.round(widthDots * zoom);
    const dispH = Math.round(heightDots * zoom);
    const targetW = Math.round(dispW * dpr);
    const targetH = Math.round(dispH * dpr);
    if (drawLiveCanvas.width !== targetW || drawLiveCanvas.height !== targetH) {
      drawLiveCanvas.width = targetW;
      drawLiveCanvas.height = targetH;
    }
    const ctx = drawLiveCanvas.getContext("2d");
    ctx.clearRect(0, 0, targetW, targetH);
    if (!active || active.points.length === 0) return;

    const gray = Math.round(255 * (1 - drawBrushShade / 100));
    const color = `rgb(${gray}, ${gray}, ${gray})`;
    ctx.save();
    ctx.scale(dpr * zoom, dpr * zoom);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    M1Renderer.drawDoodleStrokePath(
      ctx,
      { points: active.points, size: drawBrushSize, shade: drawBrushShade, dither: drawBrushDither },
      1
    );
    ctx.restore();
  }

  function enterDrawMode(existingDoodleId = null) {
    if (drawSession.active) {
      if (!existingDoodleId || existingDoodleId === drawSession.targetDoodleId) return;
      exitDrawMode();
    }
    flushPendingHistory();
    closeInlineEditor(true);

    drawSession.active = true;
    drawSession.beforeDoc = M1Templates.cloneDoc(doc);
    drawSession.addedCount = 0;
    drawSession.activeStroke = null;
    drawSession.targetDoodleId = null;
    drawSession.createdNew = false;

    if (existingDoodleId) {
      const target = doc.elements.find((e) => e.id === existingDoodleId && e.type === "doodle");
      if (target) {
        // Bake any non-uniform scale into local stroke coordinates before appending new strokes
        const sx = Number.isFinite(Number(target.baseW)) && target.baseW > 0 ? target.w / target.baseW : 1;
        const sy = Number.isFinite(Number(target.baseH)) && target.baseH > 0 ? target.h / target.baseH : 1;
        if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3) {
          for (const s of target.strokes) {
            if (!s || !Array.isArray(s.points)) continue;
            for (const p of s.points) {
              p.x = Number((p.x * sx).toFixed(2));
              p.y = Number((p.y * sy).toFixed(2));
            }
          }
          target.baseW = target.w;
          target.baseH = target.h;
        }
        drawSession.targetDoodleId = target.id;
        drawBrushShade = M1Templates.clamp(Math.round(Number(target.shade) || 100), 10, 100);
        drawBrushDither = target.dither || "atkinson";
      }
    }

    stageSection?.classList.add("is-drawing");
    paperSurface.classList.add("is-drawing");
    paperSurface.style.cursor = "crosshair";
    drawLiveCanvas.hidden = false;
    drawBar.hidden = false;
    hoveredId = null;
    if (isMobileLayout()) {
      setMobileSheetState("closed");
    }
    syncDrawBarUI();
    renderOverlayAndHandles();
    syncMobileSelectionBar();
  }

  function exitDrawMode() {
    if (!drawSession.active) return;
    if (drawSession.activeStroke) {
      finishActiveDrawStroke();
    }
    const { targetDoodleId, createdNew, beforeDoc, addedCount } = drawSession;
    drawSession.active = false;
    drawSession.activeStroke = null;
    drawSession.targetDoodleId = null;
    drawSession.createdNew = false;
    drawSession.beforeDoc = null;
    drawSession.addedCount = 0;

    stageSection?.classList.remove("is-drawing");
    paperSurface.classList.remove("is-drawing");
    paperSurface.style.cursor = "default";
    viewport.style.cursor = "default";
    clearDrawLiveCanvas();
    drawLiveCanvas.hidden = true;
    drawBar.hidden = true;

    let finalDoodle = targetDoodleId ? doc.elements.find((e) => e.id === targetDoodleId && e.type === "doodle") : null;
    if (finalDoodle) {
      if (!finalDoodle.strokes.length) {
        if (createdNew) {
          doc.elements = doc.elements.filter((e) => e.id !== finalDoodle.id);
          if (selectedId === finalDoodle.id) selectedId = null;
        }
        finalDoodle = null;
      } else {
        M1Templates.normalizeDoodleBounds(finalDoodle);
        selectedId = finalDoodle.id;
      }
    }

    if (addedCount > 0 && beforeDoc) {
      pushUndoSnapshot(beforeDoc);
      M1Templates.saveLastDoc(doc);
    }

    syncDrawBarUI();
    syncAllUI();
  }

  function finishActiveDrawStroke() {
    const active = drawSession.activeStroke;
    if (!active) return;
    drawSession.activeStroke = null;
    clearDrawLiveCanvas();
    if (!active.points.length) return;

    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    let el = drawSession.targetDoodleId
      ? doc.elements.find((e) => e.id === drawSession.targetDoodleId && e.type === "doodle")
      : null;

    if (!el) {
      el = M1Templates.createDoodleElement({
        cx: widthDots / 2,
        cy: heightDots / 2,
        w: widthDots,
        h: heightDots,
        baseW: widthDots,
        baseH: heightDots,
        shade: drawBrushShade,
        tone: M1Templates.shadeToTone(drawBrushShade),
        dither: drawBrushDither,
        strokes: [],
      });
      doc.elements.push(el);
      drawSession.targetDoodleId = el.id;
      drawSession.createdNew = true;
      selectedId = el.id;
    }

    const strokeScale = M1Templates.clamp(Number(el.strokeScale) || 1, 0.25, 4);
    const localPts = active.points.map((pt) => {
      const lp = M1Renderer.worldToLocal(el, pt.x, pt.y);
      return {
        x: Number(lp.x.toFixed(2)),
        y: Number(lp.y.toFixed(2)),
        p: Number(M1Templates.clamp(pt.p, 0.15, 1).toFixed(3)),
      };
    });

    el.strokes.push({
      points: localPts,
      size: Number(M1Templates.clamp(drawBrushSize / strokeScale, 0.5, 48).toFixed(2)),
      shade: drawBrushShade,
      dither: drawBrushDither,
    });
    drawSession.addedCount++;
    syncDrawBarUI();
    renderCanvasOnly();
    syncLayersList();
  }

  function undoLastDrawStroke() {
    if (!drawSession.active || drawSession.addedCount <= 0) return;
    const el = drawSession.targetDoodleId
      ? doc.elements.find((e) => e.id === drawSession.targetDoodleId && e.type === "doodle")
      : null;
    if (!el || !el.strokes.length) return;
    el.strokes.pop();
    drawSession.addedCount = Math.max(0, drawSession.addedCount - 1);
    if (!el.strokes.length && drawSession.createdNew) {
      doc.elements = doc.elements.filter((e) => e.id !== el.id);
      drawSession.targetDoodleId = null;
      drawSession.createdNew = false;
      if (selectedId === el.id) selectedId = null;
    }
    syncDrawBarUI();
    renderCanvasOnly();
    syncLayersList();
  }

  function sampleStrokePressure(event, prevPt, prevTime, prevP) {
    if (event.pointerType === "pen") {
      const rawP = Number(event.pressure);
      if (Number.isFinite(rawP) && rawP > 0) {
        return M1Templates.clamp(rawP, 0.15, 1);
      }
    }
    if (!prevPt) return 0.72;
    const now = performance.now();
    const dt = Math.max(4, now - prevTime);
    const dist = Math.hypot(event.dotX - prevPt.x, event.dotY - prevPt.y);
    const speed = dist / dt; // dots per ms
    const target = M1Templates.clamp(0.88 - speed * 0.45, 0.36, 0.9);
    return prevP * 0.65 + target * 0.35;
  }

  $("tb-draw").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    else enterDrawMode();
  });

  $("draw-size").addEventListener("input", (e) => {
    drawBrushSize = M1Templates.clamp(Number(e.target.value) || 3, 1, 14);
    syncDrawBarUI();
  });

  document.querySelectorAll("#draw-shades button[data-draw-shade]").forEach((btn) => {
    btn.addEventListener("click", () => {
      drawBrushShade = M1Templates.clamp(Number(btn.dataset.drawShade) || 100, 10, 100);
      syncDrawBarUI();
    });
  });

  $("draw-dither").addEventListener("change", (e) => {
    drawBrushDither = e.target.checked ? "atkinson" : "thermal5";
    syncDrawBarUI();
  });

  $("btn-draw-undo").addEventListener("click", undoLastDrawStroke);
  $("btn-draw-done").addEventListener("click", exitDrawMode);

  // --- Pointer Interactions on Canvas & Off-Canvas Pasteboard ---

  function pointerToDots(event) {
    const rect = paperSurface.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / zoom,
      y: (event.clientY - rect.top) / zoom,
    };
  }

  function isClickOnViewportScrollbar(event) {
    if (event.target !== viewport) return false;
    const rect = viewport.getBoundingClientRect();
    const relX = event.clientX - rect.left;
    const relY = event.clientY - rect.top;
    return relX > viewport.clientWidth || relY > viewport.clientHeight;
  }

  function safeSetPointerCapture(target, pointerId) {
    try {
      if (target && typeof target.setPointerCapture === "function") {
        target.setPointerCapture(pointerId);
      }
    } catch {
      // Ignore synthetic PointerEvents without an active pointer
    }
  }

  function hitTestTopElement(px, py) {
    for (let i = doc.elements.length - 1; i >= 0; i--) {
      const el = doc.elements[i];
      if (M1Renderer.hitTestElement(el, px, py, 4 / zoom)) {
        return el;
      }
    }
    return null;
  }

  function getSnapTargets(excludeId) {
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const v = [widthDots / 2];
    const h = [heightDots / 2];

    if (doc.grid.enabled) {
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      for (const cell of geom.cells) {
        v.push(cell.cx);
        h.push(cell.cy);
      }
    }

    for (const el of doc.elements) {
      if (el.id === excludeId || el.visible === false) continue;
      v.push(el.cx);
      h.push(el.cy);
    }
    return { v, h };
  }

  // Touch multi-pointer tracking (pinch-to-zoom, 2-finger pan, 1-finger mat pan & double-tap)
  const activeTouchPointers = new Map();
  let pinchState = null; // { startDist, startZoom, startMidX, startMidY, startScrollLeft, startScrollTop }
  let panState = null; // { pointerId, startX, startY, startScrollLeft, startScrollTop, moved }
  let lastTouchTap = { time: 0, elId: null, x: 0, y: 0 };

  function cancelActiveInteractionWithoutCommit() {
    if (drawSession.active && drawSession.activeStroke) {
      drawSession.activeStroke = null;
      clearDrawLiveCanvas();
    }
    if (interaction) {
      const el = doc.elements.find((e) => e.id === interaction.elId);
      if (el && interaction.beforeDoc) {
        const origEl = interaction.beforeDoc.elements.find((e) => e.id === interaction.elId);
        if (origEl) Object.assign(el, origEl);
      }
      interaction = null;
      snapGuides = [];
      hideHud();
      renderCanvasOnly();
    }
    panState = null;
  }

  function startPinchFromActiveTouches() {
    const pts = Array.from(activeTouchPointers.values());
    if (pts.length < 2) return;
    cancelActiveInteractionWithoutCommit();
    const [a, b] = pts;
    pinchState = {
      startDist: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
      startZoom: zoom,
      startMidX: (a.x + b.x) / 2,
      startMidY: (a.y + b.y) / 2,
      startScrollLeft: viewport.scrollLeft,
      startScrollTop: viewport.scrollTop,
    };
    autoFitZoom = false;
  }

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType !== "pen" && event.pointerType !== "touch") return;
    if (isClickOnViewportScrollbar(event)) return;
    if (event.target === inlineEditor || event.target?.closest?.("#inline-editor")) return;
    if (inlineEditingId) closeInlineEditor(true);

    if (event.pointerType === "touch") {
      activeTouchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activeTouchPointers.size === 2) {
        event.preventDefault();
        startPinchFromActiveTouches();
        return;
      }
      if (activeTouchPointers.size > 2) return;
    }

    if (drawSession.active) {
      const pt = pointerToDots(event);
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const nearPaper =
        paperSurface.contains(event.target) ||
        (pt.x >= -12 && pt.x <= widthDots + 12 && pt.y >= -12 && pt.y <= heightDots + 12);
      if (!nearPaper) return;
      event.preventDefault();
      safeSetPointerCapture(viewport, event.pointerId);
      const p = sampleStrokePressure({ pointerType: event.pointerType, pressure: event.pressure, dotX: pt.x, dotY: pt.y }, null, performance.now(), 0.72);
      drawSession.activeStroke = {
        pointerId: event.pointerId,
        points: [{ x: pt.x, y: pt.y, p }],
        lastTime: performance.now(),
        lastP: p,
      };
      renderDrawLiveStroke();
      return;
    }

    if (event.button !== 0) return;

    const handleKey = event.target?.dataset?.handle || event.target?.closest?.("[data-handle]")?.dataset?.handle;
    const sel = getSelected();

    if (handleKey && sel) {
      event.preventDefault();
      safeSetPointerCapture(viewport, event.pointerId);
      const startPt = pointerToDots(event);
      const beforeDoc = M1Templates.cloneDoc(doc);
      const orig = { ...sel };
      const corners = M1Renderer.getElementCorners(orig);

      if (handleKey === "rotate") {
        const startAngle = Math.atan2(startPt.y - orig.cy, startPt.x - orig.cx);
        interaction = {
          mode: "rotate",
          pointerId: event.pointerId,
          elId: sel.id,
          beforeDoc,
          orig,
          startAngle,
          changed: false,
        };
      } else {
        const oppositeMap = {
          nw: { lx: orig.w / 2, ly: orig.h / 2, world: corners.se },
          ne: { lx: -orig.w / 2, ly: orig.h / 2, world: corners.sw },
          se: { lx: -orig.w / 2, ly: -orig.h / 2, world: corners.nw },
          sw: { lx: orig.w / 2, ly: -orig.h / 2, world: corners.ne },
          e: { lx: -orig.w / 2, ly: 0, world: corners.w },
          w: { lx: orig.w / 2, ly: 0, world: corners.e },
          s: { lx: 0, ly: -orig.h / 2, world: corners.n },
          n: { lx: 0, ly: orig.h / 2, world: corners.s },
        };
        interaction = {
          mode: "resize",
          handle: handleKey,
          pointerId: event.pointerId,
          elId: sel.id,
          beforeDoc,
          orig,
          anchor: oppositeMap[handleKey],
          startPt,
          changed: false,
        };
      }
      return;
    }

    // Body hit test (works seamlessly across both #paper-surface and the surrounding pasteboard mat)
    const pt = pointerToDots(event);
    const hit = hitTestTopElement(pt.x, pt.y);
    if (hit) {
      event.preventDefault();
      selectedId = hit.id;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();

      safeSetPointerCapture(viewport, event.pointerId);
      interaction = {
        mode: "move",
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        elId: hit.id,
        beforeDoc: M1Templates.cloneDoc(doc),
        origCx: hit.cx,
        origCy: hit.cy,
        startPt: pt,
        startClientX: event.clientX,
        startClientY: event.clientY,
        snapTargets: getSnapTargets(hit.id),
        moved: false,
      };
    } else if (event.pointerType === "touch") {
      // Allow single-finger pan on empty viewport mat when zoomed in, or tap-to-deselect if stationary
      panState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startScrollLeft: viewport.scrollLeft,
        startScrollTop: viewport.scrollTop,
        moved: false,
      };
    } else {
      selectedId = null;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();
    }
  });

  viewport.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" && activeTouchPointers.has(event.pointerId)) {
      activeTouchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinchState && activeTouchPointers.size >= 2) {
        event.preventDefault();
        const [a, b] = Array.from(activeTouchPointers.values());
        const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const nextZoom = M1Templates.clamp(Number((pinchState.startZoom * (dist / pinchState.startDist)).toFixed(2)), 0.55, 3.6);
        if (Math.abs(nextZoom - zoom) >= 0.02) {
          zoom = nextZoom;
          applyZoom();
        }
        viewport.scrollLeft = Math.max(0, pinchState.startScrollLeft - (midX - pinchState.startMidX));
        viewport.scrollTop = Math.max(0, pinchState.startScrollTop - (midY - pinchState.startMidY));
        return;
      }
      if (panState && panState.pointerId === event.pointerId) {
        const dx = event.clientX - panState.startX;
        const dy = event.clientY - panState.startY;
        if (!panState.moved && Math.hypot(dx, dy) >= 6) {
          panState.moved = true;
        }
        if (panState.moved) {
          event.preventDefault();
          viewport.scrollLeft = Math.max(0, panState.startScrollLeft - dx);
          viewport.scrollTop = Math.max(0, panState.startScrollTop - dy);
        }
        return;
      }
    }

    const pt = pointerToDots(event);

    if (drawSession.active) {
      const active = drawSession.activeStroke;
      if (!active || active.pointerId !== event.pointerId) return;
      event.preventDefault();
      const events = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [event];
      const samples = events.length ? events : [event];
      let added = false;
      for (const ev of samples) {
        const spt = pointerToDots(ev);
        const prev = active.points[active.points.length - 1];
        if (prev && Math.hypot(spt.x - prev.x, spt.y - prev.y) < 0.7) continue;
        const p = sampleStrokePressure(
          { pointerType: ev.pointerType || event.pointerType, pressure: ev.pressure, dotX: spt.x, dotY: spt.y },
          prev,
          active.lastTime,
          active.lastP
        );
        active.points.push({ x: spt.x, y: spt.y, p });
        active.lastTime = performance.now();
        active.lastP = p;
        added = true;
      }
      if (added) renderDrawLiveStroke();
      return;
    }

    if (!interaction) {
      if (event.target?.dataset?.handle) {
        viewport.style.cursor = "";
        return;
      }
      const hit = hitTestTopElement(pt.x, pt.y);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== hoveredId) {
        hoveredId = nextHover;
        viewport.style.cursor = nextHover ? "move" : "default";
        renderOverlayAndHandles();
      }
      return;
    }

    const el = doc.elements.find((e) => e.id === interaction.elId);
    if (!el) return;

    if (interaction.mode === "move") {
      const dx = pt.x - interaction.startPt.x;
      const dy = pt.y - interaction.startPt.y;
      if (!interaction.moved && Math.hypot(dx, dy) < 2 / zoom) return;
      interaction.moved = true;

      let nx = interaction.origCx + dx;
      let ny = interaction.origCy + dy;
      snapGuides = [];

      if (snapEnabled && !event.altKey) {
        const tol = 5 / zoom;
        let bestDx = tol;
        let snapX = null;
        for (const tx of interaction.snapTargets.v) {
          const d = Math.abs(nx - tx);
          if (d < bestDx) {
            bestDx = d;
            snapX = tx;
          }
        }
        if (snapX !== null) {
          nx = snapX;
          snapGuides.push({ type: "v", pos: snapX });
        }

        let bestDy = tol;
        let snapY = null;
        for (const ty of interaction.snapTargets.h) {
          const d = Math.abs(ny - ty);
          if (d < bestDy) {
            bestDy = d;
            snapY = ty;
          }
        }
        if (snapY !== null) {
          ny = snapY;
          snapGuides.push({ type: "h", pos: snapY });
        }
      }

      const clamped = clampToPasteboard(el, nx, ny);
      el.cx = Math.round(clamped.cx * 2) / 2;
      el.cy = Math.round(clamped.cy * 2) / 2;
      showHud(`X ${toMm(el.cx)} · Y ${toMm(el.cy)} mm`, el.cx, el.cy - el.h / 2);
      renderCanvasOnly();
      syncTransformInputsOnly(el);
    } else if (interaction.mode === "rotate") {
      const curAngle = Math.atan2(pt.y - interaction.orig.cy, pt.x - interaction.orig.cx);
      let deg = interaction.orig.rotation + ((curAngle - interaction.startAngle) * 180) / Math.PI;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;

      if (event.shiftKey) {
        deg = Math.round(deg / 15) * 15;
      } else {
        const snapAngles = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
        for (const a of snapAngles) {
          if (Math.abs(deg - a) <= 4) {
            deg = a;
            break;
          }
        }
      }
      el.rotation = Math.round(deg);
      interaction.changed = true;
      showHud(`${el.rotation}°`, el.cx, el.cy - el.h / 2 - 12);
      renderCanvasOnly();
      syncTransformInputsOnly(el);
    } else if (interaction.mode === "resize") {
      const { orig, handle, anchor } = interaction;
      const localPt = M1Renderer.worldToLocal(orig, pt.x, pt.y);
      const isCorner = ["nw", "ne", "se", "sw"].includes(handle);
      const signX = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
      const signY = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

      let newW = orig.w;
      let newH = orig.h;

      if (signX !== 0) {
        newW = Math.max(16, (localPt.x - anchor.lx) * signX);
      }
      if (signY !== 0) {
        newH = Math.max(12, (localPt.y - anchor.ly) * signY);
      }

      if (isCorner) {
        const shouldLockRatio =
          el.type === "text" ||
          (el.type === "image" && (el.lockAspect !== false) !== event.shiftKey) ||
          (el.type === "doodle" && !event.shiftKey) ||
          (el.type === "shape" && event.shiftKey);

        if (shouldLockRatio && orig.w > 0 && orig.h > 0) {
          const scaleX = newW / orig.w;
          const scaleY = newH / orig.h;
          const scale = Math.max(0.2, Math.abs(scaleX - 1) > Math.abs(scaleY - 1) ? scaleX : scaleY);
          newW = Math.max(16, orig.w * scale);
          newH = Math.max(12, orig.h * scale);

          if (el.type === "text") {
            el.fontSize = M1Templates.clamp(Math.round(orig.fontSize * scale), 8, 140);
            el.autoFit = false;
          }
        }
      }

      const localCenterX = signX !== 0 ? anchor.lx + (signX * newW) / 2 : 0;
      const localCenterY = signY !== 0 ? anchor.ly + (signY * newH) / 2 : 0;
      const newWorldCenter = M1Renderer.localToWorld(orig, localCenterX, localCenterY);

      el.w = Math.round(newW * 2) / 2;
      el.h = Math.round(newH * 2) / 2;
      el.cx = Math.round(newWorldCenter.x * 2) / 2;
      el.cy = Math.round(newWorldCenter.y * 2) / 2;
      interaction.changed = true;

      const hudMsg =
        el.type === "text"
          ? `${toMm(el.w)}×${toMm(el.h)} mm · ${el.fontSize}px`
          : `${toMm(el.w)}×${toMm(el.h)} mm`;
      showHud(hudMsg, el.cx, el.cy - el.h / 2);
      renderCanvasOnly();
      syncInspector();
    }
  });

  function endInteraction(event) {
    if (event?.pointerType === "touch") {
      activeTouchPointers.delete(event.pointerId);
      if (pinchState) {
        if (activeTouchPointers.size < 2) {
          pinchState = null;
        }
        return;
      }
      if (panState && panState.pointerId === event.pointerId) {
        const wasTap = !panState.moved;
        panState = null;
        if (wasTap && event.type === "pointerup") {
          selectedId = null;
          syncInspector();
          syncLayersList();
          syncCellInputsSelection();
          renderOverlayAndHandles();
        }
        return;
      }
    }

    if (drawSession.active && drawSession.activeStroke) {
      finishActiveDrawStroke();
      return;
    }
    if (!interaction) return;
    const finished = interaction;
    const didChange = finished.moved || finished.changed;
    const beforeDoc = finished.beforeDoc;
    interaction = null;
    snapGuides = [];
    hideHud();
    if (didChange) {
      pushUndoSnapshot(beforeDoc);
      M1Templates.saveLastDoc(doc);
      syncInspector();
      syncLayersList();
    } else if (
      event?.type === "pointerup" &&
      finished.mode === "move" &&
      finished.pointerType === "touch"
    ) {
      // Touch double-tap detection (since preventDefault suppresses native dblclick on Android Chrome)
      const now = performance.now();
      const nearPrev = Math.hypot(event.clientX - lastTouchTap.x, event.clientY - lastTouchTap.y) < 28;
      if (lastTouchTap.elId === finished.elId && now - lastTouchTap.time <= 360 && nearPrev) {
        lastTouchTap = { time: 0, elId: null, x: 0, y: 0 };
        const hit = doc.elements.find((e) => e.id === finished.elId);
        if (hit?.type === "text") {
          if (isMobileLayout()) {
            openMobileTextEditor();
          } else {
            openInlineEditor(hit);
          }
        } else if (hit?.type === "image") {
          triggerImagePick(hit.id);
        }
      } else {
        lastTouchTap = { time: now, elId: finished.elId, x: event.clientX, y: event.clientY };
      }
    }
    renderOverlayAndHandles();
  }

  viewport.addEventListener("pointerup", endInteraction);
  viewport.addEventListener("pointercancel", endInteraction);
  viewport.addEventListener("pointerleave", () => {
    if (!interaction && hoveredId !== null) {
      hoveredId = null;
      viewport.style.cursor = "default";
      renderOverlayAndHandles();
    }
  });

  // Double-click text to edit inline, or double-click image to replace in-place
  viewport.addEventListener("dblclick", (event) => {
    if (drawSession.active) return;
    if (isClickOnViewportScrollbar(event)) return;
    const pt = pointerToDots(event);
    const hit = hitTestTopElement(pt.x, pt.y);
    if (!hit) return;
    if (hit.type === "text") {
      openInlineEditor(hit);
    } else if (hit.type === "image") {
      selectedId = hit.id;
      syncInspector();
      syncLayersList();
      renderOverlayAndHandles();
      triggerImagePick(hit.id);
    }
  });

  function openInlineEditor(el) {
    flushPendingHistory();
    inlineEditingId = el.id;
    inlineEditingBeforeDoc = M1Templates.cloneDoc(doc);
    inlineEditingOrigText = el.text || "";
    selectedId = el.id;
    const left = (el.cx - el.w / 2) * zoom;
    const top = (el.cy - el.h / 2) * zoom;
    const w = Math.max(88, el.w * zoom);
    const h = Math.max(36, el.h * zoom);

    inlineEditor.value = el.text;
    inlineEditor.style.left = `${left}px`;
    inlineEditor.style.top = `${top}px`;
    inlineEditor.style.width = `${w}px`;
    inlineEditor.style.height = `${h}px`;
    inlineEditor.style.fontSize = `${Math.max(12, Math.round(el.fontSize * zoom * 0.85))}px`;
    inlineEditor.style.fontWeight = String(el.fontWeight || 600);
    inlineEditor.style.textAlign = el.align || "center";
    inlineEditor.hidden = false;
    inlineEditor.focus();
    inlineEditor.select();
    renderOverlayAndHandles();
  }

  function autoGrowTextBox(el) {
    if (!el || el.type !== "text" || el.autoFit || el.cell) return;
    const needed = M1Renderer.measureTextElementHeight(el);
    if (needed > el.h) {
      el.h = needed;
    }
  }

  function closeInlineEditor(applyChanges) {
    if (!inlineEditingId) return;
    const el = doc.elements.find((e) => e.id === inlineEditingId);
    const nextVal = inlineEditor.value;
    const beforeDoc = inlineEditingBeforeDoc;
    const origText = inlineEditingOrigText;
    inlineEditingId = null;
    inlineEditingBeforeDoc = null;
    inlineEditingOrigText = "";
    inlineEditor.hidden = true;
    if (applyChanges && el && nextVal !== origText) {
      el.text = nextVal;
      autoGrowTextBox(el);
      if (beforeDoc) pushUndoSnapshot(beforeDoc);
      M1Templates.saveLastDoc(doc);
      syncAllUI();
    } else {
      renderCanvasOnly();
    }
  }

  inlineEditor.addEventListener("input", () => {
    const el = doc.elements.find((e) => e.id === inlineEditingId);
    if (!el) return;
    el.text = inlineEditor.value;
    autoGrowTextBox(el);
    renderCanvasOnly();
    if ($("prop-text")) $("prop-text").value = el.text;
    syncLayersList();
    syncCellInputsValues();
  });

  inlineEditor.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || ((event.metaKey || event.ctrlKey) && event.key === "Enter")) {
      event.preventDefault();
      closeInlineEditor(true);
    }
  });

  inlineEditor.addEventListener("blur", () => {
    closeInlineEditor(true);
  });

  // --- Paper Dimensions ---

  function applyPaperSize(newWidthMm, newHeightMm) {
    const prev = M1Templates.paperToDots(doc.paper);
    const next = M1Templates.paperToDots({ widthMm: newWidthMm, heightMm: newHeightMm });

    commitChange(() => {
      doc.paper = { widthMm: next.widthMm, heightMm: next.heightMm };
      if (doc.grid.enabled) {
        reflowGridElements(doc);
      }
      const sx = next.widthDots / prev.widthDots;
      const sy = next.heightDots / prev.heightDots;
      for (const el of doc.elements) {
        if (el.cell && doc.grid.enabled) continue;
        el.cx = M1Templates.clamp(Math.round(el.cx * sx), 12, next.widthDots - 12);
        el.cy = M1Templates.clamp(Math.round(el.cy * sy), 12, next.heightDots - 12);
      }
    });
  }

  widthSelect.addEventListener("change", () => {
    applyPaperSize(Number(widthSelect.value), Number(heightInput.value));
  });

  heightInput.addEventListener("change", () => {
    if (!heightInput.checkValidity()) {
      renderCanvasOnly();
      return;
    }
    applyPaperSize(Number(widthSelect.value), Number(heightInput.value));
  });

  document.querySelectorAll("[data-paper]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [w, h] = btn.dataset.paper.split("x").map(Number);
      widthSelect.value = String(w);
      heightInput.value = String(h);
      applyPaperSize(w, h);
    });
  });

  // --- Stickers & Emoji Picker ---

  function renderStickerGrid() {
    const grid = $("sticker-grid");
    const spec = STICKER_CATEGORIES[activeStickerCategory] || STICKER_CATEGORIES.emoji;
    grid.innerHTML = "";
    for (const sym of spec.items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sticker-btn";
      if (spec.isEmoji) btn.classList.add("is-emoji");
      btn.textContent = sym;
      btn.title = spec.isEmoji ? `添加 ${sym} 图片贴纸（可调算法与曲线）` : `添加 ${sym}`;
      btn.addEventListener("click", () => {
        if (drawSession.active) exitDrawMode();
        const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
        const step = stickerCascadeStep % 5;
        stickerCascadeStep++;
        const offsetX = (step - 2) * 14;
        const offsetY = ((step % 3) - 1) * 10;

        // Color Emoji -> real transparent image element with full 14-algo / curve / frame inspector
        if (spec.isEmoji && typeof M1Renderer.rasterizeEmojiToImage === "function") {
          const raster = M1Renderer.rasterizeEmojiToImage(sym, 256);
          if (raster && raster.dataUrl) {
            const nw = raster.width || 256;
            const nh = raster.height || 256;
            const targetMax = M1Templates.clamp(Math.round(Math.min(widthDots, heightDots) * 0.34), 64, 86);
            const scale = targetMax / Math.max(nw, nh);
            const w = Math.max(24, Math.round(nw * scale));
            const h = Math.max(24, Math.round(nh * scale));
            const imgEl = M1Templates.createImageElement({
              dataUrl: raster.dataUrl,
              naturalWidth: nw,
              naturalHeight: nh,
              cx: M1Templates.clamp(Math.round(widthDots / 2 + offsetX), 24, widthDots - 24),
              cy: M1Templates.clamp(Math.round(heightDots / 2 + offsetY), 24, heightDots - 24),
              w,
              h,
              mode: "lineartAtkinson",
              sharpen: true,
              frame: "none",
              isEmojiSticker: true,
              labelName: `${sym} 表情`,
            });
            commitChange(() => {
              doc.elements.push(imgEl);
              selectedId = imgEl.id;
            });
            return;
          }
        }

        const size = spec.isEmoji ? 44 : 34;
        const box = spec.isEmoji ? 60 : 48;
        addTextElement(sym, {
          cx: M1Templates.clamp(Math.round(widthDots / 2 + offsetX), 20, widthDots - 20),
          cy: M1Templates.clamp(Math.round(heightDots / 2 + offsetY), 20, heightDots - 20),
          w: box,
          h: box,
          fontSize: size,
          shade: 100,
          tone: "black",
          dither: "atkinson",
          padding: 2,
        });
      });
      grid.appendChild(btn);
    }
  }

  document.querySelectorAll("#sticker-tabs button[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeStickerCategory = btn.dataset.cat;
      document.querySelectorAll("#sticker-tabs button[data-cat]").forEach((b) => {
        const active = b.dataset.cat === activeStickerCategory;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      renderStickerGrid();
    });
  });

  // --- Cut-Grid & Cell Management ---

  function getCellElement(row, col) {
    return doc.elements.find((e) => e.type === "text" && e.cell && e.cell.row === row && e.cell.col === col) || null;
  }

  function getOrderedCellElements() {
    if (!doc.grid.enabled) return [];
    const list = [];
    for (let r = 0; r < doc.grid.rows; r++) {
      for (let c = 0; c < doc.grid.cols; c++) {
        list.push({ row: r, col: c, el: getCellElement(r, c) });
      }
    }
    return list;
  }

  function reflowGridElements(targetDoc) {
    const { widthDots, heightDots } = M1Templates.paperToDots(targetDoc.paper);
    const geom = M1Templates.computeGridGeometry(widthDots, heightDots, targetDoc.grid);
    const pad = Math.min(8, Math.max(3, Math.floor(Math.min(geom.cellW, geom.cellH) * 0.08)));

    for (const cell of geom.cells) {
      const el = targetDoc.elements.find(
        (item) => item.type === "text" && item.cell && item.cell.row === cell.row && item.cell.col === cell.col
      );
      if (el) {
        el.cx = cell.cx;
        el.cy = cell.cy;
        el.w = Math.max(16, cell.w - pad * 2);
        el.h = Math.max(16, cell.h - pad * 2);
      }
    }
  }

  function applyGridLayout(rows, cols) {
    if (rows === 0 || cols === 0) {
      commitChange(() => {
        doc.grid.enabled = false;
        for (const el of doc.elements) {
          if (el.cell) el.cell = null;
        }
      });
      return;
    }

    commitChange(() => {
      const wasGrid = Boolean(doc.grid.enabled);
      const existingCellEls = doc.elements
        .filter((e) => e.type === "text" && e.cell)
        .sort((a, b) => a.cell.row * 100 + a.cell.col - (b.cell.row * 100 + b.cell.col));
      const freeEls = doc.elements.filter((e) => !e.cell);

      let existingTexts = existingCellEls.map((e) => e.text);
      let keepFreeEls = wasGrid ? freeEls : [];
      if (!wasGrid && existingTexts.length === 0) {
        const textEls = freeEls.filter((e) => e.type === "text" && e.text.trim());
        if (textEls.length === 1) {
          const lines = textEls[0].text
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
          if (lines.length > 1) existingTexts = lines;
        }
      }

      doc.grid.enabled = true;
      doc.grid.rows = M1Templates.clamp(Math.round(rows), 1, 6);
      doc.grid.cols = M1Templates.clamp(Math.round(cols), 1, 6);

      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const newCells = M1Templates.buildGridCells(widthDots, heightDots, doc.grid, existingTexts);
      doc.elements = [...newCells, ...keepFreeEls];
      selectedId = newCells[0]?.id || null;
    });
  }

  function renderQuickGridChips() {
    const container = $("quick-grid-chips");
    container.innerHTML = "";
    for (const item of M1Templates.QUICK_GRIDS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = item.label;
      const isActive =
        item.rows === 0
          ? !doc.grid.enabled
          : doc.grid.enabled && doc.grid.rows === item.rows && doc.grid.cols === item.cols;
      if (isActive) btn.classList.add("is-active");
      btn.addEventListener("click", () => applyGridLayout(item.rows, item.cols));
      container.appendChild(btn);
    }
  }

  function renderGridPanel() {
    renderQuickGridChips();
    $("grid-enabled").checked = doc.grid.enabled;
    $("grid-rows").value = String(doc.grid.rows);
    $("grid-cols").value = String(doc.grid.cols);
    $("grid-line-style").value = doc.grid.lineStyle;
    $("grid-line-tone").value = doc.grid.lineTone || "black";
    $("grid-line-width").value = String(doc.grid.lineWidth);
    $("grid-margin").value = String(doc.grid.marginMm);
    $("grid-gap").value = String(doc.grid.gapMm);
    $("grid-outer-border").checked = Boolean(doc.grid.outerBorder);

    const gridMeta = $("grid-meta");
    const styleControls = $("grid-style-controls");
    const cellSection = $("cell-editor-section");

    if (doc.grid.enabled) {
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
      gridMeta.textContent = `${geom.cells.length} 格 · 每格 ${geom.cellWMm.toFixed(1)}×${geom.cellHMm.toFixed(1)} mm`;
      gridMeta.hidden = false;
      styleControls.hidden = false;
      cellSection.hidden = false;
      renderCellInputsGrid();
    } else {
      gridMeta.hidden = true;
      styleControls.hidden = true;
      cellSection.hidden = true;
    }
  }

  function renderCellInputsGrid() {
    const gridEl = $("cell-inputs-grid");
    gridEl.innerHTML = "";
    const cols = doc.grid.cols;
    gridEl.style.gridTemplateColumns = `repeat(${Math.min(cols, 4)}, minmax(0, 1fr))`;

    const ordered = getOrderedCellElements();
    ordered.forEach(({ row, col, el }, idx) => {
      const wrap = document.createElement("div");
      wrap.className = "cell-input-wrap";
      if (el && el.id === selectedId) wrap.classList.add("is-selected");
      wrap.dataset.cellIdx = String(idx);

      const tag = document.createElement("span");
      tag.className = "cell-idx-tag";
      tag.textContent = String(idx + 1);

      const input = document.createElement("input");
      input.type = "text";
      input.value = el ? el.text.replace(/\n/g, " | ") : "";
      input.placeholder = `格 ${idx + 1}`;
      input.dataset.row = String(row);
      input.dataset.col = String(col);

      input.addEventListener("focus", () => {
        const target = getCellElement(row, col);
        if (target && selectedId !== target.id) {
          selectedId = target.id;
          syncInspector();
          syncLayersList();
          syncCellInputsSelection();
          renderOverlayAndHandles();
        }
      });

      input.addEventListener("input", () => {
        const val = input.value.replace(/\s*\|\s*/g, "\n");
        mutateSoft(() => {
          let target = getCellElement(row, col);
          if (!target) {
            const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
            const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
            const cell = geom.cells.find((c) => c.row === row && c.col === col);
            target = M1Templates.createTextElement({
              text: val,
              cx: cell.cx,
              cy: cell.cy,
              w: Math.max(16, cell.w - 8),
              h: Math.max(16, cell.h - 8),
              autoFit: true,
              cell: { row, col },
            });
            doc.elements.push(target);
            selectedId = target.id;
          } else {
            target.text = val;
          }
        });
        if ($("prop-text") && getSelected()?.cell?.row === row && getSelected()?.cell?.col === col) {
          $("prop-text").value = val;
        }
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const allInputs = Array.from(gridEl.querySelectorAll("input"));
          const next = allInputs[(idx + 1) % allInputs.length];
          next?.focus();
          next?.select();
        }
      });

      wrap.appendChild(tag);
      wrap.appendChild(input);
      gridEl.appendChild(wrap);
    });
  }

  function syncCellInputsSelection() {
    const sel = getSelected();
    document.querySelectorAll("#cell-inputs-grid .cell-input-wrap").forEach((wrap) => {
      const inp = wrap.querySelector("input");
      const match = sel?.cell && Number(inp.dataset.row) === sel.cell.row && Number(inp.dataset.col) === sel.cell.col;
      wrap.classList.toggle("is-selected", Boolean(match));
    });
  }

  function syncCellInputsValues() {
    document.querySelectorAll("#cell-inputs-grid input").forEach((inp) => {
      if (document.activeElement === inp) return;
      const el = getCellElement(Number(inp.dataset.row), Number(inp.dataset.col));
      inp.value = el ? el.text.replace(/\n/g, " | ") : "";
    });
  }

  $("grid-enabled").addEventListener("change", (e) => {
    if (e.target.checked) {
      const r = Number($("grid-rows").value) || 2;
      const c = Number($("grid-cols").value) || 3;
      const hasCells = doc.elements.some((el) => el.cell);
      if (hasCells) {
        commitChange(() => {
          doc.grid.enabled = true;
          reflowGridElements(doc);
        });
      } else {
        applyGridLayout(r, c);
      }
    } else {
      commitChange(() => {
        doc.grid.enabled = false;
      });
    }
  });

  $("apply-custom-grid").addEventListener("click", () => {
    const r = M1Templates.clamp(Math.round(Number($("grid-rows").value) || 2), 1, 6);
    const c = M1Templates.clamp(Math.round(Number($("grid-cols").value) || 2), 1, 6);
    applyGridLayout(r, c);
  });

  $("grid-line-style").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineStyle = e.target.value;
    });
  });

  $("grid-line-tone").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineTone = e.target.value;
    });
  });

  $("grid-line-width").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.lineWidth = Number(e.target.value) || 1;
    });
  });

  $("grid-margin").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.marginMm = M1Templates.clamp(Number(e.target.value) || 0, 0, 8);
      reflowGridElements(doc);
    });
  });

  $("grid-gap").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.gapMm = M1Templates.clamp(Number(e.target.value) || 0, 0, 5);
      reflowGridElements(doc);
    });
  });

  $("grid-outer-border").addEventListener("change", (e) => {
    commitChange(() => {
      doc.grid.outerBorder = e.target.checked;
    });
  });

  $("btn-sync-first").addEventListener("click", () => {
    const ordered = getOrderedCellElements();
    const first = ordered[0]?.el;
    if (!first) return;
    commitChange(() => {
      for (const item of ordered.slice(1)) {
        if (!item.el) continue;
        item.el.text = first.text;
        item.el.fontFamily = first.fontFamily;
        item.el.fontSize = first.fontSize;
        item.el.fontWeight = first.fontWeight;
        item.el.italic = first.italic;
        item.el.underline = first.underline;
        item.el.vertical = first.vertical;
        item.el.tone = first.tone;
        item.el.shade = first.shade;
        item.el.dither = first.dither;
        item.el.bgTone = first.bgTone;
        item.el.invert = first.invert;
        item.el.border = first.border;
        item.el.align = first.align;
        item.el.rotation = first.rotation;
        item.el.skewX = first.skewX;
        item.el.skewY = first.skewY;
        item.el.autoFit = first.autoFit;
      }
    });
  });

  $("btn-reset-cells").addEventListener("click", () => {
    commitChange(() => {
      reflowGridElements(doc);
      for (const el of doc.elements) {
        if (el.cell) {
          el.rotation = 0;
          el.skewX = 0;
          el.skewY = 0;
          el.autoFit = true;
        }
      }
    });
  });

  $("btn-clear-cells").addEventListener("click", () => {
    commitChange(() => {
      for (const el of doc.elements) {
        if (el.cell) el.text = "";
      }
    });
  });

  // Batch Fill Modal
  const modalBatch = $("modal-batch");
  const batchTextarea = $("batch-textarea");
  const batchCount = $("batch-count");

  function updateBatchCount() {
    const total = doc.grid.rows * doc.grid.cols;
    const lines = batchTextarea.value.split("\n");
    const filled = lines.filter((l) => l.length > 0).length;
    batchCount.textContent = `${filled} / ${total} 格`;
  }

  $("btn-batch-fill").addEventListener("click", () => {
    const ordered = getOrderedCellElements();
    batchTextarea.value = ordered.map((item) => (item.el ? item.el.text.replace(/\n/g, "|") : "")).join("\n");
    updateBatchCount();
    modalBatch.showModal();
    batchTextarea.focus();
  });

  batchTextarea.addEventListener("input", updateBatchCount);

  $("batch-gen-numbers").addEventListener("click", () => {
    const total = doc.grid.rows * doc.grid.cols;
    batchTextarea.value = Array.from({ length: total }, (_, i) => String(i + 1)).join("\n");
    updateBatchCount();
  });

  $("batch-gen-letters").addEventListener("click", () => {
    const total = doc.grid.rows * doc.grid.cols;
    batchTextarea.value = Array.from({ length: total }, (_, i) => String.fromCharCode(65 + (i % 26))).join("\n");
    updateBatchCount();
  });

  $("batch-confirm").addEventListener("click", () => {
    const lines = batchTextarea.value.split("\n");
    const ordered = getOrderedCellElements();
    commitChange(() => {
      ordered.forEach((item, idx) => {
        if (item.el) {
          item.el.text = (lines[idx] ?? "").replace(/\|/g, "\n").trim();
        }
      });
    });
    modalBatch.close();
  });

  // --- Creative, Label & Custom Templates ---

  function renderVisualTemplateGrid(container, templates) {
    container.innerHTML = "";
    for (const tpl of templates) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "tpl-tile";
      tile.title = tpl.name;
      const thumbSvg = TEMPLATE_THUMBS[tpl.thumb] || TEMPLATE_THUMBS.blank;
      tile.innerHTML = `
        <div class="tpl-thumb">${thumbSvg}</div>
        <span class="tpl-tile-name">${escapeHtml(tpl.name)}</span>
      `;
      tile.addEventListener("click", () => {
        if (drawSession.active) exitDrawMode();
        commitChange(() => {
          const prevConc = doc.concentration ?? 75;
          doc = tpl.build(doc.paper.widthMm, doc.paper.heightMm);
          doc.concentration = prevConc;
          selectedId = doc.elements[0]?.id || null;
        });
      });
      container.appendChild(tile);
    }
  }

  function renderTemplatesLists() {
    renderVisualTemplateGrid($("creative-templates-list"), M1Templates.CREATIVE_TEMPLATES);
    renderVisualTemplateGrid($("label-templates-list"), M1Templates.LABEL_TEMPLATES);

    // Custom templates
    const customList = $("custom-templates-list");
    customList.innerHTML = "";
    if (!customTemplates.length) {
      const note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = "暂无保存模板";
      customList.appendChild(note);
      return;
    }

    for (const entry of customTemplates) {
      const row = document.createElement("div");
      row.className = "tpl-card";
      const paperStr = `${entry.doc.paper.widthMm}×${entry.doc.paper.heightMm}`;

      const main = document.createElement("div");
      main.className = "tpl-card-main";
      main.innerHTML = `
        <div class="tpl-card-title">
          <span>${escapeHtml(entry.name)}</span>
          <span class="tpl-tag">${paperStr}</span>
        </div>
      `;
      main.addEventListener("click", () => {
        commitChange(() => {
          doc = M1Templates.cloneDoc(entry.doc);
          selectedId = doc.elements[0]?.id || null;
        });
      });

      const actions = document.createElement("div");
      actions.className = "tpl-card-actions";

      const expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.className = "layer-mini-btn";
      expBtn.title = "导出 JSON";
      expBtn.innerHTML = SVG_ICONS.download;
      expBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        downloadJson(entry.doc, entry.name);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "layer-mini-btn";
      delBtn.title = "删除模板";
      delBtn.innerHTML = SVG_ICONS.del;
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        customTemplates = customTemplates.filter((t) => t.id !== entry.id);
        M1Templates.saveCustomTemplates(customTemplates);
        renderTemplatesLists();
      });

      actions.appendChild(expBtn);
      actions.appendChild(delBtn);
      row.appendChild(main);
      row.appendChild(actions);
      customList.appendChild(row);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function downloadJson(docObj, filenameBase) {
    const safeName = (filenameBase || "TPrint-template").replace(/[\\/:*?"<>|]+/g, "_");
    const blob = new Blob([JSON.stringify(docObj, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("btn-save-template").addEventListener("click", () => {
    const suggested = doc.grid.enabled
      ? `${doc.grid.rows}×${doc.grid.cols} 分格 (${doc.paper.widthMm}×${doc.paper.heightMm})`
      : `${doc.name || "我的模板"} (${doc.paper.widthMm}×${doc.paper.heightMm})`;
    const name = window.prompt("模板名称：", suggested);
    if (!name || !name.trim()) return;
    const savedDoc = M1Templates.cloneDoc(doc);
    savedDoc.name = name.trim();
    customTemplates.unshift({
      id: M1Templates.makeId("tpl"),
      name: name.trim(),
      savedAt: Date.now(),
      doc: savedDoc,
    });
    const ok = M1Templates.saveCustomTemplates(customTemplates);
    renderTemplatesLists();
    if (!ok) {
      report("存储空间不足，请导出 JSON", "error");
    }
  });

  $("btn-export-template").addEventListener("click", () => {
    downloadJson(doc, doc.name || `TPrint-${doc.paper.widthMm}x${doc.paper.heightMm}`);
  });

  // JSON Import / Edit Modal
  const modalJson = $("modal-json");
  const jsonTextarea = $("json-textarea");
  const jsonError = $("json-error");

  $("btn-import-template").addEventListener("click", () => {
    jsonError.hidden = true;
    jsonTextarea.value = JSON.stringify(doc, null, 2);
    modalJson.showModal();
  });

  $("json-pick-file").addEventListener("click", () => {
    fileTemplateInput.value = "";
    fileTemplateInput.click();
  });

  fileTemplateInput.addEventListener("change", async () => {
    const f = fileTemplateInput.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      jsonTextarea.value = text;
      jsonError.hidden = true;
    } catch {
      jsonError.textContent = "无法读取文件";
      jsonError.hidden = false;
    }
  });

  $("json-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(jsonTextarea.value);
      $("json-copy").textContent = "已复制";
      setTimeout(() => {
        $("json-copy").textContent = "复制";
      }, 1200);
    } catch {
      jsonTextarea.select();
    }
  });

  function importTemplateFromJsonText(text, saveToLibrary = true) {
    const parsed = JSON.parse(text);
    const clean = M1Templates.sanitizeDoc(parsed, doc.paper);
    commitChange(() => {
      doc = clean;
      selectedId = doc.elements[0]?.id || null;
    });
    if (saveToLibrary) {
      customTemplates.unshift({
        id: M1Templates.makeId("tpl"),
        name: clean.name,
        savedAt: Date.now(),
        doc: M1Templates.cloneDoc(clean),
      });
      M1Templates.saveCustomTemplates(customTemplates);
      renderTemplatesLists();
    }
  }

  $("json-apply").addEventListener("click", () => {
    try {
      importTemplateFromJsonText(jsonTextarea.value, true);
      jsonError.hidden = true;
      modalJson.close();
    } catch (err) {
      jsonError.textContent = `解析失败：${err.message}`;
      jsonError.hidden = false;
    }
  });

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.closeModal;
      $(id)?.close();
    });
  });

  // --- Add Elements & Layers ---

  function addTextElement(initialText = "新文字", extra = {}) {
    if (drawSession.active) exitDrawMode();
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const el = M1Templates.createTextElement({
      text: initialText,
      cx: Math.round(widthDots / 2),
      cy: Math.round(heightDots / 2),
      w: Math.min(180, Math.round(widthDots * 0.65)),
      h: 44,
      fontSize: 24,
      ...extra,
    });
    autoGrowTextBox(el);
    commitChange(() => {
      doc.elements.push(el);
      selectedId = el.id;
    });
  }

  function addShapeElement(shapeType) {
    if (drawSession.active) exitDrawMode();
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const isLine = shapeType === "line" || shapeType === "dashedLine";
    const isBubble = shapeType === "thoughtBubble" || shapeType === "speechBubble" || shapeType === "cloudBubble";
    const el = M1Templates.createShapeElement({
      shape: shapeType,
      cx: Math.round(widthDots / 2),
      cy: Math.round(heightDots / 2),
      w: Math.round(widthDots * (isBubble ? 0.58 : 0.72)),
      h: isLine ? 12 : Math.round(heightDots * (isBubble ? 0.48 : 0.45)),
      strokeWidth: isBubble ? 2.5 : 2,
      borderRadius: shapeType === "roundRect" ? 8 : 0,
      flipX: false,
    });
    commitChange(() => {
      doc.elements.push(el);
      selectedId = el.id;
    });
  }

  // --- Online WebP Asset Library & 3-Part Editable Meme Kits ---

  function cropDataUrlToAspect(dataUrl, cropAspectRatio) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error("图片解码失败"));
      img.onload = () => {
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (cropAspectRatio && Number.isFinite(cropAspectRatio) && cropAspectRatio > 0.1 && cropAspectRatio < 10) {
          const srcRatio = sw / sh;
          if (Math.abs(srcRatio / cropAspectRatio - 1) > 0.04) {
            if (srcRatio > cropAspectRatio) {
              const targetSw = sh * cropAspectRatio;
              sx = (sw - targetSw) / 2;
              sw = targetSw;
            } else {
              const targetSh = sw / cropAspectRatio;
              sy = (sh - targetSh) * 0.38;
              sh = targetSh;
            }
          }
        }
        const maxDim = 640;
        let tw = Math.round(sw);
        let th = Math.round(sh);
        if (tw > maxDim || th > maxDim) {
          const ratio = Math.min(maxDim / tw, maxDim / th);
          tw = Math.max(1, Math.round(tw * ratio));
          th = Math.max(1, Math.round(th * ratio));
        }
        const off = document.createElement("canvas");
        off.width = tw;
        off.height = th;
        const octx = off.getContext("2d");
        octx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
        const croppedUrl = off.toDataURL("image/png");
        const readyImg = new Image();
        readyImg.onload = () => {
          M1Renderer.registerImage(croppedUrl, readyImg);
          resolve({ dataUrl: croppedUrl, width: tw, height: th });
        };
        readyImg.src = croppedUrl;
      };
      img.src = dataUrl;
    });
  }

  function syncLibraryReplaceButtons() {
    const sel = getSelected();
    const canReplace = Boolean(sel && sel.type === "image");
    document.querySelectorAll("#lib-grid .lib-act-replace").forEach((btn) => {
      btn.hidden = !canReplace;
    });
  }

  async function handleLibraryInsert(item, mode) {
    if (!item || typeof M1Library === "undefined" || libraryBusyId) return;
    if (drawSession.active) exitDrawMode();
    libraryBusyId = item.id;
    try {
      const imgAsset = await M1Library.loadAssetImage(item);
      if (!imgAsset || !imgAsset.dataUrl) {
        throw new Error("素材加载失败");
      }

      if (mode === "meme" && typeof M1Library.buildMemeElements === "function") {
        const created = M1Library.buildMemeElements(item, doc.paper, imgAsset);
        if (Array.isArray(created) && created.length > 0) {
          for (const el of created) {
            if (el.type === "image" && !el.labelName) {
              el.labelName = item.name;
            }
          }
          const preferredSel =
            created.find((e) => e.type === "text") ||
            created.find((e) => e.type === "shape") ||
            created[created.length - 1];
          commitChange(() => {
            for (const el of created) {
              doc.elements.push(el);
            }
            selectedId = preferredSel.id;
          });
          return;
        }
      }

      if (mode === "replace") {
        const sel = getSelected();
        if (sel && sel.type === "image") {
          let finalAsset = imgAsset;
          if (sel.frame && sel.frame !== "none") {
            const layout = M1Renderer.computeFrameLayout(sel.frame, sel.w, sel.h);
            if (layout?.photoRect?.w > 0 && layout?.photoRect?.h > 0) {
              finalAsset = await cropDataUrlToAspect(imgAsset.dataUrl, layout.photoRect.w / layout.photoRect.h);
            }
          }
          commitChange(() => {
            const target = doc.elements.find((e) => e.id === sel.id && e.type === "image");
            if (!target) return;
            target.dataUrl = finalAsset.dataUrl;
            target.naturalWidth = finalAsset.width;
            target.naturalHeight = finalAsset.height;
            target.labelName = item.name;
            delete target.isEmojiSticker;
            if (!target.frame || target.frame === "none") {
              if (target.lockAspect !== false && finalAsset.width > 0 && finalAsset.height > 0) {
                const scaleFit = Math.min(target.w / finalAsset.width, target.h / finalAsset.height);
                target.w = Math.max(16, Math.round(finalAsset.width * scaleFit));
                target.h = Math.max(16, Math.round(finalAsset.height * scaleFit));
              }
            }
            selectedId = target.id;
          });
          return;
        }
      }

      // Default: insert clean transparent chibi head as editable image element
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const nw = imgAsset.width || item.width || 256;
      const nh = imgAsset.height || item.height || 256;
      const maxBox = Math.min(widthDots * 0.62, heightDots * 0.68);
      const scale = Math.min(maxBox / nw, maxBox / nh, 1);
      const w = Math.max(32, Math.round(nw * scale));
      const h = Math.max(32, Math.round(nh * scale));
      const imgEl = M1Templates.createImageElement({
        dataUrl: imgAsset.dataUrl,
        naturalWidth: nw,
        naturalHeight: nh,
        cx: Math.round(widthDots / 2),
        cy: Math.round(heightDots / 2),
        w,
        h,
        mode: item.defaultMode || "lineartAtkinson",
        sharpen: true,
        frame: "none",
        labelName: item.name,
      });
      commitChange(() => {
        doc.elements.push(imgEl);
        selectedId = imgEl.id;
      });
    } catch (err) {
      report(`素材加载失败：${err.message}`, "error");
    } finally {
      libraryBusyId = null;
    }
  }

  function renderLibraryFilters() {
    const wrap = $("lib-filters");
    if (!wrap) return;
    wrap.innerHTML = "";
    const categories = libraryManifest?.categories || [{ id: "all", label: "全部" }];
    for (const cat of categories) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.dataset.libCat = cat.id;
      btn.setAttribute("role", "tab");
      const active = cat.id === activeLibraryCategory;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      btn.textContent = cat.label;
      btn.addEventListener("click", () => {
        activeLibraryCategory = cat.id;
        renderLibraryFilters();
        renderLibraryGrid();
      });
      wrap.appendChild(btn);
    }
  }

  function renderLibraryGrid() {
    const grid = $("lib-grid");
    const countEl = $("lib-count");
    if (!grid) return;
    grid.innerHTML = "";
    const allItems = libraryManifest?.items || [];
    const items =
      activeLibraryCategory === "all"
        ? allItems
        : allItems.filter((it) => it.category === activeLibraryCategory);

    if (countEl) countEl.textContent = `${items.length} 项`;
    if (!items.length) {
      const note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = "暂无素材";
      grid.appendChild(note);
      return;
    }

    const canReplace = Boolean(getSelected()?.type === "image");
    for (const item of items) {
      const card = document.createElement("div");
      card.className = "lib-card";
      card.dataset.itemId = item.id;

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "lib-card-main";
      mainBtn.dataset.libAct = "insert";
      mainBtn.title = `插入 ${item.name} 透明贴纸`;
      mainBtn.innerHTML = `
        <div class="lib-thumb-box">
          <img src="${escapeHtml(item.file)}" alt="${escapeHtml(item.name)}" class="lib-thumb" loading="lazy">
        </div>
        <span class="lib-card-name">${escapeHtml(item.name)}</span>
      `;
      mainBtn.addEventListener("click", () => handleLibraryInsert(item, "insert"));

      const actions = document.createElement("div");
      actions.className = "lib-card-actions";

      if (item.meme) {
        const memeBtn = document.createElement("button");
        memeBtn.type = "button";
        memeBtn.className = "lib-act-btn lib-act-meme";
        memeBtn.dataset.libAct = "meme";
        memeBtn.title = `插入「${item.meme.text || "我是好模型"}」3 层可编辑表情包`;
        memeBtn.textContent = "+ 气泡";
        memeBtn.addEventListener("click", () => handleLibraryInsert(item, "meme"));
        actions.appendChild(memeBtn);
      }

      const replaceBtn = document.createElement("button");
      replaceBtn.type = "button";
      replaceBtn.className = "lib-act-btn lib-act-replace";
      replaceBtn.dataset.libAct = "replace";
      replaceBtn.title = "替换当前选中的图片";
      replaceBtn.textContent = "替换";
      replaceBtn.hidden = !canReplace;
      replaceBtn.addEventListener("click", () => handleLibraryInsert(item, "replace"));
      actions.appendChild(replaceBtn);

      card.appendChild(mainBtn);
      card.appendChild(actions);
      grid.appendChild(card);
    }
  }

  function initAssetLibrary() {
    if (typeof M1Library === "undefined") return;
    if (typeof M1Library.getCachedManifest === "function") {
      libraryManifest = M1Library.getCachedManifest();
      renderLibraryFilters();
      renderLibraryGrid();
    }
    if (typeof M1Library.getManifest === "function") {
      M1Library.getManifest()
        .then((manifest) => {
          if (manifest && Array.isArray(manifest.items)) {
            libraryManifest = manifest;
            renderLibraryFilters();
            renderLibraryGrid();
          }
        })
        .catch(() => {
          // Fallback manifest already rendered
        });
    }
  }

  document.querySelectorAll("#bubble-grid button[data-add-bubble]").forEach((btn) => {
    btn.addEventListener("click", () => {
      addShapeElement(btn.dataset.addBubble);
    });
  });

  function triggerImagePick(replaceId = null) {
    replacingImageId = replaceId;
    fileImageInput.value = "";
    fileImageInput.click();
  }

  function fileToResizedDataUrl(file, cropAspectRatio = null) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("不支持的图片格式"));
        img.onload = () => {
          const maxDim = 640;
          let sx = 0;
          let sy = 0;
          let sw = img.naturalWidth;
          let sh = img.naturalHeight;

          // When dropping/replacing inside a framed template slot, cleanly center-crop (cover)
          // to match the frame's inner photo window so portraits & landscapes never stretch.
          if (cropAspectRatio && Number.isFinite(cropAspectRatio) && cropAspectRatio > 0.1 && cropAspectRatio < 10) {
            const srcRatio = sw / sh;
            if (Math.abs(srcRatio / cropAspectRatio - 1) > 0.04) {
              if (srcRatio > cropAspectRatio) {
                const targetSw = sh * cropAspectRatio;
                sx = (sw - targetSw) / 2;
                sw = targetSw;
              } else {
                const targetSh = sw / cropAspectRatio;
                // Bias vertical crop slightly above center (38%) to keep faces framed cleanly
                sy = (sh - targetSh) * 0.38;
                sh = targetSh;
              }
            }
          }

          let tw = Math.round(sw);
          let th = Math.round(sh);
          if (tw > maxDim || th > maxDim) {
            const ratio = Math.min(maxDim / tw, maxDim / th);
            tw = Math.max(1, Math.round(tw * ratio));
            th = Math.max(1, Math.round(th * ratio));
          }
          const off = document.createElement("canvas");
          off.width = tw;
          off.height = th;
          const octx = off.getContext("2d");
          octx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
          const dataUrl = off.toDataURL("image/png");
          const readyImg = new Image();
          readyImg.onload = () => {
            M1Renderer.registerImage(dataUrl, readyImg);
            resolve({ dataUrl, width: tw, height: th });
          };
          readyImg.src = dataUrl;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function insertImageFile(file) {
    const replaceId = replacingImageId;
    replacingImageId = null;
    const replaceTarget = replaceId
      ? doc.elements.find((e) => e.id === replaceId && e.type === "image") || null
      : null;

    let slotAspect = null;
    if (replaceTarget && replaceTarget.frame && replaceTarget.frame !== "none") {
      const layout = M1Renderer.computeFrameLayout(replaceTarget.frame, replaceTarget.w, replaceTarget.h);
      if (layout?.photoRect?.w > 0 && layout?.photoRect?.h > 0) {
        slotAspect = layout.photoRect.w / layout.photoRect.h;
      }
    }

    try {
      const { dataUrl, width, height } = await fileToResizedDataUrl(file, slotAspect);
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      const maxW = widthDots - 20;
      const maxH = heightDots - 20;
      const ratio = Math.min(maxW / width, maxH / height, 1);
      const fitW = Math.max(24, Math.round(width * ratio));
      const fitH = Math.max(24, Math.round(height * ratio));

      let insertedId = null;
      commitChange(() => {
        if (replaceId) {
          const target = doc.elements.find((e) => e.id === replaceId && e.type === "image");
          if (target) {
            target.dataUrl = dataUrl;
            target.naturalWidth = width;
            target.naturalHeight = height;
            delete target.isEmojiSticker;
            delete target.labelName;
            // For framed slots, keep exact framed slot box (image already cover-cropped cleanly);
            // for unframed images, preserve visual bounding footprint cleanly without distortion.
            if (!target.frame || target.frame === "none") {
              if (target.lockAspect !== false && width > 0 && height > 0) {
                const scaleFit = Math.min(target.w / width, target.h / height);
                target.w = Math.max(16, Math.round(width * scaleFit));
                target.h = Math.max(16, Math.round(height * scaleFit));
              }
            }
            selectedId = target.id;
            insertedId = target.id;
            return;
          }
        }
        const imgEl = M1Templates.createImageElement({
          dataUrl,
          naturalWidth: width,
          naturalHeight: height,
          cx: Math.round(widthDots / 2),
          cy: Math.round(heightDots / 2),
          w: fitW,
          h: fitH,
          mode: "lineartAtkinson",
          sharpen: true,
        });
        doc.elements.push(imgEl);
        selectedId = imgEl.id;
        insertedId = imgEl.id;
      });
      if (insertedId && getAutoOpenCompare()) {
        openImageCompareModal(insertedId);
      }
    } catch (err) {
      report(`图片加载失败：${err.message}`, "error");
    }
  }

  fileImageInput.addEventListener("change", () => {
    const f = fileImageInput.files?.[0];
    if (f) insertImageFile(f);
  });

  document.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.add;
      if (kind === "draw") {
        if (drawSession.active) exitDrawMode();
        else enterDrawMode();
      } else if (kind === "text") {
        addTextElement();
      } else if (kind === "image") {
        if (drawSession.active) exitDrawMode();
        triggerImagePick(null);
      } else {
        addShapeElement(kind);
      }
    });
  });

  $("tb-add-text").addEventListener("click", () => addTextElement());
  $("tb-add-image").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    triggerImagePick(null);
  });
  $("empty-add-text").addEventListener("click", () => addTextElement());
  $("empty-add-image").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    triggerImagePick(null);
  });
  $("empty-clear-all").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    commitChange(() => {
      doc.elements = [];
      doc.grid.enabled = false;
      selectedId = null;
    });
  });

  document.querySelectorAll("[data-symbol]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sym = btn.dataset.symbol;
      const sel = getSelected();
      if (sel && sel.type === "text") {
        commitChange(() => {
          sel.text = sel.text ? `${sel.text} ${sym}` : sym;
          autoGrowTextBox(sel);
        });
      } else {
        addTextElement(sym, { w: 48, h: 48, fontSize: 32 });
      }
    });
  });

  function duplicateSelected() {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      const copy = JSON.parse(JSON.stringify(sel));
      copy.id = M1Templates.makeId(copy.type.slice(0, 3));
      copy.cell = null;
      copy.cx += 10;
      copy.cy += 10;
      doc.elements.push(copy);
      selectedId = copy.id;
    });
  }

  function deleteSelected() {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      doc.elements = doc.elements.filter((e) => e.id !== sel.id);
      selectedId = null;
    });
  }

  function alignSelected(mode) {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const bounds = M1Renderer.getWorldBounds(sel);
    const margin = 8;

    commitChange(() => {
      if (mode === "left") sel.cx += margin - bounds.minX;
      else if (mode === "right") sel.cx += widthDots - margin - bounds.maxX;
      else if (mode === "centerX") sel.cx = widthDots / 2;
      else if (mode === "top") sel.cy += margin - bounds.minY;
      else if (mode === "bottom") sel.cy += heightDots - margin - bounds.maxY;
      else if (mode === "centerY") sel.cy = heightDots / 2;
      sel.cx = Math.round(sel.cx * 2) / 2;
      sel.cy = Math.round(sel.cy * 2) / 2;
    });
  }

  $("tb-undo").addEventListener("click", undo);
  $("tb-redo").addEventListener("click", redo);
  $("tb-dup").addEventListener("click", duplicateSelected);
  $("tb-del").addEventListener("click", deleteSelected);

  document.querySelectorAll("[data-align]").forEach((btn) => {
    btn.addEventListener("click", () => alignSelected(btn.dataset.align));
  });

  // Layers list
  function syncLayersList() {
    const list = $("layers-list");
    $("layer-count").textContent = `${doc.elements.length} 项`;
    if (mobileDockLayersDot) {
      mobileDockLayersDot.hidden = !doc.elements.some((el) => isElementOffCanvas(el));
    }
    list.innerHTML = "";
    if (!doc.elements.length) {
      const note = document.createElement("p");
      note.className = "empty-note";
      note.textContent = "暂无图层";
      list.appendChild(note);
      return;
    }

    for (let i = doc.elements.length - 1; i >= 0; i--) {
      const el = doc.elements[i];
      const offCanvas = isElementOffCanvas(el);
      const item = document.createElement("div");
      item.className = "layer-item";
      if (el.id === selectedId) item.classList.add("is-selected");
      if (el.visible === false) item.classList.add("is-hidden");
      if (offCanvas) item.classList.add("is-offcanvas");

      const iconHtml =
        el.type === "text"
          ? SVG_ICONS.text
          : el.type === "image"
            ? SVG_ICONS.image
            : el.type === "doodle"
              ? SVG_ICONS.doodle
              : SVG_ICONS.shape;
      const label = getElementDisplayLabel(el);
      const offTagHtml = offCanvas ? '<span class="layer-offcanvas-tag">画布外</span>' : "";
      const bringBackBtnHtml = offCanvas
        ? `<button type="button" class="layer-mini-btn layer-bringback-btn" data-act="bringback" title="归位到画布中心">${SVG_ICONS.bringback}</button>`
        : "";

      item.innerHTML = `
        <span class="layer-type">${iconHtml}</span>
        <span class="layer-name">${escapeHtml(label)}</span>
        ${offTagHtml}
        <div class="layer-btns">
          ${bringBackBtnHtml}
          <button type="button" class="layer-mini-btn" data-act="up" title="上移">${SVG_ICONS.up}</button>
          <button type="button" class="layer-mini-btn" data-act="down" title="下移">${SVG_ICONS.down}</button>
          <button type="button" class="layer-mini-btn" data-act="vis" title="${el.visible === false ? "显示" : "隐藏"}">${el.visible === false ? SVG_ICONS.eyeOff : SVG_ICONS.eye}</button>
          <button type="button" class="layer-mini-btn" data-act="del" title="删除">${SVG_ICONS.del}</button>
        </div>
      `;

      item.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]")?.dataset.act;
        if (act === "bringback") {
          const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
          commitChange(() => {
            el.cx = Math.round(widthDots / 2);
            el.cy = Math.round(heightDots / 2);
            selectedId = el.id;
          });
          return;
        }
        if (act === "up" && i < doc.elements.length - 1) {
          commitChange(() => {
            [doc.elements[i], doc.elements[i + 1]] = [doc.elements[i + 1], doc.elements[i]];
          });
          return;
        }
        if (act === "down" && i > 0) {
          commitChange(() => {
            [doc.elements[i], doc.elements[i - 1]] = [doc.elements[i - 1], doc.elements[i]];
          });
          return;
        }
        if (act === "vis") {
          commitChange(() => {
            el.visible = el.visible === false ? true : false;
          });
          return;
        }
        if (act === "del") {
          commitChange(() => {
            doc.elements = doc.elements.filter((x) => x.id !== el.id);
            if (selectedId === el.id) selectedId = null;
          });
          return;
        }
        selectedId = el.id;
        syncInspector();
        syncLayersList();
        syncCellInputsSelection();
        renderOverlayAndHandles();
      });

      list.appendChild(item);
    }
  }

  // --- Interactive Tone Curve Editor Widget ---

  const curveCanvas = $("curve-canvas");
  const CURVE_PAD_X = 11;
  const CURVE_PAD_Y = 11;
  const MAX_CURVE_POINTS = 6;
  let curveDrag = null; // { elId, idx, beforeDoc, changed }
  let curveHoverIdx = -1;

  function curveMetrics() {
    const cssW = curveCanvas.clientWidth || 240;
    const cssH = curveCanvas.clientHeight || 124;
    const plotW = Math.max(40, cssW - CURVE_PAD_X * 2);
    const plotH = Math.max(40, cssH - CURVE_PAD_Y * 2);
    return { cssW, cssH, plotW, plotH };
  }

  function curveValToXY(valX, valY, m) {
    return {
      px: CURVE_PAD_X + (valX / 255) * m.plotW,
      py: CURVE_PAD_Y + (1 - valY / 255) * m.plotH,
    };
  }

  function curveXYToVal(px, py, m) {
    return {
      x: M1Templates.clamp(Math.round(((px - CURVE_PAD_X) / m.plotW) * 255), 0, 255),
      y: M1Templates.clamp(Math.round((1 - (py - CURVE_PAD_Y) / m.plotH) * 255), 0, 255),
    };
  }

  function ensureCurvePoints(el) {
    if (!Array.isArray(el.curvePoints) || el.curvePoints.length < 2) {
      el.curvePoints = M1Templates.defaultCurvePoints();
    }
    return el.curvePoints;
  }

  function curvesMatch(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i].x - b[i].x) > 1 || Math.abs(a[i].y - b[i].y) > 1) return false;
    }
    return true;
  }

  function syncCurvePresetsActive(el) {
    const pts = el ? ensureCurvePoints(el) : M1Templates.defaultCurvePoints();
    document.querySelectorAll("#curve-presets button[data-curve]").forEach((btn) => {
      const preset = M1Renderer.CURVE_PRESETS[btn.dataset.curve];
      btn.classList.toggle("is-active", Boolean(preset && curvesMatch(pts, preset.points)));
    });
  }

  function renderCurveWidget(el) {
    if (!curveCanvas || !el || el.type !== "image") return;
    const pts = ensureCurvePoints(el);
    const dpr = window.devicePixelRatio || 1;
    const m = curveMetrics();

    if (curveCanvas.width !== Math.round(m.cssW * dpr) || curveCanvas.height !== Math.round(m.cssH * dpr)) {
      curveCanvas.width = Math.round(m.cssW * dpr);
      curveCanvas.height = Math.round(m.cssH * dpr);
    }

    const ctx = curveCanvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, m.cssW, m.cssH);

    // 1. Subtle 4x4 studio grid
    ctx.strokeStyle = "rgba(27, 28, 34, 0.065)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = Math.round(CURVE_PAD_X + (m.plotW * i) / 4) + 0.5;
      const gy = Math.round(CURVE_PAD_Y + (m.plotH * i) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, CURVE_PAD_Y);
      ctx.lineTo(gx, CURVE_PAD_Y + m.plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(CURVE_PAD_X, gy);
      ctx.lineTo(CURVE_PAD_X + m.plotW, gy);
      ctx.stroke();
    }

    // 2. Live 64-bin luminance histogram backdrop
    if (el.dataUrl) {
      const hist = M1Renderer.computeImageHistogram(el.dataUrl, 64, () => {
        const cur = getSelected();
        if (cur && cur.id === el.id && cur.type === "image") {
          renderCurveWidget(cur);
        }
      });
      if (hist && hist.length) {
        const binW = m.plotW / hist.length;
        const baseY = CURVE_PAD_Y + m.plotH;
        const maxBarH = m.plotH * 0.78;
        ctx.beginPath();
        ctx.moveTo(CURVE_PAD_X, baseY);
        for (let i = 0; i < hist.length; i++) {
          const bx = CURVE_PAD_X + (i + 0.5) * binW;
          const by = baseY - hist[i] * maxBarH;
          ctx.lineTo(bx, by);
        }
        ctx.lineTo(CURVE_PAD_X + m.plotW, baseY);
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 107, 142, 0.14)";
        ctx.fill();
        ctx.strokeStyle = "rgba(212, 46, 98, 0.22)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 3. Diagonal identity guide
    ctx.save();
    ctx.strokeStyle = "rgba(27, 28, 34, 0.16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(CURVE_PAD_X, CURVE_PAD_Y + m.plotH);
    ctx.lineTo(CURVE_PAD_X + m.plotW, CURVE_PAD_Y);
    ctx.stroke();
    ctx.restore();

    // 4. Monotone Hermite LUT spline + subtle pink fill
    const lut = M1Renderer.buildCurveLut(pts);
    ctx.beginPath();
    for (let x = 0; x < 256; x++) {
      const { px, py } = curveValToXY(x, lut[x], m);
      if (x === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = curveDrag ? "#D42E62" : "#FF6B8E";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    // Soft gradient beneath curve
    ctx.lineTo(CURVE_PAD_X + m.plotW, CURVE_PAD_Y + m.plotH);
    ctx.lineTo(CURVE_PAD_X, CURVE_PAD_Y + m.plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, CURVE_PAD_Y, 0, CURVE_PAD_Y + m.plotH);
    grad.addColorStop(0, "rgba(255, 107, 142, 0.13)");
    grad.addColorStop(1, "rgba(255, 107, 142, 0.0)");
    ctx.fillStyle = grad;
    ctx.fill();

    // 5. Draggable control points
    for (let i = 0; i < pts.length; i++) {
      const { px, py } = curveValToXY(pts[i].x, pts[i].y, m);
      const isActive = (curveDrag && curveDrag.idx === i) || curveHoverIdx === i;
      if (isActive) {
        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 107, 142, 0.24)";
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, isActive ? 5.2 : 4.4, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = isActive ? "#D42E62" : "#FF6B8E";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 6. Live coordinate readout while dragging
    if (curveDrag && pts[curveDrag.idx]) {
      const pt = pts[curveDrag.idx];
      const txt = `${pt.x} → ${pt.y}`;
      ctx.font = "700 10px ui-monospace, SFMono-Regular, monospace";
      const tw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = "rgba(27, 28, 34, 0.84)";
      ctx.beginPath();
      ctx.roundRect(CURVE_PAD_X + 3, CURVE_PAD_Y + 3, tw, 17, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, CURVE_PAD_X + 9, CURVE_PAD_Y + 11.5);
    }

    ctx.restore();
    syncCurvePresetsActive(el);
  }

  function findNearestCurvePoint(pts, px, py, m, radius = 11) {
    let bestIdx = -1;
    let bestDist = radius;
    for (let i = 0; i < pts.length; i++) {
      const pos = curveValToXY(pts[i].x, pts[i].y, m);
      const d = Math.hypot(px - pos.px, py - pos.py);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function curvePointerPos(event) {
    const rect = curveCanvas.getBoundingClientRect();
    return {
      px: event.clientX - rect.left,
      py: event.clientY - rect.top,
    };
  }

  let lastCurveTouchTap = { time: 0, idx: -1 };

  curveCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType !== "touch" && event.pointerType !== "pen") return;
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    event.preventDefault();

    const m = curveMetrics();
    const { px, py } = curvePointerPos(event);
    const pts = ensureCurvePoints(sel);
    const hitTol = event.pointerType === "touch" ? 24 : 12;
    let idx = findNearestCurvePoint(pts, px, py, m, hitTol);

    // Touch double-tap on an interior curve point deletes it cleanly
    if (event.pointerType === "touch" && idx > 0 && idx < pts.length - 1) {
      const now = performance.now();
      if (lastCurveTouchTap.idx === idx && now - lastCurveTouchTap.time <= 360) {
        lastCurveTouchTap = { time: 0, idx: -1 };
        commitChange(() => {
          sel.curvePoints.splice(idx, 1);
        });
        return;
      }
      lastCurveTouchTap = { time: now, idx };
    }

    const beforeDoc = M1Templates.cloneDoc(doc);
    let added = false;

    if (idx < 0) {
      if (pts.length >= MAX_CURVE_POINTS) return;
      const val = curveXYToVal(px, py, m);
      // Avoid exact x collision with existing control points
      let nx = val.x;
      if (pts.some((p) => Math.abs(p.x - nx) < 4)) {
        nx = M1Templates.clamp(nx + 5, 4, 251);
      }
      if (pts.some((p) => Math.abs(p.x - nx) < 3)) return;
      pts.push({ x: nx, y: val.y });
      pts.sort((a, b) => a.x - b.x);
      idx = pts.findIndex((p) => p.x === nx && p.y === val.y);
      added = true;
    }

    curveCanvas.setPointerCapture(event.pointerId);
    curveCanvas.style.cursor = "grabbing";
    curveDrag = { elId: sel.id, idx, beforeDoc, changed: added };
    renderCurveWidget(sel);
    if (added) {
      renderCanvasOnly();
    }
  });

  curveCanvas.addEventListener("pointermove", (event) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const m = curveMetrics();
    const { px, py } = curvePointerPos(event);
    const pts = ensureCurvePoints(sel);

    if (!curveDrag) {
      const hit = findNearestCurvePoint(pts, px, py, m, 11);
      if (hit !== curveHoverIdx) {
        curveHoverIdx = hit;
        curveCanvas.style.cursor = hit >= 0 ? "grab" : pts.length < MAX_CURVE_POINTS ? "crosshair" : "default";
        renderCurveWidget(sel);
      }
      return;
    }

    const pt = pts[curveDrag.idx];
    if (!pt) return;
    const val = curveXYToVal(px, py, m);
    const minX = curveDrag.idx === 0 ? 0 : pts[curveDrag.idx - 1].x + 4;
    const maxX = curveDrag.idx === pts.length - 1 ? 255 : pts[curveDrag.idx + 1].x - 4;
    pt.x = M1Templates.clamp(val.x, minX, maxX);
    pt.y = val.y;
    curveDrag.changed = true;

    renderCurveWidget(sel);
    renderCanvasOnly();
  });

  function endCurveDrag() {
    if (!curveDrag) return;
    const { beforeDoc, changed } = curveDrag;
    curveDrag = null;
    curveCanvas.style.cursor = "crosshair";
    const sel = getSelected();
    if (changed) {
      pushUndoSnapshot(beforeDoc);
      M1Templates.saveLastDoc(doc);
    }
    if (sel && sel.type === "image") renderCurveWidget(sel);
  }

  curveCanvas.addEventListener("pointerup", endCurveDrag);
  curveCanvas.addEventListener("pointercancel", endCurveDrag);
  curveCanvas.addEventListener("pointerleave", () => {
    if (!curveDrag && curveHoverIdx !== -1) {
      curveHoverIdx = -1;
      const sel = getSelected();
      if (sel && sel.type === "image") renderCurveWidget(sel);
    }
  });

  curveCanvas.addEventListener("dblclick", (event) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const m = curveMetrics();
    const { px, py } = curvePointerPos(event);
    const pts = ensureCurvePoints(sel);
    const idx = findNearestCurvePoint(pts, px, py, m, 12);
    if (idx > 0 && idx < pts.length - 1) {
      commitChange(() => {
        sel.curvePoints.splice(idx, 1);
      });
    }
  });

  // Render 6 Curve Preset Chips once
  function initCurvePresets() {
    const wrap = $("curve-presets");
    wrap.innerHTML = "";
    for (const preset of M1Renderer.CURVE_PRESET_LIST) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.dataset.curve = preset.id;
      btn.textContent = preset.label;
      btn.title = preset.fullLabel;
      btn.addEventListener("click", () => {
        const sel = getSelected();
        if (!sel || sel.type !== "image") return;
        commitChange(() => {
          sel.curvePoints = preset.points.map((p) => ({ x: p.x, y: p.y }));
        });
      });
      wrap.appendChild(btn);
    }
  }

  $("btn-curve-reset").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.curvePoints = M1Templates.defaultCurvePoints();
    });
  });

  // Render 4x2 Photo Frame Picker once
  function initFramePicker() {
    const grid = $("img-frame-grid");
    grid.innerHTML = "";
    for (const item of M1Renderer.FRAME_CATALOG) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "frame-tile";
      btn.dataset.frame = item.id;
      btn.innerHTML = `${FRAME_ICONS[item.id] || FRAME_ICONS.none}<span>${escapeHtml(item.label)}</span>`;
      btn.addEventListener("click", () => {
        const sel = getSelected();
        if (!sel || sel.type !== "image") return;
        commitChange(() => {
          sel.frame = item.id;
        });
      });
      grid.appendChild(btn);
    }
  }

  // --- Right Inspector Sync & Binding ---

  function syncConcentrationUI(concValue) {
    const conc = M1Templates.clamp(Math.round(Number(concValue) || 75), 35, 95);
    $("hw-concentration").value = String(conc);
    $("val-hw-concentration").textContent = String(conc);
    $("tb-hw-concentration").value = String(conc);
    $("tb-val-conc").textContent = String(conc);
    $("tb-conc-val").textContent = String(conc);
  }

  function syncTransformInputsOnly(el) {
    if (!el) return;
    if (el.type === "text") {
      $("prop-x").value = String(toMm(el.cx));
      $("prop-y").value = String(toMm(el.cy));
      $("prop-w").value = String(toMm(el.w));
      $("prop-h").value = String(toMm(el.h));
      $("prop-rotation").value = String(Math.round(el.rotation || 0));
      $("prop-rotation-num").value = String(Math.round(el.rotation || 0));
      $("prop-skewx").value = String(Math.round(el.skewX || 0));
      $("prop-skewx-num").value = String(Math.round(el.skewX || 0));
      $("prop-skewy").value = String(Math.round(el.skewY || 0));
      $("prop-skewy-num").value = String(Math.round(el.skewY || 0));
    } else if (el.type === "image") {
      $("img-x").value = String(toMm(el.cx));
      $("img-y").value = String(toMm(el.cy));
      $("img-w").value = String(toMm(el.w));
      $("img-h").value = String(toMm(el.h));
      $("img-rotation").value = String(Math.round(el.rotation || 0));
      $("img-rotation-num").value = String(Math.round(el.rotation || 0));
      $("img-skewx").value = String(Math.round(el.skewX || 0));
      $("img-skewx-num").value = String(Math.round(el.skewX || 0));
    } else if (el.type === "shape") {
      $("shp-x").value = String(toMm(el.cx));
      $("shp-y").value = String(toMm(el.cy));
      $("shp-w").value = String(toMm(el.w));
      $("shp-h").value = String(toMm(el.h));
      $("shp-rotation").value = String(Math.round(el.rotation || 0));
      $("shp-rotation-num").value = String(Math.round(el.rotation || 0));
      $("shp-skewx").value = String(Math.round(el.skewX || 0));
      $("shp-skewx-num").value = String(Math.round(el.skewX || 0));
    } else if (el.type === "doodle") {
      $("doodle-x").value = String(toMm(el.cx));
      $("doodle-y").value = String(toMm(el.cy));
      $("doodle-w").value = String(toMm(el.w));
      $("doodle-h").value = String(toMm(el.h));
      $("doodle-rotation").value = String(Math.round(el.rotation || 0));
      $("doodle-rotation-num").value = String(Math.round(el.rotation || 0));
      $("doodle-skewx").value = String(Math.round(el.skewX || 0));
      $("doodle-skewx-num").value = String(Math.round(el.skewX || 0));
    }
  }

  function syncInspector() {
    const sel = getSelected();
    $("inspector-canvas").hidden = Boolean(sel);
    $("inspector-text").hidden = !sel || sel.type !== "text";
    $("inspector-image").hidden = !sel || sel.type !== "image";
    $("inspector-shape").hidden = !sel || sel.type !== "shape";
    $("inspector-doodle").hidden = !sel || sel.type !== "doodle";

    updateToolbarButtons();
    syncConcentrationUI(doc.concentration ?? 75);
    syncLibraryReplaceButtons();
    syncMobileInspectorIndicators();
    syncMobileSelectionBar();

    if (!sel) {
      $("inspector-title").textContent = "画布";
      $("inspector-badge").textContent = "全局";
      $("global-threshold").value = String(doc.threshold ?? 170);
      $("val-global-threshold").textContent = String(doc.threshold ?? 170);
      syncCalibrationUI();
      return;
    }

    if (sel.type === "text") {
      $("inspector-title").textContent = "文字";
      $("inspector-badge").textContent = sel.cell
        ? `格 ${sel.cell.row * doc.grid.cols + sel.cell.col + 1}`
        : M1Renderer.hasColorEmoji(sel.text || "")
          ? "表情"
          : "文本";
      const cellTag = $("text-cell-tag");
      cellTag.hidden = !sel.cell;
      if (sel.cell) {
        cellTag.textContent = `(${sel.cell.row + 1}, ${sel.cell.col + 1})`;
      }
      $("btn-center-cell").hidden = !(sel.cell && doc.grid.enabled);

      if (document.activeElement !== $("prop-text")) {
        $("prop-text").value = sel.text;
      }
      $("prop-font").value = sel.fontFamily || "system";
      $("prop-weight").value = String(sel.fontWeight || 600);
      $("prop-fontsize").value = String(M1Templates.clamp(sel.fontSize || 22, 9, 96));
      $("prop-fontsize-num").value = String(Math.round(sel.fontSize || 22));
      $("prop-italic").classList.toggle("is-active", Boolean(sel.italic));
      $("prop-underline").classList.toggle("is-active", Boolean(sel.underline));
      $("prop-vertical").classList.toggle("is-active", Boolean(sel.vertical));
      $("prop-invert").classList.toggle("is-active", Boolean(sel.invert));
      $("prop-border").classList.toggle("is-active", Boolean(sel.border));
      $("prop-autofit").classList.toggle("is-active", Boolean(sel.autoFit));

      document.querySelectorAll("#prop-text-align button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.val === (sel.align || "center"));
      });

      const activeDither = sel.dither || "atkinson";
      document.querySelectorAll("#prop-text-dither button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.dither === activeDither);
      });

      const shade = Number.isFinite(Number(sel.shade))
        ? M1Templates.clamp(Math.round(Number(sel.shade)), 10, 100)
        : (M1Templates.TONE_TO_SHADE[sel.tone || "black"] ?? 100);
      $("prop-text-shade").value = String(shade);
      $("val-text-shade").textContent = `${shade}%`;

      const syncedTone = M1Templates.shadeToTone(shade);
      document.querySelectorAll("#prop-text-tone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tone === syncedTone);
      });

      const activeBg = sel.invert ? "black" : (sel.bgTone || "none");
      document.querySelectorAll("#prop-text-bgtone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.bgtone === activeBg);
      });
      $("prop-lineheight").value = String(sel.lineHeight || 1.25);
      $("prop-letterspacing").value = String(sel.letterSpacing || 0);
      syncTransformInputsOnly(sel);
    } else if (sel.type === "image") {
      $("inspector-title").textContent = "图片";
      $("inspector-badge").textContent = sel.isEmojiSticker ? "表情贴" : "图像";
      $("img-mode").value = sel.mode || "atkinson";
      $("img-threshold").value = String(sel.threshold ?? 170);
      $("val-img-threshold").textContent = String(sel.threshold ?? 170);
      $("img-contrast").value = String(sel.contrast || 0);
      $("val-img-contrast").textContent = String(sel.contrast || 0);
      $("img-sharpen").checked = sel.sharpen !== false;
      $("img-invert").checked = Boolean(sel.invert);
      $("img-lock-aspect").checked = sel.lockAspect !== false;
      $("btn-img-flipx").classList.toggle("is-active", Boolean(sel.flipX));

      // Edge controls
      $("img-edge-mode").value = sel.edgeMode || "none";
      const edgeStr = M1Templates.clamp(Math.round(Number(sel.edgeStrength) || 0), 0, 100);
      $("img-edge-strength").value = String(edgeStr);
      $("val-img-edge-strength").textContent = String(edgeStr);

      // Frame picker active state
      const activeFrame = sel.frame || "none";
      document.querySelectorAll("#img-frame-grid button[data-frame]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.frame === activeFrame);
      });

      // Tone curve widget
      renderCurveWidget(sel);
      syncTransformInputsOnly(sel);
    } else if (sel.type === "shape") {
      $("inspector-title").textContent = "图形";
      $("inspector-badge").textContent =
        sel.shape === "thoughtBubble" || sel.shape === "speechBubble" || sel.shape === "cloudBubble"
          ? "气泡"
          : "矢量";
      $("shp-type").value = sel.shape || "roundRect";
      $("shp-stroke").value = String(sel.strokeWidth || 2);
      $("shp-radius").value = String(sel.borderRadius || 0);
      const flipped = Boolean(sel.flipX);
      $("shp-flipx").classList.toggle("is-active", flipped);
      $("shp-flipx").setAttribute("aria-pressed", String(flipped));
      document.querySelectorAll("#prop-shp-tone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tone === (sel.tone || "black"));
      });
      syncTransformInputsOnly(sel);
    } else if (sel.type === "doodle") {
      $("inspector-title").textContent = "涂鸦";
      $("inspector-badge").textContent = `${sel.strokes?.length || 0} 笔`;
      const scalePct = M1Templates.clamp(Math.round((Number(sel.strokeScale) || 1) * 100), 50, 220);
      $("doodle-scale").value = String(scalePct);
      $("val-doodle-scale").textContent = `${scalePct}%`;

      const activeDither = sel.dither || "atkinson";
      document.querySelectorAll("#prop-doodle-dither button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.dither === activeDither);
      });

      const shade = Number.isFinite(Number(sel.shade))
        ? M1Templates.clamp(Math.round(Number(sel.shade)), 10, 100)
        : (M1Templates.TONE_TO_SHADE[sel.tone || "black"] ?? 100);
      $("prop-doodle-shade").value = String(shade);
      $("val-doodle-shade").textContent = `${shade}%`;

      const syncedTone = M1Templates.shadeToTone(shade);
      document.querySelectorAll("#prop-doodle-tone button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.tone === syncedTone);
      });
      syncTransformInputsOnly(sel);
    }
  }

  function updateToolbarButtons() {
    const hasSel = Boolean(getSelected());
    $("tb-undo").disabled = undoStack.length === 0;
    $("tb-redo").disabled = redoStack.length === 0;
    $("tb-dup").disabled = !hasSel;
    $("tb-del").disabled = !hasSel;
    document.querySelectorAll("#align-group button").forEach((b) => {
      b.disabled = !hasSel;
    });
  }

  // Bind Inspector Inputs
  function syncCalibrationUI(forceInputs = false) {
    const alignEl = $("cal-align");
    const offXEl = $("cal-offset-x");
    const offYEl = $("cal-offset-y");
    const summaryEl = $("cal-summary");
    if (alignEl) alignEl.value = calibration.alignMode;
    if (offXEl && (forceInputs || document.activeElement !== offXEl)) {
      offXEl.value = String(calibration.offsetXMm);
    }
    if (offYEl && (forceInputs || document.activeElement !== offYEl)) {
      offYEl.value = String(calibration.offsetYMm);
    }
    if (summaryEl) {
      const { widthMm, widthDots } = M1Templates.paperToDots(doc.paper);
      const basePad =
        calibration.alignMode === "right"
          ? M1Raster.headWidth - widthDots
          : calibration.alignMode === "center"
            ? Math.round((M1Raster.headWidth - widthDots) / 2)
            : 0;
      const startDot = basePad + Math.round(calibration.offsetXMm * DOTS_PER_MM);
      const endDot = startDot + widthDots - 1;
      const visStart = Math.max(0, Math.min(M1Raster.headWidth - 1, startDot));
      const visEnd = Math.max(0, Math.min(M1Raster.headWidth - 1, endDot));
      const clipped = startDot < 0 || endDot >= M1Raster.headWidth ? " (裁切)" : "";
      const fmtSign = (n) => (n > 0 ? `+${n}` : String(n));
      summaryEl.textContent = `${widthMm}mm → [${visStart}..${visEnd}]${clipped} · X ${fmtSign(calibration.offsetXMm)} / Y ${fmtSign(calibration.offsetYMm)}`;
    }
  }

  $("cal-align").addEventListener("change", (e) => {
    calibration = sanitizeCalibration({ ...calibration, alignMode: e.target.value });
    saveCalibration(calibration);
    syncCalibrationUI(true);
  });

  function bindCalibrationOffsetInput(id, field) {
    const el = $(id);
    el.addEventListener("input", (e) => {
      const raw = e.target.value.trim();
      if (raw === "" || raw === "-" || raw === "+") return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      calibration = sanitizeCalibration({ ...calibration, [field]: n });
      saveCalibration(calibration);
      syncCalibrationUI(false);
    });
    el.addEventListener("change", (e) => {
      calibration = sanitizeCalibration({ ...calibration, [field]: Number(e.target.value) });
      saveCalibration(calibration);
      syncCalibrationUI(true);
    });
  }

  bindCalibrationOffsetInput("cal-offset-x", "offsetXMm");
  bindCalibrationOffsetInput("cal-offset-y", "offsetYMm");

  $("btn-reset-cal").addEventListener("click", () => {
    calibration = { ...DEFAULT_CALIBRATION };
    saveCalibration(calibration);
    syncCalibrationUI(true);
  });

  function applyConcentrationChange(rawValue) {
    const v = M1Templates.clamp(Math.round(Number(rawValue) || 75), 35, 95);
    syncConcentrationUI(v);
    mutateSoft(() => {
      doc.concentration = v;
    });
  }

  $("hw-concentration").addEventListener("input", (e) => applyConcentrationChange(e.target.value));
  $("tb-hw-concentration").addEventListener("input", (e) => applyConcentrationChange(e.target.value));

  $("btn-conc-reset").addEventListener("click", () => {
    commitChange(() => {
      doc.concentration = 75;
    });
  });

  // Quick Concentration Popover Toggle in Stage Toolbar
  const densityWrap = $("density-wrap");
  const btnConcPop = $("btn-conc-pop");

  function setConcPopoverOpen(open) {
    densityWrap.classList.toggle("is-open", open);
    btnConcPop.setAttribute("aria-expanded", String(open));
  }

  btnConcPop.addEventListener("click", (e) => {
    e.stopPropagation();
    const next = !densityWrap.classList.contains("is-open");
    if (next && exportWrap.classList.contains("is-open")) {
      setExportPopoverOpen(false);
    }
    setConcPopoverOpen(next);
  });

  document.addEventListener("pointerdown", (e) => {
    if (densityWrap.classList.contains("is-open") && !densityWrap.contains(e.target)) {
      setConcPopoverOpen(false);
    }
  });

  $("global-threshold").addEventListener("input", (e) => {
    const v = Number(e.target.value);
    $("val-global-threshold").textContent = String(v);
    mutateSoft(() => {
      doc.threshold = v;
    });
  });

  // Text Inspector bindings
  $("prop-text").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    mutateSoft(() => {
      sel.text = e.target.value;
      autoGrowTextBox(sel);
    });
    syncTransformInputsOnly(sel);
    syncLayersList();
  });

  $("prop-font").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    commitChange(() => {
      sel.fontFamily = e.target.value;
      autoGrowTextBox(sel);
    });
  });

  $("prop-weight").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    commitChange(() => {
      sel.fontWeight = Number(e.target.value);
      autoGrowTextBox(sel);
    });
  });

  function bindPairedRange(rangeId, numId, setter) {
    $(rangeId).addEventListener("input", (e) => {
      const v = Number(e.target.value);
      $(numId).value = String(v);
      mutateSoft(() => setter(v));
    });
    $(numId).addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return;
      $(rangeId).value = String(M1Templates.clamp(v, Number($(rangeId).min), Number($(rangeId).max)));
      mutateSoft(() => setter(v));
    });
  }

  bindPairedRange("prop-fontsize", "prop-fontsize-num", (v) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    sel.fontSize = M1Templates.clamp(v, 8, 140);
    sel.autoFit = false;
    $("prop-autofit").classList.remove("is-active");
    autoGrowTextBox(sel);
    syncTransformInputsOnly(sel);
  });

  bindPairedRange("prop-rotation", "prop-rotation-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("prop-skewx", "prop-skewx-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindPairedRange("prop-skewy", "prop-skewy-num", (v) => {
    const sel = getSelected();
    if (!sel) return;
    sel.skewY = M1Templates.clamp(v, -30, 30);
  });

  document.querySelectorAll("[data-rot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel) return;
      const angle = Number(btn.dataset.rot);
      commitChange(() => {
        sel.rotation = angle;
      });
    });
  });

  [
    ["prop-italic", "italic"],
    ["prop-underline", "underline"],
    ["prop-vertical", "vertical"],
    ["prop-invert", "invert"],
    ["prop-border", "border"],
    ["prop-autofit", "autoFit"],
  ].forEach(([id, field]) => {
    $(id).addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel[field] = !sel[field];
        if (field === "invert") {
          sel.bgTone = sel.invert ? "black" : "none";
        }
        if (field === "vertical" || (field === "autoFit" && !sel.autoFit)) {
          autoGrowTextBox(sel);
        }
      });
    });
  });

  document.querySelectorAll("#prop-text-align button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel.align = btn.dataset.val;
      });
    });
  });

  document.querySelectorAll("#prop-text-dither button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      commitChange(() => {
        sel.dither = btn.dataset.dither;
      });
    });
  });

  $("prop-text-shade").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    const v = M1Templates.clamp(Math.round(Number(e.target.value) || 100), 10, 100);
    const syncedTone = M1Templates.shadeToTone(v);
    $("val-text-shade").textContent = `${v}%`;
    document.querySelectorAll("#prop-text-tone button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tone === syncedTone);
    });
    mutateSoft(() => {
      sel.shade = v;
      sel.tone = syncedTone;
      if (sel.invert) {
        sel.invert = false;
        sel.bgTone = "none";
      }
    });
  });

  document.querySelectorAll("#prop-text-tone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      const tone = btn.dataset.tone;
      const shade = M1Templates.TONE_TO_SHADE[tone] ?? 100;
      commitChange(() => {
        sel.tone = tone;
        sel.shade = shade;
        if (sel.invert) {
          sel.invert = false;
          sel.bgTone = "none";
        }
      });
    });
  });

  document.querySelectorAll("#prop-text-bgtone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "text") return;
      const bg = btn.dataset.bgtone;
      commitChange(() => {
        sel.bgTone = bg;
        sel.invert = bg === "black";
      });
    });
  });

  $("prop-lineheight").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    const v = Number(e.target.value);
    if (!Number.isFinite(v)) return;
    mutateSoft(() => {
      sel.lineHeight = M1Templates.clamp(v, 0.85, 2.4);
      autoGrowTextBox(sel);
    });
    syncTransformInputsOnly(sel);
  });

  $("prop-letterspacing").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "text") return;
    const v = Number(e.target.value);
    if (!Number.isFinite(v)) return;
    mutateSoft(() => {
      sel.letterSpacing = M1Templates.clamp(v, -2, 14);
      autoGrowTextBox(sel);
    });
    syncTransformInputsOnly(sel);
  });

  function bindMmInput(id, field, minMm = -50) {
    $(id).addEventListener("change", (e) => {
      const sel = getSelected();
      if (!sel) return;
      const val = Number(e.target.value);
      if (!Number.isFinite(val)) return;
      commitChange(() => {
        const dots = Math.max(minMm * DOTS_PER_MM, fromMm(val));
        if (sel.type === "image" && sel.lockAspect !== false && (field === "w" || field === "h")) {
          const ratio = (sel.naturalWidth || sel.w) / (sel.naturalHeight || sel.h);
          if (field === "w") {
            sel.w = Math.max(12, dots);
            sel.h = Math.max(12, Math.round(sel.w / ratio));
          } else {
            sel.h = Math.max(12, dots);
            sel.w = Math.max(12, Math.round(sel.h * ratio));
          }
        } else {
          sel[field] = dots;
        }
      });
    });
  }

  bindMmInput("prop-x", "cx");
  bindMmInput("prop-y", "cy");
  bindMmInput("prop-w", "w", 2);
  bindMmInput("prop-h", "h", 2);

  $("btn-reset-text-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });

  $("btn-center-cell").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || !sel.cell || !doc.grid.enabled) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const geom = M1Templates.computeGridGeometry(widthDots, heightDots, doc.grid);
    const cell = geom.cells.find((c) => c.row === sel.cell.row && c.col === sel.cell.col);
    if (!cell) return;
    commitChange(() => {
      sel.cx = cell.cx;
      sel.cy = cell.cy;
      sel.w = Math.max(16, cell.w - 8);
      sel.h = Math.max(16, cell.h - 8);
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
      sel.autoFit = true;
    });
  });

  $("btn-center-paper").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    commitChange(() => {
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  $("btn-dup-el").addEventListener("click", duplicateSelected);
  $("btn-del-el").addEventListener("click", deleteSelected);

  // --- Full-Screen Image Algorithm Comparison Picker ---
  const AUTO_COMPARE_KEY = "hprt_m1_auto_compare_v1";
  const modalCompare = $("modal-img-compare");
  const compareGrid = $("compare-grid");
  const compareMeta = $("compare-meta");
  const cmpThreshold = $("cmp-threshold");
  const cmpContrast = $("cmp-contrast");
  const cmpEdgeMode = $("cmp-edge-mode");
  const cmpEdgeStrength = $("cmp-edge-strength");
  const cmpSharpen = $("cmp-sharpen");
  const cmpInvert = $("cmp-invert");
  const cmpAutoOpen = $("cmp-auto-open");

  let compareTargetId = null;
  let compareFilter = "all";
  let compareRaf = null;

  function getAutoOpenCompare() {
    try {
      const v = localStorage.getItem(AUTO_COMPARE_KEY);
      return v === null ? true : v === "1";
    } catch {
      return true;
    }
  }

  function setAutoOpenCompare(enabled) {
    try {
      localStorage.setItem(AUTO_COMPARE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }

  function renderCompareGallery() {
    const el = doc.elements.find((e) => e.id === compareTargetId && e.type === "image");
    if (!el || !el.dataUrl) return;

    const srcW = Math.max(48, Math.round(el.w));
    const srcH = Math.max(48, Math.round(el.h));
    const scale = Math.min(1, 384 / Math.max(srcW, srcH));
    const upScale = Math.max(srcW, srcH) < 220 ? Math.min(260 / Math.max(srcW, srcH), 2) : scale;
    const prevW = Math.max(48, Math.round(srcW * upScale));
    const prevH = Math.max(48, Math.round(srcH * upScale));

    const opts = {
      threshold: Number(cmpThreshold.value),
      contrast: Number(cmpContrast.value),
      sharpen: cmpSharpen.checked,
      invert: cmpInvert.checked,
      curvePoints: el.curvePoints,
      edgeMode: cmpEdgeMode.value,
      edgeStrength: Number(cmpEdgeStrength.value),
      frame: el.frame || "none",
      flipX: Boolean(el.flipX),
      flipY: Boolean(el.flipY),
    };

    compareMeta.textContent = `${prevW}×${prevH} px · 点击选用`;
    compareGrid.innerHTML = "";

    // Card 0: Original Reference
    const refCard = document.createElement("div");
    refCard.className = "compare-card is-ref";
    refCard.innerHTML = `
      <div class="compare-card-head">
        <div class="compare-card-title">
          <span>原图</span>
          <span class="compare-badge compare-badge-ref">参考</span>
        </div>
        <span class="compare-ink">${el.naturalWidth || prevW}×${el.naturalHeight || prevH}</span>
      </div>
      <div class="compare-preview-box">
        <img src="${el.dataUrl}" alt="原图">
      </div>
    `;
    compareGrid.appendChild(refCard);

    const modes = M1Renderer.IMAGE_MODES.filter((m) => compareFilter === "all" || m.group === compareFilter);
    for (const m of modes) {
      const rendered = M1Renderer.renderImageModePreview(el.dataUrl, prevW, prevH, {
        ...opts,
        mode: m.id,
      });
      if (!rendered) continue;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "compare-card";
      if (el.mode === m.id) card.classList.add("is-current");
      card.dataset.mode = m.id;
      card.title = m.desc || m.name;

      const badgeCls = m.group === "style" ? "compare-badge-style" : "compare-badge-dither";
      const inkText = `${(rendered.inkRatio * 100).toFixed(1)}%`;

      card.innerHTML = `
        <div class="compare-card-head">
          <div class="compare-card-title">
            <span>${escapeHtml(m.name)}</span>
            <span class="compare-badge ${badgeCls}">${escapeHtml(m.badge)}</span>
          </div>
          <span class="compare-ink">${inkText}</span>
        </div>
        <div class="compare-preview-box"></div>
      `;
      card.querySelector(".compare-preview-box").appendChild(rendered.canvas);

      card.addEventListener("click", () => {
        commitChange(() => {
          el.mode = m.id;
          el.threshold = opts.threshold;
          el.contrast = opts.contrast;
          el.sharpen = opts.sharpen;
          el.invert = opts.invert;
          el.edgeMode = opts.edgeMode;
          el.edgeStrength = opts.edgeStrength;
        });
        modalCompare.close();
      });

      compareGrid.appendChild(card);
    }
  }

  function scheduleCompareRender() {
    if (compareRaf) cancelAnimationFrame(compareRaf);
    compareRaf = requestAnimationFrame(() => {
      compareRaf = null;
      renderCompareGallery();
    });
  }

  function openImageCompareModal(elId) {
    const el = doc.elements.find((e) => e.id === elId && e.type === "image");
    if (!el || !el.dataUrl) return;
    compareTargetId = el.id;
    compareFilter = "all";
    document.querySelectorAll("#compare-filters button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.filter === "all");
    });
    cmpThreshold.value = String(el.threshold ?? 170);
    $("cmp-val-threshold").textContent = String(el.threshold ?? 170);
    cmpContrast.value = String(el.contrast || 0);
    $("cmp-val-contrast").textContent = String(el.contrast || 0);
    cmpEdgeMode.value = el.edgeMode || "none";
    const edgeStr = M1Templates.clamp(Math.round(Number(el.edgeStrength) || 0), 0, 100);
    cmpEdgeStrength.value = String(edgeStr);
    $("cmp-val-edge-strength").textContent = String(edgeStr);
    cmpSharpen.checked = el.sharpen !== false;
    cmpInvert.checked = Boolean(el.invert);
    cmpAutoOpen.checked = getAutoOpenCompare();

    if (!modalCompare.open) {
      modalCompare.showModal();
    }
    renderCompareGallery();
  }

  document.querySelectorAll("#compare-filters button").forEach((btn) => {
    btn.addEventListener("click", () => {
      compareFilter = btn.dataset.filter;
      document.querySelectorAll("#compare-filters button").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.filter === compareFilter);
      });
      renderCompareGallery();
    });
  });

  cmpThreshold.addEventListener("input", () => {
    $("cmp-val-threshold").textContent = cmpThreshold.value;
    scheduleCompareRender();
  });

  cmpContrast.addEventListener("input", () => {
    $("cmp-val-contrast").textContent = cmpContrast.value;
    scheduleCompareRender();
  });

  cmpEdgeMode.addEventListener("change", () => {
    if (cmpEdgeMode.value !== "none" && Number(cmpEdgeStrength.value) === 0) {
      cmpEdgeStrength.value = "55";
      $("cmp-val-edge-strength").textContent = "55";
    }
    scheduleCompareRender();
  });

  cmpEdgeStrength.addEventListener("input", () => {
    const v = Number(cmpEdgeStrength.value);
    $("cmp-val-edge-strength").textContent = String(v);
    if (v > 0 && cmpEdgeMode.value === "none") {
      cmpEdgeMode.value = "dog";
    }
    scheduleCompareRender();
  });

  cmpSharpen.addEventListener("change", scheduleCompareRender);
  cmpInvert.addEventListener("change", scheduleCompareRender);
  cmpAutoOpen.addEventListener("change", () => setAutoOpenCompare(cmpAutoOpen.checked));

  modalCompare.addEventListener("click", (e) => {
    if (e.target === modalCompare) modalCompare.close();
  });

  // Image Inspector bindings
  $("btn-compare-img").addEventListener("click", () => {
    const sel = getSelected();
    if (sel && sel.type === "image") openImageCompareModal(sel.id);
  });

  $("btn-replace-image").addEventListener("click", () => {
    const sel = getSelected();
    if (sel && sel.type === "image") triggerImagePick(sel.id);
  });

  $("img-mode").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.mode = e.target.value;
    });
  });

  $("img-threshold").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const v = Number(e.target.value);
    $("val-img-threshold").textContent = String(v);
    mutateSoft(() => {
      sel.threshold = v;
    });
  });

  $("img-contrast").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const v = Number(e.target.value);
    $("val-img-contrast").textContent = String(v);
    mutateSoft(() => {
      sel.contrast = v;
    });
  });

  $("img-sharpen").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.sharpen = e.target.checked;
    });
  });

  $("img-invert").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.invert = e.target.checked;
    });
  });

  $("img-lock-aspect").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.lockAspect = e.target.checked;
    });
  });

  $("img-edge-mode").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const nextMode = e.target.value;
    commitChange(() => {
      sel.edgeMode = nextMode;
      if (nextMode !== "none" && (!sel.edgeStrength || sel.edgeStrength <= 0)) {
        sel.edgeStrength = 55;
      }
    });
  });

  $("img-edge-strength").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const v = M1Templates.clamp(Math.round(Number(e.target.value) || 0), 0, 100);
    $("val-img-edge-strength").textContent = String(v);
    if (v > 0 && (!sel.edgeMode || sel.edgeMode === "none")) {
      $("img-edge-mode").value = "dog";
    }
    mutateSoft(() => {
      sel.edgeStrength = v;
      if (v > 0 && (!sel.edgeMode || sel.edgeMode === "none")) {
        sel.edgeMode = "dog";
      }
    });
  });

  $("btn-img-rot90").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      let r = (Math.round(sel.rotation || 0) + 90) % 360;
      if (r > 180) r -= 360;
      if (r <= -180) r += 360;
      sel.rotation = r;
    });
  });

  $("btn-img-cover").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const rotQuarter = Math.abs(Math.round((sel.rotation || 0) / 90)) % 2 === 1;
    const targetW = rotQuarter ? heightDots : widthDots;
    const targetH = rotQuarter ? widthDots : heightDots;
    const nw = sel.naturalWidth || sel.w;
    const nh = sel.naturalHeight || sel.h;
    const ratio = Math.max(targetW / nw, targetH / nh);
    commitChange(() => {
      sel.w = Math.max(16, Math.round(nw * ratio));
      sel.h = Math.max(16, Math.round(nh * ratio));
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  $("btn-img-fit").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const rotQuarter = Math.abs(Math.round((sel.rotation || 0) / 90)) % 2 === 1;
    const targetW = Math.max(24, (rotQuarter ? heightDots : widthDots) - 16);
    const targetH = Math.max(24, (rotQuarter ? widthDots : heightDots) - 16);
    const nw = sel.naturalWidth || sel.w;
    const nh = sel.naturalHeight || sel.h;
    const ratio = Math.min(targetW / nw, targetH / nh);
    commitChange(() => {
      sel.w = Math.max(16, Math.round(nw * ratio));
      sel.h = Math.max(16, Math.round(nh * ratio));
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  $("btn-img-flipx").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "image") return;
    commitChange(() => {
      sel.flipX = !sel.flipX;
    });
  });

  $("btn-img-center").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    commitChange(() => {
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });

  bindPairedRange("img-rotation", "img-rotation-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "image") sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("img-skewx", "img-skewx-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "image") sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindMmInput("img-x", "cx");
  bindMmInput("img-y", "cy");
  bindMmInput("img-w", "w", 2);
  bindMmInput("img-h", "h", 2);

  $("btn-reset-img-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });
  $("btn-dup-img").addEventListener("click", duplicateSelected);
  $("btn-del-img").addEventListener("click", deleteSelected);

  // Shape Inspector bindings
  $("shp-type").addEventListener("change", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    commitChange(() => {
      sel.shape = e.target.value;
    });
  });

  $("shp-stroke").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    mutateSoft(() => {
      sel.strokeWidth = M1Templates.clamp(Number(e.target.value) || 1, 1, 10);
    });
  });

  $("shp-radius").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    mutateSoft(() => {
      sel.borderRadius = M1Templates.clamp(Number(e.target.value) || 0, 0, 40);
    });
  });

  $("shp-flipx").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel || sel.type !== "shape") return;
    commitChange(() => {
      sel.flipX = !sel.flipX;
    });
  });

  document.querySelectorAll("#prop-shp-tone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "shape") return;
      commitChange(() => {
        sel.tone = btn.dataset.tone;
      });
    });
  });

  bindPairedRange("shp-rotation", "shp-rotation-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "shape") sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("shp-skewx", "shp-skewx-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "shape") sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindMmInput("shp-x", "cx");
  bindMmInput("shp-y", "cy");
  bindMmInput("shp-w", "w", 1);
  bindMmInput("shp-h", "h", 1);

  $("btn-reset-shp-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });
  $("btn-dup-shp").addEventListener("click", duplicateSelected);
  $("btn-del-shp").addEventListener("click", deleteSelected);

  // Doodle Inspector bindings
  $("btn-doodle-continue").addEventListener("click", () => {
    const sel = getSelected();
    if (sel && sel.type === "doodle") {
      enterDrawMode(sel.id);
    }
  });

  $("doodle-scale").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "doodle") return;
    const pct = M1Templates.clamp(Math.round(Number(e.target.value) || 100), 50, 220);
    $("val-doodle-scale").textContent = `${pct}%`;
    mutateSoft(() => {
      sel.strokeScale = Number((pct / 100).toFixed(2));
    });
  });

  document.querySelectorAll("#prop-doodle-dither button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "doodle") return;
      const mode = btn.dataset.dither;
      commitChange(() => {
        sel.dither = mode;
        for (const s of sel.strokes || []) s.dither = mode;
      });
    });
  });

  $("prop-doodle-shade").addEventListener("input", (e) => {
    const sel = getSelected();
    if (!sel || sel.type !== "doodle") return;
    const v = M1Templates.clamp(Math.round(Number(e.target.value) || 100), 10, 100);
    const syncedTone = M1Templates.shadeToTone(v);
    $("val-doodle-shade").textContent = `${v}%`;
    document.querySelectorAll("#prop-doodle-tone button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.tone === syncedTone);
    });
    mutateSoft(() => {
      sel.shade = v;
      sel.tone = syncedTone;
      for (const s of sel.strokes || []) s.shade = v;
    });
  });

  document.querySelectorAll("#prop-doodle-tone button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = getSelected();
      if (!sel || sel.type !== "doodle") return;
      const tone = btn.dataset.tone;
      const shade = M1Templates.TONE_TO_SHADE[tone] ?? 100;
      commitChange(() => {
        sel.tone = tone;
        sel.shade = shade;
        for (const s of sel.strokes || []) s.shade = shade;
      });
    });
  });

  bindPairedRange("doodle-rotation", "doodle-rotation-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "doodle") sel.rotation = M1Templates.clamp(v, -180, 180);
  });

  bindPairedRange("doodle-skewx", "doodle-skewx-num", (v) => {
    const sel = getSelected();
    if (sel && sel.type === "doodle") sel.skewX = M1Templates.clamp(v, -45, 45);
  });

  bindMmInput("doodle-x", "cx");
  bindMmInput("doodle-y", "cy");
  bindMmInput("doodle-w", "w", 2);
  bindMmInput("doodle-h", "h", 2);

  $("btn-reset-doodle-transform").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    commitChange(() => {
      sel.rotation = 0;
      sel.skewX = 0;
      sel.skewY = 0;
    });
  });

  $("btn-center-doodle").addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    commitChange(() => {
      sel.cx = widthDots / 2;
      sel.cy = heightDots / 2;
    });
  });
  $("btn-dup-doodle").addEventListener("click", duplicateSelected);
  $("btn-del-doodle").addEventListener("click", deleteSelected);

  // --- Stage Toolbar Controls ---

  document.querySelectorAll("#view-mode-seg button[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      previewMode = btn.dataset.view;
      document.querySelectorAll("#view-mode-seg button[data-view]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.view === previewMode);
      });
      renderCanvasOnly();
    });
  });

  $("opt-snap").addEventListener("change", (e) => {
    snapEnabled = e.target.checked;
  });

  $("opt-safe-zone").checked = safeZoneEnabled;
  $("opt-safe-zone").addEventListener("change", (e) => {
    safeZoneEnabled = e.target.checked;
    saveSafeZoneEnabled(safeZoneEnabled);
    renderOverlayAndHandles();
  });

  $("zoom-in").addEventListener("click", () => {
    autoFitZoom = false;
    zoom = M1Templates.clamp(Number((zoom + 0.25).toFixed(2)), 0.75, 4);
    applyZoom();
  });

  $("zoom-out").addEventListener("click", () => {
    autoFitZoom = false;
    zoom = M1Templates.clamp(Number((zoom - 0.25).toFixed(2)), 0.75, 4);
    applyZoom();
  });

  $("zoom-fit").addEventListener("click", () => {
    autoFitZoom = true;
    applyZoom();
  });

  // Dual Export Popover (Shareable 3x Thermal Paper PNG + 1-bit Exact Dots PNG)
  const exportWrap = $("export-wrap");
  const btnExportPng = $("btn-export-png");

  function setExportPopoverOpen(open) {
    exportWrap.classList.toggle("is-open", open);
    btnExportPng.setAttribute("aria-expanded", String(open));
  }

  btnExportPng.addEventListener("click", (e) => {
    e.stopPropagation();
    const next = !exportWrap.classList.contains("is-open");
    if (next) setConcPopoverOpen(false);
    setExportPopoverOpen(next);
  });

  document.addEventListener("pointerdown", (e) => {
    if (exportWrap.classList.contains("is-open") && !exportWrap.contains(e.target)) {
      setExportPopoverOpen(false);
    }
  });

  function downloadCanvasPng(canvas, filename) {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename;
    a.click();
  }

  $("btn-export-share").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    const shareCanvas = M1Renderer.renderShareablePaperCanvas(doc, 3);
    downloadCanvasPng(shareCanvas, `TPrint-share-${doc.paper.widthMm}x${doc.paper.heightMm}.png`);
    setExportPopoverOpen(false);
  });

  $("btn-export-dots").addEventListener("click", () => {
    if (drawSession.active) exitDrawMode();
    const result = M1Renderer.renderDocument(doc, { previewMode: "dots" });
    downloadCanvasPng(result.canvas, `TPrint-dots-${doc.paper.widthMm}x${doc.paper.heightMm}.png`);
    setExportPopoverOpen(false);
  });

  // Left Panel 4-Tab Switch (创作 | 素材 | 分格 | 图层)
  function activateLeftTab(tab) {
    document.querySelectorAll(".tab-btn[data-tab]").forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    $("tab-create").hidden = tab !== "create";
    $("tab-library").hidden = tab !== "library";
    $("tab-grid").hidden = tab !== "grid";
    $("tab-layers").hidden = tab !== "layers";
  }

  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      activateLeftTab(tab);
      if (isMobileLayout()) {
        setMobilePane(tab, appShell?.dataset.mobileSheet === "closed" ? "half" : appShell?.dataset.mobileSheet || "half");
      }
    });
  });

  // --- Mobile App Shell (Android Touch Drawer, Dock, Paper Popover & Clipboard Read) ---

  const MOBILE_PANE_TITLES = {
    create: "创作",
    library: "素材库",
    grid: "分格与标签",
    layers: "图层管理",
    inspector: "属性",
  };

  function getMobileSheetState() {
    return appShell?.dataset.mobileSheet || "half";
  }

  function getMobilePane() {
    return appShell?.dataset.mobilePane || "create";
  }

  function syncMobileSheetHeader() {
    if (!appShell) return;
    const pane = getMobilePane();
    const sheet = getMobileSheetState();
    if (mobileSheetTitle) {
      mobileSheetTitle.textContent =
        pane === "inspector" ? ($("inspector-title")?.textContent || "属性") : (MOBILE_PANE_TITLES[pane] || "创作");
    }
    if (mobileExpandBtn) {
      mobileExpandBtn.textContent = sheet === "full" ? "半屏" : "展开";
    }
    document.querySelectorAll("#mobile-dock .dock-btn[data-dock]").forEach((btn) => {
      const active = btn.dataset.dock === pane && sheet !== "closed";
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function setMobileSheetState(nextState) {
    if (!appShell) return;
    appShell.dataset.mobileSheet = nextState;
    syncMobileSheetHeader();
    syncMobileSelectionBar();
    requestAnimationFrame(() => {
      if (autoFitZoom) applyZoom();
      const sel = getSelected();
      if (sel && sel.type === "image" && getMobilePane() === "inspector" && nextState !== "closed") {
        renderCurveWidget(sel);
      }
    });
  }

  function setMobilePane(pane, sheetState = "half") {
    if (!appShell) return;
    if (pane !== "inspector") {
      activateLeftTab(pane);
    }
    appShell.dataset.mobilePane = pane;
    appShell.dataset.mobileSheet = sheetState;
    syncMobileSheetHeader();
    syncMobileSelectionBar();
    requestAnimationFrame(() => {
      if (autoFitZoom) applyZoom();
      const sel = getSelected();
      if (pane === "inspector" && sel && sel.type === "image" && sheetState !== "closed") {
        renderCurveWidget(sel);
      }
    });
  }

  function openMobileTextEditor() {
    setMobilePane("inspector", "half");
    const ta = $("prop-text");
    if (ta) {
      setTimeout(() => {
        ta.focus();
        ta.select();
      }, 60);
    }
  }

  function syncMobileInspectorIndicators() {
    const sel = getSelected();
    if (mobileDockPropLabel) {
      mobileDockPropLabel.textContent = !sel
        ? "画布"
        : sel.type === "text"
          ? "文字"
          : sel.type === "image"
            ? "图片"
            : sel.type === "shape"
              ? "图形"
              : "涂鸦";
    }
    if (mobileDockPropDot) {
      mobileDockPropDot.hidden = !sel;
    }
    if (getMobilePane() === "inspector") {
      syncMobileSheetHeader();
    }
  }

  function syncMobileSelectionBar() {
    if (!mobileSelBar) return;
    const sel = getSelected();
    const showBar = Boolean(
      sel &&
      !drawSession.active &&
      !(getMobilePane() === "inspector" && getMobileSheetState() !== "closed")
    );
    mobileSelBar.hidden = !showBar;
    if (!showBar) return;

    const primaryBtn = $("msel-primary");
    const pasteBtn = $("msel-paste");
    if (pasteBtn) pasteBtn.hidden = sel.type !== "image";

    if (primaryBtn) {
      if (sel.type === "text") {
        primaryBtn.textContent = "改字";
      } else if (sel.type === "image") {
        primaryBtn.textContent = "换图";
      } else if (sel.type === "shape" && ["thoughtBubble", "speechBubble", "cloudBubble"].includes(sel.shape)) {
        primaryBtn.textContent = "翻转";
      } else if (sel.type === "doodle") {
        primaryBtn.textContent = "继续画";
      } else {
        primaryBtn.textContent = "居中";
      }
    }
  }

  // Mobile Dock tabs
  document.querySelectorAll("#mobile-dock .dock-btn[data-dock]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.dock;
      if (getMobilePane() === target && getMobileSheetState() !== "closed") {
        setMobileSheetState("closed");
      } else {
        setMobilePane(target, "half");
      }
    });
  });

  // Mobile Sheet Handle tap & swipe
  const sheetBar = $("mobile-sheet-bar");
  const sheetGrab = $("btn-mobile-sheet-grab");
  const sheetClose = $("btn-mobile-sheet-close");
  if (sheetGrab) {
    sheetGrab.addEventListener("click", () => {
      const cur = getMobileSheetState();
      setMobileSheetState(cur === "half" ? "full" : cur === "full" ? "closed" : "half");
    });
  }
  if (mobileExpandBtn) {
    mobileExpandBtn.addEventListener("click", () => {
      setMobileSheetState(getMobileSheetState() === "full" ? "half" : "full");
    });
  }
  if (sheetClose) {
    sheetClose.addEventListener("click", () => setMobileSheetState("closed"));
  }
  if (sheetBar) {
    let sheetDragStartY = null;
    sheetBar.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".mobile-sheet-btn")) return;
      sheetDragStartY = e.clientY;
    });
    sheetBar.addEventListener("pointerup", (e) => {
      if (sheetDragStartY === null) return;
      const dy = e.clientY - sheetDragStartY;
      sheetDragStartY = null;
      if (Math.abs(dy) < 22) return;
      const cur = getMobileSheetState();
      if (dy < -22) {
        setMobileSheetState(cur === "closed" ? "half" : "full");
      } else if (dy > 22) {
        setMobileSheetState(cur === "full" ? "half" : "closed");
      }
    });
  }

  // Mobile Quick Selection Bar actions
  $("msel-primary")?.addEventListener("click", () => {
    const sel = getSelected();
    if (!sel) return;
    if (sel.type === "text") {
      openMobileTextEditor();
    } else if (sel.type === "image") {
      triggerImagePick(sel.id);
    } else if (sel.type === "shape" && ["thoughtBubble", "speechBubble", "cloudBubble"].includes(sel.shape)) {
      commitChange(() => {
        sel.flipX = !sel.flipX;
      });
    } else if (sel.type === "doodle") {
      enterDrawMode(sel.id);
    } else {
      const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
      commitChange(() => {
        sel.cx = Math.round(widthDots / 2);
        sel.cy = Math.round(heightDots / 2);
      });
    }
  });
  $("msel-paste")?.addEventListener("click", () => pasteFromClipboard());
  $("msel-props")?.addEventListener("click", () => setMobilePane("inspector", "half"));
  $("msel-dup")?.addEventListener("click", () => duplicateSelected());
  $("msel-del")?.addEventListener("click", () => deleteSelected());

  // Mobile Paper Popover toggle
  function setMobilePaperOpen(open) {
    if (!paperBar || !mobilePaperTrigger) return;
    paperBar.classList.toggle("is-open", open);
    mobilePaperTrigger.setAttribute("aria-expanded", String(open));
  }
  if (mobilePaperTrigger) {
    mobilePaperTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      setMobilePaperOpen(!paperBar.classList.contains("is-open"));
    });
  }
  document.querySelectorAll("[data-paper]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isMobileLayout()) setMobilePaperOpen(false);
    });
  });

  // Touch-friendly toggle for Compat & Shortcut popovers
  document.querySelectorAll(".compat-trigger, .shortcut-trigger").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const wrap = trigger.parentElement;
      if (!wrap) return;
      const next = !wrap.classList.contains("is-open");
      document.querySelectorAll(".compat-wrap.is-open, .shortcut-wrap.is-open").forEach((w) => w.classList.remove("is-open"));
      wrap.classList.toggle("is-open", next);
    });
  });

  document.addEventListener("click", (e) => {
    if (paperBar?.classList.contains("is-open") && !paperBar.contains(e.target) && e.target !== mobilePaperTrigger) {
      setMobilePaperOpen(false);
    }
    if (!e.target.closest?.(".compat-wrap, .shortcut-wrap")) {
      document.querySelectorAll(".compat-wrap.is-open, .shortcut-wrap.is-open").forEach((w) => w.classList.remove("is-open"));
    }
  });

  // Explicit Clipboard Read & Paste/Replace (essential for Android touchscreens without Cmd+V)
  async function pasteFromClipboard() {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
      report("当前浏览器不支持读取剪贴板，请直接选图", "error");
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      let imgBlob = null;
      let imgMime = "image/png";
      let plainText = "";

      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith("image/"));
        if (imgType) {
          imgBlob = await item.getType(imgType);
          imgMime = imgType;
          break;
        }
        if (!plainText && item.types.includes("text/plain")) {
          const textBlob = await item.getType("text/plain");
          plainText = (await textBlob.text()).trim();
        }
      }

      if (imgBlob) {
        if (drawSession.active) exitDrawMode();
        const ext = imgMime.includes("jpeg") ? "jpg" : imgMime.includes("webp") ? "webp" : "png";
        const file = new File([imgBlob], `clipboard.${ext}`, { type: imgMime });
        const sel = getSelected();
        const wasReplacing = Boolean(sel && sel.type === "image");
        replacingImageId = wasReplacing ? sel.id : null;
        await insertImageFile(file);
        report(wasReplacing ? "已粘贴替换图片" : "已粘贴图片", printer?.gatt.connected ? "connected" : "idle");
        return;
      }

      const sel = getSelected();
      if (plainText && (!sel || sel.type !== "image")) {
        if (drawSession.active) exitDrawMode();
        const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
        const textEl = M1Templates.createTextElement({
          text: plainText.slice(0, 120),
          cx: Math.round(widthDots / 2),
          cy: Math.round(heightDots / 2),
          w: Math.round(widthDots * 0.72),
          h: Math.round(heightDots * 0.34),
          fontSize: 22,
          autoFit: true,
        });
        commitChange(() => {
          doc.elements.push(textEl);
          selectedId = textEl.id;
        });
        report("已粘贴剪贴板文字");
        return;
      }

      report("剪贴板里没有图片", "error");
    } catch (err) {
      if (err?.name === "NotAllowedError") {
        report("请允许浏览器读取剪贴板权限", "error");
      } else {
        report("剪贴板读取失败，请点击「图片」从相册选取", "error");
      }
    }
  }

  $("tb-paste-clip")?.addEventListener("click", () => pasteFromClipboard());
  $("btn-paste-replace-image")?.addEventListener("click", () => pasteFromClipboard());

  $("btn-close-webview-banner")?.addEventListener("click", () => {
    if (webviewBanner) webviewBanner.hidden = true;
  });

  // --- Drag & Drop / Clipboard Paste / Keyboard Shortcuts ---

  function hitImageAtClientPos(clientX, clientY) {
    const vpRect = viewport.getBoundingClientRect();
    if (clientX < vpRect.left || clientX > vpRect.right || clientY < vpRect.top || clientY > vpRect.bottom) {
      return null;
    }
    const rect = paperSurface.getBoundingClientRect();
    const pt = {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
    const hit = hitTestTopElement(pt.x, pt.y);
    return hit && hit.type === "image" ? hit : null;
  }

  let dragCounter = 0;
  window.addEventListener("dragenter", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      dragCounter++;
      dropOverlay.textContent = "松手插入图片或模板 JSON";
      dropOverlay.hidden = false;
    }
  });
  window.addEventListener("dragleave", () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dropOverlay.hidden = true;
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      e.preventDefault();
      const targetImg = hitImageAtClientPos(e.clientX, e.clientY);
      dropOverlay.textContent = targetImg ? "松手原位替换此图片" : "松手插入图片或模板 JSON";
    }
  });
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.hidden = true;
    dropOverlay.textContent = "松手插入图片或模板 JSON";
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    if (drawSession.active) exitDrawMode();
    if (f.name.endsWith(".json") || f.type === "application/json") {
      try {
        const text = await f.text();
        importTemplateFromJsonText(text, true);
      } catch (err) {
        report(`导入失败：${err.message}`, "error");
      }
    } else if (f.type.startsWith("image/")) {
      const targetImg = hitImageAtClientPos(e.clientX, e.clientY);
      replacingImageId = targetImg ? targetImg.id : null;
      insertImageFile(f);
    }
  });

  window.addEventListener("paste", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const items = e.clipboardData?.items;
    const files = e.clipboardData?.files;
    let file = null;
    if (items && items.length) {
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          file = item.getAsFile();
          if (file) break;
        }
      }
    }
    if (!file && files && files.length) {
      for (const f of files) {
        if (f.type && f.type.startsWith("image/")) {
          file = f;
          break;
        }
      }
    }
    if (file) {
      e.preventDefault();
      if (drawSession.active) exitDrawMode();
      const sel = getSelected();
      replacingImageId = sel && sel.type === "image" ? sel.id : null;
      insertImageFile(file);
    }
  });

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inTextField = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const meta = e.metaKey || e.ctrlKey;

    if (e.key === "Escape") {
      if (densityWrap.classList.contains("is-open")) {
        setConcPopoverOpen(false);
        return;
      }
      if (exportWrap.classList.contains("is-open")) {
        setExportPopoverOpen(false);
        return;
      }
      if (drawSession.active) {
        exitDrawMode();
        return;
      }
    }

    if (meta && e.key.toLowerCase() === "z" && !inTextField) {
      e.preventDefault();
      if (drawSession.active) {
        if (!e.shiftKey) undoLastDrawStroke();
        return;
      }
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (meta && e.key.toLowerCase() === "d" && !inTextField) {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (inTextField) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      if (getSelected()) {
        e.preventDefault();
        deleteSelected();
      }
    } else if (e.key === "Escape") {
      selectedId = null;
      syncInspector();
      syncLayersList();
      syncCellInputsSelection();
      renderOverlayAndHandles();
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      const sel = getSelected();
      if (!sel) return;
      e.preventDefault();
      const step = e.shiftKey ? DOTS_PER_MM : 1;
      const wasOff = isElementOffCanvas(sel);
      mutateSoft(() => {
        let nx = sel.cx;
        let ny = sel.cy;
        if (e.key === "ArrowLeft") nx -= step;
        if (e.key === "ArrowRight") nx += step;
        if (e.key === "ArrowUp") ny -= step;
        if (e.key === "ArrowDown") ny += step;
        const clamped = clampToPasteboard(sel, nx, ny);
        sel.cx = Math.round(clamped.cx * 2) / 2;
        sel.cy = Math.round(clamped.cy * 2) / 2;
      });
      syncTransformInputsOnly(sel);
      if (wasOff !== isElementOffCanvas(sel)) {
        syncLayersList();
      }
    }
  });

  window.addEventListener("resize", () => {
    const tag = document.activeElement?.tagName;
    if (isMobileLayout() && (tag === "INPUT" || tag === "TEXTAREA")) return;
    if (autoFitZoom) applyZoom();
    const sel = getSelected();
    if (sel && sel.type === "image") renderCurveWidget(sel);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (autoFitZoom) applyZoom();
    });
  }

  // --- Full Sync ---

  function syncPaperInputs() {
    widthSelect.value = String(doc.paper.widthMm);
    heightInput.value = String(doc.paper.heightMm);
    if (mobilePaperLabel) {
      mobilePaperLabel.textContent = `${doc.paper.widthMm}×${doc.paper.heightMm}`;
    }
    document.querySelectorAll("[data-paper]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.paper === `${doc.paper.widthMm}x${doc.paper.heightMm}`);
    });
    syncCalibrationUI();
  }

  function syncAllUI() {
    syncPaperInputs();
    renderGridPanel();
    renderTemplatesLists();
    syncLayersList();
    syncInspector();
    syncMobileSheetHeader();
    renderCanvasOnly();
  }

  // Initialize static pickers & studio
  initCurvePresets();
  initFramePicker();
  renderStickerGrid();
  initAssetLibrary();
  syncDrawBarUI();

  if (!navigator.bluetooth) {
    const ua = navigator.userAgent || "";
    const isInAppWebView = /MicroMessenger|QQ\/|DingTalk|Lark|Feishu|Weibo|AlipayClient/i.test(ua);
    if (isInAppWebView && webviewBanner) {
      webviewBanner.hidden = false;
      report("请用 Chrome 打开启用蓝牙", "error");
    } else if (window.isSecureContext === false) {
      report("蓝牙需 HTTPS 或本机 Chrome", "error");
    } else {
      report("当前浏览器不支持蓝牙", "error");
    }
  }

  // Register lightweight PWA Service Worker on HTTP/HTTPS
  if (
    "serviceWorker" in navigator &&
    (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  syncAllUI();
})();

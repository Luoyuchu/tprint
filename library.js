"use strict";

const M1Library = (() => {
  const MANIFEST_URL = "assets/library/manifest.json";

  const FALLBACK_MANIFEST = {
    version: 1,
    categories: [
      { id: "all", label: "全部" },
      { id: "mutsumi", label: "好模型" },
      { id: "ai-chibi", label: "AI 贴纸" },
      { id: "meme", label: "表情包" },
    ],
    items: [
      {
        id: "mutsumi-gemini",
        name: "Gemini",
        category: "mutsumi",
        file: "assets/library/mutsumi-gemini.webp",
        width: 502,
        height: 560,
        defaultMode: "lineartAtkinson",
        meme: { bubble: "thoughtBubble", text: "我是好模型" },
      },
      {
        id: "mutsumi-claude",
        name: "Claude",
        category: "mutsumi",
        file: "assets/library/mutsumi-claude.webp",
        width: 502,
        height: 560,
        defaultMode: "lineartAtkinson",
        meme: { bubble: "thoughtBubble", text: "我是好模型" },
      },
      {
        id: "mutsumi-gpt",
        name: "GPT",
        category: "mutsumi",
        file: "assets/library/mutsumi-gpt.webp",
        width: 489,
        height: 560,
        defaultMode: "lineartAtkinson",
        meme: { bubble: "thoughtBubble", text: "我是好模型" },
      },
      {
        id: "mutsumi-deepseek",
        name: "DeepSeek",
        category: "mutsumi",
        file: "assets/library/mutsumi-deepseek.webp",
        width: 533,
        height: 560,
        defaultMode: "lineartAtkinson",
        meme: { bubble: "thoughtBubble", text: "我是好模型" },
      },
      {
        id: "chibi-gpt",
        name: "GPT 龙角",
        category: "ai-chibi",
        file: "assets/library/chibi-gpt.webp",
        width: 560,
        height: 560,
        defaultMode: "lineartAtkinson",
      },
      {
        id: "chibi-claude",
        name: "Claude 抱书",
        category: "ai-chibi",
        file: "assets/library/chibi-claude.webp",
        width: 560,
        height: 560,
        defaultMode: "lineartAtkinson",
      },
      {
        id: "chibi-grok",
        name: "Grok 双马尾",
        category: "ai-chibi",
        file: "assets/library/chibi-grok.webp",
        width: 560,
        height: 559,
        defaultMode: "lineartAtkinson",
      },
      {
        id: "chibi-gemini-jiqi",
        name: "Gemini 极其",
        category: "ai-chibi",
        file: "assets/library/chibi-gemini-jiqi.webp",
        width: 560,
        height: 560,
        defaultMode: "lineartAtkinson",
      },
      {
        id: "clawd-crab",
        name: "Claw'd",
        category: "ai-chibi",
        file: "assets/library/clawd-crab.webp",
        width: 512,
        height: 352,
        defaultMode: "atkinson",
      },
      {
        id: "meme-shrug",
        name: "Q版摊手",
        category: "meme",
        file: "assets/library/meme-shrug.webp",
        width: 560,
        height: 440,
        defaultMode: "atkinson",
      },
    ],
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function cloneManifest(manifest) {
    return {
      version: Number(manifest.version) || 1,
      categories: manifest.categories.map((cat) => ({
        id: String(cat.id),
        label: String(cat.label),
      })),
      items: manifest.items.map((item) => ({
        id: String(item.id),
        name: String(item.name),
        category: String(item.category),
        file: String(item.file),
        width: Number(item.width) || 560,
        height: Number(item.height) || 560,
        defaultMode: item.defaultMode ? String(item.defaultMode) : "lineartAtkinson",
        ...(item.meme && typeof item.meme === "object"
          ? {
              meme: {
                bubble: String(item.meme.bubble || "thoughtBubble"),
                text: String(item.meme.text || "我是好模型"),
              },
            }
          : {}),
      })),
    };
  }

  function normalizeManifest(raw) {
    if (!raw || typeof raw !== "object") {
      return cloneManifest(FALLBACK_MANIFEST);
    }
    const rawCats = Array.isArray(raw.categories) ? raw.categories : [];
    const categories = rawCats
      .filter((c) => c && typeof c === "object" && c.id && c.label)
      .map((c) => ({ id: String(c.id), label: String(c.label) }));

    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const items = rawItems
      .filter((it) => it && typeof it === "object" && it.id && it.file)
      .map((it) => ({
        id: String(it.id),
        name: String(it.name || it.id),
        category: String(it.category || "mutsumi"),
        file: String(it.file),
        width: Math.max(1, Math.round(Number(it.width) || 560)),
        height: Math.max(1, Math.round(Number(it.height) || 560)),
        defaultMode: typeof it.defaultMode === "string" && it.defaultMode ? it.defaultMode : "lineartAtkinson",
        ...(it.meme && typeof it.meme === "object"
          ? {
              meme: {
                bubble: typeof it.meme.bubble === "string" && it.meme.bubble ? it.meme.bubble : "thoughtBubble",
                text: typeof it.meme.text === "string" ? it.meme.text : "我是好模型",
              },
            }
          : {}),
      }));

    if (items.length === 0) {
      return cloneManifest(FALLBACK_MANIFEST);
    }

    const finalCategories =
      categories.length > 0
        ? categories
        : FALLBACK_MANIFEST.categories.map((c) => ({ ...c }));
    if (!finalCategories.some((c) => c.id === "all")) {
      finalCategories.unshift({ id: "all", label: "全部" });
    }

    return {
      version: Number(raw.version) || 1,
      categories: finalCategories,
      items,
    };
  }

  let cachedManifest = cloneManifest(FALLBACK_MANIFEST);
  let manifestPromise = null;

  // Map<filePath, { dataUrl, width, height, img }>
  const imageAssetCache = new Map();
  // Map<filePath, Promise<{ dataUrl, width, height }>>
  const pendingLoads = new Map();

  function isHttpOrigin() {
    if (typeof window === "undefined" || !window.location) return false;
    const proto = window.location.protocol;
    return proto === "http:" || proto === "https:";
  }

  function getCachedManifest() {
    return cloneManifest(cachedManifest);
  }

  function getItemById(id) {
    if (!id) return null;
    const found = cachedManifest.items.find((it) => it.id === id);
    return found ? { ...found, ...(found.meme ? { meme: { ...found.meme } } : {}) } : null;
  }

  async function getManifest(options = {}) {
    const forceRefresh = Boolean(options && options.forceRefresh);
    if (!forceRefresh && manifestPromise) {
      return manifestPromise.then((m) => cloneManifest(m));
    }

    if (!isHttpOrigin() || typeof fetch !== "function") {
      return cloneManifest(cachedManifest);
    }

    const task = (async () => {
      try {
        const res = await fetch(MANIFEST_URL, { cache: "no-cache" });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();
        cachedManifest = normalizeManifest(json);
      } catch {
        // Keep fallback/cached manifest cleanly when offline or on file://
      }
      return cachedManifest;
    })();

    manifestPromise = task;
    const resolved = await task;
    return cloneManifest(resolved);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string" && reader.result.startsWith("data:")) {
          resolve(reader.result);
        } else {
          reject(new Error("素材编码失败"));
        }
      };
      reader.onerror = () => reject(new Error("读取素材数据失败"));
      reader.readAsDataURL(blob);
    });
  }

  function decodeImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          reject(new Error("素材图片尺寸无效"));
        }
      };
      img.onerror = () => reject(new Error("素材图片解码失败"));
      img.src = src;
    });
  }

  function registerWithRenderer(dataUrl, img) {
    if (typeof M1Renderer !== "undefined" && M1Renderer && typeof M1Renderer.registerImage === "function") {
      M1Renderer.registerImage(dataUrl, img);
    }
  }

  async function loadViaImageFallback(file, item) {
    const img = await decodeImage(file);
    const width = img.naturalWidth || Number(item?.width) || 560;
    const height = img.naturalHeight || Number(item?.height) || 560;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/png");
      const readyImg = await decodeImage(dataUrl);
      registerWithRenderer(dataUrl, readyImg);
      return { dataUrl, width, height, img: readyImg };
    } catch {
      throw new Error(
        "当前为 file:// 本地打开，浏览器禁止读取素材像素；请通过本地 HTTP 服务（如 python3 -m http.server）或在线页面打开后使用素材库"
      );
    }
  }

  async function loadAssetImage(itemOrId) {
    const item =
      typeof itemOrId === "string"
        ? getItemById(itemOrId)
        : itemOrId && typeof itemOrId === "object"
          ? itemOrId
          : null;

    if (!item || !item.file) {
      throw new Error("无效的素材项");
    }

    const file = String(item.file);
    const cached = imageAssetCache.get(file);
    if (cached) {
      registerWithRenderer(cached.dataUrl, cached.img);
      return {
        dataUrl: cached.dataUrl,
        width: cached.width,
        height: cached.height,
      };
    }

    if (pendingLoads.has(file)) {
      return pendingLoads.get(file);
    }

    const loadTask = (async () => {
      try {
        let loaded = null;
        if (typeof fetch === "function") {
          try {
            const res = await fetch(file);
            if (!res.ok) {
              throw new Error(`HTTP ${res.status}`);
            }
            const blob = await res.blob();
            const dataUrl = await blobToDataUrl(blob);
            const img = await decodeImage(dataUrl);
            const width = img.naturalWidth || Number(item.width) || 560;
            const height = img.naturalHeight || Number(item.height) || 560;
            registerWithRenderer(dataUrl, img);
            loaded = { dataUrl, width, height, img };
          } catch (fetchErr) {
            if (!isHttpOrigin()) {
              loaded = await loadViaImageFallback(file, item);
            } else {
              throw fetchErr;
            }
          }
        } else {
          loaded = await loadViaImageFallback(file, item);
        }

        imageAssetCache.set(file, loaded);
        return {
          dataUrl: loaded.dataUrl,
          width: loaded.width,
          height: loaded.height,
        };
      } finally {
        pendingLoads.delete(file);
      }
    })();

    pendingLoads.set(file, loadTask);
    return loadTask;
  }

  function resolvePaperDots(paper) {
    if (typeof M1Templates !== "undefined" && M1Templates && typeof M1Templates.paperToDots === "function") {
      return M1Templates.paperToDots(paper || { widthMm: 40, heightMm: 30 });
    }
    const widthMm = clamp(Number(paper?.widthMm) || 40, 20, 50);
    const heightMm = clamp(Math.round(Number(paper?.heightMm) || 30), 20, 80);
    return {
      widthMm,
      heightMm,
      widthDots: Math.min(384, Math.round(widthMm * 8)),
      heightDots: Math.round(heightMm * 8),
    };
  }

  /**
   * Build the 3 independent, editable elements for a Mutsumi "我是好模型" meme composition,
   * scaled proportionally to any thermal paper size (40x30, 40x40, 40x60, 50x30, etc.):
   *   [0] Transparent chibi head image (lower-right, peeking from bottom-right edge)
   *   [1] Vector thought/speech bubble shape (upper-left, pointing toward head)
   *   [2] Editable text centered inside the bubble's oval body
   */
  function buildMemeElements(itemOrId, paper, imgAsset) {
    const item =
      typeof itemOrId === "string"
        ? getItemById(itemOrId) || {}
        : itemOrId && typeof itemOrId === "object"
          ? itemOrId
          : {};

    const { widthDots: W, heightDots: H } = resolvePaperDots(paper);
    const aspect = W / Math.max(1, H);

    const natW = Math.max(1, Math.round(Number(imgAsset?.width) || Number(item.width) || 502));
    const natH = Math.max(1, Math.round(Number(imgAsset?.height) || Number(item.height) || 560));
    const imgAspect = clamp(natW / natH, 0.4, 2.5);
    const margin = Math.round(clamp(Math.min(W, H) * 0.035, 6, 14));

    // 1) Chibi head peeking cleanly from the bottom-right corner
    let maxHeadW;
    let maxHeadH;
    if (aspect < 0.85) {
      // Portrait (e.g. 40x60, 50x80)
      maxHeadW = W * 0.74;
      maxHeadH = H * 0.56;
    } else if (aspect <= 1.15) {
      // Square (e.g. 40x40)
      maxHeadW = W * 0.62;
      maxHeadH = H * 0.68;
    } else {
      // Landscape (e.g. 40x30, 50x30, 30x20)
      maxHeadW = W * 0.54;
      maxHeadH = H * 0.79;
    }

    const headH = Math.max(48, Math.round(Math.min(maxHeadH, maxHeadW / imgAspect)));
    const headW = Math.max(44, Math.round(headH * imgAspect));
    // Compensate for ~1.1% transparent edge padding so artwork kisses bottom-right cleanly
    const bleedX = Math.round(headW * 0.012);
    const bleedY = Math.round(headH * 0.012);
    const headCx = Math.round(W + bleedX - headW / 2);
    const headCy = Math.round(H + bleedY - headH / 2);
    const headLeft = headCx - headW / 2;
    const headTop = headCy - headH / 2;

    // 2) Vector thought bubble in upper-left pointing smoothly down-right toward chibi head
    let bubbleW;
    let bubbleH;
    let bubbleLeft;
    let bubbleTop;

    if (aspect < 0.85) {
      // Portrait: generous bubble above the head
      bubbleW = Math.round(W * 0.76);
      bubbleH = Math.round(
        clamp(Math.min(headTop - margin * 1.1, bubbleW * 0.74), H * 0.28, H * 0.42)
      );
      bubbleLeft = Math.round(clamp(margin + W * 0.02, 6, W - bubbleW - margin));
      bubbleTop = Math.round(Math.max(margin, headTop - bubbleH + Math.round(H * 0.025)));
    } else if (aspect <= 1.15) {
      // Square: classic 1:1 Mutsumi proportions
      bubbleW = Math.round(W * 0.64);
      bubbleH = Math.round(H * 0.5);
      bubbleLeft = margin;
      bubbleTop = margin;
    } else {
      // Landscape: stretch bubble across upper-left to meet head's forehead
      bubbleW = Math.round(clamp(Math.max(W * 0.56, headLeft + W * 0.05), W * 0.52, W * 0.64));
      bubbleH = Math.round(clamp(H * 0.58, 72, H * 0.66));
      bubbleLeft = margin;
      bubbleTop = margin;
    }

    const bubbleCx = Math.round(bubbleLeft + bubbleW / 2);
    const bubbleCy = Math.round(bubbleTop + bubbleH / 2);

    // 3) Editable text centered inside the bubble's upper ~75% oval body
    const bubbleShape =
      item.meme && typeof item.meme.bubble === "string" && item.meme.bubble
        ? item.meme.bubble
        : "thoughtBubble";
    const memeText =
      item.meme && typeof item.meme.text === "string" && item.meme.text.trim()
        ? item.meme.text
        : "我是好模型";

    const textW = Math.max(48, Math.round(bubbleW * 0.72));
    const textH = Math.max(24, Math.round(bubbleH * 0.42));
    const textCx = bubbleCx;
    const textCy = Math.round(bubbleTop + bubbleH * 0.375);

    const charCount = Math.max(2, Array.from(memeText.trim()).length);
    const startFontSize = Math.round(
      clamp(Math.min((textW - 6) / (charCount * 1.04), (textH - 4) * 0.68), 14, 34)
    );

    const headEl = M1Templates.createImageElement({
      dataUrl: imgAsset?.dataUrl || "",
      naturalWidth: natW,
      naturalHeight: natH,
      cx: headCx,
      cy: headCy,
      w: headW,
      h: headH,
      mode: item.defaultMode || "lineartAtkinson",
      sharpen: true,
      frame: "none",
      lockAspect: true,
    });

    const bubbleEl = M1Templates.createShapeElement({
      shape: bubbleShape,
      cx: bubbleCx,
      cy: bubbleCy,
      w: bubbleW,
      h: bubbleH,
      strokeWidth: 2.5,
      flipX: false,
      tone: "black",
    });

    const textEl = M1Templates.createTextElement({
      text: memeText,
      cx: textCx,
      cy: textCy,
      w: textW,
      h: textH,
      fontFamily: "system",
      fontSize: startFontSize,
      fontWeight: 600,
      align: "center",
      lineHeight: 1.2,
      padding: 2,
      autoFit: true,
      tone: "black",
      bgTone: "none",
    });

    return [headEl, bubbleEl, textEl];
  }

  return {
    MANIFEST_URL,
    FALLBACK_MANIFEST,
    getManifest,
    getCachedManifest,
    getItemById,
    loadAssetImage,
    buildMemeElements,
  };
})();

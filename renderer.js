"use strict";

const M1Renderer = (() => {
  const FONT_STACKS = {
    system: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
    song: '"Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif',
    kai: '"Kaiti SC", "STKaiti", "BiauKai", cursive, serif',
    mono: '"SF Mono", "Menlo", "PingFang SC", ui-monospace, monospace',
  };

  // Visual preview gray values matching real M1 203 DPI thermal paper output
  const TONE_PREVIEW_HEX = {
    white: "#ffffff",
    pale: "#dadada",
    light: "#b5b5b5",
    mid: "#7e7e7e",
    dark: "#474747",
    black: "#000000",
  };

  // Genuine Ulichney 32x32 Void-and-Cluster Blue-Noise dither matrix (1024 bytes, base64 encoded)
  const BLUE_NOISE_32_B64 =
    "Qch93zGOVu3MZqp8w4ia+XjHVYZB6nEvwAK0Rrs3BesosAlPbBi4KH0DTf0/EkvTMhrxBbEhooPlVncl+n/PjOBolLvlnthEl7vXIZ/LZrCCo23blFzUSByc2qgTYUulEkryHj17CmX0MolZcecsC+w/wU8v+wm17mgxj+fEIXbLMn/OXfunwlERrvEGqIzZXh+REbh+Y4s7yghObzqz+GGtmQW2NiWD4mzORn40U7V3y/Nv3kHNFal4/rXUmAKKJt1R6G6T2xWhLY4c4L74FEegNFajJJf1K1mIFilY7ETAEnchRchadUDrxl6bayeJ4wKA0Q7nc0y51j6c332vbZ/9jK/wCqX3uAFMrRA70KRjv/0ssmDDBJId7GrBNQ7aKTxb1S+ETiqUZ4X7ynjxUB8+bZNIhznwfFytB032klKCugObab/kEcbfMyBJlgy3hd+nGu3NI5vYMMh7piJnzfNy3EkcqHNfQHyiuWLjL27JB1W6eA2ralAW/EKK4bISRiSP7ss4/pjUGfUF0n+s6zqa9zNi4UL0vqBl2gtZNZu8YK4OWYYTK65TbJBBJFYUZNkdiNKXKoQBOI4mwvBt1QfiOXWe203lhb803sef/sSTd0eqCFKzcMrprHRPkyh8VIjF9yesx2QK7x55XwyDSim07l3D/R3kW0ca1bcUpv4xoRhKawE9eqZJlrPzMLvjAdM0FnWLN50NhfpkO+pIybRi7IC+6JD5LdFaEEOocVqYfmmi4EfXa8KnLJgEiXMbjgbPLpkbVLEYg7rgj9QV70DC9SS5CqwjUc92473RW+bXdkaqX8w52W7nNWsgUoEsrxBVO4Jc+JDmPBVXRSakOFS39w/kdooMmUkDpfm/nthlj8zmnMYxcAKE9q2VcPoToB9okUIl/8Bg8sd5WjoHS/8ieQZoG03No7xmIN0IxYDtyS7dvJ9PGqkqhxfQjeVyuqND1bPvleEqRNaNNrRhPJRzUIEAY9J7Qty3TvAjsDMXXusohzpjF35dDfJShugZvQvWpvQ2su6SDW43nWKB2ZLEf1GrEMX0sJrAcKQn0Epl/EAib4wTLluk+cEEzEQP7zkDz/tykUgw0x4/3AB6qx6NsVzO5lPD3oAmVXriqld0tmaXHFjbBHlX/5W4V/I15HTED5k9q3EGPa/pG40t/Jwi6D6yK6HB6YsLai2HxZ4IMlDzKYQZ/JHWaZY+vWkRzk6K13rtQ2cntkvK6RhDYdOp3Hu22mC8TCDJCfVM2II3vgleF8iJFKneNp10rvaBFpA8ZABFpS7hhli1cqIjsepsp/gzmlP6fV8d0g5UK71Y/x+hxvZ1D5046hkw4l0ARZYl0Wq5DNA/lfFni92gbw==";

  const BLUE_NOISE_32 = (() => {
    const bin = atob(BLUE_NOISE_32_B64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  })();

  const IMAGE_MODES = [
    { id: "lineartAtkinson", group: "dither", name: "线稿增强 + Atkinson", badge: "动漫强推", desc: "DoG 锁死眼睛/发丝轮廓 + Atkinson 通透铺色" },
    { id: "atkinson",        group: "dither", name: "Atkinson 精锐抖动",    badge: "通用推荐", desc: "扩散 6/8 误差，高光干净、边缘锐利" },
    { id: "blueNoise",       group: "dither", name: "蓝噪声 Void-and-Cluster", badge: "抗晕染", desc: "32×32 真蓝噪声，零虫纹零网格、胶片颗粒感" },
    { id: "stucki",          group: "dither", name: "Stucki 12 邻域蛇形",   badge: "细腻质感", desc: "大核误差扩散，微反差挺括、暗部层次稳" },
    { id: "floyd",           group: "dither", name: "蛇形防发黑 Floyd",      badge: "照片推荐", desc: "左右交替消除虫纹 + 热敏提亮，光晕渐变顺滑" },
    { id: "halftone45",      group: "dither", name: "45° 聚簇圆点网屏",      badge: "印刷风",   desc: "传统 45° 圆点聚簇，最抗热敏点扩张失真" },
    { id: "bayer",           group: "dither", name: "8×8 漫画有序网点",      badge: "像素风",   desc: "64 级规则网点，工整复古、无随机噪点" },
    { id: "thermal5",        group: "dither", name: "无条纹 5 阶平涂",       badge: "扁平图",   desc: "6 档阶梯量化 + 4×4 均布点，适合简笔画/Logo" },
    { id: "threshold",       group: "dither", name: "纯黑白二值阈值",        badge: "二维码",   desc: "固定硬阈值，零灰阶过渡，适合码与纯文字图" },
    { id: "manga",           group: "style",  name: "日漫网点 + 浓墨描边",   badge: "风格化",   desc: "多层 45° 网点贴纸 + 强黑描边，真·日漫书页感" },
    { id: "lineart",         group: "style",  name: "动漫纯线稿 (钢笔风)",   badge: "风格化",   desc: "XDoG 提取白底钢笔线稿，可做涂色/极简贴纸" },
    { id: "woodcut",         group: "style",  name: "铜版木刻 · 交叉排线",   badge: "风格化",   desc: "±45° 雕版排线交织 + 高光留白，复古版画感" },
    { id: "linocut",         group: "style",  name: "复古橡皮章 / 剪纸版画", badge: "风格化",   desc: "局部自适应黑白色块 + 轮廓雕刻，像手刻橡皮章" },
    { id: "engraving",       group: "style",  name: "钞票雕版横纹",          badge: "风格化",   desc: "4px 变宽平行雕版线 + 轮廓保护，热敏极清晰" },
  ];

  function makeGaussianKernel1D(sigma) {
    const radius = Math.max(1, Math.ceil(sigma * 3));
    const size = radius * 2 + 1;
    const kernel = new Float32Array(size);
    const inv2s2 = 1 / (2 * sigma * sigma);
    let sum = 0;
    for (let i = -radius; i <= radius; i++) {
      const v = Math.exp(-i * i * inv2s2);
      kernel[i + radius] = v;
      sum += v;
    }
    for (let i = 0; i < size; i++) kernel[i] /= sum;
    return { kernel, radius };
  }

  function gaussianBlur2D(src, w, h, sigma) {
    const { kernel, radius } = makeGaussianKernel1D(sigma);
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    // Horizontal pass
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          let sx = x + k;
          if (sx < 0) sx = 0;
          else if (sx >= w) sx = w - 1;
          acc += src[row + sx] * kernel[k + radius];
        }
        tmp[row + x] = acc;
      }
    }
    // Vertical pass
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          let sy = y + k;
          if (sy < 0) sy = 0;
          else if (sy >= h) sy = h - 1;
          acc += tmp[sy * w + x] * kernel[k + radius];
        }
        out[row + x] = acc;
      }
    }
    return out;
  }

  function boxBlur2D(src, w, h, radius) {
    // O(W*H) sliding-window separable box blur (2 passes approximate large Gaussian blur cleanly)
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const win = radius * 2 + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = src[row] * (radius + 1);
      for (let k = 1; k <= radius; k++) sum += src[row + Math.min(w - 1, k)];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / win;
        const left = Math.max(0, x - radius);
        const right = Math.min(w - 1, x + radius + 1);
        sum += src[row + right] - src[row + left];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = tmp[x] * (radius + 1);
      for (let k = 1; k <= radius; k++) sum += tmp[Math.min(h - 1, k) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / win;
        const top = Math.max(0, y - radius);
        const bot = Math.min(h - 1, y + radius + 1);
        sum += tmp[bot * w + x] - tmp[top * w + x];
      }
    }
    return out;
  }

  const BAYER_8X8 = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21],
  ];

  // Isotropic 4x4 threshold rank for stripe-free 5-tone flat posterization on images
  const ISO_4X4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  function sampleIsotropicToneBit(tone, x, y) {
    if (tone === "black") return 1;
    if (tone === "white" || tone === "none") return 0;
    const rank = ISO_4X4[y & 3][x & 3]; // 0..15, completely isotropic (no horizontal/vertical stripe collision)
    if (tone === "pale") return rank < 2 ? 1 : 0;   // 12.5%
    if (tone === "light") return rank < 4 ? 1 : 0;  // 25%
    if (tone === "mid") return rank < 7 ? 1 : 0;    // 43.75% (dot-gain balanced mid gray)
    if (tone === "dark") return rank < 11 ? 1 : 0;  // 68.75%
    return 1;
  }

  function applyUnsharpMask(lum, tw, th, amount = 0.85) {
    // Fast 3x3 box-blur unsharp mask to preserve eyes, lineart, and fine text at 203 DPI
    const out = new Float32Array(tw * th);
    for (let y = 0; y < th; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y + 1 < th ? y + 1 : th - 1;
      for (let x = 0; x < tw; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x + 1 < tw ? x + 1 : tw - 1;
        const center = lum[y * tw + x];
        const blur =
          (lum[ym * tw + xm] + lum[ym * tw + x] + lum[ym * tw + xp] +
           lum[y * tw + xm] + center + lum[y * tw + xp] +
           lum[yp * tw + xm] + lum[yp * tw + x] + lum[yp * tw + xp]) / 9;
        const sharp = center + (center - blur) * amount;
        out[y * tw + x] = sharp < 0 ? 0 : sharp > 255 ? 255 : sharp;
      }
    }
    return out;
  }

  // Hardware-calibrated 5-level thermal dot patterns (in physical printhead coordinates x, y)
  // Verified on HPRT M1 (203 DPI):
  // - black (100%): solid jet black
  // - dark  (~72%): vertical 1px stripes (x%2==0), smooth charcoal gray
  // - mid   (~50%): horizontal 1px stripes (y%2==0), full-head cooling every odd row -> ultra-even gray
  // - light (~30%): 2x2 sparse dots (x%2==0 && y%2==0), clean light gray
  // - pale  (~14%): staggered 12.5% dots, ultra-soft pale gray
  function sampleToneBit(tone, x, y) {
    if (tone === "black") return 1;
    if (tone === "white" || tone === "none") return 0;
    if (tone === "dark") return (x & 1) === 0 ? 1 : 0;
    if (tone === "mid") return (y & 1) === 0 ? 1 : 0;
    if (tone === "light") return (x & 1) === 0 && (y & 1) === 0 ? 1 : 0;
    if (tone === "pale") return ((x + 2 * ((y >> 1) & 1)) & 3) === 0 && (y & 1) === 0 ? 1 : 0;
    return 1;
  }

  function lumaToThermalTone(luma) {
    // 6-band perceptual quantization tuned for M1 thermal dot gain
    if (luma >= 232) return "white";
    if (luma >= 192) return "pale";
    if (luma >= 148) return "light";
    if (luma >= 102) return "mid";
    if (luma >= 52) return "dark";
    return "black";
  }

  const imageCache = new Map();
  const processedImageCache = new Map();

  // Reusable scratch mask canvas to avoid per-frame DOM allocation
  const maskCanvas = document.createElement("canvas");
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

  function ensureMaskSize(w, h) {
    if (maskCanvas.width !== w) maskCanvas.width = w;
    if (maskCanvas.height !== h) maskCanvas.height = h;
  }

  function loadImageFromDataUrl(dataUrl, onLoad) {
    if (!dataUrl) return null;
    const cached = imageCache.get(dataUrl);
    if (cached) {
      if (cached.complete && cached.naturalWidth > 0) return cached;
      return null;
    }
    const img = new Image();
    img.onload = () => {
      if (typeof onLoad === "function") onLoad(img);
    };
    img.src = dataUrl;
    imageCache.set(dataUrl, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  function registerImage(dataUrl, img) {
    if (dataUrl && img) {
      imageCache.set(dataUrl, img);
    }
  }

  function degToRad(deg) {
    return ((deg || 0) * Math.PI) / 180;
  }

  function localToWorld(el, lx, ly) {
    const sx = Math.tan(degToRad(el.skewX));
    const sy = Math.tan(degToRad(el.skewY));
    const ux = lx + sx * ly;
    const uy = sy * lx + ly;
    const rad = degToRad(el.rotation);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: el.cx + ux * cos - uy * sin,
      y: el.cy + ux * sin + uy * cos,
    };
  }

  function worldToLocal(el, wx, wy) {
    const dx = wx - el.cx;
    const dy = wy - el.cy;
    const rad = -degToRad(el.rotation);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;

    const sx = Math.tan(degToRad(el.skewX));
    const sy = Math.tan(degToRad(el.skewY));
    const det = 1 - sx * sy;
    if (Math.abs(det) < 1e-4) {
      return { x: rx, y: ry };
    }
    return {
      x: (rx - sx * ry) / det,
      y: (-sy * rx + ry) / det,
    };
  }

  function getElementCorners(el) {
    const hw = el.w / 2;
    const hh = el.h / 2;
    return {
      nw: localToWorld(el, -hw, -hh),
      n: localToWorld(el, 0, -hh),
      ne: localToWorld(el, hw, -hh),
      e: localToWorld(el, hw, 0),
      se: localToWorld(el, hw, hh),
      s: localToWorld(el, 0, hh),
      sw: localToWorld(el, -hw, hh),
      w: localToWorld(el, -hw, 0),
    };
  }

  function getWorldBounds(el) {
    const c = getElementCorners(el);
    const xs = [c.nw.x, c.ne.x, c.se.x, c.sw.x];
    const ys = [c.nw.y, c.ne.y, c.se.y, c.sw.y];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      minX,
      maxX,
      minY,
      maxY,
      w: maxX - minX,
      h: maxY - minY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }

  function hitTestElement(el, px, py, pad = 4) {
    if (el.visible === false) return false;
    const local = worldToLocal(el, px, py);
    const hw = Math.max(8, el.w / 2) + pad;
    const hh = Math.max(8, el.h / 2) + pad;
    return Math.abs(local.x) <= hw && Math.abs(local.y) <= hh;
  }

  function buildFontString(el, sizePx) {
    const stack = FONT_STACKS[el.fontFamily] || FONT_STACKS.system;
    const style = el.italic ? "italic " : "";
    const weight = el.fontWeight || 600;
    return `${style}${weight} ${sizePx}px ${stack}`;
  }

  function measureTextWithSpacing(ctx, text, letterSpacing) {
    if (!text) return 0;
    const base = ctx.measureText(text).width;
    if (!letterSpacing || text.length <= 1) return base;
    return base + letterSpacing * (text.length - 1);
  }

  function wrapLines(ctx, rawText, maxWidth, letterSpacing, vertical) {
    const text = vertical ? rawText.replace(/\r/g, "").split("").join("\n") : rawText.replace(/\r/g, "");
    const paragraphs = text.split("\n");
    const lines = [];
    const safeMax = Math.max(12, maxWidth);

    for (const para of paragraphs) {
      if (!para) {
        lines.push("");
        continue;
      }
      if (measureTextWithSpacing(ctx, para, letterSpacing) <= safeMax) {
        lines.push(para);
        continue;
      }
      const tokens = para.match(/[A-Za-z0-9._-]+|\s+|./gu) || [para];
      let line = "";
      for (const token of tokens) {
        const candidate = line + token;
        if (measureTextWithSpacing(ctx, candidate, letterSpacing) <= safeMax) {
          line = candidate;
          continue;
        }
        if (line.trim()) {
          lines.push(line.replace(/\s+$/u, ""));
          line = "";
        }
        const trimmedToken = token.replace(/^\s+/u, "");
        if (!trimmedToken) continue;
        if (measureTextWithSpacing(ctx, trimmedToken, letterSpacing) <= safeMax) {
          line = trimmedToken;
        } else {
          for (const ch of trimmedToken) {
            if (line && measureTextWithSpacing(ctx, line + ch, letterSpacing) > safeMax) {
              lines.push(line);
              line = ch;
            } else {
              line += ch;
            }
          }
        }
      }
      if (line) lines.push(line);
    }
    return lines.length ? lines : [""];
  }

  function layoutText(ctx, el) {
    const pad = el.padding ?? 4;
    const innerW = Math.max(12, el.w - pad * 2);
    const innerH = Math.max(12, el.h - pad * 2);
    const spacing = el.letterSpacing || 0;
    const lhRatio = el.lineHeight || 1.25;
    const minSize = 9;
    let fontSize = Math.max(minSize, el.fontSize || 22);

    const computeForSize = (size) => {
      ctx.font = buildFontString(el, size);
      const lines = wrapLines(ctx, el.text || "", innerW, spacing, el.vertical);
      const linePx = Math.max(size, Math.ceil(size * lhRatio));
      const totalH = lines.length * linePx - (linePx - size) * 0.2;
      let maxLineW = 0;
      for (const line of lines) {
        const lw = measureTextWithSpacing(ctx, line, spacing);
        if (lw > maxLineW) maxLineW = lw;
      }
      return { size, lines, linePx, totalH, maxLineW };
    };

    let result = computeForSize(fontSize);
    if (el.autoFit && el.text && el.text.trim()) {
      while (fontSize > minSize && (result.totalH > innerH + 1 || result.maxLineW > innerW + 1)) {
        fontSize -= 1;
        result = computeForSize(fontSize);
      }
    }
    return result;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r || 0, Math.min(w, h) / 2));
    ctx.beginPath();
    if (radius <= 0.5) {
      ctx.rect(x, y, w, h);
    } else {
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }

  function applyElementTransform(ctx, el) {
    ctx.translate(el.cx, el.cy);
    if (el.rotation) {
      ctx.rotate(degToRad(el.rotation));
    }
    if (el.skewX || el.skewY) {
      const sx = Math.tan(degToRad(el.skewX));
      const sy = Math.tan(degToRad(el.skewY));
      ctx.transform(1, sy, sx, 1, 0, 0);
    }
  }

  function drawTextLineWithSpacing(ctx, line, x, y, letterSpacing) {
    if (!letterSpacing) {
      ctx.fillText(line, x, y);
      return;
    }
    let cursor = x;
    for (const ch of line) {
      ctx.fillText(ch, cursor, y);
      cursor += ctx.measureText(ch).width + letterSpacing;
    }
  }

  function clampedBounds(el, widthDots, heightDots, pad = 12) {
    const b = getWorldBounds(el);
    const x0 = Math.max(0, Math.floor(b.minX) - pad);
    const y0 = Math.max(0, Math.floor(b.minY) - pad);
    const x1 = Math.min(widthDots, Math.ceil(b.maxX) + pad);
    const y1 = Math.min(heightDots, Math.ceil(b.maxY) + pad);
    return { x0, y0, x1, y1, bw: Math.max(0, x1 - x0), bh: Math.max(0, y1 - y0) };
  }

  // Stamp any mask drawn on maskCtx onto monoBits (1-bit thermal) using hardware-calibrated tone
  function compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, tone, previewCtx) {
    const { x0, y0, x1, y1, bw, bh } = region;
    if (bw <= 0 || bh <= 0) return;

    const imgData = maskCtx.getImageData(x0, y0, bw, bh);
    const d = imgData.data;
    const isWhite = tone === "white";

    for (let ry = 0; ry < bh; ry++) {
      const py = y0 + ry;
      const rowOffset = py * widthDots;
      const mRow = ry * bw;
      for (let rx = 0; rx < bw; rx++) {
        const idx = (mRow + rx) * 4;
        const alpha = d[idx + 3];
        if (alpha === 0) continue;
        // Mask draws black (#000) on transparent; coverage = alpha (or inverted luma)
        const coverage = (alpha / 255) * (255 - (d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114));
        if (255 - coverage < threshold) {
          const px = x0 + rx;
          monoBits[rowOffset + px] = isWhite ? 0 : sampleToneBit(tone, px, py);
        }
      }
    }

    if (previewCtx) {
      // Smooth perceived-gray preview mode
      maskCtx.save();
      maskCtx.globalCompositeOperation = "source-in";
      maskCtx.fillStyle = TONE_PREVIEW_HEX[tone] || "#000000";
      maskCtx.fillRect(x0, y0, bw, bh);
      maskCtx.restore();
      previewCtx.drawImage(maskCanvas, x0, y0, bw, bh, x0, y0, bw, bh);
    }
  }

  function renderTextToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx) {
    const hasText = Boolean(el.text && el.text.length > 0);
    const effectiveBg = el.invert ? "black" : (el.bgTone || "none");
    if (!hasText && !el.border && effectiveBg === "none") return;

    const region = clampedBounds(el, widthDots, heightDots, 18);
    if (region.bw <= 0 || region.bh <= 0) return;
    const hw = el.w / 2;
    const hh = el.h / 2;
    const pad = el.padding ?? 4;

    // 1. Background fill (if invert or bgTone selected)
    if (effectiveBg !== "none") {
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      maskCtx.fillStyle = "#000000";
      drawRoundedRectPath(maskCtx, -hw, -hh, el.w, el.h, el.borderRadius || 4);
      maskCtx.fill();
      maskCtx.restore();
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, effectiveBg, previewCtx);
    }

    // 2. Border stroke (when border enabled and not solid black invert)
    if (el.border && effectiveBg !== "black") {
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      maskCtx.strokeStyle = "#000000";
      maskCtx.lineWidth = el.borderWidth || 1.5;
      const halfStroke = maskCtx.lineWidth / 2;
      drawRoundedRectPath(
        maskCtx,
        -hw + halfStroke,
        -hh + halfStroke,
        Math.max(1, el.w - maskCtx.lineWidth),
        Math.max(1, el.h - maskCtx.lineWidth),
        el.borderRadius || 4
      );
      maskCtx.stroke();
      maskCtx.restore();
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, el.tone || "black", previewCtx);
    }

    // 3. Text glyphs
    if (hasText) {
      const textTone = el.invert || effectiveBg === "black" ? "white" : (el.tone || "black");
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      const layout = layoutText(maskCtx, el);
      maskCtx.font = buildFontString(el, layout.size);
      maskCtx.fillStyle = "#000000";
      maskCtx.textBaseline = "middle";
      maskCtx.textAlign = "left";

      const spacing = el.letterSpacing || 0;
      const blockH = layout.lines.length * layout.linePx;
      const startY = -blockH / 2 + layout.linePx / 2;

      for (let i = 0; i < layout.lines.length; i++) {
        const line = layout.lines[i];
        const lineW = measureTextWithSpacing(maskCtx, line, spacing);
        let drawX;
        if (el.align === "left") {
          drawX = -hw + pad;
        } else if (el.align === "right") {
          drawX = hw - pad - lineW;
        } else {
          drawX = -lineW / 2;
        }
        const drawY = startY + i * layout.linePx;
        drawTextLineWithSpacing(maskCtx, line, drawX, drawY, spacing);

        if (el.underline && line.trim()) {
          const underY = Math.round(drawY + layout.size * 0.48) + 0.5;
          maskCtx.strokeStyle = "#000000";
          maskCtx.lineWidth = Math.max(1, Math.round(layout.size * 0.07));
          maskCtx.beginPath();
          maskCtx.moveTo(drawX, underY);
          maskCtx.lineTo(drawX + lineW, underY);
          maskCtx.stroke();
        }
      }
      maskCtx.restore();
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, textTone, previewCtx);
    }
  }

  function renderShapeToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx) {
    const region = clampedBounds(el, widthDots, heightDots, 12);
    if (region.bw <= 0 || region.bh <= 0) return;

    const hw = el.w / 2;
    const hh = el.h / 2;
    const sw = Math.max(1, el.strokeWidth || 2);

    maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
    maskCtx.save();
    applyElementTransform(maskCtx, el);
    maskCtx.strokeStyle = "#000000";
    maskCtx.fillStyle = "#000000";
    maskCtx.lineWidth = sw;

    if (el.shape === "filledRect") {
      drawRoundedRectPath(maskCtx, -hw, -hh, el.w, el.h, el.borderRadius || 0);
      maskCtx.fill();
    } else if (el.shape === "line" || el.shape === "dashedLine") {
      if (el.shape === "dashedLine") {
        maskCtx.setLineDash([Math.max(4, sw * 2.5), Math.max(3, sw * 2)]);
      }
      const y = sw % 2 === 1 ? 0.5 : 0;
      maskCtx.beginPath();
      maskCtx.moveTo(-hw, y);
      maskCtx.lineTo(hw, y);
      maskCtx.stroke();
      maskCtx.setLineDash([]);
    } else {
      const r = el.shape === "roundRect" ? (el.borderRadius || 8) : 0;
      const half = sw / 2;
      drawRoundedRectPath(maskCtx, -hw + half, -hh + half, Math.max(1, el.w - sw), Math.max(1, el.h - sw), r);
      maskCtx.stroke();
    }
    maskCtx.restore();

    compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, el.tone || "black", previewCtx);
  }

  function processImageToCanvas(img, tw, th, opts) {
    const mode = opts.mode || "lineartAtkinson";
    const threshold = opts.threshold ?? 170;
    const contrastVal = Number(opts.contrast) || 0;
    const invert = Boolean(opts.invert);
    const sharpenOn = opts.sharpen !== false;

    const off = document.createElement("canvas");
    off.width = tw;
    off.height = th;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, tw, th);
    octx.drawImage(img, 0, 0, tw, th);

    const imgData = octx.getImageData(0, 0, tw, th);
    const data = imgData.data;
    const n = tw * th;
    const lumRaw = new Float32Array(n);
    const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
    const shift = 170 - threshold;

    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      const alpha = data[idx + 3] / 255;
      let gray = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      gray = gray * alpha + 255 * (1 - alpha);
      if (contrastVal !== 0) {
        gray = contrastFactor * (gray - 128) + 128;
      }
      if (invert) {
        gray = 255 - gray;
      }
      lumRaw[i] = gray < 0 ? 0 : gray > 255 ? 255 : gray;
    }

    const bits = new Uint8Array(n);
    const lift = (v, gamma) => {
      const s = v + shift;
      const c = s < 0 ? 0 : s > 255 ? 255 : s;
      return Math.pow(c / 255, 1 / gamma) * 255;
    };

    const runAtkinson = (buf) => {
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        for (let x = 0; x < tw; x++) {
          const pos = row + x;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = (oldVal - newVal) / 8;
          if (x + 1 < tw) buf[pos + 1] += err;
          if (x + 2 < tw) buf[pos + 2] += err;
          if (y + 1 < th) {
            if (x > 0) buf[pos + tw - 1] += err;
            buf[pos + tw] += err;
            if (x + 1 < tw) buf[pos + tw + 1] += err;
          }
          if (y + 2 < th) buf[pos + tw * 2] += err;
        }
      }
    };

    const noSharpenModes = new Set(["threshold", "lineartAtkinson", "lineart", "manga", "woodcut", "linocut", "engraving"]);
    const lum = sharpenOn && !noSharpenModes.has(mode) ? applyUnsharpMask(lumRaw, tw, th, 0.85) : lumRaw;

    if (mode === "lineartAtkinson") {
      // Anime/Illustration specialty: DoG dark contour boost + Atkinson shading
      const gSmall = gaussianBlur2D(lumRaw, tw, th, 0.7);
      const gLarge = gaussianBlur2D(lumRaw, tw, th, 1.9);
      const buf = new Float32Array(n);
      const edgeGain = sharpenOn ? 2.15 : 1.45;
      for (let i = 0; i < n; i++) {
        const valley = gLarge[i] > gSmall[i] ? gLarge[i] - gSmall[i] : 0;
        const v = lift(lumRaw[i], 1.38) - valley * edgeGain;
        buf[i] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
      runAtkinson(buf);
    } else if (mode === "atkinson") {
      const buf = new Float32Array(n);
      for (let i = 0; i < n; i++) buf[i] = lift(lum[i], 1.32);
      runAtkinson(buf);
    } else if (mode === "blueNoise") {
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        const bnRow = (y & 31) << 5;
        for (let x = 0; x < tw; x++) {
          const thr = BLUE_NOISE_32[bnRow + (x & 31)] + 0.5;
          if (lift(lum[row + x], 1.48) < thr) bits[row + x] = 1;
        }
      }
    } else if (mode === "stucki") {
      const buf = new Float32Array(n);
      for (let i = 0; i < n; i++) buf[i] = lift(lum[i], 1.50);
      for (let y = 0; y < th; y++) {
        const rev = (y & 1) === 1;
        const xStart = rev ? tw - 1 : 0;
        const xEnd = rev ? -1 : tw;
        const d = rev ? -1 : 1;
        const row = y * tw;
        for (let x = xStart; x !== xEnd; x += d) {
          const pos = row + x;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = (oldVal - newVal) / 42;
          const x1 = x + d, x2 = x + 2 * d, xm1 = x - d, xm2 = x - 2 * d;
          if (x1 >= 0 && x1 < tw) buf[row + x1] += err * 8;
          if (x2 >= 0 && x2 < tw) buf[row + x2] += err * 4;
          if (y + 1 < th) {
            const r1 = row + tw;
            if (xm2 >= 0 && xm2 < tw) buf[r1 + xm2] += err * 2;
            if (xm1 >= 0 && xm1 < tw) buf[r1 + xm1] += err * 4;
            buf[r1 + x] += err * 8;
            if (x1 >= 0 && x1 < tw) buf[r1 + x1] += err * 4;
            if (x2 >= 0 && x2 < tw) buf[r1 + x2] += err * 2;
          }
          if (y + 2 < th) {
            const r2 = row + tw * 2;
            if (xm2 >= 0 && xm2 < tw) buf[r2 + xm2] += err * 1;
            if (xm1 >= 0 && xm1 < tw) buf[r2 + xm1] += err * 2;
            buf[r2 + x] += err * 4;
            if (x1 >= 0 && x1 < tw) buf[r2 + x1] += err * 2;
            if (x2 >= 0 && x2 < tw) buf[r2 + x2] += err * 1;
          }
        }
      }
    } else if (mode === "floyd") {
      const buf = new Float32Array(n);
      for (let i = 0; i < n; i++) buf[i] = lift(lum[i], 1.55);
      for (let y = 0; y < th; y++) {
        const rev = (y & 1) === 1;
        const xStart = rev ? tw - 1 : 0;
        const xEnd = rev ? -1 : tw;
        const dir = rev ? -1 : 1;
        const row = y * tw;
        for (let x = xStart; x !== xEnd; x += dir) {
          const pos = row + x;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = oldVal - newVal;
          const nx = x + dir;
          if (nx >= 0 && nx < tw) buf[pos + dir] += err * (7 / 16);
          if (y + 1 < th) {
            const px = x - dir;
            if (px >= 0 && px < tw) buf[pos + tw - dir] += err * (3 / 16);
            buf[pos + tw] += err * (5 / 16);
            if (nx >= 0 && nx < tw) buf[pos + tw + dir] += err * (1 / 16);
          }
        }
      }
    } else if (mode === "halftone45") {
      const k = (Math.PI / 2.65) * 0.70710678;
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        for (let x = 0; x < tw; x++) {
          const u = (x + y) * k;
          const v = (x - y) * k;
          const thr = (0.5 + 0.25 * (Math.cos(u) + Math.cos(v))) * 255;
          if (lift(lum[row + x], 1.36) < thr) bits[row + x] = 1;
        }
      }
    } else if (mode === "bayer") {
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        const bRow = BAYER_8X8[y & 7];
        for (let x = 0; x < tw; x++) {
          const thr = ((bRow[x & 7] + 0.5) / 64) * 255;
          if (lift(lum[row + x], 1.48) < thr) bits[row + x] = 1;
        }
      }
    } else if (mode === "thermal5") {
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        for (let x = 0; x < tw; x++) {
          const l = Math.max(0, Math.min(255, lum[row + x] + shift));
          bits[row + x] = sampleIsotropicToneBit(lumaToThermalTone(l), x, y);
        }
      }
    } else if (mode === "manga") {
      // Japanese Manga Screentone + Bold Ink Outlines
      const g1 = gaussianBlur2D(lumRaw, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumRaw, tw, th, 2.0);
      const edgeThr = sharpenOn ? 7.6 : 9.8;
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        for (let x = 0; x < tw; x++) {
          const i = row + x;
          const diff = g2[i] - g1[i];
          if (diff < -22.0) {
            bits[i] = 0;
            continue;
          }
          if (diff > edgeThr) {
            bits[i] = 1;
            continue;
          }
          const l = lift(lumRaw[i], 1.25);
          if (l < 42) {
            bits[i] = 1;
          } else if (l < 105) {
            if ((x + y) % 3 === 0 || (x % 3 === 0 && y % 3 === 0)) bits[i] = 1;
          } else if (l < 178) {
            const s = (x + y) & 3;
            const d = (x - y) & 3;
            if ((s === 0 && d === 0) || (s === 2 && d === 2)) bits[i] = 1;
          } else if (l < 216) {
            if (((x + y) & 3) === 0 && ((x - y) & 3) === 0) bits[i] = 1;
          }
        }
      }
    } else if (mode === "lineart") {
      // XDoG Pure Ink Line Drawing / Coloring Sticker
      const g1 = gaussianBlur2D(lumRaw, tw, th, 0.75);
      const g2 = gaussianBlur2D(lumRaw, tw, th, 2.1);
      // Threshold slider tunes line sensitivity cleanly
      const sens = Math.max(2.5, 7.2 + (170 - threshold) * 0.08);
      for (let i = 0; i < n; i++) {
        const edge = g2[i] - g1[i];
        if (edge > sens || (lumRaw[i] < 38 && edge > 2.0) || lumRaw[i] < 16) {
          bits[i] = 1;
        }
      }
    } else if (mode === "woodcut") {
      // Copperplate / Woodcut +/-45° Cross-Hatching
      const g1 = gaussianBlur2D(lumRaw, tw, th, 0.75);
      const g2 = gaussianBlur2D(lumRaw, tw, th, 2.1);
      const sm = gaussianBlur2D(lumRaw, tw, th, 0.6);
      for (let y = 0; y < th; y++) {
        const row = y * tw;
        for (let x = 0; x < tw; x++) {
          const i = row + x;
          const diff = g2[i] - g1[i];
          if (diff < -20.0) {
            bits[i] = 0;
            continue;
          }
          if (diff > 8.5) {
            bits[i] = 1;
            continue;
          }
          const l = sm[i] + shift;
          if (l < 40) {
            bits[i] = 1;
          } else {
            let b = 0;
            if (l < 205 && (x + y) % 5 === 0) b = 1;
            if (l < 142 && (((x - y) % 5) + 5) % 5 === 0) b = 1;
            if (l < 86 && (x + y + 2) % 5 === 0) b = 1;
            bits[i] = b;
          }
        }
      }
    } else if (mode === "linocut") {
      // Rubber Stamp / Linocut Adaptive Block Carving
      const sm = gaussianBlur2D(lumRaw, tw, th, 1.0);
      const g1 = gaussianBlur2D(lumRaw, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumRaw, tw, th, 2.4);
      const localMean = boxBlur2D(boxBlur2D(lumRaw, tw, th, 12), tw, th, 12);
      const cut = 118 - shift * 0.7;
      for (let i = 0; i < n; i++) {
        const diff = g2[i] - g1[i];
        if (diff < -16.0) {
          bits[i] = 0;
          continue;
        }
        if (diff > 7.5) {
          bits[i] = 1;
          continue;
        }
        const adaptive = sm[i] - (localMean[i] - 135) * 0.45;
        if (adaptive < cut) bits[i] = 1;
      }
    } else if (mode === "engraving") {
      // Variable-Width 4px Banknote Engraving Scanlines + Contour Protection
      const g1 = gaussianBlur2D(lumRaw, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumRaw, tw, th, 2.0);
      const period = 4;
      for (let y0 = 0; y0 < th; y0 += period) {
        const y1 = Math.min(th, y0 + period);
        const rowsInStrip = y1 - y0;
        const cy = (y0 + y1 - 1) / 2;
        for (let x = 0; x < tw; x++) {
          let sumL = 0;
          for (let y = y0; y < y1; y++) sumL += lift(lumRaw[y * tw + x], 1.35);
          const darkness = 1 - sumL / (rowsInStrip * 255);
          const norm = Math.max(0, Math.min(1, (darkness - 0.08) / 0.85));
          const halfW = norm * (period * 0.52);
          for (let y = y0; y < y1; y++) {
            const i = y * tw + x;
            const diff = g2[i] - g1[i];
            if (diff < -22.0) bits[i] = 0;
            else if (diff > 10.0) bits[i] = 1;
            else if (Math.abs(y - cy) < halfW) bits[i] = 1;
          }
        }
      }
    } else {
      // threshold
      for (let i = 0; i < n; i++) {
        if (lumRaw[i] < threshold) bits[i] = 1;
      }
    }

    let blackCount = 0;
    for (let i = 0; i < n; i++) {
      const b = bits[i];
      if (b) blackCount++;
      const v = b ? 0 : 255;
      const idx = i * 4;
      data[idx] = data[idx + 1] = data[idx + 2] = v;
      data[idx + 3] = 255;
    }

    octx.putImageData(imgData, 0, 0);
    return { canvas: off, inkRatio: blackCount / n };
  }

  function getProcessedImageCanvas(el, img) {
    const tw = Math.max(4, Math.min(640, Math.round(el.w)));
    const th = Math.max(4, Math.min(640, Math.round(el.h)));
    const sharpenOn = el.sharpen !== false;
    const key = `${el.id}|${el.dataUrl.length}|${tw}x${th}|${el.mode}|${el.threshold}|${el.contrast}|${el.invert}|${sharpenOn}`;
    const existing = processedImageCache.get(key);
    if (existing) return existing;

    if (processedImageCache.size > 48) {
      processedImageCache.clear();
    }

    const res = processImageToCanvas(img, tw, th, el);
    processedImageCache.set(key, res.canvas);
    return res.canvas;
  }

  function renderImageModePreview(dataUrl, tw, th, opts) {
    const img = loadImageFromDataUrl(dataUrl);
    if (!img) return null;
    return processImageToCanvas(img, tw, th, opts);
  }

  function renderImageToBuffer(monoBits, widthDots, heightDots, el, onAsyncLoad, previewCtx) {
    const img = loadImageFromDataUrl(el.dataUrl, onAsyncLoad);
    if (!img) return;

    const region = clampedBounds(el, widthDots, heightDots, 6);
    if (region.bw <= 0 || region.bh <= 0) return;

    const processed = getProcessedImageCanvas(el, img);
    maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
    maskCtx.save();
    applyElementTransform(maskCtx, el);
    maskCtx.imageSmoothingEnabled = false;
    maskCtx.drawImage(processed, -el.w / 2, -el.h / 2, el.w, el.h);
    maskCtx.restore();

    if (previewCtx) {
      previewCtx.drawImage(maskCanvas, region.x0, region.y0, region.bw, region.bh, region.x0, region.y0, region.bw, region.bh);
    }

    const imgData = maskCtx.getImageData(region.x0, region.y0, region.bw, region.bh);
    const d = imgData.data;

    for (let ry = 0; ry < region.bh; ry++) {
      const py = region.y0 + ry;
      const rowOffset = py * widthDots;
      const mRow = ry * region.bw;
      for (let rx = 0; rx < region.bw; rx++) {
        const idx = (mRow + rx) * 4;
        if (d[idx + 3] < 128) continue;
        const px = region.x0 + rx;
        monoBits[rowOffset + px] = d[idx] < 128 ? 1 : 0;
      }
    }
  }

  function drawCutGridToContext(ctx, widthDots, heightDots, grid, colorHex) {
    if (!grid || !grid.enabled || grid.lineStyle === "none") return;

    const geom = M1Templates.computeGridGeometry(widthDots, heightDots, grid);
    const lw = Math.max(1, Math.round(grid.lineWidth || 1));
    const snap = (v) => (lw % 2 === 1 ? Math.floor(v) + 0.5 : Math.round(v));

    ctx.save();
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = lw;
    ctx.lineCap = "butt";

    if (grid.lineStyle === "dashed") {
      ctx.setLineDash([5, 4]);
    } else if (grid.lineStyle === "dotted") {
      ctx.setLineDash([1.5, 3.5]);
    } else {
      ctx.setLineDash([]);
    }

    const x0 = geom.innerX;
    const y0 = geom.innerY;
    const x1 = geom.innerX + geom.innerW;
    const y1 = geom.innerY + geom.innerH;

    const vLines = [];
    for (let c = 1; c < geom.cols; c++) {
      if (geom.gap > 0) {
        const leftEdge = geom.innerX + c * geom.cellW + (c - 1) * geom.gap;
        vLines.push(leftEdge + geom.gap / 2);
      } else {
        vLines.push(geom.innerX + c * geom.cellW);
      }
    }

    const hLines = [];
    for (let r = 1; r < geom.rows; r++) {
      if (geom.gap > 0) {
        const topEdge = geom.innerY + r * geom.cellH + (r - 1) * geom.gap;
        hLines.push(topEdge + geom.gap / 2);
      } else {
        hLines.push(geom.innerY + r * geom.cellH);
      }
    }

    if (grid.lineStyle === "marks") {
      ctx.setLineDash([]);
      const arm = Math.min(7, Math.max(4, Math.floor(Math.min(geom.cellW, geom.cellH) * 0.14)));

      const drawCross = (x, y) => {
        const sx = snap(x);
        const sy = snap(y);
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      };

      for (const vx of vLines) {
        for (const hy of hLines) drawCross(vx, hy);
        const sx = snap(vx);
        ctx.beginPath();
        ctx.moveTo(sx, snap(y0));
        ctx.lineTo(sx, snap(y0 + arm));
        ctx.moveTo(sx, snap(y1 - arm));
        ctx.lineTo(sx, snap(y1));
        ctx.stroke();
      }
      for (const hy of hLines) {
        const sy = snap(hy);
        ctx.beginPath();
        ctx.moveTo(snap(x0), sy);
        ctx.lineTo(snap(x0 + arm), sy);
        ctx.moveTo(snap(x1 - arm), sy);
        ctx.lineTo(snap(x1), sy);
        ctx.stroke();
      }

      if (grid.outerBorder) {
        const corners = [
          [x0, y0, 1, 1],
          [x1, y0, -1, 1],
          [x0, y1, 1, -1],
          [x1, y1, -1, -1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          const sx = snap(cx);
          const sy = snap(cy);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + dx * arm, sy);
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + dy * arm);
          ctx.stroke();
        }
      }
    } else {
      for (const vx of vLines) {
        const sx = snap(vx);
        ctx.beginPath();
        ctx.moveTo(sx, snap(y0));
        ctx.lineTo(sx, snap(y1));
        ctx.stroke();
      }
      for (const hy of hLines) {
        const sy = snap(hy);
        ctx.beginPath();
        ctx.moveTo(snap(x0), sy);
        ctx.lineTo(snap(x1), sy);
        ctx.stroke();
      }

      if (grid.outerBorder) {
        const sx0 = snap(x0);
        const sy0 = snap(y0);
        const sx1 = snap(x1 - (lw % 2 === 1 ? 1 : 0));
        const sy1 = snap(y1 - (lw % 2 === 1 ? 1 : 0));
        ctx.strokeRect(sx0, sy0, Math.max(1, sx1 - sx0), Math.max(1, sy1 - sy0));
      }
    }

    ctx.restore();
  }

  function renderCutGridToBuffer(monoBits, widthDots, heightDots, grid, threshold, previewCtx) {
    if (!grid || !grid.enabled || grid.lineStyle === "none") return;
    const tone = grid.lineTone || "black";

    if (previewCtx) {
      drawCutGridToContext(previewCtx, widthDots, heightDots, grid, TONE_PREVIEW_HEX[tone] || "#000000");
    }

    maskCtx.clearRect(0, 0, widthDots, heightDots);
    drawCutGridToContext(maskCtx, widthDots, heightDots, grid, "#000000");

    const imgData = maskCtx.getImageData(0, 0, widthDots, heightDots);
    const d = imgData.data;

    // For 1px thin cut-lines, use diagonal/modular thinning so neither horizontal nor vertical lines vanish
    for (let y = 0; y < heightDots; y++) {
      const rowOffset = y * widthDots;
      for (let x = 0; x < widthDots; x++) {
        const idx = (rowOffset + x) * 4;
        if (d[idx + 3] === 0) continue;
        const coverage = (d[idx + 3] / 255) * (255 - d[idx]);
        if (255 - coverage < threshold) {
          let bit = 1;
          if (tone === "dark") bit = ((x + y) % 3) !== 0 ? 1 : 0;
          else if (tone === "mid") bit = ((x + y) & 1) === 0 ? 1 : 0;
          else if (tone === "light") bit = ((x + y) % 3) === 0 ? 1 : 0;
          else if (tone === "pale") bit = ((x + y) % 4) === 0 ? 1 : 0;
          monoBits[rowOffset + x] = bit;
        }
      }
    }
  }

  function renderDocument(doc, options = {}) {
    const { targetCanvas = null, thermalPreview = true, onAsyncImageLoad = null } = options;
    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);

    const canvas = targetCanvas || document.createElement("canvas");
    if (canvas.width !== widthDots) canvas.width = widthDots;
    if (canvas.height !== heightDots) canvas.height = heightDots;

    ensureMaskSize(widthDots, heightDots);

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, widthDots, heightDots);

    const previewCtx = thermalPreview ? null : ctx;
    const threshold = doc.threshold ?? 170;
    const monoBits = new Uint8Array(widthDots * heightDots);

    // 1. Cut-grid layer underneath elements
    renderCutGridToBuffer(monoBits, widthDots, heightDots, doc.grid, threshold, previewCtx);

    // 2. Elements in z-order
    for (const el of doc.elements) {
      if (el.visible === false) continue;
      if (el.type === "shape") {
        renderShapeToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx);
      } else if (el.type === "image") {
        renderImageToBuffer(monoBits, widthDots, heightDots, el, onAsyncImageLoad, previewCtx);
      } else if (el.type === "text") {
        renderTextToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx);
      }
    }

    // 3. Build exact 0/255 RGBA buffer for M1Raster.rasterize & thermal preview
    const monoRgba = new Uint8ClampedArray(widthDots * heightDots * 4);
    let blackDots = 0;
    for (let i = 0; i < monoBits.length; i++) {
      const bit = monoBits[i];
      if (bit) blackDots++;
      const v = bit ? 0 : 255;
      const idx = i * 4;
      monoRgba[idx] = v;
      monoRgba[idx + 1] = v;
      monoRgba[idx + 2] = v;
      monoRgba[idx + 3] = 255;
    }

    const raster = M1Raster.rasterize(monoRgba, widthDots, heightDots);

    if (thermalPreview) {
      const outImg = ctx.createImageData(widthDots, heightDots);
      outImg.data.set(monoRgba);
      ctx.putImageData(outImg, 0, 0);
    }

    return {
      canvas,
      raster,
      widthDots,
      heightDots,
      blackDots,
      inkRatio: blackDots / (widthDots * heightDots),
      isEmpty: blackDots === 0,
    };
  }

  function renderTestLabel(paper) {
    const { widthDots, heightDots } = M1Templates.paperToDots(paper);
    const testDoc = {
      schemaVersion: 1,
      name: "测试标签",
      paper,
      threshold: 170,
      concentration: 75,
      grid: { ...M1Templates.defaultGrid(), enabled: false },
      elements: [
        M1Templates.createShapeElement({
          shape: "roundRect",
          cx: widthDots / 2,
          cy: heightDots / 2,
          w: widthDots - 14,
          h: heightDots - 14,
          strokeWidth: 2,
          borderRadius: 8,
          tone: "mid",
        }),
        M1Templates.createTextElement({
          text: `汉印 M1\n蓝牙打印测试\n${paper.widthMm}×${paper.heightMm} mm`,
          cx: widthDots / 2,
          cy: heightDots / 2,
          w: widthDots - 28,
          h: heightDots - 28,
          fontSize: 23,
          fontWeight: 600,
          autoFit: true,
        }),
      ],
    };
    return renderDocument(testDoc, { thermalPreview: true });
  }

  return {
    FONT_STACKS,
    TONE_PREVIEW_HEX,
    IMAGE_MODES,
    sampleToneBit,
    registerImage,
    renderImageModePreview,
    localToWorld,
    worldToLocal,
    getElementCorners,
    getWorldBounds,
    hitTestElement,
    layoutText,
    renderDocument,
    renderTestLabel,
  };
})();

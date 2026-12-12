"use strict";

const M1Renderer = (() => {
  const FONT_STACKS = {
    system: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
    song: '"Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif',
    kai: '"Kaiti SC", "STKaiti", "BiauKai", cursive, serif',
    mono: '"SF Mono", "Menlo", "PingFang SC", ui-monospace, monospace',
  };

  // Visual preview gray values matching real 203 DPI thermal paper output
  const TONE_PREVIEW_HEX = {
    white: "#ffffff",
    pale: "#dadada",
    light: "#b5b5b5",
    mid: "#7e7e7e",
    dark: "#474747",
    black: "#000000",
  };

  const TONE_TO_SHADE = {
    black: 100,
    dark: 72,
    mid: 50,
    light: 30,
    pale: 15,
    white: 0,
  };

  function clampNum(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function shadeToTone(shade) {
    const s = clampNum(Math.round(Number(shade)), 0, 100);
    if (s >= 86) return "black";
    if (s >= 61) return "dark";
    if (s >= 40) return "mid";
    if (s >= 22) return "light";
    return "pale";
  }

  const TEXT_DITHER_MODES = [
    { id: "atkinson",  label: "柔细抖动" },
    { id: "blueNoise", label: "蓝噪声" },
    { id: "bayer",     label: "网点" },
    { id: "thermal5",  label: "平涂" },
  ];

  const EDGE_MODES = [
    { id: "none",      label: "无" },
    { id: "dog",       label: "DoG 线稿" },
    { id: "sobel",     label: "Sobel 轮廓" },
    { id: "laplacian", label: "细节锐化" },
    { id: "halo",      label: "留白描边" },
  ];

  const FRAME_CATALOG = [
    { id: "none",      label: "无",     icon: "none" },
    { id: "polaroid",  label: "拍立得", icon: "polaroid" },
    { id: "stamp",     label: "邮票",   icon: "stamp" },
    { id: "film",      label: "胶片",   icon: "film" },
    { id: "double",    label: "双线",   icon: "double" },
    { id: "circle",    label: "圆形",   icon: "circle" },
    { id: "tape",      label: "胶带",   icon: "tape" },
    { id: "macWindow", label: "像素窗", icon: "macWindow" },
  ];

  const DEFAULT_CURVE_POINTS = [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ];

  const CURVE_PRESETS = {
    linear: {
      id: "linear",
      label: "线性",
      fullLabel: "线性",
      points: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
    },
    sketch: {
      id: "sketch",
      label: "简笔画",
      fullLabel: "简笔画/去灰底",
      points: [{ x: 0, y: 0 }, { x: 70, y: 20 }, { x: 175, y: 235 }, { x: 255, y: 255 }],
    },
    soft: {
      id: "soft",
      label: "素雅",
      fullLabel: "素雅通透",
      points: [{ x: 0, y: 22 }, { x: 95, y: 135 }, { x: 195, y: 228 }, { x: 255, y: 255 }],
    },
    punch: {
      id: "punch",
      label: "高反差",
      fullLabel: "高反差 S",
      points: [{ x: 0, y: 0 }, { x: 64, y: 36 }, { x: 192, y: 222 }, { x: 255, y: 255 }],
    },
    shadowLift: {
      id: "shadowLift",
      label: "提亮",
      fullLabel: "暗部提亮",
      points: [{ x: 0, y: 18 }, { x: 64, y: 110 }, { x: 160, y: 198 }, { x: 255, y: 255 }],
    },
    poster: {
      id: "poster",
      label: "版画",
      fullLabel: "版画强对比",
      points: [{ x: 0, y: 0 }, { x: 96, y: 16 }, { x: 148, y: 242 }, { x: 255, y: 255 }],
    },
  };

  const CURVE_PRESET_LIST = Object.values(CURVE_PRESETS);

  function normalizeCurvePoints(points) {
    if (!Array.isArray(points) || points.length < 2) {
      return DEFAULT_CURVE_POINTS.map((p) => ({ x: p.x, y: p.y }));
    }
    const cleaned = [];
    for (const pt of points) {
      if (!pt || typeof pt !== "object") continue;
      const x = Number(pt.x);
      const y = Number(pt.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      cleaned.push({
        x: clampNum(Math.round(x), 0, 255),
        y: clampNum(Math.round(y), 0, 255),
      });
    }
    if (cleaned.length < 2) {
      return DEFAULT_CURVE_POINTS.map((p) => ({ x: p.x, y: p.y }));
    }
    cleaned.sort((a, b) => a.x - b.x);
    const deduped = [];
    for (const pt of cleaned) {
      if (deduped.length > 0 && deduped[deduped.length - 1].x === pt.x) {
        deduped[deduped.length - 1].y = pt.y;
      } else {
        deduped.push(pt);
      }
    }
    if (deduped.length < 2) {
      return DEFAULT_CURVE_POINTS.map((p) => ({ x: p.x, y: p.y }));
    }
    return deduped;
  }

  function isIdentityCurve(points) {
    if (!Array.isArray(points) || points.length < 2) return true;
    const pts = normalizeCurvePoints(points);
    return (
      pts.length === 2 &&
      pts[0].x === 0 &&
      pts[0].y === 0 &&
      pts[1].x === 255 &&
      pts[1].y === 255
    );
  }

  /**
   * Monotone Cubic Hermite Spline (Fritsch-Carlson / Brodlie) tone curve LUT.
   * Guarantees smooth C1 interpolation without overshoot or unwanted inversions.
   */
  function buildCurveLut(points) {
    const pts = normalizeCurvePoints(points);
    const lut = new Uint8Array(256);
    const n = pts.length;

    if (n === 2) {
      const p0 = pts[0];
      const p1 = pts[1];
      const dx = Math.max(1e-6, p1.x - p0.x);
      for (let x = 0; x < 256; x++) {
        if (x <= p0.x) {
          lut[x] = p0.y;
        } else if (x >= p1.x) {
          lut[x] = p1.y;
        } else {
          const t = (x - p0.x) / dx;
          lut[x] = clampNum(Math.round(p0.y + (p1.y - p0.y) * t), 0, 255);
        }
      }
      return lut;
    }

    const h = new Float64Array(n - 1);
    const d = new Float64Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      h[i] = pts[i + 1].x - pts[i].x;
      d[i] = (pts[i + 1].y - pts[i].y) / h[i];
    }

    const m = new Float64Array(n);
    m[0] = d[0];
    m[n - 1] = d[n - 2];

    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) {
        m[i] = 0;
      } else {
        // Weighted harmonic mean (Fritsch-Butland / Brodlie) for uneven knot spacing
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }

    // Fritsch-Carlson monotonicity clamp per interval
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        let alpha = m[i] / d[i];
        let beta = m[i + 1] / d[i];
        if (alpha < 0) {
          m[i] = 0;
          alpha = 0;
        }
        if (beta < 0) {
          m[i + 1] = 0;
          beta = 0;
        }
        const mag = Math.hypot(alpha, beta);
        if (mag > 3) {
          const tau = 3 / mag;
          m[i] = tau * alpha * d[i];
          m[i + 1] = tau * beta * d[i];
        }
      }
    }

    let seg = 0;
    const firstX = pts[0].x;
    const lastX = pts[n - 1].x;
    for (let x = 0; x < 256; x++) {
      if (x <= firstX) {
        lut[x] = pts[0].y;
        continue;
      }
      if (x >= lastX) {
        lut[x] = pts[n - 1].y;
        continue;
      }
      while (seg < n - 2 && x > pts[seg + 1].x) {
        seg++;
      }
      const hi = h[seg];
      const t = (x - pts[seg].x) / hi;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const y = h00 * pts[seg].y + h10 * hi * m[seg] + h01 * pts[seg + 1].y + h11 * hi * m[seg + 1];
      lut[x] = clampNum(Math.round(y), 0, 255);
    }

    return lut;
  }

  function serializeCurvePoints(points) {
    if (isIdentityCurve(points)) return "lin";
    return normalizeCurvePoints(points)
      .map((p) => `${p.x},${p.y}`)
      .join(";");
  }

  /**
   * Pixel-level edge extraction & enhancement applied AFTER tone curve LUT
   * and BEFORE dithering. Composable with all 14 dithering/art algorithms.
   */
  function applyEdgeFilter(lum, w, h, edgeMode, edgeStrength) {
    const s = clampNum(Number(edgeStrength) || 0, 0, 100) / 100;
    if (!edgeMode || edgeMode === "none" || s <= 0 || w < 2 || h < 2) {
      return lum;
    }

    const n = w * h;
    const out = new Float32Array(n);

    if (edgeMode === "dog") {
      // Difference-of-Gaussians dark line extraction — crisp anime/sketch outlines
      const gSmall = gaussianBlur2D(lum, w, h, 0.65);
      const gLarge = gaussianBlur2D(lum, w, h, 1.85);
      const gain = 3.6 * s;
      for (let i = 0; i < n; i++) {
        const valley = gLarge[i] - gSmall[i];
        const darken = valley > 2.2 ? (valley - 2.2) * gain : 0;
        const v = lum[i] - darken;
        out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
      return out;
    }

    if (edgeMode === "sobel") {
      // Sobel gradient magnitude darkened cleanly onto luminance
      const gain = 1.85 * s;
      const noiseFloor = 14;
      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y + 1 < h ? y + 1 : h - 1;
        const row = y * w;
        const rowM = ym * w;
        const rowP = yp * w;
        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x + 1 < w ? x + 1 : w - 1;
          const tl = lum[rowM + xm];
          const tc = lum[rowM + x];
          const tr = lum[rowM + xp];
          const ml = lum[row + xm];
          const mr = lum[row + xp];
          const bl = lum[rowP + xm];
          const bc = lum[rowP + x];
          const br = lum[rowP + xp];
          const gx = (-tl - 2 * ml - bl) + (tr + 2 * mr + br);
          const gy = (-tl - 2 * tc - tr) + (bl + 2 * bc + br);
          const mag = Math.hypot(gx, gy) * 0.25;
          const edge = mag > noiseFloor ? (mag - noiseFloor) * gain : 0;
          const v = lum[row + x] - edge;
          out[row + x] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
      return out;
    }

    if (edgeMode === "laplacian") {
      // High-frequency 8-neighbor Laplacian micro-detail boost
      const gain = 2.6 * s;
      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y + 1 < h ? y + 1 : h - 1;
        const row = y * w;
        const rowM = ym * w;
        const rowP = yp * w;
        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x + 1 < w ? x + 1 : w - 1;
          const c = lum[row + x];
          const avg8 =
            (lum[rowM + xm] + lum[rowM + x] + lum[rowM + xp] +
             lum[row + xm] + lum[row + xp] +
             lum[rowP + xm] + lum[rowP + x] + lum[rowP + xp]) * 0.125;
          const lap = c - avg8;
          const v = c + lap * gain;
          out[row + x] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
      return out;
    }

    if (edgeMode === "halo") {
      // Haloed contour: darken dark-side edge ridge + lift a crisp 1px bright halo around it
      const ridgeStrength = new Float32Array(n);
      const localAvg = new Float32Array(n);

      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y + 1 < h ? y + 1 : h - 1;
        const row = y * w;
        const rowM = ym * w;
        const rowP = yp * w;
        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x + 1 < w ? x + 1 : w - 1;
          const tl = lum[rowM + xm];
          const tc = lum[rowM + x];
          const tr = lum[rowM + xp];
          const ml = lum[row + xm];
          const c = lum[row + x];
          const mr = lum[row + xp];
          const bl = lum[rowP + xm];
          const bc = lum[rowP + x];
          const br = lum[rowP + xp];

          const avg = (tl + tc + tr + ml + c + mr + bl + bc + br) / 9;
          localAvg[row + x] = avg;

          const gx = (-tl - 2 * ml - bl) + (tr + 2 * mr + br);
          const gy = (-tl - 2 * tc - tr) + (bl + 2 * bc + br);
          const mag = Math.hypot(gx, gy) * 0.25;
          const valley = avg > c ? (avg - c) * 1.45 : 0;
          const score = mag > valley ? mag : valley;

          if (score > 20 && c <= avg + 4) {
            ridgeStrength[row + x] = score;
          }
        }
      }

      const darkGain = 2.1 * s;
      const haloGain = 1.75 * s;
      const haloBase = 38 * s;

      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y + 1 < h ? y + 1 : h - 1;
        const row = y * w;
        const rowM = ym * w;
        const rowP = yp * w;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const c = lum[i];
          const ridge = ridgeStrength[i];
          if (ridge > 20) {
            const v = c - (ridge - 16) * darkGain;
            out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
            continue;
          }
          const xm = x > 0 ? x - 1 : 0;
          const xp = x + 1 < w ? x + 1 : w - 1;
          let maxAdj = 0;
          const n0 = ridgeStrength[rowM + x];
          const n1 = ridgeStrength[rowP + x];
          const n2 = ridgeStrength[row + xm];
          const n3 = ridgeStrength[row + xp];
          const n4 = ridgeStrength[rowM + xm] * 0.85;
          const n5 = ridgeStrength[rowM + xp] * 0.85;
          const n6 = ridgeStrength[rowP + xm] * 0.85;
          const n7 = ridgeStrength[rowP + xp] * 0.85;
          if (n0 > maxAdj) maxAdj = n0;
          if (n1 > maxAdj) maxAdj = n1;
          if (n2 > maxAdj) maxAdj = n2;
          if (n3 > maxAdj) maxAdj = n3;
          if (n4 > maxAdj) maxAdj = n4;
          if (n5 > maxAdj) maxAdj = n5;
          if (n6 > maxAdj) maxAdj = n6;
          if (n7 > maxAdj) maxAdj = n7;

          if (maxAdj > 24 && c >= localAvg[i] - 4) {
            const liftAmt = (maxAdj - 20) * haloGain + haloBase;
            const v = c + liftAmt;
            out[i] = v > 255 ? 255 : v;
          } else {
            out[i] = c;
          }
        }
      }
      return out;
    }

    return lum;
  }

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
  const histogramCache = new Map();

  // Lazily initialized scratch mask canvas (avoids DOM access at module load time)
  let maskCanvas = null;
  let maskCtx = null;

  function ensureMaskSize(w, h) {
    if (!maskCanvas) {
      maskCanvas = document.createElement("canvas");
      maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (maskCanvas.width !== w) maskCanvas.width = w;
    if (maskCanvas.height !== h) maskCanvas.height = h;
  }

  const ALPHA_CUTOFF = 96;
  const BUBBLE_SHAPES = new Set(["thoughtBubble", "speechBubble", "cloudBubble"]);

  function isReadyDrawable(img) {
    if (!img) return false;
    if (img.complete && img.naturalWidth > 0) return true;
    if (typeof img.getContext === "function" && img.width > 0 && img.height > 0) return true;
    return false;
  }

  function loadImageFromDataUrl(dataUrl, onLoad) {
    if (!dataUrl) return null;
    const cached = imageCache.get(dataUrl);
    if (cached) {
      if (isReadyDrawable(cached)) return cached;
      if (typeof onLoad === "function") {
        const prev = cached.onload;
        cached.onload = () => {
          if (typeof prev === "function") prev();
          onLoad(cached);
        };
      }
      return null;
    }
    const img = new Image();
    img.onload = () => {
      if (typeof onLoad === "function") onLoad(img);
    };
    img.src = dataUrl;
    imageCache.set(dataUrl, img);
    return isReadyDrawable(img) ? img : null;
  }

  function registerImage(dataUrl, img) {
    if (dataUrl && img) {
      imageCache.set(dataUrl, img);
    }
  }

  /**
   * Compute a normalized luminance histogram (default 64 bins, values in [0..1]).
   * Accepts a dataUrl string, HTMLImageElement/HTMLCanvasElement, RGBA ImageData,
   * or a Float32Array/Uint8Array of luminance values.
   */
  function computeImageHistogram(source, bins = 64, onLoad = null) {
    const binCount = clampNum(Math.round(Number(bins) || 64), 8, 256);
    if (!source) return null;

    // Direct luminance array support (useful for unit tests / pipelines)
    if (source instanceof Float32Array || source instanceof Uint8Array) {
      const counts = new Uint32Array(binCount);
      const scale = binCount / 256;
      let maxCount = 0;
      for (let i = 0; i < source.length; i++) {
        const v = clampNum(source[i], 0, 255);
        const b = Math.min(binCount - 1, Math.floor(v * scale));
        const c = ++counts[b];
        if (c > maxCount) maxCount = c;
      }
      const norm = maxCount > 0 ? 1 / maxCount : 0;
      const out = new Array(binCount);
      for (let i = 0; i < binCount; i++) out[i] = counts[i] * norm;
      return out;
    }

    // Direct ImageData / { data, width, height } support
    if (source.data && Number.isFinite(source.width) && Number.isFinite(source.height)) {
      const d = source.data;
      const counts = new Uint32Array(binCount);
      const scale = binCount / 256;
      let maxCount = 0;
      const n = source.width * source.height;
      for (let i = 0; i < n; i++) {
        const idx = i * 4;
        const alpha = d[idx + 3] / 255;
        let gray = d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114;
        gray = clampNum(gray * alpha + 255 * (1 - alpha), 0, 255);
        const b = Math.min(binCount - 1, Math.floor(gray * scale));
        const c = ++counts[b];
        if (c > maxCount) maxCount = c;
      }
      const norm = maxCount > 0 ? 1 / maxCount : 0;
      const out = new Array(binCount);
      for (let i = 0; i < binCount; i++) out[i] = counts[i] * norm;
      return out;
    }

    let cacheKey = null;
    let img = source;
    if (typeof source === "string") {
      cacheKey = `${source.length}|${source.slice(0, 48)}|${source.slice(-24)}|${binCount}`;
      const cached = histogramCache.get(cacheKey);
      if (cached) return cached.slice();
      img = loadImageFromDataUrl(source, onLoad);
      if (!img) return null;
    }

    const natW = img.naturalWidth || img.width || 0;
    const natH = img.naturalHeight || img.height || 0;
    if (natW <= 0 || natH <= 0) return null;

    const maxDim = 160;
    const ratio = Math.min(1, maxDim / Math.max(natW, natH));
    const sw = Math.max(1, Math.round(natW * ratio));
    const sh = Math.max(1, Math.round(natH * ratio));

    const off = document.createElement("canvas");
    off.width = sw;
    off.height = sh;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, sw, sh);
    octx.drawImage(img, 0, 0, sw, sh);

    const imgData = octx.getImageData(0, 0, sw, sh);
    const out = computeImageHistogram(imgData, binCount);
    if (cacheKey && out) {
      if (histogramCache.size > 32) histogramCache.clear();
      histogramCache.set(cacheKey, out.slice());
    }
    return out;
  }

  // Grapheme & emoji utilities (preserves surrogate pairs, ZWJ emoji sequences, variation selectors)
  const graphemeSegmenter =
    typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null;

  function splitGraphemes(str) {
    if (!str) return [];
    if (graphemeSegmenter) {
      const parts = [];
      for (const seg of graphemeSegmenter.segment(str)) {
        parts.push(seg.segment);
      }
      return parts;
    }
    return Array.from(str);
  }

  let emojiRegex = null;
  try {
    emojiRegex = new RegExp("\\p{Extended_Pictographic}", "u");
  } catch {
    emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  }

  function hasColorEmoji(str) {
    return typeof str === "string" && str.length > 0 && emojiRegex.test(str);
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
    if (!letterSpacing) return base;
    const chars = splitGraphemes(text);
    if (chars.length <= 1) return base;
    return base + letterSpacing * (chars.length - 1);
  }

  function wrapLines(ctx, rawText, maxWidth, letterSpacing, vertical) {
    const cleanRaw = rawText.replace(/\r/g, "");
    const text = vertical ? splitGraphemes(cleanRaw).filter((c) => c !== "\n").join("\n") : cleanRaw;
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
      // Group ASCII words & whitespace, keeping grapheme clusters (incl. emoji) atomic
      const graphemes = splitGraphemes(para);
      const tokens = [];
      let wordBuf = "";
      let wsBuf = "";
      for (const g of graphemes) {
        if (/^[A-Za-z0-9._-]+$/.test(g)) {
          if (wsBuf) { tokens.push(wsBuf); wsBuf = ""; }
          wordBuf += g;
        } else if (/^\s+$/.test(g)) {
          if (wordBuf) { tokens.push(wordBuf); wordBuf = ""; }
          wsBuf += g;
        } else {
          if (wordBuf) { tokens.push(wordBuf); wordBuf = ""; }
          if (wsBuf) { tokens.push(wsBuf); wsBuf = ""; }
          tokens.push(g);
        }
      }
      if (wordBuf) tokens.push(wordBuf);
      if (wsBuf) tokens.push(wsBuf);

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
          for (const ch of splitGraphemes(trimmedToken)) {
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
    for (const ch of splitGraphemes(line)) {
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
    const { x0, y0, bw, bh } = region;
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

  /**
   * Composite text and color emoji drawn on maskCtx onto monoBits with full
   * grayscale shading (0..100%) and Atkinson / Blue-Noise / Bayer / Thermal5 dithering.
   */
  function compositeTextMaskToBuffer(monoBits, widthDots, heightDots, region, threshold, textOpts, previewCtx) {
    const { x0, y0, bw, bh } = region;
    if (bw <= 0 || bh <= 0) return;

    const { shade, dither, tone, isInverted, containsEmoji } = textOpts;

    // Fast path 1: inverted pure white text without color emoji
    if (isInverted && !containsEmoji) {
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, "white", previewCtx);
      return;
    }

    // Fast path 2: classic 5-level flat stripe mode without color emoji
    if (!isInverted && dither === "thermal5" && !containsEmoji) {
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, tone, previewCtx);
      return;
    }

    const imgData = maskCtx.getImageData(x0, y0, bw, bh);
    const d = imgData.data;
    const total = bw * bh;
    const active = new Uint8Array(total);
    const lumBuf = new Float32Array(total);
    lumBuf.fill(255);

    const alphaCutoff = clampNum(255 - threshold, 48, 200);
    const shadeFrac = clampNum(Number(shade), 0, 100) / 100;

    let previewData = null;
    let previewImg = null;
    if (previewCtx) {
      previewImg = maskCtx.createImageData(bw, bh);
      previewData = previewImg.data;
    }

    let hasAnyActive = false;
    for (let ry = 0; ry < bh; ry++) {
      const mRow = ry * bw;
      for (let rx = 0; rx < bw; rx++) {
        const pos = mRow + rx;
        const idx = pos * 4;
        const alpha = d[idx + 3];
        if (alpha === 0) continue;

        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const rawLuma = r * 0.299 + g * 0.587 + b * 0.114;
        const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const sat = maxC - minC;

        // Subtle chroma-aware boost keeps bright yellow/pink/cyan color emojis rich on 1-bit thermal paper
        const adjLuma = sat > 6 ? Math.max(0, rawLuma - sat * 0.22) : rawLuma;
        let effLuma = 255 - (255 - adjLuma) * shadeFrac;

        if (isInverted) {
          const isEmojiPixel = sat > 12 || rawLuma > 16;
          effLuma = isEmojiPixel ? 255 - effLuma : 255;
        }
        effLuma = clampNum(effLuma, 0, 255);

        if (previewData) {
          const pv = Math.round(effLuma);
          previewData[idx] = pv;
          previewData[idx + 1] = pv;
          previewData[idx + 2] = pv;
          previewData[idx + 3] = alpha;
        }

        if (alpha >= alphaCutoff) {
          active[pos] = 1;
          lumBuf[pos] = effLuma;
          hasAnyActive = true;
        }
      }
    }

    if (hasAnyActive) {
      if (dither === "atkinson") {
        for (let ry = 0; ry < bh; ry++) {
          const py = y0 + ry;
          const rowOut = py * widthDots;
          const mRow = ry * bw;
          for (let rx = 0; rx < bw; rx++) {
            const pos = mRow + rx;
            if (!active[pos]) continue;
            const oldVal = lumBuf[pos];
            const newVal = oldVal < 128 ? 0 : 255;
            monoBits[rowOut + (x0 + rx)] = newVal === 0 ? 1 : 0;
            const err = (oldVal - newVal) / 8;
            if (err === 0) continue;
            if (rx + 1 < bw) lumBuf[pos + 1] += err;
            if (rx + 2 < bw) lumBuf[pos + 2] += err;
            if (ry + 1 < bh) {
              if (rx > 0) lumBuf[pos + bw - 1] += err;
              lumBuf[pos + bw] += err;
              if (rx + 1 < bw) lumBuf[pos + bw + 1] += err;
            }
            if (ry + 2 < bh) lumBuf[pos + bw * 2] += err;
          }
        }
      } else if (dither === "blueNoise") {
        for (let ry = 0; ry < bh; ry++) {
          const py = y0 + ry;
          const rowOut = py * widthDots;
          const mRow = ry * bw;
          const bnRow = (py & 31) << 5;
          for (let rx = 0; rx < bw; rx++) {
            const pos = mRow + rx;
            if (!active[pos]) continue;
            const px = x0 + rx;
            const thr = BLUE_NOISE_32[bnRow + (px & 31)] + 0.5;
            monoBits[rowOut + px] = lumBuf[pos] < thr ? 1 : 0;
          }
        }
      } else if (dither === "bayer") {
        for (let ry = 0; ry < bh; ry++) {
          const py = y0 + ry;
          const rowOut = py * widthDots;
          const mRow = ry * bw;
          const bRow = BAYER_8X8[py & 7];
          for (let rx = 0; rx < bw; rx++) {
            const pos = mRow + rx;
            if (!active[pos]) continue;
            const px = x0 + rx;
            const thr = ((bRow[px & 7] + 0.5) / 64) * 255;
            monoBits[rowOut + px] = lumBuf[pos] < thr ? 1 : 0;
          }
        }
      } else {
        // thermal5 fallback when color emoji is present
        for (let ry = 0; ry < bh; ry++) {
          const py = y0 + ry;
          const rowOut = py * widthDots;
          const mRow = ry * bw;
          for (let rx = 0; rx < bw; rx++) {
            const pos = mRow + rx;
            if (!active[pos]) continue;
            const px = x0 + rx;
            monoBits[rowOut + px] = sampleIsotropicToneBit(lumaToThermalTone(lumBuf[pos]), px, py);
          }
        }
      }
    }

    if (previewCtx && previewImg) {
      maskCtx.putImageData(previewImg, x0, y0);
      previewCtx.drawImage(maskCanvas, x0, y0, bw, bh, x0, y0, bw, bh);
    }
  }

  function resolveTextShade(el) {
    if (Number.isFinite(Number(el.shade))) {
      return clampNum(Math.round(Number(el.shade)), 0, 100);
    }
    return TONE_TO_SHADE[el.tone] ?? 100;
  }

  function measureTextElementHeight(el) {
    if (!el) return 36;
    ensureMaskSize(Math.max(16, maskCanvas ? maskCanvas.width : 16), Math.max(16, maskCanvas ? maskCanvas.height : 16));
    maskCtx.save();
    const layout = layoutText(maskCtx, { ...el, autoFit: false });
    maskCtx.restore();
    const pad = el.padding ?? 4;
    const blockH = layout.lines.length * layout.linePx;
    const emojiExtra = hasColorEmoji(el.text) ? Math.ceil(layout.size * 0.14) : 0;
    return Math.max(16, Math.ceil(blockH + pad * 2 + 4 + emojiExtra));
  }

  function renderTextToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx) {
    const hasText = Boolean(el.text && el.text.length > 0);
    const effectiveBg = el.invert ? "black" : (el.bgTone || "none");
    if (!hasText && !el.border && effectiveBg === "none") return;

    const regionPad = Math.max(24, Math.ceil((el.fontSize || 24) * 0.5));
    const region = clampedBounds(el, widthDots, heightDots, regionPad);
    if (region.bw <= 0 || region.bh <= 0) return;
    const hw = el.w / 2;
    const hh = el.h / 2;
    const pad = el.padding ?? 4;
    const shade = resolveTextShade(el);
    const syncedTone = el.tone || shadeToTone(shade);
    const dither =
      el.dither === "atkinson" || el.dither === "blueNoise" || el.dither === "bayer" || el.dither === "thermal5"
        ? el.dither
        : "atkinson";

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
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, syncedTone, previewCtx);
    }

    // 3. Text glyphs & color emoji
    if (hasText) {
      const isInverted = Boolean(el.invert || effectiveBg === "black");
      const textTone = isInverted ? "white" : syncedTone;
      const containsEmoji = hasColorEmoji(el.text);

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

      compositeTextMaskToBuffer(
        monoBits,
        widthDots,
        heightDots,
        region,
        threshold,
        { shade, dither, tone: textTone, isInverted, containsEmoji },
        previewCtx
      );
    }
  }

  function drawBubbleShape(ctx, el, sw, mode) {
    const hw = el.w / 2;
    const hh = el.h / 2;
    const half = sw / 2;
    const uw = Math.max(8, el.w - sw);
    const uh = Math.max(8, el.h - sw);
    const paint = () => {
      if (mode === "fill") ctx.fill();
      else ctx.stroke();
    };

    if (el.shape === "thoughtBubble") {
      // Bold clean oval in upper ~74% + 2 neat trailing thought circles descending toward bottom-right
      const bodyH = uh * 0.74;
      const rx = Math.max(4, uw * 0.495);
      const ry = Math.max(4, bodyH / 2);
      const bodyCy = -hh + half + ry;

      ctx.beginPath();
      ctx.ellipse(0, bodyCy, rx, ry, 0, 0, Math.PI * 2);
      paint();

      const r1 = clampNum(Math.min(uw * 0.068, uh * 0.088), 2.6, 14);
      const r1x = r1 * 1.12;
      const r1y = r1 * 0.92;
      const c1x = Math.min(hw - half - r1x, rx * 0.56);
      const u1 = clampNum(c1x / rx, -0.98, 0.98);
      const ovalEdgeY = bodyCy + ry * Math.sqrt(Math.max(0, 1 - u1 * u1));

      const r2 = Math.max(2, r1 * 0.62);
      const r2x = r2 * 1.08;
      const r2y = r2 * 0.95;
      const c2x = Math.min(hw - half - r2x, rx * 0.79);
      const maxC2y = hh - half - r2y;
      const gap1 = Math.max(2, Math.min(5.5, uh * 0.045));
      const c1y = Math.min(ovalEdgeY + r1y + gap1, maxC2y - r1y - r2y - Math.max(1.5, sw * 0.5));
      const c2y = Math.min(maxC2y, c1y + r1y + r2y + Math.max(3.5, Math.min(uw, uh) * 0.075));

      ctx.beginPath();
      ctx.ellipse(c1x, c1y, r1x, r1y, 0, 0, Math.PI * 2);
      paint();

      ctx.beginPath();
      ctx.ellipse(c2x, c2y, r2x, r2y, 0, 0, Math.PI * 2);
      paint();
      return;
    }

    if (el.shape === "speechBubble") {
      // Crisp rounded rectangle in upper ~78% + unified curved triangular tail pointing down-right
      const left = -hw + half;
      const right = hw - half;
      const top = -hh + half;
      const bh = uh * 0.78;
      const bot = top + bh;
      const maxR = Math.min(uw, bh) * 0.44;
      const rawR =
        Number.isFinite(Number(el.borderRadius)) && Number(el.borderRadius) > 0
          ? Number(el.borderRadius)
          : Math.min(uw, bh) * 0.22;
      const r = clampNum(Math.max(rawR, Math.min(uw, bh) * 0.18), 3, maxR);

      const minRoot = left + r + 1;
      const maxRoot = right - r - 1;
      const avail = Math.max(4, maxRoot - minRoot);
      const tailBaseW = clampNum(uw * 0.18, Math.min(8, avail * 0.5), avail * 0.48);
      const tailRootRight = clampNum(left + uw * 0.73, minRoot + tailBaseW, maxRoot);
      const tailRootLeft = Math.max(minRoot, tailRootRight - tailBaseW);
      const tipX = Math.min(right - 1.5, tailRootRight + Math.max(5, uw * 0.12));
      const tipY = hh - half;
      const tailH = Math.max(4, tipY - bot);

      ctx.beginPath();
      ctx.moveTo(left + r, top);
      ctx.lineTo(right - r, top);
      ctx.quadraticCurveTo(right, top, right, top + r);
      ctx.lineTo(right, bot - r);
      ctx.quadraticCurveTo(right, bot, right - r, bot);
      ctx.lineTo(tailRootRight, bot);
      ctx.quadraticCurveTo(
        tailRootRight + (tipX - tailRootRight) * 0.18,
        bot + tailH * 0.64,
        tipX,
        tipY
      );
      ctx.quadraticCurveTo(
        tailRootLeft + (tipX - tailRootLeft) * 0.46,
        bot + tailH * 0.74,
        tailRootLeft,
        bot
      );
      ctx.lineTo(left + r, bot);
      ctx.quadraticCurveTo(left, bot, left, bot - r);
      ctx.lineTo(left, top + r);
      ctx.quadraticCurveTo(left, top, left + r, top);
      ctx.closePath();
      paint();
      return;
    }

    if (el.shape === "cloudBubble") {
      // Cute multi-puff scalloped cloud in upper ~74% + 2 small trailing circles toward bottom-right
      const bodyH = uh * 0.74;
      const rxOuter = Math.max(5, uw * 0.495);
      const ryOuter = Math.max(5, bodyH * 0.495);
      const bodyCy = -hh + half + ryOuter;
      const lobes = uw > bodyH * 1.75 ? 12 : 10;
      const puffH = Math.min(rxOuter, ryOuter) * 0.24;
      const ryBase = Math.max(3, ryOuter - puffH);
      const sideChord = 2 * ryBase * Math.sin(Math.PI / lobes);
      const sidePeak = 0.75 * Math.min(sideChord * 0.52, puffH / 0.75);
      const rxBase = Math.max(3, rxOuter - sidePeak);
      const baseAngle = -Math.PI / 2 - Math.PI / lobes;

      const pts = [];
      for (let k = 0; k < lobes; k++) {
        const a = baseAngle + (Math.PI * 2 * k) / lobes;
        pts.push({
          x: rxBase * Math.cos(a),
          y: bodyCy + ryBase * Math.sin(a),
        });
      }

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 0; k < lobes; k++) {
        const p0 = pts[k];
        const p1 = pts[(k + 1) % lobes];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len;
        const ny = -dx / len;
        const bulge = Math.min(len * 0.52, puffH / 0.75);
        const c1x = p0.x + dx * 0.1 + nx * bulge;
        const c1y = p0.y + dy * 0.1 + ny * bulge;
        const c2x = p1.x - dx * 0.1 + nx * bulge;
        const c2y = p1.y - dy * 0.1 + ny * bulge;
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p1.x, p1.y);
      }
      ctx.closePath();
      paint();

      const r1 = clampNum(Math.min(uw * 0.062, uh * 0.082), 2.5, 13);
      const c1x = Math.min(hw - half - r1, rxOuter * 0.56);
      const u1 = clampNum(c1x / rxOuter, -0.98, 0.98);
      const edgeY = bodyCy + ryOuter * Math.sqrt(Math.max(0, 1 - u1 * u1));
      const r2 = Math.max(2, r1 * 0.6);
      const c2x = Math.min(hw - half - r2, rxOuter * 0.79);
      const maxC2y = hh - half - r2;
      const gap1 = Math.max(2, Math.min(5, uh * 0.042));
      const c1y = Math.min(edgeY + r1 + gap1, maxC2y - r1 - r2 - Math.max(1.5, sw * 0.5));
      const c2y = Math.min(maxC2y, c1y + r1 + r2 + Math.max(3.5, Math.min(uw, uh) * 0.075));

      ctx.beginPath();
      ctx.arc(c1x, c1y, r1, 0, Math.PI * 2);
      paint();

      ctx.beginPath();
      ctx.arc(c2x, c2y, r2, 0, Math.PI * 2);
      paint();
    }
  }

  function renderShapeToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx) {
    const sw = Math.max(1, el.strokeWidth || 2);
    const pad = Math.max(12, Math.ceil(sw + 4));
    const region = clampedBounds(el, widthDots, heightDots, pad);
    if (region.bw <= 0 || region.bh <= 0) return;

    if (BUBBLE_SHAPES.has(el.shape)) {
      // Pass 1: Clear/paint interior to opaque white so underlying art/characters stay cleanly masked
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      if (el.flipX) maskCtx.scale(-1, 1);
      maskCtx.fillStyle = "#000000";
      drawBubbleShape(maskCtx, el, sw, "fill");
      maskCtx.restore();
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, "white", previewCtx);

      // Pass 2: Stroke crisp black/toned bubble outline on top
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      if (el.flipX) maskCtx.scale(-1, 1);
      maskCtx.strokeStyle = "#000000";
      maskCtx.lineWidth = sw;
      maskCtx.lineJoin = "round";
      maskCtx.lineCap = "round";
      drawBubbleShape(maskCtx, el, sw, "stroke");
      maskCtx.restore();
      compositeMaskWithTone(monoBits, widthDots, heightDots, region, threshold, el.tone || "black", previewCtx);
      return;
    }

    const hw = el.w / 2;
    const hh = el.h / 2;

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

  /**
   * Draw a single pressure-sensitive stroke with quadratic midpoint smoothing and round caps.
   * Coordinates in stroke.points are in the current canvas transform space.
   */
  function drawDoodleStrokePath(ctx, stroke, strokeScale = 1) {
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return;
    const pts = stroke.points;
    const baseSize = clampNum(Number(stroke.size) || 3, 0.5, 48) * clampNum(Number(strokeScale) || 1, 0.25, 4);
    const widthForPressure = (p) => {
      const cp = clampNum(Number.isFinite(Number(p)) ? Number(p) : 0.6, 0.15, 1);
      return Math.max(1, baseSize * (0.4 + 0.9 * cp));
    };

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (pts.length === 1) {
      const r = widthForPressure(pts[0].p) / 2;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (pts.length === 2) {
      const avgP = ((pts[0].p ?? 0.6) + (pts[1].p ?? 0.6)) * 0.5;
      ctx.lineWidth = widthForPressure(avgP);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      return;
    }

    // First half-segment: pts[0] -> mid(0, 1)
    let prevMidX = (pts[0].x + pts[1].x) * 0.5;
    let prevMidY = (pts[0].y + pts[1].y) * 0.5;
    ctx.lineWidth = widthForPressure(((pts[0].p ?? 0.6) + (pts[1].p ?? 0.6)) * 0.5);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(prevMidX, prevMidY);
    ctx.stroke();

    // Interior smooth quadratic midpoint segments
    for (let i = 1; i < pts.length - 1; i++) {
      const cur = pts[i];
      const next = pts[i + 1];
      const nextMidX = (cur.x + next.x) * 0.5;
      const nextMidY = (cur.y + next.y) * 0.5;
      const pPrev = pts[i - 1].p ?? 0.6;
      const pCur = cur.p ?? 0.6;
      const pNext = next.p ?? 0.6;
      const avgP = pPrev * 0.25 + pCur * 0.5 + pNext * 0.25;

      ctx.lineWidth = widthForPressure(avgP);
      ctx.beginPath();
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(cur.x, cur.y, nextMidX, nextMidY);
      ctx.stroke();

      prevMidX = nextMidX;
      prevMidY = nextMidY;
    }

    // Final half-segment: mid(n-2, n-1) -> pts[n-1]
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    ctx.lineWidth = widthForPressure(((prev.p ?? 0.6) + (last.p ?? 0.6)) * 0.5);
    ctx.beginPath();
    ctx.moveTo(prevMidX, prevMidY);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  function renderDoodleToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx) {
    if (!el || !Array.isArray(el.strokes) || el.strokes.length === 0) return;

    const strokeScale = clampNum(Number(el.strokeScale) || 1, 0.25, 4);
    let maxBrush = 4;
    for (const s of el.strokes) {
      if (s && Number.isFinite(Number(s.size))) {
        const w = Number(s.size) * strokeScale * 1.3;
        if (w > maxBrush) maxBrush = w;
      }
    }
    const pad = Math.max(16, Math.ceil(maxBrush + 6));
    const region = clampedBounds(el, widthDots, heightDots, pad);
    if (region.bw <= 0 || region.bh <= 0) return;

    const scaleX = Number.isFinite(Number(el.baseW)) && el.baseW > 0 ? el.w / el.baseW : 1;
    const scaleY = Number.isFinite(Number(el.baseH)) && el.baseH > 0 ? el.h / el.baseH : 1;
    const defaultShade = resolveTextShade(el);
    const defaultDither =
      el.dither === "atkinson" || el.dither === "blueNoise" || el.dither === "bayer" || el.dither === "thermal5"
        ? el.dither
        : "atkinson";

    // Batch consecutive strokes with identical (shade, dither) so overlapping strokes blend cleanly
    let batch = [];
    let batchShade = null;
    let batchDither = null;

    const flushBatch = () => {
      if (batch.length === 0) return;
      maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
      maskCtx.save();
      applyElementTransform(maskCtx, el);
      if (scaleX !== 1 || scaleY !== 1) {
        maskCtx.scale(scaleX, scaleY);
      }
      maskCtx.fillStyle = "#000000";
      maskCtx.strokeStyle = "#000000";
      for (const s of batch) {
        drawDoodleStrokePath(maskCtx, s, strokeScale);
      }
      maskCtx.restore();

      compositeTextMaskToBuffer(
        monoBits,
        widthDots,
        heightDots,
        region,
        threshold,
        {
          shade: batchShade,
          dither: batchDither,
          tone: shadeToTone(batchShade),
          isInverted: false,
          containsEmoji: false,
        },
        previewCtx
      );
      batch = [];
    };

    for (const stroke of el.strokes) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) continue;
      const sShade = Number.isFinite(Number(stroke.shade))
        ? clampNum(Math.round(Number(stroke.shade)), 0, 100)
        : defaultShade;
      const sDither =
        stroke.dither === "atkinson" || stroke.dither === "blueNoise" || stroke.dither === "bayer" || stroke.dither === "thermal5"
          ? stroke.dither
          : defaultDither;

      if (batch.length > 0 && (sShade !== batchShade || sDither !== batchDither)) {
        flushBatch();
      }
      batchShade = sShade;
      batchDither = sDither;
      batch.push(stroke);
    }
    flushBatch();
  }

  function processImageToCanvas(img, tw, th, opts = {}) {
    const mode = opts.mode || "lineartAtkinson";
    const threshold = opts.threshold ?? 170;
    const contrastVal = Number(opts.contrast) || 0;
    const invert = Boolean(opts.invert);
    const sharpenOn = opts.sharpen !== false;
    const edgeMode = opts.edgeMode || "none";
    const edgeStrength = Number(opts.edgeStrength) || 0;
    const frame = opts.frame || "none";
    const preserveAlpha = opts.preserveAlpha !== undefined ? Boolean(opts.preserveAlpha) : frame === "none";

    const off = document.createElement("canvas");
    off.width = tw;
    off.height = th;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!preserveAlpha) {
      octx.fillStyle = "#ffffff";
      octx.fillRect(0, 0, tw, th);
    } else {
      octx.clearRect(0, 0, tw, th);
    }
    octx.drawImage(img, 0, 0, tw, th);

    const imgData = octx.getImageData(0, 0, tw, th);
    const data = imgData.data;
    const n = tw * th;

    let srcAlpha = null;
    let hasTransparency = false;
    if (preserveAlpha) {
      srcAlpha = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const a = data[i * 4 + 3];
        srcAlpha[i] = a;
        if (a < ALPHA_CUTOFF) hasTransparency = true;
      }
    }

    const lumRaw = new Float32Array(n);
    const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
    const shift = 170 - threshold;

    const useCurve = Array.isArray(opts.curvePoints) && !isIdentityCurve(opts.curvePoints);
    const curveLut = useCurve ? buildCurveLut(opts.curvePoints) : null;

    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      const aByte = srcAlpha ? srcAlpha[i] : data[idx + 3];
      if (hasTransparency && aByte < ALPHA_CUTOFF) {
        // Keep transparent exterior neutral paper-white during blur/DoG/edge passes
        lumRaw[i] = 255;
        continue;
      }
      const alpha = aByte / 255;
      let gray = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      gray = gray * alpha + 255 * (1 - alpha);
      if (contrastVal !== 0) {
        gray = contrastFactor * (gray - 128) + 128;
      }
      if (invert) {
        gray = 255 - gray;
      }
      gray = gray < 0 ? 0 : gray > 255 ? 255 : gray;
      if (curveLut) {
        gray = curveLut[Math.round(gray)];
      }
      lumRaw[i] = gray;
    }

    // Edge extraction & enhancement runs AFTER tone curve and BEFORE dithering
    const lumBase = applyEdgeFilter(lumRaw, tw, th, edgeMode, edgeStrength);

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
          if (hasTransparency && srcAlpha[pos] < ALPHA_CUTOFF) continue;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = (oldVal - newVal) / 8;
          if (err === 0) continue;
          if (x + 1 < tw && (!hasTransparency || srcAlpha[pos + 1] >= ALPHA_CUTOFF)) buf[pos + 1] += err;
          if (x + 2 < tw && (!hasTransparency || srcAlpha[pos + 2] >= ALPHA_CUTOFF)) buf[pos + 2] += err;
          if (y + 1 < th) {
            if (x > 0 && (!hasTransparency || srcAlpha[pos + tw - 1] >= ALPHA_CUTOFF)) buf[pos + tw - 1] += err;
            if (!hasTransparency || srcAlpha[pos + tw] >= ALPHA_CUTOFF) buf[pos + tw] += err;
            if (x + 1 < tw && (!hasTransparency || srcAlpha[pos + tw + 1] >= ALPHA_CUTOFF)) buf[pos + tw + 1] += err;
          }
          if (y + 2 < th && (!hasTransparency || srcAlpha[pos + tw * 2] >= ALPHA_CUTOFF)) buf[pos + tw * 2] += err;
        }
      }
    };

    const noSharpenModes = new Set(["threshold", "lineartAtkinson", "lineart", "manga", "woodcut", "linocut", "engraving"]);
    const lum = sharpenOn && !noSharpenModes.has(mode) ? applyUnsharpMask(lumBase, tw, th, 0.85) : lumBase;

    if (mode === "lineartAtkinson") {
      // Anime/Illustration specialty: DoG dark contour boost + Atkinson shading
      const gSmall = gaussianBlur2D(lumBase, tw, th, 0.7);
      const gLarge = gaussianBlur2D(lumBase, tw, th, 1.9);
      const buf = new Float32Array(n);
      const edgeGain = sharpenOn ? 2.15 : 1.45;
      for (let i = 0; i < n; i++) {
        const valley = gLarge[i] > gSmall[i] ? gLarge[i] - gSmall[i] : 0;
        const v = lift(lumBase[i], 1.38) - valley * edgeGain;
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
          if (hasTransparency && srcAlpha[pos] < ALPHA_CUTOFF) continue;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = (oldVal - newVal) / 42;
          if (err === 0) continue;
          const x1 = x + d, x2 = x + 2 * d, xm1 = x - d, xm2 = x - 2 * d;
          if (x1 >= 0 && x1 < tw && (!hasTransparency || srcAlpha[row + x1] >= ALPHA_CUTOFF)) buf[row + x1] += err * 8;
          if (x2 >= 0 && x2 < tw && (!hasTransparency || srcAlpha[row + x2] >= ALPHA_CUTOFF)) buf[row + x2] += err * 4;
          if (y + 1 < th) {
            const r1 = row + tw;
            if (xm2 >= 0 && xm2 < tw && (!hasTransparency || srcAlpha[r1 + xm2] >= ALPHA_CUTOFF)) buf[r1 + xm2] += err * 2;
            if (xm1 >= 0 && xm1 < tw && (!hasTransparency || srcAlpha[r1 + xm1] >= ALPHA_CUTOFF)) buf[r1 + xm1] += err * 4;
            if (!hasTransparency || srcAlpha[r1 + x] >= ALPHA_CUTOFF) buf[r1 + x] += err * 8;
            if (x1 >= 0 && x1 < tw && (!hasTransparency || srcAlpha[r1 + x1] >= ALPHA_CUTOFF)) buf[r1 + x1] += err * 4;
            if (x2 >= 0 && x2 < tw && (!hasTransparency || srcAlpha[r1 + x2] >= ALPHA_CUTOFF)) buf[r1 + x2] += err * 2;
          }
          if (y + 2 < th) {
            const r2 = row + tw * 2;
            if (xm2 >= 0 && xm2 < tw && (!hasTransparency || srcAlpha[r2 + xm2] >= ALPHA_CUTOFF)) buf[r2 + xm2] += err * 1;
            if (xm1 >= 0 && xm1 < tw && (!hasTransparency || srcAlpha[r2 + xm1] >= ALPHA_CUTOFF)) buf[r2 + xm1] += err * 2;
            if (!hasTransparency || srcAlpha[r2 + x] >= ALPHA_CUTOFF) buf[r2 + x] += err * 4;
            if (x1 >= 0 && x1 < tw && (!hasTransparency || srcAlpha[r2 + x1] >= ALPHA_CUTOFF)) buf[r2 + x1] += err * 2;
            if (x2 >= 0 && x2 < tw && (!hasTransparency || srcAlpha[r2 + x2] >= ALPHA_CUTOFF)) buf[r2 + x2] += err * 1;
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
          if (hasTransparency && srcAlpha[pos] < ALPHA_CUTOFF) continue;
          const oldVal = buf[pos];
          const newVal = oldVal < 128 ? 0 : 255;
          if (newVal === 0) bits[pos] = 1;
          const err = oldVal - newVal;
          if (err === 0) continue;
          const nx = x + dir;
          if (nx >= 0 && nx < tw && (!hasTransparency || srcAlpha[pos + dir] >= ALPHA_CUTOFF)) buf[pos + dir] += err * (7 / 16);
          if (y + 1 < th) {
            const px = x - dir;
            if (px >= 0 && px < tw && (!hasTransparency || srcAlpha[pos + tw - dir] >= ALPHA_CUTOFF)) buf[pos + tw - dir] += err * (3 / 16);
            if (!hasTransparency || srcAlpha[pos + tw] >= ALPHA_CUTOFF) buf[pos + tw] += err * (5 / 16);
            if (nx >= 0 && nx < tw && (!hasTransparency || srcAlpha[pos + tw + dir] >= ALPHA_CUTOFF)) buf[pos + tw + dir] += err * (1 / 16);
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
      const g1 = gaussianBlur2D(lumBase, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumBase, tw, th, 2.0);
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
          const l = lift(lumBase[i], 1.25);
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
      const g1 = gaussianBlur2D(lumBase, tw, th, 0.75);
      const g2 = gaussianBlur2D(lumBase, tw, th, 2.1);
      const sens = Math.max(2.5, 7.2 + (170 - threshold) * 0.08);
      for (let i = 0; i < n; i++) {
        const edge = g2[i] - g1[i];
        if (edge > sens || (lumBase[i] < 38 && edge > 2.0) || lumBase[i] < 16) {
          bits[i] = 1;
        }
      }
    } else if (mode === "woodcut") {
      // Copperplate / Woodcut +/-45° Cross-Hatching
      const g1 = gaussianBlur2D(lumBase, tw, th, 0.75);
      const g2 = gaussianBlur2D(lumBase, tw, th, 2.1);
      const sm = gaussianBlur2D(lumBase, tw, th, 0.6);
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
      const sm = gaussianBlur2D(lumBase, tw, th, 1.0);
      const g1 = gaussianBlur2D(lumBase, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumBase, tw, th, 2.4);
      const localMean = boxBlur2D(boxBlur2D(lumBase, tw, th, 12), tw, th, 12);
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
      const g1 = gaussianBlur2D(lumBase, tw, th, 0.7);
      const g2 = gaussianBlur2D(lumBase, tw, th, 2.0);
      const period = 4;
      for (let y0 = 0; y0 < th; y0 += period) {
        const y1 = Math.min(th, y0 + period);
        const rowsInStrip = y1 - y0;
        const cy = (y0 + y1 - 1) / 2;
        for (let x = 0; x < tw; x++) {
          let sumL = 0;
          for (let y = y0; y < y1; y++) sumL += lift(lumBase[y * tw + x], 1.35);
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
        if (lumBase[i] < threshold) bits[i] = 1;
      }
    }

    let blackCount = 0;
    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      if (hasTransparency && srcAlpha[i] < ALPHA_CUTOFF) {
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 0;
        continue;
      }
      const b = bits[i];
      if (b) blackCount++;
      const v = b ? 0 : 255;
      data[idx] = data[idx + 1] = data[idx + 2] = v;
      data[idx + 3] = 255;
    }

    octx.putImageData(imgData, 0, 0);
    return { canvas: off, inkRatio: blackCount / n };
  }

  /**
   * Render a standalone emoji glyph at high resolution on a transparent canvas,
   * tightly crop to its non-transparent alpha bounds with ~6% margin, and return
   * { dataUrl, width, height } ready for createImageElement().
   */
  function rasterizeEmojiToImage(emoji, size = 256) {
    const glyph = typeof emoji === "string" ? emoji.trim() : "";
    if (!glyph) return null;
    const canvasSize = clampNum(Math.round(Number(size) || 256), 32, 1024);

    const src = document.createElement("canvas");
    src.width = canvasSize;
    src.height = canvasSize;
    const sctx = src.getContext("2d", { willReadFrequently: true });
    sctx.clearRect(0, 0, canvasSize, canvasSize);

    const fontPx = Math.round(canvasSize * 0.72);
    sctx.font = `${fontPx}px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillStyle = "#000000";
    sctx.fillText(glyph, canvasSize / 2, canvasSize / 2 + Math.round(fontPx * 0.04));

    const imgData = sctx.getImageData(0, 0, canvasSize, canvasSize);
    const d = imgData.data;
    let minX = canvasSize;
    let minY = canvasSize;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < canvasSize; y++) {
      const row = y * canvasSize;
      for (let x = 0; x < canvasSize; x++) {
        if (d[(row + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      const fallbackUrl = src.toDataURL("image/png");
      registerImage(fallbackUrl, src);
      return { dataUrl: fallbackUrl, width: canvasSize, height: canvasSize };
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const margin = Math.max(2, Math.round(Math.max(cropW, cropH) * 0.06));
    const outW = cropW + margin * 2;
    const outH = cropH + margin * 2;

    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const octx = out.getContext("2d");
    octx.clearRect(0, 0, outW, outH);
    octx.drawImage(src, minX, minY, cropW, cropH, margin, margin, cropW, cropH);

    const dataUrl = out.toDataURL("image/png");
    registerImage(dataUrl, out);
    return { dataUrl, width: outW, height: outH };
  }

  // --- Artistic Photo Frames Engine ---

  function computeFrameLayout(frame, w, h) {
    const f = frame || "none";
    const hw = w / 2;
    const hh = h / 2;
    const minSide = Math.min(w, h);

    if (f === "polaroid") {
      const side = Math.max(4, Math.round(minSide * 0.068));
      const top = side;
      const bottom = Math.max(14, Math.round(h * 0.21));
      const pw = Math.max(8, w - side * 2);
      const ph = Math.max(8, h - top - bottom);
      return {
        frame: f,
        photoRect: { x: -hw + side, y: -hh + top, w: pw, h: ph },
        padNeeded: 8,
        side,
        top,
        bottom,
      };
    }

    if (f === "stamp") {
      const r = clampNum(Math.round(minSide * 0.036 * 2) / 2, 2.5, 4.5);
      const margin = Math.max(7, Math.round(r * 2.15) + 2);
      const pw = Math.max(8, w - margin * 2);
      const ph = Math.max(8, h - margin * 2);
      return {
        frame: f,
        photoRect: { x: -hw + margin, y: -hh + margin, w: pw, h: ph },
        padNeeded: 8,
        scallopR: r,
        margin,
      };
    }

    if (f === "film") {
      const landscape = w > h * 1.15;
      const rail = Math.max(10, Math.min(20, Math.round(minSide * 0.135)));
      if (landscape) {
        const pw = Math.max(8, w - 6);
        const ph = Math.max(8, h - rail * 2);
        return {
          frame: f,
          photoRect: { x: -hw + 3, y: -hh + rail, w: pw, h: ph },
          padNeeded: 8,
          landscape: true,
          rail,
        };
      }
      const pw = Math.max(8, w - rail * 2);
      const ph = Math.max(8, h - 6);
      return {
        frame: f,
        photoRect: { x: -hw + rail, y: -hh + 3, w: pw, h: ph },
        padNeeded: 8,
        landscape: false,
        rail,
      };
    }

    if (f === "double") {
      const gap = Math.max(3, Math.round(minSide * 0.042));
      const mat = Math.max(2, Math.round(minSide * 0.03));
      const inset = gap + mat + 2;
      const pw = Math.max(8, w - inset * 2);
      const ph = Math.max(8, h - inset * 2);
      return {
        frame: f,
        photoRect: { x: -hw + inset, y: -hh + inset, w: pw, h: ph },
        padNeeded: 8,
        gap,
        inset,
      };
    }

    if (f === "circle") {
      const rx = Math.max(6, hw - 1);
      const ry = Math.max(6, hh - 1);
      const ringGap = Math.max(4, Math.round(minSide * 0.055));
      const irx = Math.max(4, rx - ringGap);
      const iry = Math.max(4, ry - ringGap);
      return {
        frame: f,
        photoRect: { x: -irx, y: -iry, w: irx * 2, h: iry * 2 },
        padNeeded: 8,
        rx,
        ry,
        irx,
        iry,
      };
    }

    if (f === "tape") {
      const inset = 3;
      const pw = Math.max(8, w - inset * 2);
      const ph = Math.max(8, h - inset * 2);
      return {
        frame: f,
        photoRect: { x: -hw + inset, y: -hh + inset, w: pw, h: ph },
        padNeeded: 20,
        inset,
      };
    }

    if (f === "macWindow") {
      const shadow = 2;
      const titleH = clampNum(Math.round(h * 0.145), 13, 20);
      const ww = Math.max(16, w - shadow);
      const wh = Math.max(20, h - shadow);
      const pw = Math.max(8, ww - 4);
      const ph = Math.max(8, wh - titleH - 4);
      return {
        frame: f,
        photoRect: { x: -hw + 2, y: -hh + titleH + 2, w: pw, h: ph },
        padNeeded: 10,
        shadow,
        titleH,
        ww,
        wh,
      };
    }

    return {
      frame: "none",
      photoRect: { x: -hw, y: -hh, w, h },
      padNeeded: 6,
    };
  }

  function traceStampPath(ctx, hw, hh, w, h, r) {
    const nx = Math.max(4, Math.round(w / (r * 3.1)));
    const ny = Math.max(4, Math.round(h / (r * 3.1)));
    const pitchX = w / nx;
    const pitchY = h / ny;
    const safeR = Math.min(r, Math.min(pitchX, pitchY) * 0.36);

    ctx.beginPath();
    ctx.moveTo(-hw, -hh);

    // Top edge (left -> right) with inward semicircular notches
    for (let i = 0; i < nx; i++) {
      const cx = -hw + (i + 0.5) * pitchX;
      ctx.lineTo(cx - safeR, -hh);
      ctx.arc(cx, -hh, safeR, Math.PI, 0, true);
    }
    ctx.lineTo(hw, -hh);

    // Right edge (top -> bottom)
    for (let i = 0; i < ny; i++) {
      const cy = -hh + (i + 0.5) * pitchY;
      ctx.lineTo(hw, cy - safeR);
      ctx.arc(hw, cy, safeR, -Math.PI / 2, Math.PI / 2, true);
    }
    ctx.lineTo(hw, hh);

    // Bottom edge (right -> left)
    for (let i = nx - 1; i >= 0; i--) {
      const cx = -hw + (i + 0.5) * pitchX;
      ctx.lineTo(cx + safeR, hh);
      ctx.arc(cx, hh, safeR, 0, Math.PI, true);
    }
    ctx.lineTo(-hw, hh);

    // Left edge (bottom -> top)
    for (let i = ny - 1; i >= 0; i--) {
      const cy = -hh + (i + 0.5) * pitchY;
      ctx.lineTo(-hw, cy + safeR);
      ctx.arc(-hw, cy, safeR, Math.PI / 2, -Math.PI / 2, true);
    }
    ctx.closePath();
  }

  function drawMaskingTapeStrip(ctx, cx, cy, angleDeg, tapeW, tapeH) {
    const htw = tapeW / 2;
    const hth = tapeH / 2;
    const teeth = 3;
    const stepY = tapeH / teeth;
    const jag = Math.max(1.5, tapeH * 0.16);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(degToRad(angleDeg));

    // Torn-edge masking tape silhouette
    ctx.beginPath();
    ctx.moveTo(-htw, -hth);
    ctx.lineTo(htw, -hth);
    for (let i = 0; i < teeth; i++) {
      const yMid = -hth + (i + 0.5) * stepY;
      const yEnd = -hth + (i + 1) * stepY;
      ctx.lineTo(htw - jag, yMid);
      ctx.lineTo(htw, yEnd);
    }
    ctx.lineTo(-htw, hth);
    for (let i = teeth - 1; i >= 0; i--) {
      const yMid = -hth + (i + 0.5) * stepY;
      const yEnd = -hth + i * stepY;
      ctx.lineTo(-htw + jag, yMid);
      ctx.lineTo(-htw, yEnd);
    }
    ctx.closePath();

    // Paper-white translucent backing
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Crisp 1-bit diagonal dithered washi-tape texture clipped inside the strip
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;
    ctx.setLineDash([1.5, 2.5]);
    for (let sx = -htw - tapeH; sx <= htw + tapeH; sx += 3.5) {
      ctx.beginPath();
      ctx.moveTo(sx, -hth - 1);
      ctx.lineTo(sx + tapeH * 0.72, hth + 1);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Crisp 1px outer tape contour
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawPhotoInRect(ctx, processedCanvas, rect, flipX, flipY) {
    if (!flipX && !flipY) {
      ctx.drawImage(processedCanvas, rect.x, rect.y, rect.w, rect.h);
      return;
    }
    ctx.save();
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.drawImage(processedCanvas, -rect.w / 2, -rect.h / 2, rect.w, rect.h);
    ctx.restore();
  }

  /**
   * Draw processed image + artistic photo frame in element local space (-w/2..w/2, -h/2..h/2).
   * flipX/flipY flips ONLY the inner photo while keeping frame chrome (e.g. macWindow close box) authentic.
   */
  function drawFramedImage(ctx, processedCanvas, w, h, frame, opts = {}) {
    const layout = computeFrameLayout(frame, w, h);
    const { photoRect } = layout;
    const hw = w / 2;
    const hh = h / 2;
    const f = layout.frame;
    const flipX = Boolean(opts && opts.flipX);
    const flipY = Boolean(opts && opts.flipY);

    ctx.imageSmoothingEnabled = false;

    if (f === "none") {
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      return;
    }

    if (f === "polaroid") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-hw, -hh, w, h);
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      // Outer hairline border
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 0.6, -hh + 0.6, Math.max(1, w - 1.2), Math.max(1, h - 1.2));
      // Subtle inner hairline around photo window
      ctx.lineWidth = 1;
      ctx.strokeRect(photoRect.x - 0.5, photoRect.y - 0.5, photoRect.w + 1, photoRect.h + 1);
      return;
    }

    if (f === "stamp") {
      traceStampPath(ctx, hw, hh, w, h, layout.scallopR);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      ctx.lineWidth = 1;
      ctx.strokeRect(photoRect.x - 0.5, photoRect.y - 0.5, photoRect.w + 1, photoRect.h + 1);
      return;
    }

    if (f === "film") {
      // Solid 35mm dark cinema border
      ctx.fillStyle = "#000000";
      ctx.fillRect(-hw, -hh, w, h);
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);

      // Crisp white sprocket perforations along both cinema rails
      ctx.fillStyle = "#ffffff";
      const rail = layout.rail;
      if (layout.landscape) {
        const holeH = Math.max(4, Math.round(rail * 0.52));
        const holeW = Math.max(5, Math.round(rail * 0.62));
        const pitch = Math.max(holeW + 4, Math.round(rail * 1.15));
        const count = Math.max(3, Math.floor((w - 8) / pitch));
        const span = (count - 1) * pitch + holeW;
        const startX = -span / 2;
        const topY = -hh + (rail - holeH) / 2;
        const botY = hh - rail + (rail - holeH) / 2;
        for (let i = 0; i < count; i++) {
          const hx = startX + i * pitch;
          drawRoundedRectPath(ctx, hx, topY, holeW, holeH, 1.5);
          ctx.fill();
          drawRoundedRectPath(ctx, hx, botY, holeW, holeH, 1.5);
          ctx.fill();
        }
      } else {
        const holeW = Math.max(4, Math.round(rail * 0.52));
        const holeH = Math.max(5, Math.round(rail * 0.62));
        const pitch = Math.max(holeH + 4, Math.round(rail * 1.15));
        const count = Math.max(3, Math.floor((h - 8) / pitch));
        const span = (count - 1) * pitch + holeH;
        const startY = -span / 2;
        const leftX = -hw + (rail - holeW) / 2;
        const rightX = hw - rail + (rail - holeW) / 2;
        for (let i = 0; i < count; i++) {
          const hy = startY + i * pitch;
          drawRoundedRectPath(ctx, leftX, hy, holeW, holeH, 1.5);
          ctx.fill();
          drawRoundedRectPath(ctx, rightX, hy, holeW, holeH, 1.5);
          ctx.fill();
        }
      }
      return;
    }

    if (f === "double") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-hw, -hh, w, h);
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 0.6, -hh + 0.6, Math.max(1, w - 1.2), Math.max(1, h - 1.2));
      const g = layout.gap;
      ctx.lineWidth = 1;
      ctx.strokeRect(-hw + g + 0.5, -hh + g + 0.5, Math.max(1, w - (g + 0.5) * 2), Math.max(1, h - (g + 0.5) * 2));
      return;
    }

    if (f === "circle") {
      // White oval/circle badge backdrop
      ctx.beginPath();
      ctx.ellipse(0, 0, layout.rx, layout.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Clipped circular/oval photo
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, layout.irx, layout.iry, 0, 0, Math.PI * 2);
      ctx.clip();
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      ctx.restore();

      // Crisp solid inner ring
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, layout.irx, layout.iry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Delicate dashed outer badge ring
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.ellipse(0, 0, layout.rx, layout.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }

    if (f === "tape") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-hw, -hh, w, h);
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1;
      ctx.strokeRect(-hw + 0.5, -hh + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));

      const minSide = Math.min(w, h);
      const tapeW = clampNum(Math.round(minSide * 0.36), 18, 44);
      const tapeH = clampNum(Math.round(tapeW * 0.34), 8, 14);
      drawMaskingTapeStrip(ctx, -hw + tapeW * 0.18, -hh + tapeH * 0.12, -36, tapeW, tapeH);
      drawMaskingTapeStrip(ctx, hw - tapeW * 0.18, -hh + tapeH * 0.12, 36, tapeW, tapeH);
      return;
    }

    if (f === "macWindow") {
      const { shadow, titleH, ww, wh } = layout;
      const wx = -hw;
      const wy = -hh;

      // Crisp 1-bit drop shadow
      ctx.fillStyle = "#000000";
      ctx.fillRect(wx + shadow, wy + shadow, ww, wh);

      // White window body
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(wx, wy, ww, wh);

      // Classic horizontal pinstripe titlebar
      ctx.fillStyle = "#000000";
      const stripeTop = wy + 3;
      const stripeBot = wy + titleH - 3;
      for (let sy = stripeTop; sy <= stripeBot; sy += 2) {
        ctx.fillRect(wx + 4, sy, Math.max(2, ww - 8), 1);
      }

      // Close box square cutout on left of titlebar
      const boxSize = clampNum(titleH - 6, 7, 11);
      const boxY = wy + Math.round((titleH - boxSize) / 2);
      const boxX = wx + 6;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(boxX - 2, wy + 2, boxSize + 4, titleH - 4);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxSize - 1, boxSize - 1);

      // Titlebar bottom divider line
      ctx.fillStyle = "#000000";
      ctx.fillRect(wx, wy + titleH, ww, 1);

      // Photo inside window body (flips photo only; close box stays top-left!)
      drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);

      // Crisp outer 1.5px window border
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wx + 0.75, wy + 0.75, Math.max(1, ww - 1.5), Math.max(1, wh - 1.5));
      return;
    }

    drawPhotoInRect(ctx, processedCanvas, photoRect, flipX, flipY);
  }

  function getProcessedImageCanvas(el, img, targetW, targetH) {
    const tw = Math.max(4, Math.min(640, Math.round(targetW ?? el.w)));
    const th = Math.max(4, Math.min(640, Math.round(targetH ?? el.h)));
    const sharpenOn = el.sharpen !== false;
    const curveSig = serializeCurvePoints(el.curvePoints);
    const edgeSig = `${el.edgeMode || "none"}:${Math.round(Number(el.edgeStrength) || 0)}`;
    const preserveAlpha = !el.frame || el.frame === "none";
    const urlSig = el.dataUrl ? `${el.dataUrl.length}:${el.dataUrl.slice(-16)}` : "0";
    const key = `${el.id}|${urlSig}|${tw}x${th}|${el.mode}|${el.threshold}|${el.contrast}|${el.invert}|${sharpenOn}|${curveSig}|${edgeSig}|a${preserveAlpha ? 1 : 0}`;
    const existing = processedImageCache.get(key);
    if (existing) return existing;

    if (processedImageCache.size > 48) {
      processedImageCache.clear();
    }

    const res = processImageToCanvas(img, tw, th, { ...el, preserveAlpha });
    processedImageCache.set(key, res.canvas);
    return res.canvas;
  }

  function renderImageModePreview(dataUrl, tw, th, opts = {}) {
    const img = typeof dataUrl === "string" ? loadImageFromDataUrl(dataUrl) : dataUrl;
    if (!img) return null;

    const frame = opts.frame || "none";
    const flipX = Boolean(opts.flipX);
    const flipY = Boolean(opts.flipY);

    if (frame === "none" && !flipX && !flipY) {
      return processImageToCanvas(img, tw, th, { ...opts, preserveAlpha: true });
    }

    const pad = frame === "none" ? 0 : frame === "tape" ? 10 : frame === "macWindow" ? 4 : 2;
    const innerW = Math.max(12, tw - pad * 2);
    const innerH = Math.max(12, th - pad * 2);
    const layout = computeFrameLayout(frame, innerW, innerH);
    const pw = Math.max(4, Math.round(layout.photoRect.w));
    const ph = Math.max(4, Math.round(layout.photoRect.h));
    const processed = processImageToCanvas(img, pw, ph, { ...opts, preserveAlpha: frame === "none" });

    const out = document.createElement("canvas");
    out.width = tw;
    out.height = th;
    const octx = out.getContext("2d", { willReadFrequently: true });
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, tw, th);
    octx.save();
    octx.translate(tw / 2, th / 2);
    drawFramedImage(octx, processed.canvas, innerW, innerH, frame, { flipX, flipY });
    octx.restore();

    const imgData = octx.getImageData(0, 0, tw, th);
    const d = imgData.data;
    const total = tw * th;
    let blackCount = 0;
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const b = d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114 < 128 ? 1 : 0;
      if (b) blackCount++;
      const v = b ? 0 : 255;
      d[idx] = d[idx + 1] = d[idx + 2] = v;
      d[idx + 3] = 255;
    }
    octx.putImageData(imgData, 0, 0);
    return { canvas: out, inkRatio: blackCount / total };
  }

  function renderImageToBuffer(monoBits, widthDots, heightDots, el, onAsyncLoad, previewCtx) {
    const img = loadImageFromDataUrl(el.dataUrl, onAsyncLoad);
    if (!img) return;

    const frame = el.frame || "none";
    const layout = computeFrameLayout(frame, el.w, el.h);
    const region = clampedBounds(el, widthDots, heightDots, layout.padNeeded);
    if (region.bw <= 0 || region.bh <= 0) return;

    const processed = getProcessedImageCanvas(el, img, layout.photoRect.w, layout.photoRect.h);
    maskCtx.clearRect(region.x0, region.y0, region.bw, region.bh);
    maskCtx.save();
    applyElementTransform(maskCtx, el);
    drawFramedImage(maskCtx, processed, el.w, el.h, frame, {
      flipX: Boolean(el.flipX),
      flipY: Boolean(el.flipY),
    });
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
        const luma = d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114;
        monoBits[rowOffset + px] = luma < 128 ? 1 : 0;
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

  /**
   * Physically grounded 203 DPI thermal paper & hardware concentration (35..95) simulation.
   * Renders warm off-white thermal sticker paper (#fcfbf8), continuous ink density,
   * low-density isolated-dot preheat fade, and high-density directional thermal bloom.
   */
  function renderThermalPaperPreview(monoBits, widthDots, heightDots, concentration = 75) {
    const conc = clampNum(Math.round(Number(concentration) || 75), 35, 95);
    const out = new Uint8ClampedArray(widthDots * heightDots * 4);

    // Warm matte thermal sticker paper (#fcfbf8)
    const PR = 252;
    const PG = 251;
    const PB = 248;

    // Continuous piecewise ink darkness anchors:
    // 35 -> (92,92,98), 50 -> (56,56,62), 75 -> (24,24,28), 95 -> (8,8,10)
    let inkR, inkG, inkB;
    if (conc <= 50) {
      const t = (conc - 35) / 15;
      inkR = 92 + (56 - 92) * t;
      inkG = 92 + (56 - 92) * t;
      inkB = 98 + (62 - 98) * t;
    } else if (conc <= 75) {
      const t = (conc - 50) / 25;
      inkR = 56 + (24 - 56) * t;
      inkG = 56 + (24 - 56) * t;
      inkB = 62 + (28 - 62) * t;
    } else {
      const t = (conc - 75) / 20;
      inkR = 24 + (8 - 24) * t;
      inkG = 24 + (8 - 24) * t;
      inkB = 28 + (10 - 28) * t;
    }

    // Low-density isolated-dot heat-history factor (strongest at 35, vanishes by 65)
    const lowFadeFactor = conc < 65 ? ((65 - conc) / 30) * 0.34 : 0;

    // High-density dot bloom / thermal heat bleed into adjacent white pixels
    let bloomStrength = 0;
    if (conc > 55 && conc <= 75) {
      bloomStrength = ((conc - 55) / 20) * 0.08;
    } else if (conc > 75) {
      bloomStrength = 0.08 + ((conc - 75) / 20) * 0.34;
    }

    for (let y = 0; y < heightDots; y++) {
      const row = y * widthDots;
      const hasUp = y > 0;
      const hasDown = y + 1 < heightDots;
      const rowUp = row - widthDots;
      const rowDown = row + widthDots;

      for (let x = 0; x < widthDots; x++) {
        const i = row + x;
        const idx = i * 4;
        const bit = monoBits[i];
        const hasLeft = x > 0;
        const hasRight = x + 1 < widthDots;

        if (bit) {
          if (lowFadeFactor > 0) {
            const nUp = hasUp ? monoBits[rowUp + x] : 0;
            const nDown = hasDown ? monoBits[rowDown + x] : 0;
            const nLeft = hasLeft ? monoBits[i - 1] : 0;
            const nRight = hasRight ? monoBits[i + 1] : 0;
            const cardinal = nUp + nDown + nLeft + nRight;
            const heatRatio = Math.min(1, cardinal * 0.22 + nUp * 0.14);
            const fade = lowFadeFactor * (1 - heatRatio);
            out[idx] = Math.round(inkR + (PR - inkR) * fade);
            out[idx + 1] = Math.round(inkG + (PG - inkG) * fade);
            out[idx + 2] = Math.round(inkB + (PB - inkB) * fade);
          } else {
            out[idx] = Math.round(inkR);
            out[idx + 1] = Math.round(inkG);
            out[idx + 2] = Math.round(inkB);
          }
          out[idx + 3] = 255;
        } else {
          if (bloomStrength > 0) {
            const nUp = hasUp ? monoBits[rowUp + x] : 0;
            const nDown = hasDown ? monoBits[rowDown + x] : 0;
            const nLeft = hasLeft ? monoBits[i - 1] : 0;
            const nRight = hasRight ? monoBits[i + 1] : 0;
            const nTL = hasUp && hasLeft ? monoBits[rowUp + x - 1] : 0;
            const nTR = hasUp && hasRight ? monoBits[rowUp + x + 1] : 0;
            const nBL = hasDown && hasLeft ? monoBits[rowDown + x - 1] : 0;
            const nBR = hasDown && hasRight ? monoBits[rowDown + x + 1] : 0;

            // Thermal printhead retains extra trailing heat along feed axis (nUp)
            const heatSum = nUp * 1.35 + nDown * 0.85 + nLeft + nRight + (nTL + nTR + nBL + nBR) * 0.35;
            if (heatSum > 0) {
              const bleed = Math.min(0.72, (heatSum / 4.2) * bloomStrength);
              out[idx] = Math.round(PR + (inkR - PR) * bleed);
              out[idx + 1] = Math.round(PG + (inkG - PG) * bleed);
              out[idx + 2] = Math.round(PB + (inkB - PB) * bleed);
              out[idx + 3] = 255;
              continue;
            }
          }
          out[idx] = PR;
          out[idx + 1] = PG;
          out[idx + 2] = PB;
          out[idx + 3] = 255;
        }
      }
    }

    return out;
  }

  function renderDocument(doc, options = {}) {
    const { targetCanvas = null, thermalPreview = true, onAsyncImageLoad = null } = options;
    const previewMode =
      options.previewMode === "paper" || options.previewMode === "dots" || options.previewMode === "smooth"
        ? options.previewMode
        : thermalPreview === false
          ? "smooth"
          : "dots";

    const { widthDots, heightDots } = M1Templates.paperToDots(doc.paper);
    const concentration = clampNum(Math.round(Number(doc.concentration) || 75), 35, 95);

    const canvas = targetCanvas || document.createElement("canvas");
    if (canvas.width !== widthDots) canvas.width = widthDots;
    if (canvas.height !== heightDots) canvas.height = heightDots;

    ensureMaskSize(widthDots, heightDots);

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, widthDots, heightDots);

    const previewCtx = previewMode === "smooth" ? ctx : null;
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
      } else if (el.type === "doodle") {
        renderDoodleToBuffer(monoBits, widthDots, heightDots, el, threshold, previewCtx);
      }
    }

    // 3. Build exact 0/255 RGBA buffer for M1Raster.rasterize (100% unchanged regardless of previewMode)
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

    if (previewMode === "paper") {
      const paperRgba = renderThermalPaperPreview(monoBits, widthDots, heightDots, concentration);
      const outImg = ctx.createImageData(widthDots, heightDots);
      outImg.data.set(paperRgba);
      ctx.putImageData(outImg, 0, 0);
    } else if (previewMode === "dots") {
      const outImg = ctx.createImageData(widthDots, heightDots);
      outImg.data.set(monoRgba);
      ctx.putImageData(outImg, 0, 0);
    }

    return {
      canvas,
      raster,
      monoBits,
      monoRgba,
      previewMode,
      concentration,
      widthDots,
      heightDots,
      blackDots,
      inkRatio: blackDots / (widthDots * heightDots),
      isEmpty: blackDots === 0,
    };
  }

  /**
   * Render a high-resolution shareable presentation PNG canvas with a soft
   * blush-neutral studio mat, rounded die-cut sticker shadow, and crisp
   * scale× upscaled thermal-paper density simulation.
   */
  function renderShareablePaperCanvas(doc, scale = 3) {
    const s = clampNum(Math.round(Number(scale) || 3), 1, 6);
    const rendered = renderDocument(doc, { previewMode: "paper" });
    const sw = rendered.widthDots * s;
    const sh = rendered.heightDots * s;
    const pad = Math.round(Math.max(32, Math.min(sw, sh) * 0.14));
    const outW = sw + pad * 2;
    const outH = sh + pad * 2;
    const cornerR = Math.round(4.5 * s);

    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const octx = out.getContext("2d");

    // Subtle warm Oink blush/neutral studio presentation mat
    if (typeof octx.createLinearGradient === "function") {
      const grad = octx.createLinearGradient(0, 0, outW, outH);
      grad.addColorStop(0, "#faf5f7");
      grad.addColorStop(0.55, "#f5eff2");
      grad.addColorStop(1, "#efe8ec");
      octx.fillStyle = grad;
    } else {
      octx.fillStyle = "#f5eff2";
    }
    octx.fillRect(0, 0, outW, outH);

    // Crisp multi-layer realistic die-cut sticker drop shadow
    octx.save();
    octx.shadowColor = "rgba(27, 28, 34, 0.13)";
    octx.shadowBlur = Math.round(14 * s);
    octx.shadowOffsetX = 0;
    octx.shadowOffsetY = Math.round(5 * s);
    octx.fillStyle = "#fcfbf8";
    drawRoundedRectPath(octx, pad, pad, sw, sh, cornerR);
    octx.fill();
    octx.restore();

    // Crisp nearest-neighbor scale× thermal paper sticker clipped to die-cut rounded corners
    octx.save();
    drawRoundedRectPath(octx, pad, pad, sw, sh, cornerR);
    octx.clip();
    octx.imageSmoothingEnabled = false;
    octx.drawImage(rendered.canvas, 0, 0, rendered.widthDots, rendered.heightDots, pad, pad, sw, sh);
    octx.restore();

    // Subtle tactile die-cut sticker edge hairline
    octx.save();
    drawRoundedRectPath(octx, pad + 0.5, pad + 0.5, sw - 1, sh - 1, cornerR);
    octx.strokeStyle = "rgba(27, 28, 34, 0.08)";
    octx.lineWidth = Math.max(1, s * 0.4);
    octx.stroke();
    octx.restore();

    return out;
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
          text: `TPrint\n打印测试\n${paper.widthMm}×${paper.heightMm} mm`,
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
    return renderDocument(testDoc, { previewMode: "dots" });
  }

  return {
    FONT_STACKS,
    TONE_PREVIEW_HEX,
    TONE_TO_SHADE,
    TEXT_DITHER_MODES,
    IMAGE_MODES,
    EDGE_MODES,
    FRAME_CATALOG,
    DEFAULT_CURVE_POINTS,
    CURVE_PRESETS,
    CURVE_PRESET_LIST,
    shadeToTone,
    normalizeCurvePoints,
    isIdentityCurve,
    buildCurveLut,
    computeImageHistogram,
    applyEdgeFilter,
    hasColorEmoji,
    splitGraphemes,
    computeFrameLayout,
    drawFramedImage,
    drawDoodleStrokePath,
    renderThermalPaperPreview,
    renderShareablePaperCanvas,
    sampleToneBit,
    registerImage,
    processImageToCanvas,
    rasterizeEmojiToImage,
    renderImageModePreview,
    renderAlgorithmPreview: renderImageModePreview,
    localToWorld,
    worldToLocal,
    getElementCorners,
    getWorldBounds,
    hitTestElement,
    layoutText,
    measureTextElementHeight,
    renderDocument,
    renderTestLabel,
  };
})();

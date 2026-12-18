// Haqiqiy crystal-clear refraksiya + RGB xromatik dispersiya sozlamalari
export const DOCK_GLASS_CONFIG = {
  glassThickness: 96,
  bezelWidth: 34,
  ior: 1.58,
  scaleRatio: 1.25,
  blur: 0,
  saturate: 1.4,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

export const SWITCHER_GLASS_CONFIG = {
  glassThickness: 64,
  bezelWidth: 26,
  ior: 1.62,
  scaleRatio: 1.3,
  blur: 0,
  saturate: 1.5,
  chromatic: true,
  dispersion: 0.2,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

export const SURFACE_GLASS_CONFIG = {
  glassThickness: 90,
  bezelWidth: 40,
  ior: 1.55,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.35,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.85,
  balancedSpecular: false,
};

export const PILL_GLASS_CONFIG = {
  glassThickness: 72,
  bezelWidth: 28,
  ior: 1.56,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

export const ORB_GLASS_CONFIG = {
  glassThickness: 96,
  bezelWidth: 36,
  ior: 1.62,
  scaleRatio: 1.32,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.2,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

export const MODAL_GLASS_CONFIG = {
  glassThickness: 108,
  bezelWidth: 46,
  ior: 1.58,
  scaleRatio: 1.28,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

export const CLOSE_GLASS_CONFIG = {
  glassThickness: 44,
  bezelWidth: 16,
  ior: 1.6,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

export const CTA_GLASS_CONFIG = {
  glassThickness: 60,
  bezelWidth: 24,
  ior: 1.56,
  scaleRatio: 1.18,
  blur: 0,
  saturate: 1.35,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const mapCache = new Map();
const MAX_CACHE_ENTRIES = 36;

function cacheSet(key, value) {
  if (mapCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = mapCache.keys().next().value;
    mapCache.delete(firstKey);
  }
  mapCache.set(key, value);
}

// Faqat SVG backdrop-filter'ni jonli render qilmaydigan Gecko/Apple WebKit'ni ajratamiz
// (Electron, Tauri, Arc, Vivaldi, Brave, Opera, Edge, Chrome, Android WebView hammasi ishlaydi)
export function isSvgBackdropSupported() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const supportsSyntax =
    window.CSS?.supports?.('backdrop-filter', 'url(#lg)') ||
    window.CSS?.supports?.('-webkit-backdrop-filter', 'url(#lg)');
  if (!supportsSyntax) return false;

  const ua = navigator.userAgent;
  const isGecko = /Gecko\/\d+/i.test(ua) && !/like Gecko/i.test(ua);
  const isIOS =
    /(iPad|iPhone|iPod)/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAppleSafari =
    /Safari/i.test(ua) &&
    !/(Chrome|Chromium|Edg|OPR|Brave|Vivaldi|YaBrowser|SamsungBrowser|Electron)/i.test(ua);

  return !isGecko && !isIOS && !isAppleSafari;
}

// Squircle convex profil (demo.js dagi formula)
function surfaceFn(x) {
  return Math.pow(Math.max(0, 1 - Math.pow(1 - x, 4)), 0.25);
}

function calcRefractionProfile(glassThickness, bezelWidth, ior, samples = 128) {
  const eta = 1 / ior;
  const p = new Float64Array(samples);
  let maxDisp = 0;

  for (let i = 0; i < samples; i++) {
    const x = i / samples;
    const y = surfaceFn(x);
    const dx = x < 1 ? 0.0001 : -0.0001;
    const y2 = surfaceFn(x + dx);
    const deriv = (y2 - y) / dx;
    const mag = Math.sqrt(deriv * deriv + 1);
    const nx = -deriv / mag;
    const ny = -1 / mag;
    const k = 1 - eta * eta * (1 - ny * ny);

    if (k < 0) {
      p[i] = 0;
      continue;
    }

    const sq = Math.sqrt(k);
    const rx = -(eta * ny + sq) * nx;
    const ry = eta - (eta * ny + sq) * ny;
    const disp = ry !== 0 ? rx * ((y * bezelWidth + glassThickness) / ry) : 0;
    p[i] = disp;

    const absDisp = Math.abs(disp);
    if (absDisp > maxDisp) maxDisp = absDisp;
  }

  return { profile: p, maxDisp: maxDisp || 1 };
}

// 1x to'liq aniqlikdagi displacement map (qirra sinishi o'tkir va suyuq chiqishi uchun)
function getDisplacementMapUrl(w, h, radius, bezel, cfg) {
  const key = `d1|${w}x${h}|${radius.toFixed(1)}|${bezel.toFixed(1)}|${cfg.glassThickness}|${cfg.ior}`;
  if (mapCache.has(key)) return mapCache.get(key);

  const { profile, maxDisp } = calcRefractionProfile(
    cfg.glassThickness,
    bezel,
    cfg.ior,
    128
  );

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    d[i] = 128;
    d[i + 1] = 128;
    d[i + 2] = 0;
    d[i + 3] = 255;
  }

  const r = radius;
  const rSq = r * r;
  const r1 = r + 1;
  const r1Sq = r1 * r1;
  const rBSq = Math.max(r - bezel, 0) ** 2;
  const wB = w - r * 2;
  const hB = h - r * 2;
  const S = profile.length;
  const rDiff = r1 - r || 1;

  for (let y1 = 0; y1 < h; y1++) {
    const y = y1 < r ? y1 - r : y1 >= h - r ? y1 - r - hB : 0;
    const ySq = y * y;
    for (let x1 = 0; x1 < w; x1++) {
      const x = x1 < r ? x1 - r : x1 >= w - r ? x1 - r - wB : 0;
      const dSq = x * x + ySq;
      if (dSq > r1Sq || dSq < rBSq) continue;

      const dist = Math.sqrt(dSq);
      if (dist === 0) continue;

      const fromSide = r - dist;
      const op = dSq < rSq ? 1 : 1 - (dist - r) / rDiff;
      if (op <= 0) continue;

      const bi = Math.min(Math.max(((fromSide / bezel) * S) | 0, 0), S - 1);
      const disp = profile[bi] || 0;
      const dX = (-(x / dist) * disp) / maxDisp;
      const dY = (-(y / dist) * disp) / maxDisp;

      const idx = (y1 * w + x1) * 4;
      d[idx] = (128 + dX * 127 * op + 0.5) | 0;
      d[idx + 1] = (128 + dY * 127 * op + 0.5) | 0;
    }
  }

  ctx.putImageData(img, 0, 0);
  const result = { url: c.toDataURL('image/png'), maxDisp };
  cacheSet(key, result);
  return result;
}

// Ikki qavatli Fresnel yaltiroqlik: o'tkir tashqi kaustik chiziq + keng ichki shisha blik
function getSpecularMapUrl(w, h, radius, bezel, balanced) {
  const key = `s2|${w}x${h}|${radius.toFixed(1)}|${bezel.toFixed(1)}|${balanced ? 1 : 0}`;
  if (mapCache.has(key)) return mapCache.get(key);

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;

  // Top-left va bottom-right qarama-qarshi optik burchak yorug'ligi
  const angle = (Math.PI * 3) / 4;
  const svX = Math.cos(angle);
  const svY = Math.sin(angle);
  const r = radius;
  const rSq = r * r;
  const r1 = r + 1;
  const r1Sq = r1 * r1;
  const specSpan = Math.min(r, Math.max(bezel * 1.4, 8));
  const rInnerSq = Math.max(0, r - specSpan) ** 2;
  const wB = w - r * 2;
  const hB = h - r * 2;
  const rDiff = r1 - r || 1;

  for (let y1 = 0; y1 < h; y1++) {
    const y = y1 < r ? y1 - r : y1 >= h - r ? y1 - r - hB : 0;
    const ySq = y * y;
    for (let x1 = 0; x1 < w; x1++) {
      const x = x1 < r ? x1 - r : x1 >= w - r ? x1 - r - wB : 0;
      const dSq = x * x + ySq;
      if (dSq > r1Sq || dSq < rInnerSq) continue;

      const dist = Math.sqrt(dSq);
      if (dist === 0) continue;

      const fromSide = r - dist;
      const op = dSq < rSq ? 1 : 1 - (dist - r) / rDiff;
      if (op <= 0 || fromSide < 0) continue;

      const dotRaw = Math.abs((x / dist) * svX + (-y / dist) * svY);
      const dir = balanced ? 0.65 + 0.35 * Math.pow(dotRaw, 1.3) : Math.pow(dotRaw, 1.4);

      // 1) O'tkir 2.2px tashqi shisha qirrasi
      const tEdge = Math.max(0, 1 - fromSide / 2.2);
      const sharpRim = tEdge * tEdge * dir;

      // 2) Qalin qavariq ichki Fresnel blik
      const tBevel = Math.max(0, 1 - fromSide / specSpan);
      const softBevel = Math.pow(tBevel, 2.6) * dir * 0.42;

      const intensity = Math.min(1, sharpRim + softBevel) * op;
      if (intensity <= 0.005) continue;

      const idx = (y1 * w + x1) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = (intensity * 255) | 0;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  cacheSet(key, url);
  return url;
}

function svgEl(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

let sharedDefs = null;

function ensureDefs() {
  if (sharedDefs && document.contains(sharedDefs)) {
    return sharedDefs;
  }
  const existing = document.getElementById('app-lg-defs');
  if (existing && document.contains(existing)) {
    sharedDefs = existing;
    return sharedDefs;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  // display:none ishlatmang — aks holda Chromium backdrop-filter: url(#id) ni o'chirib qo'yadi
  svg.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;pointer-events:none;z-index:-1;';
  sharedDefs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  sharedDefs.id = 'app-lg-defs';
  svg.appendChild(sharedDefs);
  (document.body || document.documentElement).appendChild(svg);
  return sharedDefs;
}

function buildLiquidFilter(id, w, h, radius, cfg) {
  const bezel = Math.max(
    2,
    Math.min(cfg.bezelWidth, radius - 0.5, Math.min(w, h) / 2 - 0.5)
  );
  const { url: dispUrl, maxDisp } = getDisplacementMapUrl(w, h, radius, bezel, cfg);
  const specUrl = getSpecularMapUrl(w, h, radius, bezel, !!cfg.balancedSpecular);

  // Shisha qarama-qarshi chetidan tashqariga buklanib ketmasligi uchun xavfsiz chegara
  const maxSafeScale = Math.max(46, Math.min(w, h) * 1.08);
  const scale = Math.min(maxDisp * cfg.scaleRatio, maxSafeScale);
  const pad = cfg.blur > 0 ? 0.1 : 0;
  const fx = Math.round(-w * pad);
  const fy = Math.round(-h * pad);
  const fw = Math.round(w * (1 + pad * 2));
  const fh = Math.round(h * (1 + pad * 2));

  const filter = svgEl('filter', {
    id,
    x: fx,
    y: fy,
    width: fw,
    height: fh,
    filterUnits: 'userSpaceOnUse',
    primitiveUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  });

  let srcResult = 'SourceGraphic';

  if (cfg.blur > 0) {
    filter.appendChild(
      svgEl('feGaussianBlur', {
        in: srcResult,
        stdDeviation: cfg.blur,
        edgeMode: 'duplicate',
        result: 'blurred',
      })
    );
    srcResult = 'blurred';
  }

  if (cfg.saturate && cfg.saturate !== 1) {
    filter.appendChild(
      svgEl('feColorMatrix', {
        in: srcResult,
        type: 'saturate',
        values: cfg.saturate,
        result: 'saturated',
      })
    );
    srcResult = 'saturated';
  }

  filter.appendChild(
    svgEl('feImage', {
      href: dispUrl,
      x: 0,
      y: 0,
      width: w,
      height: h,
      result: 'disp_map',
    })
  );

  let refractedResult = 'refracted';

  if (cfg.chromatic && cfg.dispersion > 0) {
    const d = cfg.dispersion;
    const scaleR = (scale * (1 + d)).toFixed(2);
    const scaleG = scale.toFixed(2);
    const scaleB = (scale * (1 - d)).toFixed(2);

    filter.appendChild(
      svgEl('feDisplacementMap', {
        in: srcResult,
        in2: 'disp_map',
        scale: scaleR,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'disp_r',
      })
    );
    filter.appendChild(
      svgEl('feColorMatrix', {
        in: 'disp_r',
        type: 'matrix',
        values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
        result: 'ch_r',
      })
    );

    filter.appendChild(
      svgEl('feDisplacementMap', {
        in: srcResult,
        in2: 'disp_map',
        scale: scaleG,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'disp_g',
      })
    );
    filter.appendChild(
      svgEl('feColorMatrix', {
        in: 'disp_g',
        type: 'matrix',
        values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
        result: 'ch_g',
      })
    );

    filter.appendChild(
      svgEl('feDisplacementMap', {
        in: srcResult,
        in2: 'disp_map',
        scale: scaleB,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'disp_b',
      })
    );
    filter.appendChild(
      svgEl('feColorMatrix', {
        in: 'disp_b',
        type: 'matrix',
        values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
        result: 'ch_b',
      })
    );

    filter.appendChild(
      svgEl('feBlend', {
        in: 'ch_r',
        in2: 'ch_g',
        mode: 'screen',
        result: 'ch_rg',
      })
    );
    filter.appendChild(
      svgEl('feBlend', {
        in: 'ch_rg',
        in2: 'ch_b',
        mode: 'screen',
        result: refractedResult,
      })
    );
  } else {
    filter.appendChild(
      svgEl('feDisplacementMap', {
        in: srcResult,
        in2: 'disp_map',
        scale: scale.toFixed(2),
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: refractedResult,
      })
    );
  }

  // Qavariq Fresnel yorug'lik qirrasini bevosita refraksiya bilan aralashtirish
  filter.appendChild(
    svgEl('feImage', {
      href: specUrl,
      x: 0,
      y: 0,
      width: w,
      height: h,
      result: 'spec_layer',
    })
  );
  filter.appendChild(
    svgEl('feComponentTransfer', {
      in: 'spec_layer',
      result: 'spec_faded',
    })
  ).appendChild(
    svgEl('feFuncA', {
      type: 'linear',
      slope: cfg.specularOpacity ?? 0.85,
    })
  );
  filter.appendChild(
    svgEl('feBlend', {
      in: 'spec_faded',
      in2: refractedResult,
      mode: 'screen',
    })
  );

  return filter;
}

export function applyLiquidGlass(el, config) {
  if (!el) return null;

  if (!isSvgBackdropSupported()) {
    el.classList.add('lg-fallback');
    return {
      rebuild() {},
      destroy() {
        el.classList.remove('lg-fallback');
      },
    };
  }

  if (getComputedStyle(el).position === 'static') {
    el.style.position = 'relative';
  }

  const refr = document.createElement('div');
  refr.className = 'lg-layer lg-refr';
  refr.style.cssText =
    'position:absolute;inset:0;z-index:0;pointer-events:none;';

  el.insertBefore(refr, el.firstChild);

  let filterNode = null;
  let timer = null;
  let lastKey = '';

  function rebuild(force = false) {
    const defs = ensureDefs();
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (w < 4 || h < 4) return;

    const dataR = parseFloat(el.getAttribute('data-radius') || '0');
    const cssR = parseFloat(getComputedStyle(el).borderTopLeftRadius || '0');
    const r = Math.max(2, Math.min(dataR || cssR || 24, w / 2, h / 2));

    const cfg = typeof config === 'function' ? config() : config;
    const key = `${w}x${h}|${r}|${cfg.glassThickness}|${cfg.bezelWidth}|${cfg.ior}|${cfg.blur}|${cfg.scaleRatio}|${cfg.chromatic}|${cfg.dispersion}|${cfg.specularOpacity}|${cfg.balancedSpecular}`;
    if (!force && key === lastKey) return;
    lastKey = key;

    if (filterNode) filterNode.remove();
    const id = 'app-lg-' + Math.random().toString(36).slice(2, 10);
    filterNode = buildLiquidFilter(id, w, h, r, cfg);
    defs.appendChild(filterNode);

    refr.style.borderRadius = `${r}px`;
    refr.style.backdropFilter = `url(#${id})`;
    refr.style.webkitBackdropFilter = `url(#${id})`;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => rebuild(false), 60);
  }

  const ro = new ResizeObserver(schedule);
  ro.observe(el);
  rebuild(true);

  return {
    rebuild,
    destroy() {
      clearTimeout(timer);
      ro.disconnect();
      if (filterNode) filterNode.remove();
      refr.remove();
    },
  };
}



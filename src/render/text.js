import { C } from './palette.js';

export const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';

// Outlined text is the slowest thing canvas draws, so whole labels are cached
// as bitmaps and floating numbers are assembled from a baked glyph strip.
export function createText() {
  let labels = new Map();
  let glyphs = {};

  function label(text, size, fill, stroke = C.ink) {
    const key = `${text}|${size}|${fill}|${stroke}`;
    const hit = labels.get(key);
    if (hit) return hit;
    if (labels.size > 260) labels = new Map([...labels].slice(130));
    const canvas = document.createElement('canvas');
    let c = canvas.getContext('2d');
    const font = `${size}px ${FONT}`;
    c.font = font;
    const pad = Math.ceil(size * 0.24);
    const w = Math.ceil(c.measureText(text).width) + pad * 2;
    const h = Math.ceil(size * 1.2) + pad;
    canvas.width = w;
    canvas.height = h;
    c = canvas.getContext('2d');
    c.font = font;
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.26;
    c.strokeStyle = stroke;
    c.strokeText(text, pad, h / 2);
    c.fillStyle = fill;
    c.fillText(text, pad, h / 2);
    const out = { canvas, w, h };
    labels.set(key, out);
    return out;
  }

  // Draws a label centred on x, y at the given pixel height, squeezed to maxW.
  function draw(ctx, text, x, y, height, fill, maxW = Infinity, stroke = C.ink) {
    const spr = label(text, 64, fill, stroke);
    let k = height / 64;
    if (spr.w * k > maxW) k = maxW / spr.w;
    ctx.drawImage(spr.canvas, x - (spr.w * k) / 2, y - (spr.h * k) / 2, spr.w * k, spr.h * k);
  }

  function bakeGlyphs() {
    labels = new Map();
    glyphs = {};
    for (const [name, fill] of [['hit', '#ffffff'], ['crit', C.gold], ['good', C.green], ['bad', '#ff5c74']]) {
      glyphs[name] = {};
      for (const ch of '0123456789+-.KM!') glyphs[name][ch] = label(ch, 44, fill);
    }
  }

  function number(ctx, text, x, y, height, style) {
    const set = glyphs[style];
    const k = height / 44;
    const overlap = 20 * k;
    let w = 0;
    for (const ch of text) w += set[ch].w * k - overlap;
    let px = x - w / 2 - overlap / 2;
    for (const ch of text) {
      const g = set[ch];
      ctx.drawImage(g.canvas, px, y - (g.h * k) / 2, g.w * k, g.h * k);
      px += g.w * k - overlap;
    }
  }

  return { draw, number, bakeGlyphs };
}

export function shortNumber(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 10000) return `${(n / 1e3).toFixed(0)}K`;
  if (n >= 1000) return `${(n / 1e3).toFixed(1)}K`;
  return `${Math.max(1, Math.round(n))}`;
}

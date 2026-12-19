// Reconhecedor de escrita a mao (multi-traco, nuvem de pontos, estilo $P) para as letras do Hangul.
// Independente da ordem e do sentido dos tracos; tolera diferenca de tamanho e proporcao.
(function (root) {
  const N = 48;

  function dist(a, b) { const dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  function pathLength(pts) {
    let d = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i].id === pts[i - 1].id) d += dist(pts[i - 1], pts[i]);
    return d;
  }

  function resample(points, n) {
    points = points.map(p => ({ x: p.x, y: p.y, id: p.id }));
    const I = pathLength(points) / (n - 1);
    if (!(I > 0)) return null;
    let D = 0;
    const out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      if (points[i].id === points[i - 1].id) {
        const d = dist(points[i - 1], points[i]);
        if (D + d >= I) {
          const t = (I - D) / d;
          const q = { x: points[i - 1].x + t * (points[i].x - points[i - 1].x),
                      y: points[i - 1].y + t * (points[i].y - points[i - 1].y), id: points[i].id };
          out.push(q);
          points.splice(i, 0, q);
          D = 0;
        } else D += d;
      }
    }
    if (out.length === n - 1) out.push({ x: points[points.length - 1].x, y: points[points.length - 1].y, id: points[points.length - 1].id });
    return out.length === n ? out : null;
  }

  // Normaliza: formas "de linha" (ㅡ, ㅣ) mantem proporcao; as demais ocupam a caixa unitaria.
  function normalize(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
    const w = maxX - minX, h = maxY - minY, big = Math.max(w, h);
    if (!(big > 0)) return null;
    const line = Math.min(w, h) / big < 0.16;
    const out = pts.map(p => line
      ? { x: (p.x - minX) / big, y: (p.y - minY) / big, id: p.id }
      : { x: (p.x - minX) / (w || 1), y: (p.y - minY) / (h || 1), id: p.id });
    // centraliza no centroide
    let cx = 0, cy = 0;
    out.forEach(p => { cx += p.x; cy += p.y; });
    cx /= out.length; cy /= out.length;
    out.forEach(p => { p.x -= cx; p.y -= cy; });
    return out;
  }

  function cloudDistance(a, b, start) {
    const n = a.length, matched = new Array(n).fill(false);
    let sum = 0, i = start;
    do {
      let idx = -1, min = Infinity;
      for (let j = 0; j < n; j++) {
        if (!matched[j]) { const d = dist(a[i], b[j]); if (d < min) { min = d; idx = j; } }
      }
      matched[idx] = true;
      const w = 1 - ((i - start + n) % n) / n;
      sum += w * min;
      i = (i + 1) % n;
    } while (i !== start);
    return sum;
  }

  function greedyMatch(a, b) {
    const n = a.length, step = Math.floor(Math.pow(n, 0.5));
    let min = Infinity;
    for (let i = 0; i < n; i += step) min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i));
    return min;
  }

  // strokes: [[{x,y},...], ...]  ->  nuvem normalizada ou null
  function prepare(strokes) {
    const pts = [];
    strokes.forEach((s, i) => { if (s.length >= 2) s.forEach(p => pts.push({ x: p.x, y: p.y, id: i })); });
    if (pts.length < 2) return null;
    // ignora toques minusculos
    const r = resample(pts, N);
    const out = r ? normalize(r) : null;
    if (out) {
      out.sc = strokes.filter(s => s.length >= 2).length;
      const rad = out.map(p => Math.hypot(p.x, p.y)), m = rad.reduce((a, b) => a + b, 0) / rad.length;
      out.sd = Math.sqrt(rad.reduce((a, b) => a + (b - m) * (b - m), 0) / rad.length) / (m || 1);
    }
    return out;
  }

  // modelos [[ [x,y], ... ], ...] -> mesma coisa
  function prepareTemplate(strokes) {
    return prepare(strokes.map(s => densify(s).map(p => ({ x: p[0], y: p[1] }))));
  }
  function densify(s) { // acrescenta pontos intermediarios para o resample ficar uniforme
    const out = [];
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i], b = s[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(d / 2));
      for (let t = 0; t < k; t++) out.push([a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k]);
    }
    out.push(s[s.length - 1]);
    return out;
  }

  function Recognizer(jamoMap, opts) {
    this.opts = Object.assign({ lamSd: 6, lamSc: 0.3 }, opts || {});
    this.templates = {};
    for (const ch in jamoMap) this.templates[ch] = prepareTemplate(jamoMap[ch].strokes);
  }

  // candidates: lista de letras a comparar. Retorna [{ch, d}] ordenado.
  Recognizer.prototype.rank = function (strokes, candidates) {
    const q = prepare(strokes);
    if (!q) return [];
    const P = this.opts;
    return candidates.map(ch => {
      const t = this.templates[ch];
      return { ch, d: greedyMatch(q, t) + P.lamSd * Math.abs(q.sd - t.sd) + P.lamSc * Math.abs(q.sc - t.sc) };
    }).sort((a, b) => a.d - b.d);
  };

  // Aceita se a letra-alvo for a melhor ou estiver dentro da tolerancia da melhor.
  Recognizer.prototype.check = function (strokes, target, candidates, tol) {
    const ranked = this.rank(strokes, candidates);
    if (!ranked.length) return { ok: false, ranked, best: null, reason: 'curto' };
    const best = ranked[0];
    const mine = ranked.find(r => r.ch === target);
    // limites medidos com escrita simulada: rabiscos e letras erradas ficam acima de ~3.5
    const maxD = tol >= 1.5 ? 4.2 : (tol >= 1.1 ? 3.5 : 3.0);
    const ratio = 1 + (tol - 1) * 0.5;
    const ok = mine.d <= maxD && mine.d <= best.d * ratio + 0.02;
    return { ok, ranked, best: best.ch, target: mine.d, bestD: best.d };
  };

  const api = { Recognizer, prepare, prepareTemplate, N };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KB_REC = api;
})(typeof window !== 'undefined' ? window : globalThis);

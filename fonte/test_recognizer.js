// Teste do reconhecedor com "escrita a mao" simulada (ruido, rotacao, proporcao, ordem dos tracos).
const { JAMO, DAYS } = require('./jamo.js');
const { Recognizer } = require('./recognizer.js');

let seed = 12345;
function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; }
const between = (a, b) => a + (b - a) * rnd();

function simulate(strokes, level) { // level: 0.5 leve, 1 medio, 1.6 bagunçado
  const sx = between(0.65, 1.35), sy = between(0.65, 1.35);
  const rot = between(-9, 9) * level * Math.PI / 180, shear = between(-0.12, 0.12) * level;
  const noise = 2.2 * level, wob = 3.5 * level;
  let ss = strokes.map(s => s.map(p => [p[0], p[1]]));
  // variacao na posicao dos pontos do modelo (cada pessoa desenha um pouco diferente)
  ss = ss.map(s => s.map(p => [p[0] + gauss() * 3 * level, p[1] + gauss() * 3 * level]));
  // embaralha ordem e sentido
  ss.sort(() => rnd() - 0.5);
  ss = ss.map(s => (s.length === 2 && rnd() < 0.3) ? s.slice().reverse() : s);
  const out = [];
  ss.forEach(s => {
    const pts = [];
    const ph = rnd() * 6, am = wob * rnd();
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i], b = s[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(2, Math.ceil(d / between(2, 5)));
      for (let t = 0; t < k; t++) {
        const f = t / k;
        const bend = Math.sin((f + i) * 2 + ph) * am * Math.min(1, d / 60);
        let x = a[0] + (b[0] - a[0]) * f - (b[1] - a[1]) / (d || 1) * bend + gauss() * noise;
        let y = a[1] + (b[1] - a[1]) * f + (b[0] - a[0]) / (d || 1) * bend + gauss() * noise;
        pts.push([x, y]);
      }
    }
    const l = s[s.length - 1]; pts.push([l[0] + gauss() * noise, l[1] + gauss() * noise]);
    out.push(pts);
  });
  // transformacao global
  return out.map(s => s.map(([x, y]) => {
    x -= 50; y -= 50;
    let X = x * sx + y * shear, Y = y * sy;
    const c = Math.cos(rot), si = Math.sin(rot);
    return { x: X * c - Y * si, y: X * si + Y * c };
  }));
}

module.exports = { simulate, rnd };
if (require.main !== module) return;
const rec = new Recognizer(JAMO);
const ALL = Object.keys(JAMO);
const TRIALS = 40;

function run(level, tol, restrict) {
  let okTrue = 0, total = 0, falseAcc = 0, falseTotal = 0, top1 = 0;
  const confusions = {};
  for (const ch of ALL) {
    const cand = restrict ? DAYS.find(d => d.letters.includes(ch)) : null;
    const candidates = restrict ? ALL.slice(0, ALL.indexOf(ch) + 1).filter(c => DAYS.findIndex(d => d.letters.includes(c)) <= DAYS.findIndex(d => d.letters.includes(ch))) : ALL;
    for (let t = 0; t < TRIALS; t++) {
      const strokes = simulate(JAMO[ch].strokes, level);
      const r = rec.check(strokes, ch, candidates, tol);
      total++; if (r.ok) okTrue++;
      if (r.best === ch) top1++; else confusions[ch + '->' + r.best] = (confusions[ch + '->' + r.best] || 0) + 1;
      // letra errada (outra letra aleatoria do conjunto) tentando passar por 'ch'
      const other = candidates.filter(c => c !== ch)[Math.floor(rnd() * (candidates.length - 1))];
      if (other) {
        falseTotal++;
        const rr = rec.check(simulate(JAMO[other].strokes, level), ch, candidates, tol);
        if (rr.ok) falseAcc++;
      }
    }
  }
  return { top1: (100 * top1 / total).toFixed(1), accept: (100 * okTrue / total).toFixed(1), falseAccept: (100 * falseAcc / falseTotal).toFixed(1), confusions };
}

for (const restrict of [false, true]) {
  console.log(restrict ? '\n== candidatos = letras ate o dia da letra' : '== candidatos = todas as 40 letras');
  for (const level of [0.5, 1, 1.6]) {
    for (const tol of [1.0, 1.25, 1.5]) {
      const r = run(level, tol, restrict);
      console.log(`ruido ${level}  tol ${tol}:  melhor=alvo ${r.top1}%  aceita-certo ${r.accept}%  aceita-errado ${r.falseAccept}%`);
    }
  }
}
const r = run(1, 1.25, false);
const top = Object.entries(r.confusions).sort((a, b) => b[1] - a[1]).slice(0, 14);
console.log('\nPrincipais confusoes (ruido 1, 40 letras):', top.map(([k, v]) => k + ':' + v).join('  '));

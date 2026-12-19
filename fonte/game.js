/* KOREAN BATTLE - jogo de aprender Hangul escrevendo com o dedo.
   Depende de: jamo.js (KB_JAMO), recognizer.js (KB_REC) e KB_ASSETS (imagens e sons embutidos). */
(() => {
'use strict';
const { JAMO, DAYS } = window.KB_JAMO;
const REC = new window.KB_REC.Recognizer(JAMO);
const A = window.KB_ASSETS;
const $ = s => document.querySelector(s);
const FONT = '"Noto Sans KR","Noto Sans CJK KR","Malgun Gothic","Apple SD Gothic Neo","Nanum Gothic",sans-serif';
const INK = '#1b1f3b';
const CONFETTI = ['#ff4d8d', '#ffd23f', '#51cf66', '#339af0', '#cc5de8', '#ff922b'];
const DAY_COL = [['#ff6b6b', '#ffe3e3'], ['#ff922b', '#fff0d9'], ['#40c057', '#e0f7e4'], ['#339af0', '#dcefff'], ['#cc5de8', '#f5e1fb']];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ================= SAVE ================= */
const SAVE_KEY = 'korean_battle_save_v1';
const DEFAULT_SAVE = { name: '', xp: 0, stars: {}, seen: {}, stats: {}, settings: { sound: true, voice: true, tol: 1.25 } };
let save = loadSave();
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return Object.assign({}, DEFAULT_SAVE, s, { settings: Object.assign({}, DEFAULT_SAVE.settings, s.settings || {}) });
  } catch (e) { return JSON.parse(JSON.stringify(DEFAULT_SAVE)); }
}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
function levelInfo(xp) {
  let lvl = 1, need = 60, rem = xp;
  while (rem >= need) { rem -= need; lvl++; need = Math.round(need * 1.25); }
  return { lvl, rem, need };
}

/* ================= AUDIO (sons do Undertale enviados pela usuaria) ================= */
const SFX = { buffers: {}, ctx: null, ready: false };
function b64ToArrayBuffer(uri) {
  const b = atob(uri.split(',')[1]), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u.buffer;
}
function initAudio() {
  if (SFX.ctx) { if (SFX.ctx.state === 'suspended') SFX.ctx.resume(); return; }
  try {
    SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    Object.keys(A.audio).forEach(k => {
      SFX.ctx.decodeAudioData(b64ToArrayBuffer(A.audio[k]), buf => { SFX.buffers[k] = buf; }, () => {});
    });
  } catch (e) {}
}
function play(name, vol = 1) {
  if (!save.settings.sound) return;
  try {
    initAudio();
    const buf = SFX.buffers[name];
    if (!buf) { // ainda decodificando: tenta de novo em instantes
      setTimeout(() => { if (SFX.buffers[name]) play(name, vol); }, 120);
      return;
    }
    const src = SFX.ctx.createBufferSource(), g = SFX.ctx.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g); g.connect(SFX.ctx.destination); src.start();
    SFX.lastPlayed = name; SFX.count = (SFX.count || 0) + 1;
  } catch (e) {}
}
function speak(txt) {
  if (!save.settings.voice) return;
  try {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'ko-KR'; u.rate = 0.8;
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* ================= FASES / BATALHAS ================= */
const KINDS = ['blob', 'spider', 'ghost'];
const MONSTER_NAMES = { blob: 'Gosma de Tinta', spider: 'Aranha Borrão', ghost: 'Fantasma Rabisco', egg: 'EGGWARD' };
function buildBattles() {
  const list = [];
  DAYS.forEach((day, di) => {
    const L = day.letters, chunks = [];
    for (let i = 0; i < L.length; i += 3) chunks.push(L.slice(i, i + 3));
    if (chunks.length > 1 && chunks[chunks.length - 1].length === 1) { const last = chunks.pop(); chunks[chunks.length - 1].push(...last); }
    chunks.forEach((c, ci) => list.push({ id: `d${day.id}-${ci + 1}`, day: day.id, type: 'new', fresh: c, kind: KINDS[(di + ci) % 3], label: String(ci + 1) }));
    if (di > 0) list.push({ id: `d${day.id}-r`, day: day.id, type: 'review', fresh: [], kind: KINDS[(di + 1) % 3], label: 'R' });
    list.push({ id: `d${day.id}-boss`, day: day.id, type: 'boss', fresh: [], kind: 'egg', label: '★', boss: true });
  });
  return list;
}
const BATTLES = buildBattles();
const lettersUpTo = day => DAYS.filter(d => d.id <= day).flatMap(d => d.letters);
function makeLetters(b, practice) {
  const day = DAYS.find(d => d.id === b.day);
  const prev = lettersUpTo(b.day - 1);
  let out;
  if (practice) out = shuffle(lettersUpTo(b.day)).slice(0, 6);
  else if (b.type === 'new') {
    for (let k = 0; k < 30; k++) { out = shuffle(b.fresh.concat(b.fresh)); if (!out.some((c, i) => i && c === out[i - 1])) break; }
  } else if (b.type === 'review') out = shuffle(shuffle(prev).slice(0, 3).concat(shuffle(day.letters).slice(0, 2)));
  else out = shuffle(shuffle(day.letters).slice(0, Math.min(6, day.letters.length)).concat(prev.length ? shuffle(prev).slice(0, 2) : []));
  return out;
}
const unlocked = b => { const i = BATTLES.indexOf(b); return i === 0 || !!save.stars[BATTLES[i - 1].id]; };

/* ================= TELAS ================= */
const screens = ['title', 'map', 'chart', 'battle'];
function show(id) { screens.forEach(s => $('#' + s).classList.toggle('active', s === id)); if (id === 'battle') { resizeScene(); resizePad(); } }
function modal(html, buttons) {
  const m = $('#mcard');
  m.innerHTML = html + '<div class="btns" id="mbtns"></div>';
  (buttons || []).forEach(b => {
    const el = document.createElement('button');
    el.className = 'btn' + (b.dark ? ' dark' : ''); el.textContent = b.text;
    el.onclick = () => { closeModal(); b.fn && b.fn(); };
    $('#mbtns').appendChild(el);
  });
  $('#modal').classList.add('show');
}
function closeModal() { $('#modal').classList.remove('show'); }

/* ---------- Titulo */
const isHaise = v => /haise/i.test(String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
function bindEgg(inp, msg) {
  const f = () => { msg.textContent = isHaise(inp.value) ? 'eu te amo bixa 💖' : ''; };
  inp.addEventListener('input', f); f();
}
function heartRain() {
  const app = $('#app');
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span'); s.className = 'rainheart'; s.textContent = ['💖', '💗', '💕', '💘'][i % 4];
    s.style.left = (Math.random() * 94) + '%'; s.style.fontSize = (18 + Math.random() * 26) + 'px';
    s.style.animationDelay = (Math.random() * 1.2) + 's'; s.style.animationDuration = (2.6 + Math.random() * 1.6) + 's';
    app.appendChild(s); setTimeout(() => s.remove(), 5200);
  }
}
function love(cb) {
  heartRain();
  modal('<h2 class="love">eu te amo bixa</h2><div class="bigheart">💖</div>', [{ text: '💖', dark: true, fn: cb }]);
}
function renderTitle() {
  $('#hello').textContent = save.name ? `Olá, ${save.name}!` + (isHaise(save.name) ? ' eu te amo bixa 💖' : '') : '';
}
$('#playBtn').onclick = () => {
  initAudio();
  if (!save.name) {
    modal('<h2>Qual é o seu nome?</h2><input type="text" id="nameIn" maxlength="16" placeholder="Seu nome"><div class="eggmsg" id="eggMsg"></div>', [{ text: 'Começar', dark: true, fn: () => { save.name = ($('#nameIn').value || 'Aprendiz').trim() || 'Aprendiz'; persist(); renderTitle(); if (isHaise(save.name)) love(goMap); else goMap(); } }]);
    bindEgg($('#nameIn'), $('#eggMsg'));
    setTimeout(() => { const i = $('#nameIn'); i && i.focus(); }, 50);
  } else goMap();
};
$('#backTitle').onclick = () => { renderTitle(); show('title'); };

/* ---------- Configuracoes */
function openSettings() {
  const s = save.settings;
  setTimeout(() => { const i = $('#sName'); i && bindEgg(i, $('#eggMsg2')); }, 0);
  modal(`<h2>Ajustes</h2>
    <label class="row">Sons do jogo <input type="checkbox" id="sSound" ${s.sound ? 'checked' : ''}></label>
    <label class="row">Voz em coreano <input type="checkbox" id="sVoice" ${s.voice ? 'checked' : ''}></label>
    <label class="row">Reconhecimento da escrita
      <select id="sTol"><option value="1.6" ${s.tol >= 1.5 ? 'selected' : ''}>Fácil</option><option value="1.25" ${s.tol > 1.1 && s.tol < 1.5 ? 'selected' : ''}>Normal</option><option value="1.0" ${s.tol <= 1.1 ? 'selected' : ''}>Difícil</option></select></label>
    <label class="row">Nome <input type="text" id="sName" value="${(save.name || '').replace(/"/g, '')}" maxlength="16" style="width:55%;margin:0;font-size:16px"></label><div class="eggmsg" id="eggMsg2"></div>`,
    [{ text: 'Salvar', dark: true, fn: () => { s.sound = $('#sSound').checked; s.voice = $('#sVoice').checked; s.tol = parseFloat($('#sTol').value); save.name = $('#sName').value.trim(); persist(); renderTitle(); renderMap(); if (isHaise(save.name)) love(() => {}); } },
     { text: 'Apagar progresso', fn: () => { if (confirm('Apagar todo o progresso?')) { save = JSON.parse(JSON.stringify(DEFAULT_SAVE)); persist(); renderTitle(); renderMap(); show('title'); } } }]);
}
$('#setBtn0').onclick = openSettings; $('#setBtn1').onclick = openSettings;

/* ---------- Mapa */
function goMap() { renderMap(); show('map'); }
function renderMap() {
  const li = levelInfo(save.xp);
  $('#mapName').textContent = save.name || 'Aprendiz';
  $('#mapLvl').textContent = 'Nv ' + li.lvl;
  $('#xpFill').style.width = (100 * li.rem / li.need) + '%';
  const list = $('#mapList'); list.innerHTML = '';
  let nextFound = false;
  DAYS.forEach(day => {
    const bs = BATTLES.filter(b => b.day === day.id);
    const open = unlocked(bs[0]);
    const dc = DAY_COL[day.id - 1];
    const sec = document.createElement('div'); sec.className = 'day' + (open ? '' : ' locked');
    sec.style.background = dc[1]; sec.style.setProperty('--dc', dc[0]);
    sec.innerHTML = `<h3><i class="dot"></i>${day.name} · ${day.title}</h3><div class="letters hangul">${open ? day.letters.join(' ') : '？ ？ ？'}</div><div class="trail"></div>`;
    const trail = sec.querySelector('.trail');
    bs.forEach(b => {
      const st = save.stars[b.id] || 0, ok = unlocked(b);
      const node = document.createElement('div'); node.className = 'node';
      const btn = document.createElement('button'); btn.textContent = ok ? b.label : '🔒'; if (b.boss) btn.classList.add('boss');
      btn.disabled = !ok;
      if (ok && !st && !nextFound) { btn.classList.add('next'); nextFound = true; }
      btn.onclick = () => startBattle(b);
      node.appendChild(btn);
      const s = document.createElement('div'); s.className = 'st'; s.textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : ''; node.appendChild(s);
      trail.appendChild(node);
    });
    list.appendChild(sec);
  });
  if (BATTLES.every(b => save.stars[b.id])) {
    const f = document.createElement('div'); f.className = 'final'; f.textContent = '🎉 Você completou o alfabeto! Novas fases virão em breve.'; list.appendChild(f);
  }
}

/* ---------- Alfabeto / treino */
let chartDay = 1, chartSel = null, animTimer = null;
function renderChart() {
  const tabs = $('#chartTabs'); tabs.innerHTML = '';
  DAYS.forEach(d => {
    const b = document.createElement('button'); b.textContent = 'D' + d.id; b.className = d.id === chartDay ? 'on' : '';
    const open = unlocked(BATTLES.find(x => x.day === d.id));
    b.disabled = !open; b.style.opacity = open ? 1 : .4;
    b.onclick = () => { chartDay = d.id; chartSel = null; renderChart(); };
    tabs.appendChild(b);
  });
  const grid = $('#chartGrid'); grid.innerHTML = '';
  DAYS.find(d => d.id === chartDay).letters.forEach(ch => {
    const c = document.createElement('button'); c.className = 'card' + (chartSel === ch ? ' sel' : '');
    c.innerHTML = `<div class="ch hangul">${ch}</div><div class="rm">${JAMO[ch].rom}</div>`;
    c.onclick = () => { chartSel = ch; speak(JAMO[ch].say); renderChart(); animateStrokes(ch); };
    grid.appendChild(c);
  });
  const det = $('#detail');
  if (chartSel) { det.style.display = ''; $('#dBig').textContent = chartSel; $('#dRom').textContent = 'Som: ' + JAMO[chartSel].hint; } else det.style.display = 'none';
}
function animateStrokes(ch) {
  const cv = $('#dCv'), c = cv.getContext('2d'); clearInterval(animTimer);
  const strokes = JAMO[ch].strokes, W = cv.width, k = W * 0.8 / 100, o = W * 0.1;
  let si = 0, p = 0;
  animTimer = setInterval(() => {
    c.fillStyle = '#1d2140'; c.fillRect(0, 0, W, W);
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#ffe066'; c.lineWidth = 12;
    for (let i = 0; i <= si && i < strokes.length; i++) {
      const s = strokes[i]; let len = 0; const seg = [];
      for (let j = 1; j < s.length; j++) { const d = Math.hypot(s[j][0] - s[j - 1][0], s[j][1] - s[j - 1][1]); seg.push(d); len += d; }
      const upto = i < si ? len : len * p; let acc = 0;
      c.beginPath(); c.moveTo(o + s[0][0] * k, o + s[0][1] * k);
      for (let j = 1; j < s.length; j++) {
        const d = seg[j - 1];
        if (acc + d <= upto) { c.lineTo(o + s[j][0] * k, o + s[j][1] * k); acc += d; }
        else { const t = (upto - acc) / d; c.lineTo(o + (s[j - 1][0] + (s[j][0] - s[j - 1][0]) * t) * k, o + (s[j - 1][1] + (s[j][1] - s[j - 1][1]) * t) * k); break; }
      }
      c.stroke();
      c.fillStyle = '#fff'; c.font = 'bold 24px sans-serif'; c.fillText(String(i + 1), o + s[0][0] * k - 22, o + s[0][1] * k - 8);
    }
    p += 0.07; if (p >= 1) { p = 0; si++; if (si >= strokes.length) { clearInterval(animTimer); } }
  }, 40);
}
$('#chartBtn').onclick = () => { chartDay = 1; chartSel = null; renderChart(); show('chart'); };
$('#chartBack').onclick = () => { clearInterval(animTimer); goMap(); };
$('#dSpeak').onclick = () => chartSel && speak(JAMO[chartSel].say);
$('#dAnim').onclick = () => chartSel && animateStrokes(chartSel);
$('#practiceBtn').onclick = () => startBattle(BATTLES.find(b => b.day === chartDay && b.boss), true);

/* ================= BATALHA ================= */
let B = null;          // estado da batalha
let T = 0;             // tempo (s)
const cv = $('#sceneCv'), cx = cv.getContext('2d');
const padCv = $('#padCv'), px = padCv.getContext('2d');
const IMG = { hero: new Image(), egg: new Image() };
IMG.hero.src = A.heroine; IMG.egg.src = A.eggward;
$('#titleHero').src = A.heroine; $('#titleEgg').src = A.eggward;
const EGG_REGION = A.eggRegion;
let sceneW = 0, sceneH = 0, dpr = 1;
const pad = { strokes: [], cur: null, w: 0, h: 0, timer: null, idle: null, ghost: false };

function resizeScene() {
  const r = cv.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  sceneW = r.width; sceneH = r.height; cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function resizePad() {
  const r = padCv.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  pad.w = r.width; pad.h = r.height; padCv.width = Math.max(1, r.width * dpr); padCv.height = Math.max(1, r.height * dpr);
  px.setTransform(dpr, 0, 0, dpr, 0, 0); padRedraw();
}
window.addEventListener('resize', () => { if ($('#battle').classList.contains('active')) { resizeScene(); resizePad(); } });

function newAnim(name, dur, loop) { return { name, t: 0, dur, loop: !!loop }; }

function startBattle(b, practice) {
  initAudio();
  const letters = makeLetters(b, practice);
  B = {
    b, practice: !!practice, kind: b.kind, name: MONSTER_NAMES[b.kind],
    letters: letters.map(ch => ({ ch, alive: true, vanish: 0 })),
    idx: 0, lives: 5, maxLives: 5, lost: 0, misses: 0, state: 'intro', busy: true,
    xpGain: 0, heroAnim: null, monAnim: null, particles: [], proj: [], floaters: [], cracks: makeCracks(),
    hpShown: 1, shake: 0,
  };
  $('#bname').textContent = (practice ? 'Treino · ' : '') + B.name;
  pad.strokes = []; pad.cur = null; pad.ghost = false; clearTimeout(pad.timer); clearTimeout(pad.idle);
  show('battle'); renderHearts(); updatePrompt(); padRedraw();
  const fresh = b.fresh.filter(c => !save.seen[c]);
  const begin = () => {
    B.state = 'play'; B.busy = false; banner(practice ? 'Treino!' : (b.boss ? 'Eggward apareceu!' : 'Batalha!')); play('start', .9);
    updatePrompt(); padRedraw();
  };
  if (fresh.length && !practice) {
    modal(`<h2>Letras novas!</h2><p>Toque para ouvir. Depois escreva cada uma com o dedo.</p><div class="newl">${fresh.map(c => `<button data-c="${c}"><span class="c hangul">${c}</span><span class="r">${JAMO[c].hint}</span></button>`).join('')}</div>`,
      [{ text: 'Vamos!', dark: true, fn: () => { fresh.forEach(c => save.seen[c] = 1); persist(); begin(); } }]);
    document.querySelectorAll('.newl button').forEach(el => el.onclick = () => speak(JAMO[el.dataset.c].say));
  } else setTimeout(begin, 200);
}
function makeCracks() {
  const out = [];
  for (let i = 0; i < 6; i++) {
    let x = rand(.25, .75), y = rand(.12, .3); const pts = [[x, y]];
    const ang = Math.PI / 2 + rand(-.6, .6);
    for (let k = 0; k < 5; k++) { x += Math.cos(ang + rand(-.7, .7)) * rand(.03, .07); y += Math.sin(ang + rand(-.5, .5)) * rand(.03, .06) + .02; pts.push([x, y]); }
    out.push(pts);
  }
  return out;
}
function banner(t) { const el = $('#banner'); el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
function renderHearts() {
  if (!B) return;
  $('#hearts').innerHTML = B.practice ? '∞' : Array.from({ length: B.maxLives }, (_, i) => `<span class="${i < B.lives ? '' : 'off'}">♥</span>`).join('');
}
function updatePrompt() {
  if (!B || B.idx >= B.letters.length) { $('#promptSound').textContent = '…'; return; }
  $('#promptSound').textContent = JAMO[B.letters[B.idx].ch].hint;
}
let toastT = null;
function toast(msg, ms = 1500) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------- pad de escrita */
function padPos(e) { const r = padCv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
padCv.addEventListener('pointerdown', e => {
  if (!B || B.state !== 'play' || B.busy) return;
  initAudio(); e.preventDefault(); padCv.setPointerCapture(e.pointerId);
  clearTimeout(pad.timer); clearTimeout(pad.idle);
  pad.cur = [padPos(e)]; pad.strokes.push(pad.cur); padRedraw();
});
padCv.addEventListener('pointermove', e => { if (!pad.cur) return; e.preventDefault(); pad.cur.push(padPos(e)); padRedraw(); });
const endStroke = e => {
  if (!pad.cur) return; pad.cur = null;
  clearTimeout(pad.timer); clearTimeout(pad.idle);
  pad.timer = setTimeout(autoCheck, 650);
};
padCv.addEventListener('pointerup', endStroke); padCv.addEventListener('pointercancel', endStroke);
function strokeLen(s) { let d = 0; for (let i = 1; i < s.length; i++) d += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y); return d; }
function usableStrokes() { return pad.strokes.filter(s => s.length >= 2 && strokeLen(s) > 12); }
function candidates() { return lettersUpTo(B.b.day); }
function evaluate() {
  const st = usableStrokes(); if (!st.length) return null;
  return REC.check(st, B.letters[B.idx].ch, candidates(), save.settings.tol);
}
function autoCheck() {
  if (!B || B.state !== 'play' || B.busy) return;
  const r = evaluate(); if (!r) return;
  if (r.ok) correct(); else { pad.idle = setTimeout(() => { if (B && B.state === 'play' && !B.busy) { const r2 = evaluate(); if (r2) { r2.ok ? correct() : wrong(r2); } } }, 1200); }
}
$('#goBtn').onclick = () => { if (!B || B.state !== 'play' || B.busy) return; clearTimeout(pad.timer); clearTimeout(pad.idle); const r = evaluate(); if (!r) { toast('Escreva a letra com o dedo ✍️'); return; } r.ok ? correct() : wrong(r); };
$('#clearBtn').onclick = () => { pad.strokes = []; pad.cur = null; clearTimeout(pad.timer); clearTimeout(pad.idle); padRedraw(); };
$('#hintBtn').onclick = () => { pad.ghost = !pad.ghost; padRedraw(); };
$('#speakBtn').onclick = () => { if (B && B.idx < B.letters.length) speak(JAMO[B.letters[B.idx].ch].say); };
$('#pauseBtn').onclick = () => {
  if (!B || B.state !== 'play') return;
  const prev = B.busy; B.busy = true;
  modal('<h2>Pausado</h2>', [{ text: 'Continuar', dark: true, fn: () => { B.busy = prev; } }, { text: 'Sair da batalha', fn: () => { B = null; goMap(); } }]);
};
function padRedraw() {
  px.fillStyle = '#1d2140'; px.fillRect(0, 0, pad.w, pad.h);
  px.lineCap = px.lineJoin = 'round';
  // linhas-guia sutis
  px.strokeStyle = 'rgba(255,255,255,.06)'; px.lineWidth = 2; px.setLineDash([6, 8]);
  px.beginPath(); px.moveTo(pad.w / 2, 8); px.lineTo(pad.w / 2, pad.h - 8); px.moveTo(8, pad.h / 2); px.lineTo(pad.w - 8, pad.h / 2); px.stroke(); px.setLineDash([]);
  if (pad.ghost && B && B.idx < B.letters.length) {
    const g = JAMO[B.letters[B.idx].ch].strokes, s = Math.min(pad.w, pad.h) * 0.78, ox = (pad.w - s) / 2, oy = (pad.h - s) / 2, k = s / 100;
    px.strokeStyle = 'rgba(255,224,102,.24)'; px.lineWidth = 12;
    g.forEach((st, i) => {
      px.beginPath(); st.forEach((p, j) => j ? px.lineTo(ox + p[0] * k, oy + p[1] * k) : px.moveTo(ox + p[0] * k, oy + p[1] * k)); px.stroke();
    });
    px.fillStyle = 'rgba(255,255,255,.55)'; px.font = 'bold 16px sans-serif'; px.textAlign = 'center'; px.textBaseline = 'middle';
    g.forEach((st, i) => { px.beginPath(); px.arc(ox + st[0][0] * k, oy + st[0][1] * k, 11, 0, 7); px.fillStyle = 'rgba(255,255,255,.35)'; px.fill(); px.fillStyle = '#fff'; px.fillText(String(i + 1), ox + st[0][0] * k, oy + st[0][1] * k + 1); });
  }
  px.strokeStyle = '#ffe066'; px.lineWidth = 8;
  pad.strokes.forEach(s => { if (s.length < 2) { if (s[0]) { px.beginPath(); px.arc(s[0].x, s[0].y, 4, 0, 7); px.fillStyle = '#ffe066'; px.fill(); } return; } px.beginPath(); s.forEach((p, i) => i ? px.lineTo(p.x, p.y) : px.moveTo(p.x, p.y)); px.stroke(); });
}
function clearPad() { pad.strokes = []; pad.cur = null; padRedraw(); }

/* ---------- logica de acerto / erro */
function stat(ch) { return save.stats[ch] || (save.stats[ch] = { ok: 0, miss: 0 }); }
function correct() {
  const L = B.letters[B.idx]; B.busy = true; clearTimeout(pad.timer); clearTimeout(pad.idle);
  const first = B.misses === 0;
  stat(L.ch).ok++; B.misses = 0;
  play('correct', .95); speak(JAMO[L.ch].say);
  B.heroAnim = newAnim('attack', .55);
  setTimeout(() => launchProjectile(L), 230);
  clearPad(); pad.ghost = false;
  B.xpGain += first ? 10 : 5; B.lastFirst = first;
}
function launchProjectile(L) {
  const g = geom(), s = slotOf(B.letters.indexOf(L), g);
  const sx = g.hero.x + g.hero.w * 0.42 + g.hero.w * 0.16 * 0.9, sy = g.hero.y + g.hero.h * 0.04;
  B.proj.push({ t: 0, dur: .38, sx, sy, ex: s.x, ey: s.y, L, trail: [] });
}
function onImpact(p) {
  const L = p.L; L.vanish = 0.001; L.alive = false;
  burst(p.ex, p.ey, 22); play('hurt', .8);
  B.monAnim = newAnim('hit', .42);
  B.floaters.push({ txt: '+' + (B.lastFirst ? 10 : 5) + ' XP', x: p.ex, y: p.ey - 20, vy: -40, life: 1, col: '#ffd23f', bg: INK });
  B.idx++;
  const dead = B.idx >= B.letters.length;
  updatePrompt(); padRedraw();
  if (dead) {
    B.state = 'dying'; B.monAnim = newAnim('die', 1.1);
    setTimeout(victory, 1250);
  } else setTimeout(() => { if (B && B.state === 'play') B.busy = false; }, 350);
}
function wrong(res) {
  B.busy = true; clearTimeout(pad.timer); clearTimeout(pad.idle);
  const L = B.letters[B.idx]; stat(L.ch).miss++; B.misses++;
  const guess = res && res.best && res.best !== L.ch ? res.best : null;
  toast(guess ? `Ops! Isso parece ${guess} (${JAMO[guess].hint}). Tente de novo.` : 'Quase! Tente de novo.', 2000);
  B.monAnim = newAnim('attack', .6);
  setTimeout(() => {
    if (!B) return;
    B.heroAnim = newAnim('hurt', .6); play('hurt', 1);
    if (!B.practice) { B.lives--; B.lost++; renderHearts(); }
    const g = geom(); B.floaters.push({ txt: B.practice ? '✗' : '−♥', x: g.hero.x + g.hero.w * .5, y: g.hero.y + g.hero.h * .25, vy: -40, life: 1, col: '#ff4d6d', bg: INK });
    B.shake = .3;
    if (B.misses >= 2) pad.ghost = true;
    clearPad();
    if (!B.practice && B.lives <= 0) { B.state = 'lost'; setTimeout(defeat, 500); }
    else setTimeout(() => { if (B && B.state === 'play') B.busy = false; }, 450);
  }, 300);
}
function victory() {
  if (!B) return;
  B.state = 'won'; B.heroAnim = newAnim('win', 1.2, true);
  if (B.practice) {
    play('win', .9);
    modal(`<h2>Treino concluído!</h2><p>Boa prática, ${save.name || ''}!</p>`, [{ text: 'Treinar de novo', dark: true, fn: () => startBattle(B.b, true) }, { text: 'Voltar', fn: () => { B = null; goMap(); } }]);
    return;
  }
  const stars = B.lost === 0 ? 3 : (B.lost <= 2 ? 2 : 1);
  const before = levelInfo(save.xp).lvl;
  const gain = B.xpGain + 25 + stars * 10;
  save.xp += gain; save.stars[B.b.id] = Math.max(save.stars[B.b.id] || 0, stars); persist();
  const after = levelInfo(save.xp).lvl;
  play('win', 1);
  const idx = BATTLES.indexOf(B.b), nxt = BATTLES[idx + 1];
  const done = BATTLES.every(x => save.stars[x.id]);
  setTimeout(() => {
    modal(`<h2>${B.b.boss ? 'Eggward derrotado!' : 'Vitória!'}</h2>
      <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <p><b>+${gain} XP</b>${after > before ? `<br>⬆ Você subiu para o <b>nível ${after}</b>!` : ''}</p>
      ${done ? '<p>🎉 Você completou todas as fases do alfabeto!</p>' : ''}`,
      [nxt ? { text: 'Próxima ▶', dark: true, fn: () => startBattle(nxt) } : { text: 'Mapa', dark: true, fn: () => { B = null; goMap(); } },
       { text: 'Mapa', fn: () => { B = null; goMap(); } }]);
  }, 900);
}
function defeat() {
  if (!B) return;
  B.heroAnim = newAnim('lose', 1.4); play('lose', 1);
  setTimeout(() => {
    modal('<h2>Você caiu...</h2><p>Não desanime! Cada tentativa ajuda a memorizar.</p>',
      [{ text: 'Tentar de novo', dark: true, fn: () => startBattle(B.b, B.practice) }, { text: 'Mapa', fn: () => { B = null; goMap(); } }]);
  }, 1700);
}

/* ---------- geometria da cena */
function geom() {
  const W = sceneW, H = sceneH, ground = H * 0.9;
  let hh = H * 0.56, hw = hh * IMG.hero.naturalWidth / IMG.hero.naturalHeight;
  let mh = H * 0.66, mw;
  const ratio = { egg: IMG.egg.naturalWidth / IMG.egg.naturalHeight, blob: 1.05, spider: 1.25, ghost: .95 }[B ? B.kind : 'egg'] || 1;
  mw = mh * ratio;
  const total = hw + mw;
  if (total > W * 0.97) { const k = W * 0.97 / total; hh *= k; hw *= k; mh *= k; mw *= k; }
  return {
    W, H, ground,
    hero: { x: W * 0.02, y: ground - hh, w: hw, h: hh },
    mon: { x: W - mw - W * 0.015, y: ground - mh, w: mw, h: mh },
  };
}
const REGIONS = { blob: [.2, .46, .6, .42], spider: [.3, .43, .4, .36], ghost: [.22, .46, .56, .38] };
function monRegion(g) {
  const r = B.kind === 'egg' ? [EGG_REGION.x, EGG_REGION.y, EGG_REGION.w, EGG_REGION.h] : REGIONS[B.kind];
  return { x: g.mon.x + r[0] * g.mon.w, y: g.mon.y + r[1] * g.mon.h, w: r[2] * g.mon.w, h: r[3] * g.mon.h };
}
function slotOf(i, g) {
  const n = B.letters.length, reg = monRegion(g);
  const cols = n <= 3 ? n : (n <= 4 ? 2 : (n <= 6 ? 3 : 4)), rows = Math.ceil(n / cols);
  const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols;
  const col = i - row * cols, cw = reg.w / cols, chh = reg.h / rows;
  const x = reg.x + reg.w / 2 + (col - (inRow - 1) / 2) * cw, y = reg.y + chh * (row + .5);
  return { x, y, size: Math.min(cw * .92, chh * .9, 58) };
}

/* ---------- desenho dos monstros (tinta preta) */
const MON_COL = { blob: ['#7a5cff', '#4a35c9'], spider: ['#ff8a3d', '#b8420f'], ghost: ['#2ec4b6', '#17877c'] };
function drawMonster(g, t) {
  const m = g.mon; let dx = 0, dy = Math.sin(t * 2.4) * m.h * 0.012, alpha = 1, sc = 1;
  const a = B.monAnim;
  if (a) {
    const p = clamp(a.t / a.dur, 0, 1);
    if (a.name === 'hit') { dx = Math.sin(p * Math.PI * 9) * (1 - p) * 9; alpha = Math.floor(p * 12) % 2 ? .4 : 1; }
    if (a.name === 'attack') dx = -Math.sin(Math.PI * p) * g.W * 0.17;
    if (a.name === 'die') { dx = Math.sin(p * 40) * 5 * (1 - p); alpha = 1 - ease(p); sc = 1 + .12 * p; dy += p * m.h * .05; }
  }
  cx.save(); cx.globalAlpha = alpha;
  cx.translate(m.x + m.w / 2 + dx, m.y + m.h + dy); cx.scale(sc, sc); cx.translate(-(m.x + m.w / 2), -(m.y + m.h));
  cx.fillStyle = 'rgba(27,31,59,.2)'; cx.beginPath(); cx.ellipse(m.x + m.w / 2, m.y + m.h + 2, m.w * .38, m.h * .035, 0, 0, 7); cx.fill();
  if (B.kind === 'egg') { cx.drawImage(IMG.egg, m.x, m.y, m.w, m.h); drawCracks(m); }
  else ({ blob: drawBlob, spider: drawSpider, ghost: drawGhost })[B.kind](m, t, MON_COL[B.kind]);
  cx.restore();
}
function drawCracks(m) {
  const dmg = (B.idx) / B.letters.length, n = Math.floor(dmg * B.cracks.length + (B.state === 'dying' ? 1 : 0));
  cx.strokeStyle = INK; cx.lineWidth = Math.max(2, m.w * .012); cx.lineJoin = 'round'; cx.lineCap = 'round';
  for (let i = 0; i < Math.min(n, B.cracks.length); i++) {
    cx.beginPath(); B.cracks[i].forEach((p, j) => j ? cx.lineTo(m.x + p[0] * m.w, m.y + p[1] * m.h) : cx.moveTo(m.x + p[0] * m.w, m.y + p[1] * m.h)); cx.stroke();
  }
}
function eye(x, y, r, look) {
  cx.fillStyle = '#fff'; cx.strokeStyle = INK; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); cx.stroke();
  cx.fillStyle = INK; cx.beginPath(); cx.arc(x + look * r * .3, y + r * .15, r * .45, 0, 7); cx.fill();
}
function drawBlob(m, t, col) {
  const ct = { x: m.x + m.w * .5, y: m.y + m.h * .6 }, rx = m.w * .46, ry = m.h * .37, N = 26, pts = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, r = 1 + .06 * Math.sin(a * 3 + t * 2.2) + .05 * Math.sin(a * 5 - t * 1.7);
    let y = Math.sin(a) * ry * r; if (y > ry * .6) y *= .93;
    pts.push([ct.x + Math.cos(a) * rx * r, ct.y + y]);
  }
  cx.lineWidth = 4; cx.strokeStyle = INK; cx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) { const x = m.x + m.w * (.25 + i * .25), h = m.h * (.05 + .03 * Math.sin(t * 2 + i)); cx.fillStyle = col[1]; cx.beginPath(); cx.ellipse(x, ct.y + ry * .92, m.w * .045, h, 0, 0, 7); cx.fill(); cx.stroke(); }
  cx.beginPath();
  for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; i ? cx.quadraticCurveTo(p[0], p[1], mx, my) : cx.moveTo(mx, my); }
  cx.closePath(); cx.fillStyle = col[0]; cx.fill(); cx.stroke();
  cx.fillStyle = 'rgba(255,255,255,.28)'; cx.beginPath(); cx.ellipse(ct.x - rx * .42, ct.y - ry * .5, rx * .2, ry * .1, -.5, 0, 7); cx.fill();
  eye(m.x + m.w * .36, m.y + m.h * .38, m.w * .075, -1); eye(m.x + m.w * .62, m.y + m.h * .38, m.w * .075, -1);
  cx.strokeStyle = INK; cx.lineWidth = Math.max(3, m.w * .022); cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(m.x + m.w * .27, m.y + m.h * .28); cx.lineTo(m.x + m.w * .42, m.y + m.h * .32); cx.moveTo(m.x + m.w * .71, m.y + m.h * .28); cx.lineTo(m.x + m.w * .56, m.y + m.h * .32); cx.stroke();
}
function drawSpider(m, t, col) {
  const cxm = m.x + m.w * .5;
  cx.strokeStyle = col[1]; cx.lineWidth = Math.max(4, m.w * .04); cx.lineCap = cx.lineJoin = 'round';
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 4; i++) {
    const by = m.y + m.h * (.5 + i * .05), lift = Math.sin(t * 3 + i * 1.3 + (s > 0 ? 1 : 0)) * m.h * .02;
    const kx = cxm + s * m.w * (.34 + i * .03), ky = m.y + m.h * (.28 + i * .12) + lift, fx = cxm + s * m.w * (.46 - i * .01), fy = m.y + m.h * (.9 - i * .03);
    cx.beginPath(); cx.moveTo(cxm + s * m.w * .18, by); cx.lineTo(kx, ky); cx.lineTo(fx, fy); cx.stroke();
  }
  cx.lineWidth = 4; cx.strokeStyle = INK;
  cx.fillStyle = col[0]; cx.beginPath(); cx.ellipse(cxm, m.y + m.h * .62, m.w * .26, m.h * .30, 0, 0, 7); cx.fill(); cx.stroke();
  cx.fillStyle = col[1]; cx.beginPath(); cx.arc(cxm - m.w * .12, m.y + m.h * .4, m.w * .035, 0, 7); cx.arc(cxm + m.w * .12, m.y + m.h * .4, m.w * .035, 0, 7); cx.fill();
  cx.fillStyle = col[0]; cx.beginPath(); cx.arc(cxm, m.y + m.h * .26, m.w * .13, 0, 7); cx.fill(); cx.stroke();
  eye(cxm - m.w * .05, m.y + m.h * .24, m.w * .038, 0); eye(cxm + m.w * .05, m.y + m.h * .24, m.w * .038, 0);
  cx.strokeStyle = INK; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(cxm - m.w * .05, m.y + m.h * .33); cx.lineTo(cxm + m.w * .05, m.y + m.h * .33); cx.stroke();
}
function drawGhost(m, t, col) {
  const w = m.w * .72, x0 = m.x + (m.w - w) / 2, top = m.y + m.h * .08, bot = m.y + m.h * .9, hr = w / 2;
  const sw = Math.sin(t * 2.5) * m.h * .02;
  cx.strokeStyle = col[1]; cx.lineWidth = Math.max(5, m.w * .045); cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(x0 + 2, m.y + m.h * .55); cx.lineTo(m.x + m.w * .08, m.y + m.h * .48 + sw); cx.moveTo(x0 + w - 2, m.y + m.h * .55); cx.lineTo(m.x + m.w * .92, m.y + m.h * .48 - sw); cx.stroke();
  cx.beginPath(); cx.moveTo(x0, top + hr); cx.arc(x0 + hr, top + hr, hr, Math.PI, 0); cx.lineTo(x0 + w, bot);
  const waves = 4, ww = w / waves;
  for (let i = 0; i < waves; i++) { const xr = x0 + w - i * ww, off = Math.sin(t * 3 + i) * m.h * .01; cx.quadraticCurveTo(xr - ww * .25, bot - m.h * .09 + off, xr - ww * .5, bot); cx.quadraticCurveTo(xr - ww * .75, bot + m.h * .05 + off, xr - ww, bot); }
  cx.lineTo(x0, top + hr); cx.closePath(); cx.fillStyle = col[0]; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = INK; cx.lineJoin = 'round'; cx.stroke();
  cx.fillStyle = 'rgba(255,255,255,.25)'; cx.beginPath(); cx.ellipse(m.x + m.w * .3, m.y + m.h * .2, m.w * .07, m.h * .035, -.6, 0, 7); cx.fill();
  cx.fillStyle = 'rgba(255,120,150,.65)'; cx.beginPath(); cx.arc(m.x + m.w * .29, m.y + m.h * .38, m.w * .04, 0, 7); cx.arc(m.x + m.w * .71, m.y + m.h * .38, m.w * .04, 0, 7); cx.fill();
  eye(m.x + m.w * .39, m.y + m.h * .3, m.w * .06, 1); eye(m.x + m.w * .61, m.y + m.h * .3, m.w * .06, 1);
  cx.fillStyle = INK; cx.beginPath(); cx.ellipse(m.x + m.w * .5, m.y + m.h * .40, m.w * .045, m.h * .022, 0, 0, 7); cx.fill();
}

/* ---------- desenho da heroina */
function drawHero(g, t) {
  const h = g.hero, a = B.heroAnim; let dx = 0, dy = Math.sin(t * 2.2) * 2, rot = 0, alpha = 1, sy = 1 + Math.sin(t * 2.2) * .008;
  if (a) {
    const p = clamp(a.t / a.dur, 0, 1);
    if (a.name === 'attack') { const s = Math.sin(Math.PI * p); dx = s * g.W * .15; rot = -.12 * s; dy -= Math.sin(Math.PI * Math.min(1, p * 1.6)) * 8; }
    if (a.name === 'hurt') { dx = -Math.sin(p * Math.PI * 6) * (1 - p) * 8; alpha = Math.floor(p * 10) % 2 ? .35 : 1; }
    if (a.name === 'win') dy -= Math.abs(Math.sin((a.t / .6) * Math.PI)) * g.H * .08;
    if (a.name === 'lose') { const e = ease(Math.min(1, p * 1.5)); rot = -1.45 * e; dy += e * g.H * .03; alpha = 1 - .35 * e; }
  }
  cx.fillStyle = 'rgba(27,31,59,.2)'; cx.beginPath(); cx.ellipse(h.x + h.w * .5, g.ground + 2, h.w * .4, h.h * .03, 0, 0, 7); cx.fill();
  cx.save(); cx.globalAlpha = alpha;
  cx.translate(h.x + h.w / 2 + dx, g.ground + dy); cx.rotate(rot); cx.scale(1, sy);
  cx.drawImage(IMG.hero, -h.w / 2, -h.h, h.w, h.h);
  cx.restore();
}

/* ---------- letras dentro do monstro */
function drawLetters(g, t) {
  const egg = B.kind === 'egg', col = egg ? '#4b34c9' : '#fff', ring = egg ? '#ff4d8d' : '#ffd23f';
  B.letters.forEach((L, i) => {
    const s = slotOf(i, g);
    const paint = (x, y, size, alpha) => {
      cx.globalAlpha = alpha; cx.font = `800 ${size}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      if (!egg) { cx.lineWidth = Math.max(3, size * .13); cx.strokeStyle = INK; cx.lineJoin = 'round'; cx.strokeText(L.ch, x, y); }
      cx.fillStyle = col; cx.fillText(L.ch, x, y); cx.globalAlpha = 1;
    };
    if (L.alive) {
      const active = i === B.idx && B.state === 'play';
      let dx = 0, dy = Math.sin(t * 2.4) * g.mon.h * .012;
      if (B.monAnim && B.monAnim.name === 'hit') dx = Math.sin(B.monAnim.t / B.monAnim.dur * Math.PI * 9) * (1 - B.monAnim.t / B.monAnim.dur) * 9;
      if (B.monAnim && B.monAnim.name === 'attack') dx = -Math.sin(Math.PI * B.monAnim.t / B.monAnim.dur) * g.W * .17;
      if (active) {
        const pu = 1 + .06 * Math.sin(t * 6), r = s.size * .64 * pu;
        cx.strokeStyle = ring; cx.lineWidth = 4; cx.setLineDash([7, 5]); cx.beginPath(); cx.arc(s.x + dx, s.y + dy, r, 0, 7); cx.stroke(); cx.setLineDash([]);
      }
      paint(s.x + dx, s.y + dy, s.size, active ? 1 : .72);
    } else if (L.vanish > 0 && L.vanish < 1) {
      const p = L.vanish; cx.save(); cx.translate(s.x, s.y); cx.rotate(p * .8); paint(0, 0, s.size * (1 + p * .9), 1 - p); cx.restore();
    }
  });
}

/* ---------- efeitos */
function burst(x, y, n) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = rand(60, 220); B.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: rand(2, 6), life: 1, col: CONFETTI[Math.floor(Math.random() * CONFETTI.length)] }); }
}
function updateFx(dt) {
  B.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt * 1.6; });
  B.particles = B.particles.filter(p => p.life > 0);
  B.floaters.forEach(f => { f.y += f.vy * dt; f.life -= dt * .9; }); B.floaters = B.floaters.filter(f => f.life > 0);
  B.letters.forEach(L => { if (L.vanish > 0 && L.vanish < 1) L.vanish = Math.min(1, L.vanish + dt * 3); });
  B.proj.forEach(p => {
    p.t += dt; const u = clamp(p.t / p.dur, 0, 1), mx = (p.sx + p.ex) / 2, my = Math.min(p.sy, p.ey) - 40;
    p.x = (1 - u) * (1 - u) * p.sx + 2 * (1 - u) * u * mx + u * u * p.ex; p.y = (1 - u) * (1 - u) * p.sy + 2 * (1 - u) * u * my + u * u * p.ey;
    p.trail.push([p.x, p.y]); if (p.trail.length > 10) p.trail.shift();
    if (u >= 1 && !p.done) { p.done = true; onImpact(p); }
  });
  B.proj = B.proj.filter(p => !p.done);
  if (B.heroAnim) { B.heroAnim.t += dt; if (B.heroAnim.t >= B.heroAnim.dur) { if (B.heroAnim.loop) B.heroAnim.t = 0; else if (B.heroAnim.name !== 'lose') B.heroAnim = null; else B.heroAnim.t = B.heroAnim.dur; } }
  if (B.monAnim) { B.monAnim.t += dt; if (B.monAnim.t >= B.monAnim.dur) { if (B.monAnim.name === 'die') B.monAnim.t = B.monAnim.dur; else B.monAnim = null; } }
}
function drawFx(g) {
  B.proj.forEach(p => {
    p.trail.forEach((q, i) => { cx.globalAlpha = i / p.trail.length * .7; cx.fillStyle = CONFETTI[i % CONFETTI.length]; cx.beginPath(); cx.arc(q[0], q[1], 3 + i * .6, 0, 7); cx.fill(); }); cx.globalAlpha = 1;
    cx.fillStyle = INK; cx.beginPath(); cx.arc(p.x, p.y, 11, 0, 7); cx.fill(); cx.fillStyle = '#ff4d8d'; cx.beginPath(); cx.arc(p.x, p.y, 8.5, 0, 7); cx.fill(); cx.fillStyle = '#ffd23f'; cx.beginPath(); cx.arc(p.x - 2, p.y - 2, 3.5, 0, 7); cx.fill();
  });
  B.particles.forEach(p => { cx.globalAlpha = clamp(p.life, 0, 1); cx.fillStyle = p.col; cx.strokeStyle = INK; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); cx.stroke(); });
  cx.globalAlpha = 1;
  B.floaters.forEach(f => { cx.globalAlpha = clamp(f.life * 1.4, 0, 1); cx.font = `900 20px ${FONT}`; cx.textAlign = 'center'; cx.lineJoin = 'round'; cx.lineWidth = 5; cx.strokeStyle = f.bg; cx.strokeText(f.txt, f.x, f.y); cx.fillStyle = f.col; cx.fillText(f.txt, f.x, f.y); });
  cx.globalAlpha = 1;
}
function cloud(x, y, s) {
  cx.fillStyle = '#fff'; cx.beginPath();
  cx.ellipse(x, y, 30 * s, 14 * s, 0, 0, 7); cx.ellipse(x - 22 * s, y + 4 * s, 20 * s, 11 * s, 0, 0, 7); cx.ellipse(x + 24 * s, y + 4 * s, 22 * s, 11 * s, 0, 0, 7); cx.ellipse(x + 4 * s, y - 9 * s, 18 * s, 12 * s, 0, 0, 7); cx.fill();
}
function tri(ax, ay, bx, by, cxx, cy) { cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(bx, by); cx.lineTo(cxx, cy); cx.closePath(); cx.fill(); }
function drawBackground(g) {
  const sky = cx.createLinearGradient(0, 0, 0, g.ground);
  sky.addColorStop(0, '#5db8ff'); sky.addColorStop(.7, '#bfe6ff'); sky.addColorStop(1, '#f0fbff');
  cx.fillStyle = sky; cx.fillRect(0, 0, g.W, g.H);
  cx.fillStyle = 'rgba(255,214,64,.32)'; cx.beginPath(); cx.arc(g.W * .84, g.H * .17, g.H * .1, 0, 7); cx.fill();
  cx.fillStyle = '#ffd23f'; cx.beginPath(); cx.arc(g.W * .84, g.H * .17, g.H * .065, 0, 7); cx.fill();
  [[.22, .14, .9, 6], [.62, .08, .7, 9], [.5, .27, .6, 7]].forEach(([x, y, s, sp]) => { const px0 = ((g.W * x + T * sp) % (g.W + 160)) - 40; cloud(px0, g.H * y, s * g.H / 380); });
  cx.fillStyle = '#b3a6ff'; tri(g.W * .6, g.H * .3, g.W * .4, g.ground, g.W * .82, g.ground);
  cx.fillStyle = '#7a5cff'; tri(g.W * .17, g.H * .1, -g.W * .1, g.ground, g.W * .44, g.ground);
  cx.fillStyle = '#fff'; tri(g.W * .17, g.H * .1, g.W * .135, g.H * .17, g.W * .205, g.H * .17);
  cx.fillStyle = '#5ed17a'; cx.fillRect(0, g.ground, g.W, g.H - g.ground);
  cx.fillStyle = '#43b862'; cx.fillRect(0, g.ground + (g.H - g.ground) * .55, g.W, g.H);
  cx.strokeStyle = INK; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, g.ground); for (let x = 0; x <= g.W; x += 24) cx.lineTo(x, g.ground + (x / 24 % 2 ? 1.5 : -1.5)); cx.stroke();
  [.08, .3, .52, .74, .93].forEach((fx, i) => { const x = g.W * fx, y = g.ground + (g.H - g.ground) * (.3 + (i % 2) * .35); cx.fillStyle = CONFETTI[i]; cx.beginPath(); cx.arc(x, y, 3.2, 0, 7); cx.fill(); });
}
function drawHpBar(g) {
  const m = g.mon, w = m.w * .7, x = m.x + (m.w - w) / 2, y = Math.max(40, m.y - 14), frac = 1 - B.idx / B.letters.length;
  B.hpShown += (frac - B.hpShown) * .2;
  cx.fillStyle = '#fff'; cx.strokeStyle = INK; cx.lineWidth = 3; cx.fillRect(x, y, w, 12);
  const grd = cx.createLinearGradient(x, 0, x + w, 0); grd.addColorStop(0, '#ff4d6d'); grd.addColorStop(1, '#ff922b');
  cx.fillStyle = grd; cx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, B.hpShown), 8); cx.strokeRect(x, y, w, 12);
}

/* ---------- loop principal */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  if (B && $('#battle').classList.contains('active') && sceneW > 0 && IMG.hero.complete && IMG.egg.complete) {
    updateFx(dt);
    const g = geom();
    drawBackground(g); drawMonster(g, T); drawLetters(g, T); drawHero(g, T); drawHpBar(g); drawFx(g);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- inicio */
renderTitle();
window.__kb = { get B() { return B; }, save: () => save, BATTLES, startBattle, JAMO, SFX, geom: () => geom() };
})();

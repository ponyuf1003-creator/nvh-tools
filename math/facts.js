/* 20 以内口算：不限时，自己输入答案；四类分开看稳不稳（b20）。
 * 稳 = 这一类练过 3 天以上，最近 20 题第一次就对 18 题。稳了以后最近 10 题对不到 8 题，就重新算没稳。
 * 学到「口算小达人」以后才开始。四类都稳之前，整十数、两位数的加减先等着，图形、钟表这些照常往下学。
 * 数据：S.b20[类] = { h: [[日期, 1|0]], p: 练稳的日期, _u }；S.fp = 今天练到哪 { d, q: [[算式, 第一次?]], n, ok, done, _u } */
const FKIND = { add: ['进位加法', '9 + 5'], sub: ['退位减法', '14 − 6'], addn: ['不进位加法', '12 + 5'], subn: ['不退位减法', '17 − 4'] };
const FKS = Object.keys(FKIND), FWIN = 20, FOK = 18, HOLD = ['mix20', 'tens', 'add2', 'sub2'];
const fkRec = k => { S.b20 = S.b20 || {}; const r = S.b20[k] = S.b20[k] || { h: [] }; r.h = r.h || []; return r; };
const fkGood = k => fkRec(k).h.slice(-FWIN).filter(x => x[1]).length;
const fkDays = k => new Set(fkRec(k).h.map(x => x[0])).size;
const allStable = () => { load(); return FKS.every(k => fkRec(k).p); };
function rawIdx() { load(); const i = SKILLS.findIndex(s => (S.mastery[s.id] || 0) < s.need); return i < 0 ? SKILLS.length - 1 : i; }
const b20On = () => rawIdx() >= FLU_FROM();
const light = () => b20On() && !allStable();                 // 还在练稳 20 以内：口算 15 题，其他练习减到 5 题
const held = id => HOLD.includes(id) && light();
const FN = () => light() ? 15 : 6, PRAC_N = () => light() ? 5 : N_PER_DAY;
const factsDone = () => { load(); return !!(S.fp && S.fp.d === today() && S.fp.done); };

const fParse = f => { const m = f.match(/^(\d+)([+−])(\d+)$/); if (!m) return null; const a = +m[1], b = +m[3]; return { a, op: m[2], b, ans: m[2] === '+' ? a + b : a - b }; };
function fKind(q) {
  if (q.op === '+') return q.a + q.b <= 10 ? null : q.a < 10 && q.b < 10 ? 'add' : 'addn';
  return q.a <= 10 ? null : q.a % 10 < q.b && q.b < 10 ? 'sub' : 'subn';
}
function fNew(k) {
  if (k === 'add') { const a = rnd(2, 9), b = rnd(11 - a, 9); return Math.random() < .5 ? `${a}+${b}` : `${b}+${a}`; }
  if (k === 'sub') { const u = rnd(1, 8); return `${10 + u}−${rnd(u + 1, 9)}`; }
  if (k === 'addn') { const u = rnd(1, 8), b = rnd(1, 9 - u); return Math.random() < .75 ? `${10 + u}+${b}` : `${b}+${10 + u}`; }
  const u = rnd(1, 9); return `${10 + u}−${rnd(1, u)}`;
}
function fBuild() {
  const n = FN(), open = shuffle(FKS.filter(k => !fkRec(k).p)), shut = shuffle(FKS.filter(k => fkRec(k).p)), set = new Set();
  shuffle(Object.keys(S.flu.err).filter(f => S.flu.err[f] > 0 && fParse(f))).slice(0, 4).forEach(f => set.add(f));      // 以前错过的先来，最多 4 题
  let i = 0, g = 0; while (set.size < n && g++ < 500) {
    const k = open.length && (i % 5 !== 4 || !shut.length) ? open[i % open.length] : shut[i % shut.length];
    const z = set.size; set.add(fNew(k)); if (set.size > z) i++; }
  return shuffle([...set]).map(f => [f, 1]);
}
function fRecord(k, ok) {
  if (!k) return; const r = fkRec(k); r.h.push([today(), ok ? 1 : 0]); r.h = r.h.slice(-40); r._u = Date.now();
  if (!r.p) { if (r.h.length >= FWIN && fkDays(k) >= 3 && fkGood(k) >= FOK) { r.p = today(); S.fp.up = (S.fp.up || []).concat(k); } }
  else if (r.h.length >= 10 && r.h.slice(-10).filter(x => x[1]).length < 8) delete r.p;
}
// 四类都稳了，「口算小达人」过关（不再靠选择题）
function settleMix() {
  const sk = SMAP.mix20; if (rawIdx() !== FLU_FROM() || !allStable()) return false;
  S.mastery.mix20 = sk.need; const L = lvOf('mix20'); L.pass = today(); L.told = 1; L._u = Date.now(); return true;
}
// 做错以后讲方法：答案写全，配上图
function fExplain(q) {
  const { a, op, b, ans } = q, k = fKind(q), big = Math.max(a, b), sm = Math.min(a, b), full = `<b>${ans}</b>`;
  let t = '', v = '';
  if (k === 'add') { t = addHint(big, sm).replace('<b>?</b>', full); v = frame(10, { blueFrom: big }) + dots(ans - 10); }
  else if (k === 'sub') { t = thinkHint(a, b).replace('= ?', '= ' + full).replace('( ? )', `<b>${ans}</b>`); v = frame(10, { blueFrom: b }) + dots(a - 10); }
  else if (k === 'addn') { t = `10 先不动，<br>个位 ${big - 10} + ${sm} = ${big - 10 + sm}，<br>再加上 10，就是 ${full}`; v = frame(10) + frame(ans - 10, { blueFrom: big - 10 }); }
  else if (k === 'subn') { t = `10 先不动，<br>个位 ${a - 10} − ${b} = ${a - 10 - b}，<br>再加上 10，就是 ${full}`; v = frame(10) + frame(a - 10, { cross: b }); }
  else { t = `${a} ${op} ${b} = ${full}`; v = op === '+' ? frame(ans, { blueFrom: a }) : frame(a, { cross: b }); }
  return `<div class="q-visual tfw">${v}</div><div class="hintbox">${t}</div>`;
}

function practice(then) {
  load(); nav++; const my = nav;
  S.flu = S.flu || { best: 0, hist: [], err: {} }; S.flu.err = S.flu.err || {};
  if (!S.fp || S.fp.d !== today() || !S.fp.q) S.fp = { d: today(), q: fBuild(), n: 0, ok: 0, _u: Date.now() };
  save();
  let typed = '', busy = false, q = null;
  const keyEv = e => { if (my !== nav) { document.removeEventListener('keydown', keyEv); return; }
    if (/^[0-9]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); else if (e.key === 'Enter') { e.preventDefault(); const b = document.getElementById('fnext'); if (b) b.click(); else key('✓'); } };
  stage().innerHTML = `<div class="card" style="text-align:center"><h2>${S.fp.n ? '接着练口算' : '口算练习'}</h2>
    <p class="muted" style="margin:8px 0 14px">还有 <b>${S.fp.q.length}</b> 题，不计时。<br>想好了再按数字，按 ✓ 交答案</p>
    <button class="btn" id="go">开始</button></div>`;
  say('k_intro');
  document.getElementById('go').onclick = () => { document.addEventListener('keydown', keyEv); next(); };
  const line = st => { const el = document.getElementById('fq'); el.className = 'fq' + (st ? ' ' + st : ''); el.innerHTML = `${q.a} ${q.op} ${q.b} = <span class="fa">${typed || '?'}</span>`; };
  function next() {
    if (my !== nav) return; if (!S.fp.q.length) return end();
    q = fParse(S.fp.q[0][0]); typed = ''; busy = false; const all = S.fp.n + S.fp.q.filter(x => x[1]).length;
    stage().innerHTML = `<div class="pbar"><i style="width:${S.fp.n / all * 100}%"></i></div>
      <div class="flu"><div class="stage-tag">${S.fp.q[0][1] ? `口算 · ${S.fp.n + 1} / ${all}` : '再算一次刚才的题'}</div><div class="fq" id="fq"></div>
      <div class="fkeys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(k => `<button data-k="${k}"${k === '✓' ? ' class="go"' : ''}>${k}</button>`).join('')}</div></div>`;
    document.querySelectorAll('.fkeys button').forEach(b => b.onclick = () => key(b.dataset.k)); line();
  }
  function key(k) {
    if (busy || my !== nav || !q || !document.getElementById('fq')) return;
    if (k === '⌫') { typed = typed.slice(0, -1); return line(); }
    if (k !== '✓') { if (typed.length < 2) typed += k; return line(); }
    if (!typed) return;
    busy = true; const [f, first] = S.fp.q.shift(), good = +typed === q.ans, E = S.flu.err; S.fp._u = Date.now();
    if (first) { S.fp.n++; if (good) S.fp.ok++; fRecord(fKind(q), good); if (good && E[f]) { E[f]--; if (E[f] <= 0) delete E[f]; } }
    if (good) { save(); line('ok'); sfx(true); return void setTimeout(next, 650); }
    if (first) E[f] = Math.min((E[f] || 0) + 2, 6);
    S.fp.q.splice(Math.min(3, S.fp.q.length), 0, [f, 0]); save();          // 隔两三题再算一次，直到算对
    sfx(false); say('k_wrong');
    stage().innerHTML = `<div class="card"><div class="q-title">没关系，看看怎么算</div><div class="fq bad">${q.a} ${q.op} ${q.b} = <span class="fa">${q.ans}</span></div>${fExplain(q)}
      <button class="btn" id="fnext" style="margin-top:16px">我看懂了</button></div>`;
    document.getElementById('fnext').onclick = next;
  }
  function end() {
    document.removeEventListener('keydown', keyEv); S.fp.done = 1; S.fp._u = Date.now(); const mix = settleMix(), up = S.fp.up || []; save();
    if (mix || up.length) { confetti(); say('k_ok'); } else say('k_done');
    stage().innerHTML = `<div class="card celebrate"><div class="big">${mix ? '🏆' : '⭐'}</div><h2>口算练完啦！</h2>
      <p>${S.fp.n} 题里，一次就算对 ${S.fp.ok} 题${up.length ? `<br><b>${up.map(k => FKIND[k][0]).join('、')}</b>练稳啦！` : ''}${mix ? '<br>20 以内加减都练稳了，可以玩一分钟挑战啦！' : ''}</p>
      <button class="btn" id="cont">开始今日一课</button></div>`;
    document.getElementById('cont').onclick = then;
  }
}
/* 首页和家长区的小结 */
function b20Card() {
  if (!b20On()) return '';
  if (allStable()) return `<div class="card fbest" style="display:flex;align-items:center;gap:12px"><div style="flex:1">20 以内加减都练稳啦！${S.flu && S.flu.best ? `<br>一分钟挑战最好 ${S.flu.best} 题` : ''}</div><button class="hintbtn" id="fluGo" style="margin:0">一分钟挑战</button></div>`;
  return `<div class="card"><div style="font-weight:800;margin-bottom:4px">20 以内加减 · 练稳 ${FKS.filter(k => fkRec(k).p).length} / 4 类</div>${b20Rows()}</div>`;
}
const b20Rows = more => FKS.map(k => { const r = fkRec(k), n = Math.min(FWIN, r.h.length);
  return `<div class="skill-row"><div class="nm">${FKIND[k][0]}<small>${more ? (n ? `最近 ${n} 题对 ${fkGood(k)} 题 · 练了 ${fkDays(k)} 天${r.p ? ' · 已练稳' : ''}` : '还没开始') : FKIND[k][1]}</small></div><div class="sbar"><i style="width:${r.p ? 100 : Math.min(95, fkGood(k) / FOK * 100)}%"></i></div></div>`; }).join('');
function setB20(on) { S.b20 = {}; FKS.forEach(k => { S.b20[k] = { h: [], _u: Date.now() }; if (on) S.b20[k].p = today(); }); delete S.fp; }

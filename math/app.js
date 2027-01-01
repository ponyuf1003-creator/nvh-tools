/* 数学王国：10 以内 → 20 以内（凑十法 / 想加算减），对标人教版一年级
 * 每天一课：凑十热身 → 动手凑十（点圆点填满十格框）→ 练习题；每道题都有语音提示 */
const EMOJIS = ['🐱', '🐶', '🐰', '🐸', '🐥', '🐟', '🦋', '🍎', '🎈', '⭐'];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const emo = () => EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
const pick = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function row(e, n, gone) { let s = ''; for (let i = 0; i < n; i++) s += (gone && i >= n - gone) ? `<span class="gone">${e}</span>` : e; return s; }

/* ---------- 十格框（凑十法、破十法的核心教具） ---------- */
// cells: 长度 10 的数组，元素为 'f'(红) / 'b'(蓝) / '' (空)，可附加 hl / x
function tf(cells) { return `<div class="tf">${cells.map(c => `<i class="${c}"></i>`).join('')}</div>`; }
function frame(n, o) { o = o || {}; const c = [];
  for (let i = 0; i < 10; i++) { let k = i < n ? (o.blueFrom !== undefined && i >= o.blueFrom ? 'b' : 'f') : '';
    if (i < n && o.cross && i >= n - o.cross) k += ' x';
    if (o.hl && i >= o.hl[0] && i < o.hl[1]) k += ' hl'; c.push(k); }
  return tf(c); }
const dots = (n, red) => n > 0 ? `<span class="dots${red ? ' r' : ''}">${'<i></i>'.repeat(n)}</span>` : '';
const teen = (n, o) => frame(Math.min(n, 10), o) + (n > 10 ? frame(n - 10, o && o.second) : '');
const vis = h => `<div class="q-visual tfw">${h}</div>`;
const formula = (s) => `<div class="q-formula">${s.replace('?', '<span class="qm">?</span>')}</div>`;

const SKILLS = [
  // 第一阶段：10 以内
  { id: 'c5', ic: '🐣', name: '数一数', sub: '5以内点数', need: 12, gen: () => genCount(5), st: 1 },
  { id: 'c10', ic: '🐥', name: '数一数', sub: '10以内点数', need: 12, gen: () => genCount(10), st: 1 },
  { id: 'cmp', ic: '⚖️', name: '比多少', sub: '哪边多，哪边少', need: 10, gen: genCompare, st: 1 },
  { id: 'd5', ic: '🦋', name: '分与合', sub: '5以内的组成', need: 12, gen: () => genComp(5), st: 1 },
  { id: 'd10', ic: '🦋', name: '分与合', sub: '10以内的组成', need: 15, gen: () => genComp(10), st: 1 },
  { id: 'a5', ic: '➕', name: '加法', sub: '5以内', need: 12, gen: () => genAdd(5), st: 1 },
  { id: 's5', ic: '➖', name: '减法', sub: '5以内', need: 12, gen: () => genSub(5), st: 1 },
  { id: 'a10', ic: '➕', name: '加法', sub: '10以内', need: 16, gen: () => genAdd(10), st: 1 },
  { id: 's10', ic: '➖', name: '减法', sub: '10以内', need: 16, gen: () => genSub(10), st: 1 },
  // 第二阶段：20 以内
  { id: 'n20', ic: '🔟', name: '认识11~20', sub: '几个十和几个一', need: 12, gen: genN20, st: 2 },
  { id: 'a20n', ic: '➕', name: '十几加几', sub: '不进位加法', need: 12, gen: genA20n, st: 2 },
  { id: 's20n', ic: '➖', name: '十几减几', sub: '不退位减法', need: 12, gen: genS20n, st: 2 },
  { id: 'mk10', ic: '🤝', name: '凑十朋友', sub: '几和几凑成 10', need: 12, gen: genMk10, st: 2, method: 'mk10' },
  { id: 'a20c', ic: '🧩', name: '凑十法', sub: '20以内进位加法', need: 24, gen: genA20c, st: 2, method: 'add' },
  { id: 's20b', ic: '🤔', name: '想加算减', sub: '20以内退位减法', need: 24, gen: genS20b, st: 2, method: 'think' },
  { id: 'mix20', ic: '⚡', name: '口算小达人', sub: '20以内加减混合', need: 20, gen: genMix20, st: 2 },
  { id: 'word20', ic: '📝', name: '看图列式', sub: '解决生活小问题', need: 12, gen: genWord20, st: 2 },
  // 第三阶段：100 以内与图形（计算线和图形/生活线交替）
  { id: 'shape', ic: '🔷', name: '认识图形', sub: '圆、正方形、长方形、三角形', need: 12, gen: genShape, st: 3, method: 'shape' },
  { id: 'n100', ic: '💯', name: '100以内的数', sub: '几个十和几个一、比大小', need: 18, gen: genN100, st: 3, method: 'n100' },
  { id: 'pos', ic: '🧭', name: '位置', sub: '上下、左右、第几个', need: 12, gen: genPos, st: 3, method: 'pos' },
  { id: 'tens', ic: '🥢', name: '整十数加减', sub: '30 + 20、70 − 30', need: 14, gen: genTens, st: 3, method: 'tens' },
  { id: 'pat', ic: '🔁', name: '找规律', sub: '图形、颜色、数字', need: 12, gen: genPat, st: 3, method: 'pat' },
  { id: 'clock', ic: '🕐', name: '认识钟表', sub: '整时、半时，拨一拨', need: 14, gen: genClock, st: 3, method: 'clock' },
  { id: 'solid', ic: '🧊', name: '立体图形', sub: '球、正方体、长方体、圆柱', need: 10, gen: genSolid, st: 3, method: 'solid' },
  { id: 'add2', ic: '➕', name: '两位数加一位数', sub: '先不进位，再凑整十', need: 22, gen: genAdd2, st: 3, method: 'add2' },
  { id: 'tan', ic: '🧩', name: '七巧板', sub: '认一认，拼一拼', need: 12, gen: genTan, st: 3, method: 'tan' },
  { id: 'money', ic: '💰', name: '认识人民币', sub: '元和角，买东西', need: 14, gen: genMoney, st: 3, method: 'money' },
  { id: 'sub2', ic: '➖', name: '两位数减一位数', sub: '先不退位，再拆十几', need: 22, gen: genSub2, st: 3, method: 'sub2' },
  { id: 'stat', ic: '📊', name: '分类与统计', sub: '分一分，数一数', need: 10, gen: genStat, st: 3, method: 'stat' },
];
const SMAP = {}; SKILLS.forEach(s => SMAP[s.id] = s);

function numOpts(ans, max) {
  const set = new Set([ans]); let g = 0;
  while (set.size < 4 && g++ < 60) set.add(Math.max(0, Math.min(max + 2, ans + rnd(-3, 3))));
  let e = 0; while (set.size < 4) set.add(max + 3 + e++);
  return shuffle([...set]);
}

/* ---------- 第一阶段 ---------- */
function genCount(max) {
  const n = rnd(max === 5 ? 1 : 5, max), e = emo();
  return { sk: max === 5 ? 'c5' : 'c10', title: `数一数，有几个${e}？`, visual: `<div class="q-visual">${row(e, n)}</div>`, opts: numOpts(n, max), ans: n };
}
function genCompare() {
  const e1 = emo(); let e2 = emo(); while (e2 === e1) e2 = emo();
  const a = rnd(2, 8); let b = rnd(2, 8); while (b === a) b = rnd(2, 8);
  const more = Math.random() > .5;
  return { sk: 'cmp', title: `哪一排${more ? '多' : '少'}？点它！`, rows: true, visual: '', opts: [row(e1, a), row(e2, b)], ans: more ? (a > b ? 0 : 1) : (a < b ? 0 : 1) };
}
function genComp(max) {
  const t = rnd(3, max), p = rnd(1, t - 1), m = t - p;
  return { sk: max === 5 ? 'd5' : 'd10', title: `${t} 可以分成 ${p} 和几？`,
    visual: formula(`${t} = ${p} + ?`) + `<div class="q-visual" style="font-size:2rem">${row('🦋', p)}<span style="opacity:.35">${row('🦋', m)}</span></div>`, opts: numOpts(m, max), ans: m };
}
function genAdd(max) {
  const a = rnd(1, max - 1), b = rnd(1, max - a), e = emo();
  return { sk: max === 5 ? 'a5' : 'a10', title: '一共有几个？', visual: `<div class="q-visual" style="font-size:2.2rem">${row(e, a)} <b style="color:var(--green)">+</b> ${row(e, b)}</div>` + formula(`${a} + ${b} = ?`), opts: numOpts(a + b, max), ans: a + b };
}
function genSub(max) {
  const a = rnd(2, max), b = rnd(1, a - 1), e = emo();
  return { sk: max === 5 ? 's5' : 's10', title: `划掉的${e}走掉了，还剩几个？`, visual: `<div class="q-visual" style="font-size:2.2rem">${row(e, a, b)}</div>` + formula(`${a} − ${b} = ?`), opts: numOpts(a - b, max), ans: a - b };
}

/* ---------- 第二阶段：20 以内 ---------- */
function genN20() {
  const n = rnd(11, 20), u = n - 10, v = n === 20 ? 0 : rnd(0, 3);
  const pic = vis(n === 20 ? frame(10) + frame(10) : frame(10) + frame(u));
  if (v === 0) return { sk: 'n20', title: '一共有几个？（一个满框是 10 个）', visual: pic, opts: numOpts(n, 20), ans: n };
  if (v === 1) return { sk: 'n20', title: `1 个十和 ${u} 个一，合起来是几？`, visual: pic, opts: numOpts(n, 20), ans: n };
  if (v === 2) return { sk: 'n20', title: `${n} 里面有 1 个十和几个一？`, visual: pic, opts: numOpts(u, 10), ans: u };
  const k = rnd(11, 19), after = Math.random() > .5;
  return { sk: 'n20', title: `${k} ${after ? '后面' : '前面'}的一个数是几？`,
    visual: formula(after ? `${k}，?` : `?，${k}`), opts: numOpts(after ? k + 1 : k - 1, 20), ans: after ? k + 1 : k - 1 };
}
function genA20n() {
  const x = rnd(0, 8), a = 10 + x, b = rnd(1, 9 - x);
  return { sk: 'a20n', title: '一共有几个？', visual: vis(teen(a) + '<b style="color:var(--green)">+</b>' + dots(b)) + formula(`${a} + ${b} = ?`), opts: numOpts(a + b, 20), ans: a + b,
    hint: `${a} 是 1 个十和 ${x} 个一，<br>个位上 ${x} + ${b} = ${x + b}，<br>所以 ${a} + ${b} = <b>?</b>` };
}
function genS20n() {
  const x = rnd(1, 9), a = 10 + x, b = rnd(1, x);
  return { sk: 's20n', title: '划掉的走掉了，还剩几个？', visual: vis(frame(10) + frame(x, { cross: b })) + formula(`${a} − ${b} = ?`), opts: numOpts(a - b, 20), ans: a - b,
    hint: `个位上 ${x} − ${b} = ${x - b}，<br>再加上 1 个十，<br>所以 ${a} − ${b} = <b>?</b>` };
}
function genMk10() {
  const k = rnd(1, 9), v = rnd(0, 1);
  return { sk: 'mk10', title: v ? `${k} + ? = 10` : `${k} 和几凑成 10？`, visual: vis(frame(k)) + (v ? '' : formula(`${k} + ? = 10`)), opts: numOpts(10 - k, 10), ans: 10 - k,
    hint: '一九一九好朋友，二八二八手拉手，<br>三七三七真亲密，四六四六一起走，<br>五五凑成一双手' };
}
const addHint = (a, b) => { const need = 10 - a, rest = b - need;
  return `🧩 凑十法：看大数 ${a}，还差 ${need} 凑成 10<br>把 ${b} 分成 ${need} 和 ${rest}<br>${a} + ${need} = 10，10 + ${rest} = <b>?</b>`; };
const subHint = (a, b) => { const u = a - 10;
  return `🔨 破十法：把 ${a} 分成 10 和 ${u}<br>10 − ${b} = ${10 - b}，${10 - b} + ${u} = <b>?</b><br><span style="color:#7C8B7F">也可以想：${b} + ( ? ) = ${a}</span>`; };
function addQ(direct) {
  const a = pick([9, 9, 9, 8, 8, 8, 7, 7, 6, 5]), b = rnd(Math.max(2, 11 - a), 9), need = 10 - a, rest = b - need, t = direct ? 3 : rnd(0, 2);
  const base = { sk: 'a20c', hint: addHint(a, b) };
  if (t === 0) return { ...base, title: `${a} + ${b}：${a} 还差几就凑成 10？`, visual: vis(frame(a) + dots(b)) + formula(`${a} + ? = 10`), opts: numOpts(need, 10), ans: need };
  if (t === 1) return { ...base, title: `把 ${b} 分成 ${need} 和几？`, visual: vis(frame(a) + dots(b)) + `<div class="q-visual tfw"><span class="split">${b}<span class="v">↙ ↘</span>${need}　?</span></div>`, opts: numOpts(rest, 9), ans: rest };
  if (t === 2) return { ...base, title: `凑成 10 啦！还剩 ${rest} 个，一共是几？`, visual: vis(frame(10, { blueFrom: a }) + dots(rest)) + formula(`10 + ${rest} = ?`), opts: numOpts(a + b, 20), ans: a + b };
  return { ...base, title: '算一算', visual: formula(`${a} + ${b} = ?`), opts: numOpts(a + b, 20), ans: a + b };
}
function subQ(direct) {
  const a = rnd(11, 18), u = a - 10, b = rnd(u + 1, 9), t = direct ? 3 : rnd(0, 2);
  const base = { sk: 's20b', hint: subHint(a, b) };
  if (t === 0) return { ...base, title: `${a} − ${b}：个位 ${u} 不够减 ${b}，把 ${a} 分成 10 和几？`, visual: vis(frame(10) + frame(u)) + `<div class="q-visual tfw"><span class="split">${a}<span class="v">↙ ↘</span>10　?</span></div>`, opts: numOpts(u, 9), ans: u };
  if (t === 1) return { ...base, title: `从 10 里减去 ${b}，还剩几？`, visual: vis(frame(10, { cross: b }) + frame(u)) + formula(`10 − ${b} = ?`), opts: numOpts(10 - b, 10), ans: 10 - b };
  if (t === 2) return { ...base, title: `剩下的合起来是几？`, visual: vis(frame(10, { cross: b }) + frame(u)) + formula(`${10 - b} + ${u} = ?`), opts: numOpts(a - b, 20), ans: a - b };
  return { ...base, title: '算一算', visual: formula(`${a} − ${b} = ?`), opts: numOpts(a - b, 20), ans: a - b };
}
// 熟练度越高，直接口算题越多（先分步、后直接）
const directRate = id => Math.min(.85, (load().mastery[id] || 0) / 30 + .2);
function genA20c() { return addQ(Math.random() < directRate('a20c')); }
// 退位减法先用"想加算减"（13 − 9：想 9 + ? = 13），比破十法更适合这个年龄；破十法等加法熟练后再学
const thinkHint = (a, b) => `🤔 想加算减：${a} − ${b} = ?<br>想：${b} + ( ? ) = ${a}<br>${b} 加 ${10 - b} 是 10，再加 ${a - 10} 是 ${a}`;
function thinkQ(direct) {
  const a = rnd(11, 18), u = a - 10, b = rnd(u + 1, 9), t = direct ? 2 : rnd(0, 1);
  const base = { sk: 's20b', hint: thinkHint(a, b) };
  if (t === 0) return { ...base, title: `${a} − ${b} = ?<br>想一想：${b} 再加几个是 ${a}？`, visual: vis(frame(b) + dots(a - b)) + formula(`${b} + ? = ${a}`), opts: numOpts(a - b, 10), ans: a - b };
  if (t === 1) return { ...base, title: `${a} − ${b} = ?　想：${b} + ? = ${a}`, visual: formula(`${b} + ? = ${a}`), opts: numOpts(a - b, 10), ans: a - b };
  return { ...base, title: '算一算', visual: formula(`${a} − ${b} = ?`), opts: numOpts(a - b, 20), ans: a - b };
}
function genS20b() { return thinkQ(Math.random() < directRate('s20b')); }
function genMix20() {
  const q = pick([() => addQ(true), () => subQ(true), genA20n, genS20n])();
  return { ...q, sk: 'mix20', title: '算一算', visual: q.visual.includes('q-formula') ? q.visual.slice(q.visual.lastIndexOf('<div class="q-formula">')) : q.visual };
}
function genWord20() {
  const T = [
    { op: '+', e: '🐦', t: (a, b) => `树上有 ${a} 只小鸟，又飞来 ${b} 只，一共有几只？` },
    { op: '+', e: '🍓', t: (a, b) => `盒子里有 ${a} 个草莓，妈妈又放进 ${b} 个，现在有几个？` },
    { op: '-', e: '🍎', t: (a, b) => `盘子里有 ${a} 个苹果，吃掉了 ${b} 个，还剩几个？` },
    { op: '-', e: '🦆', t: (a, b) => `池塘里有 ${a} 只小鸭，游走了 ${b} 只，还剩几只？` },
    { op: 'c', e: '✏️', t: (a, b) => `小明有 ${a} 支铅笔，小红有 ${b} 支，小明比小红多几支？` },
  ];
  const T0 = pick(T); let a, b;
  if (T0.op === '+') { a = rnd(3, 12); b = rnd(2, Math.min(9, 20 - a)); } else { a = rnd(8, 18); b = rnd(2, Math.min(9, a - 1)); }
  const ans = T0.op === '+' ? a + b : a - b, f = T0.op === '+' ? `${a} + ${b}` : `${a} − ${b}`;
  const pic = `<div class="q-visual" style="font-size:1.5rem;letter-spacing:2px">${T0.op === '-' ? row(T0.e, a, b) : row(T0.e, a) + ' ' + (T0.op === '+' ? '<b style="color:var(--green)">+</b> ' + row(T0.e, b) : '<br>' + row(T0.e, b))}</div>`;
  if (Math.random() < .5) {
    const wrong = T0.op === '+' ? [`${a} − ${b}`, `${a} + ${b + 1}`, `${a + 1} + ${b}`] : [`${a} + ${b}`, `${a} − ${b + 1}`, `${a + 1} − ${b}`];
    return { sk: 'word20', title: T0.t(a, b) + '<br><span style="color:#E8620C">怎样列算式？</span>', visual: pic, opts: shuffle([f, ...wrong.slice(0, 3)]), ans: f, small: true };
  }
  return { sk: 'word20', title: T0.t(a, b), visual: pic, opts: numOpts(ans, 20), ans, hint: `列式：${f} = <b>?</b>` };
}

/* ---------- 方法演示（分步动画 + 朗读） ---------- */
const METHODS = {
  mk10: { name: '凑十朋友', steps: [
    { v: vis(frame(9) + '<b>+</b>' + frame(1, {})), t: '<b>9</b> 和 <b>1</b> 凑成 10', a: 'm_mk1' },
    { v: vis(frame(8) + '<b>+</b>' + frame(2)), t: '<b>8</b> 和 <b>2</b> 凑成 10', a: 'm_mk2' },
    { v: vis(frame(7) + '<b>+</b>' + frame(3)), t: '<b>7</b> 和 <b>3</b>、<b>6</b> 和 <b>4</b>、<b>5</b> 和 <b>5</b>，都能凑成 10', a: 'm_mk3' },
    { v: '<div class="rhyme">一九一九好朋友，二八二八手拉手，<br>三七三七真亲密，四六四六一起走，<br>五五凑成一双手</div>', t: '一起来念凑十歌！', a: 'm_mk4' }] },
  add: { name: '凑十法', steps: [
    { v: vis(frame(9) + '<b>+</b>' + dots(4)), t: '<b>9 + 4 = ?</b><br>框里有 9 个，再来 1 个就满 10 个啦', a: 'm_add1' },
    { v: vis(frame(10, { blueFrom: 9, hl: [9, 10] }) + dots(3)) + `<div class="q-visual tfw"><span class="split">4<span class="v">↙ ↘</span>1　3</span></div>`, t: '把 4 分成 <b>1</b> 和 <b>3</b><br>9 + 1 = <b>10</b>，凑成十！', a: 'm_add2' },
    { v: vis(frame(10, { blueFrom: 9 }) + dots(3)), t: '10 再加剩下的 3<br>10 + 3 = <b>13</b>', a: 'm_add3' },
    { v: formula('9 + 4 = 13') + '<div class="rhyme">看大数，拆小数，<br>凑成十，加余数</div>', t: '这就是<b>凑十法</b>！', a: 'm_add4' }] },
  sub: { name: '破十法', steps: [
    { v: vis(frame(10) + frame(3)), t: '<b>13 − 9 = ?</b><br>个位只有 3 个，不够减 9 个', a: 'm_sub1' },
    { v: vis(frame(10, { hl: [0, 10] }) + frame(3)) + `<div class="q-visual tfw"><span class="split">13<span class="v">↙ ↘</span>10　3</span></div>`, t: '把 13 分成 <b>10</b> 和 <b>3</b>', a: 'm_sub2' },
    { v: vis(frame(10, { cross: 9 }) + frame(3)), t: '从 10 里减去 9，还剩 1<br>10 − 9 = <b>1</b>', a: 'm_sub3' },
    { v: vis(frame(10, { cross: 9 }) + frame(3)), t: '剩下的 1 和 3 合起来<br>1 + 3 = <b>4</b>', a: 'm_sub4' },
    { v: formula('13 − 9 = 4') + '<div class="rhyme">破十法：先拆数，<br>十减去，再相加<br><span style="color:#7C8B7F">也可以想：9 + ( 4 ) = 13</span></div>', t: '这就是<b>破十法</b>！', a: 'm_sub5' }] },
};
METHODS.think = { name: '想加算减', steps: [
  { v: formula('13 − 9 = ?'), t: '<b>13 − 9 = ?</b><br>减法可以想成加法', a: 'm_think1' },
  { v: vis(frame(9) + dots(4)) + formula('9 + ? = 13'), t: '想一想：<b>9</b> 再加几个是 <b>13</b>？<br>9 加 1 是 10，再加 3 是 13，一共加了 <b>4</b>', a: 'm_think2' },
  { v: formula('13 − 9 = 4') + '<div class="rhyme">想加算减：<br>减法想加法，<br>加几就是几</div>', t: '所以 13 − 9 = <b>4</b><br>这就是<b>想加算减</b>！', a: 'm_think3' }] };
const AUD = new Audio();
function say(k, cb) { let f = false; const end = () => { if (!f) { f = true; if (cb) cb(); } };
  try { AUD.onended = end; AUD.onerror = end; AUD.src = 'audio/' + k + '.m4a'; const p = AUD.play(); if (p && p.catch) p.catch(end); } catch (e) { end(); } }
// 每类题目的语音提示（数字都显示在屏幕上，语音负责告诉孩子要做什么）
const QA = { c5: 'q_count', c10: 'q_count', d5: 'q_split', d10: 'q_split', a5: 'q_add', a10: 'q_add', a20n: 'q_add', s5: 'q_sub', s10: 'q_sub', s20n: 'q_sub',
  n20: 'q_n20', mk10: 'q_mk10', a20c: 'q_a20c', s20b: 'q_think', mix20: 'q_calc', word20: 'q_word',
  shape: 'q_shape', n100: 'q_n100', pos: 'q_pos', tens: 'q_tens', pat: 'q_pat', clock: 'q_clock', solid: 'q_solid', add2: 'q_add2', tan: 'q_tanq', money: 'q_money', sub2: 'q_sub2', stat: 'q_stat' };
const qAudio = q => q.type === 'clockset' ? 'q_clockset' : q.type === 'pay' ? 'q_pay' : q.type === 'tan' ? 'q_tan' : q.sk === 'cmp' ? (q.title.includes('多') ? 'q_more' : 'q_less') : QA[q.sk];

function showMethod(id, then) {
  const M = METHODS[id]; let i = 0;
  const step = () => {
    if (i >= M.steps.length) { load(); S.seen[id] = true; save(); return then(); }
    const st = M.steps[i];
    stage().innerHTML = `<div class="pbar"><i style="width:${i / M.steps.length * 100}%"></i></div>
      <div class="card"><div class="q-title">📖 学方法：${M.name}</div>${st.v}<div class="demo-text">${st.t}</div>
      <button class="speaker" id="spk">🔊</button></div>
      <button class="btn" id="nx">${i < M.steps.length - 1 ? '下一步 ➡️' : '我学会了，开始练习 ✍️'}</button>`;
    document.getElementById('spk').onclick = () => say(st.a);
    setTimeout(() => say(st.a), 300);
    document.getElementById('nx').onclick = () => { i++; step(); };
  };
  step();
}

/* ============ 存储 ============ */
const KEY = 'math_kingdom_v1';
let S = null;
function load() { if (S) return S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!S) S = {};
  S.mastery = S.mastery || {}; S.wrongQ = S.wrongQ || []; S.stars = S.stars || 0; S.done = S.done || {}; S.seen = S.seen || {};
  S.lv = S.lv || {}; S.ck = S.ck || {};      // lv：正在练的关卡每题对错 {h:[[日期,1|0]]}；ck：过关后的抽查 {s:第几次, due}
  return S; }
// S.plan：现在学到哪一关，门户「今天的学习计划」直接用它，和这里的今日一课永远是同一关
function save() {
  S.plan = planInfo();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return ymd(d); };
// 正在学的关卡：按顺序第一个没过的；20 以内还没练稳时，跳过要等的计算关（held，见 facts.js）
function curSkillIdx() { load();
  const un = i => (S.mastery[SKILLS[i].id] || 0) < SKILLS[i].need, all = SKILLS.map((s, i) => i).filter(un);
  const go = all.filter(i => !held(SKILLS[i].id));
  return go.length ? go[0] : all.length ? all[0] : SKILLS.length - 1; }
const waiting = () => { const sk = SKILLS[curSkillIdx()]; return held(sk.id) && !isPass(sk.id); };      // 只剩要等的关卡：先做学过的内容
function planInfo() { const ci = curSkillIdx(), on = b20On();
  return { name: waiting() ? '学过的内容' : SKILLS[ci].name, flu: on, fn: FN(), build: ci >= SIDX('mk10') && !on }; }

/* ============ 过关规则 ============
 * mastery 够 need = 过关（和以前一样，以前过的关都算数）；没过关时 mastery 只当进度条用，不再靠累计题数过关。
 * 过关：练满 3 天、15 题，最近 15 题对 13 题（看过提示的不算对）
 * 跳关：第一天 6 题全对，第二天头 4 题也全对
 * 过关后第 2、7、21 天各抽查 2 题；练满 6 天还没过 = 卡住了，重看方法、换小一点的数 */
const addDay = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const CK = [2, 7, 21], WIN = 15, OKN = 13;
const lvOf = id => { const L = S.lv[id] = S.lv[id] || { h: [] }; L.h = L.h || []; return L; };
const lvDays = id => [...new Set(((S.lv[id] || {}).h || []).map(x => x[0]))].sort();
const isPass = id => (S.mastery[id] || 0) >= SMAP[id].need;
const isFresh = id => !lvDays(id).some(d => d !== today());               // 新关卡的第一天
const isStuck = id => !isPass(id) && lvDays(id).length >= 6 && S.lv[id].h.length >= 18;
function skipOK(id) { const h = S.lv[id].h, ds = lvDays(id); if (ds.length < 2) return false;
  const a = h.filter(x => x[0] === ds[0]), b = h.filter(x => x[0] === ds[1]);
  const n = light() ? [4, 3] : [6, 4];      // 练稳 20 以内的阶段每天题少一些
  return a.length >= n[0] && a.every(x => x[1]) && b.length >= n[1] && b.slice(0, n[1]).every(x => x[1]); }
function record(id, ok) {                                                  // 只记正在练的这一关
  const L = lvOf(id), sk = SMAP[id]; L.h.push([today(), ok ? 1 : 0]); L.h = L.h.slice(-60); L._u = Date.now();
  if (isPass(id)) return;
  const w = L.h.slice(-WIN), good = w.filter(x => x[1]).length, jump = skipOK(id);
  if (jump || (w.length >= WIN && lvDays(id).length >= 3 && good >= OKN)) {
    S.mastery[id] = sk.need; L.pass = today(); if (jump) L.jump = 1;
    S.ck[id] = { s: 0, due: addDay(CK[0]), _u: Date.now() }; }
  else S.mastery[id] = Math.max(Math.min(S.mastery[id] || 0, sk.need - 1), Math.min(sk.need - 1, Math.floor(sk.need * good / OKN)));
}
const jsonable = q => { try { const t = JSON.stringify(q); return !Object.values(q).some(v => typeof v === 'function') && t.length < 3000 ? JSON.parse(t) : null; } catch (e) { return null; } };
const ansOf = q => typeof q.ans === 'number' ? q.ans : 0;
const easyGen = sk => { const c = Array.from({ length: 4 }, () => sk.gen()); return c.sort((a, b) => ansOf(a) - ansOf(b))[0]; };

/* ============ 特效 ============ */
function sfx(ok) { try { const ctx = sfx._c || (sfx._c = new (window.AudioContext || window.webkitAudioContext)());
  (ok ? [[523, 0], [659, .12], [784, .24]] : [[300, 0], [240, .16]]).forEach(([f, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.connect(g); g.connect(ctx.destination);
    o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f; const t = ctx.currentTime + d;
    g.gain.setValueAtTime(ok ? .22 : .14, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.start(t); o.stop(t + .3); });
} catch (e) {} }
function coinBurst(anchor, n) { const dst = document.querySelector('.stars-chip'); if (!anchor || !dst) return;
  const s = anchor.getBoundingClientRect(), d = dst.getBoundingClientRect();
  for (let i = 0; i < (n || 3); i++) setTimeout(() => { sfx(true);
    const el = document.createElement('div'); el.className = 'coin-fly';
    const sx = s.left + s.width / 2 - 24 + (Math.random() * 70 - 35), sy = s.top + Math.min(s.height, 300) / 2 - 24;
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
    el.style.setProperty('--tx', (d.left + d.width / 2 - sx - 24) + 'px'); el.style.setProperty('--ty', (d.top + d.height / 2 - sy - 24) + 'px');
    document.body.appendChild(el);
    setTimeout(() => { el.remove(); dst.classList.remove('pop'); void dst.offsetWidth; dst.classList.add('pop'); }, 830);
  }, i * 170); }
function confetti() { const cols = ['#3FA25C', '#FF9F43', '#4D96FF', '#FF6B9D', '#FFD93D'];
  for (let i = 0; i < 30; i++) { const d = document.createElement('div');
    d.style.cssText = `position:fixed;top:-12px;left:${Math.random() * 100}vw;width:10px;height:10px;z-index:98;pointer-events:none;background:${cols[i % 5]};border-radius:${Math.random() > .5 ? '50%' : '2px'};transition:transform ${1.6 + Math.random()}s ease-in,opacity 2.2s;`;
    document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = `translateY(${100 + Math.random() * 15}vh) rotate(${Math.random() * 720}deg)`; d.style.opacity = '0'; });
    setTimeout(() => d.remove(), 2600); } }

/* ============ 界面 ============ */
const stage = () => document.getElementById('stage');
const N_PER_DAY = 8;   // 练习题数；加上热身和动手凑十，每天大约 10 分钟
let session = [], qIdx = 0, right = 0, lock = false, curQ = null, nav = 0;

function home() {
  load(); nav++;
  document.getElementById('stars').textContent = S.stars;
  const ci = curSkillIdx(), cur = SKILLS[ci], doneToday = S.done[today()];
  save();
  try { localStorage.setItem('plan_info_math', JSON.stringify(planInfo())); } catch (e) {}
  try { localStorage.setItem('plan_hint_math', `今日一课：${cur.name} · ${b20On() ? `口算 ${FN()} 题 + ` : '热身 + ' + (ci >= SIDX('mk10') ? '动手凑十 + ' : '')}${PRAC_N()} 道练习`); } catch (e) {}
  const flu = b20Card();
  const hero = doneToday
    ? `<div class="btn-hero" style="background:linear-gradient(135deg,#6FCB88,#A8E6B8);box-shadow:0 6px 0 #4CA866" id="hero">
        <div class="icon">🎉</div><div><div class="t">今天练完啦！</div><div class="d">还想玩？点我再来一轮</div></div></div>`
    : `<div class="btn-hero" id="hero"><div class="icon">▶️</div><div><div class="t">开始今日一课</div><div class="d">${waiting() ? '复习学过的内容' : `${cur.ic} ${cur.name}（${cur.sub}）`}· ${b20On() ? `口算 ${FN()} 题 + ` : '热身 + ' + (ci >= SIDX('mk10') ? '动手凑十 + ' : '')}${PRAC_N()} 道练习</div></div></div>`;
  const methods = SKILLS.filter((s, i) => s.method && i <= ci && (isPass(s.id) || !held(s.id)));
  const rows = st => SKILLS.map((sk, i) => {
    if (sk.st !== st) return '';
    const m = Math.min(S.mastery[sk.id] || 0, sk.need);
    const wait = m < sk.need && held(sk.id);
    return `<div class="skill-row${wait ? ' locked' : i === ci ? ' now' : i > ci ? ' locked' : ''}">
      <div class="ic">${m >= sk.need ? '✅' : sk.ic}</div><div class="nm">${sk.name}<small>${wait ? '先把 20 以内练稳' : sk.sub}</small></div>
      <div class="sbar"><i style="width:${(m / sk.need * 100).toFixed(0)}%"></i></div></div>`; }).join('');
  stage().innerHTML = `${hero}${flu}
    ${methods.length ? `<div class="card" style="padding:14px 18px"><div style="font-weight:800;margin-bottom:8px">📖 方法讲解（随时可以再看）</div>
      <div class="seg">${methods.map(s => `<button data-m="${s.method}">${s.ic} ${METHODS[s.method].name}</button>`).join('')}</div></div>` : ''}
    <div class="card"><div style="font-weight:800">🗺️ 闯关地图</div>
      <div class="sec">第一阶段 · 10 以内</div>${rows(1)}
      <div class="sec">第二阶段 · 20 以内（一年级重点）</div>${rows(2)}
      <div class="sec">第三阶段 · 100 以内与图形</div>${rows(3)}</div>
    <p class="muted" style="text-align:center">练熟一关自动开下一关 · 已经会的连着两天全对就能跳过去</p>
    <p style="text-align:center;margin-top:14px"><button class="hintbtn" id="parent" style="background:none;color:#A9B6AC">⚙️ 家长：调整进度</button></p>`;
  document.getElementById('hero').onclick = startSession;
  document.getElementById('parent').onclick = parentPanel;
  if (document.getElementById('fluGo')) document.getElementById('fluGo').onclick = () => fluency(home);
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => showMethod(b.dataset.m, home));
}

function fluReport() {
  const F = S.flu, E0 = Object.entries((F && F.err) || {}).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const box = b20On() ? `<div class="card" style="background:#F7FBF8;box-shadow:none;padding:14px"><div style="font-weight:800">20 以内加减稳不稳</div>
    <p class="muted">每类练 3 天以上、最近 20 题一次就对 18 题，才算练稳。四类都稳以前，整十数和两位数的加减先等着。</p>${b20Rows(true)}
    ${E0.length ? `<p class="muted" style="margin-top:8px">还在反复练的算式：<b style="color:#B14F00">${E0.map(e => e[0].replace(/([+−])/, ' $1 ')).join('　')}</b></p>` : ''}</div>` : '';
  if (!F || !(F.hist || []).length) return box;
  const h = F.hist.slice(-14), mx = Math.max(15, ...h.map(x => x.n));
  return box + `<div class="card" style="background:#F7FBF8;box-shadow:none;padding:14px"><div style="font-weight:800">⚡ 一分钟口算挑战（目标：稳定 15 题以上）</div>
    <p class="muted">最好 ${F.best} 题 · 最近 ${h.length} 次</p>
    <div class="fchart">${h.map(x => `<div title="${x.d}"><i style="height:${x.n / mx * 100}%"></i><b>${x.n}</b><small>${x.d.slice(5)}</small></div>`).join('')}</div>
</div>`;
}
function stuckNote() {
  const id = SKILLS[curSkillIdx()].id, L = S.lv[id], st = S.st || {}, c = st.c7;
  const a = isStuck(id) ? `<p style="background:#FFF1DE;border-radius:14px;padding:12px;margin-bottom:10px;font-weight:700">「${SMAP[id].name}」已经练了 ${lvDays(id).length} 天还没过关。最近 15 题对了 ${L.h.slice(-WIN).filter(x => x[1]).length} 题（要对 13 题）。可以陪孩子用小棒或豆子摆一摆，网站会重讲方法、换小一点的数。</p>` : '';
  return a + (c ? `<p class="muted" style="margin-bottom:10px">📈 过关 7 天后抽查：${c[0]} 题对 ${c[1]} 题（希望 85% 以上）</p>` : '');
}
function parentPanel() {
  load(); nav++;
  stage().innerHTML = `<div class="card"><div style="font-weight:900;font-size:1.1rem">⚙️ 调整进度</div>
    <p class="muted" style="margin:6px 0 10px">孩子已经会的关卡可以直接标记"已掌握"，练习会从下一关开始。已掌握的关卡仍会在练习中少量出现，用来巩固。</p>
    ${stuckNote()}${fluReport()}
    <button class="btn" id="skip10" style="margin-bottom:12px">✅ 已会 10 以内加减法 → 从"认识11~20"开始</button>
    <button class="btn" id="skip20" style="margin-bottom:12px">✅ 20 以内也学完了 → 从第三阶段开始</button>
    ${SKILLS.map(sk => { const ok = (S.mastery[sk.id] || 0) >= sk.need;
      return `<div class="skill-row"><div class="ic">${sk.ic}</div><div class="nm">${sk.name}<small>${sk.sub}</small></div>
        <div class="seg"><button data-id="${sk.id}" data-v="1" class="${ok ? 'on' : ''}">已掌握</button><button data-id="${sk.id}" data-v="0" class="${ok ? '' : 'on'}">练习中</button></div></div>`; }).join('')}
    <button class="btn ghost" id="back" style="margin-top:14px">返回</button></div>`;
  const setM = (id, v) => { S.mastery[id] = v ? SMAP[id].need : Math.min(S.mastery[id] || 0, SMAP[id].need - 1); if (!v) S.lv[id] = { h: [], _u: Date.now() }; if (id === 'mix20') setB20(v); };
  document.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { setM(b.dataset.id, b.dataset.v === '1'); save(); parentPanel(); });
  document.getElementById('skip20').onclick = () => { SKILLS.filter(s => s.st < 3).forEach(s => setM(s.id, true)); save(); home(); };
  document.getElementById('skip10').onclick = () => { SKILLS.filter(s => s.st === 1).forEach(s => setM(s.id, true)); save(); home(); };
  document.getElementById('back').onclick = home;
}

let daySkill = '', sessSkill = '';
/* 8 道练习：错题最多 3 道（隔天考原题，隔周考同类题）→ 过关抽查 2 道（没有就从学过的关卡里随机）→ 其余是正在练的关卡（新关卡第一天保证 6 道） */
function buildSession() {
  load();
  const t = today(), ci = curSkillIdx(), cur = SKILLS[ci], fresh = isFresh(cur.id) && !isPass(cur.id), stuck = isStuck(cur.id), qs = [], lt = light(), N = PRAC_N();
  const due = S.wrongQ.filter(w => w.due <= t && SMAP[w.sk]).slice(0, lt ? 1 : fresh ? 2 : 3);
  due.forEach(w => { const q = w.q && !w.wk ? JSON.parse(JSON.stringify(w.q)) : SMAP[w.sk].gen(); if (!q.rows && Array.isArray(q.opts)) q.opts = shuffle(q.opts); q._w = w; q.sk = w.sk; qs.push(q); });
  const extra = lt ? (fresh ? 0 : 1) : fresh ? Math.max(0, 2 - due.length) : 2;
  const ck = Object.keys(S.ck).filter(id => SMAP[id] && S.ck[id].due && S.ck[id].due <= t).sort((a, b) => S.ck[a].due < S.ck[b].due ? -1 : 1)[0];
  const mastered = (waiting() ? SKILLS : SKILLS.slice(0, ci)).filter(s => isPass(s.id)), near = mastered.filter(s => s.st === cur.st);
  for (let i = 0; i < extra; i++) {
    if (ck) { qs.push({ ...SMAP[ck].gen(), sk: ck, _ck: ck }); continue; }
    const pool = near.length && Math.random() < .7 ? near : mastered; qs.push((pool.length ? pick(pool) : cur).gen());
  }
  if (waiting()) { const P = mastered.filter(s => s.st === 3 || s.id === 'word20'); while (qs.length < N) { const g = pick(P.length ? P : mastered); qs.push({ ...g.gen(), sk: g.id }); } }
  while (qs.length < N) qs.push({ ...(stuck ? easyGen(cur) : cur.gen()), sk: cur.id, _cur: 1 });
  return shuffle(qs);
}
// 今日一课 = 凑十热身 + 动手凑十 + 练习；学到「口算小达人」以后 = 20 以内口算 + 练习
const SIDX = id => SKILLS.findIndex(s => s.id === id);
const FLU_FROM = () => SIDX('mix20');   // 学到"口算小达人"开始，每天先做 20 以内口算（代替热身，见 facts.js）
function buildDay() {
  const ci = curSkillIdx(), warm = [], build = [];
  if (b20On()) return buildSession().map(q => ({ ...q, stage: '练习' }));
  for (let i = 0; i < 4; i++) warm.push({ ...(ci >= SIDX('n20') ? genMk10() : genComp(ci >= SIDX('d10') ? 10 : 5)), stage: '热身' });
  if (ci >= SIDX('mk10')) {
    const n = ci <= SIDX('a20c') ? 3 : 2;
    for (let i = 0; i < n; i++) { const a = pick([9, 9, 8, 8, 7, 6]), b = rnd(Math.max(2, 11 - a), 9); build.push({ type: 'build', sk: 'build', a, b, stage: '动手凑十' }); }
  }
  return warm.concat(build, buildSession().map(q => ({ ...q, stage: '练习' })));
}
function startSession() {
  const cur = SKILLS[curSkillIdx()];
  daySkill = planInfo().name; sessSkill = waiting() ? '' : cur.id;
  const stuckDay = isStuck(cur.id) && lvDays(cur.id).length % 3 === 0 && !lvDays(cur.id).includes(today());   // 卡住了：每练 3 天重看一次方法
  const go = () => { session = buildDay(); qIdx = 0; right = 0; renderQ(); };
  const lesson = () => { if (cur.method && (stuckDay || (!load().seen[cur.method] && !isFresh(cur.id)))) showMethod(cur.method, go); else go(); };   // 新关卡第一天先试做，做错两题马上讲方法
  if (b20On() && !factsDone()) practice(startSession); else lesson();      // 口算练完再算一次今天学哪一关（可能刚好练稳了）
}

const STAGE_AUDIO = { '热身': 'd_warm', '动手凑十': 'b_intro', '练习': 'd_practice' };
function renderQ() {
  lock = false;
  if (qIdx >= session.length) return sessionDone();
  curQ = session[qIdx];
  const prev = session[qIdx - 1], newStage = !prev || prev.stage !== curQ.stage;
  if (curQ.type === 'build') return renderBuild(newStage);
  if (curQ.type === 'clockset' || curQ.type === 'pay' || curQ.type === 'tan') { setTimeout(() => say(qAudio(curQ)), 250); return curQ.type === 'clockset' ? renderClockSet() : curQ.type === 'pay' ? renderPay() : renderTan(); }
  const my = nav, prompt = () => { if (my === nav && qAudio(curQ)) say(qAudio(curQ)); };
  setTimeout(() => { if (newStage && STAGE_AUDIO[curQ.stage]) say(STAGE_AUDIO[curQ.stage], () => setTimeout(prompt, 200)); else prompt(); }, 250);
  const isRows = !!curQ.rows;
  stage().innerHTML = `<div class="pbar"><i style="width:${qIdx / session.length * 100}%"></i></div>
    <div class="card"><div class="stage-tag">${curQ.stage || ''} · ${session.filter(q => q.stage === curQ.stage).indexOf(curQ) + 1} / ${session.filter(q => q.stage === curQ.stage).length}</div><div class="q-title">${curQ.title}</div>${curQ.visual}
      <div class="opt-grid${isRows ? ' rows' : ''}">${curQ.opts.map((o, i) => `<div class="opt${isRows ? ' row-opt' : ''}" data-i="${i}" style="${curQ.small ? 'font-size:1.6rem' : ''}">${o}</div>`).join('')}</div>
      ${curQ.hint ? `<button class="hintbtn" id="hb">💡 提示</button><div id="hbox"></div>` : ''}
      <div class="fb" id="fb"></div></div>`;
  document.querySelectorAll('.opt').forEach(el => el.onclick = () => pickOpt(el, +el.dataset.i));
  if (curQ.hint) document.getElementById('hb').onclick = () => { document.getElementById('hbox').innerHTML = `<div class="hintbox">${curQ.hint}</div>`; curQ.usedHint = true; };
}
// 一道题做完（第一次就对、没看提示才算对）：记到关卡、抽查或错题上
function settle(ok) {
  if (curQ._done) return; curQ._done = true;
  if (curQ._cur) record(curQ.sk, ok);
  if (curQ._ck) (S.ckDay = S.ckDay && S.ckDay.d === today() && S.ckDay.id === curQ._ck ? S.ckDay : { d: today(), id: curQ._ck, r: [] }).r.push(ok ? 1 : 0);
  if (curQ._w) { const w = S.wrongQ.find(x => x.sk === curQ._w.sk && x.due === curQ._w.due && !!x.wk === !!curQ._w.wk && JSON.stringify(x.q) === JSON.stringify(curQ._w.q));
    if (w) { if (!ok) { w.due = tomorrow(); delete w.wk; } else if (w.wk) S.wrongQ = S.wrongQ.filter(x => x !== w); else { w.wk = 1; w.due = addDay(7); delete w.q; } } }
}
// 第一次答错：记下原题，明天再考（错题本身又错了就不重复记，settle 里会把它推到明天）
function markWrong() {
  if (curQ.marked) return; const q = jsonable(curQ); curQ.marked = true;
  if (SMAP[curQ.sk] && !curQ._w) { if (q) ['_cur', '_ck', '_w', '_done', 'stage', 'usedHint', 'marked'].forEach(k => delete q[k]);
    S.wrongQ.push(q ? { sk: curQ.sk, due: tomorrow(), q } : { sk: curQ.sk, due: tomorrow() }); S.wrongQ = S.wrongQ.slice(-30); }
  save();
}
// 抽查两题都对 → 排下一次（2 → 7 → 21 天）；有错 → 两天后再查，错题会自己回来，不退关
function settleCheck() {
  const c = S.ckDay; if (!c || c.done || c.d !== today()) return; c.done = 1;
  const k = S.ck[c.id]; if (!k) return; const all = c.r.every(x => x);
  S.st = S.st || {}; const key = 'c' + CK[Math.min(k.s, 2)], a = S.st[key] || [0, 0]; S.st[key] = [a[0] + c.r.length, a[1] + c.r.filter(x => x).length];
  if (all) k.s++; k.due = k.s > 2 ? '' : addDay(all ? CK[k.s] : 2); k._u = Date.now();
}
function pickOpt(el, i) {
  if (lock) return;
  const ok = curQ.rows ? i === curQ.ans : curQ.opts[i] === curQ.ans;
  if (ok) {
    lock = true; el.classList.add('right'); sfx(true); right++;
    load(); settle(!curQ.marked && !curQ.usedHint); save();
    document.getElementById('fb').innerHTML = `<span style="color:var(--green-d)">${curQ.marked ? '改对啦！👍' : '答对啦！🎉'}</span>`;
    qIdx++; const my = nav, m = (SMAP[sessSkill] || {}).method, bad = session.filter(q => q._cur && q.marked).length;
    setTimeout(() => { if (my !== nav) return; if (bad >= 2 && m && !load().seen[m]) showMethod(m, renderQ); else renderQ(); }, 900);
  } else {
    el.classList.add('wrong'); sfx(false); load();
    markWrong();
    document.getElementById('fb').innerHTML = `<span style="color:var(--red)">再想想～${curQ.hint ? '可以点"提示"看看方法' : '数一数再点'} 👆</span>`;
    if (curQ.hint && !curQ.usedHint) { const hb = document.getElementById('hbox'); if (hb) hb.innerHTML = `<div class="hintbox">${curQ.hint}</div>`; curQ.usedHint = true; }
    setTimeout(() => el.classList.remove('wrong'), 500);
  }
}
// 动手凑十：点蓝色圆点，一个一个放进十格框；填满 10 个后，再算"10 + 剩下的"
function renderBuild(newStage) {
  const { a, b } = curQ, need = 10 - a; let moved = 0;
  const draw = () => {
    const cells = []; for (let i = 0; i < 10; i++) cells.push(i < a ? 'f' : i < a + moved ? 'b hl' : '');
    const full = moved >= need, rest = b - moved;
    stage().innerHTML = `<div class="pbar"><i style="width:${qIdx / session.length * 100}%"></i></div>
      <div class="card"><div class="stage-tag">动手凑十 · ${session.filter(q => q.type === 'build').indexOf(curQ) + 1} / ${session.filter(q => q.type === 'build').length}</div>
        <div class="q-title">${a} + ${b} = ?<br><span style="font-size:1rem;color:#7C8B7F">${full ? `凑成 10 啦！还剩 ${rest} 个，一共是几？` : `点蓝色圆点，放进框里，还差 ${need - moved} 个凑满 10`}</span></div>
        <div class="q-visual tfw">${tf(cells)}<span class="dots tap">${'<i></i>'.repeat(rest)}</span></div>
        ${full ? formula(`10 + ${rest} = ?`) + `<div class="opt-grid">${curQ.opts.map((o, i) => `<div class="opt" data-i="${i}">${o}</div>`).join('')}</div>` : ''}
        <div class="fb" id="fb"></div></div>`;
    document.querySelectorAll('.dots.tap i').forEach(el => el.onclick = () => {
      if (moved >= need) return; moved++; sfxTick(); draw();
      if (moved >= need) say('b_full');
    });
    document.querySelectorAll('.opt').forEach(el => el.onclick = () => pickOpt(el, +el.dataset.i));
  };
  curQ.opts = curQ.opts || numOpts(a + b, 20); curQ.ans = a + b;
  draw(); if (newStage) setTimeout(() => say('b_intro'), 250);
}
function sfxTick() { try { const ctx = sfx._c || (sfx._c = new (window.AudioContext || window.webkitAudioContext)()); const o = ctx.createOscillator(), g = ctx.createGain();
  o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .12); o.start(); o.stop(ctx.currentTime + .12); } catch (e) {} }
function sessionDone() {
  if (window.StudyPlan) StudyPlan.cheer();
  load(); let starMsg = '';
  settleCheck();
  const up = sessSkill && isPass(sessSkill) && (S.lv[sessSkill] || {}).pass === today() && !S.lv[sessSkill].told; if (up) S.lv[sessSkill].told = 1;
  if (!S.done[today()]) { S.done[today()] = true; S.last = { d: today(), name: daySkill }; S.stars++; starMsg = '得到一颗星星！'; }
  save(); document.getElementById('stars').textContent = S.stars;
  coinBurst(stage(), 3); confetti();
  const pct = Math.round(right / session.length * 100);
  stage().innerHTML = `<div class="card celebrate"><div class="big">${pct >= 90 ? '🏆' : '💪'}</div>
    <h2>${up ? `「${SMAP[sessSkill].name}」过关啦！` : '今日一课完成！'}${starMsg}</h2><p>${pct >= 90 ? '你是数学小天才！' : '做错的题明天会再考你哦'}</p>
    <button class="btn" id="again">再来一轮 🔁</button><button class="btn ghost" id="toHome">回到王国 🏰</button></div>`;
  document.getElementById('again').onclick = startSession; document.getElementById('toHome').onclick = home;
}
Object.assign(METHODS, methods3());
home();

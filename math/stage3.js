/* 数学王国 · 第三阶段：100 以内与图形（对标一年级下册）
 * 每天：口算一分钟挑战（20 以内加减，自己输入答案）→ 今日一课
 * 本文件在 app.js 之前加载，只定义函数；用到的 rnd / pick / shuffle / vis / formula / load / save / say 等都在 app.js 里 */

/* ============ 通用小工具 ============ */
const COLORS = ['#FF6B6B', '#4D96FF', '#FFB020', '#3FA25C', '#A06CD5', '#FF8FB1'];
const tensOpts = (ans, max) => { const s = new Set([ans]); let g = 0;
  while (s.size < 4 && g++ < 50) { const v = ans + pick([-20, -10, 10, 20, 1, -1]); if (v >= 0 && v <= (max || 100)) s.add(v); }
  return shuffle([...s]); };
const strOpts = (ans, pool) => shuffle([ans].concat(shuffle([...new Set(pool)].filter(x => x !== ans)).slice(0, 3)));
const big = h => `<div class="q-visual" style="font-size:3.4rem;letter-spacing:2px">${h}</div>`;

/* 平面图形 SVG */
function shapeSVG(kind, color, sz, rot) {
  sz = sz || 64; const c = color || pick(COLORS), r = rot || 0, h = sz / 2;
  let body = '';
  if (kind === '圆') body = `<circle cx="${h}" cy="${h}" r="${h - 4}" fill="${c}"/>`;
  else if (kind === '正方形') body = `<rect x="${sz * .14}" y="${sz * .14}" width="${sz * .72}" height="${sz * .72}" fill="${c}"/>`;
  else if (kind === '长方形') body = `<rect x="2" y="${sz * .27}" width="${sz - 4}" height="${sz * .46}" fill="${c}"/>`;
  else body = `<polygon points="${h},4 ${sz - 4},${sz - 6} 4,${sz - 6}" fill="${c}"/>`;
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" style="vertical-align:middle"><g transform="rotate(${r} ${h} ${h})">${body}</g></svg>`;
}
const SHAPES = ['圆', '正方形', '长方形', '三角形'];

/* 小棒：一捆 = 10 根，单根 = 1 */
const bundle = () => `<span class="bdl">${'<i></i>'.repeat(10)}</span>`;
const stick = () => `<span class="stk"></span>`;
const sticks = n => `<div class="q-visual sticks">${bundle().repeat(Math.floor(n / 10))}${stick().repeat(n % 10)}</div>`;

/* 钟面 */
function clockSVG(h, m, sz) {
  sz = sz || 180; const c = sz / 2, R = c - 6;
  let nums = ''; for (let i = 1; i <= 12; i++) { const a = i * 30 * Math.PI / 180; nums += `<text x="${c + Math.sin(a) * (R - 18)}" y="${c - Math.cos(a) * (R - 18) + 6}" text-anchor="middle" font-size="${sz / 11}" font-weight="800" fill="#2B3A2E">${i}</text>`; }
  let ticks = ''; for (let i = 0; i < 60; i++) { const a = i * 6 * Math.PI / 180, l = i % 5 ? 4 : 8;
    ticks += `<line x1="${c + Math.sin(a) * R}" y1="${c - Math.cos(a) * R}" x2="${c + Math.sin(a) * (R - l)}" y2="${c - Math.cos(a) * (R - l)}" stroke="#7C8B7F" stroke-width="${i % 5 ? 1 : 2}"/>`; }
  const ha = ((h % 12) + m / 60) * 30, ma = m * 6;
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}"><circle cx="${c}" cy="${c}" r="${R}" fill="#fff" stroke="#3FA25C" stroke-width="5"/>${ticks}${nums}
    <line x1="${c}" y1="${c}" x2="${c}" y2="${c - R * .5}" stroke="#2B3A2E" stroke-width="7" stroke-linecap="round" transform="rotate(${ha} ${c} ${c})"/>
    <line x1="${c}" y1="${c}" x2="${c}" y2="${c - R * .78}" stroke="#FF6B6B" stroke-width="4" stroke-linecap="round" transform="rotate(${ma} ${c} ${c})"/>
    <circle cx="${c}" cy="${c}" r="6" fill="#2B3A2E"/></svg>`;
}
const tName = (h, m) => `${h} 时${m ? '半' : ''}`;

/* 人民币（以“角”为单位计算） */
const MONEY = { 1: ['1角', 'coin s'], 5: ['5角', 'coin g'], 10: ['1元', 'coin'], 50: ['5元', 'note n5'], 100: ['10元', 'note n10'] };
const coin = v => `<span class="${MONEY[v][1]}">${MONEY[v][0]}</span>`;
const yuan = j => j >= 10 ? `${Math.floor(j / 10)}元${j % 10 ? (j % 10) + '角' : ''}` : `${j}角`;

/* ============ 第三阶段关卡 ============ */
function genShape() {
  const v = rnd(0, 3);
  if (v === 0) { const k = pick(SHAPES), svgs = shuffle(SHAPES).map(s => [s, shapeSVG(s, pick(COLORS), 64, s === '三角形' ? pick([0, 0, 180, 90]) : 0)]);
    return { sk: 'shape', title: `哪个是<b style="color:#E8620C">${k}</b>？`, visual: '', opts: svgs.map(x => x[1]), ans: svgs.find(x => x[0] === k)[1] }; }
  if (v === 1) { const k = pick(SHAPES);
    return { sk: 'shape', title: '这是什么图形？', visual: `<div class="q-visual">${shapeSVG(k, pick(COLORS), 120, k === '三角形' || k === '正方形' ? pick([0, 15, 45, 180]) : 0)}</div>`, opts: shuffle(SHAPES.slice()), ans: k, small: true }; }
  if (v === 2) { const [e, k] = pick([['⚽', '圆'], ['🕐', '圆'], ['🍪', '圆'], ['🪙', '圆'], ['🪟', '正方形'], ['🧇', '正方形'], ['🚪', '长方形'], ['📱', '长方形'], ['🍫', '长方形'], ['🍕', '三角形'], ['⛺', '三角形'], ['📐', '三角形']]);
    return { sk: 'shape', title: '这个东西的样子像什么图形？', visual: big(e), opts: shuffle(SHAPES.slice()), ans: k, small: true }; }
  const k = pick(SHAPES), n = rnd(2, 5), others = rnd(3, 5), list = [];
  for (let i = 0; i < n; i++) list.push(k);
  for (let i = 0; i < others; i++) list.push(pick(SHAPES.filter(s => s !== k)));
  return { sk: 'shape', title: `数一数，有几个${k}？`, visual: `<div class="q-visual" style="letter-spacing:0">${shuffle(list).map(s => shapeSVG(s, pick(COLORS), 46, s === '三角形' ? pick([0, 180]) : 0)).join(' ')}</div>`, opts: numOpts(n, 9), ans: n };
}

function genN100() {
  const v = rnd(0, 6), n = rnd(21, 99), t = Math.floor(n / 10), u = n % 10;
  if (v === 0) return { sk: 'n100', title: '一捆是 10 根，一共有多少根小棒？', visual: sticks(n), opts: numOpts(n, 100), ans: n };
  if (v === 1) { const ten = Math.random() < .5; return { sk: 'n100', title: `${n} 里面有几个${ten ? '十' : '一'}？`, visual: sticks(n), opts: numOpts(ten ? t : u, 9), ans: ten ? t : u }; }
  if (v === 2) { const c = [...new Set([n, u * 10 + t, n > 89 ? n - 10 : n + 10, t + u, n + 1, n - 1].filter(x => x > 0 && x < 100))].slice(0, 4);
    return { sk: 'n100', title: `${t} 个十和 ${u} 个一合起来是多少？`, visual: '', opts: shuffle(c), ans: n }; }
  if (v === 3) { let m = Math.random() < .2 ? n : rnd(21, 99); if (Math.random() < .4 && m !== n) m = Math.floor(m / 10) === t ? m : t * 10 + rnd(0, 9);
    const a = n > m ? '>' : n < m ? '<' : '=';
    return { sk: 'n100', title: '在 ○ 里填 >、< 还是 =？', visual: formula(`${n} ○ ${m}`), opts: ['>', '<', '='], ans: a }; }
  if (v === 4) { const after = Math.random() < .5, k = rnd(21, 98); return { sk: 'n100', title: `${k} ${after ? '后面' : '前面'}的一个数是几？`, visual: formula(after ? `${k}，?` : `?，${k}`), opts: numOpts(after ? k + 1 : k - 1, 100), ans: after ? k + 1 : k - 1 }; }
  if (v === 5) { const col = Math.random() < .5, s = col ? rnd(1, 9) + 10 * rnd(0, 4) : rnd(1, 5) * 10 + rnd(1, 3), step = col ? 10 : 1, miss = rnd(1, 3);
    const seq = [0, 1, 2, 3, 4].map(i => s + i * step);
    return { sk: 'n100', title: `百数表里少了一个数，是几？${col ? '（往下一格多 10）' : ''}`, visual: `<div class="hgrid${col ? ' col' : ''}">${seq.map((x, i) => `<b class="${i === miss ? 'm' : ''}">${i === miss ? '?' : x}</b>`).join('')}</div>`, opts: col ? tensOpts(seq[miss]) : numOpts(seq[miss], 100), ans: seq[miss] }; }
  const k = rnd(2, 8); return { sk: 'n100', title: '十个十个地数，接下来是几？', visual: formula(`${(k - 2) * 10 || ''}${k > 2 ? '，' : ''}${(k - 1) * 10}，${k * 10}，?`), opts: tensOpts(k * 10 + 10), ans: k * 10 + 10 };
}

const POS_E = ['🐱', '🐶', '🐰', '🐸', '🐥', '🐼', '🦊', '🐷', '🐯', '🐨', '🐵', '🐮'];
function genPos() {
  const v = rnd(0, 2);
  if (v < 2) {   // 3×3 小格子：上下左右
    const g = shuffle(POS_E).slice(0, 9); let r, c, dir, ans;
    for (let k = 0; k < 30; k++) { r = rnd(0, 2); c = rnd(0, 2); dir = v === 0 ? pick(['上', '下']) : pick(['左', '右']);
      const rr = r + (dir === '上' ? -1 : dir === '下' ? 1 : 0), cc = c + (dir === '左' ? -1 : dir === '右' ? 1 : 0);
      if (rr >= 0 && rr < 3 && cc >= 0 && cc < 3) { ans = g[rr * 3 + cc]; break; } }
    const opts = strOpts(ans, g.filter(x => x !== g[r * 3 + c]));
    return { sk: 'pos', title: `${g[r * 3 + c]} 的<b style="color:#E8620C">${dir}边</b>是谁？`, visual: `<div class="shelf">${g.map(x => `<span>${x}</span>`).join('')}</div>`, opts, ans, small: true };
  }
  const q = shuffle(POS_E).slice(0, 5), fromL = Math.random() < .5, k = rnd(1, 5), ask = Math.random() < .5;
  const who = fromL ? q[k - 1] : q[5 - k];
  return ask ? { sk: 'pos', title: `${fromL ? '从左往右' : '从右往左'}数，第 ${k} 个是谁？`, visual: `<div class="queue">${q.map(x => `<span>${x}</span>`).join('')}</div>`, opts: strOpts(who, q), ans: who, small: true }
             : { sk: 'pos', title: `${fromL ? '从左往右' : '从右往左'}数，${who} 排第几？`, visual: `<div class="queue">${q.map(x => `<span>${x}</span>`).join('')}</div>`, opts: numOpts(k, 5), ans: k };
}

function genTens() {
  const v = rnd(0, 3);
  if (v === 0) { const a = rnd(1, 8), b = rnd(1, 9 - a); return { sk: 'tens', title: '一捆是 10 根，合起来是多少？', visual: `<div class="q-visual sticks">${bundle().repeat(a)}<b class="plus">+</b>${bundle().repeat(b)}</div>` + formula(`${a * 10} + ${b * 10} = ?`), opts: tensOpts((a + b) * 10), ans: (a + b) * 10, hint: `${a} 个十加 ${b} 个十是 ${a + b} 个十，<br>就是 <b>?</b>` }; }
  if (v === 1) { const a = rnd(3, 10), b = rnd(1, a - 1); return { sk: 'tens', title: '算一算', visual: formula(`${a * 10} − ${b * 10} = ?`), opts: tensOpts((a - b) * 10), ans: (a - b) * 10, hint: `${a} 个十减 ${b} 个十是 ${a - b} 个十，<br>就是 <b>?</b>` }; }
  if (v === 2) { const a = rnd(1, 9), b = rnd(1, 9), w = rnd(0, 2);
    const f = w === 0 ? [`${a * 10} + ${b} = ?`, a * 10 + b] : w === 1 ? [`${a * 10 + b} − ${b} = ?`, a * 10] : [`${a * 10 + b} − ${a * 10} = ?`, b];
    return { sk: 'tens', title: '算一算', visual: sticks(w === 0 ? a * 10 + b : a * 10 + b) + formula(f[0]), opts: numOpts(f[1], 100), ans: f[1], hint: `${a * 10 + b} 是 ${a} 个十和 ${b} 个一` }; }
  const a = rnd(1, 6), b = rnd(1, 9 - a); return { sk: 'tens', title: `${a} 个十加 ${b} 个十是几个十？`, visual: '', opts: numOpts(a + b, 9), ans: a + b };
}

function genPat() {
  const v = rnd(0, 4);
  if (v <= 2) {
    const [A, B, Cc] = shuffle(['🍎', '🍌', '🍇', '⭐', '🌙', '❤️', '🔺', '🔵', '🟩', '🐱', '🐶']).slice(0, 3);
    const unit = pick([[A, B], [A, A, B], [A, B, B], [A, B, Cc]]), seq = [];
    while (seq.length < 7) seq.push(unit[seq.length % unit.length]);
    const ans = unit[7 % unit.length], miss = Math.random() < .3 ? rnd(1, 5) : -1;
    if (miss >= 0) { const a2 = seq[miss]; return { sk: 'pat', title: '找规律，? 里应该是什么？', visual: `<div class="q-visual pat">${seq.map((x, i) => i === miss ? '<b class="qm">?</b>' : x).join(' ')}</div>`, opts: strOpts(a2, [A, B, Cc, pick(['🍓', '☀️', '🐰'])]), ans: a2, small: true }; }
    return { sk: 'pat', title: '找规律，下一个是什么？', visual: `<div class="q-visual pat">${seq.join(' ')} <b class="qm">?</b></div>`, opts: strOpts(ans, [A, B, Cc, pick(['🍓', '☀️', '🐰'])]), ans, small: true };
  }
  if (v === 3) { const step = pick([1, 2, 2, 5, 10, -1, -2]), s = step < 0 ? rnd(12, 20) : rnd(1, step === 10 ? 10 : 20), seq = [0, 1, 2, 3].map(i => s + i * step), ans = s + 4 * step;
    return { sk: 'pat', title: '数字找规律，下一个是几？', visual: formula(seq.join('，') + '，?'), opts: numOpts(ans, 100), ans, hint: `每次${step > 0 ? '多' : '少'} ${Math.abs(step)}` }; }
  const cs = shuffle(COLORS).slice(0, 2), unit = pick([[0, 1], [0, 0, 1], [0, 1, 1]]), seq = []; while (seq.length < 6) seq.push(unit[seq.length % unit.length]);
  const dot = c => `<svg width="34" height="34"><circle cx="17" cy="17" r="15" fill="${c}"/></svg>`, ans = dot(cs[unit[6 % unit.length]]);
  return { sk: 'pat', title: '颜色找规律，下一个是什么颜色？', visual: `<div class="q-visual pat">${seq.map(i => dot(cs[i])).join('')} <b class="qm">?</b></div>`, opts: [dot(cs[0]), dot(cs[1])], ans };
}

function genClock() {
  const v = rnd(0, 3), h = rnd(1, 12), m = pick([0, 0, 30]);
  if (v === 0) { const pool = [tName(h, m), tName(h, m ? 0 : 30), tName(h % 12 + 1, m), tName(h === 1 ? 12 : h - 1, 30), m === 0 ? tName(12, 0) : tName(6, 0)];
    return { sk: 'clock', title: '钟面上是几时？', visual: `<div class="q-visual">${clockSVG(h, m)}</div>`, opts: strOpts(tName(h, m), [...new Set(pool)]), ans: tName(h, m), small: true }; }
  if (v === 1) return { sk: 'clock', type: 'clockset', title: `拨一拨：把钟拨到 <b style="color:#E8620C">${tName(h, m)}</b>`, th: h, tm: m };
  if (v === 2) { const opts = strOpts(tName(h, 0), [tName(12, 0), tName(h % 12 + 1, 0), tName(6, 0), tName(h, 30)]);
    return { sk: 'clock', title: `分针指着 12，时针指着 ${h}，是几时？`, visual: '', opts, ans: tName(h, 0), small: true }; }
  const k = rnd(1, 3), h2 = (h + k - 1) % 12 + 1;
  return { sk: 'clock', title: `现在是 ${h} 时，再过 ${k} 小时是几时？`, visual: `<div class="q-visual">${clockSVG(h, 0, 140)}</div>`, opts: strOpts(tName(h2, 0), [tName(h, 0), tName((h + k) % 12 + 1, 0), tName(h === 1 ? 12 : h - 1, 0), tName(h2, 30)]), ans: tName(h2, 0), small: true };
}

const SOLIDS = { 球: ['⚽', '🏀', '🏐', '🌍', '🎱', '🔮'], 正方体: ['🧊', '🎲', '🎁'], 长方体: ['🧱', '📦', '🍫', '📕'], 圆柱: ['🥫', '🔋', '🪵', '🥁'] };
const SN = Object.keys(SOLIDS);
function genSolid() {
  const v = rnd(0, 3);
  if (v === 0) { const k = pick(SN); return { sk: 'solid', title: '它的形状是什么立体图形？', visual: big(pick(SOLIDS[k])), opts: shuffle(SN.slice()), ans: k, small: true }; }
  if (v === 1) { const k = pick(SN), opts = shuffle(SN.map(s => pick(SOLIDS[s]))), ans = opts.find(e => SOLIDS[k].includes(e));
    return { sk: 'solid', title: `哪个是<b style="color:#E8620C">${k}</b>？`, visual: '', opts, ans, small: true }; }
  const F = [['哪种立体图形最容易向各个方向滚动？', '球', SN], ['正方体的每个面都是什么形状？', '正方形', SHAPES], ['正方体有几个面？', '6', ['4', '5', '6', '8']], ['圆柱上下两个面是什么形状？', '圆', SHAPES],
             ['哪种立体图形可以立着放，也可以躺着滚？', '圆柱', SN], ['长方体有几个面？', '6', ['3', '4', '6', '8']]];
  const [t, a, pool] = pick(F); return { sk: 'solid', title: t, visual: '', opts: shuffle(pool.slice()), ans: a, small: true };
}

// 两位数加一位数：先不进位，再进位（凑整十）
function genAdd2() {
  const carry = Math.random() < Math.min(.8, .3 + (load().mastery.add2 || 0) / 30), t = rnd(1, 8);
  if (!carry) { const u = rnd(0, 8), b = rnd(1, 9 - u), a = t * 10 + u;
    return { sk: 'add2', title: '算一算', visual: (Math.random() < .5 ? sticks(a) : '') + formula(`${a} + ${b} = ?`), opts: numOpts(a + b, 100), ans: a + b, hint: `个位 ${u} + ${b} = ${u + b}，十位还是 ${t}` }; }
  const u = rnd(2, 9), b = rnd(10 - u, 9), a = t * 10 + u, need = 10 - u, rest = b - need, s = rnd(0, 3), T = (t + 1) * 10;
  const hint = `凑整十：${a} + ${need} = ${T}<br>把 ${b} 分成 ${need} 和 ${rest}<br>${T} + ${rest} = <b>?</b>`;
  if (s === 0) return { sk: 'add2', title: `${a} + ${b}：${a} 再加几就是 ${T}？`, visual: formula(`${a} + ? = ${T}`), opts: numOpts(need, 9), ans: need, hint };
  if (s === 1) return { sk: 'add2', title: `${a} + ${b}：凑成 ${T} 以后，还要再加几？`, visual: `<div class="q-visual tfw"><span class="split">${b}<span class="v">↙ ↘</span>${need}　?</span></div>`, opts: numOpts(rest, 9), ans: rest, hint };
  return { sk: 'add2', title: '算一算', visual: formula(`${a} + ${b} = ?`), opts: numOpts(a + b, 100), ans: a + b, hint };
}
// 两位数减一位数：先不退位，再退位（拆成 几十 和 十几）
function genSub2() {
  const borrow = Math.random() < Math.min(.8, .3 + (load().mastery.sub2 || 0) / 30), t = rnd(2, 9);
  if (!borrow) { const u = rnd(1, 9), b = rnd(1, u), a = t * 10 + u;
    return { sk: 'sub2', title: '算一算', visual: (Math.random() < .5 ? sticks(a) : '') + formula(`${a} − ${b} = ?`), opts: numOpts(a - b, 100), ans: a - b, hint: `个位 ${u} − ${b} = ${u - b}，十位还是 ${t}` }; }
  const u = rnd(0, 8), b = rnd(u + 1, 9), a = t * 10 + u, T = (t - 1) * 10, teen = 10 + u, s = rnd(0, 3);
  const hint = `把 ${a} 分成 ${T} 和 ${teen}<br>${teen} − ${b} = ${teen - b}<br>${T} + ${teen - b} = <b>?</b>`;
  if (s === 0) return { sk: 'sub2', title: `${a} − ${b}：个位不够减，把 ${a} 分成 ${T} 和几？`, visual: `<div class="q-visual tfw"><span class="split">${a}<span class="v">↙ ↘</span>${T}　?</span></div>`, opts: numOpts(teen, 19), ans: teen, hint };
  if (s === 1) return { sk: 'sub2', title: `先算 ${teen} − ${b}`, visual: formula(`${teen} − ${b} = ?`), opts: numOpts(teen - b, 10), ans: teen - b, hint };
  return { sk: 'sub2', title: '算一算', visual: formula(`${a} − ${b} = ?`), opts: numOpts(a - b, 100), ans: a - b, hint };
}

/* 七巧板：先点一块，再点它在图上的位置（形状和方向都要对上） */
const TP = { A: [[0, 0], [8, 0], [4, 4]], B: [[0, 0], [4, 4], [0, 8]], M: [[8, 4], [8, 8], [4, 8]], S1: [[8, 0], [8, 4], [6, 2]], Q: [[4, 4], [6, 2], [8, 4], [6, 6]], S2: [[4, 4], [6, 6], [2, 6]], P: [[0, 8], [2, 6], [6, 6], [4, 8]] };
const TCOL = { A: '#FF6B6B', B: '#4D96FF', M: '#FFB020', S1: '#3FA25C', Q: '#A06CD5', S2: '#FF8FB1', P: '#2EC4B6' };
const TAN = [
  { name: '小正方形', p: [['S1', [[0, 2], [4, 2], [2, 0]]], ['S2', [[0, 2], [4, 2], [2, 4]]]] },
  { name: '中三角形', p: [['S1', [[0, 0], [4, 0], [2, 2]]], ['S2', [[0, 0], [2, 2], [0, 4]]]] },
  { name: '平行四边形', p: [['S1', [[0, 0], [4, 0], [2, 2]]], ['S2', [[2, 2], [4, 0], [6, 2]]]] },
  { name: '大正方形', p: [['A', [[0, 4], [8, 4], [4, 0]]], ['B', [[0, 4], [8, 4], [4, 8]]]] },
  { name: '大三角形', p: [['A', [[0, 0], [8, 0], [4, 4]]], ['B', [[0, 0], [4, 4], [0, 8]]]] },
  { name: '正方形（3 块）', p: [['M', [[0, 0], [4, 0], [0, 4]]], ['S1', [[4, 0], [4, 4], [2, 2]]], ['S2', [[0, 4], [4, 4], [2, 2]]]] },
  { name: '大三角形（5 块）', p: ['M', 'S1', 'Q', 'S2', 'P'].map(k => [k, TP[k]]) },
  { name: '七巧板大正方形', p: Object.keys(TP).map(k => [k, TP[k]]) },
];
const polyKey = pts => { const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1])); return pts.map(p => (p[0] - mx) + ',' + (p[1] - my)).sort().join(' '); };
function tanSVG(pts, col, sc, cls, data) {
  const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1])), w = Math.max(...pts.map(p => p[0])) - mx, h = Math.max(...pts.map(p => p[1])) - my;
  return `<svg class="${cls || ''}" ${data || ''} width="${w * sc + 8}" height="${h * sc + 8}" viewBox="-4 -4 ${w * sc + 8} ${h * sc + 8}"><polygon points="${pts.map(p => ((p[0] - mx) * sc) + ',' + ((p[1] - my) * sc)).join(' ')}" fill="${col}" stroke="#fff" stroke-width="2"/></svg>`;
}
function genTan() {
  const done = load().mastery.tan || 0;
  if (Math.random() < .55) { const k = Math.min(TAN.length - 1, Math.floor(done / 1.5)), P = TAN[Math.random() < .7 ? k : rnd(0, k)];
    return { sk: 'tan', type: 'tan', title: `七巧板拼一拼：<b style="color:#E8620C">${P.name}</b>`, puzzle: P }; }
  const sq = tanSVG(TP.Q, TCOL.Q, 12), pa = tanSVG(TP.P, TCOL.P, 12), tr = tanSVG(TP.M, TCOL.M, 12);
  const F = [['七巧板一共有几块？', '7', ['5', '6', '7', '8']], ['七巧板里有几个三角形？', '5', ['3', '4', '5', '7']], ['两个一样的小三角形，可以拼成什么？', '正方形', ['正方形', '圆', '长方形']],
             ['哪一块是正方形？', sq, [sq, pa, tr]], ['哪一块是平行四边形？', pa, [sq, pa, tr]]];
  const [t, a, pool] = pick(F); return { sk: 'tan', title: t, visual: '', opts: shuffle(pool.slice()), ans: a, small: true };
}

const SHOP = [['🍭', 8], ['✏️', 6], ['🧃', 30], ['🍦', 25], ['🎈', 12], ['📒', 15], ['🍪', 5], ['🧸', 50], ['🍎', 4], ['🧩', 35]];
function genMoney() {
  const v = rnd(0, 4);
  if (v === 0) { const k = pick([1, 5, 10, 50, 100]); return { sk: 'money', title: '这是多少钱？', visual: `<div class="q-visual">${coin(k)}</div>`, opts: shuffle(['1角', '5角', '1元', '5元', '10元']).filter(x => x !== MONEY[k][0]).slice(0, 3).concat([MONEY[k][0]]).sort(() => Math.random() - .5), ans: MONEY[k][0], small: true }; }
  if (v === 1) { const [t, a] = pick([['1 元 = ? 角', 10], ['10 角 = ? 元', 1], ['1 张 5 元可以换几个 1 元？', 5], ['1 个 5 角可以换几个 1 角？', 5], ['1 张 10 元可以换几张 5 元？', 2], ['2 个 5 角是几元？', 1]]);
    return { sk: 'money', title: t, visual: '', opts: numOpts(a, 10), ans: a }; }
  if (v === 2) { const set = shuffle([10, 10, 5, 1, 1, 1, 5]).slice(0, rnd(2, 4)).sort((a, b) => b - a), sum = set.reduce((a, b) => a + b, 0);
    const pool = [sum, sum + 1, sum - 1, sum + 5, sum + 10].filter(x => x > 0).map(yuan);
    return { sk: 'money', title: '一共是多少钱？', visual: `<div class="q-visual">${set.map(coin).join(' ')}</div>`, opts: strOpts(yuan(sum), [...new Set(pool)]), ans: yuan(sum), small: true }; }
  if (v === 3) { const [e, p] = pick(SHOP); return { sk: 'money', type: 'pay', title: `买 ${e}，价钱是 <b style="color:#E8620C">${yuan(p)}</b>。点钱币付钱，正好付这么多！`, item: e, price: p }; }
  const [e, p] = pick(SHOP.filter(x => x[1] < 10)); return { sk: 'money', title: `${e} 是 ${yuan(p)}，付了 1 元，应该找回几角？`, visual: big(e) + `<div class="q-visual">${coin(10)}</div>`, opts: numOpts(10 - p, 10), ans: 10 - p };
}

function genStat() {
  const cats = shuffle(['🍎', '🍌', '🍇', '🍓', '🍊']).slice(0, rnd(3, 4)), cnt = cats.map(() => rnd(1, 7));
  while (new Set(cnt).size < cnt.length) cnt[rnd(0, cnt.length - 1)] = rnd(1, 7);
  const chart = `<div class="chart">${cats.map((c, i) => `<div class="col"><div class="bar">${c.repeat(cnt[i]).replace(/(\p{Extended_Pictographic})/gu, '<span>$1</span>')}</div><b>${c}</b></div>`).join('')}</div>`;
  const v = rnd(0, 4), mx = Math.max(...cnt), mn = Math.min(...cnt), i = rnd(0, cats.length - 1); let j = rnd(0, cats.length - 1); while (j === i) j = rnd(0, cats.length - 1);
  if (v === 0) return { sk: 'stat', title: '哪种水果最多？', visual: chart, opts: cats.slice(), ans: cats[cnt.indexOf(mx)], small: true };
  if (v === 1) return { sk: 'stat', title: '哪种水果最少？', visual: chart, opts: cats.slice(), ans: cats[cnt.indexOf(mn)], small: true };
  if (v === 2) return { sk: 'stat', title: `${cats[i]} 有几个？`, visual: chart, opts: numOpts(cnt[i], 9), ans: cnt[i] };
  if (v === 3) { const a = Math.max(cnt[i], cnt[j]), b = Math.min(cnt[i], cnt[j]), A = cats[cnt.indexOf(a)], B = cats[cnt.indexOf(b)];
    return { sk: 'stat', title: `${A} 比 ${B} 多几个？`, visual: chart, opts: numOpts(a - b, 9), ans: a - b }; }
  const odd = pick(['🐶', '🚗', '⚽', '🌳']), grp = shuffle(['🍎', '🍌', '🍇', '🍓', '🍊', '🍑']).slice(0, 3);
  return { sk: 'stat', title: '哪一个和别的不是一类？', visual: '', opts: shuffle(grp.concat(odd)), ans: odd, small: true };
}

/* ============ 互动题：拨钟、付钱、七巧板 ============ */
function interResult(ok, el) {   // ok=true 完成；ok=false 一次错误
  load();
  if (ok) { lock = true; sfx(true); right++; if (!curQ.marked && SMAP[curQ.sk]) S.mastery[curQ.sk] = (S.mastery[curQ.sk] || 0) + 1; save();
    document.getElementById('fb').innerHTML = `<span style="color:var(--green-d)">${curQ.marked ? '改对啦！👍' : '答对啦！🎉'}</span>`;
    qIdx++; const my = nav; setTimeout(() => { if (my === nav) renderQ(); }, 1100); }
  else { sfx(false); if (!curQ.marked) { curQ.marked = true; if (SMAP[curQ.sk]) S.wrongQ.push({ sk: curQ.sk, due: tomorrow() }); save(); }
    if (el) { el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 450); } }
}
const head = (tag) => `<div class="pbar"><i style="width:${qIdx / session.length * 100}%"></i></div><div class="card"><div class="stage-tag">${curQ.stage || ''} · ${tag}</div><div class="q-title">${curQ.title}</div>`;

function renderClockSet() {
  let h = 12, m = 0; if (curQ.th === 12 && curQ.tm === 0) h = 3;
  const draw = () => {
    stage().innerHTML = `${head('拨钟')}<div class="q-visual" id="clk">${clockSVG(h, m, 200)}</div>
      <div class="cset"><button id="hh">时针 ⟳<small>短针走 1 格</small></button><button id="mm">分针 ⟳<small>长针走半圈</small></button></div>
      <button class="btn" id="ok" style="margin-top:12px">拨好了 ✓</button><div class="fb" id="fb"></div></div>`;
    document.getElementById('hh').onclick = () => { if (lock) return; h = h % 12 + 1; sfxTick(); document.getElementById('clk').innerHTML = clockSVG(h, m, 200); };
    document.getElementById('mm').onclick = () => { if (lock) return; m = m ? 0 : 30; sfxTick(); document.getElementById('clk').innerHTML = clockSVG(h, m, 200); };
    document.getElementById('ok').onclick = () => { if (lock) return;
      if (h === curQ.th && m === curQ.tm) interResult(true);
      else { interResult(false, document.getElementById('clk'));
        document.getElementById('fb').innerHTML = `<span style="color:var(--red)">还不对哦～${m !== curQ.tm ? (curQ.tm ? '半时的时候，长长的分针指着 6' : '整时的时候，长长的分针指着 12') : '看看短短的时针该指着几'}</span>`; } };
  };
  draw(); curQ._h = () => [h, m];
}

function renderPay() {
  const p = curQ.price, kinds = p >= 50 ? [50, 10, 5, 1] : p >= 10 ? [10, 5, 1] : [5, 1]; let paid = [];
  const sum = () => paid.reduce((a, b) => a + b, 0);
  const draw = () => {
    stage().innerHTML = `${head('买东西')}${big(curQ.item)}
      <div class="paid">${paid.length ? paid.map((v, i) => `<span data-i="${i}">${coin(v)}</span>`).join('') : '<span class="muted">点下面的钱币放到这里</span>'}</div>
      <div class="muted" style="text-align:center">已经付了：<b>${yuan(sum()) || '0角'}</b>${paid.length ? '（点上面的钱可以拿回来）' : ''}</div>
      <div class="wallet">${kinds.map(k => `<button data-k="${k}">${coin(k)}</button>`).join('')}</div>
      <button class="btn" id="ok" style="margin-top:12px">付钱 💰</button><div class="fb" id="fb"></div></div>`;
    document.querySelectorAll('.wallet button').forEach(b => b.onclick = () => { if (lock) return; paid.push(+b.dataset.k); sfxTick(); draw(); });
    document.querySelectorAll('.paid span[data-i]').forEach(b => b.onclick = () => { if (lock) return; paid.splice(+b.dataset.i, 1); draw(); });
    document.getElementById('ok').onclick = () => { if (lock) return; const s = sum();
      if (s === p) { interResult(true); }
      else { interResult(false, document.querySelector('.paid'));
        document.getElementById('fb').innerHTML = `<span style="color:var(--red)">${s > p ? `付多啦，${yuan(s)} 比 ${yuan(p)} 多` : `还不够，${yuan(s || 0)} 比 ${yuan(p)} 少`}，再调一调</span>`; } };
  };
  draw();
}

function renderTan() {
  const P = curQ.puzzle, sc = P.p.length > 4 ? 22 : 28, pts = P.p.flatMap(x => x[1]);
  const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1])), W = (Math.max(...pts.map(p => p[0])) - mx) * sc, H = (Math.max(...pts.map(p => p[1])) - my) * sc;
  const filled = P.p.map(() => false), order = shuffle(P.p.map((x, i) => i)); let sel = -1; const usedTray = new Set();
  const draw = () => {
    stage().innerHTML = `${head('七巧板')}
      <div class="q-visual"><svg width="${W + 10}" height="${H + 10}" viewBox="-5 -5 ${W + 10} ${H + 10}" id="board">
        ${P.p.map(([k, pp], i) => `<polygon class="slot${filled[i] ? ' on' : ''}" data-i="${i}" points="${pp.map(p => ((p[0] - mx) * sc) + ',' + ((p[1] - my) * sc)).join(' ')}" fill="${filled[i] ? TCOL[k] : '#F1F5F2'}" stroke="${filled[i] ? '#fff' : '#9DB8A4'}" stroke-width="2" ${filled[i] ? '' : 'stroke-dasharray="6 4"'}/>`).join('')}
      </svg></div>
      <div class="tray">${order.filter(i => !usedTray.has(i)).map(i => tanSVG(P.p[i][1], TCOL[P.p[i][0]], sc, 'tp' + (sel === i ? ' sel' : ''), `data-i="${i}"`)).join('')}</div>
      <p class="muted" style="text-align:center">${sel < 0 ? '先点下面的一块 👇' : '再点图上它该放的位置 👆'}</p><div class="fb" id="fb"></div></div>`;
    document.querySelectorAll('.tray .tp').forEach(t => t.onclick = () => { if (lock) return; sel = +t.getAttribute('data-i'); sfxTick(); draw(); });
    document.querySelectorAll('#board .slot').forEach(s => s.onclick = () => { if (lock || sel < 0) return; const i = +s.getAttribute('data-i');
      if (!filled[i] && polyKey(P.p[i][1]) === polyKey(P.p[sel][1])) { filled[i] = true; usedTray.add(sel); sel = -1; sfxTick(); draw();
        if (filled.every(Boolean)) interResult(true); }
      else { interResult(false, document.querySelector('.tray')); } });
  };
  draw();
}

/* ============ 口算一分钟挑战 ============ */
const FLU_SEC = 60;
function fluFact() {
  load(); const err = Object.entries((S.flu && S.flu.err) || {}).filter(e => e[1] > 0);
  if (err.length && Math.random() < .3) { const [f] = pick(err), m = f.match(/(\d+)([+−])(\d+)/); if (m) { const a = +m[1], b = +m[3]; return { a, op: m[2], b, ans: m[2] === '+' ? a + b : a - b }; } }
  const r = Math.random();
  if (r < .35) { const a = rnd(2, 9), b = rnd(Math.max(2, 11 - a), 9); return Math.random() < .5 ? { a, op: '+', b, ans: a + b } : { a: b, op: '+', b: a, ans: a + b }; }
  if (r < .7) { const a = rnd(11, 18), b = rnd(a - 9, 9); return { a, op: '−', b, ans: a - b }; }
  if (r < .85) { const a = rnd(1, 9), b = rnd(1, 10 - a); return Math.random() < .5 ? { a, op: '+', b, ans: a + b } : { a: a + b, op: '−', b, ans: a }; }
  const u = rnd(1, 8), a = 10 + u, b = rnd(1, 9 - u); return Math.random() < .5 ? { a, op: '+', b, ans: a + b } : { a: a + b, op: '−', b, ans: a };
}
function fluency(then) {
  load(); S.flu = S.flu || { best: 0, hist: [], err: {} }; nav++; const my = nav;
  let ticks = 0, n = 0, w = 0, q = null, typed = '', busy = false, over = false; const wrongs = [];
  stage().innerHTML = `<div class="card" style="text-align:center"><div class="big" style="font-size:4rem">⚡</div><h2>一分钟口算挑战</h2>
    <p class="muted" style="margin:6px 0 14px">看谁答得又快又对！${S.flu.best ? `你的最好成绩：<b>${S.flu.best}</b> 题` : '第一次挑战，加油！'}</p>
    <button class="btn" id="go">准备好了，开始！</button></div>`;
  say('f_intro');
  document.getElementById('go').onclick = () => { say('f_go'); run(); };
  function run() {
    stage().innerHTML = `<div class="flu"><div class="ftime"><i id="tb"></i></div><div class="fscore">✅ <b id="fn">0</b></div>
      <div class="fq" id="fq"></div><div class="fkeys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, ''].map(k => `<button data-k="${k}" ${k === '' ? 'style="visibility:hidden"' : ''}>${k}</button>`).join('')}</div></div>`;
    document.querySelectorAll('.fkeys button').forEach(b => b.onclick = () => key(b.dataset.k));
    document.onkeydown = e => { if (/^[0-9]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); };
    next(); tick();
  }
  function next() { q = fluFact(); typed = ''; show(); }
  function show(st) { const el = document.getElementById('fq'); if (!el) return;
    el.className = 'fq' + (st ? ' ' + st : ''); el.innerHTML = `${q.a} ${q.op} ${q.b} = <span class="fa">${typed || '?'}</span>`; }
  function key(k) {
    if (busy || over || my !== nav) return;
    if (k === '⌫') { typed = typed.slice(0, -1); return show(); }
    if (typed.length >= 2) return; typed += k; show();
    if (typed.length < String(q.ans).length) return;
    const fact = `${q.a}${q.op}${q.b}`;
    if (+typed === q.ans) { n++; document.getElementById('fn').textContent = n; show('ok'); sfxTick();
      if (S.flu.err[fact]) { S.flu.err[fact]--; if (S.flu.err[fact] <= 0) delete S.flu.err[fact]; }
      busy = true; setTimeout(() => { busy = false; next(); }, 220); }
    else { w++; wrongs.push(`${q.a} ${q.op} ${q.b} = ${q.ans}`); S.flu.err[fact] = Math.min((S.flu.err[fact] || 0) + 2, 6); sfx(false);
      typed = String(q.ans); show('bad'); busy = true; setTimeout(() => { busy = false; next(); }, 1100); }
  }
  function tick() {
    if (my !== nav) return;
    ticks++; const tb = document.getElementById('tb'); if (tb) tb.style.width = Math.max(0, 100 - ticks / (FLU_SEC * 10) * 100) + '%';
    if (ticks >= FLU_SEC * 10) return end();
    setTimeout(tick, 100);
  }
  function end() {
    over = true; document.onkeydown = null; load();
    const rec = n > (S.flu.best || 0) && (S.flu.best || 0) > 0, first = !S.flu.best;
    S.flu.hist.push({ d: today(), n, w }); S.flu.hist = S.flu.hist.slice(-60); if (n > (S.flu.best || 0)) S.flu.best = n; save();
    stage().innerHTML = `<div class="card celebrate"><div class="big">${rec ? '🏆' : '⏰'}</div><h2>${rec ? '新纪录！' : '时间到！'}答对 ${n} 题</h2>
      <p>${w ? `做错 ${w} 题，明天它们会再出现：<br><b style="color:#E8620C">${[...new Set(wrongs)].slice(0, 4).join('　')}</b>` : '一题都没错，真棒！'}<br>最好成绩：${S.flu.best} 题</p>
      <button class="btn" id="cont">开始今日一课 ➡️</button></div>`;
    if (rec) { confetti(); say('f_new'); } else say(first ? 'f_done' : 'f_end');
    document.getElementById('cont').onclick = then;
  }
}

/* ============ 第三阶段的方法讲解 ============ */
function methods3() { return {
  shape: { name: '认识图形', steps: [
    { v: `<div class="q-visual">${shapeSVG('圆', '#FF6B6B', 110)}</div>`, t: '这是<b>圆</b>，圆圆的，没有角', a: 'm3_sh1' },
    { v: `<div class="q-visual">${shapeSVG('正方形', '#4D96FF', 110)}</div>`, t: '这是<b>正方形</b>，4 条边一样长，有 4 个角', a: 'm3_sh2' },
    { v: `<div class="q-visual">${shapeSVG('长方形', '#FFB020', 140)}</div>`, t: '这是<b>长方形</b>，也有 4 条边、4 个角，<br>上下两条一样长，左右两条一样长', a: 'm3_sh3' },
    { v: `<div class="q-visual">${shapeSVG('三角形', '#3FA25C', 110)}</div>`, t: '这是<b>三角形</b>，有 3 条边、3 个角', a: 'm3_sh4' }] },
  n100: { name: '100 以内的数', steps: [
    { v: `<div class="q-visual sticks">${stick().repeat(10)}<b class="plus">→</b>${bundle()}</div>`, t: '10 个一是 <b>1 个十</b>，<br>10 根小棒捆成 1 捆', a: 'm3_n1' },
    { v: sticks(34) + formula('34'), t: '3 捆和 4 根：<b>3 个十</b>和 <b>4 个一</b>，就是 34', a: 'm3_n2' },
    { v: `<div class="q-visual"><span class="place"><i>十位</i><b>3</b></span><span class="place"><i>个位</i><b>4</b></span></div>`, t: '写数的时候，十位写 3，个位写 4。<br>10 个十就是 <b>一百</b>', a: 'm3_n3' }] },
  pos: { name: '位置', steps: [
    { v: `<div class="shelf">${['🐱', '🐶', '🐰', '🐸', '🐼', '🦊', '🐷', '🐯', '🐨'].map(x => `<span>${x}</span>`).join('')}</div>`, t: '🐼 的<b>上面</b>是 🐶，<b>下面</b>是 🐯', a: 'm3_p1' },
    { v: `<div class="shelf">${['🐱', '🐶', '🐰', '🐸', '🐼', '🦊', '🐷', '🐯', '🐨'].map(x => `<span>${x}</span>`).join('')}</div>`, t: '🐼 的<b>左边</b>是 🐸，<b>右边</b>是 🦊<br>就是我们看图时的左边和右边', a: 'm3_p2' },
    { v: `<div class="queue">${['🐱', '🐶', '🐰', '🐸', '🐼'].map(x => `<span>${x}</span>`).join('')}</div>`, t: '从左往右数，🐰 是<b>第 3 个</b>；<br>从右往左数，🐰 也是第 3 个', a: 'm3_p3' }] },
  tens: { name: '整十数加减', steps: [
    { v: `<div class="q-visual sticks">${bundle().repeat(3)}<b class="plus">+</b>${bundle().repeat(2)}</div>` + formula('30 + 20 = 50'), t: '3 个十加 2 个十，是 <b>5 个十</b>，就是 50', a: 'm3_t1' },
    { v: formula('70 − 30 = 40'), t: '7 个十减 3 个十，是 <b>4 个十</b>，就是 40', a: 'm3_t2' }] },
  pat: { name: '找规律', steps: [
    { v: `<div class="q-visual pat">🍎 🍌 🍎 🍌 🍎 🍌</div>`, t: '🍎 🍌 两个一组，一直<b>重复</b>，这就是规律', a: 'm3_pa1' },
    { v: formula('2，4，6，8，?'), t: '数字也有规律：每次多 2，<br>下一个是 <b>10</b>', a: 'm3_pa2' }] },
  clock: { name: '认识钟表', steps: [
    { v: `<div class="q-visual">${clockSVG(3, 0)}</div>`, t: '钟面上有 12 个数。<br><b>短</b>的是时针，<b style="color:#FF6B6B">长</b>的是分针', a: 'm3_c1' },
    { v: `<div class="q-visual">${clockSVG(3, 0)}</div>`, t: '分针指着 <b>12</b>，时针指着几，就是几时。<br>这是 <b>3 时</b>', a: 'm3_c2' },
    { v: `<div class="q-visual">${clockSVG(3, 30)}</div>`, t: '分针指着 <b>6</b>，就是半时。<br>时针走过 3 一半，这是 <b>3 时半</b>', a: 'm3_c3' }] },
  solid: { name: '认识立体图形', steps: [
    { v: big('⚽ 🏀 🌍'), t: '<b>球</b>：圆圆的，可以向各个方向滚', a: 'm3_s1' },
    { v: big('🧊 🎲'), t: '<b>正方体</b>：6 个面都是一样大的正方形', a: 'm3_s2' },
    { v: big('🧱 📦 📕'), t: '<b>长方体</b>：有 6 个面，像一个盒子', a: 'm3_s3' },
    { v: big('🥫 🔋 🪵'), t: '<b>圆柱</b>：上下两个面是一样大的圆，<br>可以立着放，也可以躺着滚', a: 'm3_s4' }] },
  add2: { name: '凑整十', steps: [
    { v: sticks(23) + formula('23 + 5 = 28'), t: '23 + 5：个位 3 + 5 = 8，十位还是 2，就是 <b>28</b>', a: 'm3_a1' },
    { v: formula('27 + 5 = ?') + formula('27 + 3 = 30'), t: '27 + 5：个位加起来超过 10 了，<br>先<b>凑整十</b>：27 加 3 是 30', a: 'm3_a2' },
    { v: `<div class="q-visual tfw"><span class="split">5<span class="v">↙ ↘</span>3　2</span></div>` + formula('30 + 2 = 32'), t: '把 5 分成 3 和 2，<br>30 再加 2，就是 <b>32</b>', a: 'm3_a3' }] },
  tan: { name: '七巧板', steps: [
    { v: `<div class="q-visual">${(() => { const sc = 22; return `<svg width="${8 * sc + 8}" height="${8 * sc + 8}" viewBox="-4 -4 ${8 * sc + 8} ${8 * sc + 8}">${Object.keys(TP).map(k => `<polygon points="${TP[k].map(p => p[0] * sc + ',' + p[1] * sc).join(' ')}" fill="${TCOL[k]}" stroke="#fff" stroke-width="2"/>`).join('')}</svg>`; })()}</div>`,
      t: '这是<b>七巧板</b>，一共 7 块：<br>2 个大三角形、1 个中三角形、2 个小三角形、<br>1 个正方形和 1 个平行四边形', a: 'm3_g1' },
    { v: `<div class="q-visual">${tanSVG(TP.S1, TCOL.S1, 30)} ${tanSVG(TP.Q, TCOL.Q, 30)} ${tanSVG(TP.P, TCOL.P, 30)}</div>`, t: '拼的时候，先点一块，<br>再点它在图上该放的位置', a: 'm3_g2' }] },
  money: { name: '认识人民币', steps: [
    { v: `<div class="q-visual">${coin(1)} ${coin(5)} ${coin(10)} ${coin(50)} ${coin(100)}</div>`, t: '这些是人民币：1 角、5 角、1 元的硬币，<br>还有 5 元、10 元的纸币', a: 'm3_m1' },
    { v: `<div class="q-visual">${coin(1).repeat(10)}</div>` + formula('1元 = 10角'), t: '<b>1 元 = 10 角</b><br>10 个 1 角，就是 1 元', a: 'm3_m2' },
    { v: big('🍭') + `<div class="q-visual">${coin(5)} ${coin(1)} ${coin(1)} ${coin(1)}</div>`, t: '买东西时，付的钱要<b>正好</b>等于价钱。<br>棒棒糖 8 角：5 角 + 1 角 + 1 角 + 1 角', a: 'm3_m3' }] },
  sub2: { name: '两位数减一位数', steps: [
    { v: sticks(28) + formula('28 − 5 = 23'), t: '28 − 5：个位 8 − 5 = 3，十位还是 2，就是 <b>23</b>', a: 'm3_b1' },
    { v: formula('32 − 5 = ?') + `<div class="q-visual tfw"><span class="split">32<span class="v">↙ ↘</span>20　12</span></div>`, t: '32 − 5：个位 2 不够减 5，<br>把 32 分成 <b>20</b> 和 <b>12</b>', a: 'm3_b2' },
    { v: formula('12 − 5 = 7') + formula('20 + 7 = 27'), t: '12 − 5 = 7，20 + 7 = <b>27</b>', a: 'm3_b3' }] },
  stat: { name: '分类与统计', steps: [
    { v: `<div class="chart">${[['🍎', 4], ['🍌', 2], ['🍇', 5]].map(([c, n]) => `<div class="col"><div class="bar">${'<span>' + c + '</span>'.repeat(1)}${('<span>' + c + '</span>').repeat(n - 1)}</div><b>${c}</b></div>`).join('')}</div>`, t: '把东西分一分、数一数，排成图表，<br>一眼就能看出<b>哪种最多</b>、哪种最少', a: 'm3_st1' }] },
}; }

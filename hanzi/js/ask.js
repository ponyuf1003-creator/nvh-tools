/* 识字题：听音选字 hear / 看字选音 read / 选字填词 fill
 * 干扰项用长得像的字（data/similar.js），任何两个选项都不同音，避免一道题有两个正确答案。
 * askChar(box, 题型, 字, {tag}, 回调(结果))：结果 'ok' | 'no'（选错）| 'dk'（我不认识，或者答对了但说是猜的）。只报第一次的结果。 */
const pinyinOf = c => (AppData.map[c] || {}).p;
function lookAlikes(c, n) {
  const out = [], used = new Set([pinyinOf(c)]);
  const add = list => { for (const x of list) { if (out.length >= n) return; const p = pinyinOf(x); if (x !== c && p && !used.has(p)) { used.add(p); out.push(x); } } };
  const sim = [...((window.SIMILAR || {})[c] || '')];
  add(shuffle(sim.slice(0, 5))); add(sim); add(shuffle(AppData.chars.map(e => e.c)).slice(0, 60));
  return out;
}
function askChar(box, kind, c, o, cb) {
  const e = AppData.map[c], w = (e.w || []).find(x => x.includes(c) && x.length > 1);
  if (kind === 'fill' && !w) kind = 'hear';
  const opts = shuffle([c].concat(lookAlikes(c, kind === 'read' ? 2 : 3))), hear = () => Speech.seq(w ? [c, w] : [c]);
  let lock = false;
  const title = { hear: '哪个字在说话？👂', read: '这个字怎么读？点小喇叭听一听', fill: '听一听，缺了哪个字？' }[kind];
  box.innerHTML = `<div class="card">
    ${o.tag ? `<div style="text-align:center;color:#8A7F6C;font-weight:800;font-size:.95rem">${o.tag}</div>` : ''}
    <div style="text-align:center;font-weight:800;font-size:1.1rem;margin-top:4px">${title}</div>
    ${kind === 'read' ? `<div class="tian-grid"><div class="hanzi-big">${c}</div></div>` : `<button class="speaker" id="ask-spk">🔊</button>`}
    ${kind === 'fill' ? `<div style="text-align:center;font-family:var(--hanzi-font);font-size:2.6rem;margin:6px 0">${[...w].map(x => x === c ? '<span style="display:inline-block;width:1.1em;height:1.1em;border:3px dashed #FF9F43;border-radius:12px;vertical-align:-.15em"></span>' : x).join('')}</div>` : ''}
    <div class="opt-grid"${kind === 'read' ? ' style="grid-template-columns:repeat(3,1fr)"' : ''}>${opts.map((x, i) => `<div class="opt" data-c="${x}">${kind === 'read' ? `<span style="font-size:2rem">🔊</span>` : x}</div>`).join('')}</div>
    ${kind === 'read' ? '<button class="btn green" id="ask-ok" disabled style="opacity:.45;margin-top:16px">就是这个 ✓</button>' : ''}
    <button class="btn ghost" id="ask-dk" style="margin-top:${kind === 'read' ? 10 : 16}px">我不认识这个字</button>
    <div id="ask-fb" style="text-align:center;margin-top:12px;min-height:2.2rem"></div></div>`;
  const q = s => box.querySelector(s), els = [...box.querySelectorAll('.opt')], right = els.find(x => x.dataset.c === c);
  const end = (res, el) => {
    if (lock) return; lock = true;
    right.classList.add('right'); if (res === 'no' && el) el.classList.add('wrong');
    if (kind === 'read') right.innerHTML = `<span style="font-size:1.3rem">${e.p}</span>`;
    q('#ask-fb').innerHTML = res === 'ok' ? `<span style="font-family:var(--hanzi-font);font-size:1.3rem;font-weight:700">${e.e || '✅'} ${w || c}</span>`
      : `<span style="color:#C2641A;font-weight:700">这个字是「${c}」${w ? '，' + w + '的' + c : ''}</span>`;
    hear();
    // 不自动翻页：猜对的可以说「我是猜的」，按不认识处理；答错的看清楚了再走
    if (q('#ask-ok')) q('#ask-ok').remove();
    const dk = q('#ask-dk'), go = document.createElement('button'); let left = false;
    const leave = r => { if (left) return; left = true; cb(r); };
    go.className = 'btn'; go.id = 'ask-next'; go.textContent = '下一个'; go.style.marginTop = '16px'; go.onclick = () => leave(res); dk.before(go);
    if (res === 'ok') { dk.id = 'ask-guess'; dk.textContent = '我是猜的'; dk.style.marginTop = '10px'; dk.onclick = () => leave('dk'); } else dk.remove();
  };
  if (kind === 'read') {
    let sel = null;
    els.forEach(x => x.onclick = () => { if (lock) return; sel = x; els.forEach(y => { y.style.outline = y === x ? '4px solid #FF9F43' : ''; }); Speech.speak(x.dataset.c); const b = q('#ask-ok'); b.disabled = false; b.style.opacity = 1; });
    q('#ask-ok').onclick = () => sel && end(sel === right ? 'ok' : 'no', sel);
  } else {
    const say = kind === 'fill' ? () => Speech.speak(w) : hear;
    q('#ask-spk').onclick = say; setTimeout(() => { if (!lock && document.contains(right)) say(); }, 250);
    els.forEach(x => x.onclick = () => end(x === right ? 'ok' : 'no', x));
  }
  q('#ask-dk').onclick = () => end('dk');
}

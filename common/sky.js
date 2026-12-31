/* 天空岛画风：小熊（SkyBear）+ 模块页的背景、图标、答题反应。
 * 首页只用 SkyBear 和 SkyArt；模块页（<script data-skin>）另外套上天空背景。只管样子，不碰学习记录。 */
(function () {
  const SELF = document.currentScript, base = new URL('./', SELF.src).href, art = n => base + 'art/' + n + '.webp';
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  window.SkyArt = art;

  /* ---------- 小熊：先显示一张静态图，动作图在后台加载好以后再动起来 ----------
   * look 13×7 张不同角度，blink 7×3 张闭眼，wave 6×2 张挥手 */
  const F = 240;
  window.SkyBear = function (el, opt) {
    opt = opt || {};
    el.innerHTML = `<div class="sb-shd"></div><canvas width="480" height="480"></canvas>`;
    const cv = el.querySelector('canvas'), cx = cv.getContext('2d'), im = {}, B = { lx: 0, ly: 0, tx: 0, ty: 0, wave: -1, n: 1, blink: 0, nb: 2, last: 0, key: '' };
    const load = k => { if (!im[k]) { im[k] = new Image(); im[k].src = art('bear_' + k); } };
    const cls = c => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
    const api = { el, wave(n) { load('wave'); B.wave = 0; B.n = n || 1; }, giggle() { cls('sb-gg'); }, squash() { cls('sb-sq'); },
      look(x, y) { const r = el.getBoundingClientRect(), k = Math.max(innerWidth * .3, 220);
        B.tx = Math.max(-1, Math.min(1, (x - r.left - r.width / 2) / k)); B.ty = Math.max(-1, Math.min(1, (r.top + r.height * .36 - y) / (k * .8))); B.last = performance.now(); } };
    if (!cx) return api;
    const still = new Image(); still.onload = () => { if (!B.key) cx.drawImage(still, 0, 0, 480, 480); }; still.src = art('bear');
    const ready = k => im[k] && im[k].complete && im[k].naturalWidth;
    function draw(k, c, r) { const K = k + c + ',' + r; if (K === B.key || !ready(k)) return; B.key = K;
      cx.clearRect(0, 0, 480, 480); cx.imageSmoothingQuality = 'high'; cx.drawImage(im[k], c * F, r * F, F, F, 0, 0, 480, 480); }
    let t0 = 0;
    function loop(t) { const dt = Math.min(.05, (t - t0) / 1000); t0 = t;
      if (t - B.last > 4200 && !calm) { B.last = t - 2200 + Math.random() * 900; B.tx = (Math.random() * 2 - 1) * .8; B.ty = (Math.random() * 2 - 1) * .5; }
      const e = 1 - Math.exp(-dt * 9); B.lx += (B.tx - B.lx) * e; B.ly += (B.ty - B.ly) * e;
      if (B.wave >= 0 && ready('wave')) { draw('wave', Math.floor(B.wave) % 6, Math.floor(B.wave / 6)); B.wave += dt * 15; if (B.wave >= 11.9) B.wave = --B.n > 0 ? 3 : -1; }
      else { B.nb -= dt; if (B.nb < 0) { B.blink = .13; B.nb = 2 + Math.random() * 3.5; } B.blink -= dt;
        if (B.blink > 0 && !calm && ready('blink')) draw('blink', Math.round((B.lx + 1) * 3), Math.round(1 - B.ly)); else draw('look', Math.round((B.lx + 1) * 6), Math.round((1 - B.ly) * 3)); }
      requestAnimationFrame(loop); }
    const go = () => setTimeout(() => { load('look'); load('blink'); load('wave'); requestAnimationFrame(loop); }, 300);
    if (opt.still) { load('wave'); requestAnimationFrame(loop); } else if (document.readyState === 'complete') go(); else addEventListener('load', go);
    ['pointermove', 'pointerdown'].forEach(ev => addEventListener(ev, e => api.look(e.clientX, e.clientY), { passive: true }));
    return api;
  };

  if (!('skin' in SELF.dataset)) return;
  /* ================= 模块页 ================= */
  const H = document.documentElement, path = location.pathname, mod = (path.match(/\/(hanzi|math|english|pinyin|explore)\//) || [])[1] || '';
  H.classList.add('sky'); H.dataset.skyMod = mod;
  const ISLE = { hanzi: 'palm', math: 'castle', english: 'owl', pinyin: 'rocket', explore: 'museum1' }[mod];
  const EMO = /^(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{25B6}\u{2190}-\u{21FF}]\uFE0F?\u200D?)+\s*|\s*(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]\uFE0F?\u200D?)+$/gu;
  const SPK = '<svg class="sky-spk" viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9z" fill="currentColor"/><path d="M16 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
  // 按钮、标题里的小图标去掉（文字留着）；题目里的图片内容不动
  function clean(el) { el.childNodes.forEach(n => { if (n.nodeType !== 3) return; const v = n.nodeValue, w = v.replace(EMO, ''); if (w !== v && (w.trim() || el.childElementCount)) n.nodeValue = w; }); }
  const once = (sel, f) => document.querySelectorAll(sel).forEach(e => { if (!e.dataset.skyOk) { e.dataset.skyOk = 1; f(e); } });
  function dress() {
    document.querySelectorAll('.topbar .back,.top .back').forEach(e => { clean(e); if ((e.tagName === 'A' || e.id === 'backBtn') && !e.querySelector('img')) e.insertAdjacentHTML('afterbegin', `<img src="${art('house')}" alt="">`); });
    document.querySelectorAll('.topbar .title,.top > h1,.top > b,.hero p,.stage-tag').forEach(clean);
    document.querySelectorAll('.btn:not(.opt)').forEach(clean);
    once('.stars-chip', e => { if (/⭐/.test(e.textContent)) { clean(e); e.insertAdjacentHTML('afterbegin', `<img src="${art('star')}" alt="">`); } });
    once('.speaker,.spk', e => { e.innerHTML = SPK; e.setAttribute('aria-label', '听一听'); });
    once('.opt > span', e => { if (e.textContent.trim() === '🔊') e.innerHTML = SPK; });
    once('.btn-hero .icon, .hero .m', e => { if (ISLE) e.innerHTML = `<img src="${art(ISLE)}" alt="">`; });
    once('.celebrate .big', e => { e.innerHTML = `<img src="${art('star')}" alt="">`; });
  }
  function start() {
    const bg = document.createElement('div'); bg.id = 'sky-bg'; bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = [[7, 17, 120, -30], [20, 12, 160, -95], [4, 14, 200, -150]].map(c => `<img class="sky-cl" src="${art('cloud')}" alt="" style="top:${c[0]}%;width:${c[1]}vw;animation-duration:${c[2]}s;animation-delay:${c[3]}s">`).join('') + '<div class="sky-hill"></div>';
    document.body.prepend(bg);
    const host = document.createElement('div'); host.id = 'sky-bear'; host.className = 'sb'; document.body.appendChild(host);
    const wide = matchMedia('(min-width:1000px)').matches, bear = SkyBear(host, { still: !wide });
    host.onclick = () => { bear.squash(); bear.wave(1); };
    dress();
    let q = 0;
    new MutationObserver(ms => {
      if (!q) { q = 1; setTimeout(() => { q = 0; dress(); }, 0); }
      for (const m of ms) if (m.type === 'attributes' && m.target.matches && m.target.matches('.opt,.qo,.pic,.tf')) {
        const c = m.target.classList, was = m.oldValue || '';
        if (c.contains('right') && !/\bright\b/.test(was)) { bear.wave(1); pop(m.target); } else if (c.contains('wrong') && !/\bwrong\b/.test(was)) bear.giggle();
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  }
  // 答对时从选项里蹦出几颗小星星
  function pop(el) { if (calm || !el.animate) return; const r = el.getBoundingClientRect();
    for (let i = 0; i < 6; i++) { const s = new Image(); s.src = art('star'); s.className = 'sky-pop'; s.style.left = r.left + r.width / 2 - 14 + 'px'; s.style.top = r.top + r.height / 2 - 14 + 'px'; document.body.appendChild(s);
      const a = i / 6 * 6.28, d = 60 + Math.random() * 50; s.animate([{ transform: 'scale(.3)' }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 30}px) scale(1) rotate(160deg)`, opacity: 1, offset: .6 }, { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 20}px) scale(.5) rotate(260deg)`, opacity: 0 }], { duration: 850, easing: 'ease-out' }).onfinish = () => s.remove(); } }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

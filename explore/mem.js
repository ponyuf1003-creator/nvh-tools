/* 博物馆的记忆小本 museum_mem_v1：
 * r 卡片 -> 第一次读的日期；w 答错过的卡片 -> {s: 之后连着答对几次，2 次就算记住, _u}；d 最近一次做进馆回忆的日期；st 日期 -> [一周前的卡考了几题, 对几题] */
window.MM = (function () {
  const K = 'museum_mem_v1', p = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  const get = () => { let m; try { m = JSON.parse(localStorage.getItem(K)); } catch (e) {} m = m || {}; ['r', 'w', 'st'].forEach(k => { m[k] = m[k] || {}; }); return m; };
  const put = m => { try { localStorage.setItem(K, JSON.stringify(m)); } catch (e) {} };
  return { get, today: () => ymd(new Date()),
    read(id) { const m = get(); if (!m.r[id]) { m.r[id] = ymd(new Date()); put(m); } },
    answer(id, ok) { if (!id) return; const m = get(), e = m.w[id];
      if (!ok) m.w[id] = { s: 0, _u: Date.now() }; else if (e && e.s < 2) m.w[id] = { s: e.s + 1, _u: Date.now() }; else return; put(m); },
    wrong() { const m = get(); return Object.keys(m.w).filter(id => m.w[id].s < 2).sort((a, b) => m.w[a]._u - m.w[b]._u); },
    old(ok) { const m = get(), t = ymd(new Date()), a = m.st[t] || [0, 0]; m.st[t] = [a[0] + 1, a[1] + (ok ? 1 : 0)]; put(m); },
    did() { const m = get(); m.d = ymd(new Date()); put(m); } };
})();

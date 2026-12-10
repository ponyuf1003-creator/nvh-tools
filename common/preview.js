// 家长预览模式（探索博物馆）：在家长设置里点"预览博物馆"进入，只对当前浏览器标签页有效。
// 预览时：不上锁、不计时；博物馆相关的进度改写到 sessionStorage，关掉标签页或退出预览就丢弃，不影响孩子的进度。
(function () {
  let on = false; try { on = sessionStorage.getItem('sp_preview') === '1'; } catch (e) {}
  if (!on) return;
  window.SP_PREVIEW = true;
  const PRE = /^(museum_|travel_|plan_hint)/, S = Storage.prototype, g = S.getItem, s = S.setItem, r = S.removeItem, DEL = '__del__';
  const mine = (st, k) => st === window.localStorage && PRE.test(k);
  S.getItem = function (k) { if (mine(this, k)) { const v = g.call(sessionStorage, 'pv:' + k); if (v !== null) return v === DEL ? null : v; } return g.call(this, k); };
  S.setItem = function (k, v) { if (mine(this, k)) return s.call(sessionStorage, 'pv:' + k, String(v)); return s.call(this, k, v); };
  S.removeItem = function (k) { if (mine(this, k)) return s.call(sessionStorage, 'pv:' + k, DEL); return r.call(this, k); };
  window.SP_EXIT_PREVIEW = function () {
    try { Object.keys(sessionStorage).filter(k => k === 'sp_preview' || k.startsWith('pv:')).forEach(k => sessionStorage.removeItem(k)); } catch (e) {}
    location.href = '../';
  };
  const bar = () => {
    const b = document.createElement('div');
    b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:600;background:#2B2A44;color:#fff;font:700 13px -apple-system,"PingFang SC",sans-serif;' +
      'padding:8px 12px;display:flex;align-items:center;gap:10px;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.2)';
    b.innerHTML = '<span>👀 家长预览中 · 不计时、不记录孩子的进度</span>';
    const x = document.createElement('button'); x.textContent = '退出预览';
    x.style.cssText = 'border:none;border-radius:999px;padding:5px 12px;font-weight:800;background:#FFD34D;color:#5A3D00;cursor:pointer;font-family:inherit';
    x.onclick = window.SP_EXIT_PREVIEW; b.appendChild(x); document.body.appendChild(b);
    document.body.style.paddingTop = '40px';
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bar); else bar();
})();

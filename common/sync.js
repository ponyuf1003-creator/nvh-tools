/* 学习乐园 · 家长账号 + 多设备同步
 * 进度平时仍然存在每台设备自己的 localStorage 里（离线也能学），
 * 登录家长账号后：打开页面先从云端取回其他设备的进度并合并，学习中每分钟、切到后台时把本机进度传上去。
 * 后台用 Supabase（邮箱 + 密码注册），一个账号一行数据：{ keys: { 存储键: { v: 值, t: 改动时间 } } }。
 * 合并规则：只有一边改过 → 用改过的那边；两边都改过 → 逐项合并（数字取大、对错取"做过"、其他按较新的一边），
 * 所以两台设备分别学的内容都会保留，不会互相覆盖。
 */
(function () {
  if (window.CloudSync) return;
  // 开通后填写：Supabase 项目地址（Project URL）和 publishable / anon key（这个 key 本来就是公开放在网页里的）
  const CFG = { url: 'https://nejotzddinapxbwssrxh.supabase.co', key: 'sb_publishable_emAti3FFKKX37LatnOOF5w_mOR1GlQd' };

  const AUTH = 'sync_auth', META = 'sync_meta';
  const SKIP = k => !k || k.startsWith('sync_') || k.startsWith('sb-');
  const enabled = () => !!(CFG.url && CFG.key);
  const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const hash = s => { if (s == null) return '-'; let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + s.length; };
  const fresh = uid => ({ uid, base: {}, lc: {}, rt: {}, ver: 0, last: 0 });
  let meta = jget(META) || fresh(null), err = '';
  const saveMeta = () => jset(META, meta);
  const auth = () => jget(AUTH);
  const emit = () => { try { dispatchEvent(new Event('cloudsync')); } catch (e) {} };

  /* ---------- 后台接口 ---------- */
  async function api(path, opt, tok) {
    opt = opt || {};
    const h = Object.assign({ apikey: CFG.key, 'Content-Type': 'application/json' }, opt.headers || {});
    if (tok) h.Authorization = 'Bearer ' + tok;
    const r = await fetch(CFG.url + path, Object.assign({}, opt, { headers: h }));
    const txt = await r.text(); let body = null;
    try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
    if (!r.ok) {
      const e = new Error((body && (body.msg || body.error_description || body.message || body.error)) || ('HTTP ' + r.status));
      e.status = r.status; e.code = body && (body.error_code || body.code); throw e;
    }
    return body;
  }
  function keep(b) {
    const old = auth() || {};
    const a = { at: b.access_token, rt: b.refresh_token, exp: Date.now() + (+b.expires_in || 3600) * 1000,
                email: (b.user && b.user.email) || old.email, uid: (b.user && b.user.id) || old.uid };
    jset(AUTH, a); return a;
  }
  async function token() {
    let a = auth(); if (!a) return null;
    if (Date.now() > a.exp - 60000) {
      try { a = keep(await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: a.rt }) })); }
      catch (e) { if (e.status === 400 || e.status === 401 || e.status === 403) { localStorage.removeItem(AUTH); err = '登录已过期，请重新登录'; emit(); } throw e; }
    }
    return a.at;
  }
  const ZH = m => /invalid login|invalid_credentials/i.test(m) ? '邮箱或密码不对'
    : /already registered|already exists|user_already_exists/i.test(m) ? '这个邮箱已经注册过了，请直接登录'
    : /not confirmed/i.test(m) ? '邮箱还没确认：请先到邮箱里点确认链接'
    : /password.*(6|short|weak)/i.test(m) ? '密码至少 6 位'
    : /valid email|invalid.*email|email.*invalid/i.test(m) ? '邮箱格式不对'
    : /rate limit|too many/i.test(m) ? '操作太频繁了，请过几分钟再试'
    : /failed to fetch|network|load failed/i.test(m) ? '连不上同步服务器，请检查网络' : m;

  /* ---------- 合并 ---------- */
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  function deep(a, b, aNewer) {
    if (isObj(a) && isObj(b)) {
      const o = {};
      new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => { o[k] = !(k in b) ? a[k] : !(k in a) ? b[k]
        : k === 'settings' ? (aNewer ? a[k] : b[k])      // 家长的计划设置：整体以较新的一次为准
        : deep(a[k], b[k], aNewer); });
      return o;
    }
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);   // 星星、已学到第几课、学习秒数……取大的
    if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;          // 读过、拿到勋章、完成……有一边做过就算
    return aNewer ? a : b;                                                          // 其他（文字、列表、设置）按较新的一边
  }
  function merge(l, r, lNewer) { try { return JSON.stringify(deep(JSON.parse(l), JSON.parse(r), lNewer)); } catch (e) { return lNewer ? l : r; } }

  /* ---------- 本机数据 ---------- */
  function localAll() {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!SKIP(k)) o[k] = localStorage.getItem(k); }
    return o;
  }
  // 记下本机每个键第一次改动的时间（两边都改过时，用来判断哪边更新）；返回有多少个键改过还没上传
  function stamp() {
    const L = localAll(), now = Date.now(); let n = 0;
    new Set(Object.keys(L).concat(Object.keys(meta.base))).forEach(k => {
      if (hash(L[k]) !== (meta.base[k] || '-')) { n++; if (!meta.lc[k]) meta.lc[k] = now; } else delete meta.lc[k];
    });
    saveMeta(); return n;
  }

  /* ---------- 同步一次：取回 → 合并 → 上传 → 写回本机 ---------- */
  let busy = null;
  function sync(canReload) { if (!busy) busy = run(canReload || (() => false)).finally(() => { busy = null; emit(); }); return busy; }
  async function run(canReload) {
    if (!enabled() || !auth()) return { off: true };
    try {
      const tok = await token(), uid = auth().uid;
      if (meta.uid !== uid) { meta = fresh(uid); saveMeta(); }   // 这台设备第一次和这个账号同步：两边的进度全部合并
      for (let tries = 0; tries < 4; tries++) {
        stamp();
        const first = !meta.last;
        const rows = await api('/rest/v1/progress?select=data,ver', {}, tok);
        const row = rows && rows[0], R = (row && row.data && row.data.keys) || {}, ver = row ? row.ver : 0;
        const L = localAll(), out = {}, changed = []; let push = false;
        new Set(Object.keys(L).concat(Object.keys(R))).forEach(k => {
          if (SKIP(k)) return;
          const l = k in L ? L[k] : null, re = R[k], r = re ? re.v : null, b = meta.base[k] || '-';
          const lc = first ? l != null : hash(l) !== b, rc = first ? r != null : hash(r) !== b;
          const tl = meta.lc[k] || Date.now(), tr = (re && re.t) || 0;
          let v, t;
          if (!lc && !rc) { v = l; t = tr || meta.rt[k] || 0; }
          else if (lc && !rc) { v = l; t = tl; }
          else if (!lc && rc) { v = r; t = tr; }
          else if (l === r) { v = l; t = Math.max(tl, tr); }
          else if (l == null) { v = r; t = tr; }        // 一边删了、一边还在学 → 保留有进度的一边
          else if (r == null) { v = l; t = tl; }
          else { v = merge(l, r, tl >= tr); t = Math.max(tl, tr); }
          out[k] = { v, t };
          if (v !== r || !re) push = true;
          if (v !== l) changed.push(k);
        });
        let nver = ver;
        if (push) {
          const body = JSON.stringify({ data: { keys: out }, ver: ver + 1, updated_at: new Date().toISOString() });
          if (!row) {
            try { await api('/rest/v1/progress', { method: 'POST', headers: { Prefer: 'return=minimal' }, body }, tok); }
            catch (e) { if (e.status === 409) continue; throw e; }    // 另一台设备刚好先建了 → 重新取回再合并
          } else {
            const res = await api('/rest/v1/progress?ver=eq.' + ver, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body }, tok);
            if (!res || !res.length) continue;                        // 云端刚被另一台设备改过 → 重新取回再合并
          }
          nver = ver + 1;
        }
        // 写回本机
        changed.forEach(k => { try { if (out[k].v == null) localStorage.removeItem(k); else localStorage.setItem(k, out[k].v); } catch (e) {} });
        const reload = changed.length > 0 && canReload();
        meta.base = {}; meta.rt = {};
        Object.keys(out).forEach(k => { meta.base[k] = hash(out[k].v); meta.rt[k] = out[k].t; delete meta.lc[k]; });
        meta.ver = nver; meta.last = Date.now(); err = ''; saveMeta();
        if (changed.length && !reload && window.StudyPlan) try { window.StudyPlan.load(true); } catch (e) {}
        return { applied: changed.length, pushed: push, reload };
      }
      throw new Error('同步冲突太多，请稍后再试');
    } catch (e) { err = ZH(e.message || String(e)); return { error: err }; }
  }

  // 关页面 / 切到后台时：来不及走完整流程，直接把本机进度传上去（只在云端没被别的设备改过时才会成功）
  function quickPush() {
    try {
      const a = auth(); if (!enabled() || !a || !meta.last || Date.now() > a.exp - 30000 || !stamp()) return;
      const L = localAll(), out = {};
      new Set(Object.keys(L).concat(Object.keys(meta.base))).forEach(k => { out[k] = { v: k in L ? L[k] : null, t: meta.lc[k] || meta.rt[k] || Date.now() }; });
      const body = JSON.stringify({ data: { keys: out }, ver: meta.ver + 1, updated_at: new Date().toISOString() });
      if (body.length > 60000) return;   // keepalive 请求有大小限制，太大就等下次打开时再同步
      fetch(CFG.url + '/rest/v1/progress?ver=eq.' + meta.ver, { method: 'PATCH', keepalive: true, body,
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + a.at, 'Content-Type': 'application/json', Prefer: 'return=minimal' } }).catch(() => {});
    } catch (e) {}
  }

  /* ---------- 账号 ---------- */
  async function signUp(email, password) {
    const b = await api('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + '/'), { method: 'POST', body: JSON.stringify({ email, password }) });
    if (b && b.access_token) { keep(b); return { ok: true }; }
    return { confirm: true };   // 后台开着"邮箱确认"：要先去邮箱点链接
  }
  async function signIn(email, password) {
    keep(await api('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }));
    return { ok: true };
  }
  async function recover(email) {
    await api('/auth/v1/recover', { method: 'POST', body: JSON.stringify({ email, redirect_to: location.origin + '/' }) });
  }
  async function setPassword(password) { await api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, await token()); }
  function signOut(wipe) {
    const a = auth();
    if (a && enabled()) fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + a.at } }).catch(() => {});
    localStorage.removeItem(AUTH); localStorage.removeItem(META); meta = fresh(null); err = '';
    if (wipe) Object.keys(localAll()).forEach(k => localStorage.removeItem(k));
    emit();
  }
  // 邮件里的链接（确认邮箱 / 重设密码）回到网站时，地址栏 # 后面带着登录信息
  function fromLink() {
    const h = location.hash; if (!h || h.indexOf('access_token=') < 0) return null;
    const p = {}; h.slice(1).split('&').forEach(kv => { const i = kv.indexOf('='); if (i > 0) p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (!p.access_token) return null;
    let uid = '', email = '';
    try { const j = JSON.parse(atob(p.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); uid = j.sub; email = j.email; } catch (e) {}
    keep({ access_token: p.access_token, refresh_token: p.refresh_token, expires_in: p.expires_in, user: { id: uid, email } });
    return p.type || 'login';
  }

  /* ---------- 界面 ---------- */
  function css() {
    if (document.getElementById('cs-css')) return;
    const s = document.createElement('style'); s.id = 'cs-css';
    s.textContent = `.cs-mask{position:fixed;inset:0;background:rgba(30,25,60,.45);z-index:400;display:flex;align-items:flex-end;justify-content:center;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
    .cs-box{background:#FFF8EE;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;border-radius:24px 24px 0 0;padding:18px 18px 28px;color:#3A3060}
    @media(min-width:600px){.cs-mask{align-items:center}.cs-box{border-radius:24px}}
    .cs-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.cs-h b{font-size:1.2rem;font-weight:900}
    .cs-x{border:none;background:#EFE6D8;border-radius:50%;width:34px;height:34px;font-size:1rem;cursor:pointer}
    .cs-card{background:#fff;border-radius:18px;padding:14px 16px;margin-top:10px}
    .cs-p{font-size:.88rem;color:#7A7398;line-height:1.6;margin:6px 0}
    .cs-tabs{display:flex;gap:6px;background:#EFE6D8;border-radius:999px;padding:4px;margin-bottom:12px}
    .cs-tabs button{flex:1;border:none;background:none;border-radius:999px;padding:9px;font-weight:800;font-size:.95rem;cursor:pointer;color:#7A7398;font-family:inherit}
    .cs-tabs button.on{background:#fff;color:#3A3060;box-shadow:0 2px 6px rgba(0,0,0,.08)}
    .cs-in{width:100%;box-sizing:border-box;border:2px solid #EFE6D8;border-radius:14px;padding:12px 14px;font-size:1rem;margin-top:8px;font-family:inherit;outline:none}.cs-in:focus{border-color:#FF9F43}
    .cs-btn{width:100%;border:none;border-radius:16px;padding:13px;margin-top:12px;font-size:1.02rem;font-weight:900;color:#fff;background:#FF9F43;box-shadow:0 4px 0 #DC8228;cursor:pointer;font-family:inherit}
    .cs-btn.ghost{background:#fff;color:#7A7398;box-shadow:none;border:2px solid #EFE6D8;font-weight:800}.cs-btn.red{background:#fff;color:#D9534F;box-shadow:none;border:2px solid #F3C9C7;font-weight:800}
    .cs-btn:disabled{opacity:.6}.cs-msg{min-height:1.2em;font-size:.88rem;font-weight:700;margin-top:8px}.cs-msg.bad{color:#D9534F}.cs-msg.good{color:#2A8A5F}
    .cs-link{background:none;border:none;color:#7A7398;text-decoration:underline;font-size:.85rem;margin-top:10px;cursor:pointer;font-family:inherit}
    .cs-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#2A8A5F;color:#fff;padding:10px 16px;border-radius:999px;font:700 14px -apple-system,"PingFang SC",sans-serif;z-index:420;box-shadow:0 4px 14px rgba(0,0,0,.2)}`;
    document.head.appendChild(s);
  }
  function toast(t) { css(); const d = document.createElement('div'); d.className = 'cs-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
  const ago = t => { if (!t) return '还没有同步过'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? '刚刚' : s < 3600 ? Math.round(s / 60) + ' 分钟前' : s < 86400 ? Math.round(s / 3600) + ' 小时前' : new Date(t).toLocaleString(); };

  function open(view) {
    css();
    const old = document.querySelector('.cs-mask'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'cs-mask';
    m.innerHTML = '<div class="cs-box"></div>'; document.body.appendChild(m);
    m.onclick = e => { if (e.target === m) m.remove(); };
    const box = m.querySelector('.cs-box'), a = auth();
    const head = `<div class="cs-h"><b>☁️ 家长账号 · 多设备同步</b><button class="cs-x">✕</button></div>`;
    const bind = () => { box.querySelector('.cs-x').onclick = () => m.remove(); };
    const q = s => box.querySelector(s);
    const busyBtn = async (btn, fn) => { const msg = q('.cs-msg'); btn.disabled = true; msg.className = 'cs-msg'; msg.textContent = '请稍候…';
      try { await fn(msg); } catch (e) { msg.className = 'cs-msg bad'; msg.textContent = ZH(e.message || String(e)); } finally { btn.disabled = false; } };

    if (!enabled()) {
      box.innerHTML = head + `<div class="cs-card"><p class="cs-p">云同步还没有开通。开通后，用家长账号登录，电脑和手机上的学习进度就会自动保持一致。</p></div>`;
      return bind();
    }
    if (view === 'newpw') {
      box.innerHTML = head + `<div class="cs-card"><p class="cs-p">请设置新的密码（至少 6 位）。</p>
        <input class="cs-in" id="cs-pw" type="password" autocomplete="new-password" placeholder="新密码"><button class="cs-btn" id="cs-go">保存新密码</button><div class="cs-msg"></div></div>`;
      bind();
      q('#cs-go').onclick = () => busyBtn(q('#cs-go'), async msg => { const pw = q('#cs-pw').value; if (pw.length < 6) throw new Error('密码至少 6 位');
        await setPassword(pw); msg.className = 'cs-msg good'; msg.textContent = '新密码已保存，已登录'; setTimeout(() => { m.remove(); go(); }, 900); });
      return;
    }
    if (a) {
      box.innerHTML = head + `<div class="cs-card"><p class="cs-p">已登录：<b style="color:#3A3060">${(a.email || '').replace(/</g, '&lt;')}</b></p>
          <p class="cs-p">上次同步：<b id="cs-last">${ago(meta.last)}</b>${err ? `<br><span style="color:#D9534F">⚠️ ${err}</span>` : ''}</p>
          <button class="cs-btn" id="cs-now">🔄 立即同步</button><div class="cs-msg"></div></div>
        <div class="cs-card"><p class="cs-p">另一台设备登录时提示密码不对？可以在这里重新设一个密码，再去那台设备用新密码登录。</p>
          <input class="cs-in" id="cs-npw" type="text" autocomplete="new-password" autocapitalize="none" spellcheck="false" placeholder="新密码（至少 6 位，建议只用英文字母和数字）">
          <button class="cs-btn ghost" id="cs-setpw">修改密码</button><div class="cs-msg" id="cs-pmsg"></div></div>
        <div class="cs-card"><p class="cs-p">在另一台电脑或手机上打开 <b>eps-nvh-tools.com</b>，点首页右上角的 ☁️，用同一个账号登录，两边的进度就会合在一起，之后自动保持一致。</p>
          <p class="cs-p">每次打开页面会先取回最新进度，学习中每分钟、切到后台时自动上传。</p></div>
        <div class="cs-card"><button class="cs-btn ghost" id="cs-out" style="margin-top:0">退出登录（这台设备上的进度保留）</button>
          <button class="cs-btn red" id="cs-wipe">退出并清除这台设备上的进度</button>
          <p class="cs-p">换给别的小朋友用这台设备时，选"退出并清除"，再用他自己的账号登录。账号里的进度不会被删除。</p></div>`;
      bind();
      q('#cs-now').onclick = () => busyBtn(q('#cs-now'), async msg => { const r = await sync(() => true);
        if (r.error) throw new Error(r.error);
        msg.className = 'cs-msg good'; msg.textContent = r.applied ? '已取回另一台设备的进度，正在刷新…' : '已经是最新的啦 ✓'; q('#cs-last').textContent = ago(meta.last);
        if (r.reload) setTimeout(() => location.reload(), 800); });
      q('#cs-setpw').onclick = async () => { const pm = q('#cs-pmsg'), pw = q('#cs-npw').value.trim(), btn = q('#cs-setpw');
        if (pw.length < 6) { pm.className = 'cs-msg bad'; pm.textContent = '密码至少 6 位'; return; }
        if (/[^\x21-\x7e]/.test(pw)) { pm.className = 'cs-msg bad'; pm.textContent = '密码里有中文、全角字符或空格，请只用英文字母、数字和符号'; return; }
        btn.disabled = true; pm.className = 'cs-msg'; pm.textContent = '请稍候…';
        try { await setPassword(pw); pm.className = 'cs-msg good'; pm.textContent = '新密码已保存 ✓ 去另一台设备用「' + pw + '」登录吧'; q('#cs-npw').value = ''; }
        catch (e) { pm.className = 'cs-msg bad'; pm.textContent = /same|different/i.test(e.message) ? '新密码和原来的一样，可以直接用它登录' : ZH(e.message || String(e)); }
        finally { btn.disabled = false; } };
      q('#cs-out').onclick = () => { signOut(false); m.remove(); toast('已退出登录'); };
      q('#cs-wipe').onclick = () => { if (!confirm('确定清除这台设备上的学习进度吗？\n（账号里已经同步的进度不会被删除，重新登录就能取回）')) return; signOut(true); location.reload(); };
      return;
    }
    let tab = view === 'up' ? 'up' : 'in'; let keepPw = '';
    const draw = () => {
      box.innerHTML = head + `<div class="cs-card">
          <div class="cs-tabs"><button data-t="in" class="${tab === 'in' ? 'on' : ''}">登录</button><button data-t="up" class="${tab === 'up' ? 'on' : ''}">注册新账号</button></div>
          <input class="cs-in" id="cs-em" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="家长邮箱" value="${((q('#cs-em') || {}).value || '').replace(/"/g, '&quot;')}">
          <input class="cs-in" id="cs-pw" type="password" autocapitalize="none" spellcheck="false" autocomplete="${tab === 'up' ? 'new-password' : 'current-password'}" placeholder="${tab === 'up' ? '设置密码（至少 6 位）' : '密码'}" value="${keepPw.replace(/"/g, '&quot;')}">
          <label class="cs-p" style="display:flex;align-items:center;gap:6px;margin-top:8px;cursor:pointer"><input type="checkbox" id="cs-show"> 显示密码（检查有没有输错、有没有变成大写或全角）</label>
          ${tab === 'in' ? '<p class="cs-p" style="margin-top:10px">第一次用？请先点上面的<b>「注册新账号」</b>。</p>' : ''}
          <button class="cs-btn" id="cs-go">${tab === 'up' ? '注册并开始同步' : '登录并同步'}</button><div class="cs-msg"></div>
          ${tab === 'in' ? '<button class="cs-link" id="cs-forgot">忘记密码？</button>' : ''}</div>
        <div class="cs-card"><p class="cs-p">一个账号对应一个孩子的学习进度。电脑、手机用同一个账号登录，进度就会自动保持一致。</p>
          <p class="cs-p">登录时，这台设备上已有的进度会和账号里的<b>合并</b>，两边学过的内容都会保留。</p></div>`;
      bind();
      keepPw = '';
      q('#cs-show').onchange = e => { q('#cs-pw').type = e.target.checked ? 'text' : 'password'; };
      box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { keepPw = q('#cs-pw').value; tab = b.dataset.t; draw(); });
      q('#cs-go').onclick = () => busyBtn(q('#cs-go'), async msg => {
        const em = q('#cs-em').value.trim().toLowerCase(), pw = q('#cs-pw').value;
        if (!/^\S+@\S+\.\S+$/.test(em)) throw new Error('邮箱格式不对'); if (pw.length < 6) throw new Error('密码至少 6 位');
        if (tab === 'up') { const r = await signUp(em, pw); if (r.confirm) { msg.className = 'cs-msg good'; msg.textContent = '注册成功！请到邮箱里点确认链接，确认后回到这里登录。'; return; } }
        else {
          try { await signIn(em, pw); }
          catch (e) {
            if (!/invalid login|invalid_credentials/i.test(e.message || '')) throw e;
            // 最常见的情况：这个邮箱还没注册过（面板默认在"登录"）→ 直接给一个"用这个邮箱注册"的按钮
            msg.className = 'cs-msg bad';
            msg.innerHTML = '邮箱或密码不对。<br>还没注册过的话，点下面的按钮用这个邮箱注册；注册过但忘了密码，点「忘记密码」。'
              + '<button class="cs-btn ghost" id="cs-toup" style="margin-top:8px">用这个邮箱注册新账号</button>';
            q('#cs-toup').onclick = () => { keepPw = pw; tab = 'up'; draw(); q('#cs-go').click(); };
            return;
          }
        }
        msg.textContent = '登录成功，正在同步…';
        const r = await sync(() => true); if (r.error) throw new Error(r.error);
        msg.className = 'cs-msg good'; msg.textContent = r.applied ? '同步好啦，正在刷新…' : '同步好啦 ✓';
        setTimeout(() => { if (r.reload) location.reload(); else { m.remove(); emit(); } }, 900);
      });
      if (q('#cs-forgot')) q('#cs-forgot').onclick = () => busyBtn(q('#cs-forgot'), async msg => {
        const em = q('#cs-em').value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) throw new Error('先在上面填好注册时用的邮箱');
        await recover(em); msg.className = 'cs-msg good'; msg.textContent = '已发送重设密码的邮件，请到邮箱里点链接。'; });
    };
    draw();
  }

  /* ---------- 自动同步 ---------- */
  let lastTouch = 0, since = Date.now();
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastTouch = Date.now(); }, { capture: true, passive: true }));
  // 只有页面刚打开、还没点过（或刚切回来）时才自动刷新页面，学到一半不会被打断
  const canReload = () => {
    if (lastTouch > since) return false;
    try { const t = +sessionStorage.getItem('sync_rl') || 0; if (Date.now() - t < 15000) return false; sessionStorage.setItem('sync_rl', Date.now()); } catch (e) {}
    return true;
  };
  function go() {
    return sync(canReload).then(r => {
      if (r.reload) location.reload();
      else if (r.applied) toast('☁️ 已同步另一台设备的进度');
      return r;
    });
  }
  function start() {
    const link = enabled() ? fromLink() : null;
    if (link === 'recovery') { open('newpw'); return; }
    if (link) toast('邮箱已确认，已登录 ✓');
    emit();
    if (!enabled() || !auth()) return;
    go();
    setInterval(() => { if (document.visibilityState === 'visible' && auth() && stamp()) sync(); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!auth()) return;
      if (document.visibilityState === 'hidden') quickPush();
      else { since = Date.now(); go(); }
    });
    addEventListener('pagehide', quickPush);
  }

  window.CloudSync = {
    open, sync: () => sync(() => false), signIn, signUp, signOut,
    state: () => { const a = auth(); return { enabled: enabled(), email: a ? a.email : '', last: meta.last, err }; },
    _cfg: CFG, _merge: merge,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

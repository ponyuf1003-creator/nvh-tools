/* 学习乐园 · 家长账号 + 多设备同步
 * 进度平时仍然存在每台设备自己的 localStorage 里（离线也能学），
 * 登录家长账号后：打开页面先从云端取回其他设备的进度并合并，学习中每分钟、切到后台时把本机进度传上去。
 * 后台用 Supabase。一个孩子一个账号，用「用户名 + 密码」登录（内部登录名是 用户名@eps-nvh-tools.com）；
 * 孩子昵称、头像、家长密码等存在 profiles 表；进度一个账号一行：{ keys: { 存储键: { v: 值, t: 改动时间 } } }。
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
  const ZH = m => /logins are disabled|provider_disabled|signups not allowed/i.test(m) ? '后台的登录功能被关掉了：请在 Supabase 后台打开 Email 登录'
    : /invalid login|invalid_credentials/i.test(m) ? '用户名或密码不对'
    : /already registered|already exists|already been registered|user_already_exists|email_exists/i.test(m) ? '这个用户名已经有人用了，换一个吧'
    : /database error/i.test(m) ? '这个用户名不能用，换一个吧'
    : /not confirmed/i.test(m) ? '账号还没确认：请先到邮箱里点确认链接'
    : /password.*(6|short|weak|character)/i.test(m) ? '密码太简单了：至少 8 位，只用英文字母、数字和符号'
    : /valid email|invalid.*email|email.*invalid/i.test(m) ? '后台不接受这个登录名（' + m + '）'
    : /rate limit|too many/i.test(m) ? '操作太频繁了，请过几分钟再试'
    : /failed to fetch|network|load failed/i.test(m) ? '连不上同步服务器，请检查网络' : m;

  /* ---------- 合并 ---------- */
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  function deep(a, b, aNewer) {
    if (isObj(a) && isObj(b)) {
      // 带 _u（改动时间）的小记录是一个整体：两边都有就整条取新的，不能各取最大（否则「忘了、退回重学」会被旧的一边盖掉）
      if (typeof a._u === 'number' && typeof b._u === 'number') return a._u >= b._u ? a : b;
      const o = {};
      new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => { o[k] = !(k in b) ? a[k] : !(k in a) ? b[k]
        : k === 'settings' ? (aNewer ? a[k] : b[k])      // 家长的计划设置：整体以较新的一次为准
        : k === 'since' && typeof a[k] === 'string' && typeof b[k] === 'string' ? (a[k] < b[k] ? a[k] : b[k])   // 开始打卡的日期：取早的一边
        : deep(a[k], b[k], aNewer); });
      // 英语：day（这一课的第几天）跟着学得更靠前的那一课走，不能各取最大，否则会跳过新课的第 1 天
      if (typeof a.cur === 'number' && typeof b.cur === 'number' && a.cur !== b.cur) { const w = a.cur > b.cur ? a : b;
        ['day', 'label', 'nextMode'].forEach(k => { if (k in w) o[k] = w[k]; }); }
      return o;
    }
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);   // 星星、已学到第几课、学习秒数……取大的
    if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;          // 读过、拿到勋章、完成……有一边做过就算
    return aNewer ? a : b;                                                          // 其他（文字、列表、设置）按较新的一边
  }
  /* 设置（学习计划、每天几个字……）不能只看哪台设备的记录更新：新设备一打开就写了一份默认计划，
   * 一直开着的旧页面每学一会儿也会写一次，都会显得"更新"，把家长改过的设置盖掉。
   * 所以和上次同步时的设置（base）逐项比：哪边改过听哪边的，两边都改过才看时间。 */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function three(l, r, b, lNewer) {
    if (same(l, r) || same(r, b)) return l;
    if (same(l, b)) return r;
    if (!isObj(l) || !isObj(r)) return lNewer ? l : r;
    const o = {}, B = isObj(b) ? b : {};
    new Set(Object.keys(l).concat(Object.keys(r))).forEach(k => { const v = three(l[k], r[k], B[k], lNewer); if (v !== undefined) o[k] = v; });
    return o;
  }
  const setOf = v => { if (!v || v.indexOf('"settings"') < 0) return null; try { const o = JSON.parse(v); return isObj(o) && isObj(o.settings) ? o.settings : null; } catch (e) { return null; } };
  // base：上次同步时的设置；first：这台设备第一次登录这个账号，设置一律用账号里的
  function merge(l, r, lNewer, base, first) {
    try {
      const a = JSON.parse(l), b = JSON.parse(r), o = deep(a, b, lNewer);
      if (isObj(a) && isObj(b) && isObj(a.settings) && isObj(b.settings)) {
        if (first) o.settings = b.settings; else if (base) o.settings = three(a.settings, b.settings, base, lNewer);
      }
      return JSON.stringify(o);
    } catch (e) { return lNewer ? l : r; }
  }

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
        if (window.ProgressBackup) ProgressBackup.fromCloud(R);      // 云端还是旧规则的进度：合并之前先在本机存一份
        const L = localAll(), out = {}, changed = []; let push = false;
        // 刚升级、还没记过设置的设备：本机从上次同步后没动过，就拿现在的设置当作上次的
        if (!meta.set) { meta.set = {}; if (!first) Object.keys(L).forEach(k => { const st = hash(L[k]) === meta.base[k] && setOf(L[k]); if (st) meta.set[k] = st; }); }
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
          else { v = merge(l, r, tl >= tr, meta.set[k], first); t = Math.max(tl, tr); }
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
        meta.base = {}; meta.rt = {}; meta.set = {};
        Object.keys(out).forEach(k => { const st = setOf(out[k].v); if (st) meta.set[k] = st; meta.base[k] = hash(out[k].v); meta.rt[k] = out[k].t; delete meta.lc[k]; });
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
  // 用户名登录：Supabase 只认邮箱，所以每个账号的登录名是内部地址「用户名@eps-nvh-tools.com」（只是个标识，不收发邮件）
  // （不用子域名：Supabase 会检查邮箱的域名在网上是否存在，没有解析记录的子域名会被拒绝）
  const DOMAIN = 'eps-nvh-tools.com', PROF = 'sync_profile', UNL = 'sync_unlock';
  const toEmail = n => { n = String(n || '').trim().toLowerCase(); return n.indexOf('@') >= 0 ? n : n + '@' + DOMAIN; };
  const isInternal = e => String(e || '').toLowerCase().endsWith('@' + DOMAIN);
  const nameOf = e => isInternal(e) ? String(e).split('@')[0].toLowerCase() : '';
  const RESERVED = ['root', 'test', 'system', 'support', 'guest', 'null', 'undefined', 'official', 'service', 'staff', 'help', 'user', 'users', 'xuexi', 'leyuan', 'manager', 'master', 'owner'];
  function checkName(u) {
    if (!/^[a-z][a-z0-9_]{3,15}$/.test(u)) return '用户名要 4–16 位，英文字母开头，只能用英文字母、数字和下划线';
    if (RESERVED.indexOf(u) >= 0 || u.indexOf('admin') === 0) return '这个用户名不能用，换一个吧';
    return '';
  }
  function checkPw(p) {
    if (/[^\x21-\x7e]/.test(p)) return '密码里有中文、全角字符或空格，请只用英文字母、数字和符号';
    if (p.length < 8) return '密码至少 8 位';
    return '';
  }
  const AVATARS = ['🐼', '🐰', '🐱', '🐶', '🦊', '🐻', '🐨', '🐯', '🦁', '🐸', '🐧', '🦄'];
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const pinHash = (uid, pin) => hash('lxly-pin:' + uid + ':' + pin);
  const prof = () => { const p = jget(PROF), a = auth(); return p && a && p.uid === a.uid ? p : null; };
  const hasPin = () => { const p = prof(); return !!(p && p.pin_hash); };
  const unlocked = () => { try { return Date.now() - (+sessionStorage.getItem(UNL) || 0) < 600000; } catch (e) { return false; } };
  const setUnlocked = () => { try { sessionStorage.setItem(UNL, Date.now()); } catch (e) {} };

  // 后台有没有关掉「邮箱确认」（用户名账号收不到确认邮件，必须关掉）
  async function autoOK() { try { const s = await api('/auth/v1/settings'); return !!(s && s.mailer_autoconfirm); } catch (e) { return true; } }
  async function nameTaken(u) {
    try { return !!(await api('/rest/v1/rpc/username_taken', { method: 'POST', body: JSON.stringify({ u }) })); } catch (e) { return false; }
  }
  async function loadProfile() {
    const a = auth(); if (!enabled() || !a) return null;
    try {
      const rows = await api('/rest/v1/profiles?select=username,nickname,avatar,birth_year,parent_email,pin_hash,role,status', {}, await token());
      const p = rows && rows[0];
      if (p) jset(PROF, Object.assign({}, p, { uid: a.uid })); else localStorage.removeItem(PROF);
      emit(); return p || null;
    } catch (e) { return undefined; }   // 没网或后台还没建表：先用本机记住的资料
  }
  async function saveProfile(f) {
    const a = auth();
    const rows = await api('/rest/v1/profiles?id=eq.' + a.uid, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(f) }, await token());
    if (!rows || !rows.length) throw new Error('账号资料还没建好：请先在后台运行建表语句');
    const p = rows[0]; delete p.id; jset(PROF, Object.assign({}, p, { uid: a.uid })); emit(); return p;
  }
  const profFields = (info, uid) => {
    const f = { nickname: info.nickname, avatar: info.avatar, birth_year: info.birth_year, parent_email: info.parent_email };
    if (info.pin) f.pin_hash = pinHash(uid, info.pin);
    if (info.consent) f.consent_at = new Date().toISOString();
    return f;
  };

  async function signUp(user, password, info) {
    user = String(user || '').trim().toLowerCase();
    const bad = checkName(user) || checkPw(password); if (bad) throw new Error(bad);
    if (!(await autoOK())) throw new Error('后台还开着「邮箱确认」，用户名注册要先把它关掉（见设置说明）');
    const b = await api('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: toEmail(user), password,
      data: { nickname: info.nickname, avatar: info.avatar } }) });
    if (!b || !b.access_token) throw new Error('注册没有完成，请稍后再试');
    const a = keep(b);
    try { await saveProfile(profFields(Object.assign({ consent: true }, info), a.uid)); } catch (e) {}   // 资料没存上也不影响登录，可以在账号页补
    return { ok: true };
  }
  async function signIn(user, password) {
    keep(await api('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: toEmail(user), password }) }));
    await loadProfile();
    return { ok: true };
  }
  // 以前用邮箱注册的账号：换成用户名登录。进度、账号 ID 都不变，原来的邮箱记为家长邮箱
  async function migrate(user, info) {
    user = String(user || '').trim().toLowerCase();
    const bad = checkName(user); if (bad) throw new Error(bad);
    const old = auth().email;
    try { await api('/rest/v1/profiles?select=username&limit=1', {}, await token()); }
    catch (e) { throw new Error(e.status >= 400 && e.status < 500 ? '后台还没建账号资料表：请先按说明运行建表语句' : ZH(e.message || String(e))); }
    if (!(await autoOK())) throw new Error('后台还开着「邮箱确认」：请先把它关掉，再设置用户名');
    if (await nameTaken(user)) throw new Error('这个用户名已经有人用了，换一个吧');
    // Supabase 改登录邮箱时一定会给新地址发确认邮件（内部地址收不到），所以网页上改不了，要由管理员在后台改
    if (!migrate.direct) throw new Error('老账号换用户名需要网站管理员在后台操作一次，请联系管理员（你的进度不受影响）');
    const r = await api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ email: toEmail(user) }) }, await token());
    if (!r || String(r.email || '').toLowerCase() !== toEmail(user)) throw new Error('登录名没有改成功（后台可能还开着邮箱确认），请稍后再试');
    const a = keep(await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: auth().rt }) }));
    a.email = toEmail(user); jset(AUTH, a);
    await saveProfile(profFields(Object.assign({ consent: true }, info, { parent_email: info.parent_email || old }), a.uid));
    return { ok: true };
  }
  async function recover(email) {
    await api('/auth/v1/recover', { method: 'POST', body: JSON.stringify({ email, redirect_to: location.origin + '/' }) });
  }
  async function setPassword(password) { await api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, await token()); }
  function signOut(wipe) {
    const a = auth();
    if (a && enabled()) fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + a.at } }).catch(() => {});
    [AUTH, META, PROF].forEach(k => localStorage.removeItem(k)); meta = fresh(null); err = '';
    try { sessionStorage.removeItem(UNL); } catch (e) {}
    if (wipe) Object.keys(localAll()).forEach(k => localStorage.removeItem(k));
    emit();
  }
  // 邮件里的链接（重设密码等）回到网站时，地址栏 # 后面带着登录信息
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
    s.textContent = `.cs-mask{position:fixed;inset:0;background:rgba(30,25,60,.45);z-index:560;display:flex;align-items:flex-end;justify-content:center;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
    .cs-box{background:#FFF8EE;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;border-radius:24px 24px 0 0;padding:18px 18px 28px;color:#3A3060;box-sizing:border-box}
    @media(min-width:600px){.cs-mask{align-items:center}.cs-box{border-radius:24px}}
    .cs-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.cs-h b{font-size:1.2rem;font-weight:900}
    .cs-x{border:none;background:#EFE6D8;border-radius:50%;width:34px;height:34px;font-size:1rem;cursor:pointer}
    .cs-card{background:#fff;border-radius:18px;padding:14px 16px;margin-top:10px}.cs-card.new{border:3px solid #FFD39A}
    .cs-p{font-size:.88rem;color:#7A7398;line-height:1.6;margin:6px 0}.cs-t{font-weight:900;font-size:1rem;margin:0 0 4px}
    .cs-tabs{display:flex;gap:6px;background:#EFE6D8;border-radius:999px;padding:4px;margin-bottom:12px}
    .cs-tabs button{flex:1;border:none;background:none;border-radius:999px;padding:9px;font-weight:800;font-size:.95rem;cursor:pointer;color:#7A7398;font-family:inherit}
    .cs-tabs button.on{background:#fff;color:#3A3060;box-shadow:0 2px 6px rgba(0,0,0,.08)}
    .cs-in{width:100%;box-sizing:border-box;border:2px solid #EFE6D8;border-radius:14px;padding:12px 14px;font-size:1rem;margin-top:8px;font-family:inherit;outline:none;background:#fff;color:#3A3060}.cs-in:focus{border-color:#FF9F43}
    .cs-pin{font-size:1.6rem;letter-spacing:.6em;text-align:center;-webkit-text-security:disc;text-security:disc}
    .cs-lb{display:block;font-size:.85rem;font-weight:800;color:#3A3060;margin:12px 0 -2px}.cs-lb i{font-style:normal;font-weight:600;color:#9A93B5}
    .cs-avs{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.cs-av{border:2px solid #EFE6D8;background:#fff;border-radius:12px;font-size:1.5rem;padding:4px 0;cursor:pointer}.cs-av.on{border-color:#FF9F43;background:#FFF1DE}
    .cs-me{display:flex;align-items:center;gap:12px}.cs-me .a{font-size:2.6rem}.cs-me b{font-size:1.15rem}
    .cs-btn{width:100%;border:none;border-radius:16px;padding:13px;margin-top:12px;font-size:1.02rem;font-weight:900;color:#fff;background:#FF9F43;box-shadow:0 4px 0 #DC8228;cursor:pointer;font-family:inherit}
    .cs-btn.ghost{background:#fff;color:#7A7398;box-shadow:none;border:2px solid #EFE6D8;font-weight:800}.cs-btn.red{background:#fff;color:#D9534F;box-shadow:none;border:2px solid #F3C9C7;font-weight:800}
    .cs-btn:disabled{opacity:.6}.cs-msg{min-height:1.2em;font-size:.88rem;font-weight:700;margin-top:8px}.cs-msg.bad{color:#D9534F}.cs-msg.good{color:#2A8A5F}
    .cs-ck{display:flex;align-items:flex-start;gap:8px;cursor:pointer}.cs-ck input{margin-top:5px}
    .cs-link{background:none;border:none;color:#7A7398;text-decoration:underline;font-size:.85rem;margin-top:10px;cursor:pointer;font-family:inherit}
    .cs-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#2A8A5F;color:#fff;padding:10px 16px;border-radius:999px;font:700 14px -apple-system,"PingFang SC",sans-serif;z-index:420;box-shadow:0 4px 14px rgba(0,0,0,.2)}`;
    document.head.appendChild(s);
  }
  function toast(t) { css(); const d = document.createElement('div'); d.className = 'cs-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
  const ago = t => { if (!t) return '还没有同步过'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? '刚刚' : s < 3600 ? Math.round(s / 60) + ' 分钟前' : s < 86400 ? Math.round(s / 3600) + ' 小时前' : new Date(t).toLocaleString(); };

  // 弹窗外壳；closable=false 时点空白处不关闭（家长密码挡在家长页前面时用）
  function sheet(title, closable, onClose) {
    css();
    const old = document.querySelector('.cs-mask'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'cs-mask';
    m.innerHTML = '<div class="cs-box"></div>'; document.body.appendChild(m);
    const close = () => { m.remove(); if (onClose) onClose(); };
    if (closable !== false) m.onclick = e => { if (e.target === m) close(); };
    const box = m.querySelector('.cs-box'), q = s => box.querySelector(s);
    const head = `<div class="cs-h"><b>${title}</b><button class="cs-x">✕</button></div>`;
    const fill = html => { box.innerHTML = head + html; q('.cs-x').onclick = close; };
    const busyBtn = async (btn, fn, msgSel) => { const msg = q(msgSel || '.cs-msg'); btn.disabled = true; msg.className = 'cs-msg'; msg.textContent = '请稍候…';
      try { await fn(msg); } catch (e) { msg.className = 'cs-msg bad'; msg.textContent = ZH(e.message || String(e)); } finally { btn.disabled = false; } };
    return { m, box, q, fill, close, busyBtn };
  }

  // 孩子资料表单（注册、设置用户名、修改资料共用）
  function yrs(sel) {
    const y = new Date().getFullYear(); let o = '<option value="">孩子出生年份</option>';
    for (let i = y - 2; i >= y - 12; i--) o += `<option value="${i}"${+sel === i ? ' selected' : ''}>${i} 年</option>`;
    return `<select class="cs-in" id="cs-yr">${o}</select>`;
  }
  function profHTML(p, edit) {
    p = p || {};
    const av = AVATARS.indexOf(p.avatar) >= 0 ? p.avatar : AVATARS[0];
    return `<label class="cs-lb" for="cs-nick">孩子昵称 <i>首页上这样称呼孩子，1–8 个字，不要填真实姓名</i></label>
      <input class="cs-in" id="cs-nick" maxlength="8" autocomplete="off" placeholder="例如：朵朵" value="${esc(p.nickname)}">
      <label class="cs-lb">头像</label><div style="height:8px"></div>
      <div class="cs-avs">${AVATARS.map(x => `<button type="button" class="cs-av${x === av ? ' on' : ''}" data-a="${x}">${x}</button>`).join('')}</div>
      <label class="cs-lb" for="cs-yr">孩子出生年份</label>${yrs(p.birth_year)}
      <label class="cs-lb" for="cs-pe">家长邮箱 <i>选填，以后找回密码用</i></label>
      <input class="cs-in" id="cs-pe" type="email" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="例如：mama@qq.com" value="${esc(p.parent_email)}">
      <label class="cs-lb" for="cs-pin">家长密码 <i>${edit ? '4 位数字，不改就留空' : '自己定 4 位数字，进家长区时要输，别告诉孩子'}</i></label>
      <input class="cs-in cs-pin" id="cs-pin" type="text" name="lxly-pin" inputmode="numeric" maxlength="4" autocomplete="off" data-lpignore="true" data-1p-ignore placeholder="····">`;
  }
  function bindProf(q, box) {
    box.querySelectorAll('.cs-av').forEach(b => b.onclick = () => { box.querySelectorAll('.cs-av').forEach(x => x.classList.remove('on')); b.classList.add('on'); });
    q('#cs-pin').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); };
  }
  function readProf(q, edit) {
    const nickname = q('#cs-nick').value.trim(), on = q('.cs-av.on'), by = q('#cs-yr').value,
      pe = q('#cs-pe').value.trim().toLowerCase(), pin = q('#cs-pin').value.trim();
    if (!nickname) throw new Error('请填孩子的昵称');
    if (Array.from(nickname).length > 8) throw new Error('昵称最多 8 个字');
    if (!by) throw new Error('请选孩子的出生年份');
    if (pe && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pe)) throw new Error('家长邮箱格式不对');
    if (!(edit && !pin) && !/^\d{4}$/.test(pin)) throw new Error('家长密码要 4 位数字');
    return { nickname, avatar: on ? on.dataset.a : AVATARS[0], birth_year: +by, parent_email: pe || null, pin };
  }

  // 家长区上锁：设置了家长密码的账号，进家长区先输 4 位数字（输对后 10 分钟内不用再输）
  function gate(ok, cancel, always) {   // always：10 分钟内输过密码也要再输一次（给孩子会碰到的按钮用）
    if (!enabled() || !hasPin() || (unlocked() && !always)) { ok(); return; }
    const S = sheet('🔒 家长密码', !cancel, cancel), q = S.q;
    const draw = () => {
      S.fill(`<div class="cs-card"><p class="cs-p">这里是家长区，请输入 4 位家长密码。</p>
        <input class="cs-in cs-pin" id="cs-gp" type="text" name="lxly-pin" inputmode="numeric" maxlength="4" autocomplete="off" data-lpignore="true" data-1p-ignore>
        <div class="cs-msg"></div><button class="cs-link" id="cs-gf">忘了家长密码？</button></div>`);
      const inp = q('#cs-gp'); setTimeout(() => { try { inp.focus(); } catch (e) {} }, 50);
      inp.oninput = () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 4); if (inp.value.length < 4) return;
        const p = prof();
        if (p && pinHash(auth().uid, inp.value) === p.pin_hash) { setUnlocked(); S.m.remove(); ok(); }
        else { const msg = q('.cs-msg'); msg.className = 'cs-msg bad'; msg.textContent = '密码不对，再试一次'; inp.value = ''; }
      };
      q('#cs-gf').onclick = forgot;
    };
    const forgot = () => {
      S.fill(`<div class="cs-card"><p class="cs-p">输入这个账号的<b>登录密码</b>，验证后重新设置家长密码。</p>
        <input class="cs-in" id="cs-lp" type="password" autocapitalize="none" spellcheck="false" autocomplete="current-password" placeholder="账号登录密码">
        <input class="cs-in cs-pin" id="cs-np" type="text" name="lxly-pin" inputmode="numeric" maxlength="4" autocomplete="off" data-lpignore="true" data-1p-ignore placeholder="新家长密码">
        <button class="cs-btn" id="cs-go">重设家长密码</button><div class="cs-msg"></div><button class="cs-link" id="cs-back">返回</button></div>`);
      q('#cs-np').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); };
      q('#cs-back').onclick = draw;
      q('#cs-go').onclick = () => S.busyBtn(q('#cs-go'), async () => {
        const pin = q('#cs-np').value; if (!/^\d{4}$/.test(pin)) throw new Error('家长密码要 4 位数字');
        try { await api('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: auth().email, password: q('#cs-lp').value }) }); }
        catch (e) { throw new Error(/invalid/i.test(e.message || '') ? '登录密码不对' : e.message); }
        await saveProfile({ pin_hash: pinHash(auth().uid, pin) }); setUnlocked(); S.m.remove(); toast('家长密码已重设 ✓'); ok();
      });
    };
    draw();
  }

  function open(view) {
    const a = auth();
    if (enabled() && a && view !== 'unlocked' && hasPin() && !unlocked()) { gate(() => open('unlocked')); return; }
    const S = sheet('☁️ 账号 · 多设备同步'), q = S.q, busyBtn = S.busyBtn;
    if (!enabled()) { S.fill(`<div class="cs-card"><p class="cs-p">云同步还没有开通。</p></div>`); return; }
    if (view === 'newpw') {
      S.fill(`<div class="cs-card"><p class="cs-p">请设置新的密码（至少 8 位，只用英文字母、数字和符号）。</p>
        <input class="cs-in" id="cs-pw" type="text" autocapitalize="none" spellcheck="false" autocomplete="new-password" placeholder="新密码"><button class="cs-btn" id="cs-go">保存新密码</button><div class="cs-msg"></div></div>`);
      q('#cs-go').onclick = () => busyBtn(q('#cs-go'), async msg => { const pw = q('#cs-pw').value.trim(), bad = checkPw(pw); if (bad) throw new Error(bad);
        await setPassword(pw); msg.className = 'cs-msg good'; msg.textContent = '新密码已保存，已登录'; setTimeout(() => { S.m.remove(); go(); }, 900); });
      return;
    }
    if (a) return panel(S, a);
    loginView(S, view === 'up' ? 'up' : 'in');
  }

  // 已登录：账号信息、同步、设置用户名（老账号）、孩子资料、改密码、切换账号
  function panel(S, a) {
    const q = S.q, busyBtn = S.busyBtn, p = prof() || {}, legacy = !isInternal(a.email), uname = nameOf(a.email);
    S.fill(`
      ${legacy ? `<div class="cs-card new"><p class="cs-t">🆕 换成用户名登录</p>
        <p class="cs-p">现在是用邮箱 <b>${esc(a.email)}</b> 登录。在下面填好后点「设置用户名」，以后电脑、手机都用<b>「用户名 + 原来的登录密码」</b>登录。学习进度不变。</p>
        <label class="cs-lb" for="cs-un">新用户名 <i>以后登录用，4–16 位英文字母或数字，例如 ponyo</i></label>
        <input class="cs-in" id="cs-un" name="lxly-newname" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="16" placeholder="例如：ponyo">
        ${profHTML({ parent_email: a.email })}
        <button class="cs-btn" id="cs-mig">设置用户名</button><div class="cs-msg" id="cs-mmsg"></div></div>` : ''}
      <div class="cs-card"><div class="cs-me"><span class="a">${esc(p.avatar || '☁️')}</span><div>
          <b>${esc(p.nickname || uname || a.email)}</b>
          <p class="cs-p" style="margin:2px 0 0">${uname ? '用户名：<b style="color:#3A3060">' + esc(uname) + '</b>' : '已登录：' + esc(a.email)}</p></div></div>
        <p class="cs-p">上次同步：<b id="cs-last">${ago(meta.last)}</b>${err ? `<br><span style="color:#D9534F">⚠️ ${esc(err)}</span>` : ''}</p>
        <button class="cs-btn" id="cs-now">🔄 立即同步</button><div class="cs-msg" id="cs-smsg"></div>
        <p class="cs-p">在另一台电脑或手机上打开 <b>eps-nvh-tools.com</b>，点首页右上角的 ☁️，用${uname ? '同一个用户名' : '同一个账号'}登录，两边的进度就会自动保持一致。</p></div>
      ${!legacy ? `<div class="cs-card"><p class="cs-t">🧒 孩子资料</p>${profHTML(p, true)}
        <button class="cs-btn ghost" id="cs-prof">保存资料</button><div class="cs-msg" id="cs-fmsg"></div></div>` : ''}
      <div class="cs-card"><p class="cs-t">🔑 修改登录密码</p>
        <input class="cs-in" id="cs-npw" type="text" autocomplete="new-password" autocapitalize="none" spellcheck="false" placeholder="新密码（至少 8 位，只用英文字母、数字和符号）">
        <button class="cs-btn ghost" id="cs-setpw">修改密码</button><div class="cs-msg" id="cs-pmsg"></div></div>
      <div class="cs-card"><button class="cs-btn ghost" id="cs-sw" style="margin-top:0">👥 切换到另一个孩子的账号</button>
        <p class="cs-p">会先把这台设备的进度传上去，再清空这台设备，然后登录另一个账号。账号里的进度不会被删除。</p>
        <button class="cs-btn red" id="cs-out">退出登录（这台设备上的进度保留）</button><div class="cs-msg" id="cs-omsg"></div></div>`);
    if (legacy) {
      bindProf(q, q('.cs-card.new'));
      q('#cs-mig').onclick = () => busyBtn(q('#cs-mig'), async msg => {
        const info = readProf(q); await migrate(q('#cs-un').value, info); setUnlocked();
        msg.className = 'cs-msg good'; msg.textContent = '设置好了 ✓ 以后用「' + nameOf(auth().email) + '」登录';
        setTimeout(() => open('unlocked'), 1500);
      }, '#cs-mmsg');
    } else {
      bindProf(q, q('#cs-prof').parentNode);
      q('#cs-prof').onclick = () => busyBtn(q('#cs-prof'), async msg => {
        const info = readProf(q, true), f = profFields(info, a.uid); if (!info.pin) delete f.pin_hash;
        await saveProfile(f); msg.className = 'cs-msg good'; msg.textContent = '资料已保存 ✓'; q('#cs-pin').value = '';
      }, '#cs-fmsg');
    }
    q('#cs-now').onclick = () => busyBtn(q('#cs-now'), async msg => { const r = await sync(() => true);
      if (r.error) throw new Error(r.error); loadProfile();
      msg.className = 'cs-msg good'; msg.textContent = r.applied ? '已取回另一台设备的进度，正在刷新…' : '已经是最新的啦 ✓'; q('#cs-last').textContent = ago(meta.last);
      if (r.reload) setTimeout(() => location.reload(), 800); }, '#cs-smsg');
    q('#cs-setpw').onclick = () => busyBtn(q('#cs-setpw'), async msg => {
      const pw = q('#cs-npw').value.trim(), bad = checkPw(pw); if (bad) throw new Error(bad);
      try { await setPassword(pw); } catch (e) { if (/same|different/i.test(e.message || '')) throw new Error('新密码和原来的一样，可以直接用它登录'); throw e; }
      msg.className = 'cs-msg good'; msg.textContent = '新密码已保存 ✓ 另一台设备请用新密码登录'; q('#cs-npw').value = '';
    }, '#cs-pmsg');
    q('#cs-out').onclick = () => { signOut(false); S.m.remove(); toast('已退出登录'); };
    q('#cs-sw').onclick = () => busyBtn(q('#cs-sw'), async msg => {
      msg.textContent = '正在把这台设备的进度传上去…';
      const r = await sync(() => false);
      if (r.error && !confirm('这台设备上最新的进度没有传上去（' + r.error + '）。\n现在切换的话，没传上去的部分会丢失。仍然要切换吗？')) { msg.textContent = ''; return; }
      signOut(true); try { sessionStorage.setItem('sync_open', 'in'); } catch (e) {}
      location.reload();
    }, '#cs-omsg');
  }

  // 没登录：登录 / 注册新账号
  function loginView(S, tab) {
    const q = S.q, busyBtn = S.busyBtn; let kept = { un: '', pw: '' };
    const draw = () => {
      const up = tab === 'up';
      S.fill(`<div class="cs-card">
          <div class="cs-tabs"><button data-t="in" class="${up ? '' : 'on'}">登录</button><button data-t="up" class="${up ? 'on' : ''}">注册新账号</button></div>
          ${up ? '<label class="cs-lb" for="cs-un" style="margin-top:0">用户名 <i>以后登录用，4–16 位，英文字母开头</i></label>' : ''}
          <input class="cs-in" id="cs-un" autocapitalize="none" autocomplete="${up ? 'off' : 'username'}" spellcheck="false" placeholder="${up ? '例如：duoduo' : '用户名'}" value="${esc(kept.un)}">
          ${up ? '<div class="cs-msg" id="cs-unm" style="margin-top:4px"></div>' : ''}
          <input class="cs-in" id="cs-pw" type="password" autocapitalize="none" spellcheck="false" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? '设置密码（至少 8 位，只用英文字母、数字和符号）' : '密码'}" value="${esc(kept.pw)}">
          <label class="cs-p cs-ck" style="margin-top:8px"><input type="checkbox" id="cs-show"> 显示密码（检查有没有输错、有没有变成大写或全角）</label>
          ${up ? `<p class="cs-t" style="margin-top:14px">🧒 孩子资料</p>${profHTML({})}
            <label class="cs-p cs-ck"><input type="checkbox" id="cs-ok"> 我是孩子的家长 / 监护人，同意网站保存孩子的昵称、出生年份和学习进度，用于多设备同步。</label>`
            : '<p class="cs-p" style="margin-top:10px">第一次用？请点上面的<b>「注册新账号」</b>。以前用邮箱注册的，在这里填邮箱登录。</p>'}
          <button class="cs-btn" id="cs-go">${up ? '注册并开始同步' : '登录并同步'}</button><div class="cs-msg" id="cs-gmsg"></div>
          ${up ? '' : '<button class="cs-link" id="cs-forgot">忘记密码？</button>'}</div>
        <div class="cs-card"><p class="cs-p">一个孩子一个账号。电脑、手机用同一个用户名登录，学习进度就会自动保持一致。</p>
          <p class="cs-p">登录时，这台设备上已有的进度会和账号里的<b>合并</b>，两边学过的内容都会保留。</p></div>`);
      kept = { un: '', pw: '' };
      q('#cs-show').onchange = e => { q('#cs-pw').type = e.target.checked ? 'text' : 'password'; };
      S.box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { kept = { un: q('#cs-un').value, pw: q('#cs-pw').value }; tab = b.dataset.t; draw(); });
      if (up) {
        bindProf(q, S.box);
        q('#cs-un').onblur = async () => {
          const u = q('#cs-un').value.trim().toLowerCase(), m = q('#cs-unm'); if (!u) { m.textContent = ''; return; }
          const bad = checkName(u); if (bad) { m.className = 'cs-msg bad'; m.textContent = bad; return; }
          const t = await nameTaken(u); if (q('#cs-un') && q('#cs-un').value.trim().toLowerCase() === u) { m.className = 'cs-msg ' + (t ? 'bad' : 'good'); m.textContent = t ? '这个用户名已经有人用了，换一个吧' : '✓ 可以用'; }
        };
      }
      q('#cs-go').onclick = () => busyBtn(q('#cs-go'), async msg => {
        const un = q('#cs-un').value.trim(), pw = q('#cs-pw').value;
        if (up) {
          const bad = checkName(un.toLowerCase()) || checkPw(pw); if (bad) throw new Error(bad);
          const info = readProf(q);
          if (!q('#cs-ok').checked) throw new Error('请先勾选家长 / 监护人同意');
          if (await nameTaken(un.toLowerCase())) throw new Error('这个用户名已经有人用了，换一个吧');
          await signUp(un, pw, info); setUnlocked();
        } else {
          if (!un) throw new Error('请填用户名'); if (!pw) throw new Error('请填密码');
          try { await signIn(un, pw); setUnlocked(); }
          catch (e) {
            if (!/invalid login|invalid_credentials/i.test(e.message || '')) throw e;
            msg.className = 'cs-msg bad';
            msg.innerHTML = '用户名或密码不对。<br>还没有账号的话，点下面的按钮注册；忘了密码，点「忘记密码」。'
              + '<button class="cs-btn ghost" id="cs-toup" style="margin-top:8px">注册新账号</button>';
            q('#cs-toup').onclick = () => { kept = { un: un.indexOf('@') < 0 ? un : '', pw }; tab = 'up'; draw(); };
            return;
          }
        }
        msg.textContent = (up ? '注册成功' : '登录成功') + '，正在同步…';
        const r = await sync(() => true); if (r.error) throw new Error(r.error);
        msg.className = 'cs-msg good'; msg.textContent = r.applied ? '同步好啦，正在刷新…' : '同步好啦 ✓';
        setTimeout(() => { if (r.reload) location.reload(); else { S.m.remove(); emit(); } }, 900);
      }, '#cs-gmsg');
      if (q('#cs-forgot')) q('#cs-forgot').onclick = () => busyBtn(q('#cs-forgot'), async msg => {
        const un = q('#cs-un').value.trim();
        if (un.indexOf('@') > 0) { await recover(un); msg.className = 'cs-msg good'; msg.textContent = '已发送重设密码的邮件，请到邮箱里点链接。'; return; }
        msg.className = 'cs-msg';
        msg.innerHTML = '用户名账号暂时不能通过邮件找回密码：<br>① 如果有已经登录的设备，在那台设备上点 ☁️ →「修改登录密码」；<br>② 都没有登录的话，请联系网站管理员帮忙重设。';
      }, '#cs-gmsg');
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
  /* ---------- 访问量：只给「今天的次数」加一，不带账号、不带任何编号（后台见 visit_daily） ----------
   * 没开通、断网、被拦都不影响使用，也不提示 */
  function visit() {
    try {
      if (!/^(www\.)?eps-nvh-tools\.com$/.test(location.hostname) || window.SP_PREVIEW || navigator.webdriver || /bot|spider|crawl|headless/i.test(navigator.userAgent)) return;
      const p = (location.pathname.match(/^\/(hanzi|math|english|pinyin|explore)\//) || [, 'home'])[1];
      const now = Date.now(), k = 'sync_vis:' + location.pathname;
      if (now - (+sessionStorage.getItem(k) || 0) < 30000) return;      // 同步后自动刷新、连点刷新只算一次
      sessionStorage.setItem(k, now);
      const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10), seen = localStorage.getItem('sync_seen');   // 和后台一样按北京时间分天
      const touch = matchMedia('(pointer:coarse)').matches, d = !touch ? 'pc' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
      api('/rest/v1/rpc/track_visit', { method: 'POST', keepalive: true, body: JSON.stringify({ p, d, v: seen !== day, f: !seen }) })
        .then(() => localStorage.setItem('sync_seen', day)).catch(() => {});
    } catch (e) {}
  }
  const isAdmin = () => (prof() || {}).role === 'admin';      // 只决定按钮显不显示；数据给不给由后台判断
  async function stats() {
    try { return await api('/rest/v1/rpc/visit_stats', { method: 'POST', body: '{}' }, await token()); }
    catch (e) { throw new Error(e.status === 404 ? '后台还没开通访问统计' : e.code === '42501' || e.status === 403 ? '这个账号不是管理员' : ZH(e.message || String(e))); }
  }
  function start() {
    visit();
    const link = enabled() ? fromLink() : null;
    if (link === 'recovery') { open('newpw'); return; }
    if (link) toast('已登录 ✓');
    let want = ''; try { want = sessionStorage.getItem('sync_open') || ''; sessionStorage.removeItem('sync_open'); } catch (e) {}
    if (want && enabled() && !auth()) open(want);
    emit();
    if (!enabled() || !auth()) return;
    go(); loadProfile();
    setInterval(() => { if (document.visibilityState === 'visible' && auth() && stamp()) sync(); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!auth()) return;
      if (document.visibilityState === 'hidden') quickPush();
      else { since = Date.now(); go(); }
    });
    addEventListener('pagehide', quickPush);
  }

  window.CloudSync = {
    stats, isAdmin,
    open, gate, sync: () => sync(() => false), signIn, signUp, signOut, migrate,
    state: () => { const a = auth(), p = prof() || {}; const email = a ? a.email : '';
      return { enabled: enabled(), email, username: nameOf(email), legacy: !!email && !isInternal(email), nickname: p.nickname || '', avatar: p.avatar || '', pin: hasPin(), last: meta.last, err }; },
    _cfg: CFG, _merge: merge,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

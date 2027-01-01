/* 学习乐园 · 每日学习计划（所有页面共用）
 * 门户页：提供数据接口，由门户渲染"今日计划 / 打卡日历 / 家长设置"
 * 模块页：<script src="../common/plan.js" data-module="hanzi"></script>
 *        自动计时（只在页面可见时计）、到计划时长提醒、到上限提示休息、
 *        完成一项后语音提示并自动去下一项
 * 探索博物馆：不进每日计划，是完成计划后的奖励——完成前锁住，每天最多 30 分钟，到点自动回首页
 */
// 家长账号多设备同步：所有页面都通过 plan.js 顺带加载 common/sync.js
(function () { try { const me = document.currentScript; if (me && me.src && !window.CloudSync && !document.getElementById('cs-js')) {
  const s = document.createElement('script'); s.id = 'cs-js'; s.src = new URL('sync.js', me.src).href; document.head.appendChild(s); } } catch (e) {} })();
(function () {
  const PKEY = 'study_plan_v1';
  const MODS = {
    hanzi:   { name: '识字岛',     icon: '🏝️', url: 'hanzi/',                  color: '#FF9F43' },
    pinyin:  { name: '拼音星球',   icon: '🚀', url: 'pinyin/',                 color: '#7B61FF' },
    math:    { name: '数学王国',   icon: '🔢', url: 'math/',                   color: '#3FA25C' },
    english: { name: '英语乐园',   icon: '🦉', url: 'english/phonics_daily.html', color: '#7C3AED' },
    explore: { name: '探索博物馆', icon: '🔭', url: 'explore/',                color: '#3E6FE0' },
  };
  const ORDER = ['hanzi', 'math', 'english', 'pinyin', 'explore'];   // 门户"自由选择"的顺序
  const PLAN = ['hanzi', 'math', 'english', 'pinyin'];               // 可以排进每日计划的模块，也是一天里的学习顺序
  // 默认每周计划：每天 2 项、每项 10–15 分钟，每个科目每周 4 次，周日休息；拼音暂不安排
  const DEFAULT = {
    v: 2, mode: 'week',
    week: { 1: ['hanzi', 'english'], 2: ['hanzi', 'math'], 3: ['math', 'english'], 4: ['hanzi', 'english'],
            5: ['hanzi', 'math'], 6: ['math', 'english'], 0: [] },
    daily: ['hanzi', 'english'],   // "每天一样"模式用的安排
    days: {},                      // 家长单独调整的日子：date -> [模块]（空数组 = 这天休息）
    mins: { hanzi: 15, pinyin: 15, math: 15, english: 15 },
    cap: 20,                       // 单项上限（分钟），家长可按住按钮再加 5 分钟
    exploreCap: 30,                // 探索博物馆每天上限（分钟），到点自动退出，不能延长
    dayCap: 60,                    // 全天合计上限（分钟，学习 + 博物馆），999 = 不限
  };
  const clone = o => JSON.parse(JSON.stringify(o));

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  let P = null;
  function load(force) {
    if (P && !force) return P;
    P = read(PKEY) || {};
    let s = P.settings || clone(DEFAULT);
    if (!s.v || s.v < 2) {   // 旧版计划（每天 3 项、含拼音和博物馆）→ 换成新的默认安排，保留鼓励语音和上限设置
      s = Object.assign(clone(DEFAULT), { cap: s.cap || DEFAULT.cap, cheer: s.cheer });
    }
    s.week = s.week || clone(DEFAULT.week);
    s.daily = s.daily || clone(DEFAULT.daily);
    s.days = s.days || {};
    s.mode = s.mode || 'week';
    s.mins = Object.assign({}, DEFAULT.mins, s.mins || {});
    s.cap = s.cap || DEFAULT.cap;
    s.exploreCap = Math.min(30, s.exploreCap || DEFAULT.exploreCap);
    s.dayCap = s.dayCap || DEFAULT.dayCap;
    P.settings = s;
    P.time = P.time || {};      // date -> {mod: 秒}
    P.manual = P.manual || {};  // date -> {mod: true}  家长手动打卡
    P.days = P.days || {};      // date -> {planned:[], done:[]}  打卡记录
    P.flags = P.flags || {};    // date -> {mod: 完成提示过, exploreOpen: 家长今天直接开放博物馆}
    P.since = P.since || today(); // 开始使用计划的日期，之前的日子不计入打卡
    // 2026-12 修复：新设备第一次同步时，开始日期曾被换成新设备的"今天"，之前打过卡的日子在日历上变成空白
    //   → 开始日期不晚于最早的一条打卡 / 计时记录
    [P.days, P.time, P.manual].forEach(o => Object.keys(o).forEach(dt => { if (/^\d{4}-\d\d-\d\d$/.test(dt) && dt < P.since) P.since = dt; }));
    // 2026-12 修复：英语拼读课以前做到一半会被时间上限打断、记不上完成，12 月 14、15 日计划里的英语补记为完成
    if (!P.flags.fixEn1212) {
      P.flags.fixEn1212 = true;
      ['2026-12-14', '2026-12-15'].forEach(dt => {
        if (dt >= today() || dt < P.since) return;
        const r = P.days[dt] || (P.days[dt] = { planned: planFor(dt), done: [] });
        if (!r.planned.includes('english') || r.done.includes('english')) return;
        P.manual[dt] = P.manual[dt] || {}; P.manual[dt].english = true;
        r.done = PLAN.filter(m => m === 'english' || r.done.includes(m));
      });
      save();
    }
    return P;
  }
  function save() { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) {} }

  // 某一天的计划：家长单独调整过的优先，否则按"每天一样"或"每周模板"
  function planFor(date) {
    const s = load().settings;
    const list = Object.prototype.hasOwnProperty.call(s.days, date) ? s.days[date]
      : s.mode === 'daily' ? s.daily : s.week[parse(date).getDay()];
    return PLAN.filter(m => (list || []).includes(m));
  }
  // 某一科下一次排在哪天（14 天内），门户用来说明"今天没安排"
  function nextDay(mod) { for (let i = 1; i <= 14; i++) { const d = shift(today(), i); if (planFor(d).includes(mod)) return d; } return null; }
  const isCustom = date => Object.prototype.hasOwnProperty.call(load().settings.days, date);
  function setDay(date, list) {   // list = null → 恢复默认
    load(); if (list) P.settings.days[date] = PLAN.filter(m => list.includes(m)); else delete P.settings.days[date];
    save(); if (date === today()) syncToday();
  }

  /* ---------- 各模块"今天完成了没有" ---------- */
  function srsDue(s, filter) {
    if (!s || !s.srs) return 0; const t = today();
    return Object.keys(s.srs).filter(k => (!filter || filter(k)) && !s.srs[k].k && s.srs[k].lv <= 5 && s.srs[k].due && s.srs[k].due <= t).length;
  }
  /* 英语：学完一个单元，下一个有英语的日子要多听一个单元小故事（必做，一天最多一个，没听完顺延）。
     排队名单 phonics_daily_v1.stories 由拼读课写入：id -> { d: 学完单元的日期, i: 单元最后一课的序号, zh: 故事名 } */
  function englishStory(d) {
    d = d || today();
    const ph = read('phonics_daily_v1') || {}, ls = read('listen_v1') || {}, q = ph.stories || {}, stars = ls.stars || {}, on = ls.on || {};
    const ids = Object.keys(q).filter(k => q[k].d < d && (ph.cur || 0) > q[k].i).sort((a, b) => q[a].i - q[b].i);   // 学完当天不加任务；还锁着的不排
    const id = ids.find(k => stars[k] && on[k] === d) || ids.find(k => !stars[k]);
    return id ? { id, zh: q[id].zh, done: !!stars[id] } : null;
  }
  /* 今天这一项由哪几步组成、各完成了没有 —— 门户卡片显示的清单和"完成"判定用的是同一份 */
  function steps(mod, d) {
    d = d || today();
    if (mod === 'hanzi') {
      const s = read('hanzi_island_v1'), x = (s && s.done && s.done[d]) || {};
      const cap = (s && s.settings && s.settings.reviewCap) || 20, all = srsDue(s), L = (s && s.log && s.log[d]) || {}, got = (L.new || []).length,
        spot = Object.keys((s && s.srs) || {}).filter(c => s.srs[c].k && s.srs[c].chk && s.srs[c].chk <= today()).length,
        sp = Math.min(spot, Math.max(2, Math.min(5, cap - all))), due = Math.min(all, cap - sp) + sp;                      // 和识字岛 SRS.reviewQueue 同一个算法
      return [{ t: x.review ? '复习' : due ? `复习 ${due} 个字` : '复习（今天没有）', ok: !!x.review || !due },
              { t: x.learn ? (got ? `新学 ${got} 个字` : '认字小侦探') : (L.todo || []).length ? `新学：还有 ${L.todo.length} 个字` : got ? '新学：还差小测验' : '认字小侦探：先考再学', ok: !!x.learn }, { t: '每日一读', ok: !!x.read }];
    }
    // 英语、数学：和模块里「每日一课」的环节一一对应 —— 先复习学过的，再学今天的新内容
    if (mod === 'english') {
      const ph = read('phonics_daily_v1'), pd = !!(ph && ph.done && ph.done[d]), sty = englishStory(d), tail = sty ? [{ t: '听故事：' + sty.zh, ok: sty.done }] : [];
      if (!ph || !ph.label) return [{ t: '热身：复习学过的发音', ok: pd }, { t: '新学：拼读第一课', ok: pd }];
      if (pd) return [{ t: '复习学过的单词', ok: true }, { t: '今天的拼读课', ok: true }].concat(tail);
      const m = ph.nextMode || (ph.day === 2 ? 'practice' : 'learn');
      if (m === 'all') return [{ t: '复习 10 个学过的单词', ok: false }].concat(tail);
      const mid = !!(ph.prog && ph.prog.d === d && ph.prog.mode === m && ph.prog.step > 0);   // 热身复习做完了，后面的课还没做完
      return [{ t: '热身：复习学过的发音', ok: mid },
              { t: (m === 'practice' ? '练一练：' : m === 'review' ? '单元复习：' : '新学：') + ph.label + (mid ? '（做到一半）' : ''), ok: false }].concat(tail);
    }
    if (mod === 'math') {
      const s = read('math_kingdom_v1'), x = !!(s && s.done && s.done[d]), info = (s && s.plan) || read('plan_info_math');
      if (!info) return [{ t: localStorage.getItem('plan_hint_math') || '今日一课 + 练习', ok: x }];
      const fluDone = !!(s && s.fp && s.fp.d === d && s.fp.done);
      const wrong = x ? 0 : ((s && s.wrongQ) || []).filter(w => w.due <= d).length;
      const out = [{ t: info.flu ? `口算：20 以内 ${info.fn || 15} 题` : info.build ? '复习：凑十热身' : '复习：热身', ok: x || (info.flu && fluDone) }];
      if (wrong) out.push({ t: `复习：错题 ${Math.min(wrong, 3)} 道`, ok: false });
      out.push({ t: `新学：${x && s.last && s.last.d === d ? s.last.name : info.name}`, ok: x });   // 做完后显示今天学的那一关，不是下一关
      return out;
    }
    if (mod === 'pinyin') {
      const s = read('pinyin_planet_v1');
      return [{ t: localStorage.getItem('plan_hint_pinyin') || '闯一关', ok: !!(s && s.day && s.day.date === d && (s.day.lessons > 0 || (Object.keys(s.done || {}).length >= 32 && s.day.review))) }];
    }
    return [];
  }
  const DETECT = {};
  PLAN.forEach(m => { DETECT[m] = d => { const st = steps(m, d); return st.length > 0 && st.every(x => x.ok); }; });
  // 家长手动打卡 / 直接开放博物馆：开和关都记下时间，后做的算数。
  // （以前"关"是把记录删掉，和另一台设备一合并又会冒出来，等于撤销不掉）
  const later = (on, off) => !!on && (on === true ? 1 : on) > (off || 0);
  const isManual = (mod, date) => { load(); date = date || today(); return later((P.manual[date] || {})[mod], ((P.manualOff || {})[date] || {})[mod]); };
  function isDone(mod, date) {
    date = date || today(); load();
    if (isManual(mod, date)) return true;
    if (date !== today()) { const r = P.days[date]; return !!(r && r.done.includes(mod)); }
    return DETECT[mod] ? DETECT[mod](date) : false;
  }
  const seconds = (mod, date) => { load(); const t = P.time[date || today()]; return t && t[mod] || 0; };

  const total = date => { load(); const t = P.time[date || today()] || {}; return Object.keys(t).reduce((n, k) => n + (t[k] || 0), 0); };   // 全天合计秒数

  /* ---------- 有针对性的"今天学什么"（兼容旧调用） ---------- */
  const hint = mod => steps(mod).map(x => x.t).join(' · ');

  /* ---------- 打卡记录 ---------- */
  function syncToday() {
    load(); const d = today(), planned = planFor(d);
    const done = planned.filter(m => isDone(m, d));
    P.days[d] = { planned, done };
    save(); return P.days[d];
  }
  function dayState(date) {   // 'full' | 'part' | 'none' | 'rest' | 'pre'
    load(); if (date < P.since) return 'pre';
    const r = date === today() ? syncToday() : P.days[date];
    if (!r || !r.planned.length) return date === today() || !r ? (planFor(date).length ? 'none' : 'rest') : 'rest';
    if (r.done.length >= r.planned.length) return 'full';
    return r.done.length ? 'part' : 'none';
  }
  function streak() {
    load(); let d = today(), n = 0;
    if (dayState(d) !== 'full') d = shift(d, -1);
    for (let i = 0; i < 400; i++) { const st = dayState(d); if (st === 'full') n++; else if (st !== 'rest') break; d = shift(d, -1); }
    return n;
  }
  function addSeconds(mod, sec) {
    load(); const d = today(); P.time[d] = P.time[d] || {}; P.time[d][mod] = (P.time[d][mod] || 0) + sec; save();
  }
  function setManual(mod, on, date) {
    load(); date = date || today(); P.manual[date] = P.manual[date] || {};
    if (on) P.manual[date][mod] = Date.now();
    else { P.manualOff = P.manualOff || {}; P.manualOff[date] = P.manualOff[date] || {}; P.manualOff[date][mod] = Date.now(); }
    if (date !== today()) {   // 过去的日子：打卡记录也一起改，日历和连续天数才会跟着变
      const r = P.days[date] || (P.days[date] = { planned: planFor(date), done: [] });
      if (on && !r.done.includes(mod)) r.done.push(mod);
      if (!on) r.done = r.done.filter(m => m !== mod);
      r.done = PLAN.filter(m => r.done.includes(m));
    }
    save(); if (date === today()) syncToday();
  }
  function setHint(mod, text) { try { localStorage.setItem('plan_hint_' + mod, text); } catch (e) {} }

  /* ---------- 探索博物馆：计划完成后的奖励时间 ---------- */
  const exploreOpened = () => { load(); const f = P.flags[today()] || {}; return later(f.exploreOpenAt || f.exploreOpen, f.exploreLockAt); };
  function exploreState() {
    load(); const d = today(), plan = planFor(d), left = plan.filter(m => !isDone(m, d));
    const opened = exploreOpened(), full = P.settings.exploreCap * 60, used = seconds('explore');
    // 全天合计快到上限时，博物馆时间跟着缩短；但学完了总能玩一会儿，至少留 10 分钟
    const remain = Math.max(0, Math.min(full - used, Math.max(P.settings.dayCap * 60 - total(), Math.min(600, full) - used)));
    return { unlocked: !left.length || opened, opened, todo: left, used, cap: used + remain, remain };
  }
  // 家长：重置今天的博物馆 → 时间清零，并取消"今天直接开放"，恢复为完成当天学习后才开放
  function resetExploreToday() { load(); const d = today(); if (P.time[d]) P.time[d].explore = 0; P.flags[d] = P.flags[d] || {}; P.flags[d].exploreLockAt = Date.now(); save(); }
  function openExploreToday() { load(); const d = today(); P.flags[d] = P.flags[d] || {}; P.flags[d].exploreOpenAt = Date.now(); save(); }

  /* ---------- 语音：爸爸妈妈的鼓励 + 环节衔接提示 ---------- */
  const SELF = document.currentScript && document.currentScript.src;
  const base = SELF ? new URL('./', SELF).href : 'common/';
  const CHEER_N = 5;
  const cheerAud = new Audio();
  let lastCheer = 0, lastCheerAt = 0, pending = null, unlocked = false;
  function playUrl(url) {
    try { cheerAud.src = url; const p = cheerAud.play(); if (p && p.catch) p.catch(() => { pending = url; }); } catch (e) { pending = url; }
  }
  // iOS/安卓：在手指第一次点屏幕时解锁这个播放器，之后的语音才能自动播放；被拦下的语音在下一次点击时补播
  function onTouch() {
    if (!unlocked) { unlocked = true;
      if (!pending) try { cheerAud.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; const p = cheerAud.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
    if (pending) { const u = pending; pending = null; playUrl(u); }
  }
  document.addEventListener('pointerdown', onTouch, true);
  document.addEventListener('touchstart', onTouch, { capture: true, passive: true });
  function cheer(delay, which) {
    load(); if (P.settings.cheer === false && !which) return;
    if (!which && Date.now() - lastCheerAt < 4000) return;      // 同一个庆祝画面只说一句
    lastCheerAt = Date.now();
    let k = which;
    if (!k) { do { k = 1 + Math.floor(Math.random() * CHEER_N); } while (k === lastCheer && CHEER_N > 1); }
    lastCheer = k;
    setTimeout(() => playUrl(base + 'cheer/cheer_' + k + '.m4a'), delay == null ? 900 : delay);   // 等金币"叮叮"声过去再说
  }
  const voice = (key, delay) => setTimeout(() => playUrl(base + 'voice/' + key + '.m4a'), delay || 0);

  window.StudyPlan = { MODS, ORDER, PLAN, DEFAULT, load, save, today, shift, parse, planFor, isCustom, setDay, isDone, seconds, total, hint,
                       steps, englishStory, isManual, nextDay, syncToday, dayState, streak, setManual, setHint, addSeconds, cheer, voice, CHEER_N,
                       exploreState, openExploreToday, resetExploreToday, reload: () => load(true), get data() { return load(); } };

  /* ================= 模块页：计时小标签 + 休息提醒 + 环节衔接 ================= */
  const me = document.currentScript && document.currentScript.dataset.module;
  if (!me || !MODS[me]) return;
  const isExplore = me === 'explore';
  if (isExplore && window.SP_PREVIEW) return;   // 家长预览：不上锁、不计时（见 common/preview.js）

  let css = `
  .sp-chip{position:fixed;left:12px;bottom:12px;z-index:400;background:rgba(43,42,68,.86);color:#fff;border-radius:999px;
    padding:7px 13px;font:700 13px -apple-system,"PingFang SC",sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.18);cursor:pointer;user-select:none}
  .sp-chip.warn{background:#F5A623}.sp-chip.over{background:#E05555}
  .sp-mask{position:fixed;inset:0;z-index:500;background:rgba(30,28,50,.55);display:flex;align-items:center;justify-content:center;padding:20px}
  .sp-mask.solid{background:#FFF6E9}
  .sp-box{background:#fff;border-radius:24px;max-width:360px;width:100%;padding:26px 22px;text-align:center;
    font-family:-apple-system,"PingFang SC",sans-serif;color:#2B2A44;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  .sp-box .big{font-size:4rem}.sp-box h3{font-size:1.3rem;margin:8px 0}.sp-box p{color:#7A7896;line-height:1.6;margin-bottom:16px}
  .sp-btn{display:block;width:100%;border:none;border-radius:16px;padding:15px;font-size:1.1rem;font-weight:800;color:#fff;
    background:#FF9F43;box-shadow:0 5px 0 #DC8228;cursor:pointer;font-family:inherit}
  .sp-sub{margin-top:14px;background:none;border:none;color:#B3AECB;font-size:.85rem;cursor:pointer;font-family:inherit;user-select:none}
  .sp-todo{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:-4px 0 16px}
  .sp-todo span{background:#FFF1DC;border-radius:999px;padding:6px 12px;font-weight:800;font-size:.95rem}
  .sp-toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:450;background:#3FB27F;color:#fff;border-radius:18px;
    padding:12px 16px;font:700 15px -apple-system,"PingFang SC",sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.2);display:flex;gap:8px;align-items:center;width:min(92vw,420px)}
  .sp-toast span{flex:1;min-width:0;line-height:1.4}
  .sp-toast button{border:none;background:#fff;color:#2A8A5F;border-radius:999px;padding:7px 12px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap}
  .sp-toast button.ghost{background:rgba(255,255,255,.25);color:#fff}`;
  // 天空岛画风：弹窗和提示用立体图，不用表情
  const ART = { '🔒': 'museum0', '🌙': 'bear', '⏱️': 'bear', hanzi: 'palm', math: 'castle', english: 'owl', pinyin: 'rocket' }, sky = !!window.SkyArt;
  const pic = (k, e) => sky && ART[k] ? `<img src="${SkyArt(ART[k])}" alt="">` : e;
  if (sky) css += `
  .sp-chip,.sp-box,.sp-toast{font-family:"Yuanti SC","PingFang SC",sans-serif}
  .sp-chip{background:rgba(255,255,255,.82);color:#3B2A1E;box-shadow:inset 0 1.5px 0 #fff,0 6px 16px rgba(50,80,130,.2)}.sp-chip.warn{background:#FFD27A}.sp-chip.over{background:#FFC9BC;color:#8A2A1A}
  .sp-mask{background:rgba(40,60,110,.45)}.sp-mask.solid{background:linear-gradient(#58B4EE,#A9DDF8 60%,#FFF1DC)}
  .sp-box{max-width:420px;border-radius:34px;color:#3B2A1E;background:linear-gradient(#FFFEFA,#FFF3DC);box-shadow:inset 0 2px 0 #fff,inset 0 -6px 0 #F1D9AE,0 20px 44px rgba(40,60,110,.3)}
  .sp-box .big{font-size:0}.sp-box .big img{width:170px;height:170px;object-fit:contain;display:block;margin:0 auto}.sp-box p{color:#6B5238}
  .sp-btn{color:#4A2200;border-radius:24px;background:linear-gradient(#FFD27A,#FF9E30);box-shadow:inset 0 3px 0 #FFEBC0,0 6px 0 #D8761A}.sp-btn:active{transform:translateY(5px);box-shadow:inset 0 3px 0 #FFEBC0,0 1px 0 #D8761A}.sp-sub{color:#7E6043}
  .sp-todo span{display:inline-flex;align-items:center;gap:5px}.sp-todo img{width:34px;height:34px;object-fit:contain}
  .sp-toast{color:#123F1C;background:linear-gradient(#D8F6C2,#9BDF85);box-shadow:inset 0 2px 0 #F1FDE8,0 10px 24px rgba(40,90,40,.28)}.sp-toast button{color:#1F5E22}.sp-toast button.ghost{color:#123F1C;background:rgba(255,255,255,.45)}.sp-toast img{width:30px;height:30px;object-fit:contain;vertical-align:middle}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const fmt = s => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  let chip = null, extra = 0, capShown = false, graceShown = false, planShown = false, warnShown = false, locked = false;
  const capOf = () => { load(); return isExplore ? exploreState().cap : (P.settings.cap * 60) + extra; };
  // 全天合计到上限：今天排的科目没做完不打断；刚做完时先让孩子看完庆祝、去下一项
  let dayExtra = 0, doneAt = 0;
  const dayOver = () => total() >= P.settings.dayCap * 60 + dayExtra && Date.now() - doneAt > 60000;
  const planOf = () => { load(); return Math.min(P.settings.mins[me] || 15, P.settings.cap) * 60; };
  const inPlan = () => planFor(today()).includes(me);
  const goHome = () => { location.href = '../'; };
  const goMod = m => { location.href = '../' + MODS[m].url; };

  function render() {
    if (!document.body || locked) return;
    if (!chip) {
      chip = document.createElement('div'); chip.className = 'sp-chip'; document.body.appendChild(chip);
      chip.onclick = () => {
        const s = seconds(me), m = Math.round(s / 60);
        alertBox('⏱️', `今天${MODS[me].name}${isExplore ? '已玩' : '已学'} ${m} 分钟`,
          isExplore ? `今天最多 ${Math.round(capOf() / 60)} 分钟，时间到了会自动回到首页。`
            : `${inPlan() ? `计划 ${planOf() / 60} 分钟，` : ''}最多 ${P.settings.cap} 分钟。<br>学一会儿记得看看远处，休息眼睛哦。`, '继续', null);
      };
    }
    const s = seconds(me);
    chip.textContent = isExplore ? `${fmt(s)} / ${fmt(capOf())}` : `${fmt(s)}${inPlan() ? ' / ' + fmt(planOf()) : ''}`;
    chip.className = 'sp-chip' + (s >= capOf() ? ' over' : (isExplore ? s >= capOf() - 300 : s >= planOf()) ? ' warn' : '');
  }
  function alertBox(icon, title, text, btn, onBtn, withParent, solid) {
    const m = document.createElement('div'); m.className = 'sp-mask' + (solid ? ' solid' : '');
    m.innerHTML = `<div class="sp-box"><div class="big">${pic(icon, icon)}</div><h3>${title}</h3><p>${text}</p>
      <button class="sp-btn">${btn}</button>${withParent ? `<button class="sp-sub">${withParent}</button>` : ''}</div>`;
    document.body.appendChild(m);
    m.querySelector('.sp-btn').onclick = () => { m.remove(); if (onBtn) onBtn(); };
    return m;
  }
  // 家长按住 2 秒才生效的小按钮（防止孩子随手点掉）
  function holdButton(btn, label, onHold) {
    let t = null;
    const start = e => { e.preventDefault(); btn.textContent = '继续按住…'; t = setTimeout(() => { btn.textContent = label; onHold(); }, 2000); };
    const stop = () => { clearTimeout(t); btn.textContent = label; };
    btn.addEventListener('mousedown', start); btn.addEventListener('touchstart', start, { passive: false });
    ['mouseup', 'mouseleave', 'touchend', 'touchcancel'].forEach(ev => btn.addEventListener(ev, stop));
  }
  function toast(html, btns, ms) {
    const t = document.createElement('div'); t.className = 'sp-toast';
    t.innerHTML = `<span>${sky ? html.replace(/^(✅|🎉|⏰)\s*/, '') : html}</span>` + (btns || []).map((b, i) => `<button class="${b.ghost ? 'ghost' : ''}" data-i="${i}">${b.label}</button>`).join('');
    document.body.appendChild(t);
    t.querySelectorAll('button').forEach(b => b.onclick = () => { t.remove(); btns[+b.dataset.i].fn(); });
    const timer = setTimeout(() => t.remove(), ms || 9000);
    t.dismiss = () => { clearTimeout(timer); t.remove(); };
    return t;
  }

  // 完成一项：语音提示，倒数后自动去下一项（可以"等一下"）
  function transition() {
    const d = today(), next = planFor(d).find(m => m !== me && !isDone(m, d));
    if (next) {
      voice('next_' + next, 2500);
      if (me === 'hanzi') {      // 识字不自动跳走：让孩子慢慢标记不认识的字，自己点了再去
        toast(`✅ ${MODS[me].name}完成啦！下一站：${pic(next, MODS[next].icon)} ${MODS[next].name}`, [{ label: '去下一科', fn: () => goMod(next) }, { label: '等一下', ghost: true, fn: () => {} }], 600000);
        return;
      }
      let n = 12, go = true;
      const t = toast(`✅ ${MODS[me].name}完成啦！<b id="sp-cd">${n}</b> 秒后去 ${pic(next, MODS[next].icon)} ${MODS[next].name}`,
        [{ label: '现在就去', fn: () => goMod(next) }, { label: '等一下', ghost: true, fn: () => { go = false; } }], 60000);
      const iv = setInterval(() => {
        if (!go || !document.body.contains(t)) { clearInterval(iv); return; }
        n--; const el = document.getElementById('sp-cd'); if (el) el.textContent = n;
        if (n <= 0) { clearInterval(iv); goMod(next); }
      }, 1000);
    } else {
      voice('all_done', 2500);
      toast('🎉 今天的学习全部完成啦！可以去探索博物馆玩一会儿', [{ label: '回去看看', fn: goHome }], 15000);
    }
  }

  let lockBox = null;
  function exploreLock(es) {
    if (lockBox) lockBox.remove();
    locked = true;
    const todo = es.todo.map(m => `<span>${pic(m, MODS[m].icon)} ${MODS[m].name}</span>`).join('');
    const m = alertBox('🔒', '先完成今天的学习，再来博物馆玩哦', `今天还差：</p><div class="sp-todo">${todo}</div><p style="margin:0">`,
      '去完成今天的学习', () => goMod(es.todo[0]), '家长：按住 2 秒，今天直接开放', true);
    lockBox = m;
    m.querySelector('.sp-btn').onclick = () => goMod(es.todo[0]);
    const sub = m.querySelector('.sp-sub');
    // 按住 2 秒后还要输家长密码（设置过家长密码的账号），孩子自己按不开
    holdButton(sub, sub.textContent, () => {
      const open = () => { openExploreToday(); unlockExplore(); };
      if (window.CloudSync) CloudSync.gate(open, () => {}, true); else toast('还没加载好，请稍等几秒再试');
    });
    voice('explore_lock', 400);
  }
  function unlockExplore() { if (lockBox) lockBox.remove(); lockBox = null; locked = false; render(); }
  // 随时复查：页面一直开着过了一夜、从后台切回来、另一台设备同步过来、家长改了计划，都要重新判断能不能玩
  function guardExplore() {
    load(true); const es = exploreState();
    if (!es.unlocked) { if (!lockBox) exploreLock(es); return false; }
    if (lockBox) unlockExplore();
    if (es.remain <= 0) { if (!locked) exploreTimeUp(); return false; }
    return !locked;
  }
  function exploreTimeUp() {
    locked = true;
    alertBox('🌙', '今天的博物馆时间到啦！', `已经玩了 ${Math.round(seconds('explore') / 60)} 分钟，眼睛要休息一下啦。<br>明天再来探索吧～`, '回到学习乐园', goHome, null, true);
    voice('explore_timeup', 300);
    setTimeout(goHome, 10000);
  }

  function start() {
    if (isExplore) {
      ['pageshow', 'cloudsync'].forEach(ev => addEventListener(ev, guardExplore));
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') guardExplore(); });
      if (!guardExplore()) return;
    }
    render();
  }

  const TICK = 5;
  // 只在"真的在学"时计时：页面在前台，而且 2 分钟内点过、按过或滑动过屏幕。
  // 页面开着没人用（放在一边、去做别的事），时间不再往上加，也不会扣博物馆的时间。
  const IDLE = 120 * 1000; let lastAct = Date.now();
  ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lastAct = Date.now(); });
  setInterval(() => {
    if (isExplore && document.visibilityState === 'visible' && !guardExplore()) return;
    if (document.visibilityState !== 'visible' || locked || window.SP_PAUSE || Date.now() - lastAct > IDLE) return;
    addSeconds(me, TICK);
    const s = seconds(me);
    render();
    if (isExplore) {
      if (!warnShown && s >= capOf() - 300 && s < capOf()) { warnShown = true; voice('explore_5min'); toast('⏰ 博物馆还可以再玩 5 分钟哦～'); }
      if (s >= capOf()) exploreTimeUp();
      return;
    }
    if (!planShown && inPlan() && s >= planOf() && s < capOf()) {
      planShown = true;
      toast(`⏰ ${MODS[me].name}的计划时间到啦，做完这一题就可以休息～`);
    }
    // 到了上限但今天这一项还没做完：不打断，再给 10 分钟把这一课做完（做完会自动提示休息）
    const pending = inPlan() && DETECT[me] && !DETECT[me](today());
    if (!capShown && s >= capOf() && pending && s < capOf() + 600) {
      if (!graceShown) { graceShown = true; toast(`⏰ ${MODS[me].name}的时间快到啦，把今天这一课做完就休息哦～`); }
    } else if (!capShown && (s >= capOf() || (!pending && dayOver()))) {
      capShown = true;
      const m = alertBox('🌙', s >= capOf() ? `今天的${MODS[me].name}时间到啦！` : '今天的学习时间到啦！', '已经学了很久，眼睛要休息一下啦。<br>去远处看看绿色的东西吧', '回到学习乐园', goHome,
        '家长：按住 2 秒，再学 5 分钟');
      const sub = m.querySelector('.sp-sub');
      holdButton(sub, sub.textContent, () => { extra += 5 * 60; dayExtra = Math.max(0, total() - P.settings.dayCap * 60) + 5 * 60; capShown = false; m.remove(); render(); });
    }
    // 任务完成：每天每个模块提示一次，并衔接下一项
    load(); const d = today(); P.flags[d] = P.flags[d] || {};
    if (inPlan() && !P.flags[d][me] && DETECT[me] && DETECT[me](d)) {
      P.flags[d][me] = true; save(); syncToday();
      doneAt = Date.now(); transition();
    }
  }, TICK * 1000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

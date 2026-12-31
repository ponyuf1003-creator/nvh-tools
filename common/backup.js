/* 学习乐园 · 旧进度自动备份
 * 必须是每一页最先运行的脚本：新学习规则第一次读写进度之前，把整份旧进度原样存一份在本机，只存一次，以后不覆盖。
 * - rules_ver（随进度同步）：这份进度已经按新规则用过了。没有它、又有进度 = 旧进度，要备份
 * - sync_bk_pre_账号 / sync_bk_undo_账号：升级前的备份 / 每次恢复之前的备份（sync_ 开头，只留在本机，不上传）
 * 本机没有进度、只有云端有的设备（清过浏览器数据），由 sync.js 在合并之前调 fromCloud 存一份。
 */
(function () {
  if (window.ProgressBackup) return;
  const MARK = 'rules_ver', VER = '2', PRE = 'sync_bk_pre_', UNDO = 'sync_bk_undo_', FAIL = 'sync_bk_fail';
  const SKIP = k => !k || k.startsWith('sync_') || k.startsWith('sb-');
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const uid = () => (get('sync_auth') || {}).uid || '', slot = () => uid() || 'local';
  function snap() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!SKIP(k) && k !== MARK) o[k] = localStorage.getItem(k); } return o; }
  const pack = (keys, from) => ({ app: 'xuexi-leyuan', v: 1, at: Date.now(), uid: uid(), from, keys });
  // 存好以后读回来核对一遍，确认和原来一字不差
  function put(k, b) {
    const s = JSON.stringify(b);
    try { localStorage.setItem(k, s); if (localStorage.getItem(k) === s) { localStorage.removeItem(FAIL); return true; } } catch (e) {}
    try { localStorage.setItem(FAIL, '1'); } catch (e) {}
    return false;
  }
  try {
    if (localStorage.getItem(MARK) !== VER) {
      const keys = snap();
      if (Object.keys(keys).length && !localStorage.getItem(PRE + slot())) put(PRE + slot(), pack(keys, 'local'));
      localStorage.setItem(MARK, VER);
    }
  } catch (e) {}

  // 云端的进度还没按新规则用过，而这台设备没有这个账号的备份 → 合并之前先存下来
  function fromCloud(R) {
    try {
      if ((R[MARK] && R[MARK].v === VER) || localStorage.getItem(PRE + slot())) return;
      const keys = {}; Object.keys(R).forEach(k => { if (!SKIP(k) && k !== MARK && R[k] && typeof R[k].v === 'string') keys[k] = R[k].v; });
      if (Object.keys(keys).length) put(PRE + slot(), pack(keys, 'cloud'));
    } catch (e) {}
  }
  // 一份备份里大概有什么，给家长核对用
  function info(b) {
    const j = k => { try { return JSON.parse(b.keys[k]) || {}; } catch (e) { return {}; } };
    let stars = 0; Object.keys(b.keys).forEach(k => { if (/^(hanzi_island|math_kingdom|phonics_daily|pinyin_planet|museum_\w+|travel)_v\d/.test(k)) { const n = j(k).stars; if (typeof n === 'number') stars += n; } });
    const days = j('study_plan_v1').days || {};
    return { at: b.at, from: b.from, uid: b.uid, stars, chars: Object.keys(j('hanzi_island_v1').srs || {}).length, english: j('phonics_daily_v1').cur || 0,
      days: Object.keys(days).filter(d => days[d] && (days[d].done || []).length).length };
  }
  const valid = b => !!(b && b.app === 'xuexi-leyuan' && b.keys && typeof b.keys === 'object' && !Array.isArray(b.keys)
    && Object.keys(b.keys).length && Object.keys(b.keys).every(k => !SKIP(k) && typeof b.keys[k] === 'string'));
  function read(which) {
    const b = get((which === 'undo' ? UNDO : PRE) + slot()) || (which !== 'undo' && uid() ? get(PRE + 'local') : null);
    return valid(b) ? b : null;
  }
  function write(keys) {
    Object.keys(snap()).forEach(k => { if (!(k in keys)) localStorage.removeItem(k); });
    Object.keys(keys).forEach(k => localStorage.setItem(k, keys[k]));
    localStorage.setItem(MARK, VER);
    if (window.StudyPlan) StudyPlan.reload();      // 页面里还记着恢复前的计划，不换掉会被写回来
  }
  /* 恢复：先和云端对齐，再整份换回去，再上传。
   * 不先对齐的话，云端会被当成"另一台设备也改过"，数字取大，等于没恢复。 */
  async function restore(b) {
    if (!valid(b)) throw new Error('这份备份不完整，不能恢复');
    const C = window.CloudSync, on = !!uid();
    if (on) { if (!C) throw new Error('还没加载好，请稍等几秒再试'); const r = await C.sync(); if (!r || r.error || r.off) throw new Error('现在连不上同步服务器，没有恢复。请联网后再试'); }
    const now = snap();
    if (!put(UNDO + slot(), pack(now, 'undo'))) throw new Error('这台设备的存储空间不够，没有恢复，进度没有变');
    try { write(b.keys); } catch (e) { try { write(now); } catch (x) {} throw new Error('写入没有成功，已经换回恢复前的进度'); }
    if (!on) return { synced: true };
    const r = await C.sync(); return { synced: !!r && !r.error };
  }
  function download(b) {
    const d = new Date(b.at), p = n => String(n).padStart(2, '0'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
    a.download = `学习乐园进度备份-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  window.ProgressBackup = { read, info, restore, download, fromCloud, valid, uid, now: () => pack(snap(), 'local'), failed: () => localStorage.getItem(FAIL) === '1' };
})();

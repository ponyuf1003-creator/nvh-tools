/* 小小识字岛 —— 核心：数据 / 存储 / 遗忘曲线 / 语音 */

/* ---------- 数据 ---------- */
const AppData = {
  chars: [],            // [{c,p,u,w,s?,e?}]
  map: {},              // c -> entry
  async load() {
    if (this.chars.length) return this.chars;
    if (window.CHARS_DATA) {
      this.chars = window.CHARS_DATA;          // data/chars.js 以 <script> 方式载入，file:// 下也可用
    } else {
      const res = await fetch('data/chars.json');
      this.chars = await res.json();
    }
    this.chars.forEach(e => this.map[e.c] = e);
    return this.chars;
  }
};

/* ---------- 存储 ---------- */
const Store = {
  KEY: 'hanzi_island_v1',
  state: null,
  load() {
    if (this.state) return this.state;
    try { this.state = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) {}
    if (!this.state) this.state = {};
    const s = this.state;
    s.srs = s.srs || {};          // char -> {lv, due, wrong, k?}
    s.stars = s.stars || 0;
    s.log = s.log || {};          // date -> {new:[], rev:0, stars:0}
    s.done = s.done || {};        // date -> {learn,review,game}
    s.probe = s.probe || {};      // 先测再学：char -> {d: 第一次考对的日期}，换一天再考对一次才算「认识」
    s.unk = s.unk || {};          // 认字墙上点了「不认识」、还没学的字
    // teach：每天最多学几个不会的字；scan：每天最多先考几个没学过的字
    s.settings = Object.assign({ newPerDay: 3, reviewCap: 20, speechRate: 0.6, teach: 5, scan: 15 }, s.settings || {});
    return s;
  },
  save() { localStorage.setItem(this.KEY, JSON.stringify(this.state)); },
  today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },
  addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },
  todayLog() {
    const s = this.load(), t = this.today();
    s.log[t] = s.log[t] || { new: [], rev: 0, stars: 0 };
    return s.log[t];
  },
  todayDone() {
    const s = this.load(), t = this.today();
    s.done[t] = s.done[t] || {};
    return s.done[t];
  },
  addStar(n) {
    const s = this.load();
    s.stars += n;
    this.todayLog().stars += n;
    this.save();
  },
  streak() {
    const s = this.load();
    let n = 0, d = this.today();
    // 今天有记录也算
    const on = x => x && ((x.new || []).length || x.rev || x.sc);
    if (!on(s.log[d])) d = this.addDays(d, -1);
    while (on(s.log[d])) { n++; d = this.addDays(d, -1); }
    return n;
  }
};

/* ---------- 遗忘曲线（简化 SM-2 / Leitner） ---------- */
const SRS = {
  INTERVALS: [1, 2, 4, 7, 15, 30],   // 级别0..5 → 下次间隔天数；答完级别5 = 毕业
  entry(c) { return Store.load().srs[c]; },
  isKnown(c) { const e = this.entry(c); return e && e.k; },
  isLearned(c) { return !!this.entry(c); },   // 学过（含已认识/毕业）

  /* 今日到期复习：最急的（拖得最久、间隔最短的）排在前面 */
  dueList() {
    const t = Store.today(), s = Store.load(), day = x => Date.parse(x + 'T00:00:00') / 864e5;
    const urg = c => (day(t) - day(s.srs[c].due) + 1) / this.INTERVALS[Math.max(0, s.srs[c].lv - 1)];
    return Object.keys(s.srs).filter(c => {
      const e = s.srs[c];
      return !e.k && e.lv <= 5 && e.due && e.due <= t;
    }).sort((a, b) => urg(b) - urg(a));
  },
  /* 「已认识」的字到了抽查日期 */
  spotList() {
    const t = Store.today(), s = Store.load();
    return Object.keys(s.srs).filter(c => s.srs[c].k && s.srs[c].chk && s.srs[c].chk <= t).sort((a, b) => s.srs[a].chk < s.srs[b].chk ? -1 : 1);
  },
  /* 今天复习哪些字：到期的优先，再加 2–5 个抽查（common/plan.js 的 steps 用同一个算法算个数） */
  reviewQueue() {
    const cap = Store.load().settings.reviewCap, due = this.dueList(), sp = this.spotList();
    const n = Math.min(sp.length, Math.max(2, Math.min(5, cap - due.length)));
    return due.slice(0, cap - n).concat(sp.slice(0, n));
  },
  /* 今天最多学几个不会的字：还有超过 10 个到期的字没复习完，就只学 2 个 */
  teachMax() {
    const st = Store.load().settings, left = this.dueList().length - (Store.todayDone().review ? 0 : st.reviewCap);
    return left > 10 ? Math.min(2, st.teach) : st.teach;
  },
  /* 昨天或更早考对过一次、今天要换一种题再确认的字 */
  confirmList() { const s = Store.load(), t = Store.today(); return Object.keys(s.probe).filter(c => AppData.map[c] && !s.srs[c] && s.probe[c].d < t); },
  /* 认字墙上点过「不认识」的字，按字表顺序 */
  unkList() { const s = Store.load(); return AppData.chars.map(e => e.c).filter(c => s.unk[c] && !s.srs[c]); },
  /* 按字表顺序，还没学过、也没考过的字 */
  newList(n) {
    const s = Store.load();
    const out = [];
    if (!(n > 0)) return out;
    for (const e of AppData.chars) {
      if (!s.srs[e.c] && !s.probe[e.c] && !s.unk[e.c]) { out.push(e.c); if (out.length >= n) break; }
    }
    return out;
  },
  /* 还有没有可学的字（没学过的、等确认的、认字墙上点出来的） */
  hasMore() { return this.newList(1).length + this.unkList().length + this.confirmList().length > 0; },
  /* 学会一个新字 → 明天首次复习 */
  onLearned(c) {
    const s = Store.load();
    if (!s.srs[c]) s.srs[c] = { lv: 0, due: Store.addDays(Store.today(), 1), wrong: 0, n: 1, _u: Date.now() };   // n：考过确实不会才学的字
    delete s.unk[c]; delete s.probe[c];
    Store.save();
  },
  /* 以前没先考就学的字，一次都没错过 → 换一种题再考对，就当作本来就认识 */
  maybeKnown(c) { const e = this.entry(c); return !!e && !e.k && !e.n && !e.wrong && e.lv >= 1 && e.lv <= 5; },
  /* 复习一次 */
  onReview(c, correct) {
    const s = Store.load(), e = s.srs[c], t = Store.today();
    if (!e) return;
    if (e.k) {                                             // 抽查：第 7 天一次，再过 23 天一次
      if (correct) { e.cs = (e.cs || 0) + 1; e.chk = e.cs < 2 ? Store.addDays(t, 23) : ''; }
      else s.srs[c] = { lv: 0, due: Store.addDays(t, 1), wrong: (e.wrong || 0) + 1, n: 1 };
    } else if (correct && this.maybeKnown(c)) {
      s.srs[c] = { lv: 6, due: '', wrong: 0, k: 1, chk: Store.addDays(t, 7) };
    } else if (correct) {
      if (e.lv >= 5) { e.lv = 6; e.due = ''; }          // 毕业
      else { e.due = Store.addDays(t, this.INTERVALS[e.lv]); e.lv += 1; }
    } else {
      e.wrong = (e.wrong || 0) + 1;
      e.lv = e.lv ? 1 : 0;                              // 认错了：明天再考，之后按 2、4、7 天重新巩固
      e.due = Store.addDays(t, 1);
    }
    s.srs[c]._u = Date.now();
    Store.save();
  },
  /* 读文章时说「不认识」：学过的字明天重新复习，没学过的下次学新字时先学。返回 'srs' | 'unk' | ''（不在字表里） */
  setUnknown(c) {
    const s = Store.load(), e = s.srs[c];
    if (e) s.srs[c] = { lv: 0, due: Store.addDays(Store.today(), 1), wrong: (e.wrong || 0) + 1, n: 1, _u: Date.now() };
    else if (AppData.map[c]) { delete s.probe[c]; s.unk[c] = 1; } else return '';
    Store.save(); return e ? 'srs' : 'unk';
  },
  /* 标记已认识/取消；chk：几天后抽查（不填就不抽查） */
  setKnown(c, known, chk) {
    const s = Store.load();
    if (known) { s.srs[c] = { lv: 6, due: '', wrong: 0, k: 1, _u: Date.now() }; if (chk) s.srs[c].chk = Store.addDays(Store.today(), chk); }
    else delete s.srs[c];
    delete s.probe[c]; delete s.unk[c];
    Store.save();
  },
  /* 学习字池（游戏用）：所有学过的字 */
  pool() {
    const s = Store.load();
    return Object.keys(s.srs);
  },
  stats() {
    const s = Store.load();
    let known = 0, learning = 0, grad = 0;
    for (const c in s.srs) {
      const e = s.srs[c];
      if (e.k) known++;
      else if (e.lv >= 6) grad++;
      else learning++;
    }
    return { known, learning, grad, total: AppData.chars.length || 1000,
             met: known + learning + grad, due: this.dueList().length };
  }
};

/* ---------- 语音（Web Speech API） ---------- */
const Speech = {
  voice: null,
  init() {
    const pick = () => {
      const vs = speechSynthesis.getVoices().filter(v => v.lang && v.lang.replace('_', '-').startsWith('zh'));
      // 按自然度优先：Google 普通话 > 婷婷(苹果) > Siri > 其他中文
      this.voice =
        vs.find(v => /Google/i.test(v.name) && /CN|普通话/i.test(v.name + v.lang)) ||
        vs.find(v => /Tingting|婷婷/i.test(v.name)) ||
        vs.find(v => /Siri/i.test(v.name)) ||
        vs.find(v => v.lang.replace('_', '-') === 'zh-CN') || vs[0] || null;
    };
    pick();
    if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = pick;
  },
  _audio: null,
  /* 预录音频优先（各设备统一标准普通话），TTS 兜底 */
  speak(text, rate, inSeq) {
    if (!inSeq) this._n = (this._n || 0) + 1;
    if (this._audio) { try { this._audio.pause(); } catch (e) {} this._audio = null; }
    try { speechSynthesis.cancel(); } catch (e) {}
    const a = new Audio('audio/' + encodeURIComponent(text) + '.m4a');
    // 语速设置映射为播放速率（音频本身已按慢速录制）
    const r = (rate || Store.load().settings.speechRate || 0.6) / 0.6;
    a.playbackRate = Math.max(0.8, Math.min(1.3, r));
    this._audio = a;
    a.onerror = () => { this._audio = null; this.tts(text, rate); };
    a.play().catch(e => { if (e && e.name === 'AbortError') return; this._audio = null; this.tts(text, rate); });
    return a;
  },
  /* 连着读几段（字 + 词），后一次点击会打断前一次 */
  seq(list) {
    const n = this._n = (this._n || 0) + 1; let i = 0;
    const next = () => { if (n !== this._n || i >= list.length) return; const a = this.speak(list[i++], 0, true); if (a) a.onended = () => setTimeout(next, 200); };
    next();
  },
  tts(text, rate) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      if (this.voice) u.voice = this.voice;
      u.rate = rate || Store.load().settings.speechRate || 0.6;
      speechSynthesis.speak(u);
    } catch (e) {}
  }
};
Speech.init();

/* ---------- 奖励：星星换小动物 ---------- */
const ANIMALS = [
  ['🐣','小鸡毛毛'],['🐰','兔子跳跳'],['🐱','猫咪咪咪'],['🐶','小狗汪汪'],['🐼','熊猫团团'],
  ['🦊','狐狸红红'],['🐨','考拉抱抱'],['🐷','小猪噜噜'],['🐸','青蛙呱呱'],['🦁','狮子王王'],
  ['🐯','老虎条条'],['🐵','猴子淘淘'],['🐧','企鹅摇摇'],['🦉','猫头鹰博士'],['🦄','独角兽仙仙'],
  ['🐬','海豚蓝蓝'],['🐢','乌龟慢慢'],['🦋','蝴蝶飞飞'],['🐿️','松鼠果果'],['🦒','长颈鹿高高'],
  ['🐘','大象壮壮'],['🦜','鹦鹉巧巧'],['🐳','鲸鱼泡泡'],['🦔','刺猬球球'],['🐉','小龙隆隆'],
];
const STAR_PER_ANIMAL = 15;
function unlockedAnimals() { return Math.min(ANIMALS.length, Math.floor(Store.load().stars / STAR_PER_ANIMAL)); }

/* ---------- 小工具 ---------- */
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function sample(a, n, exclude) {
  const ex = new Set(exclude || []);
  return shuffle(a.filter(x => !ex.has(x))).slice(0, n);
}
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1800);
}
/* 金币奖励特效：从 anchor 飞向右上角星星栏 */
function coinDing(delay) {
  try {
    const ctx = coinDing._ctx || (coinDing._ctx = new (window.AudioContext || window.webkitAudioContext)());
    [880, 1174].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = f;
      const t = ctx.currentTime + (delay || 0) + i * 0.09;
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.start(t); o.stop(t + 0.3);
    });
  } catch (e) {}
}
function coinBurst(anchor, n) {
  n = n || 3;
  const dst = document.querySelector('.stars-chip');
  if (!anchor || !dst) return;
  const s = anchor.getBoundingClientRect(), d = dst.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    setTimeout(() => {
      coinDing(0);
      const el = document.createElement('div');
      el.className = 'coin-fly';
      const sx = s.left + s.width / 2 - 24 + (Math.random() * 70 - 35);
      const sy = s.top + s.height / 2 - 24 + (Math.random() * 30 - 15);
      el.style.left = sx + 'px'; el.style.top = sy + 'px';
      el.style.setProperty('--tx', (d.left + d.width / 2 - sx - 24) + 'px');
      el.style.setProperty('--ty', (d.top + d.height / 2 - sy - 24) + 'px');
      document.body.appendChild(el);
      setTimeout(() => {
        el.remove();
        dst.classList.remove('pop'); void dst.offsetWidth; dst.classList.add('pop');
      }, 830);
    }, i * 170);
  }
}

/* 简易彩带 */
function confetti() {
  const colors = ['#FF9F43','#6BCB77','#4D96FF','#FF6B9D','#FFD93D'];
  for (let i = 0; i < 36; i++) {
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;top:-12px;left:${Math.random()*100}vw;width:10px;height:10px;z-index:98;pointer-events:none;
      background:${colors[i%colors.length]};border-radius:${Math.random()>.5?'50%':'2px'};
      transition:transform ${1.6+Math.random()}s ease-in, opacity 2.2s;`;
    document.body.appendChild(d);
    requestAnimationFrame(() => {
      d.style.transform = `translateY(${100+Math.random()*15}vh) rotate(${Math.random()*720}deg)`;
      d.style.opacity = '0';
    });
    setTimeout(() => d.remove(), 2600);
  }
}

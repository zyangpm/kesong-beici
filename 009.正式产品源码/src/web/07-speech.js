/* ===== 07-speech · 朗读引擎 · 自动读句子 · 句中点词加生词 =====
   对应原 app.html 第 4879-5215 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* ---- 朗读引擎 ---- */
let AUTO = false;
try{ AUTO = localStorage.getItem('cet4-autoread') === '1'; }catch(e){}
const SPK = { voices: [] };
function spkInit(){ try{ SPK.voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; }catch(e){ SPK.voices = []; } }
const VC = {en: null, zh: null};
function normName(s){ return String(s || '').replace(/\s+/g, ' ').trim(); }
function pickByName(n){
  if(!n || n === 'online') return null;
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return vs.find(v => v.name === n)
      || vs.find(v => normName(v.name) === normName(n))
      || null;
}
function refreshVC(){
  VC.en = pickByName(selEn());
  VC.zh = pickByName(selZh());
  try{ if($('vbox') && $('vbox').classList.contains('on')) buildVBox(); }catch(e){}
}
if(window.speechSynthesis){ spkInit(); speechSynthesis.onvoiceschanged = function(){ spkInit(); refreshVC(); }; }
let spkWarmed = false;
function spkWarm(){
  if(spkWarmed || !window.speechSynthesis) return;
  spkWarmed = true;
  try{ const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'en-US'; speechSynthesis.speak(u); }catch(e){}
}
document.addEventListener('pointerdown', spkWarm, {once:true});
function spkPick(lang){
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const zhSide = /^zh/i.test(lang);
  const saved = zhSide ? selZh() : selEn();
  const cached = zhSide ? VC.zh : VC.en;          // 缓存的是同一批 voice 对象，Edge 更认它
  if(cached) return cached;
  if(saved){ const hit = pickByName(saved); if(hit){ if(zhSide) VC.zh = hit; else VC.en = hit; return hit; } }
  const cand = vs.filter(v => (v.lang || '').toLowerCase().replace('_','-').startsWith(lang));
  const auto = cand.find(v => /natural|online/i.test(v.name))
      || cand.find(v => /google/i.test(v.name))
      || cand.find(v => /zira|david|aria|xiaoxiao|huihui|yaoyao|kangkang/i.test(v.name))
      || cand[0] || null;
  if(auto){ if(zhSide) VC.zh = auto; else VC.en = auto; }
  return auto;
}
let spkGen = 0, lastCancel = 0;
function spkStop(){ try{ speechSynthesis.cancel(); }catch(e){} lastCancel = Date.now(); spkGen++; }
function spkSay(text, lang, rate, forced){
  return new Promise(function(res){
    if(!window.speechSynthesis || !text) return res();
    const gen = ++spkGen;
    const fire = function(){
      if(gen !== spkGen) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = rate || 1; u.volume = 1;
      const v = forced || spkPick(lang);
      /* v60：给 voice 赋值套一层保护。某些浏览器拿到一个它不认的 voice 对象会当场抛错，
         以前这错一抛，整个朗读链就卡死不动了 —— 表现就是「点了没声、也没任何提示」。 */
      try{ if(v){ u.voice = v; u.lang = v.lang; } else { u.lang = lang; } }
      catch(e){ try{ u.lang = lang; }catch(e2){} }
      let done = false, started = false;
      const fin = ok => { if(!done){ done = true; res(ok === undefined ? started : ok); } };
      u.onstart = () => { started = true; };
      u.onend = () => fin(true);
      u.onerror = () => fin(false);
      try{ speechSynthesis.speak(u); }catch(e){ fin(false); return; }
      let tries = 0;
      const watchdog = function(){
        if(done || started) return;
        if(gen !== spkGen) return fin(false);
        if(speechSynthesis.speaking) return fin(false);     // 队里是别的语音，跳过这段不重复
        if(tries === 0){ tries = 1; try{ speechSynthesis.speak(u); }catch(e){} setTimeout(watchdog, 2200); return; }
        fin(false);
      };
      setTimeout(watchdog, 2200);
      setTimeout(fin, Math.max(3000, text.length * 130));
    };
    fire();                     // 必须留在用户手势里同步调用，延时会被 Chrome 拦成 not-allowed
  });
}
let ACUR = null;
function stopAll(){ RUN++; if(ACUR){ try{ ACUR.pause(); }catch(e){} ACUR = null; } spkStop(); }
function yd(t){ return 'https://dict.youdao.com/dictvoice?type=2&audio=' + encodeURIComponent(t.slice(0, 480)); }
function playUrl(url){
  return new Promise(function(res){
    let done = false; const fin = ok => { if(!done){ done = true; res(ok); } };
    try{
      const a = new Audio(url); ACUR = a;
      a.onended = () => fin(true); a.onerror = () => fin(false);
      const p = a.play();
      if(p && p.catch) p.catch(() => fin(false));
      setTimeout(() => fin(a.readyState > 0), 14000);
    }catch(e){ fin(false); }
  });
}
function playEl(el, url){
  return new Promise(function(res){
    let done = false;
    const fin = ok => {
      if(done) return; done = true;
      if(!ok){ try{ if(el) el.pause(); }catch(e){} }
      res(ok);
    };
    if(!el) return playUrl(url).then(fin);
    try{
      el.onended = () => fin(true); el.onerror = () => { playUrl(url).then(fin); };
      ACUR = el; el.currentTime = 0;
      const p = el.play();
      if(p && p.catch) p.catch(() => { playUrl(url).then(fin); });
      setTimeout(() => fin(true), 12000);
    }catch(e){ playUrl(url).then(fin); }
  });
}
const PRE = { w: '', s: '', wa: null, sa: null };
function prefetch(){
  const w = cur(); if(!w) return;
  const s = plainSent(w.s);
  [PRE.wa, PRE.sa].forEach(a => { if(a){ try{ a.pause(); }catch(e){} } });
  try{
    if(PRE.w !== w.w){ PRE.w = w.w; PRE.wa = new Audio(yd(w.w)); PRE.wa.preload = 'auto'; }
    if(s && PRE.s !== s){ PRE.s = s; PRE.sa = new Audio(yd(s)); PRE.sa.preload = 'auto'; }
  }catch(e){}
}
/* 【v59·新增】不管你在音色里选的是不是「在线美音」，都从系统里找一个英文语音。
   在线音频不通时用它兜底 —— 有声音总比一点声音都没有好。 */
function anyEnVoice(){
  try{
    var vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    var c = vs.filter(function(v){ return /^en/i.test(v.lang || ''); });
    return c.find(function(v){ return /natural|neural|online/i.test(v.name); }) || c[0] || null;
  }catch(e){ return null; }
}
var __spkNoteT = {};
/* 【v59·新增】声音彻底出不来时给一句人话提示，别让页面静悄悄啥也不说 */
function spkFailNote(){
  var k = String(state.i);
  if(__spkNoteT[k]) return;
  __spkNoteT[k] = 1;
  toast('声音没出来：在线音频可能不通，或手机里没有英文语音。点一下「词」再试试');
}
function enVoice(){ const n = selEn(); return n ? spkPick('en-US') : null; }
function curZh(){
  const w = cur(); if(!w || !w.s) return '';
  return w.z || (zLoad()[plainSent(w.s)] || '');
}
function wordZh(w){
  if(!w || !w.tr || !w.tr.length) return '';
  return w.tr.map(t => t.cn).join('，').slice(0, 120);
}
function speakEnglish(text, rate){
  const v = enVoice();
  if(v) return spkSay(text, 'en-US', rate, v);
  return Promise.resolve(false);
}
let RUN = 0;
/* 【这是什么】朗读当前这个词（用系统语音）。手机没装英文语音时会提示你去设置里下载。 */
function speak(){                       // 点「词」：只读英文单词
  const w = cur(); if(!w) return;
  stopAll();
  const my = ++RUN;
  prefetch();
  (async function(){
    let ok = false;
    var v0 = enVoice() || anyEnVoice();      /* v60：单词也加上系统语音兜底 */
    if(v0) ok = await spkSay(w.w, 'en-US', 0.92, v0);
    if(my !== RUN) return;
    if(!ok) ok = await playEl(PRE.wa, yd(w.w));
    if(my !== RUN) return;
    if(!ok){ var vw = anyEnVoice(); if(vw) ok = await spkSay(w.w, 'en-US', 0.92, vw); }
    if(my !== RUN) return;
    if(!ok) spkFailNote();
  })();
}
function speakAll(){                    // 句子 → 句子译文 → 单词 → 单词释义
  const w = cur(); if(!w) return;
  stopAll();
  const my = ++RUN;
  prefetch();
  const s = plainSent(w.s), sz = curZh(), tw = wordZh(w);
  (async function(){
    if(s){
      /* 【v60】整句改成优先用手机/电脑自带的英文语音：在线音频对整句本来就不稳
         （查过：稍微长一点的句子它直接返 500，一个字都出不来），所以系统语音排第一。 */
      let ok = false;
      var v1 = enVoice() || anyEnVoice();
      if(v1) ok = await spkSay(s, 'en-US', 1.04, v1);
      if(my !== RUN) return;
      if(!ok) ok = await playEl(PRE.sa, yd(s));
      if(my !== RUN) return;
      if(!ok){ var vs1 = anyEnVoice(); if(vs1) ok = await spkSay(s, 'en-US', 1.04, vs1); }
      if(my !== RUN) return;
    }
    if(sz){ await spkSay(sz, 'zh-CN', 1.0, VC.zh || null); if(my !== RUN) return; }
    let okw = false;
    if(enVoice()) okw = await speakEnglish(w.w, 0.92);
    if(my !== RUN) return;
    if(!okw) await playEl(PRE.wa, yd(w.w));
    if(my !== RUN) return;
    if(tw){ await spkSay(tw, 'zh-CN', 1.0, VC.zh || null); }
  })();
}
/* 自动读只读句子：先英文原句、再中文译文；没有例句的词才退回读单词本身。 */
/* 【这是什么】朗读例句整句，跟着句子慢一点读，方便跟读。 */
function speakSent(){                   // 只读整句：英文原句 → 中文译文（没例句时退回读单词）
  const w = cur(); if(!w) return;
  stopAll();
  const my = ++RUN;
  prefetch();
  const s = plainSent(w.s), sz = curZh();
  (async function(){
    if(s){
      let ok = false;
      var v1 = enVoice() || anyEnVoice();     /* v60：整句优先系统语音，同上 */
      if(v1) ok = await spkSay(s, 'en-US', 1.04, v1);
      if(my !== RUN) return;
      if(!ok) ok = await playEl(PRE.sa, yd(s));
      if(my !== RUN) return;
      if(!ok){ var vs2 = anyEnVoice(); if(vs2) ok = await spkSay(s, 'en-US', 1.04, vs2); }
      if(my !== RUN) return;
      if(!ok){ spkFailNote(); return; }     /* v59：以前这里是静默失败，所以「自动读」看着像坏了 */
      if(sz) await spkSay(sz, 'zh-CN', 1.0, VC.zh || null);
      return;
    }
    let okw = false;
    if(enVoice()) okw = await speakEnglish(w.w, 0.92);
    if(my !== RUN) return;
    if(!okw) await playEl(PRE.wa, yd(w.w));
  })();
}
/* 【这是什么】「自动读句子」开关：翻到新词就自动读一遍例句。 */
function autoSpeak(){
  if(!AUTO) return;
  if(window.__silentPaint) return;
  if($('panel') && $('panel').classList.contains('open')) return;
  /* v59：原来延迟 240 毫秒再读，安卓/iOS 会把这次朗读当成“没经过用户点击”直接拦掉，
     表现就是自动读一直没声音。改成当场读，仍是同一次点击里发起的。 */
  try{ speakSent(); }catch(e){}
}

/* 开关自动读词：开了就每翻一个词自动读一遍句子，关掉就不读。 */
function toggleAuto(){
  AUTO = !AUTO;
  try{ localStorage.setItem('cet4-autoread', AUTO ? '1' : '0'); }catch(e){}
  const b = $('auto'); if(b){ b.textContent = AUTO ? '自动读句子·开' : '自动读句子'; b.classList.toggle('on', AUTO); }
  if(AUTO) speakSent();
}
/* ---- 句中单词点选加词 ---- */
// 判断句中某个词是不是当前词的变形（复数/过去式/分词/比较级/派生）
function formSuffix(x, b){
  const SUF = ['s','es','ed','d','ing','ly','ily','er','est','ment','ness','ings','ers'];
  for(let i=0;i<SUF.length;i++){
    const s = SUF[i];
    if(s === 'ily'){ if(b.endsWith('y') && x === b.slice(0,-1) + 'ily') return true; continue; }
    if(x === b + s) return true;                                    // depend + s
    if(b.endsWith('e') && x === b.slice(0,-1) + s) return true;      // shape -> shaped/shaping
    if(b.endsWith('y') && (x === b.slice(0,-1) + 'ies' || x === b.slice(0,-1) + 'ied')) return true; // try -> tried
    const last = b.slice(-1);
    if(/[bdgklmnprt]/.test(last) && x === b + last + s) return true; // stop -> stopped
  }
  return false;
}
function formHit(w, fw){
  const raw = String(w || '');
  const b = String(fw || '').toLowerCase().replace(/[\u2019']/g, '');
  if(!raw || !b) return false;
  if(!/^[a-z][a-z\-]*$/.test(b)) return false;
  if(b.length < 2) return false;
  if(raw.toLowerCase().replace(/[\u2019']/g, '') === b) return true;
  // people's / drug-taking / students’saliva 这类：取撇号或连字符前的部分比
  const core = raw.split(/[\u2019'\-]/)[0].toLowerCase().replace(/[\u2019']/g, '');
  if(core === b || formSuffix(core, b)) return true;
  return formSuffix(raw.toLowerCase().replace(/[\u2019']/g, ''), b);
}
/* 例句里标注过的生词：按拼写记，存本机（关掉页面再回来还是橙的）。
   点一下=标橙，再点一下=浮层出释义，不往词表里加词。 */
var MARKS = new Set();
try{ JSON.parse(localStorage.getItem('cet4-marked-v1') || '[]').forEach(function(k){ if(k) MARKS.add(String(k).toLowerCase()); }); }catch(e){}
/* v106：模板（议论文/应用文）点过的词，独立一份，供「我的生词」汇总页签 */
/* v109：议论文、应用文模板生词本分开存，互不串；旧版合并键里的词并入应用文，避免已标词丢失 */
var TPL_ESS = new Set(), TPL_APP = new Set();
try{ JSON.parse(localStorage.getItem('cet4-tpl-essay-v1') || '[]').forEach(function(k){ if(k) TPL_ESS.add(String(k).toLowerCase()); }); }catch(e){}
try{ JSON.parse(localStorage.getItem('cet4-tpl-app-v1') || '[]').forEach(function(k){ if(k) TPL_APP.add(String(k).toLowerCase()); }); }catch(e){}
try{ JSON.parse(localStorage.getItem('cet4-tpl-marks-v1') || '[]').forEach(function(k){ if(k) TPL_APP.add(String(k).toLowerCase()); }); }catch(e){}
/* 取当前模块对应的模板生词本：essay→议论文，其余模板→应用文 */
function tplSet(m){ return m === 'essay' ? TPL_ESS : TPL_APP; }
function tplMarkSave(){
  try{ localStorage.setItem('cet4-tpl-essay-v1', JSON.stringify(Array.from(TPL_ESS))); }catch(e){}
  try{ localStorage.setItem('cet4-tpl-app-v1', JSON.stringify(Array.from(TPL_APP))); }catch(e){}
  /* 正打开的「我的生词」页签标完立刻刷新列表 */
  try{
    if(document.body.classList.contains('applet') && APP && APP.av === 'mine') appletShow();
    if(document.body.classList.contains('essay') && ESS && ESS.ev === 'mine') essayShow();
  }catch(e){}
}
function marksSave(){
  try{ localStorage.setItem('cet4-marked-v1', JSON.stringify(Array.from(MARKS))); }catch(e){}
  /* v79：只要橙色标注变了（不管是点词加的，还是小卡里取消的），翻译模块的数就当场跟着变 */
  try{
    if(document.body.classList.contains('pred')){
      pdTabBadge();
      if(PD && PD.v === 'word') pdShow();
    }
  }catch(e){}
  try{ cloudPushLater(); }catch(e){}
}

function wrapSent(html, focus, once, hot){
  if(!html) return '';
  const clean = String(html).replace(/<\/?b[^>]*>/gi, '');
  const fw = String(focus || '').toLowerCase().replace(/[\u2019']/g, '');
  // 按“词”判断句中有没有原样出现，避免 people's / drug-taking 被误判成已出现
  let hasStrict = false;
  if(fw){
    clean.replace(/([A-Za-z][A-Za-z\u2019'\-]*)/g, function(tk){
      if(tk.toLowerCase().replace(/[\u2019']/g, '') === fw) hasStrict = true;
      return tk;
    });
  }
  let done = false;
  return clean.replace(/(^|>)([^<]+)(<|$)/g, function(m, pre, txt, post){
    const t = txt.replace(/([A-Za-z][A-Za-z\u2019'\-]*)/g, function(w){
      let mark = false;
      const lw = w.toLowerCase().replace(/[\u2019']/g, '');
      if(fw && lw === fw) mark = true;
      else if(fw && !hasStrict && !done && formHit(lw, fw)) mark = true;  // 只标第一处变形
      if(mark) done = true;
      return '<span class="wclick' + (MARKS.has(lw) ? ' mk' : '') + '" data-w="' + w.replace(/"/g,'') + '">' + (mark ? '<b' + (hot ? ' class="hot"' : (once ? ' class="once"' : '')) + '>' + w + '</b>' : w) + '</span>';
    });
    return pre + t + post;
  });
}
function adjustGroups(at){
  const gs = SETS[mode] && SETS[mode].data ? SETS[mode].data.groups : null;
  if(!gs) return;
  gs.forEach(function(g){
    const end = g.s + g.n - 1;
    if(g.s >= at + 1) g.s += 1;
    if(end >= at + 1) g.n += 1;
  });
}

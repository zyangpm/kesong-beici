/* ===== 05-match · 长篇阅读 · 段落匹配（字母段落 / 题目 36-45 / 我标的词 / 记录） =====
   对应原 app.html 第 3495-4079 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* ================= v80：长篇阅读 · 段落匹配 =================
   你要的东西在这里分成两套存，互不干扰：
   ① 字母段落 A/B/C…（一整段原文，一屏一段）—— 记「这段读得懂吗」
   ② 数字题目 36–45（题干一题一屏）—— 记「这题会不会选」
   两边的「不会 / 模糊 / 会」各记各的，记录页也是两档分开看。 */
const PMK = 'cet4-match-v1';
let PM = null;

function pmLoad(){
  const d = {v:'p', set:'', p:0, q:0, wi:0, scope:'set', m:{}, rk:'q', rev:0};
  try{
    const raw = localStorage.getItem(PMK);
    if(raw){
      const o = JSON.parse(raw);
      ['v','set','p','q','wi','rk','rev','scope'].forEach(function(k){ if(o[k] !== undefined) d[k] = o[k]; });
      if(o.m && typeof o.m === 'object') d.m = o.m;
    }
  }catch(e){}
  PM = d;
}
function pmSave(){ try{ localStorage.setItem(PMK, JSON.stringify(PM)); }catch(e){} }
function pmList(){ return (SETS.pmat && SETS.pmat.data && SETS.pmat.data.sets) || []; }
function pmCur(){
  if(!PM) return null;   /* v112：非段落匹配模块 PM 未载入，直接兜底返回空，避免读 PM.set 抛错 */
  const l = pmList(); if(!l.length) return null;
  /* v81：存档存套卷 id，不存序号 —— 以后补新套卷也不会把你的位置顶乱 */
  for(let i = 0; i < l.length; i++) if(l[i].id === PM.set) return l[i];
  return l[0];
}
/* 存档键带上套卷 id，换套卷不会串味 */
function pmKp(k){ const s = pmCur(); return (s ? s.id : '') + '|P|' + k; }
function pmKq(no){ const s = pmCur(); return (s ? s.id : '') + '|Q|' + no; }
function pmLabel(v){ return ['不会','模糊','会'][v] || ''; }

function pmEnter(){
  pmLoad();
  if(!pmList().length){
    $('matBody').innerHTML = '<div class="pdcard"><div class="pdnote">数据没载入成功，返回再进一次试试。</div></div>';
    return;
  }
  const l0 = pmList();
  let hit = false;
  for(let i = 0; i < l0.length; i++) if(l0[i].id === PM.set) hit = true;
  PM.set = hit ? PM.set : l0[0].id;
  const st = pmCur();
  if(PM.p >= st.paras.length) PM.p = 0;
  if(PM.q >= st.qs.length) PM.q = 0;
  pmFillSet();
  pmBindOnce();
  pmShow();
}
function pmLeave(){ document.body.classList.remove('mat'); pmSave(); }
function pmFillSet(){
  const sel = $('mSet'); if(!sel) return;
  const l = pmList();
  let html = '', last = '';
  l.forEach(function(s){
    const y = s.label.slice(0, 7);
    if(y !== last){
      if(last) html += '</optgroup>';
      html += '<optgroup label="' + y.slice(0, 4) + '年' + y.slice(5, 7) + '月">';
      last = y;
    }
    html += '<option value="' + s.id + '">' + pdEsc(s.label) + ' · ' + pdEsc(String(s.title).slice(0, 22)) + '</option>';
  });
  if(last) html += '</optgroup>';
  sel.innerHTML = html;
  sel.value = PM.set;
}
/* 顶部控件只绑一次，避免反复进模块叠监听 */
let PM_BOUND = false;
function pmBindOnce(){
  if(PM_BOUND) return; PM_BOUND = true;
  const tabs = $('matTabs');
  if(tabs) tabs.addEventListener('click', function(e){
    const b = e.target.closest('.pdt'); if(!b) return;
    if(b.dataset.mv === PM.v) return;
    PM.v = b.dataset.mv; PM.rev = 0; pmShow();
  });
  const sel = $('mSet');
  if(sel) sel.addEventListener('change', function(){ PM.set = sel.value; PM.p = 0; PM.q = 0; PM.wi = 0; PM.rev = 0; pmShow(); });
  const pv = $('matPrev'), nx = $('matNext');
  if(pv) pv.addEventListener('click', function(){ pmStep(-1); });
  if(nx) nx.addEventListener('click', function(){ pmStep(1); });
  /* 滚一下就收起「点词释义」小卡片，跟翻译那边一个规矩 */
  const bd = $('matBody');
  if(bd) bd.addEventListener('scroll', function(){
    try{ const pop = document.getElementById('wpop'); if(pop) pop.classList.remove('on'); }catch(e){}
  }, {passive:true});
}
function pmStep(d){
  if(PM.v === 'r') return;
  if(PM.v === 'p') pmNextP(d);
  else if(PM.v === 'w') pmNextW(d);
  else { PM.rev = 0; pmNextQ(d); }
}
function pmShow(){ if(!PM) pmLoad(); pmHead(); if(PM.v === 'p') pmPara(); else if(PM.v === 'q') pmQuiz(); else if(PM.v === 'w') pmWordView(); else pmRec(); pmCleanMarks(); pmSave(); }

function pmHead(){
  if(!PM) return;
  const st = pmCur();
  const tabs = $('matTabs');
  if(tabs) tabs.querySelectorAll('.pdt').forEach(function(b){ b.classList.toggle('on', b.dataset.mv === PM.v); });
  const hide = (PM.v === 'r') ? 'hidden' : '';
  try{ $('matPrev').style.visibility = hide; $('matNext').style.visibility = hide; }catch(e){}
  if(!st){ $('matPos').innerHTML = ''; return; }
  if(PM.v === 'p'){
    $('matPos').innerHTML = '<b>' + (PM.p + 1) + '</b> / ' + st.paras.length;
  }else if(PM.v === 'q'){
    $('matPos').innerHTML = '<b>' + (PM.q + 1) + '</b> / ' + st.qs.length;
  }else if(PM.v === 'w'){
    const arr = pmMarkedWords();
    $('matPos').innerHTML = '<b>' + (arr.length ? (pmWI() + 1) : 0) + '</b> / ' + arr.length;
  }else{
    let a = 0, b = 0, c = 0;
    st.paras.forEach(function(x){ if(PM.m[pmKp(x.k)] !== undefined) a++; });
    st.qs.forEach(function(x){ if(PM.m[pmKq(x.no)] !== undefined) b++; });
    const warr = pmMarkedWords();
    warr.forEach(function(it){ if(PM.m[pmKWORD(it.key)] !== undefined) c++; });
    $('matPos').innerHTML = '段落 <b>' + a + '</b>/' + st.paras.length + ' · 题目 <b>' + b + '</b>/' + st.qs.length + ' · 词 <b>' + c + '</b>/' + warr.length;
  }
}
function pmStat(){
  const st = pmCur(); let n = 0, no = 0, mid = 0, yes = 0;
  if(!st) return {n:n, no:no, mid:mid, yes:yes, total:0};
  const all = st.paras.map(function(x){ return PM.m[pmKp(x.k)]; }).concat(st.qs.map(function(x){ return PM.m[pmKq(x.no)]; }));
  all.forEach(function(v){ if(v === undefined) return; n++; if(v === 0) no++; else if(v === 1) mid++; else yes++; });
  return {n:n, no:no, mid:mid, yes:yes, total:all.length};
}

/* ---------- 视图一：字母段落（一屏一段） ---------- */
function pmPara(){
  const st = pmCur(); if(!st) return;
  const p = st.paras[PM.p]; if(!p) return;
  const key = pmKp(p.k), v = PM.m[key];
  const wc = String(p.en).split(/\s+/).filter(Boolean).length;
  let h = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">' + pdEsc(st.label) + '</span><span>' + pdEsc(st.title) + '</span><span>' + wc + ' 词</span></div>'
    + '<div class="pmk">段落 ' + pdEsc(p.k) + '</div>'
    + '<div class="pmtxt" data-pmscroll>' + pdClickable(p.en) + '</div>';
  if(p.zh){
    h += '<div class="pdbtn"><button class="pdb" id="pmZhBtn">看这段中文</button></div>'
      + '<div class="pda" id="pmZhBox">' + pdEsc(p.zh) + '</div>';
  }
  h += '<div class="pdprog"><i style="width:' + Math.round((PM.p + 1) / st.paras.length * 100) + '%"></i></div>'
    + '<div class="pdtip">' + (v === undefined ? '这段还没记' : '这段记的是：' + pmLabel(v))
    + ' ｜ 点英文里的词就能标橙，再点一下看中文 · 逐段过要比读整篇快</div>'
    + '</div>';
  $('matBody').innerHTML = h;
  const zb = $('pmZhBtn');
  if(zb) zb.onclick = function(){ const box = $('pmZhBox'); if(box) box.classList.add('on'); zb.style.display = 'none'; };
  /* 三档固定在屏幕底部，段落再长也不用滚到底才能评分 */
  const ft = $('matFoot');
  ft.className = 'matfoot on';
  ft.innerHTML = '<div class="pdact">'
    + '<button class="no' + (v === 0 ? ' on' : '') + '" data-pmv="0">不会</button>'
    + '<button class="mid' + (v === 1 ? ' on' : '') + '" data-pmv="1">模糊</button>'
    + '<button class="yes' + (v === 2 ? ' on' : '') + '" data-pmv="2">会</button></div>';
  ft.querySelectorAll('.pdact button').forEach(function(b){
    b.onclick = function(){ PM.m[key] = +b.dataset.pmv; pmNextP(1); };
  });
  $('matBody').scrollTop = 0;
}
function pmNextP(d){
  const st = pmCur(); if(!st) return;
  let n = PM.p + d;
  if(n < 0){ toast('已经是第一段了'); n = 0; }
  if(n >= st.paras.length){ toast('这一套的段落过完了，可以切到「题目 36–45」'); n = st.paras.length - 1; }
  PM.p = n; pmShow();
}

/* ---------- 视图二：题目 36–45（一屏一题） ---------- */
function pmQuiz(){
  const st = pmCur(); if(!st) return;
  const q = st.qs[PM.q]; if(!q) return;
  const key = pmKq(q.no), v = PM.m[key];
  const seg = st.paras.filter(function(p){ return p.k === q.ans; })[0] || null;
  let h = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">' + pdEsc(st.label) + '</span><span>' + pdEsc(st.title) + '</span><span>第 ' + (PM.q + 1) + ' / ' + st.qs.length + ' 题</span></div>'
    + '<div class="pmk">' + q.no + '</div>'
    + '<div class="pmtxt">' + pdClickable(q.en) + '</div>'
    + (q.zh ? '<div class="pdzhm">' + pdEsc(q.zh) + '</div>' : '');
  if(PM.rev){
    h += '<div class="pmans on"><div>答案是 <b>' + pdEsc(q.ans) + '</b> 段</div>'
      + (seg ? '<div style="margin-top:8px">' + pdClickable(seg.en) + '</div>' : '')
      + (seg && seg.zh ? '<div style="margin-top:6px;color:#777">' + pdEsc(seg.zh) + '</div>' : '')
      + '</div>';
  }
  h += '<div class="pdprog"><i style="width:' + Math.round((PM.q + 1) / st.qs.length * 100) + '%"></i></div>'
    + '<div class="pdtip">' + (v === undefined ? '这题还没记' : '这题记的是：' + pmLabel(v))
    + ' ｜ 36–45 各记各的，跟段落那档不混</div>'
    + '</div>';
  $('matBody').innerHTML = h;
  const ft2 = $('matFoot');
  ft2.className = 'matfoot on';
  if(!PM.rev){
    ft2.innerHTML = '<div class="pdbtn"><button class="pdb main" id="pmRev">看答案（空格）</button></div>';
    $('pmRev').onclick = function(){ PM.rev = 1; pmShow(); };
  }else{
    ft2.innerHTML = '<div class="pdact">'
      + '<button class="no' + (v === 0 ? ' on' : '') + '" data-pmv="0">不会</button>'
      + '<button class="mid' + (v === 1 ? ' on' : '') + '" data-pmv="1">模糊</button>'
      + '<button class="yes' + (v === 2 ? ' on' : '') + '" data-pmv="2">会</button></div>';
    ft2.querySelectorAll('.pdact button').forEach(function(b){
      b.onclick = function(){ PM.m[key] = +b.dataset.pmv; PM.rev = 0; pmNextQ(1); };
    });
  }
  $('matBody').scrollTop = 0;
}
function pmNextQ(d){
  const st = pmCur(); if(!st) return;
  let n = PM.q + d;
  if(n < 0){ toast('已经是第一题了'); n = 0; }
  if(n >= st.qs.length){ toast('这一套的 36–45 都过完了'); n = st.qs.length - 1; }
  PM.q = n; PM.rev = 0; pmShow();
}

/* ---------- 视图三：我标的词（只认你自己点橙的词，系统不替你挑、不替你标） ---------- */
function pmKeyOf(raw){ return String(raw).toLowerCase().replace(/[\u2019']/g, ''); }
/* 阅读里点的词单独记一本：跟翻译模块那个橙色本子分开，
   免得你打开「我标的词」先看到一堆以前在别处标过、自己都没印象的词 */
/* 标注本按套卷分桶：{ setId: Set(keys) }，这套点的词只在这套显示，不跟别的套串。
   旧版是扁平数组（不分套），迁到 __legacy__ 桶保留，但不进任何当前套视图。 */
const PM_MARK = {};
(function(){
  const legacy = new Set();
  try{
    const raw = JSON.parse(localStorage.getItem('cet4-pm-marked-v1') || '[]');
    if(Array.isArray(raw)){
      raw.forEach(function(k){ if(k) legacy.add(String(k).toLowerCase()); });
      PM_MARK.__legacy__ = legacy;
    }else if(raw && typeof raw === 'object'){
      Object.keys(raw).forEach(function(sid){
        PM_MARK[sid] = new Set((raw[sid] || []).map(function(k){ return String(k).toLowerCase(); }));
      });
    }
  }catch(e){}
})();
/* 当前套卷 id；PM 还没载入时 pmCur 会兜底返回第一套 */
function pmMarkSid(){ const s = pmCur(); return s ? s.id : ''; }
function pmMarkBucket(){
  const sid = pmMarkSid();
  if(!PM_MARK[sid]) PM_MARK[sid] = new Set();
  return PM_MARK[sid];
}
function pmMarkHas(key){ const b = PM_MARK[pmMarkSid()]; return !!b && b.has(key); }
function pmMarkAdd(key){ pmMarkBucket().add(key); }
function pmMarkDelete(key){ const b = PM_MARK[pmMarkSid()]; if(b) b.delete(key); }
/* 每套只认这套亲自点的词，旧版不分套的历史标注（legacy）不再回填进任何套视图。
   一次性清掉之前几版回填进套桶的 legacy 残留；这套新点的词（不在 legacy）保留。 */
(function cleanLegacy(){
  const legacy = PM_MARK.__legacy__; if(!legacy) return;
  Object.keys(PM_MARK).forEach(function(sid){
    if(sid === '__legacy__') return;
    const b = PM_MARK[sid]; if(!b) return;
    Array.from(b).forEach(function(k){ if(legacy.has(k)) b.delete(k); });
  });
  try{ localStorage.removeItem('cet4-pm-mark-bf-v1'); }catch(e){}
  pmMarkSave();
})();
function pmMarkSave(){
  const out = {};
  Object.keys(PM_MARK).forEach(function(sid){ out[sid] = Array.from(PM_MARK[sid]); });
  try{ localStorage.setItem('cet4-pm-marked-v1', JSON.stringify(out)); }catch(e){}
}
function pmWordMap(){
  if(pmWordMap.c) return pmWordMap.c;
  const mp = {};
  DATA.words.forEach(function(x){ mp[String(x.w).toLowerCase()] = x; });
  pmWordMap.c = mp;
  return mp;
}
/* 释义：先查 4500 原形，查不到按 -ing/-ed/-s 回退；主表再没有，走补充释义/其它词库/短语兜底 */
function pmDef(key){
  const mp = pmWordMap();
  let hit = mp[key], inBase = !!hit;
  if(!hit){
    const cd = deriveCands(key);
    for(let i = 0; i < cd.length; i++){ if(mp[cd[i]]){ hit = mp[cd[i]]; break; } }
    if(hit) inBase = true;
  }
  /* 主表没有：复用全站查词链（自己补过的释义 → 其它已载入词库 → 重点短语） */
  if(!hit){
    const w = wordDefOf(key);
    if(w && w.tr && w.tr.length){ hit = w; inBase = false; }
  }
  if(!hit) return null;
  return {ph: hit.ph || '', cn: (hit.tr || []).map(function(t){ return t.pos ? (t.pos + ' ' + t.cn) : t.cn; }).join('；'), inBase: inBase};
}
/* 本套：扫这套段落和题干，只留下你点过、变橙的那些词。每次现算，标完回来立刻能看到 */
function pmMarkedWords(){
  const st = pmCur(); if(!st) return [];
  const seen = {}, out = [];
  const scan = function(text, seg){
    const sents = String(text).match(/[^.!?]+[.!?]?/g) || [text];
    sents.forEach(function(sn){
      const ws = sn.match(/[A-Za-z][A-Za-z'-]*/g) || [];
      ws.forEach(function(raw){
        const key = pmKeyOf(raw);
        if(!key || key.length < 3 || seen[key] || !pmMarkHas(key)) return;
        seen[key] = 1;
        const d = pmDef(key);
        out.push({w: raw, key: key, ph: d ? d.ph : '', cn: d ? d.cn : '', inBase: d ? !!d.inBase : false, sent: sn.trim(), seg: seg});
      });
    });
  };
  st.paras.forEach(function(p){ scan(p.en, p.k); });
  st.qs.forEach(function(q){ scan(q.en, '题 ' + q.no); });
  return out;
}
/* 阅读区里的橙色只认本模块的标注：翻译模块早先标的词不再把这里染成一片橙 */
function pmCleanMarks(){
  try{
    document.querySelectorAll('#matBody .wclick.mk').forEach(function(x){
      if(!pmMarkHas(pmKeyOf(x.dataset.w || ''))) x.classList.remove('mk');
    });
  }catch(e){}
}
function pmKWORD(key){ return (pmCur() ? pmCur().id : '') + '|W|' + key; }
function pmWI(){
  const arr = pmMarkedWords();
  if(!arr.length) return 0;
  if(PM.wi >= arr.length) PM.wi = 0;
  if(PM.wi < 0) PM.wi = 0;
  return PM.wi;
}
function pmWordView(){
  const st = pmCur(); if(!st) return;
  const arr = pmMarkedWords();
  const ft0 = $('matFoot');
  if(!arr.length){
    $('matBody').innerHTML = '<div class="pdcard">'
      + '<div class="pdnote" style="line-height:1.9">'
      + '这一套你还没标词。'
      + '<br>回到「字母段落」，点英文里的词 —— 它变橙，就会出现在这里。'
      + '<br>这里只放你在阅读里点的词，翻译模块标的那些不会混进来。'
      + '</div></div>';
    if(ft0){ ft0.className = 'matfoot'; ft0.innerHTML = ''; }
    pmCleanMarks(); return;
  }
  const i = pmWI(), it = arr[i];
  const key = pmKWORD(it.key), v = PM.m[key];
  let h = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">' + pdEsc(st.label) + '</span>'
    + '<span>这一套标了 ' + arr.length + ' 个</span></div>'
    + '<div class="pmk">' + pdEsc(it.w) + '</div>'
    + (it.ph ? '<div class="pmph">/' + pdEsc(it.ph) + '/</div>' : '')
    + '<div class="pmcn">'
      + (it.cn
        ? pdEsc(it.cn) + (it.inBase ? '' : '<span class="pmnb">4500 表未收录</span>')
        : '<span class="pmnb">4500 表未收录</span> <button class="pmai" id="pmAiBtn">用 AI 查释义</button>')
      + '</div>'
    + '<div class="pmsent">' + pdClickable(it.sent) + '</div>'
    + '<div class="pmfrom">出自 ' + (String(it.seg).indexOf('题') === 0 ? pdEsc(it.seg) : '段落 ' + pdEsc(it.seg)) + '</div>'
    + '<div class="pdprog"><i style="width:' + Math.round((i + 1) / arr.length * 100) + '%"></i></div>'
    + '<div class="pdtip">' + (v === undefined ? '还没记' : '记的是：' + pmLabel(v)) + ' ｜ 1 不会 · 2 模糊 · 3 会，评完自动下一个</div>'
    + '</div>';
  $('matBody').innerHTML = h;
  pmCleanMarks();
  $('matFoot').className = 'matfoot on';
  $('matFoot').innerHTML = '<div class="pdact">'
    + '<button class="no' + (v === 0 ? ' on' : '') + '" data-pmw="0">不会</button>'
    + '<button class="mid' + (v === 1 ? ' on' : '') + '" data-pmw="1">模糊</button>'
    + '<button class="yes' + (v === 2 ? ' on' : '') + '" data-pmw="2">会</button></div>';
  $('matFoot').querySelectorAll('.pdact button').forEach(function(b){
    b.onclick = function(){ PM.m[key] = +b.dataset.pmw; pmNextW(1); };
  });
  const aiBtn = $('pmAiBtn');
  if(aiBtn) aiBtn.onclick = function(){ pmAiLookup(it); };
  $('matBody').scrollTop = 0;
}
/* 词卡本地查不到释义时，走 DeepSeek 现场查，查到存进补充释义本，下次直接出 */
function pmAiLookup(it){
  if(!it) return;
  if(!dsKey()){ needKey(function(){ pmAiLookup(it); }); return; }
  toast('AI 正在查「' + it.w + '」…');
  dsAsk(it.w).then(function(t){
    const d = cleanDef(t);
    if(d){ defSet(it.w, d); pmShow(); } else { toast('AI 也没查出这个词'); }
  }).catch(function(){ toast('AI 没连上，稍后再试'); });
}
function pmNextW(d){
  const arr = pmMarkedWords(); if(!arr.length) return;
  let n = pmWI() + d;
  if(n < 0){ toast('已经是第一个了'); n = 0; }
  if(n >= arr.length){ toast('到头了，再去段落里标几个词'); n = arr.length - 1; }
  PM.wi = n; pmShow();
}
/* ---------- 视图三：记录（段落 / 题目两个分档） ---------- */
function pmRec(){
  const st = pmCur(); if(!st) return;
  const rk = PM.rk || 'q';
  const ft0 = $('matFoot'); if(ft0){ ft0.className = 'matfoot'; ft0.innerHTML = ''; }
  let h = '<div class="pdcard"><div class="pdchunk">'
    + '<button id="pmRkQ" class="' + (rk === 'q' ? 'on' : '') + '">题目 36–45</button>'
    + '<button id="pmRkP" class="' + (rk === 'p' ? 'on' : '') + '">段落</button>'
    + '<button id="pmRkW" class="' + (rk === 'w' ? 'on' : '') + '">我标的词</button></div>';
  let done = 0, no = 0, mid = 0, yes = 0;
  if(rk === 'q'){
    st.qs.forEach(function(q){ const v = PM.m[pmKq(q.no)]; if(v === undefined) return; done++; if(v === 0) no++; else if(v === 1) mid++; else yes++; });
    h += '<div class="pdtip">题目：记了 ' + done + ' / ' + st.qs.length + ' 题 · 不会 ' + no + ' · 模糊 ' + mid + ' · 会 ' + yes + '（点题号直接跳到那题）</div><div class="pmlist">';
    st.qs.forEach(function(q,i){
      const v = PM.m[pmKq(q.no)];
      h += '<button data-pmjq="' + i + '" class="' + (v === undefined ? '' : 's' + v) + (i === PM.q ? ' cur' : '') + '">' + q.no + '</button>';
    });
    h += '</div>';
  }else if(rk === 'w'){
    const arr = pmMarkedWords();
    arr.forEach(function(it){ const v = PM.m[pmKWORD(it.key)]; if(v === undefined) return; done++; if(v === 0) no++; else if(v === 1) mid++; else yes++; });
    if(!arr.length){
      h += '<div class="pdnote" style="line-height:1.9">这一套还没标词。<br>去「字母段落」点单词，它变橙之后就会出现在这。</div>';
    }else{
      h += '<div class="pdtip">本套标了 ' + arr.length + ' 个，评过 ' + done + ' 个 · 不会 ' + no + ' · 模糊 ' + mid + ' · 会 ' + yes + '（点词跳过去）</div><div class="pmlist">';
      arr.forEach(function(it,i){
        const v = PM.m[pmKWORD(it.key)];
        h += '<span class="pmchip"><button data-pmjw="' + i + '" class="' + (v === undefined ? 'g' : 's' + v) + (i === PM.wi ? ' cur' : '') + '">' + pdEsc(it.w) + '</button>'
          + '<button class="pmcx" data-pmdel="' + pdEsc(it.key) + '" title="取消标注">×</button></span>';
      });
      h += '</div>';
    }
  }else{
    st.paras.forEach(function(p){ const v = PM.m[pmKp(p.k)]; if(v === undefined) return; done++; if(v === 0) no++; else if(v === 1) mid++; else yes++; });
    h += '<div class="pdtip">段落：记了 ' + done + ' / ' + st.paras.length + ' 段 · 不会 ' + no + ' · 模糊 ' + mid + ' · 会 ' + yes + '（点字母直接跳到那段）</div><div class="pmlist">';
    st.paras.forEach(function(p,i){
      const v = PM.m[pmKp(p.k)];
      h += '<button data-pmjp="' + i + '" class="' + (v === undefined ? '' : 's' + v) + (i === PM.p ? ' cur' : '') + '">' + pdEsc(p.k) + '</button>';
    });
    h += '</div>';
  }
  h += '<div class="pdtip" style="margin-top:14px">颜色：红＝不会 · 黄＝模糊 · 绿＝会 · 灰＝还没评。评完一档，这里才会变色；三档分开记，句子那套记录在「四级翻译预测」里，各是各的。</div></div>';
  $('matBody').innerHTML = h;
  const a = $('pmRkQ'), b = $('pmRkP'), c = $('pmRkW');
  if(a) a.onclick = function(){ PM.rk = 'q'; pmShow(); };
  if(b) b.onclick = function(){ PM.rk = 'p'; pmShow(); };
  if(c) c.onclick = function(){ PM.rk = 'w'; pmShow(); };
  $('matBody').querySelectorAll('[data-pmjq]').forEach(function(btn){
    btn.onclick = function(){ PM.v = 'q'; PM.q = +btn.dataset.pmjq; PM.rev = 0; pmShow(); };
  });
  $('matBody').querySelectorAll('[data-pmjp]').forEach(function(btn){
    btn.onclick = function(){ PM.v = 'p'; PM.p = +btn.dataset.pmjp; PM.rev = 0; pmShow(); };
  });
  $('matBody').querySelectorAll('[data-pmjw]').forEach(function(btn){
    btn.onclick = function(){ PM.v = 'w'; PM.wi = +btn.dataset.pmjw; pmShow(); };
  });
  $('matBody').querySelectorAll('[data-pmdel]').forEach(function(btn){
    btn.onclick = function(ev){
      ev.stopPropagation();
      const key = String(btn.dataset.pmdel || '').toLowerCase();
      MARKS.delete(key); marksSave();
      if(pmMarkHas(key)){ pmMarkDelete(key); pmMarkSave(); }
      markSameWord(key, false);
      pmShow();
    };
  });
  $('matBody').scrollTop = 0;
}

/* 键位：空格看答案、1/2/3 记三档、← → 翻页，和句子练一套手感 */
function pmKey(e){
  if(e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if(k === ' ' || e.code === 'Space'){
    e.preventDefault();
    if(PM && PM.v === 'q' && !PM.rev){ PM.rev = 1; pmShow(); }
    return;
  }
  if(k === '1' || k === '2' || k === '3'){
    e.preventDefault();
    const st = pmCur(); if(!st) return;
    if(PM.v === 'p'){ PM.m[pmKp(st.paras[PM.p].k)] = +k - 1; pmNextP(1); }
    else if(PM.v === 'w'){ const arr = pmMarkedWords(); if(arr.length){ PM.m[pmKWORD(arr[pmWI()].key)] = +k - 1; pmNextW(1); } }
    else if(PM.v === 'q'){ PM.m[pmKq(st.qs[PM.q].no)] = +k - 1; PM.rev = 0; pmNextQ(1); }
    return;
  }
  if(k === 'ArrowRight'){ e.preventDefault(); if(PM.v === 'r') return; if(PM.v === 'p') pmNextP(1); else if(PM.v === 'w') pmNextW(1); else { PM.rev = 0; pmNextQ(1); } return; }
  if(k === 'ArrowLeft'){ e.preventDefault(); if(PM.v === 'r') return; if(PM.v === 'p') pmNextP(-1); else if(PM.v === 'w') pmNextW(-1); else { PM.rev = 0; pmNextQ(-1); } return; }
}

/* 页签 / 上下篇按钮（PC 和手机都走这里） */
document.addEventListener('click', function(e){
  const tab = e.target.closest && e.target.closest('#pdTabs .pdt');
  if(tab){
    /* 切页签只换视图，不动句子进度：上次停在第几句，回来还是那句 */
    PD.v = tab.dataset.v; PD.rev = 0;
    if(PD.v === 'word') pdWordFocusNew();
    pdShow(); return;
  }
  if(e.target.closest && e.target.closest('#pdPrev')){
    if(PD.v === 'rec') return;
    if(PD.v === 'word'){ pdWordStep(-1); return; }
    if(PD.v === 'article'){ PD.t = (PD.t - 1 + pdTopics().length) % pdTopics().length; PD.rev = 0; pdShow(); }
    else { pdNextSent(-1); }
    return;
  }
  if(e.target.closest && e.target.closest('#pdNext')){
    if(PD.v === 'rec') return;
    if(PD.v === 'word'){ pdWordStep(1); return; }
    if(PD.v === 'article'){ PD.t = (PD.t + 1) % pdTopics().length; PD.rev = 0; pdShow(); }
    else { pdNextSent(1); }
    return;
  }
});

function switchMode(m){
  if(SPZ) spzExit();   /* 换模块自动退出拼写（v55） */
  if(QZ) qzExit();
  if(m === mode || !SETS[m]) return;
  /* v69：从翻译模块切走时，把它那套视图收起来，别挡住单词卡；essay 同理 */
  if(mode === 'lxypred' || mode === 'pmat' || mode === 'essay' || mode === 'applet'){ try{ pdLeave(); }catch(e){} document.body.classList.remove('essay'); document.body.classList.remove('applet'); }
  if(!SETS[m].data){
    toast('正在载入「' + SETS[m].title.replace(' · 背词台','') + '」…');
    /* v108：先摆出目标独立视图壳 + 载入占位，避免裸停在单词卡；数据回来后 enter 再覆盖占位 */
    var SHELL = {essay:['essay','#essayBody'], applet:['applet','#appletBody'], lxypred:['pred','#pdBody'], pmat:['mat','#matBody']};
    var sh = SHELL[m];
    if(sh){
      ['pred','mat','essay','applet'].forEach(function(c){ document.body.classList.remove(c); });
      document.body.classList.add('pred'); document.body.classList.add(sh[0]);
      var be = $(sh[1]); if(be) be.innerHTML = '<div class="pdcard"><div class="pdnote">正在载入…</div></div>';
    }
    loadMod(m).then(function(){ switchMode(m); }).catch(function(){ toast('载入失败，检查网络后重试'); });
    return;
  }
  if(REV){ state.i = REV.origI; REV = null; }
  if(mode !== 'lxypred' && mode !== 'pmat' && mode !== 'essay' && mode !== 'applet') save();   /* 整页视图不写单词进度，免得把当前词位置冲掉 */
  mode = m;
  try{ localStorage.setItem(KEY_MODE, mode); }catch(e){}
  /* v100：议论文模板独立静态视图 */
  if(mode === 'essay'){
    document.title = '议论文模板 · 背词台';
    $('modes').querySelectorAll('.mbtn').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    try{ if($('msel')) $('msel').value = mode; }catch(e){}
    document.body.classList.add('pred');
    document.body.classList.add('essay');
    essayEnter();
    toast('已切到「议论文模板」');
    return;
  }
  /* v100：应用文模板独立静态视图 */
  if(mode === 'applet'){
    document.title = '应用文模板 · 背词台';
    $('modes').querySelectorAll('.mbtn').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    try{ if($('msel')) $('msel').value = mode; }catch(e){}
    document.body.classList.add('pred');
    document.body.classList.add('applet');
    appletEnter();
    toast('已切到「应用文模板」');
    return;
  }
  /* v80：段落匹配也是另一套页面，先接住它 */
  if(mode === 'pmat'){
    document.title = '长篇阅读 · 段落匹配';
    $('modes').querySelectorAll('.mbtn').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    try{ if($('msel')) $('msel').value = mode; }catch(e){}
    document.body.classList.add('pred');
    document.body.classList.add('mat');
    pmEnter();
    toast('段落匹配：字母段落和 36–45 题目分开记');
    return;
  }
  /* v69：翻译预测是另一套页面，到这里就交给它，不走下面的单词渲染 */
  if(mode === 'lxypred'){
    document.title = '四级翻译预测 · 背词台';
    $('modes').querySelectorAll('.mbtn').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    try{ if($('msel')) $('msel').value = mode; }catch(e){}
    document.body.classList.add('pred');
    document.body.classList.remove('mat');
    pdEnter();
    toast('已切到「四级翻译预测」');
    return;
  }
  tagGroupsAll();
  tagFreqAll();
  applyAdds(mode);
  words = SETS[mode].data.words;
  state = loadModState(mode);
  document.title = SETS[mode].title;
  $('modes').querySelectorAll('.mbtn').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
  try{ if($('msel')) $('msel').value = mode; }catch(e){}
  FILC = null; closePanel(); buildYears(); render();
  if(mode === 'base'){ try{ loadEx(); }catch(e){} }
  /* 进页面就在后台把阅读那块的词表备好，这样下拉里「汇总不会 N 词」一开始就是完整数（含阅读），不用等切过去才变（v49） */
  try{ setTimeout(function(){ try{ warmReadMods(); }catch(e){} }, 600); }catch(e){}
  toast('已切到「' + SETS[mode].title.replace(' · 背词台','') + '」');
}


/* ===== 03-card · 存档读写 · 单词卡渲染 · 构词拆解 · 补译 · 档位切换 · 模块切换 =====
   对应原 app.html 第 1624-2631 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* 存档：把当前进度写进本机 localStorage，并排队上传云端。
   坑：回炉中的 state.i 是被临时拉走的，写档要写回进回炉前的位置（REV.origI），否则云端同步会把位置拉歪。 */
/* 【这是什么】把你现在的进度写回浏览器，刷新、关掉再打开都还在。 */
function save(){
  try{
    state.t = Date.now();          /* 供同步合并判断「这一份是谁最后动过的」 */
    if(mode === 'base'){
      if(REV){ const bak = state.i; state.i = REV.origI; localStorage.setItem(skey(mode), JSON.stringify(state)); state.i = bak; cloudPushLater(); return; }
      localStorage.setItem(skey(mode), JSON.stringify(state));
    } else {
      const g0 = curG();
      const gp = (g0 >= 0) ? g0 : lastG(mode);
      if(REV){ const bak = state.i; state.i = REV.origI; saveGrp(mode, gp); state.i = bak; cloudPushLater(); return; }
      saveGrp(mode, gp);
    }
  }catch(e){}
  cloudPushLater();
}
function cur(){ return words[state.i]; }
let TOAST_T = 0, TOAST_MSG = '';
/* 【这是什么】屏幕下方那一句黑色小提示（"已跳到第 3 个"这种），1.6 秒后自己消失。
   第二个参数 soft = 低优先级（比如"没连上同步"），刚弹过别的提示时它会先让一让，不盖掉你的操作反馈。 */
function toast(msg, soft){
  /* soft = 低优先级提示（比如「没连上同步」），刚弹过别的提示就先让一让，别盖掉用户操作的反馈 */
  if(soft && Date.now() - TOAST_T < 1200) return;
  const t=$('toast'); t.textContent=msg; t.classList.add('on'); TOAST_T = Date.now(); TOAST_MSG = msg;
  clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('on'),1600);
}
function seen(){ return Math.min(state.done, words.length); }
// 当前这一篇自己背到了第几个（每篇独立记，切篇不会互相覆盖）
function ownSeen(){
  /* 4500 没有“篇”的概念：标记与清单都按整张词表算，否则同一词在不同档会出现数量对不上 */
  if(mode === 'base') return words.length;
  const g = curG(), r = curRange(), p = state.pt || {};
  let v = null;
  if(p[g] != null) v = p[g];
  else if(p[r[0]] != null) v = p[r[0]];      // 兼容更早的“按组起点”写法
  if(v != null) return Math.max(0, Math.min(r[1], v));
  // 老数据没有分篇记录：只有整篇都落在全局进度内，才认为这篇背过
  if(seen() >= r[1]) return r[1];
  if(seen() >= r[0]) return Math.min(r[1], seen());
  return 0;
}
function wkey(k){ const w=words[k-1]; return w? w.w : ''; }
function sameIdx(word, upto){ const r=[]; for(let k=1;k<=upto;k++){ const w=words[k-1]; if(w && w.w===word) r.push(k); } return r; }
// 每个词一载入就打上“属于哪一篇”的标记 g；之后一律按词本身判定，
// 不再依赖序号，插过自定义词也不会把篇算错。
function tagGroupsAll(){
  ['base','p1','p2','long'].forEach(function(m){
    const d = SETS[m] && SETS[m].data; if(!d || !d.groups || !d.groups.length) return;
    if(d.__tagged) return;
    d.words.forEach(function(w){ w.g = 0; });
    d.groups.forEach(function(gg,k){
      const st = gg.s - 1, en = Math.min(d.words.length, gg.s - 1 + gg.n);
      for(let i=st;i<en;i++){ if(d.words[i]) d.words[i].g = k; }
    });
    d.__tagged = true;
  });
}
function firstIdxOfGroup(g){ for(let i=0;i<words.length;i++) if(words[i].g === g) return i; return -1; }
/* 每个词的「出现次数」按整套真题汇总（不受当前这一篇限制），结果写到 w.ct，用来分「高频≥10 / 5~9」两档。 */
function tagFreqAll(){
  ['base','p1','p2','long'].forEach(function(m){
    const d = SETS[m] && SETS[m].data; if(!d || !d.words || d.__freqTagged) return;
    const c = Object.create(null);
    d.words.forEach(function(w){ if(w && w.w) c[w.w] = (c[w.w] || 0) + 1; });
    d.words.forEach(function(w){ if(w && w.w) w.ct = c[w.w]; });
    d.__freqTagged = true;
  });
}
function curG(){ const w = words[state.i]; return (w && w.g != null) ? w.g : -1; }
function curRange(){
  const g = curG();
  if(g < 0) return [1, words.length];
  let st = -1, en = -1;
  for(let i=0;i<words.length;i++){ if(words[i].g === g){ if(st < 0) st = i+1; en = i+1; } }
  if(st < 0){ const gg = SETS[mode].data.groups[g]; return gg ? [gg.s, gg.s+gg.n-1] : [1, words.length]; }
  return [st, en];
}
/* 同一个拼写在「当前这一篇」里出现的所有位置（用来一次把同词的所有卡一起标）。 */
function sameInSet(word, upto){
  const r = curRange(); const hi = Math.min(r[1], (upto===undefined? r[1] : upto));
  const out = [];
  for(let k=r[0]; k<=hi; k++){ const w=words[k-1]; if(w && w.w===word) out.push(k); }
  return out;
}
/* 明确点过「会」的词数（按拼写去重，不算只是没点不会的）。 */
function yesMarked(){
  /* 明确点过「会」的词（同拼写只算一个）；4500 用它，别拿“没点不会”糊成几万个 */
  const s = new Set();
  Object.keys(state.yes || {}).forEach(function(k){
    const n = +k, w = words[n-1];
    if(!w || state.no[n]) return;
    s.add(String(w.w).toLowerCase());
  });
  return s.size;
}
function yesCount(){
  const g=curG(), r=curRange(), hi=ownSeen(); const s=new Set();
  for(let i=r[0]-1;i<r[1];i++){ const w=words[i]; if(!w) continue; if(g>=0 && w.g!==g) continue; if(i+1>hi) break; if(!state.no[i+1]) s.add(w.w); }
  return s.size;
}
/* 本档「不会」的词数：按拼写去重、只算本档，和顶部「不会」数字同口径。 */
function uniqNoCount(){
  const g=curG(); const s=new Set();
  Object.keys(state.no).forEach(k=>{ const w=words[+k-1]; if(!w) return; if(g>=0 && mode !== 'base' && w.g!==g) return; s.add(String(w.w).toLowerCase()); });
  return s.size;
}

/* 画整张卡：顶部进度条和「不会 / 会」两个数字、单词、音标、音节、真题原句、释义。
   第一件事是回炉期间把位置锁回当前这道题，后面任何流程都改不动它。 */
/* 【这是什么】画中间那一大块：顶上的位置和进度条、当前这个词、音标、释义、例句，还有底部两个大按钮。
   任何改动（换词、标记、切档）最后都会走到这里重画一遍。 */
let SUM_CHECK_T = 0;
function render(){
  /* 下拉里那个「汇总不会 N 词」每次重画都重算一遍：阅读模块里标过不会的也算进来（v49） */
  try{ refreshSumLabel(); }catch(e){}
  /* 顶部写清「这是哪一档」，免得把下拉列表里汇总的数字当成自己这一档的总数（v48） */
  try{
    const tg = $('tierTag');
    if(tg){
      const SHORT = {all:'全部词', hi:'高频≥10', mid:'高频5-9', ex:'有例句', seen:'出现过', noex:'没出现过', sum:'汇总不会'};
      tg.textContent = (mode === 'base') ? (SHORT[FILTER] || '') : ({p1:'Passage 1', p2:'Passage 2', long:'长篇'}[mode] || '')   /* v64：刘晓燕两模块的档名不在这挤位置，下拉里已经写了 */;
    }
  }catch(e){}
  try{ buildDup(); if(DUP_MAP[state.i + 1]){ state.i = DUP_MAP[state.i + 1] - 1; } }catch(e){}
  /* 汇总档专用：每次重画前先看一眼"六个档 + 阅读"的不会有没有变。
     变了就重算，所以你刚在别的档标完不会、回到汇总档就能看到，不会停在旧数字上。 */
  try{
    if(mode === 'base' && FILTER === 'sum'){
      const now = Date.now();
      if(now - SUM_CHECK_T > 500){
        SUM_CHECK_T = now;
        const n = Object.keys(sumMarks()).length;
        const old = FILC ? FILC.ks.length : -1;
        if(n !== old){ filBuild(); }
      }
    }
  }catch(e){}
  /* 回炉期间先把位置锁回当前这道题，再往下画，任何外部带偏都不会闪出别的词 */
  try{
    if(REV){
      if(REV.idx >= REV.list.length) REV.idx = Math.max(0, REV.list.length - 1);
      const __k = REV.list[REV.idx] - 1;
      if(__k >= 0 && state.i !== __k) state.i = __k;
    }
  }catch(e){}
  // 先把进度条与「不会 / 会」计数刷出来：即使当前位置异常（取不到词），这两处也不会停在旧数据上
  try{
    if(FILC){
      /* v62：当前位置可能已经被标会移出这一档（比如刚退出选择题），这时别显示「-」，
         顺着往后找到最近的一张，序号才有意义 */
      let pos = '-';
      if(FILC.idx[state.i+1] !== undefined) pos = FILC.idx[state.i+1] + 1;
      else if(FILC.ks.length){
        let nx = null;
        for(let t=0;t<FILC.ks.length;t++){ if(FILC.ks[t] > state.i+1){ nx = FILC.ks[t]; break; } }
        pos = nx ? (FILC.idx[nx] + 1) : FILC.ks.length;
      }
      /* v62：分母统一成「不会 + 会」= 这一档的总词数，跟下面两个数字能对上（以前对不上会差一截） */
      /* v62：只有「汇总不会」这一档按「不会 + 会 = 清单总词数」来算分母；
         其它档的分母还是「这一档有几张卡」，别跟着变。 */
      const totN = (FILTER === 'sum') ? Math.max(1, FILC.no + FILC.yes) : Math.max(1, FILC.ks.length);
      $('idx').innerHTML = '<b>'+pos+'</b> / '+totN;
      $('fill').style.width = (totN ? ((FILC.no + FILC.yes)/totN*100).toFixed(2) : '0')+'%';
      $('cntNo').textContent = FILC.no;
      $('cntYes').textContent = FILC.yes;
      $('btnNo').textContent = '不会　' + FILC.no;
      $('btnYes').textContent = '会　' + FILC.yes;
    } else if(mode !== 'base' && curG() >= 0){
      /* 阅读模块：进度条按「当前这一篇」算，和每篇独立重置保持一致 */
      const r = curRange(), tot = Math.max(1, r[1] - r[0] + 1);
      const pos = Math.max(1, Math.min(tot, state.i + 1 - r[0] + 1));
      const no = uniqNoCount(), yes = yesCount();
      $('idx').innerHTML = '<b>' + pos + '</b> / ' + tot;
      $('fill').style.width = ((no + yes) / tot * 100).toFixed(2) + '%';
      $('cntNo').textContent = no;
      $('cntYes').textContent = yes;
      $('btnNo').textContent = '不会　' + no;
      $('btnYes').textContent = '会　' + yes;
    } else {
      const noN = uniqNoCount();
      const yesN = (mode === 'base') ? yesMarked() : yesCount();
      $('idx').innerHTML = '<b>'+uniqPos(state.i+1)+'</b> / '+spCount();
      $('fill').style.width = (seen()/words.length*100).toFixed(2)+'%';
      $('cntNo').textContent = noN;
      $('cntYes').textContent = yesN;
      $('btnNo').textContent = '不会　' + noN;
      $('btnYes').textContent = '会　' + yesN;
    }
  }catch(e){}
  const w = cur(); if(!w) return;
  const wct = (mode === 'base')
    ? (BASE_CNT[String(w.w).toLowerCase()] || 0)
    : (typeof w.ct === 'number' ? w.ct : (w.c || 0));
  const onceCls = (wct === 1);
  const hotCls  = (wct >= 5);
  const zeroCls = false;   /* 未出现的词保持绿色，不置灰 */
  $('word').textContent = w.w;
  $('word').classList.toggle('once', onceCls);
  $('word').classList.toggle('hot', hotCls);
  $('ph').textContent = w.ph ? '/' + w.ph.replace(/^\/|\/$/g,'') + '/' : '';
  const sy = w.sy || w.w;
  const allowed = /^[A-Za-z'\-]+$/.test(w.w);
  const n = w.ns != null ? w.ns : sy.split("'").filter(Boolean).length;
  if(w.nosy){ $('sy').innerHTML = ''; } else $('sy').innerHTML = '<span class="syx' +  + (onceCls ? ' once' : '') + (hotCls ? ' hot' : '') + '">'+sy+'</span>' + (allowed ? (w.ns ? '<span class="syc">'+w.ns+' 音节</span>' : '') : '<span class="syc">缩写</span>');
  if(mode === 'base'){ /* base 的来源在上面的例句分支里写 */ }
  else if($('meta')){
    /* v64：新模块没有年份/篇号，只拼有值的部分，别显示 undefined */
    const ps = [];
    if(w.y) ps.push(w.y);
    if(w.st) ps.push(w.st);
    if(w.pt) ps.push(w.pt);
    if(w.k && w.n) ps.push('第 ' + w.k + '/' + w.n + ' 个');
    if(w.ct || w.c) ps.push('历年共出现 ' + (w.ct || w.c) + ' 次');
    $('meta').textContent = ps.join(' · ');
  }
  $('sent').removeAttribute('data-stem');
  $('sent').classList.remove('none', 'hide');
  if(mode === 'base'){
    const bex = (w.custom && w.s)
      ? {s: w.s, z: w.z || '', src: w.src || ''}
      : ((typeof BASE_EX !== 'undefined') ? BASE_EX[String(w.w).toLowerCase()] : null);
    if(bex && bex.s){
      $('sent').innerHTML = wrapSent(bex.s, w.w, false);
      if($('meta')){
        $('meta').textContent = (bex.src ? '真题原句 · ' + bex.src : '真题原句') + (wct ? ' · 真题累计出现 ' + wct + ' 次' : '');
      }
    }
    else if(!EX_READY){
      if(EX_FAIL){
        $('sent').innerHTML = '<span id="exretry" style="text-decoration:underline;cursor:pointer;color:#0f6f66">真题例句没载入成功，点这里重试</span>';
        const rb = $('exretry');
        if(rb) rb.onclick = function(ev){ ev.stopPropagation(); EX_FAIL = false; loadEx(); };
      } else {
        $('sent').textContent = '正在载入真题例句…';
      }
      if($('meta')) $('meta').textContent = '';
    }
    else if(hasProd(w)){
      $('sent').classList.add('none');
      $('sent').textContent = '这个词在真题里出现过' + (wct ? '（累计 ' + wct + ' 次）' : '') + '，但这边还没配原文例句';
      if($('meta')) $('meta').textContent = '';
    }
    else {
      $('sent').classList.add('none');
      $('sent').textContent = '本词未在 2016-2026 真题中出现';
      if($('meta')) $('meta').textContent = '';
    }
  }
  else if(!w.s){ $('sent').classList.add('hide'); $('sent').innerHTML = ''; }
  else {
    if(w.sm) $('sent').setAttribute('data-stem', '1');
    $('sent').innerHTML = wrapSent(w.s, w.w, wct <= 1, wct >= 5);
  }
  try{ showZ(w); }catch(e){}
  if(w.custom){
    const manual = defGet(w.w);
    if(w.tr && w.tr.length){
      $('tr').innerHTML = mergedTr(w).map(t => (t.pos? '<span class="pos">'+t.pos+'</span>' : '') + t.cn).join('；')
        + '<span class="fromnote">（' + (w.from ? '不在四级 4500 表，由 ' + w.from + ' 派生' : '不在四级 4500 表') + '）</span>';
    } else if(manual){
      $('tr').innerHTML = '<span class="nz">不在四级 4500 表里</span><br>'
        + '<span>' + manual + '</span><span class="fromnote">（自补释义）</span>'
        + '<div class="defrow">'
        + '<span class="setdef" id="aidfn" style="background:#fff4e3;color:#a4640f">AI 重填</span>'
        + '<span class="setdef" id="setdef">改</span></div>';
    } else {
      $('tr').innerHTML = '<span class="nz">这个词不在四级 4500 表里，也没找到派生词</span>'
        + '<div class="defrow">'
        + '<span class="setdef" id="aidfn" style="background:#fff4e3;color:#a4640f">AI 填释义</span>'
        + '<span class="setdef" id="setdef">＋ 自己填</span></div>';
    }
  } else {
    $('tr').innerHTML = mergedTr(w).map(t => (t.pos? '<span class="pos">'+t.pos+'</span>' : '') + t.cn).join('；') || '（无释义）';
  }
  $('tr').classList.add('show');
  try{ showComp(cur()); }catch(e){}
  $('reveal').hidden = true;
  if($('setdef')){
    $('setdef').onclick = ev => {
      ev.stopPropagation();
      const cw = cur(); if(!cw) return;
      ask('给「' + cw.w + '」填一个中文释义', v => {
        if(v && v.trim()){ defSet(cw.w, v.trim()); toast('释义已保存'); render(); }
      });
    };
  }
  if($('aidfn')){
    $('aidfn').onclick = ev => { ev.stopPropagation(); const cw = cur(); if(cw) aiDef(cw.w); };
  }
  if(REV){
    /* 回炉期间锁死位置：任何外部原因（同步/手势/键盘）把 state.i 带偏，都拉回当前这道题 */
    try{
      if(REV.idx >= REV.list.length) REV.idx = Math.max(0, REV.list.length - 1);
      const __want = REV.list[REV.idx] - 1;
      if(__want >= 0 && state.i !== __want) state.i = __want;
    }catch(e){}
    const _rvName = REV.check ? '复查' : '回炉';
    $('idx').innerHTML = _rvName + ' <b>' + (REV.idx+1) + '</b> / ' + REV.list.length
      + ' <span id="exitrev" style="display:inline-block;margin-left:10px;padding:3px 11px;border:1px solid #a32a1c;border-radius:12px;color:#a32a1c;background:#fff;font-size:13px;font-weight:600">✕ 退出' + _rvName + '</span>';
    const _ex = document.getElementById('exitrev');
    if(_ex) _ex.onclick = function(ev){ ev.stopPropagation(); endReview(); };
    $('btnNo').textContent = REV.check ? '还不会 · 退回错词' : '还不会';
    $('btnYes').textContent = REV.check ? '会 · 下一个' : '会了 · 移出';
    $('review').style.display = '';
    $('review').textContent = '退出' + _rvName;
    $('review').classList.add('on');
    try{ quizReset(); }catch(e){}   /* 回炉是普通卡片：不画选择题 */
    try{ if($('tr')) $('tr').style.display=''; }catch(e){}
    try{ if($('sent')) $('sent').style.display=''; }catch(e){}
    try{ if($('sentz')) $('sentz').style.display=''; }catch(e){}
    try{ if($('comp')) $('comp').style.display=''; }catch(e){}
  } else if(QZ){
    /* v62：这里的分母是「这一轮开始时的张数」，会随你答对往下掉的是下面那个「不会」，
   加个「本轮」两个字，免得看起来跟「不会」对不上 */
$('idx').innerHTML = '选择题 <b>' + (QZ.idx + 1) + '</b> / 本轮 ' + QZ.list.length;
    try{ $('fill').style.width = ((QZ.idx + 1) / Math.max(1, QZ.list.length) * 100).toFixed(2) + '%'; }catch(e){}
    if($('qzbtn')){ $('qzbtn').style.display = ''; $('qzbtn').textContent = '退出选择题'; $('qzbtn').classList.add('on'); }
    try{ quizPaint(); }catch(e){}
  } else if($('review')){
    $('review').style.display = 'none';
    $('review').classList.remove('on');
    try{ quizReset(); }catch(e){}
    if($('qzbtn')){ const qzOk = (mode === 'base' || mode === 'lxycore' || mode === 'lxytr' || mode === 'lxylisten' || mode === 'lxy1260'); $('qzbtn').style.display = qzOk ? '' : 'none'; $('qzbtn').textContent = (QZ ? '退出选择题' : '选择题'); $('qzbtn').classList.toggle('on', !!QZ); }
  }
  try{ document.querySelector('main').scrollTop = 0; }catch(e){}
  setTimeout(function(){ try{ document.querySelector('main').scrollTop = 0; }catch(e){} }, 0);
  prefetch();
  autoSpeak();
  $('main').scrollTop = 0;
  save();
}
/* ===== 4500 构词拆解区（只在「4500 正序」显示，别的模块保持原样） ===== */
const MOR_PFX = [
  ['kilo','千'],['milli','千分之一'],['centi','百分之一'],['micro','微'],['mini','小'],
  ['multi','多'],['semi','半'],['anti','反'],['auto','自动·自身'],['bio','生物'],
  ['geo','地'],['tele','远'],['hydro','水'],['photo','光'],['electro','电'],
  ['thermo','热'],['neuro','神经'],['psycho','心理'],['cyber','网络'],['nano','纳米'],
  ['mono','单'],['uni','一'],['bi','二'],['tri','三'],['poly','多'],
  ['over','过度'],['under','下·不足'],['sub','在下'],['super','超'],
  ['inter','相互'],['trans','跨越'],['pre','前'],['post','后'],['extra','额外'],['ultra','极端'],
  ['un','不'],['in','不'],['im','不'],['il','不'],['ir','不'],['dis','否定·分开'],['mis','错误'],['non','非'],['re','再'],['co','共同'],
  ['out','超过'],['fore','先前'],['half','半'],['self','自我']
].map(function(x){ return {t:x[0], cn:x[1]}; });
/* 这几个词规则上会被误拆，直接不拆（宁缺勿滥） */
const MOR_SKIP = {earnest:1, moderate:1, rebellion:1, carpet:1, carrot:1, season:1, alternative:1, bargain:1, beginner:1, capable:1, nowhere:1, hardship:1, career:1,
  relate:1, record:1, recent:1, revolt:1, disease:1, flower:1, passion:1, mineral:1, transparent:1, transformer:1, reporter:1, tender:1, shower:1, evening:1, wedding:1};
const MOR_SFX = [
  ['ation','名词后缀'],['ition','名词后缀'],['ution','名词后缀'],['sion','名词后缀'],['tion','名词后缀'],['ion','名词后缀'],
  ['ment','名词后缀'],['ness','名词后缀'],['ity','名词后缀'],['ism','名词后缀'],
  ['able','可…的'],['ible','可…的'],['ous','…的'],['ful','充满…的'],['less','无…的'],
  ['ive','…的'],['ly','副词后缀'],['ward','朝…'],['ize','使…'],['ise','使…'],
  ['ist','人'],['er','人或物'],['or','人或物'],['al','…的'],['ic','…的'],['ing','…的·行动'],
  ['ent','…的'],['ence','名词后缀'],['ance','名词后缀'],['ency','名词后缀'],['dom','…状态'],['hood','…身份·时期']
].map(function(x){ return {t:x[0], cn:x[1]}; });
/* 这些词当词根时一律不拆（虚词/功能词，拆出来的意思必然是错的） */
const MOR_FUNC = {a:1,an:1,the:1,of:1,to:1,in:1,on:1,at:1,by:1,for:1,from:1,with:1,and:1,or:1,
  but:1,if:1,as:1,be:1,is:1,are:1,was:1,were:1,am:1,do:1,does:1,did:1,not:1,no:1,nor:1,so:1,up:1,out:1,off:1,
  it:1,its:1,this:1,that:1,these:1,those:1,he:1,she:1,they:1,we:1,you:1,i:1,me:1,my:1,your:1,his:1,her:1,
  our:1,their:1,them:1,us:1,him:1,what:1,which:1,who:1,whom:1,whose:1,when:1,where:1,why:1,how:1,
  can:1,could:1,may:1,might:1,must:1,shall:1,should:1,will:1,would:1,have:1,has:1,had:1,
  than:1,then:1,too:1,very:1,more:1,most:1,such:1,some:1,any:1,all:1,both:1,each:1,other:1,only:1,also:1};
const FUNC_POS = /^(prep|conj|pron|art|num|aux|int)/;
let WSET = null;
/* 【这是什么】一个单词可能有两条词条（比如 bear：n. 熊 / vt. 容忍），以前当成两张卡。
   这里把它们按拼写并成一份，所有词性、所有意思都在一起显示，一张卡=一个单词。 */
let SP_MERGED = null;
function mergedTr(w){
  if(!w) return [];
  /* v64：刘晓燕两本书有自己的释义，别再跟 4500 的释义混在一起 */
  if(mode === 'lxytr' || mode === 'lxycore' || mode === 'lxylisten' || mode === 'lxy1260') return (w.tr || []);
  const sp = String(w.w || '').toLowerCase();
  try{
    if(!SP_MERGED){
      SP_MERGED = {};
      let ws = null;
      try{ ws = (SETS['base'] && SETS['base'].data && SETS['base'].data.words) || null; }catch(e){}
      if(!ws) ws = DATA.words;
      ws.forEach(function(x){
        if(!x || !x.w) return;
        const k = String(x.w).toLowerCase();
        const box = SP_MERGED[k] = SP_MERGED[k] || { list: [], seen: {} };
        (x.tr || []).forEach(function(t){
          const sig = String(t.pos || '') + '|' + String(t.cn || '');
          if(box.seen[sig]) return;
          box.seen[sig] = 1; box.list.push(t);
        });
      });
    }
    const box = SP_MERGED[sp];
    if(box && box.list.length) return box.list;
  }catch(e){}
  return (w.tr || []);
}
/* 【这是什么】同一拼写的多条词条，只保留第一条当「一张卡」。
   DUP_MAP：重复的那条的编号 → 第一条的编号（1 开始数）
   UPOS：某个编号在「去重后的唯一清单」里排第几
   UNIQ_LIST：去重后的编号清单（用来把「第 N 个单词」翻译回编号） */
let DUP_MAP = null, UPOS = null, UNIQ_N = 0, UNIQ_LIST = [];
function buildDup(){
  if(DUP_MAP) return;
  DUP_MAP = {}; UPOS = {}; UNIQ_LIST = [];
  let ws = null;
  try{ ws = (SETS['base'] && SETS['base'].data && SETS['base'].data.words) || null; }catch(e){}
  if(!ws) ws = DATA.words;
  const first = {};
  ws.forEach(function(x, i){
    const sp = String((x && x.w) || '').toLowerCase();
    if(first[sp] !== undefined){ DUP_MAP[i + 1] = first[sp] + 1; }
    else { first[sp] = i; UNIQ_LIST.push(i + 1); }
    UPOS[i + 1] = UNIQ_LIST.length;
  });
  UNIQ_N = UNIQ_LIST.length;
}
/* 某编号在唯一清单里排第几（顶部「第 N / 4404」用这个） */
function uniqPos(idx1){ buildDup(); return UPOS[idx1] || idx1; }
/* 从 idx1 往后找下一个不重复的编号（1 开始数）；找不到返回 0 */
function nextUniq(idx1){ buildDup(); let n = idx1; while(n <= words.length){ if(!DUP_MAP[n]) return n; n++; } return 0; }
/* 从 idx1 往前找上一个不重复的编号；找不到返回 0 */
function prevUniq(idx1){ buildDup(); let n = idx1; while(n >= 1){ if(!DUP_MAP[n]) return n; n--; } return 0; }
/* 4500 里一共多少个「不同的单词」（同拼写算一个） */
function spCount(){
  try{ buildDup(); return UNIQ_N; }catch(e){ return words.length; }
}
function wordSet(){
  if(WSET) return WSET;
  WSET = {};
  try{
    DATA.words.forEach(function(x){ if(x && x.w) WSET[String(x.w).toLowerCase()] = x; });
  }catch(e){}
  return WSET;
}
function wordCn(t){
  const x = wordSet()[t];
  if(!x || !x.tr || !x.tr.length) return '';
  return String(x.tr[0].cn || '').split(/；|;/)[0].slice(0, 10);
}
function wordPos(t){
  const x = wordSet()[t];
  if(!x || !x.tr || !x.tr.length) return '';
  return String(x.tr[0].pos || '').toLowerCase();
}
/* 能不能当词根：在表里、非虚词、不是介词/连词/代词/冠词/数词 */
function usableRoot(t, minLen){
  if(!t || t.length < (minLen || 3)) return false;
  if(MOR_FUNC[t]) return false;
  if(!wordSet()[t]) return false;
  if(FUNC_POS.test(wordPos(t))) return false;
  return true;
}
/* 合成词：两段都是实义词，且尾段至少 4 个字母（避免 car+pet、man+age 这类误拆） */
function splitCompound(w){
  const s = String(w).toLowerCase();
  if(s.length < 7) return null;
  for(let i = 3; i <= s.length - 4; i++){
    const a = s.slice(0, i), b = s.slice(i);
    if(b.length < 4) continue;
    if(usableRoot(a, 3) && usableRoot(b, 4)){
      return [{ t: a, cn: '' }, { t: b, cn: '' }];
    }
  }
  return null;
}
/* 派生词：后缀/前缀 + 4500 表里的实义词干（kilo+meter、un+able、inform+ation）
   后缀先判，因为后缀条件更严，能避开 missing=mist+sing 这类把后缀吃成词根的误拆 */
function splitMorph(w){
  const s = String(w).toLowerCase();
  if(s.length < 6) return null;
  for(let j = 0; j < MOR_SFX.length; j++){
    const sf = MOR_SFX[j].t;
    if(s.length - sf.length < 4) continue;
    if(s.slice(-sf.length) !== sf) continue;
    const stem = s.slice(0, -sf.length);
    if(!usableRoot(stem, 4)) continue;
    /* 前后都有词缀时（如 un+less、re+main），词干自己不该再带前缀，交给前缀逻辑处理 */
    if(MOR_PFX.some(function(x){ return x.t === stem; })) continue;
    const p = wordPos(stem), hasV = p.indexOf('v') >= 0, hasN = p.indexOf('n') >= 0;
    /* 名词化/动词化后缀：词干得是动词，避免 billion=bill+ion */
    if(sf === 'ion' || sf === 'ation' || sf === 'ition' || sf === 'ution' || sf === 'sion' || sf === 'tion' ||
       sf === 'ment' || sf === 'able' || sf === 'ible' || sf === 'ive' || sf === 'ize' || sf === 'ise' ||
       sf === 'ent' || sf === 'ence' || sf === 'ance' || sf === 'ency' || sf === 'ing'){ if(!hasV) continue; }
    /* er/or 人：词干是纯动词（teacher ✓，career ✗） */
    if(sf === 'er' || sf === 'or'){ if(!hasV || hasN) continue; }
    /* al/ic 形容词：词干是名词（critical ✓，canal ✗） */
    if(sf === 'al' || sf === 'ic'){ if(!hasN) continue; }
    return [{ t: stem, cn: '' }, { t: sf, cn: MOR_SFX[j].cn, fn: 1 }];
  }
  for(let i = 0; i < MOR_PFX.length; i++){
    const p = MOR_PFX[i].t;
    if(s.indexOf(p) !== 0) continue;
    const rest = s.slice(p.length);
    if(rest.length < 4) continue;
    if(p === 'co' && rest.length < 5) continue;
    /* in/im/il/ir 只在后面是形容词时才算否定前缀，否则 income/instead/invest 会被误拆 */
    if((p === 'in' || p === 'im' || p === 'il' || p === 'ir') && (rest.length < 6 || wordPos(rest).indexOf('a') < 0)) continue;
    if(usableRoot(rest, 4)) return [{ t: p, cn: MOR_PFX[i].cn, fn: 1 }, { t: rest, cn: '' }];
  }
  return null;
}
function compOf(w){
  if(!w || !w.w) return null;
  const lw = String(w.w).toLowerCase();
  if(MOR_SKIP[lw]) return null;
  const m = splitMorph(w.w);
  if(m) return { type: 'morph', label: '构词', parts: m };
  const c = splitCompound(w.w);
  if(c) return { type: 'compound', label: '合成词', parts: c };
  return null;
}
/* 合成词两截的准确释义（手写，不用词表里多义词的第一条，避免 light=轻的、ship=船 这类误导） */
const ROOT_CN = {
  air:'空气', craft:'飞行器', line:'线', plane:'飞机', port:'港口', back:'后面', ground:'场地',
  basket:'篮子', ball:'球', bath:'洗澡', room:'房间', break:'打破', fast:'禁食', broad:'宽广', cast:'投掷',
  black:'黑', board:'板', class:'班级', mate:'同伴', cup:'杯', day:'白天', light:'光', end:'尽头',
  less:'无…的', every:'每个', body:'身体', thing:'东西', eye:'眼睛', sight:'视力', fare:'过活', well:'好',
  feed:'喂养', foot:'脚', step:'步', frame:'框架', work:'工作', friend:'朋友', ship:'身份·关系',
  gun:'枪', powder:'粉末', grand:'祖·孙辈', daughter:'女儿', father:'父亲', green:'绿', house:'房子',
  head:'头', ache:'痛', master:'主人', hold:'持有', horse:'马', power:'力', hand:'手', writing:'书写',
  honour:'荣誉', key:'键', land:'土地', lady:'女士', life:'生命', time:'时间', loud:'响亮',
  speaker:'扬声器', lord:'主人', leader:'领导', main:'主要的', man:'人', kind:'种类', piece:'作品',
  neck:'脖子', lace:'带子', net:'网', news:'新闻', paper:'纸', north:'北', east:'东', west:'西',
  south:'南', note:'笔记', book:'书', owner:'所有者', pass:'通过', pipe:'管子', play:'玩',
  radio:'放射', active:'活跃的', activity:'活动', rail:'铁轨', road:'路', rein:'缰绳', force:'力量',
  reason:'道理', relation:'关系', sea:'海', shop:'商店', keeper:'看管人', snow:'雪', storm:'暴风',
  spring:'春天', suit:'适合', sun:'太阳', rise:'升起', shine:'照耀', scholar:'学者', space:'太空',
  stair:'楼梯', case:'外壳', stand:'站', point:'点', straw:'麦秆', berry:'浆果', type:'打字',
  writer:'器械', text:'课文', table:'表', use:'使用', view:'看', water:'水', fall:'落下',
  proof:'防…的', white:'白', wash:'涂刷', wide:'宽', spread:'展开', wave:'波', length:'长度',
  able:'能…的', comfort:'舒适', fashion:'时尚', favour:'好感', sculpture:'' };
/* 同一截在不同合成词里意思不同的，单独指定 */
const PAIR_CN = {
  'framework|work':'结构', 'network|work':'网络', 'workshop|shop':'车间', 'shopkeeper|shop':'商店',
  'headmaster|master':'校长', 'masterpiece|master':'大师', 'landlord|lord':'地主',
  'spaceship|ship':'船', 'friendship|ship':'友谊', 'leadership|ship':'领导地位',
  'ownership|ship':'所有权', 'relationship|ship':'关系', 'scholarship|ship':'奖学金',
  'granddaughter|grand':'祖辈', 'grandfather|grand':'祖辈',
  'breakfast|fast':'禁食', 'farewell|fare':'过活', 'staircase|case':'阶梯',
  'waterproof|proof':'防水的', 'background|back':'背景', 'feedback|feed':'反馈'
};
function rootCn(word, t){
  const k = word.toLowerCase() + '|' + t;
  if(PAIR_CN[k]) return PAIR_CN[k];
  return ROOT_CN[t] || '';
}
function showComp(w){
  const el = $('comp'); if(!el) return;
  if(mode !== 'base'){ el.style.display = 'none'; el.innerHTML = ''; return; }
  const r = compOf(w);
  if(!r){ el.style.display = 'none'; el.innerHTML = ''; return; }
  if(r.type === 'compound'){
    r.parts.forEach(function(p){ if(!p.cn) p.cn = rootCn(w.w, p.t); p.fn = 1; });
  }
  el.style.display = 'flex';
  const TXT = '#c07514', TXT2 = '#1f6f6b', BG1 = '#fdf3e3', BG2 = '#e9f4f1';
  let html = '<span style="font-size:11px;color:#8a8a8a;flex:none">' + r.label + '</span>';
  r.parts.forEach(function(p, i){
    if(i) html += '<span style="flex:none;color:#b9b9b9;font-size:13px;font-weight:600">＋</span>';
    html += '<span style="display:inline-flex;align-items:baseline;gap:3px;padding:2px 9px;border-radius:9px;background:' + (i ? BG2 : BG1) + '">'
      + '<span style="font-size:15px;font-weight:700;color:' + (i ? TXT2 : TXT) + '">' + p.t + '</span>'
      + (p.fn && p.cn ? '<span style="font-size:11px;color:#8a8a8a">' + p.cn + '</span>' : '')
      + '</span>';
  });
  el.innerHTML = html;
}
function reveal(){ $('tr').classList.add('show'); $('reveal').hidden = true; }

const ZKEY = 'cet4-zcache-v1';
function zLoad(){ try{ return JSON.parse(localStorage.getItem(ZKEY)||'{}'); }catch(e){ return {}; } }
function zPut(k, v){ const o=zLoad(); o[k]=v; try{ localStorage.setItem(ZKEY, JSON.stringify(o)); }catch(e){} }
function plainSent(s){ return (s||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim(); }
function showZ(w){
  const z = $('sentz');
  if(mode === 'base'){
    const bex = (w && typeof BASE_EX !== 'undefined') ? BASE_EX[String(w.w).toLowerCase()] : null;
    if(bex && bex.z){ z.classList.remove('hide','busy'); z.innerHTML = '译：' + bex.z; }
    else { z.classList.add('hide'); z.textContent=''; }
    return;
  }
  if(!w || !w.s){ z.classList.add('hide'); z.textContent=''; return; }
  const zh = w.z || zLoad()[plainSent(w.s)];
  z.classList.remove('busy');
  if(zh){ z.classList.remove('hide'); z.innerHTML = '译：' + zh; }
  else { z.classList.add('hide'); z.textContent=''; }
}
function curSentRaw(){
  const w = cur(); if(!w) return '';
  if(mode === 'base'){ const b = bestEx(w); return (b && b.s) ? b.s : ''; }
  return w.s || '';
}
function bestEx(w){ return (w && typeof BASE_EX !== 'undefined') ? BASE_EX[String(w.w).toLowerCase()] || null : null; }
function translateSent(){
  const w = cur(); const ks = curSentRaw();
  if(!ks){ toast(mode === 'base' ? '这个词没有真题例句' : '这个板块没有原文句子'); return; }
  const k = plainSent(ks), z = $('sentz');
  // 这句的中文本来就随词条一起存着，直接用，不必联网
  const builtin = (mode === 'base' ? ((bestEx(w) || {}).z || '') : (w.z || '')) || zLoad()[k];
  if(builtin){ z.classList.remove('hide','busy'); z.innerHTML = '译：' + builtin; toast('这句的中文已经在下面了'); return; }
  z.classList.remove('hide'); z.classList.add('busy'); z.textContent = '这句暂时没有内置译文，正在联网翻译……';
  const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(k.slice(0,500)) + '&langpair=en|zh-CN';
  fetch(url).then(r => r.json()).then(d => {
    const t = (d && d.responseData && d.responseData.translatedText) ? d.responseData.translatedText : '';
    if(t && !/MYMEMORY WARNING/i.test(t)){
      zPut(k, t); z.classList.remove('busy'); z.innerHTML = '译：' + t;
    } else { z.classList.remove('busy'); z.textContent = '这句暂时翻不出来，先看单词释义'; }
  }).catch(() => { z.classList.remove('busy'); z.textContent = '联网翻译连不上，这句的中文暂缺'; });
}

/* 免费自动补译：每次打开页面，从当前位置往后补几段没有中文的例句 */
let zhAutoBusy = false;
function zhAutoFill(maxN){
  if(zhAutoBusy) return 0;
  const ws = (typeof words !== 'undefined' && words) ? words : [];
  if(!ws.length) return 0;
  const z = zLoad();
  const miss = ws.filter(function(w){ return w && w.s && !(w.z || z[plainSent(w.s)]); });
  if(!miss.length) return 0;
  const now = (typeof state !== 'undefined' && state && state.i) ? state.i : 0;
  const list = miss.filter(function(w){ return (Number(w.i) || 0) >= now; })
                 .concat(miss.filter(function(w){ return (Number(w.i) || 0) < now; }));
  zhAutoBusy = true;
  let n = 0, got = 0, fail = 0;
  const step = function(){
    if(n >= maxN || n >= list.length || fail >= 3){
      zhAutoBusy = false;
      if(got > 0){ toast('已自动补了 ' + got + ' 段中文译文（免费通道）'); cloudPushLater(); }
      if(fail >= 3){ toast('免费通道今天额度用完了，剩下的可以用「AI 补译」补'); }
      return;
    }
    const w = list[n++];
    const k = plainSent(w.s);
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(k.slice(0, 480)) + '&langpair=en|zh-CN';
    fetch(url).then(function(r){ return r.json(); }).then(function(d){
      const t = (d && d.responseData && d.responseData.translatedText) || '';
      if(t && !/MYMEMORY WARNING|QUOTA|INVALID/i.test(t)){
        zPut(k, t); got++; fail = 0;
      } else { fail++; }
      setTimeout(step, 1400);
    }).catch(function(){ fail++; setTimeout(step, 2200); });
  };
  step();
  return list.length;
}

/* ---- 「四级4500」筛选：全部 / 有真题例句 / 真题没出现过 ---- */
/* ---- 「四级4500」筛选：全部 / 有真题例句 / 真题没出现过（FILTER 已在进度键处提前定义） ---- */
let FILC = null;
function baseExObj(w){ try{ return (w && typeof BASE_EX !== 'undefined') ? BASE_EX[String(w.w).toLowerCase()] : null; }catch(e){ return null; } }
function hasEx(w){ if(w && w.custom && w.s) return true; const b = baseExObj(w); return !!(b && b.s); }
function hasProd(w){ return !!(w && EX_PRODUCED[String(w.w).toLowerCase()]); }
function cntOf(w){ return Number(BASE_CNT[String((w && w.w) || '').toLowerCase()] || 0); }
const HI_MIN = 10;   /* 高频档门槛：真题累计出现 ≥10 次 */
const MID_MIN = 5;   /* 中高档：5-9 次（与 ≥10 那档不重叠，两档合起来就是 ≥5 次） */
/* 【这是什么】判断「这个词属不属于当前这一档」。比如这一档是"高频≥10次"，
   那就只收真题里出现过 10 次以上的词，其它词不进这一档。 */
function filOk(w){
  if(!w) return false;
  if(FILTER === 'all') return true;
  const c = cntOf(w);
  if(FILTER === 'hi') return c >= HI_MIN;
  if(FILTER === 'mid') return c >= MID_MIN && c < HI_MIN;
  const has = hasEx(w);
  if(FILTER === 'ex') return has;
  if(FILTER === 'seen') return !has && hasProd(w);
  return !has && !hasProd(w);        // noex：真题里没出现过
}
function filTotalOf(f){ let n = 0; const seenSp = {};
  for(let k=0;k<words.length;k++){ const w = words[k]; if(!w) continue;
  const sp = String(w.w || '').toLowerCase();
  if(seenSp[sp]) continue;
  const has = hasEx(w);
  if(f === 'hi'){ if(cntOf(w) >= HI_MIN){ n++; seenSp[sp] = 1; } continue; }
  if(f === 'mid'){ const c = cntOf(w); if(c >= MID_MIN && c < HI_MIN){ n++; seenSp[sp] = 1; } continue; }
  if(f === 'ex') { if(has){ n++; seenSp[sp] = 1; } }
  else if(f === 'seen'){ if(!has && hasProd(w)){ n++; seenSp[sp] = 1; } }
  else if(f === 'noex'){ if(!has && !hasProd(w)){ n++; seenSp[sp] = 1; } }
  else { n++; seenSp[sp] = 1; }
  } return n; }
/* 按当前这一档重算：这一档有哪些词（ks）、每个词在这档里排第几（idx）、不会几个（no）、会几个（yes）。
   数字口径：只算本档的词 + 同一个拼写只算一个。停「全部」时不算，FILC 置空走整表逻辑。 */
/* ===== 汇总档：把六个档各自标了「不会」的词按拼写合并成一份 =====
   读的是各档自己的存档（各档独立保存），同一个拼写只出一张卡；
   在这里点「会了」会把该拼写从所有档的「不会」里清掉，所以真的只背一次。 */
function tierSt(k){ try{ return loadState(KEYS[k]); }catch(e){ return {i:0,yes:{},no:{},done:0,pt:{},t:0}; } }
/* 【这是什么】4500 词表里每个拼写对应第几个词——汇总档要把阅读模块的词也合进来，得先能对上号。 */
let BASE_SP = null;
function baseSpellMap(force){
  if(BASE_SP && !force) return BASE_SP;
  const map = {};
  let ws = null;
  try{ ws = (SETS['base'] && SETS['base'].data && SETS['base'].data.words) || null; }catch(e){}
  if(!ws) ws = words;
  ws.forEach(function(w, i){ if(!w) return; const sp = String(w.w).toLowerCase(); (map[sp] = map[sp] || []).push(i + 1); });
  BASE_SP = map;
  return map;
}
/* 【这是什么】阅读那三块（P1 / P2 / 长篇）里标了「不会」的词：每一篇的存档里翻出来，按拼写汇总。
   汇总档以前只扫 4500 的六个档，阅读里标的不会进不来，所以看着"不变"。现在一起算。 */
const READ_SRC = ['p1','p2'];   /* v84：「长篇阅读」已并入段落匹配的「本套单词」，这里不再预取那 12MB */
let SUM_READ_EXTRA = 0;   /* 只在阅读里出现、4500 词表里没有同拼写的词，单独记个数 */
function readNoSpells(){
  const out = {};
  READ_SRC.forEach(function(m){
    try{
      const d = SETS[m] && SETS[m].data; if(!d || !d.words) return;
      const st = modStore(m);
      Object.keys(st.g || {}).forEach(function(g){
        const it = st.g[g]; if(!it || !it.no) return;
        Object.keys(it.no).forEach(function(n){
          const w = d.words[(+n) - 1]; if(!w) return;
          const sp = String(w.w).toLowerCase();
          (out[sp] = out[sp] || []).push(m + '|' + g + '|' + n);
        });
      });
    }catch(e){}
  });
  return out;
}
/* 【这是什么】「汇总不会」档专用：把六个档里标了不会的词，按拼写合到一份里（同一个词只算一次）。 */
/* 【这是什么】汇总档要读阅读模块的错词，可阅读词表是"用到才下载"的。
   如果本机有阅读的存档（里面标过不会），就在后台悄悄把那块词表载进来，载完自动重算汇总。 */
let SET_WARM = null;
function warmReadMods(){
  READ_SRC.forEach(function(m){
    try{
      if(SETS[m] && SETS[m].data && SETS[m].data.words) return;
      const raw = localStorage.getItem(KEYS[m]); if(!raw) return;
      if(!/\"no\"\s*:\s*\{[^\}]/.test(raw)) return;   /* 没标过不会就别费劲 */
      SET_WARM = SET_WARM || {};
      if(SET_WARM[m]) return;
      SET_WARM[m] = 1;
      loadMod(m).then(function(){
        try{
          baseSpellMap(true);
          refreshSumLabel();                       /* 阅读里标过的「不会」也算进汇总了，下拉数字要跟着变（v49） */
          if(mode === 'base' && FILTER === 'sum'){ filBuild(); render(); }
        }catch(e){}
      }).catch(function(){ SET_WARM[m] = 0; });
    }catch(e){}
  });
}
function sumMarks(){
  const out = {}, bmap = baseSpellMap();
  /* 1) 4500 的五档（不含「全部词」那栏，v51）：本来就是同一张词表，索引直接用 */
  SUM_SRC_B.forEach(function(k){
    const st = tierSt(k);
    Object.keys(st.no || {}).forEach(function(n){
      const idx = +n;
      let w = null;
      try{ w = ((SETS['base'] && SETS['base'].data && SETS['base'].data.words) || words)[idx - 1]; }catch(e){}
      if(!w) return;
      const sp = String(w.w).toLowerCase();
      (out[sp] = out[sp] || []).push(idx);
    });
  });
  /* 2) 阅读那三块不再算进来（v50：用户要求汇总只统计 4500 六个档的「不会」，阅读各篇各管各的） */
  SUM_READ_EXTRA = 0;
  return out;
}
/* 【这是什么】汇总档自己的「会了」记录。
   汇总这一档单独记（存在 cet4-base-sum-v1 里），点了会只影响汇总这一栏，
   六个档和其它模块原来的标记一动不动 —— 想改那边就回那边改。 */
function sumOwnYesSpells(){
  let st = null;
  try{ st = (mode === 'base' && FILTER === 'sum') ? state : loadState(KEYS.base_sum); }catch(e){}
  const out = {};
  if(!st) return out;
  Object.keys(st.yes || {}).forEach(function(n){
    const w = words[(+n) - 1]; if(!w) return;
    out[String(w.w).toLowerCase()] = 1;
  });
  return out;
}
/* 汇总档里还剩多少个没搞定：各档不会的并集（同拼写算一个）− 汇总自己标过的会 */
function sumRemain(){
  const mk = sumMarks(), own = sumOwnYesSpells();
  let n = 0;
  Object.keys(mk).forEach(function(sp){ if(!own[sp]) n++; });
  return n;
}
/* 【这是什么】把下拉框里「汇总不会 N 词」的数字就地改掉。
   这样你哪怕在别的档标「不会」，这个数字也会当场跟着变，不用切过去才知道。 */
function refreshSumLabel(){
  try{
    if(mode !== 'base') return;
    const sel = $('ysel'); if(!sel || !sel.options) return;
    let o = null;
    for(let i=0;i<sel.options.length;i++){ if(sel.options[i].value === 'sum'){ o = sel.options[i]; break; } }
    if(!o) return;
    const n = sumRemain();
    const txt = '汇总不会 ' + n + ' 词';
    if(o.textContent !== txt) o.textContent = txt;
  }catch(e){}
}
function sumSpellCount(){
  try{ return Object.keys(sumMarks()).length; }catch(e){ return 0; }
}
/* 把一个拼写的标记广播到六个档（isYes=true：从「不会」移出并记「会」） */
/* 【这是什么】在汇总档点「会了」时用：把这个词从六个档的「不会」里一起删掉、记成「会」，
   所以回到任何一档它都不会再冒出来，达到"只背一次"的效果。 */
/* ⚠️ 已停用（v42）：汇总档改成单独记账后不再跨档改写，保留这个函数只为兼容旧调用，别再使用 */
/* 【已停用 · v57】sumBroadcast：以前「在汇总点会 → 六个档和阅读一起改」的旧逻辑。
   v42/v43 起汇总的会只记自己，v57 把最后两处残留调用也删掉了，这个函数保留仅作参考。 */
function sumBroadcast(spell, isYes){
  const all = sameInSet(spell, words.length);
  /* 阅读那三块里同拼写的词也一起处理：不然汇总里点了会了，回阅读还是挂在不会里，等于背两次 */
  if(isYes){
    READ_SRC.forEach(function(m){
      try{
        const d = SETS[m] && SETS[m].data; if(!d || !d.words) return;
        const st = modStore(m);
        Object.keys(st.g || {}).forEach(function(g){
          const it = st.g[g]; if(!it) return;
          it.no = it.no || {}; it.yes = it.yes || {};
          Object.keys(it.no).forEach(function(n){
            const w = d.words[(+n) - 1]; if(!w) return;
            if(String(w.w).toLowerCase() !== spell) return;
            it.yes[+n] = 1; delete it.no[+n];
            if((Number(it.done) || 0) < +n) it.done = +n;
          });
        });
        localStorage.setItem(KEYS[m], JSON.stringify(st));
      }catch(e){}
    });
  }
  SUM_SRC.forEach(function(k){
    const st = tierSt(k);
    all.forEach(function(idx){
      if(isYes){ st.yes[idx] = 1; delete st.no[idx]; if(st.done < idx) st.done = idx; }
      else { st.no[idx] = 1; delete st.yes[idx]; }
    });
    st.t = Date.now();
    try{ localStorage.setItem(KEYS[k], JSON.stringify(st)); }catch(e){}
  });
}
let SUMSP = null;      /* 汇总档当前这批词对应的拼写表，标记时用来广播 */
/* 【这是什么】按当前这一档，把词重新排一遍、算出顶部那几个数字。
   ks = 这一档有哪些词（按词表里的编号）、idx = 每个词在这一档里排第几个。
   顶部「不会 N / 会 N」就是拿这里的 no/yes 数字显示——所以点进去清单和顶部能对上。 */
function filBuild(){
  FILC = null;
  if(mode !== 'base' || FILTER === 'all') return;
  if(FILTER === 'sum'){
    /* 汇总档：按「不会」的拼写去重，一个拼写只留一张卡，按词表顺序走 */
    const mk = sumMarks(), spSet = {}, ks = [], idx = {};
    const ownYes = sumOwnYesSpells();   /* 汇总档自己标过「会」的就不再出现 */
    for(let k=1;k<=words.length;k++){
      const w = words[k-1]; if(!w) continue;
      const sp = String(w.w).toLowerCase();
      if(!mk[sp] || spSet[sp] || ownYes[sp]) continue;
      spSet[sp] = 1; ks.push(k);
    }
    for(let i=0;i<ks.length;i++) idx[ks[i]] = i;
    SUMSP = mk;
    /* 【v62】「会」只算合起来的这张清单里被标会的词（清单总 − 还剩），
       这样「不会 + 会」正好等于这一档的总词数，不会再加起来 2800 多。
       原来这里记的是「所有栏里标过的会」，里面有一批词根本不在汇总清单里，所以加不通。 */
    let mkN = 0, remainN = 0;
    try{ mkN = Object.keys(mk).length; remainN = sumRemain(); }catch(e){ mkN = ks.length; remainN = ks.length; }
    FILC = { ks: ks, idx: idx, no: ks.length, yes: Math.max(0, mkN - remainN), tot: mkN };
    return;
  }
  const ks = [], idx = {}; let no = 0, yes = 0;
  /* 同一个拼写只留第一张卡（bear 的 n. 和 vt. 并成一张），后面重复的条目跳过；
     它的释义不会丢——显示时会用 mergedTr 把同拼写的所有意思合并。 */
  const firstSp = {};
  for(let k=1;k<=words.length;k++){
    const w = words[k-1]; if(!w || !filOk(w)) continue;
    const sp = String(w.w || '').toLowerCase();
    if(firstSp[sp]) continue;
    firstSp[sp] = k;
    ks.push(k);
  }
  /* 计数按「词」不按「卡」：同一拼写在这档里出现两次也只算一个，各档数字才对得上 */
  const setNo = {}, setYes = {};
  for(let i=0;i<ks.length;i++){
    const k = ks[i], key = String((words[k-1] || {}).w || '').toLowerCase();
    if(!key) continue;
    if(state.no[k]){ setNo[key] = 1; delete setYes[key]; }
    else if(state.yes[k] && !setNo[key]){ setYes[key] = 1; }
  }
  no = Object.keys(setNo).length; yes = Object.keys(setYes).length;
  /* 高频两档都按真题次数从高到低排，次数一样的仍按词表原顺序 */
  if(FILTER === 'hi' || FILTER === 'mid'){
    ks.sort(function(a,b){
      const d = cntOf(words[b-1]) - cntOf(words[a-1]);
      return d !== 0 ? d : a - b;
    });
  }
  for(let i=0;i<ks.length;i++) idx[ks[i]] = i;
  FILC = { ks: ks, idx: idx, no: no, yes: yes };
}
/* 切档：全部 / 高频≥10 / 5~9次 / 有原文例句 / 出现过暂无例句 / 真题没出现过。
   切之前先把例句数据备好（没备好就先加载再切），切完重建 FILC 并回到这一档第一个词。 */
/* 【这是什么】切换档位。切之前先把当前档的进度存好，切完再把新档的进度读进来重新画。 */
function setFilter(f){
  if(SPZ) spzExit();   /* 换档就不再停在拼写的题号上（v55） */
  const nf = (f === 'ex' || f === 'seen' || f === 'noex' || f === 'hi' || f === 'mid' || f === 'sum') ? f : 'all';
  if(mode === 'base' && !EX_READY && nf !== 'all' && nf !== 'sum'){
    toast('正在载入真题例句…');
    loadEx().then(function(){
      if(EX_READY){ setFilter(nf); }
      else { if($('ysel')) $('ysel').value = FILTER; toast('例句没载入成功，检查网络后再点一次'); }
    });
    return;
  }
  /* 切档前把旧档的进度写回去（只写本机，不推云端：否则另一台设备下次打开会被拉走位置） */
  try{ localStorage.setItem(skey(mode), JSON.stringify(state)); }catch(e){}
  FILTER = nf;
  try{ localStorage.setItem('cet4-filter-v1', FILTER); }catch(e){}
  if(REV) REV = null;
  /* 换成这一档自己的进度，各档互不影响 */
  state = loadState(skey('base'));
  filBuild();
  /* 这一档一个词都没有（「出现过·暂无例句」在数据里本来就是空的）：
     别停在空白页显示「- / 0」，直接切回「全部」并说一声 */
  if(mode === 'base' && FILC && FILC.ks.length === 0 && nf !== 'sum'){
    FILTER = 'all';
    try{ localStorage.setItem('cet4-filter-v1', 'all'); }catch(e){}
    state = loadState(KEYS.base_all); filBuild(); render(); try{ buildYears(); }catch(e){}
    toast('这一档没有词，已经切回「全部」');
    return;
  }
  /* 不再"自动跳到这一档第一个没标过的词"——那会把你手动跳到的位置拽回去。
     这里只做一件事：这个位置如果不在本档（比如本档没有这个词），就近拉回到本档最近的词。 */
  if(FILC && FILC.ks.length){
    if(FILC.idx[state.i + 1] === undefined){
      const p = nearPos(state.i + 1);
      state.i = FILC.ks[(p >= FILC.ks.length) ? (FILC.ks.length - 1) : p] - 1;
    }
  }
  state.i = Math.max(0, Math.min(Number(state.i) || 0, words.length - 1));
  // 切筛选只改本机位置，不推云端：否则另一台设备下次打开会被拉走位置
  try{ localStorage.setItem(skey(mode), JSON.stringify(state)); }catch(e){}
  render();
  try{ buildYears(); }catch(e){}   /* 下拉上的档名要跟着换，别停在「全部 4487 词」 */
  const nm = TIER_NAMES[FILTER] || '全部词';
  toast('已切到「' + nm + '」' + (FILC ? '（' + FILC.ks.length + ' 词）' : ''));
}
/* 【这是什么】画上面那个档位下拉框：每个选项后面带着这一档的词数，比如「高频 ≥10次 1477 词」。 */
function buildYears(){
  const sel = $('ysel'); sel.innerHTML = '';
  if(mode === 'base'){
    const nAll = spCount();   /* 同拼写算一个单词 */
    const nHi = EX_READY ? filTotalOf('hi') : 0;
    const nMid = EX_READY ? filTotalOf('mid') : 0;
    const nEx = EX_READY ? filTotalOf('ex') : 0;
    const nSeen = EX_READY ? filTotalOf('seen') : 0;
    const nNo = EX_READY ? filTotalOf('noex') : 0;
    const tail = EX_READY ? '' : (EX_FAIL ? '（载入失败）' : '（载入中）');
    const opts = [['all', '全部 ' + nAll + ' 词'],
                  ['hi', '高频 ≥10次 ' + nHi + ' 词' + tail],
                  ['mid', '高频 5-9次 ' + nMid + ' 词' + tail],
                  ['ex', '有原文例句 ' + nEx + ' 词' + tail]];
    if(nSeen > 0) opts.push(['seen', '出现过·暂无例句 ' + nSeen + ' 词' + tail]);
    opts.push(['noex', '真题没出现过 ' + nNo + ' 词' + tail]);   /* v93 恢复：真题里没出现过的词这一档 */
    const nSum = sumRemain();   /* 和顶部的「不会」同一口径：并集去掉你在汇总里标过会的 */
    opts.push(['sum', '汇总不会 ' + nSum + ' 词']);
    // 该档已经没有词了，别停在空档上
    /* v61：这一档已经并掉了，任何残留都只往「有原文例句」走，别把用户甩到「全部词」 */
    if(FILTER === 'seen'){ FILTER = 'ex'; try{ localStorage.setItem('cet4-filter-v1','ex'); }catch(e){ FILTER_MOVED = true; } }
    opts.forEach(function(p){
      const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; sel.appendChild(o);
    });
    sel.value = FILTER;
    $('ywrap').style.display = 'flex';
    sel.onchange = function(){ setFilter(sel.value); };
    filBuild();
    return;
  }
  const gs = SETS[mode].data.groups || [];
  $('ywrap').style.display = (!gs.length) ? 'none' : 'flex';
  if(!gs.length) return;
  gs.forEach((g, k) => {
    const o = document.createElement('option');
    let cnt = 0;
    for(let i=0;i<words.length;i++) if(words[i].g === k) cnt++;
    o.value = String(k); o.textContent = g.lb + '（' + (cnt || g.n) + ' 词）';
    sel.appendChild(o);
  });
  const cg = curG();
  if(cg >= 0) sel.selectedIndex = cg;
  sel.onchange = () => {
    const g = parseInt(sel.value, 10);
    if(!(g >= 0)) return;
    if(REV){ state.i = REV.origI; REV = null; }   // 回炉中切篇：先退出回炉，避免进度串位
    save();                       // 先把当前这一篇自己的进度落盘
    setLastG(mode, g);
    /* 换成这一篇自己的进度：每一套卷互不影响，回到这篇自己背到的位置 */
    state = grpState(mode, g);
    const first = firstIdxOfGroup(g);
    const r = groupRange(mode, g);
    if(!(state.i >= r[0] - 1 && state.i <= r[1] - 1)){
      state.i = Math.max(0, (first >= 0 ? first : r[0] - 1));
    }
    save();
    render();
    if($('panel') && $('panel').classList.contains('open')) openPanel(panelMode);  // 清单开着时同步刷新成本篇的词
    const nm = (SETS[mode].data.groups[g] ? SETS[mode].data.groups[g].lb : '');
    toast((ownSeen() > 0)
      ? '已跳到 ' + nm + '（本篇 不会 ' + uniqNoCount() + ' · 会 ' + yesCount() + '）'
      : '已跳到 ' + nm + '（这篇还没背过，从 0 开始）');
  };
}
function curGOf(){ return curG(); }

/* 切模块：4500 正序 ↔ Passage 1/2 ↔ 长篇。切之前先退掉选择题和回炉、存好旧进度，再装新数据。 */


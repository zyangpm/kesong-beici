/* ===== 06-quiz · 翻词与标记 · 错词回炉 · 选择题 · 拼写 =====
   对应原 app.html 第 4080-4878 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* 本档里第一个「词表序号 ≥ k」的位置；没有就返回 ks.length（表示到底了） */
/* 【这是什么】万一当前位置不在当前档里（比如你刚切过档），找最近的、属于这一档的那个词顶上，不让画面空着。 */
function nearPos(k){
  if(!FILC || !FILC.ks.length) return 0;
  for(let i=0;i<FILC.ks.length;i++) if(FILC.ks[i] >= k) return i;
  return FILC.ks.length;
}
/* 当前位置如果不在本档（同步/切档留下的错位），就地拉回最近的词，绝不再跳回第一个 */
function snapIntoFilter(){
  if(!FILC || !FILC.ks.length) return;
  if(FILC.idx[state.i + 1] !== undefined){ FILTER_MOVED = false; return; }
  /* v63：老用户原来那一档被并掉了、位置也不在新档里 —— 从这一档的第一张开始，
     不要「就近」落到最后一张，否则一打开就提示背完了 */
  if(FILTER_MOVED){ state.i = FILC.ks[0] - 1; FILTER_MOVED = false; return; }
  const p = nearPos(state.i + 1);
  state.i = FILC.ks[(p >= FILC.ks.length) ? (FILC.ks.length - 1) : p] - 1;
}
/* 下一词。在本档里就按本档顺序走（高频档是次数从高到低）；走到这一档末尾会提示「背完了」，不会偷偷跳回第一个词。 */
/* 【这是什么】翻到下一个词。在某一档里就按这一档的顺序走；走到这一档最后一个会提示。 */
function advance(){
  if(FILC){
    /* 按「本档自己的顺序」往前走：高频档是次数从高到低，其它档等于词表顺序 */
    const pos = FILC.idx[state.i + 1];
    const nxt = (pos === undefined) ? nearPos(state.i + 1) : (pos + 1);
    if(!FILC.ks.length || nxt >= FILC.ks.length){
      toast('「' + (TIER_NAMES[FILTER] || '') + '」这 ' + FILC.ks.length + ' 个词已经背完了，切回「全部」继续');
      return false;
    }
    state.i = FILC.ks[nxt] - 1;
    save(); render(); return true;
  }
  if(mode !== 'base'){
    /* 阅读模块：每一篇自己走到底，不跨到下一套卷 */
    const r = curRange();
    if(state.i >= r[1] - 1){ toast('这一篇已经背完了，换下一篇或点清单看错词'); return false; }
    state.i++;
    save(); render(); return true;
  }
  buildDup();
  const nxtU = nextUniq(state.i + 2);          /* 从下一个编号起找第一个不重复的 */
  if(!nxtU){ toast('已经是最后一个词了，去清单看看或点重置'); return false; }
  state.i = nxtU - 1;
  save(); render(); return true;
}
/* 普通卡片上点「不会」或「会」：记进 state.no / state.yes、更新完成进度，然后自动翻到下一词。 */
/* 【这是什么】点「不会」或「会」以后做的事：
   1) 把这个词的编号记进 no 或 yes；2) 重算顶部数字；3) 自动翻到下一个词。 */
function mark(isYes){
  try{ if(!REV) snapIntoFilter(); }catch(e){}   /* 位置若被同步带偏，先拉回本档再记 */
  let w = cur();
  if(!w){
    /* 位置越界（同步带偏/刚切档）→ 先夹回可用位置再取词，避免点了毫无反应 */
    try{ snapIntoFilter(); }catch(e){}
    state.i = Math.max(0, Math.min(Number(state.i) || 0, words.length - 1));
    w = cur();
  }
  if(!w){ toast('没有词可标记'); return; }
  const R = curRange();
  state.done = Math.max(state.done, state.i + 1);
  state.pt = state.pt || {};
  const _g = curG();
  state.pt[_g] = Math.max(state.pt[_g] || 0, state.i + 1);   // 记下“这一篇”自己背到哪
  /* 同一拼写的所有卡片一起标：4500 是整表，阅读模块按本档/本篇范围 */
  sameInSet(w.w, (mode === 'base') ? words.length : Math.max(ownSeen(), state.i + 1)).forEach(k=>{
    if(isYes){ state.yes[k]=1; delete state.no[k]; }
    else { state.no[k]=1; delete state.yes[k]; }
  });
  save();
  try{ refreshSumLabel(); }catch(e){}   /* 下拉框里「汇总不会 N 词」当场跟着变，不用切过去看 */
  /* 汇总档的标记只记在汇总这一档（cet4-base-sum-v1），不再去改六个档 / 阅读的原始标记；
    所以这里不调用 sumBroadcast（那条"一改全改"的旧逻辑已停用） */
  try{ filBuild(); }catch(e){}
  advance();
  render();   /* 能不能前进都再刷一次：数字绝不停在旧值上 */
}
/* ---- 错词回炉（只刷「不会」的词，不动原进度） ---- */
function totalNo(){ return Object.keys(state.no).filter(k => words[k-1]).length; }

/* ===== 回炉 · 选择题（英→中）===== */
let QUIZ = null;
const QUIZ_N = 4;
function quizEsc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function quizZh(w){
  if(!w) return '';
  const mt = mergedTr(w);
  if(mt && mt.length) return mt.map(function(t){ return (t.pos ? String(t.pos) + ' ' : '') + String(t.cn || ''); }).join('；');
  if(w.custom && typeof defGet === 'function'){ try{ var m = defGet(w.w); if(m) return String(m); }catch(e){} }
  return '';
}
function quizPool(w, right){
  var mine = String(w.w || '').toLowerCase();
  var pos0 = (w.tr && w.tr[0] && w.tr[0].pos) || '';
  var cand = [], seen = {}, N = words.length, guard = 0;
  while(cand.length < 40 && guard < 800){
    guard++;
    var j = Math.floor(Math.random() * N), x = words[j];
    if(!x || !x.w) continue;
    if(String(x.w).toLowerCase() === mine) continue;
    var z = quizZh(x);
    if(!z || z === right || seen[z]) continue;
    if(z.length > right.length * 2 + 16) continue;
    seen[z] = 1;
    cand.push({z: z, pos: (x.tr && x.tr[0] && x.tr[0].pos) || ''});
  }
  var same = [], other = [];
  cand.forEach(function(c){ (pos0 && c.pos === pos0 ? same : other).push(c); });
  return same.concat(other).map(function(c){ return c.z; });
}
/* 【这是什么】出一道选择题：给一个词，从这一档里挑出它正确的释义，再掺 3 个错释义当干扰项。 */
function quizBuild(){
  var w = cur(); if(!w) return null;
  var right = quizZh(w) || '（无释义）';
  var pool = quizPool(w, right);
  var opts = [right], used = {}, i;
  used[right] = 1;
  for(i = 0; i < pool.length && opts.length < QUIZ_N; i++){
    if(used[pool[i]]) continue;
    used[pool[i]] = 1; opts.push(pool[i]);
  }
  while(opts.length < QUIZ_N) opts.push('（暂无第 ' + (opts.length + 1) + ' 个干扰项）');
  for(i = opts.length - 1; i > 0; i--){ var r = Math.floor(Math.random() * (i + 1)); var t = opts[i]; opts[i] = opts[r]; opts[r] = t; }
  return {right: right, opts: opts, ans: opts.indexOf(right), picked: -1, done: false};
}
function quizHintText(w){
  var s = String(w.w || '');
  var letters = s.replace(/[^A-Za-z]/g, '').length;
  var cnt = 0;
  try{ cnt = (mode === 'base') ? (BASE_CNT[s.toLowerCase()] || 0) : (typeof w.ct === 'number' ? w.ct : 0); }catch(e){ cnt = 0; }
  return '🎯 选择题 · 英→中　提示：首字母 <b>' + quizEsc((s[0] || '').toUpperCase()) + '</b> · ' + letters + ' 字母 · 真题 <b>' + cnt + '</b> 次';
}
function quizOptsHtml(q){
  var L = 'ABCD';
  return '<div class="qolist">' + q.opts.map(function(z, i){
    var cls = 'qo';
    if(q.done){
      if(i === q.ans) cls += ' ok lock';
      else if(i === q.picked) cls += ' bad lock';
      else cls += ' dim lock';
    }
    return '<div class="' + cls + '" data-i="' + i + '"><span class="qk">' + L[i] + '</span><span class="qz">' + quizEsc(z) + '</span></div>';
  }).join('') + '</div>';
}
function quizReset(){
  try{
    var wrap = $('quiz');
    if(wrap){ wrap.style.display = 'none'; wrap.innerHTML = ''; }
    var hint = $('qhint');
    if(hint){ hint.style.display = 'none'; hint.innerHTML = ''; }
    if($('tr')) $('tr').style.display = '';
    if($('sent')) $('sent').style.display = '';
    if($('sentz')) $('sentz').style.display = '';
    var tls = document.querySelector('.tools');
    if(tls) tls.style.display = '';
    if($('btnNo')){ $('btnNo').style.display = '';
      $('btnNo').onclick = function(ev){ ev.stopPropagation && ev.stopPropagation(); return REV ? reviewMark(false) : mark(false); }; }
    if($('btnYes')){ $('btnYes').style.display = '';
      $('btnYes').onclick = function(ev){ ev.stopPropagation && ev.stopPropagation(); return REV ? reviewMark(true) : mark(true); }; }
    if($('comp')) $('comp').style.display = '';
  }catch(e){}
}
function qzKey(){ return QZ ? QZ.list[QZ.idx] : null; }
/* 画选择题界面（ABCD）。只有真的开了选择题才画；回炉或者退出了选择题，一律走 quizReset 还原成普通卡片。
   v16 那个「回炉里冒出 ABCD」的毛病，开关就在这行判断上。 */
/* 【这是什么】把这道题画到屏幕上（题面 + A/B/C/D 四个选项）。
   开头会先把位置拉回"当前这道题"，防止翻词键把题号和选项错开——之前"四个选项里没有正确答案"就是这个原因。 */
function quizPaint(){
  var wrap = $('quiz'), hint = $('qhint');
  if(!wrap) return;
  if(!QUIZ || !QZ || REV){ quizReset(); return; }
  /* 防错位：选择题里位置只认 QZ.idx。万一别的地方动过 state.i（比如按了翻词键），
     先把屏幕上的词拉回本题，免得「题目单词」和「四个选项」不是同一个词（看起来像没有正确选项）。 */
  if(QZ.list && QZ.idx < QZ.list.length){
    var want = QZ.list[QZ.idx] - 1;
    if(state.i !== want && words[want]){
      state.i = want;
      try{ render(); }catch(e){}
      return;
    }
  }
  var w = cur(); if(!w) return;
  var key = (REV ? REV.list[REV.idx] : qzKey());
  if(key == null){ quizReset(); return; }
  if(!QUIZ.cur || QUIZ.cur.key !== key) QUIZ.cur = {key: key, q: quizBuild()};
  var q = QUIZ.cur.q;
  if(!q) return;
  if(hint){ hint.style.display = ''; hint.innerHTML = quizHintText(w); }
  wrap.style.display = '';
  if(QZ && !q.done){
    if($('btnNo')){ $('btnNo').style.display = ''; $('btnNo').textContent = '✕ 退出选择题';
      $('btnNo').onclick = function(ev){ ev.stopPropagation(); qzExit(); }; }
    if($('btnYes')) $('btnYes').style.display = 'none';
  } else {
    if($('btnNo')) $('btnNo').style.display = 'none';
    if($('btnYes')) $('btnYes').style.display = 'none';
  }
  var tls = document.querySelector('.tools');
  if(tls) tls.style.display = 'none';
  if(q.done){
    var ok = (q.picked === q.ans);
    if(hint) hint.style.display = 'none';
    /* 一屏收住：释义只放在反馈条里；真题原句收成一个可点开的链接 */
    if($('tr')) $('tr').style.display = 'none';
    if($('comp')) $('comp').style.display = 'none';
    var hasSent = !!($('sent') && $('sent').textContent.trim() && $('sent').textContent.indexOf('本词未在') < 0);
    if($('sent')) $('sent').style.display = 'none';
    if($('sentz')) $('sentz').style.display = 'none';
    wrap.innerHTML = '<div class="qfb ' + (ok ? 'good' : 'badf') + '">'
      + (ok ? '✓ 选对了 · <b>' + quizEsc(q.right) + '</b>' : '✗ 你选了 <b>' + 'ABCD'[q.picked] + '</b>，正确是 <b>' + 'ABCD'[q.ans] + '</b>：<b>' + quizEsc(q.right) + '</b>')
      + '</div>' + quizOptsHtml(q)
      + (hasSent ? '<div class="qmore" id="qmore">▾ 看这个词在真题里的原句和译文</div>' : '');
    if($('qmore')){
      $('qmore').onclick = function(ev){
        ev.stopPropagation();
        var on = ($('sent').style.display === 'none');
        $('sent').style.display = on ? '' : 'none';
        $('sentz').style.display = on ? '' : 'none';
        $('qmore').textContent = on ? '▴ 收起原句' : '▾ 看这个词在真题里的原句和译文';
      };
    }
    if($('btnNo')){ $('btnNo').style.display = QZ ? '' : 'none';
      if(QZ){ $('btnNo').textContent = '✕ 退出选择题'; $('btnNo').onclick = function(ev){ ev.stopPropagation(); qzExit(); }; } }
    if($('btnYes')){
      $('btnYes').style.display = '';
      $('btnYes').textContent = '下一题 →';
      $('btnYes').onclick = function(ev){ ev.stopPropagation(); (QZ ? qzNext() : quizNext(false)); };
    }
  } else {
    if($('tr')) $('tr').style.display = 'none';
    if($('sent')) $('sent').style.display = 'none';
    if($('sentz')) $('sentz').style.display = 'none';
    if($('comp')) $('comp').style.display = 'none';
    wrap.innerHTML = quizOptsHtml(q);
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.qo'), function(el){
    el.onclick = function(ev){ ev.stopPropagation(); quizPick(Number(el.getAttribute('data-i'))); };
  });
}
function quizMarkYes(k){
  var w = words[k-1]; if(!w) return;
  try{
    sameInSet(w.w, words.length).forEach(function(x){ delete state.no[x]; state.yes[x] = 1; if(state.done < x) state.done = x; });
    save();
  }catch(e){}
  try{ filBuild(); }catch(e){}
  try{
    var noN = uniqNoCount(), yesN = (mode === 'base') ? yesMarked() : yesCount();
    if($('cntNo')) $('cntNo').textContent = noN;
    if($('cntYes')) $('cntYes').textContent = yesN;
    if($('btnNo')) $('btnNo').textContent = '不会　' + noN;
    if($('btnYes')) $('btnYes').textContent = '会　' + yesN;
  }catch(e){}
}
/* 在选择题里选了第 i 个选项：对就记「会」，错就记「不会」并记进本轮错题，然后画出来给你看对错。 */
/* 【这是什么】你点了某个选项以后判对错：对了标绿、错了标红并把正确答案标出来，然后出下一题。 */
function quizPick(i){
  if(!QUIZ || !QUIZ.cur) return;
  var q = QUIZ.cur.q;
  if(!q || q.done) return;
  q.done = true; q.picked = i;
  var ok = (i === q.ans);
  if(ok){ QUIZ.right++; try{ quizMarkYes(QUIZ.cur.key); }catch(e){}
    /* v57：汇总档答对只记汇总自己的会，不再广播去改六个档 / 阅读（v42 起就定了这个规矩） */ }
  else { QUIZ.wrong++; if(QUIZ.badList.indexOf(q.right) < 0) QUIZ.badList.push(q.right);
    try{ if(QZ) qzMarkNo(QUIZ.cur.key); }catch(e){} }
  quizPaint();
  clearTimeout(QUIZ.autoT);
}
/* ===== 选择题模块（独立，不占用回炉） ===== */
let QZ = null;
function qzKeys(){
  var out = [];
  try{
    if(FILC && FILC.ks && FILC.ks.length){ out = FILC.ks.slice(); }
    else if(mode !== 'base'){ var r = curRange(); for(var i = r[0]; i <= r[1]; i++) out.push(i); }
    else { words.forEach(function(w){ out.push(w.i); }); }
  }catch(e){ out = words.map(function(w){ return w.i; }); }
  return out.filter(function(k){ return words[k-1]; });
}
/* ---- 选题源面板：先选 会/不会，再选一个档（只在 4500 正序 里出现） ---- */
var QP = { which: null, view: 'quiz' };
/* 算「当前这一档」里所有标了会 / 不会的词，口径必须和页面顶部两个数字一模一样：
   ① 只算属于这一档的词（别的档留下的旧标记不算）
   ② 按拼写算，同一个词出现两次也只算一个 */
function qzSide(which){
  /* 汇总档：不会的词就是清单本身（已经跨档去重），会清单为空 */
  if(mode === 'base' && FILTER === 'sum'){
    /* v56：汇总这一档的「会」是它自己标过的会（存在 cet4-base-sum-v1 里），
       之前这里直接返回空，面板就显示会 0 个，和顶部那个会数对不上。 */
    if(which === 'yes'){
      var own = sumOwnYesSpells(), sp1 = {}, outY = [];
      words.forEach(function(w){
        var sp = String(w.w).toLowerCase();
        if(!own[sp] || sp1[sp]) return;
        sp1[sp] = 1; outY.push(w);
      });
      return outY;
    }
    const out = [], seenSp = {};
    (FILC ? FILC.ks : []).forEach(function(k){
      const w = words[k-1]; if(!w) return;
      const sp = String(w.w).toLowerCase();
      if(seenSp[sp]) return; seenSp[sp] = 1; out.push(w);
    });
    return out;
  }
  /* 阅读模块（P1 / P2 / 长篇）：顶部那两个数字是「按当前这一篇」算的，
     不会 = 本篇里标过不会的；会 = 本篇里背到过、且没标不会的。
     面板必须照同一口径，否则会出现「顶部 38、点进去 41」这种对不上（v58 修）。 */
  if(mode !== 'base' && !(FILC && FILC.ks && FILC.ks.length)){
    var r0 = curRange(), gg = curG(), o = [], seen2 = {};
    if(which === 'yes'){
      var hi0 = Math.min(r0[1], ownSeen());
      for(var i0 = r0[0]; i0 <= hi0; i0++){
        var w0 = words[i0-1]; if(!w0) continue;
        if(gg >= 0 && w0.g !== gg) continue;
        if(state.no[i0]) continue;
        var sp0 = String(w0.w).toLowerCase();
        if(seen2[sp0]) continue; seen2[sp0] = 1; o.push(w0);
      }
      return o;
    }
    Object.keys(state.no).forEach(function(n){
      var w1 = words[(+n) - 1]; if(!w1) return;
      if(gg >= 0 && w1.g !== gg) return;
      var sp1 = String(w1.w).toLowerCase();
      if(seen2[sp1]) return; seen2[sp1] = 1; o.push(w1);
    });
    return o;
  }
  /* 取「当前停留这一档」的会/不会，和主页面顶部那两个数字同口径：
     ① 只算这一档里的词（不属于本档的旧标记不算）
     ② 按单词算，同一个拼写的重复卡只算一个词
     ③ 会不会同时出现时，标过不会的不算会（和顶部一致） */
  var inSet = {}, out = [], map = {};
  try{
    if(FILC && FILC.ks && FILC.ks.length) FILC.ks.forEach(function(k){ inSet[k] = 1; });
  }catch(e){}
  if(!Object.keys(inSet).length) words.forEach(function(w){ inSet[w.i] = 1; });
  words.forEach(function(w){
    if(!inSet[w.i]) return;
    if(which === 'yes' && state.no[w.i]) return;
    var k = String(w.w).toLowerCase();
    var f = (which === 'yes') ? state.yes[w.i] : state.no[w.i];
    if(!map[k]) map[k] = {w: w, hit: false};
    if(f) map[k].hit = true;
  });
  Object.keys(map).forEach(function(k){ if(map[k].hit) out.push(map[k].w); });
  return out;
}
function qzFlags(w){
  var c = 0, bx = null;
  try{ c = BASE_CNT[String(w.w).toLowerCase()] || 0; }catch(e){ c = 0; }
  try{ bx = BASE_EX[String(w.w).toLowerCase()]; }catch(e){}
  return { cnt: c, hi: (c >= 10), mid: (c >= 5 && c <= 9), ex: !!(bx && bx.s), noex: !(bx && bx.s) };
}
function qzInTier(w, key){
  var f = qzFlags(w);
  if(key === 'all') return true;
  if(key === 'hi') return f.hi;
  if(key === 'mid') return f.mid;
  if(key === 'ex') return f.ex;
  if(key === 'noex') return f.noex;
  return false;
}
function qzPickList(which, key){
  /* v64：非 4500 的模块（阅读 / 刘晓燕两本）没有那几档筛选，直接按当前分组取词 */
  if(mode !== 'base') return qzSide(which);
  return qzSide(which).filter(function(w){ return qzInTier(w, key); });
}
/* 打开选择题面板（只在 4500 正序、且不在回炉里才能开）。 */
function qpOpen(){
  if(SPZ){ toast('先退出拼写再开选择题'); return; }
  if(REV){ toast('先退出回炉再开选择题'); return; }
  if(mode !== 'base' && mode !== 'lxycore' && mode !== 'lxytr' && mode !== 'lxylisten' && mode !== 'lxy1260'){ toast('这个模块里没有选择题'); return; }
  QP.which = null; QP.view = 'quiz';
  var el = $('qp'); if(!el) return;
  el.style.display = '';
  qpPaint();
}
function qpClose(){ var el = $('qp'); if(el) el.style.display = 'none'; }
/* 画面板：显示「当前这一档：X（N 词）」和下面的会 / 不会两个按钮，数字直接取顶部同一套算法。 */
function qpPaint(){
  var b = $('qpBody'); if(!b) return;
  if($('qph3')) $('qph3').textContent = (QP.view === 'spell') ? '拼写 · 选题源' : '选择题 · 选题源';
  if(!QP.which){
    var ny = qzSide('yes').length, nn = qzSide('no').length;
    /* v64：非 4500 的模块没有那几档，标题直接写模块名，别显示「全部词」误导 */
    var tName = (mode === 'base')
      ? ((FILTER && TIER_NAMES && TIER_NAMES[FILTER]) ? TIER_NAMES[FILTER] : '全部 4' + '500 词')
      : (SETS[mode] ? SETS[mode].title.replace(' · 背词台','') : '本模块');
    var tNum = (mode !== 'base') ? words.length : ((FILC && FILC.ks) ? FILC.ks.length : words.length);
    var head = '<div class="qpt">' + (mode === 'base' ? '当前这一档：' : '当前模块：') + '<b style="color:#0f6f66">' + tName + '（' + tNum + ' 词）</b><br>';
    var resume = '<label class="qzresume" style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:14px;color:#4a5a63">'
      + '<input type="checkbox" id="qzResume"' + (quizResumeOn() ? ' checked' : '') + ' style="width:18px;height:18px">'
      + '接着上次进度（取消勾选就从头开始）</label>';
    var sides = '<button class="qpside yes" data-side="yes"><span>会的词</span><b>' + ny + ' 个</b></button>'
      + '<button class="qpside no" data-side="no"><span>不会的词</span><b>' + nn + ' 个</b></button>';

    if(QP.view === 'spell'){
      /* 拼写：先选这轮用哪种打法，再点一侧开始（v55） */
      var m = spellModeGet();
      var mk = function(v, t, d){
        var on = (m === v);
        return '<button class="qpmode" data-mode="' + v + '" style="flex:1;margin:0 4px;padding:12px 8px;border-radius:12px;border:1.5px solid '
          + (on ? '#0f6f66' : '#e2e6ea') + ';background:' + (on ? '#eef8f5' : '#fff') + ';font-size:14px;font-weight:700;color:'
          + (on ? '#0f6f66' : '#23323a') + '">' + t + '<div style="font-weight:400;font-size:11px;margin-top:4px;color:#7d8a92">' + d + '</div></button>';
      };
      b.innerHTML = head + '<span style="color:#8a969d;font-size:12px">选打法 → 再点一侧开始拼写</span></div>'
        + '<div style="display:flex;margin:0 -4px 12px">'
        + mk('see', '👀 看着单词打', '单词和释义都给你')
        + mk('blind', '🙈 凭记忆打', '只给中文、首字母和字母数')
        + '</div>'
        + sides + resume;
    } else {
      b.innerHTML = head + '<span style="color:#8a969d;font-size:12px">点下面一侧直接开始（数字就是这一档里的会 / 不会，和顶部一致）</span></div>'
        + sides
        + resume;
    }

    Array.prototype.forEach.call(b.querySelectorAll('.qpmode'), function(el){
      el.onclick = function(ev){ ev.stopPropagation(); spellModeSet(el.getAttribute('data-mode')); qpPaint(); };
    });
    var rb = b.querySelector('#qzResume');
    if(rb){ rb.onchange = function(){ try{ quizResumeSet(!!rb.checked); }catch(e){} }; }
    Array.prototype.forEach.call(b.querySelectorAll('.qpside[data-side]'), function(el){
      el.onclick = function(ev){
        ev.stopPropagation();
        var sd = el.getAttribute('data-side');
        if(QP.view === 'spell'){ spzStart(sd); return; }
        qzStart(qzSide(sd), sd, 'all');
      };
    });
    return;
  }
}
/* 开始答题：按选中的一侧（会 / 不会）取词，打乱出题，第一题立刻画出来。 */
/* 【这是什么】从「不会清单」或「会清单」进入选择题模式，按清单里的词一道道考。 */
/* ========== 拼写模式（v55）：先选打法，再选考哪一侧，然后一题一题拼 ========== */
let SPZ = null;
/* 两种打法：see=看单词照着打；blind=只给中文，凭记忆拼（给首字母和字母数） */
function spellModeGet(){ try{ var v = localStorage.getItem('cet4-spell-mode-v1'); return (v === 'see' || v === 'blind') ? v : 'blind'; }catch(e){ return 'blind'; } }
function spellModeSet(v){ try{ localStorage.setItem('cet4-spell-mode-v1', v); }catch(e){} }
function spzEsc(x){ return String(x == null ? '' : x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'); }
function spzZh(w){
  try{ return mergedTr(w).map(function(t){ return (t.pos ? '<span class="pos">' + t.pos + '</span>' : '') + t.cn; }).join('；'); }
  catch(e){ return ''; }
}
/* 只给中文时那根提示条：首字母 + 每个字母一个「＿」+ 字母数，别的全不给 */
function spzBlindHint(raw){
  var sp = String(raw || '');
  var head = sp.charAt(0);
  var rest = '';
  for(var k = 1; k < sp.length; k++) rest += ' ＿';
  return '<span style="letter-spacing:2px;font-size:19px;color:#0f6f66;font-weight:700">' + spzEsc(head) + rest + '</span>'
    + '<span style="margin-left:10px;color:#8a969d;font-size:12px">共 ' + sp.length + ' 个字母</span>';
}
function spzOpen(){
  /* 拼写是工具栏上和「选择题」并列的入口（v56），点它直接弹选题源面板 */
  if(SPZ){ spzExit(); return; }
  if(QZ){ toast('先退出选择题再开拼写'); return; }
  if(REV){ toast('先退出回炉再开拼写'); return; }
  if(mode === 'lxytr'){ toast('翻译热词是短语，拼写去「四级核心词」或「4500」那栏'); return; }   /* v64 */
  QP.which = null; QP.view = 'spell';
  var el = $('qp'); if(!el) return;
  el.style.display = '';
  qpPaint();
}
function spzStart(side){
  side = (side === 'yes') ? 'yes' : 'no';
  if(REV){ toast('先退出回炉再开拼写'); return; }
  if(mode === 'lxytr'){ toast('翻译热词是短语，拼写去「四级核心词」或「4500」那栏'); return; }   /* v64 */
  if(QZ) qzExit();
  var arr = qzSide(side);
  if(!arr || !arr.length){ toast('这一侧没有词'); return; }
  var list = arr.map(function(w){ return w.i; });
  var pk = (FILTER || 'all') + ':spell-' + side;
  var saved = quizPosGet(pk);
  var start = (quizResumeOn() && saved > 0 && saved < list.length) ? saved : 0;
  if(saved >= list.length) quizPosSet(pk, 0);
  SPZ = { list: list, idx: start, right: 0, wrong: 0, retried: {}, pk: pk, side: side,
          mode: spellModeGet(), origI: state.i, answered: false, ok: false, input: '' };
  quizPosSet(pk, start);
  qpClose();
  state.i = list[start] - 1;
  render(); spzPaint();
  toast(start > 0 ? ('接着上次：第 ' + (start + 1) + ' 个 / 共 ' + list.length + ' 个') : ('拼写开始：共 ' + list.length + ' 个'));
}
function spzPaint(){
  if(!SPZ) return;
  var wrap = $('quiz'); if(!wrap) return;
  var w = cur(); if(!w){ spzExit(); return; }
  try{ $('main').style.display = 'none'; }catch(e){}
  var tls = document.querySelector('.tools'); if(tls) tls.style.display = 'none';
  wrap.style.display = '';
  var hint = $('qhint');
  var blind = (SPZ.mode === 'blind');
  if(hint){ hint.style.display = ''; hint.textContent = blind ? '凭记忆把英文拼出来（首字母和字母数给你了）' : '看着单词，把它打一遍'; }
  try{
    $('idx').innerHTML = '拼写 <b>' + (SPZ.idx + 1) + '</b> / ' + SPZ.list.length;
    if($('fill')) $('fill').style.width = ((SPZ.idx + 1) / Math.max(1, SPZ.list.length) * 100).toFixed(2) + '%';
  }catch(e){}
  if($('btnNo')){ $('btnNo').style.display = ''; $('btnNo').textContent = '✕ 退出拼写';
    $('btnNo').onclick = function(ev){ ev.stopPropagation(); spzExit(); }; }
  if($('btnYes')){
    $('btnYes').style.display = '';
    if(SPZ.answered){ $('btnYes').textContent = '下一题 →'; $('btnYes').onclick = function(ev){ ev.stopPropagation(); spzNext(); }; }
    else { $('btnYes').textContent = '看答案（算不会）'; $('btnYes').onclick = function(ev){ ev.stopPropagation(); spzPeek(); }; }
  }
  var zh = spzZh(w);
  if(SPZ.answered){
    wrap.innerHTML = '<div class="qfb ' + (SPZ.ok ? 'good' : 'badf') + '">'
      + (SPZ.ok ? '✓ 拼对了' : ('✗ 你写的是 <b>' + spzEsc(SPZ.input || '（空）') + '</b>'))
      + '<div style="margin-top:6px;font-size:26px;font-weight:700;letter-spacing:1px">' + spzEsc(w.w) + '</div></div>'
      + '<div style="text-align:center;color:#5b6b73;margin:8px 0 4px;font-size:15px">' + zh + '</div>';
  } else {
    var top = (SPZ.mode === 'see')
      ? ('<div style="text-align:center;font-size:30px;font-weight:700;letter-spacing:1px;color:#23323a">' + spzEsc(w.w) + '</div>')
      : '';
    var tip = blind ? ('<div style="text-align:center;margin:6px 0 2px">' + spzBlindHint(w.w) + '</div>') : '';
    wrap.innerHTML = top
      + '<div style="text-align:center;padding:6px 6px 2px;font-size:19px;line-height:1.6;color:#23323a">' + zh + '</div>'
      + tip
      + '<input id="spzIn" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="在这里拼英文" style="display:block;width:100%;max-width:320px;margin:14px auto 12px;padding:13px 14px;font-size:19px;border:1.5px solid #cfe0dc;border-radius:12px;text-align:center;letter-spacing:1px">'
      + '<button id="spzChk" style="display:block;width:100%;max-width:320px;margin:0 auto;padding:13px;border-radius:12px;border:0;background:#0f6f66;color:#fff;font-size:17px;font-weight:700">提交</button>';
    var inp = $('spzIn'), btn = $('spzChk');
    if(inp){ try{ inp.focus(); }catch(e){} inp.onkeydown = function(ev){ if(ev.key === 'Enter'){ ev.preventDefault(); spzCheck(); } }; }
    if(btn) btn.onclick = function(ev){ ev.stopPropagation(); spzCheck(); };
  }
}
/* 判分：只看字母。拼对记会；拼错记不会，并在本轮末尾补考一次 */
function spzJudge(ok, val){
  if(!SPZ) return;
  var w = cur(); if(!w) return;
  var key = w.i;
  SPZ.answered = true; SPZ.ok = ok; SPZ.input = val;
  if(ok){ SPZ.right++; try{ quizMarkYes(key); }catch(e){} }
  else {
    SPZ.wrong++; try{ qzMarkNo(key); }catch(e){}
    if(!SPZ.retried[key]){ SPZ.retried[key] = 1; SPZ.list.push(key); }
  }
  try{ quizPosSet(SPZ.pk, SPZ.idx + 1); }catch(e){}
  spzPaint();
}
function spzCheck(){
  if(!SPZ || SPZ.answered) return;
  var inp = $('spzIn');
  var val = inp ? inp.value : '';
  var w = cur(); if(!w) return;
  var norm = function(x){ return String(x == null ? '' : x).toLowerCase().replace(/[^a-z]/g, ''); };
  spzJudge(norm(val) !== '' && norm(val) === norm(w.w), val);
}
function spzPeek(){
  if(!SPZ || SPZ.answered) return;
  spzJudge(false, '（看了答案）');
}
function spzNext(){
  if(!SPZ) return;
  SPZ.idx++;
  try{ quizPosSet(SPZ.pk, SPZ.idx); }catch(e){}
  if(SPZ.idx >= SPZ.list.length){
    var rr = SPZ.right, ww = SPZ.wrong;
    try{ quizPosSet(SPZ.pk, 0); }catch(e){}
    SPZ = null;
    try{ $('main').style.display = ''; }catch(e){}
    try{ $('quiz').style.display = 'none'; }catch(e){}
    try{ if($('qhint')) $('qhint').style.display = 'none'; }catch(e){}
    var tls = document.querySelector('.tools'); if(tls) tls.style.display = '';
    try{ if($('btnNo')) $('btnNo').style.display = ''; }catch(e){}
    render();
    toast('拼写完成：对 ' + rr + ' · 错 ' + ww);
    return;
  }
  SPZ.answered = false; SPZ.ok = false; SPZ.input = '';
  state.i = SPZ.list[SPZ.idx] - 1;
  render(); spzPaint();
}
function spzExit(){
  if(!SPZ) return;
  var oi = SPZ.origI;
  try{ quizPosSet(SPZ.pk, SPZ.idx + (SPZ.answered ? 1 : 0)); }catch(e){}
  SPZ = null;
  try{ $('main').style.display = ''; }catch(e){}
  try{ $('quiz').style.display = 'none'; }catch(e){}
  try{ if($('qhint')) $('qhint').style.display = 'none'; }catch(e){}
  var tls = document.querySelector('.tools'); if(tls) tls.style.display = '';
  try{ if($('btnNo')) $('btnNo').style.display = ''; }catch(e){}
  state.i = Math.max(0, Math.min(oi, words.length - 1));
  save(); render();
  toast('已退出拼写，回到原来的进度');
}
/* 【这是什么】选择题做到哪儿的记录：按「哪一档 + 会/不会」分开记，下次进来接着走（v53） */
function quizPosStore(){
  try{ return JSON.parse(localStorage.getItem('cet4-quiz-pos-v1') || '{}') || {}; }catch(e){ return {}; }
}
function quizPosGet(k){ return Number(quizPosStore()[k] || 0); }
function quizPosSet(k, n){
  const s = quizPosStore();
  if(!k) return;
  if(n > 0) s[k] = n; else delete s[k];
  try{ localStorage.setItem('cet4-quiz-pos-v1', JSON.stringify(s)); }catch(e){}
}
/* 面板上那个「接着上次进度」的勾：默认勾上，取消就每次都从头（v53） */
function quizResumeOn(){ try{ return localStorage.getItem('cet4-quiz-resume-v1') !== '0'; }catch(e){ return true; } }
function quizResumeSet(on){ try{ localStorage.setItem('cet4-quiz-resume-v1', on ? '1' : '0'); }catch(e){} }
function qzStart(arr, which, key){
  qpClose();
  if(!arr || !arr.length){ toast('这一档没有词'); return; }
  var ks = arr.map(function(w){ return w.i; });
  var pk = (FILTER || 'all') + ':' + which;      /* 记录键：档位 + 会/不会 */
  var saved = quizPosGet(pk);
  var start = (quizResumeOn() && saved > 0 && saved < ks.length) ? saved : 0;
  if(saved >= ks.length) { quizPosSet(pk, 0); saved = 0; }   /* 上一轮已经答完 → 从头 */
  QZ = { list: ks, idx: start, right: 0, wrong: 0, retried: {}, cur: null, origI: state.i, side: which, tier: key, pk: pk };
  QUIZ = { right: 0, wrong: 0, badList: [], retried: {}, cur: null, autoT: 0 };
  quizPosSet(pk, start);                          /* 一进来就把起点记下，中途退出也不丢 */
  state.i = ks[start] - 1;
  save(); render();
  toast(start > 0
    ? '接着上次：第 ' + (start + 1) + ' 个 / 共 ' + ks.length + ' 个'
    : '开始：' + (which === 'yes' ? '会的词' : '不会的词') + ' · 共 ' + ks.length + ' 个，看英文选中文');
}
/* 退出选择题：还原成普通卡片，回到原来的位置，答题统计清零。 */
function qzExit(){
  if(!QZ) return;
  var oi = QZ.origI;
  QZ = null; QUIZ = null;
  quizReset();
  state.i = Math.max(0, Math.min(oi, words.length - 1));
  save(); render();
  toast('已退出选择题，回到原来的进度');
}
function qzMarkNo(k){
  var w = words[k-1]; if(!w) return;
  try{
    sameInSet(w.w, words.length).forEach(function(x){ state.no[x] = 1; delete state.yes[x]; });
    save();
  }catch(e){}
  try{ filBuild(); }catch(e){}
  try{
    var noN = uniqNoCount(), yesN = (mode === 'base') ? yesMarked() : yesCount();
    if($('cntNo')) $('cntNo').textContent = noN;
    if($('cntYes')) $('cntYes').textContent = yesN;
  }catch(e){}
}
/* 【这是什么】选择题答完一题往前走；答错的词会在本轮末尾再出一次。 */
function qzAdvance(key, wasOk){
  if(!QZ) return;
  if(!wasOk && key != null && !QZ.retried[key]){
    QZ.retried[key] = 1;
    QZ.list.push(key);       /* 选错的词本轮末尾再出一次 */
  }
  QZ.idx++;
  try{ quizPosSet(QZ.pk, QZ.idx); }catch(e){}     /* 记下走到第几题，退出再进来能接上（v53） */
  QUIZ.cur = null;
  if(QZ.idx >= QZ.list.length){
    try{ quizPosSet(QZ.pk, 0); }catch(e){}        /* 这一轮答完了，下次从头 */
    var oi = QZ.origI, rr = QZ.right, ww = QZ.wrong;
    QZ = null; QUIZ = null;
    quizReset();
    state.i = Math.max(0, Math.min(oi, words.length - 1));
    save(); render();
    toast('选择题完成：对 ' + rr + ' · 错 ' + ww);
    return;
  }
  state.i = QZ.list[QZ.idx] - 1;
  save(); render();
}
/* 下一题：答完自动进下一题；到末尾就提示本轮结束、对几错几。 */
function qzNext(){
  if(!QZ) return;
  var key = (QUIZ && QUIZ.cur ? QUIZ.cur.key : null);
  var q = (QUIZ && QUIZ.cur ? QUIZ.cur.q : null);
  var ok = !!(q && q.done && q.picked === q.ans);
  qzAdvance(key, ok);
}
function quizNext(forceOk){
  if(!QUIZ || QZ) return;
  clearTimeout(QUIZ.autoT);
  var key = (QUIZ.cur ? QUIZ.cur.key : null);
  var q = (QUIZ.cur ? QUIZ.cur.q : null);
  var wasOk = !!(q && q.done && q.picked === q.ans);
  QUIZ.cur = null;
  if(REV && key != null){
    if(!wasOk && !QUIZ.retried[key]){
      QUIZ.retried[key] = 1;
      REV.list.push(key);   /* 选错的词，本轮末尾再出一次 */
    }
    reviewMark(wasOk);
  }
  try{ render(); }catch(e){}
}

/* 开回炉：把标了「不会」的词按词表顺序排好、同一拼写只留一个，从第一个开始用普通卡片看。
   回炉期间位置由 REV.idx 说了算，state.i 只是跟着走。 */
/* 当前这一档的展示顺序：高频两档是按真题次数从高到低，其它档才是词表顺序。
   回炉、复查都按这个顺序走，才和你在屏幕上、清单里看到的一致。 */
/* 【这是什么】算出「当前这一档的展示顺序」：高频两档按真题次数从高到低，其它档按词表顺序。 */
function tierRank(){
  const order = {};
  try{
    if(mode === 'base' && FILC && FILC.ks && FILC.ks.length){
      FILC.ks.forEach(function(k, i){ order[k] = i; });
    }
  }catch(e){}
  return order;
}
/* 【这是什么】把一堆词按「当前这一档的顺序」排好——回炉和复查都用它，才和你屏幕上看到的顺序一致。 */
function sortByTier(ks){
  const order = tierRank(), has = (Object.keys(order).length > 0);
  return ks.slice().sort(function(a,b){
    if(has){
      const oa = (order[a] !== undefined) ? order[a] : 1e9 + a;
      const ob = (order[b] !== undefined) ? order[b] : 1e9 + b;
      return oa - ob;
    }
    return a - b;
  });
}
/* 【这是什么】「错词回炉」：把这一档里标了不会的词排成一队，按这一档的顺序一个个过。
   点「会了·移出」就从不会里删掉，点「还不会」就留在队里继续。 */
function startReview(keys){
  const src = keys ? keys.slice()
    : ((mode === 'base' && FILTER === 'sum' && FILC) ? FILC.ks.slice() : Object.keys(state.no).map(Number));
  const ks = sortByTier(src.filter(k => words[k-1]));
  const seenW = {}; const list = [];
  ks.forEach(k => { const w = words[k-1]; if(!seenW[w.w]){ seenW[w.w] = 1; list.push(k); } });
  if(!list.length){ toast('这个板块还没有标「不会」的词'); return; }
  REV = { list: list, idx: 0, origI: state.i };
  QUIZ = { right: 0, wrong: 0, badList: [], retried: {}, cur: null, autoT: 0 };
  state.i = list[0] - 1;
  save();          /* 存档仍写原进度（save 在回炉里会自动避开），避免后台同步把位置拉回去 */
  render();
  toast('回炉开始：看英文想中文，点下方「还不会」或「会了·移出」· 共 ' + list.length + ' 个词，随时点上方「✕ 退出回炉」');
}
/* 退出回炉：位置回到进回炉之前那个词（origI），选择题状态一并清空，绝不留在错词上。 */
function endReview(){
  if(!REV) return;
  const wasCheck = !!REV.check;
  state.i = REV.origI; REV = null;
  QUIZ = null; try{ quizReset(); }catch(e){}
  save(); render();
  toast(wasCheck ? '已退出复查，回到原来的进度（刚才判「还不会」的已经退回错词）' : '已退出回炉，回到原来的进度');
}
/* 会档复查：从「会」清单里随机抽 30 个（不够就全抽）当普通卡片再过一遍。
   点「会」= 确认记住了，保持在会里；点「还不会」= 其实没记住，退回错词清单，顶部数字当场变。
   范围是这一档里全部「会」的词，按词表顺序走，中途随时可以退出。
   和错词回炉共用一套位置锁（REV），所以复查里也不会乱跳。 */
/* 【这是什么】「会的清单」整档复查：把这一档标了会的词，按你清单里看到的顺序过一遍。
   点「会」= 确认记住了；点「还不会」= 其实没记住，退回不会清单。 */
function startCheck(keys){
  const uniq = [], seenW = {};
  (keys || []).forEach(function(k){ const w = words[k-1]; if(w && !seenW[w.w]){ seenW[w.w] = 1; uniq.push(k); } });
  if(!uniq.length){ toast('这个清单里还没有可以复查的词'); return; }
  /* 清单是按当前这档的顺序列出来的，复查就照这个顺序走，不再按词表序号重排 */
  const pick = keys ? uniq.slice() : sortByTier(uniq);
  REV = { list: pick, idx: 0, origI: state.i, check: true, drop: 0 };
  QUIZ = { right: 0, wrong: 0, badList: [], retried: {}, cur: null, autoT: 0 };
  state.i = pick[0] - 1;
  save(); render();
  toast('复查开始：这 ' + pick.length + ' 个会的词按顺序过一遍 · 点「会」确认，点「还不会」退回错词 · 随时可退出');
}

/* 回炉里点「还不会」/「会了·移出」：点会就把这个词的同拼写卡片一起标会、从不会里删掉，
   然后重算本档数字（顶部当场变），跳到下一个错词；全过完就提示还剩几个不会。 */
/* 【这是什么】回炉里点「会了」/「还不会」的处理，以及走完以后把位置还原、弹一句总结。 */
function reviewMark(isYes){
  if(!REV) return;
  const k = REV.list[REV.idx];
  const w = words[k-1];
  if(REV.check){
    /* 复查：点「会」什么都不动（本来就在会里）；点「还不会」= 退回错词，会里删掉 */
    if(!isYes && w){
      sameInSet(w.w, words.length).forEach(x => { delete state.yes[x]; state.no[x] = 1; });
      REV.drop = (REV.drop || 0) + 1;
    }
  } else if(isYes && w){
    sameInSet(w.w, words.length).forEach(x => { delete state.no[x]; state.yes[x] = 1; if(state.done < x) state.done = x; });
    /* 汇总档回炉也只记在汇总这一档，不动各档原始标记 */
  }
  REV.idx++;
  try{ if(mode === 'base') filBuild(); }catch(e){}   /* 标完重算本档会/不会，顶部数字当场变 */
  try{ refreshSumLabel(); }catch(e){}
  if(REV.idx >= REV.list.length){
    const wasCheck = !!REV.check, drop = REV.drop || 0, total = REV.list.length;
    const left = totalNo();
    const qs = QUIZ ? ('：对 ' + QUIZ.right + ' · 错 ' + QUIZ.wrong) : '';
    state.i = REV.origI; REV = null;
    QUIZ = null; try{ quizReset(); }catch(e){}
    save(); render();
    if(wasCheck){
      toast('复查完成：' + total + ' 个词里 ' + drop + ' 个退回错词' + (drop ? '，去「不会」那一栏就能看到' : '，说明这些词是真记住了 ✅'));
      return;
    }
    toast((left ? ('回炉完成' + qs + '，还剩 ' + left + ' 个不会') : ('回炉完成' + qs + '，不会清单已清空 🎉')));
    return;
  }
  state.i = REV.list[REV.idx] - 1;
  save(); render();
}

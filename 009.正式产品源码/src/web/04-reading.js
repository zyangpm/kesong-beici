/* ===== 04-reading · Passage1 / Passage2 阅读（整篇对照 / 句子练 / 生词 / 记录） =====
   对应原 app.html 第 2632-3494 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* =====================================================================
   v69 新增：翻译预测模块
   【这是什么】把《老师预测翻译》那本 PDF 做成可以背的模块：
     · 整篇对照：中文原文 + 英文参考译文 + 重点短语 + 语法考点 + 生词
     · 句子练：一句一句来，先看中文想英文（或反过来），点开答案再自评
     · 词块卡：家宴/微短剧/国潮/北京中轴线/数字技术 这几个话题的高频词块
   【为什么单独一套】单词卡那套（render/advance/mark）是按"一个词"设计的，
   翻译是"一段文章"，硬塞进去会互相打架。所以这里用完全独立的一块页面 + 独立存档，
   切到别的模块时自动收起来，不影响原来的背词进度。
   ===================================================================== */
const PD_KEY = 'cet4-lxypred-v1';   /* 翻译模块自己的存档，和单词进度不混 */
let PD = {v:'article', t:0, i:0, c:0, dir:0, m:{}, rev:0,
  w:{}, wi:0, wrev:0, wf:0, tg:-1};  /* v=视图 t=第几篇 i=第几句 dir=中英方向 rev=答案是否已显示 m=句子评分
                                w=生词评分 wi=生词第几个 wrev=生词释义是否展开 wf=生词筛选(0全部/1未掌握) tg=生词篇目筛选(-1全部) */
let pdLoaded = false;   /* v115：标记存档是否已从本机读进来；没读过就禁止写空覆盖旧记录 */

/* 存档读进来（异常就当新开） */
function pdLoad(){
  try{
    const raw = localStorage.getItem(PD_KEY);
    if(raw){
      const o = JSON.parse(raw);
      if(o && typeof o === 'object'){
        PD.v = (o.v === 'sent' || o.v === 'rec' || o.v === 'word') ? o.v : 'article';   /* 认这四个视图，其它一律回整篇 */
        PD.t = o.t | 0; PD.i = o.i | 0; PD.c = o.c | 0;
        PD.dir = o.dir ? 1 : 0; PD.m = o.m || {};
        PD.w = o.w || {}; PD.wi = o.wi | 0; PD.wrev = o.wrev ? 1 : 0; PD.wf = o.wf ? 1 : 0;
        PD.tg = (o.tg === undefined || o.tg === null) ? -1 : o.tg;
      }
    }
  }catch(e){}
  pdLoaded = true;   /* 已确认过本机存档状态，之后的保存才允许落盘 */
  PD._enter = 1;   /* v111：标记刚进模块，生词本首屏校正到下一个未评词 */
}
/* 存档写回去（每次动一下都存，关掉浏览器也不丢）；没读存档前不写，避免空对象覆盖旧进度。
   v117：再加一层防呆——内存里一条评分都没有、而本地已有评分时，不用空态覆盖；主动清空走 pdPersist(true)。 */
function pdPersist(force){
  if(!pdLoaded) return;
  if(!force){
    try{
      const raw = localStorage.getItem(PD_KEY);
      if(raw){
        const old = JSON.parse(raw);
        const oldDone = Object.keys(old.m || {}).length + Object.keys(old.w || {}).length;
        const newDone = Object.keys(PD.m || {}).length + Object.keys(PD.w || {}).length;
        if(newDone === 0 && oldDone > 0) return;   /* 空内存别冲掉本地已有评分 */
      }
    }catch(e){}
  }
  try{ localStorage.setItem(PD_KEY, JSON.stringify(PD)); }catch(e){}
  try{ cloudPushLater(); }catch(e){}   /* 落盘后尽快推上云端，不只存本机 */
}
function pdSave(){ pdPersist(false); }
function pdData(){
  const d = SETS.lxypred && SETS.lxypred.data;
  return d || {topics:[], chunks:[]};
}
function pdTopics(){ return pdData().topics || []; }
function pdChunks(){ return pdData().chunks || []; }
/* 全部句子拉平成一条线，句子练就是按这条线一句一句走 */
function pdSentLine(){
  const out = [];
  pdTopics().forEach(function(tp, ti){
    (tp.sents || []).forEach(function(sn, si){ out.push({ti:ti, si:si, zh:sn.zh, en:sn.en, tp:tp}); });
  });
  return out;
}
/* 三档评分统计：0 不会 / 1 模糊 / 2 会 */
function pdStat(){
  const m = PD.m || {}; let no = 0, mid = 0, yes = 0;
  Object.keys(m).forEach(function(k){ const v = m[k]; if(v === 0) no++; else if(v === 1) mid++; else if(v === 2) yes++; });
  return {no:no, mid:mid, yes:yes, done:no+mid+yes};
}
/* 评分按钮的公共 HTML（句子练、词块卡都用这一套） */
function pdActHTML(kind){
  return '<div class="pdact">'
    + '<button class="no" data-pdv="0">不会</button>'
    + '<button class="mid" data-pdv="1">模糊</button>'
    + '<button class="yes" data-pdv="2">会</button></div>';
}
/* 进模块时调用：恢复存档 + 画出来 */
function pdEnter(){
  pdLoad();
  if(!pdTopics().length){ $('pdBody').innerHTML = '<div class="pdcard"><div class="pdnote">数据没载入成功，返回再进一次试试。</div></div>'; return; }
  if(PD.t >= pdTopics().length) PD.t = 0;
  /* 存档里的句子序号如果超出这一篇的句数（比如以后改了句子数），收回到这一篇最后一句 */
  try{
    const tp = pdTopics()[PD.t];
    if(tp && PD.i >= (tp.sents || []).length) PD.i = Math.max(0, (tp.sents || []).length - 1);
    if(PD.i < 0) PD.i = 0;
  }catch(e){}
  pdShow();
}
/* 切走时调用：把页面收起来（数据留着不重下） */
function pdLeave(){
  document.body.classList.remove('pred');
  document.body.classList.remove('mat');
  pdSave();
}
/* v100 议论文作文模板：自己的小视图，不碰单词进度、不碰翻译存档 */
let ESS = {ev:'paras'};
/* v106/v109：模板英文句子包成可点词；模板标橙只认当前模块自己的生词本（议论文 TPL_ESS / 应用文 TPL_APP），不继承背词/翻译的全局标注，避免还没点就显示橙色 */
function tplWrap(text){
  if(!text) return '';
  const S = (mode === 'essay' || mode === 'applet') ? tplSet(mode) : null;
  return String(text).replace(/([A-Za-z][A-Za-z\u2019'\-]*)/g, function(w){
    const lw = w.toLowerCase().replace(/[\u2019']/g, '');
    return '<span class="wclick' + (S && S.has(lw) ? ' mk' : '') + '" data-w="' + w.replace(/"/g,'') + '">' + w + '</span>';
  });
}
function essayData(){ return SETS.essay && SETS.essay.data; }
function essayEnter(){
  const d = essayData();
  if(!d || !d.paras){ $('essayBody').innerHTML = '<div class="pdcard"><div class="pdnote">数据没载入成功，返回再进一次试试。</div></div>'; return; }
  essayShow();
}
function essayShow(){
  const d = essayData(); if(!d) return;
  const esc = pdEsc;
  let html = '<div class="eswrap">';
  if(ESS.ev === 'paras'){
    if(d.intro) html += '<div class="pdnote" style="margin:0 0 12px">'+esc(d.intro)+'</div>';
    d.paras.forEach(function(p){
      html += '<div class="espara"><h3>'+esc(p.head)+'</h3>';
      p.sent.forEach(function(s){
        html += '<div class="essent"><div class="esen">'+tplWrap(s.en)+'</div><div class="eszh">'+esc(s.zh)+'</div></div>';
      });
      html += '</div>';
    });
  }else if(ESS.ev === 'mine'){
    /* v109：只汇总议论文里点过的词，与应用文生词本分开 */
    html += tplMineHtml(TPL_ESS, esc, '在模板范文里点一下单词，就会自动收进这里。');
  }else{
    d.blanks.forEach(function(b){
      html += '<div class="esblank"><h4><span class="no">'+esc(b.no)+'</span>'+esc(b.title)+'</h4>'
        + '<div class="esb-src">'+tplWrap(b.src)+'</div>'
        + '<div class="esb-fn">'+esc(b.fn)+'</div>'
        + '<ul class="esb-opts">'+b.opts.map(function(o){ return '<li>'+tplWrap(o)+'</li>'; }).join('')+'</ul>'
        + '<div class="esb-ex">例：'+tplWrap(b.ex)+'</div>'
        + '<div class="esb-tip">△ '+esc(b.tip)+'</div></div>';
    });
  }
  html += '</div>';
  $('essayBody').innerHTML = html;
  $('essayTabs').querySelectorAll('.pdt').forEach(function(b){ b.classList.toggle('on', b.dataset.ev === ESS.ev); });
}
/* v109：模板生词汇总卡片（议论文/应用文共用样式），S 为对应模块的 Set */
function tplMineHtml(S, esc, emptyHint){
  const keys = Array.from(S).sort();
  if(!keys.length) return '<div class="pdcard"><div class="pdnote">'+esc(emptyHint)+'</div></div>';
  return keys.map(function(key){
    const d = wordDefOf(key);
    const cn = (d && d.tr && d.tr.length) ? d.tr.map(function(t){ return (t.pos ? t.pos + ' ' : '') + (t.cn || ''); }).join('；') : '暂无释义';
    const ph = (d && d.ph) ? d.ph : '';
    return '<div class="apm-item"><div class="apm-l"><div class="apm-en">'+esc(key)+(ph ? ' <span class="apm-ph">'+esc(ph)+'</span>' : '')+'</div><div class="apm-cn">'+esc(cn)+'</div></div><button class="apm-x" data-w="'+esc(key)+'">移除</button></div>';
  }).join('');
}
function essayBind(){
  $('essayTabs').querySelectorAll('.pdt').forEach(function(b){
    b.onclick = function(){ ESS.ev = b.dataset.ev; essayShow(); };
  });
  /* v109：议论文「我的生词」移除委托 */
  $('essayBody').onclick = function(e){
    const mx = e.target.closest('.apm-x');
    if(mx){
      const k = String(mx.dataset.w || '').toLowerCase();
      TPL_ESS.delete(k); tplMarkSave(); essayShow();
    }
  };
}
/* v100 应用文模板：独立静态视图，不碰单词/翻译/议论文进度 */
let APP = {av:'cores', cv:'flip'};
function appletData(){ return SETS.applet && SETS.applet.data; }
function appletEnter(){
  const d = appletData();
  if(!d || !d.cores){ $('appletBody').innerHTML = '<div class="pdcard"><div class="pdnote">数据没载入成功，返回再进一次试试。</div></div>'; return; }
  appletShow();
}
function appletShow(){
  const d = appletData(); if(!d) return;
  const esc = pdEsc;
  let html = '<div class="apwrap">';
  if(APP.av === 'cores'){
    if(d.intro) html += '<div class="pdnote" style="margin:0 0 12px">'+esc(d.intro)+'</div>';
    html += '<div class="apcv">'
      + '<button class="chip'+(APP.cv==='flip'?' on':'')+'" data-cv="flip">闪卡</button>'
      + '<button class="chip'+(APP.cv==='list'?' on':'')+'" data-cv="list">逐句对照</button></div>';
    d.cores.forEach(function(c){
      html += '<div class="apcard"><h3><span class="apcore">'+esc(c.key)+'</span>'+esc(c.name)+'</h3>'
        + '<div class="apcure">'+esc(c.cure)+'</div>';
      if(c.lines && c.lines.length){
        c.lines.forEach(function(ln){
          if(APP.cv === 'flip'){
            html += '<div class="apflip"><div class="apf-zh">'+esc(ln.zh)+'</div>'
              + '<div class="apf-en">'+tplWrap(ln.en)+'</div>'
              + '<div class="apf-hint">点击显示英文</div></div>';
          }else{
            html += '<div class="apline"><div class="apen2">'+tplWrap(ln.en)+'</div><div class="apzh2">'+esc(ln.zh)+'</div></div>';
          }
        });
      }else{
        html += '<div class="apen">'+tplWrap(c.en)+'</div><div class="apzh">'+esc(c.zh)+'</div>';
      }
      html += '</div>';
    });
  }else if(APP.av === 'forms'){
    d.forms.forEach(function(f){
      html += '<div class="apcard"><h3><span class="apcore">'+esc(f.no)+'</span>'+esc(f.name)+'</h3>'
        + '<div class="appick">'+esc(f.pick)+'</div>'
        + '<div class="apzh">'+esc(f.zh)+'</div>'
        + '<div class="apen">'+tplWrap(f.en)+'</div>'
        + '<div class="apsign">'+tplWrap(f.sign)+'</div></div>';
    });
  }else if(APP.av === 'mine'){
    /* v109：只汇总应用文里点过的词，按字母排序；释义沿用本地词库，查不到标暂无释义 */
    html += tplMineHtml(TPL_APP, esc, '还没有收藏生词。在三核主体或六大文体里点一下单词，就会自动收进这里。');
  }else{
    d.lookup.forEach(function(l){
      html += '<div class="aplookup"><div class="lr"><div class="lt">'+esc(l.task)+'</div>'
        + '<div class="lp">'+esc(l.pick)+'</div><div class="lf">'+esc(l.fill)+'</div></div></div>';
    });
    d.rules.forEach(function(r){ html += '<div class="aprule">'+esc(r)+'</div>'; });
  }
  html += '</div>';
  $('appletBody').innerHTML = html;
  $('appletTabs').querySelectorAll('.pdt').forEach(function(b){ b.classList.toggle('on', b.dataset.av === APP.av); });
}
function appletBind(){
  $('appletTabs').querySelectorAll('.pdt').forEach(function(b){
    b.onclick = function(){ APP.av = b.dataset.av; appletShow(); };
  });
  /* 委托：闪卡翻面 + 闪卡/对照切换（容器不随重绘更换，委托一次即可） */
  $('appletBody').onclick = function(e){
    const cvBtn = e.target.closest('[data-cv]');
    if(cvBtn){ APP.cv = cvBtn.dataset.cv; appletShow(); return; }
    const mx = e.target.closest('.apm-x');
    if(mx){
      const k = String(mx.dataset.w || '').toLowerCase();
      TPL_APP.delete(k); tplMarkSave(); appletShow(); return;
    }
    const fl = e.target.closest('.apflip');
    if(fl){ fl.classList.toggle('open'); }
  };
}
/* 顶部「第几 / 共几」和三个页签的高亮 */
function pdHead(){
  const tabs = {article:'article', sent:'sent', chunk:'chunk'};
  $('pdTabs').querySelectorAll('.pdt').forEach(function(b){ b.classList.toggle('on', b.dataset.v === PD.v); });
  pdTabBadge();
  try{
    $('pdPrev').style.visibility = (PD.v === 'rec') ? 'hidden' : '';
    $('pdNext').style.visibility = (PD.v === 'rec') ? 'hidden' : '';
  }catch(e){}
  if(PD.v === 'article'){
    $('pdPos').innerHTML = '<b>' + (PD.t + 1) + '</b> / ' + pdTopics().length;
  }else if(PD.v === 'word'){
    const arr = pdWordArr();
    $('pdPos').innerHTML = '<b>' + (arr.length ? (Math.min(PD.wi, arr.length - 1) + 1) : 0) + '</b> / ' + arr.length;
  }else if(PD.v === 'rec'){
    if(PD.rk === 'w'){
      const wa = pdWordAll();
      let d = 0; wa.forEach(function(x){ if(PD.w[x] === 0 || PD.w[x] === 1 || PD.w[x] === 2) d++; });
      $('pdPos').innerHTML = '已评 <b>' + d + '</b> / ' + wa.length;
    }else{
      const st = pdStat(), tt = pdSentLine().length;
      $('pdPos').innerHTML = '已练 <b>' + st.done + '</b> / ' + tt;
    }
  }else if(PD.v === 'sent'){
    const line = pdSentLine();
    let idx = 0; for(let k = 0; k < line.length; k++){ if(line[k].ti === PD.t){ idx = k + PD.i; break; } }
    if(idx >= line.length) idx = 0;
    $('pdPos').innerHTML = '<b>' + (idx + 1) + '</b> / ' + line.length;
  }
}
/* 总入口：按当前视图画内容 */
function pdShow(){
  pdHead();
  if(PD.v === 'article') pdArticle();
  else if(PD.v === 'rec') pdRec();
  else if(PD.v === 'word') pdWordView();
  else pdSent();
  pdSave();
}
/* 页面一滚，就把「点词释义」的小卡片收掉：它是 fixed 定位，不跟着内容滚动，留着会飘在错位的地方 */
(function(){
  const bd = document.getElementById('pdBody');
  if(!bd) return;
  bd.addEventListener('scroll', function(){
    try{
      const pop = document.getElementById('wpop');
      if(pop) pop.classList.remove('on');
    }catch(e){}
  }, {passive:true});
})();
/* ---------- 视图一：整篇对照 ---------- */
function pdArticle(){
  const tp = pdTopics()[PD.t]; if(!tp) return;
  /* 按句号切段。注意：这里不能用 lookbehind 正则（iOS 16.4 以前的 Safari 不认，
     整个脚本会解析失败、页面白屏），所以用 match 取「非句号+句号」的片段 */
  const zhParts = String(tp.zh || '').match(/[^。！？]+[。！？]?/g) || [];
  const zh = zhParts.map(function(x){ return '<p>' + pdEsc(x) + '</p>'; }).join('');
  /* v72：英文译文里每个词都包成可点的（点一下标橙、再点一下看中文），和单词卡里同一套 */
  const en = (tp.sents || []).map(function(s){ return '<p>' + pdClickable(s.en) + '</p>'; }).join('');
  let ph = '';
  if((tp.phrases || []).length){
    ph = '<div class="pdsec"><h4>重点短语（' + tp.phrases.length + '）</h4><div class="phlist">'
      + tp.phrases.map(function(x){ return '<div class="phrow"><span class="cn">' + pdEsc(x.cn) + '</span><span class="en">' + pdEsc(x.en) + '</span></div>'; }).join('')
      + '</div></div>';
  }
  let gr = '';
  if((tp.grammar || []).length){
    gr = '<div class="pdsec"><h4>语法考点</h4><ul class="glist">'
      + tp.grammar.map(function(x){ return '<li>' + pdEsc(x) + '</li>'; }).join('') + '</ul></div>';
  }
  let vo = '';
  if((tp.vocabs || []).length){
    vo = '<div class="pdsec"><h4>生词</h4><div class="pdvoc">'
      + tp.vocabs.map(function(v){ return '<span>' + pdEsc(v.w) + ' ' + pdEsc(v.cn) + '</span>'; }).join('') + '</div></div>';
  }
  $('pdBody').innerHTML = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">' + pdEsc(tp.src) + '</span><span class="tg">' + pdEsc(tp.no) + '</span><span class="tg">' + pdEsc(tp.tag || '') + '</span>'
    + '<span>' + (tp.sents || []).length + ' 句</span></div>'
    + '<h3 class="pdh1">' + pdEsc(tp.title) + '</h3>'
    + '<div class="pdzh">' + zh + '</div>'
    + '<div class="pden' + (PD.rev ? ' on' : '') + '" id="pdEn">' + en + '</div>'
    + '<div class="pdbtn"><button class="pdb main" id="pdRev">' + (PD.rev ? '收起译文' : '看英文译文') + '</button>'
    + '<button class="pdb" id="pdPractice">拿这篇练句子</button></div>'
    + ph + gr + vo
    + '</div>';
  $('pdRev').onclick = function(){ PD.rev = PD.rev ? 0 : 1; pdShow(); };
  $('pdPractice').onclick = function(){ PD.v = 'sent'; PD.i = 0; PD.rev = 0; pdShow(); };
  $('pdBody').scrollTop = 0;
}
/* ---------- 视图二：句子练 ---------- */
function pdSent(){
  const line = pdSentLine(); if(!line.length) return;
  let idx = 0; for(let k = 0; k < line.length; k++){ if(line[k].ti === PD.t){ idx = k + PD.i; break; } }
  if(idx >= line.length) idx = 0;
  const item = line[idx];
  PD.t = item.ti; PD.i = item.si;
  const key = 's' + PD.t + '-' + PD.i;
  const has = PD.m[key] !== undefined;
  const q = PD.dir ? pdClickable(item.en) : pdEsc(item.zh);
  const a = PD.dir ? pdEsc(item.zh) : pdClickable(item.en);
  const st = pdStat();
  const pct = line.length ? Math.round(st.done / line.length * 100) : 0;
  $('pdBody').innerHTML = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">' + pdEsc(item.tp.src) + '</span><span class="tg">' + pdEsc(item.tp.title) + '</span>'
    + '<span>第 ' + (idx + 1) + ' / ' + line.length + ' 句</span></div>'
    + '<div class="pdchunk"><button id="pdDir" class="on">' + (PD.dir ? '英 → 中' : '中 → 英') + '</button>'
    + '<button id="pdJumpArt">回到整篇</button></div>'
    + '<div class="pdq' + (PD.dir ? ' en' : '') + '">' + q + '</div>'
    + '<div class="pda' + (PD.rev ? ' on' : '') + '">' + a + '</div>'
    + (PD.rev ? '' : '<div class="pdbtn"><button class="pdb main" id="pdRev">显示答案（空格）</button></div>')
    + (PD.rev ? pdActHTML() : '')
    + '<div class="pdprog"><i style="width:' + pct + '%"></i></div>'
    + '<div class="pdtip">练过 ' + st.done + ' 句：会 ' + st.yes + ' · 模糊 ' + st.mid + ' · 不会 ' + st.no + (has ? '（这句之前评过：' + ['不会','模糊','会'][PD.m[key]] + '）' : '') + '</div>'
    + '</div>';
  $('pdDir').onclick = function(){ PD.dir = PD.dir ? 0 : 1; PD.rev = 0; pdShow(); };
  $('pdJumpArt').onclick = function(){ PD.v = 'article'; PD.rev = 0; pdShow(); };
  const rb = $('pdRev'); if(rb) rb.onclick = function(){ PD.rev = 1; pdShow(); };
  $('pdBody').querySelectorAll('.pdact button').forEach(function(b){
    b.onclick = function(){ PD.m[key] = +b.dataset.pdv; PD.rev = 0; pdNextSent(1); };
  });
  $('pdBody').scrollTop = 0;
}
/* 句子练往下/往上走一句（跨篇自动接上） */
function pdNextSent(step){
  const line = pdSentLine(); if(!line.length) return;
  let idx = 0; for(let k = 0; k < line.length; k++){ if(line[k].ti === PD.t){ idx = k + PD.i; break; } }
  let n = idx + step;
  if(n < 0){ toast('已经是第一句了'); n = 0; }
  if(n >= line.length){ toast('这 ' + pdTopics().length + ' 篇的句子都练完了'); n = line.length - 1; }
  PD.t = line[n].ti; PD.i = line[n].si; PD.rev = 0;
  pdShow();
}

/* 把一段英文按「词」包成可点的小块（点一下标橙、再点一下看中文）
   —— 用的是单词卡那边现成的 wrapSent / MARKS / openWPop，行为完全一致，颜色也一致 */
function pdClickable(txt){
  const t = String(txt == null ? '' : txt);
  if(!t) return '';
  try{ return wrapSent(pdEsc(t).replace(/&amp;/g,'&'), '', false, false); }
  catch(e){ return pdEsc(t); }
}
/* 点译文里的词、但 4500 表里没有时，去「重点短语」里反查：signature → signature dish → 拿手菜 */
function pdPhraseDef(w){
  const lw = String(w || '').toLowerCase();
  if(lw.length < 3) return '';
  const esc = lw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[^a-z])' + esc + '([^a-z]|$)', 'i');
  const hit = [];
  pdTopics().forEach(function(tp){
    (tp.phrases || []).forEach(function(p){
      if(re.test(String(p.en))){
        const line = String(p.en) + ' → ' + String(p.cn);
        if(hit.indexOf(line) < 0) hit.push(line);
      }
    });
  });
  return hit.slice(0, 3).join('；');
}
/* 跳到某一句（记录里点条目用） */
function pdJumpTo(ti, si){
  PD.v = 'sent'; PD.t = ti; PD.i = si; PD.rev = 1; pdShow();
  pdSave();
}
/* ---------- 视图三：记录（会 / 模糊 / 不会 的清单，在这儿找） ---------- */
function pdRec(){
  PD.rk = PD.rk || 's';
  const line = pdSentLine();
  const st = pdStat();
  const tt = line.length;
  const pct = tt ? Math.round(st.done / tt * 100) : 0;
  /* 分段按钮：句子一套、生词一套，各管各的，不混在一屏 */
  const wAll = pdWordAll();
  let wno = 0, wmid = 0, wyes = 0;
  wAll.forEach(function(x){ const v = PD.w[x]; if(v === 0) wno++; else if(v === 1) wmid++; else if(v === 2) wyes++; });
  const seg = '<div class="pdseg">'
    + '<button data-rk="s"' + (PD.rk === 's' ? ' class="on"' : '') + '>句子记录 ' + st.done + '</button>'
    + '<button data-rk="w"' + (PD.rk === 'w' ? ' class="on"' : '') + '>生词记录 ' + (wno + wmid + wyes) + '</button>'
    + '</div>'
    + '<div class="pdbtn"><button class="pdb" id="pdRestore">从本机备份恢复记录</button></div>';
  /* ---------- 分档二：生词 ---------- */
  if(PD.rk === 'w'){
    const wb = {2:[], 1:[], 0:[], rest:[]};
    wAll.forEach(function(x){ const v = PD.w[x]; if(v === 0 || v === 1 || v === 2) wb[v].push(x); else wb.rest.push(x); });
    const done = wno + wmid + wyes;
    if(!wAll.length){
      $('pdBody').innerHTML = '<div class="pdcard">' + seg
        + '<h3 class="pdh1">还没有生词记录</h3>'
        + '<div class="pdnote">去「整篇对照」或「句子练」里把不认识的词点一下（变橙色），它就会进这张单子；再到「生词」里标一下「不会 / 模糊 / 会」，就会汇总到这儿。</div>'
        + '</div>';
      bindRk(); $('pdBody').scrollTop = 0; return;
    }
    function wblock(title, arr, color){
      if(!arr.length) return '';
      const rows = arr.map(function(w){
        const d = (function(){ try{ return wordDefOf(w); }catch(e){ return null; } })();
        const cn = (d && d.tr && d.tr.length) ? d.tr.map(function(t){ return (t.cn || ''); }).join('；') : '暂无释义';
        return '<div class="pdrow" data-w="' + pdEsc(w) + '">'
          + '<span class="dot" style="background:' + color + '"></span>'
          + '<span class="txt"><b>' + pdEsc(w) + '</b> ' + pdEsc(String(cn).slice(0, 18)) + (String(cn).length > 18 ? '…' : '') + '</span></div>';
      }).join('');
      return '<div class="pdsec"><h4>' + title + '（' + arr.length + '）</h4><div class="pdlist">' + rows + '</div></div>';
    }
    $('pdBody').innerHTML = '<div class="pdcard">' + seg
      + '<h3 class="pdh1">生词记录（全部标过 ' + wAll.length + '）</h3>'
      + '<div class="pdsum">'
      + '<span class="s-yes">会 ' + wyes + '</span>'
      + '<span class="s-mid">模糊 ' + wmid + '</span>'
      + '<span class="s-no">不会 ' + wno + '</span>'
      + '<span class="s-rest">没评 ' + wb.rest.length + '</span>'
      + '</div>'
      + '<div class="pdnote">点任意一条，直接回到这个单词、中文已经摊开。</div>'
      + wblock('不会', wb[0], '#b4402a')
      + wblock('模糊', wb[1], '#c99a34')
      + wblock('会', wb[2], '#2f6f68')
      + wblock('还没评', wb.rest, '#b9b2a6')
      + '<div class="pdbtn"><button class="pdb" id="pdWClear">清空生词记录</button></div>'
      + '</div>';
    $('pdBody').querySelectorAll('.pdrow').forEach(function(r){
      r.onclick = function(){ pdWordGoto(r.dataset.w); };
    });
    const wcb = $('pdWClear');
    wcb.onclick = function(){
      if(!wcb.dataset.arm){
        wcb.dataset.arm = '1'; wcb.textContent = '再点一次，确认清空';
        wcb.style.color = '#b4402a'; wcb.style.borderColor = '#f0d0c7';
        clearTimeout(wcb._t);
        wcb._t = setTimeout(function(){
          delete wcb.dataset.arm; wcb.textContent = '清空生词记录';
          wcb.style.color = ''; wcb.style.borderColor = '';
        }, 4000);
        return;
      }
      clearTimeout(wcb._t);
      PD.w = {}; PD.wi = 0; PD.wrev = 0; pdPersist(true); pdShow();
      toast('生词记录已清空（橙色标注还留着）');
    };
    bindRk(); $('pdBody').scrollTop = 0; return;
  }
  /* ---------- 分档一：句子 ---------- */
  if(!st.done){
    $('pdBody').innerHTML = '<div class="pdcard">' + seg
      + '<h3 class="pdh1">还没有句子记录</h3>'
      + '<div class="pdnote">去「句子练」里练几句，标了「不会 / 模糊 / 会」之后就会出现在这里。<br>'
      + '这里只记整句你会不会翻；单词的会 / 不会在上面「生词记录」那一档。</div>'
      + '</div>';
    bindRk();
    return;
  }
  /* 把评过分的句子按篇归拢，方便一条条回看 */
  const buckets = {2:[], 1:[], 0:[]};
  line.forEach(function(it, k){
    const v = PD.m['s' + it.ti + '-' + it.si];
    if(v === 0 || v === 1 || v === 2) buckets[v].push({it:it, k:k});
  });
  function block(tag, title, arr, color){
    if(!arr.length) return '';
    const rows = arr.map(function(o){
      const zh = String(o.it.zh || '').slice(0, 26);
      return '<div class="pdrow" data-t="' + o.it.ti + '" data-s="' + o.it.si + '">'
        + '<span class="dot" style="background:' + color + '"></span>'
        + '<span class="txt">' + pdEsc(zh) + (String(o.it.zh).length > 26 ? '…' : '') + '</span>'
        + '<span class="sub">' + pdEsc(o.it.tp.no + ' ' + o.it.tp.title) + '</span></div>';
    }).join('');
    return '<div class="pdsec"><h4>' + title + '（' + arr.length + '）</h4><div class="pdlist">' + rows + '</div></div>';
  }
  $('pdBody').innerHTML = '<div class="pdcard">' + seg
    + '<h3 class="pdh1">句子记录</h3>'
    + '<div class="pdsum">'
    + '<span class="s-yes">会 ' + st.yes + '</span>'
    + '<span class="s-mid">模糊 ' + st.mid + '</span>'
    + '<span class="s-no">不会 ' + st.no + '</span>'
    + '<span class="s-rest">未练 ' + (tt - st.done) + '</span>'
    + '</div>'
    + '<div class="pdprog"><i style="width:' + pct + '%"></i></div>'
    + '<div class="pdnote">点任意一条，直接跳到那句话、并且答案已经翻开。</div>'
    + block(0, '不会', buckets[0], '#b4402a')
    + block(1, '模糊', buckets[1], '#c99a34')
    + block(2, '会', buckets[2], '#2f6f68')
    + '<div class="pdbtn"><button class="pdb" id="pdClear">清空句子记录</button></div>'
    + '</div>';
  $('pdBody').querySelectorAll('.pdrow').forEach(function(r){
    r.onclick = function(){ pdJumpTo(+r.dataset.t, +r.dataset.s); };
  });
  /* 清空记录：不用 confirm（App 里有时弹不出来），改成「点一下变红、再点一下才真清」 */
  const cb = $('pdClear');
  cb.onclick = function(){
    if(!cb.dataset.arm){
      cb.dataset.arm = '1';
      cb.textContent = '再点一次，确认清空';
      cb.style.color = '#b4402a';
      cb.style.borderColor = '#f0d0c7';
      clearTimeout(cb._t);
      cb._t = setTimeout(function(){
        delete cb.dataset.arm;
        cb.textContent = '清空句子记录';
        cb.style.color = ''; cb.style.borderColor = '';
      }, 4000);
      return;
    }
    clearTimeout(cb._t);
    PD.m = {}; pdPersist(true); pdShow();
    toast('句子记录已清空');
  };
  bindRk();
  $('pdBody').scrollTop = 0;
}


/* =====================================================================
   v76 新增：生词本
   【这是什么】你在文章/句子里点成橙色的词，会自动进这张单子，可以脱离文章直接背。
     一次一个词：点一下看中文，然后标「不会 / 模糊 / 会」，标完自动下一个。
     只列「这 16 篇译文里真的出现过」的词，别的词库标的词不混进来。
   ===================================================================== */
/* 「生词」页签上挂当前数量，标注一个立刻变，不用切页签就知道进去了 */
function pdTabBadge(){
  const btn = document.querySelector('#pdTabs .pdt[data-v="word"]');
  if(!btn) return;
  let n = 0;
  try{ n = pdWordAll().length; }catch(e){ n = 0; }
  btn.innerHTML = '生词' + (n ? '<i class="pdtc">' + n + '</i>' : '');
}
/* 刚标完一个词：数字立刻刷新 + 告诉你这个词进没进本子 */
function pdMarkRefresh(raw){
  pdTabBadge();
  let inBook = false;
  try{ inBook = !!pdWhere(raw); }catch(e){}
  if(inBook){
    const n = pdWordAll().length;
    toast('已进生词本 · 共 ' + n + ' 个');
    if(PD.v === 'word') pdShow();     /* 正好停在生词本上就当场重画 */
  }else{
    toast('「' + raw + '」没在这 16 篇译文里，不进生词本');
  }
}
/* 这个词出现在哪句/哪篇（v78：改成一次建好的索引，标了新词立刻就能查到）
   索引收三种文本：逐句英文、重点短语英文、整篇英文。查的时候先精确，再试动词/名词变形。 */
let _txtIdx = null, _txtSig = '';
function pdTextIdx(){
  const tps = pdTopics();
  const sig = tps.length + '|' + tps.map(function(t){ return (t.sents || []).length + ',' + String(t.en || '').length + ',' + (t.phrases || []).length; }).join('/');
  if(_txtIdx && _txtSig === sig) return _txtIdx;
  const mp = new Map();
  function addTxt(txt, tp, ti, si){
    const norm = String(txt || '').toLowerCase().replace(/[\u2019']/g, '');
    const toks = norm.match(/[a-z][a-z\-]*/g) || [];
    toks.forEach(function(tk){
      const hit = { no: tp.no, title: tp.title, ti: ti, si: si };
      if(!mp.has(tk)) mp.set(tk, hit);
      const flat = tk.replace(/-/g, '');
      if(flat && !mp.has(flat)) mp.set(flat, hit);
    });
  }
  tps.forEach(function(tp, a){
    (tp.sents || []).forEach(function(it, b){ addTxt(it.en, tp, a, b); });
    (tp.phrases || []).forEach(function(ph){ addTxt(ph.en, tp, a, -1); });
    addTxt(tp.en, tp, a, -1);
  });
  _txtIdx = mp; _txtSig = sig;
  return mp;
}
function pdWhereHit(w){
  const k0 = String(w || '').toLowerCase().replace(/[\u2019'\-]/g, '').replace(/[^a-z]/g, '');
  if(k0.length < 2) return null;
  const mp = pdTextIdx();
  let h = mp.get(k0);
  if(!h){
    const cands = (function(){ try{ return deriveCands(k0) || []; }catch(e){ return []; } })();
    for(let i = 0; i < cands.length; i++){
      const c = String(cands[i]).toLowerCase().replace(/[^a-z]/g, '');
      const g = c && mp.get(c);
      if(g){ h = g; break; }
    }
  }
  return h || null;
}
function pdWhere(w){
  const one = pdWhereHit(w);
  return one ? one.no + ' ' + one.title : '';
}
/* 生词清单：被标注 + 出现在这 16 篇里；没评过的排前面，评过「会」的沉底 */
function pdWordArr(){
  const raw = [];
  try{ MARKS.forEach(function(k){ raw.push(String(k)); }); }catch(e){}
  let arr = raw.filter(function(w){ return w && w.length >= 2 && pdWhere(w); });
  /* 按篇目筛选：tg=-1 全部，否则只留选中那篇出现的词 */
  if(PD.tg >= 0){
    arr = arr.filter(function(w){ const h = pdWhereHit(w); return h && h.ti === PD.tg; });
  }
  if(PD.wf) arr = arr.filter(function(w){ return PD.w[w] !== 2; });   /* 只看没掌握的 */
  /* 不排序：按你点词的先后顺序走，评完一个接下一个，不会跳词 */
  return arr;
}
/* 生词视图 */
function pdWordView(){
  const arr = pdWordArr();
  const total = (function(){ try{ let c = 0; MARKS.forEach(function(k){ if(k && String(k).length >= 2 && pdWhere(k)) c++; }); return c; }catch(e){ return 0; } })();
  if(!arr.length){
    $('pdBody').innerHTML = '<div class="pdcard">'
      + '<h3 class="pdh1">' + (total ? '这一档都掌握了' : '生词本还是空的') + '</h3>'
      + '<div class="pdnote">' + (total
          ? '点上面的「全部」可以把标过的词再看一遍。'
          : '去「整篇对照」或「句子练」里，把不认识的词点一下（变橙色），它就会自动进这张单子，之后就能在这儿脱离文章直接背。')
      + '</div>'
      + '<div class="pdchunk"><button data-wf="0"' + (PD.wf ? '' : ' class="on"') + '>全部</button>'
      + '<button data-wf="1"' + (PD.wf ? ' class="on"' : '') + '>只看没掌握</button></div>'
      + pdTopicSelHTML()
      + '</div>';
    bindWf(); bindTg();
    return;
  }
  if(PD.wi >= arr.length) PD.wi = 0;
  /* v111：刚进生词本时，若当前词已评过且名单里还有未评词，自动接着下一个未评的，避免卡在已评的第一个词上；手动翻页复习已评词不触发 */
  if(PD._enter && PD.w[arr[PD.wi]] !== undefined){
    let next = -1;
    for(let k = 0; k < arr.length; k++){ const i = (PD.wi + k) % arr.length; if(PD.w[arr[i]] === undefined){ next = i; break; } }
    if(next >= 0) PD.wi = next;
  }
  PD._enter = 0;
  const w = arr[PD.wi];
  const d = (function(){ try{ return wordDefOf(w); }catch(e){ return null; } })();
  const noDef = !(d && d.tr && d.tr.length);   /* v113：本地词表查不到，需要走 AI 补释义 */
  const cn = noDef ? '这个词还没有现成释义' : d.tr.map(function(t){ return (t.pos ? t.pos + ' ' : '') + (t.cn || ''); }).join('；');
  const ph = (d && d.ph) ? d.ph : '';
  const where = pdWhere(w);
  const hitInfo = (function(){ try{ return pdWhereHit(w); }catch(e){ return null; } })();
  const ctx = hitInfo ? String(pdTopics()[hitInfo.ti].sents[hitInfo.si].en || '') : '';
  const has = PD.w[w] !== undefined;
  const missN = (function(){
    let c = 0;
    try{ MARKS.forEach(function(k){ const w = String(k); if(w.length >= 2 && !pdWhere(w)) c++; }); }catch(e){}
    return c;
  })();
  const stat = (function(){
    let no = 0, mid = 0, yes = 0;
    arr.forEach(function(x){ const v = PD.w[x]; if(v === 0) no++; else if(v === 1) mid++; else if(v === 2) yes++; });
    return {no:no, mid:mid, yes:yes};
  })();
  $('pdBody').innerHTML = '<div class="pdcard">'
    + '<div class="pdmeta"><span class="tg src">生词本</span><span class="tg">' + arr.length + ' 个</span>'
    + (where ? '<span>出自 ' + pdEsc(where) + '</span>' : '') + '</div>'
    + '<div class="pdchunk"><button data-wf="0"' + (PD.wf ? '' : ' class="on"') + '>全部</button>'
    + '<button data-wf="1"' + (PD.wf ? ' class="on"' : '') + '>只看没掌握</button></div>'
    + pdTopicSelHTML()
    + (missN ? '<div class="pdmiss">另有 ' + missN + ' 个标过的词没在这 16 篇译文里出现，没收进来</div>' : '')
    + '<div class="pdword" id="pdWordMain">' + pdEsc(w) + '</div>'
    + (ph ? '<div class="pdphon">/' + pdEsc(ph.replace(/^\/|\/$/g,'')) + '/</div>' : '')
    + (ctx ? '<div class="pdctx">' + pdEsc(ctx) + '</div>' : '')
    + '<div class="pda' + (PD.wrev ? ' on' : '') + '">' + pdEsc(cn) + '</div>'
    + (noDef && PD.wrev ? '<div class="pdbtn"><button class="pdb main" id="pdAiDef">AI 查这个词</button></div>' : '')
    + (PD.wrev ? '' : '<div class="pdbtn"><button class="pdb main" id="pdWRev">看中文（空格）</button></div>')
    + (PD.wrev ? pdActHTML() : '')
    + (where ? '<div class="pdbtn"><button class="pdb" id="pdWGo">回到这句原文</button></div>' : '')
    + '<div class="pdtip">不会 ' + stat.no + ' · 模糊 ' + stat.mid + ' · 会 ' + stat.yes + (has ? '（这个词之前标过：' + ['不会','模糊','会'][PD.w[w]] + '）' : '') + '</div>'
    + '</div>';
  $('pdWordMain').onclick = function(){ if(!PD.wrev){ PD.wrev = 1; pdShow(); } };
  const gb = $('pdWGo');
  if(gb) gb.onclick = function(){
    const h = pdWhereHit(w);
    if(!h) return;
    pdJumpTo(h.ti, h.si >= 0 ? h.si : 0);   /* 直接跳到那句，中英对照已经展开 */
  };
  const rb = $('pdWRev'); if(rb) rb.onclick = function(){ PD.wrev = 1; pdShow(); };
  const ab = $('pdAiDef'); if(ab) ab.onclick = function(){ pdAiDef(w, ab); };
  $('pdBody').querySelectorAll('.pdact button').forEach(function(b){
    b.onclick = function(){ pdWordRate(+b.dataset.pdv); };
  });
  bindWf(); bindTg();
  $('pdBody').scrollTop = 0;
}
/* 生词评分：记下来，然后自动跳下一个 */
function pdWordRate(v){
  const arr = pdWordArr();
  if(!arr.length) return;
  const at = Math.min(PD.wi, arr.length - 1);
  const w = arr[at];
  PD.w[w] = v;
  PD.wrev = 0;
  const after = pdWordArr();                 /* 评「会」后若开了筛选，这个词会被移出名单 */
  const idx = after.indexOf(w);
  if(idx >= 0) PD.wi = (idx + 1) % after.length;
  else PD.wi = after.length ? Math.min(at, after.length - 1) : 0;
  pdShow();
}
/* 记录页顶部的「句子记录 / 生词记录」切换 */
function bindRk(){
  $('pdBody').querySelectorAll('[data-rk]').forEach(function(b){
    b.onclick = function(){ PD.rk = b.dataset.rk; pdShow(); };
  });
  const rb = $('pdRestore');
  if(rb) rb.onclick = pdAskRestore;
}
/* v115：记录页内直接从本机 6 份快照选一份恢复（手机端备份按钮在单词卡工具条里看不到，故在此放入口） */
function pdAskRestore(){
  const list = bkList();
  if(!list.length){ toast('本机还没有备份快照'); return; }
  ask('本机有 ' + list.length + ' 份备份，输入编号恢复（1=最近）', function(v){
    const n = parseInt(v, 10);
    if(!n || n < 1 || n > list.length){ toast('编号不对'); return; }
    bkRestore(n - 1);
  });
}
/* 生词全集（不受「只看没掌握」影响，记录页统计要用） */
function pdWordAll(){
  const raw = [];
  try{ MARKS.forEach(function(k){ raw.push(String(k)); }); }catch(e){}
  return raw.filter(function(w){ return w && w.length >= 2 && pdWhere(w); });
}
/* 从记录页点某个生词 → 回生词本定位到它 */
function pdWordGoto(w){
  PD.wf = 0; PD.tg = -1;
  const arr = pdWordArr();
  const i = arr.indexOf(w);
  PD.v = 'word'; PD.wi = i >= 0 ? i : 0; PD.wrev = 1; pdShow();
  pdSave();
}
/* 切进生词本时，自动停到第一个「还没评过」的词上：
   不然刚标的词排在名单后面，每次都还停在上次那个词，看起来像没更新 */
function pdWordFocusNew(){
  const arr = pdWordArr();
  const all = pdWordAll().length;
  const grew = (PD.wmark !== undefined) && (all > PD.wmark);
  PD.wmark = all;
  if(!arr.length){ PD.wi = 0; return; }
  if(!grew){                                /* 没新标词：待在上次那个词 */
    if(PD.wi >= arr.length) PD.wi = 0;
    return;
  }
  /* 有新标词：跳到最后一个还没评过的（刚标的就在名单末尾） */
  for(let i = arr.length - 1; i >= 0; i--){
    if(PD.w[arr[i]] === undefined){ PD.wi = i; PD.wrev = 0; return; }
  }
  if(PD.wi >= arr.length) PD.wi = 0;
}
/* 生词上下翻 */
function pdWordStep(step){
  const arr = pdWordArr();
  if(!arr.length) return;
  const n = arr.length;
  PD.wi = ((PD.wi + step) % n + n) % n;
  PD.wrev = 0;
  pdShow();
}
/* 「全部 / 只看没掌握」两个筛选按钮 */
function bindWf(){
  $('pdBody').querySelectorAll('[data-wf]').forEach(function(b){
    b.onclick = function(){
      PD.wf = +b.dataset.wf;
      PD.wi = 0; PD.wrev = 0;
      pdShow();
    };
  });
}
/* 篇目筛选下拉：全部篇目 + 各篇（括号内标该篇生词数），按篇幅挑单词；
   计数跟随「只看没掌握」开关，和卡片上的数量同一口径，避免两个数打架 */
function pdTopicSelHTML(){
  const tps = pdTopics();
  if(!tps.length) return '';
  let all = pdWordAll();
  if(PD.wf) all = all.filter(function(w){ return PD.w[w] !== 2; });   /* 与卡片「只看没掌握」一致 */
  const cnt = tps.map(function(){ return 0; });
  all.forEach(function(w){ const h = pdWhereHit(w); if(h && h.ti >= 0) cnt[h.ti]++; });
  let opt = '<option value="-1"' + (PD.tg < 0 ? ' selected' : '') + '>全部篇目（' + all.length + '）</option>';
  tps.forEach(function(tp, ti){
    opt += '<option value="' + ti + '"' + (PD.tg === ti ? ' selected' : '') + '>' + pdEsc(tp.no + ' ' + tp.title) + '（' + cnt[ti] + '）</option>';
  });
  return '<div class="pdtg"><select id="pdTgo">' + opt + '</select></div>';
}
function bindTg(){
  const s = $('pdTgo');
  if(!s) return;
  s.onchange = function(){
    PD.tg = +s.value;
    PD.wi = 0; PD.wrev = 0;
    pdSave(); pdShow();
  };
}

/* 防止内容里的尖括号把页面搞坏 */
function pdEsc(x){
  return String(x == null ? '' : x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
/* 翻译模块的键盘：空格=看答案，1/2/3=不会/模糊/会，←/→=上一条/下一条 */
function pdKey(e){
  if(e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if(k === ' ' || e.code === 'Space'){
    e.preventDefault();
    if(PD.v === 'word'){ if(!PD.wrev){ PD.wrev = 1; pdShow(); } return; }
    if(!PD.rev){ PD.rev = 1; pdShow(); }
    return;
  }
  if(PD.v === 'sent' && (k === '1' || k === '2' || k === '3')){
    e.preventDefault();
    PD.m['s' + PD.t + '-' + PD.i] = +k - 1; PD.rev = 0; pdNextSent(1);
    return;
  }
  if(PD.v === 'word' && (k === '1' || k === '2' || k === '3')){
    e.preventDefault();
    pdWordRate(+k - 1);
    return;
  }
  if(k === 'ArrowRight'){
    e.preventDefault();
    if(PD.v === 'rec') return;
    if(PD.v === 'word'){ pdWordStep(1); return; }
    if(PD.v === 'article'){ PD.t = (PD.t + 1) % pdTopics().length; PD.rev = 0; pdShow(); }
    else { pdNextSent(1); }
    return;
  }
  if(k === 'ArrowLeft'){
    e.preventDefault();
    if(PD.v === 'rec') return;
    if(PD.v === 'word'){ pdWordStep(-1); return; }
    if(PD.v === 'article'){ PD.t = (PD.t - 1 + pdTopics().length) % pdTopics().length; PD.rev = 0; pdShow(); }
    else { pdNextSent(-1); }
    return;
  }
}

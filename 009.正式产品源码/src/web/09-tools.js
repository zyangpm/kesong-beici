/* ===== 09-tools · 音色设置 · 清单面板与导出 · 快捷键 · 启动与轮询 =====
   对应原 app.html 第 5674-6548 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* ---- 进度同步：导出 / 导入（手机和电脑之间搬进度） ---- */
const SYNC_KEYS = ['cet4-base-all-v1','cet4-base-hi-v1','cet4-base-mid-v1','cet4-base-ex-v1','cet4-base-seen-v1','cet4-base-noex-v1','cet4-progress-v2','cet4-p1-v4','cet4-p2-v4','cet4-long-v4','cet4-filter-v1','cet4-adds-v1','cet4-defs-v1','cet4-zcache-v1','cet4-mode-v4','cet4-autoread','cet4-voice-en','cet4-voice-zh'];
function syncDump(){
  const o = {__app:'cet4-backci', __ts:new Date().toISOString(), data:{}};
  SYNC_KEYS.forEach(function(k){ try{ const v = localStorage.getItem(k); if(v!=null) o.data[k]=v; }catch(e){} });
  return o;
}
function syncBox(kind){
  const mask = document.createElement('div');
  mask.style.cssText = 'position:fixed;inset:0;background:rgba(15,40,38,.45);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px';
  const box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:14px;width:min(720px,96vw);max-height:86vh;display:flex;flex-direction:column;padding:14px;font-family:inherit;box-shadow:0 18px 44px rgba(0,0,0,.18)';
  const t = document.createElement('div');
  t.style.cssText = 'font-weight:700;color:#0f6a60;margin-bottom:8px;font-size:14px';
  t.textContent = kind === 'export' ? '导出进度：复制这段文本，发到另一台设备粘贴导入' : '导入进度：粘贴另一台设备导出的文本';
  const ta = document.createElement('textarea');
  ta.style.cssText = 'flex:1;min-height:260px;border:1px solid #dbe5e3;border-radius:10px;padding:8px;font-size:12px;line-height:1.5;resize:vertical;font-family:ui-monospace,Consolas,monospace';
  ta.spellcheck = false;
  if(kind === 'export') ta.value = JSON.stringify(syncDump(), null, 0);
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap';
  function btn(label, fn){
    const b = document.createElement('button');
    b.className = 'mini'; b.textContent = label; b.onclick = fn; row.appendChild(b);
  }
  if(kind === 'export'){
    btn('下载 .json', function(){
      try{
        const bl = new Blob([ta.value], {type:'application/json'});
        const a = document.createElement('a');
        a.href = URL.createObjectURL(bl);
        a.download = '四级背词台进度_' + new Date().toISOString().slice(0,10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        toast('已下载，把这个文件传到自己手机上');
      }catch(e){ toast('这台设备不能下载，直接复制文本吧'); }
    });
    btn('复制文本', function(){
      ta.select();
      try{ document.execCommand('copy'); toast('已复制'); }
      catch(e){ try{ navigator.clipboard.writeText(ta.value); toast('已复制'); }catch(e2){ toast('请手动全选复制'); } }
    });
  } else {
    btn('从剪贴板粘贴', function(){
      if(navigator.clipboard && navigator.clipboard.readText){
        navigator.clipboard.readText().then(function(t){ ta.value = t; toast('已粘贴'); })
          .catch(function(){ toast('读不到剪贴板，请手动长按粘贴'); });
      } else toast('请手动长按粘贴');
    });
    btn('确认导入', function(){
      let o = null;
      try{ o = JSON.parse(ta.value.trim()); }catch(e){ toast('这段不是有效的进度数据'); return; }
      const d = (o && o.data) ? o.data : o;
      let n = 0;
      SYNC_KEYS.forEach(function(k){ if(d[k]!=null){ try{ localStorage.setItem(k, d[k]); n++; }catch(e){} } });
      if(!n){ toast('没读到可导入的进度'); return; }
      toast('已导入 ' + n + ' 项，正在重新载入…');
      setTimeout(function(){ location.reload(); }, 600);
    });
  }
  btn('关闭', function(){ mask.remove(); });
  box.appendChild(t); box.appendChild(ta); box.appendChild(row);
  mask.appendChild(box);
  document.body.appendChild(mask);
}
function aiScanAll(){
  if(mode === 'base'){ toast('4500 正序模块没有自定义词'); return; }
  const g = curG();
  const todo = [];
  words.forEach(function(w){
    if(w.g !== g) return;
    if(!w.custom || !w.s) return;
    if((w.tr && w.tr.length) || defGet(w.w)) return;
    if(todo.indexOf(w.w) < 0) todo.push(w.w);
  });
  if(!todo.length){ toast('本篇没有需要 AI 补释义的单词'); return; }
  if(!dsKey()){ needKey(() => aiScanAll()); return; }
  let i = 0, done = 0, bad = 0;
  (function step(){
    if(i >= todo.length){ toast('AI 扫描完成：补了 ' + done + ' 个' + (bad ? '，失败 ' + bad + ' 个' : '')); render(); return; }
    const wd = todo[i++];
    toast('AI 扫描中 ' + i + '/' + todo.length + '：' + wd);
    dsAsk(wd).then(t => {
      const d = cleanDef(t);
      if(d){ defSet(wd, d); done++; } else bad++;
    }).catch(e => {
      bad++;
      if(e.status === 401 || e.status === 403){ i = todo.length; }
    }).then(() => setTimeout(step, 260));
  })();
}
/* ---- 音色设置 ---- */
function selEn(){ try{ return localStorage.getItem('cet4-voice-en') || ''; }catch(e){ return ''; } }
function enVoice(){
  const n = selEn();
  if(n === 'online') return null;                    // 明确选了在线美音
  const hit = VC.en || pickByName(n);
  if(hit) return hit;
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const cand = vs.filter(v => /^en/i.test(v.lang || ''));
  const auto = cand.find(v => /natural|online|neural/i.test(v.name)) || cand[0] || null;
  if(auto) VC.en = auto;
  return auto;
}
function autoEnName(){
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const cand = vs.filter(v => /^en/i.test(v.lang || ''));
  const nat = cand.find(v => /natural|online|neural/i.test(v.name));
  return (nat || cand[0] || {name:''}).name;
}
function selZh(){ try{ return localStorage.getItem('cet4-voice-zh') || ''; }catch(e){ return ''; } }
function buildVBox(){
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  const en = vs.filter(v => /^en/i.test(v.lang || ''));
  const zh = vs.filter(v => /^zh(-|_)cn|^zh$/i.test((v.lang || '').replace('_','-')));
  zh.sort((a, b) => (/natural|online|neural/i.test(b.name) ? 1 : 0) - (/natural|online|neural/i.test(a.name) ? 1 : 0));
  const curEn = selEn(), curZh = selZh();
  const autoEn = autoEnName();
  const esc = s => String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  let h = '<h3>朗读音色</h3><div class="vhint">点一行立刻换用并试读一句。带「自然」标记的是在线神经语音，最像真人。</div>';
  h += '<div class="vsec">英文（读句子和单词）</div>';
  h += '<div class="vrow'+((curEn === 'online' || (!curEn && !autoEn)) ? ' on' : '')+'" data-n="online" data-l="en"><span class="nm">在线美音（有道发音）</span><span class="lg">online</span></div>';
  en.forEach(v => {
    const nat = /natural|online|neural/i.test(v.name);
    const on = (curEn === v.name) || (!curEn && v.name === autoEn);
    h += '<div class="vrow'+(on?' on':'')+'" data-n="'+esc(v.name)+'" data-l="en"><span class="nm">'+esc(v.name)+(nat?'<span class="nat">自然</span>':'')+'</span><span class="lg">'+esc(v.lang)+'</span></div>';
  });
  h += '<div class="vsec">中文（读译文）</div>';
  if(!zh.length) h += '<div class="vrow"><span class="nm">本机没有普通话语音</span><span class="lg">-</span></div>';
  zh.forEach(v => {
    const nat = /natural|online|neural/i.test(v.name);
    const curEff = (VC.zh && VC.zh.name) || (zh.some(x => x.name === curZh) ? curZh : zh[0].name);
    const on = (v.name === curEff);
    h += '<div class="vrow'+(on?' on':'')+'" data-n="'+esc(v.name)+'" data-l="zh"><span class="nm">'+esc(v.name)+(nat?'<span class="nat">自然</span>':'')+'</span><span class="lg">'+esc(v.lang)+'</span></div>';
  });
  const enNow = selEn() === 'online' ? '在线美音（有道）' : ((VC.en && VC.en.name) || autoEnName() || '在线美音（有道）');
  const zhNow = (VC.zh && VC.zh.name) || (zh[0] ? zh[0].name : '无');
  h += '<div class="vnow">当前实际在用：英文 → ' + esc(enNow) + '<br>中文 → ' + esc(zhNow) + '</div>';
  h += '<div class="vfoot"><button class="mini" id="vclose">关闭</button></div>';
  if(!$('vbox')){ const d = document.createElement('div'); d.id='vbox'; document.body.appendChild(d); }
  $('vbox').innerHTML = '<div id="vcard">'+h+'</div>';
  $('vbox').classList.add('on');
  $('vbox').querySelectorAll('.vrow').forEach(r => {
    r.onclick = () => {
      const n = r.dataset.n, l = r.dataset.l;
      if(!l) return;
      try{
        if(l === 'zh'){ if(n) localStorage.setItem('cet4-voice-zh', n); else localStorage.removeItem('cet4-voice-zh'); }
        else { if(n) localStorage.setItem('cet4-voice-en', n); else localStorage.removeItem('cet4-voice-en'); }
      }catch(e){}
      $('vbox').querySelectorAll('.vrow[data-l="' + l + '"]').forEach(x => x.classList.toggle('on', x === r));
      const w = cur();
      stopAll();
      RUN++;
      if(l === 'zh'){
        const v = pickByName(n);
        if(n && !v){ toast('这个音色没找到：' + n + '，请重新选一次'); return; }
        VC.zh = v || null;
        toast('正在用：' + (v ? v.name : '系统默认中文'));
        spkSay('这个音色听清楚吗？', 'zh-CN', 1.0, v || null);
      } else if(w){
        if(n === 'online'){ VC.en = null; toast('正在用：在线美音（有道）'); playUrl(yd(w.w)); return; }
        const v = pickByName(n);
        if(n && !v){ toast('这个音色没找到：' + n + '，请重新选一次'); return; }
        VC.en = v || null;
        toast('正在用：' + (v ? v.name : autoEnName()));
        spkSay(w.w, 'en-US', 0.92, v || null);
      }
      refreshVC();
    };
  });
  $('vclose').onclick = () => $('vbox').classList.remove('on');
  $('vbox').onclick = e => { if(e.target && e.target.id === 'vbox') $('vbox').classList.remove('on'); };
}


let panelMode = 'no';
let delLock = 0;                       /* 防连点误删：删完 360ms 内的后续点击直接忽略 */
/* 弹出清单面板：这一档的「会」或「不会」单词表，底下带「导出这份清单」入口。 */
let panelShown = 0;     /* 清单已经画出来多少条，删一行重画时接着往下显示 */
/* 【这是什么】打开「不会 / 会」那个清单面板。
   为了不卡，一次只画 60 条，滑到底或点「还有 xxx 个」再继续画——几千条一次画会卡一两秒。 */
function openPanel(m){
  panelMode = m;
  document.querySelectorAll('#panel .revbtn').forEach(function(el){ el.remove(); });
  $('tabNo').classList.toggle('on', m==='no');
  $('tabYes').classList.toggle('on', m==='yes');
  const box = $('panelList'); box.innerHTML='';
  let items;
  const R = curRange();
  if(m==='no'){
    /* 和顶部「不会」同口径：只看当前这一档（「全部」档就是整本）。
       原来这里是全档扫，切到高频档时顶部显示 1、点进去却列出几百个，数字对不上。 */
    items = (mode === 'base' && FILTER === 'sum' && FILC)
      ? FILC.ks.slice()
      : (mode === 'base' && FILC)
      ? FILC.ks.filter(k => state.no[k] && words[k-1])
      : Object.keys(state.no).map(Number).filter(n=>n>=R[0] && n<=R[1]).sort((a,b)=>a-b);
  }
  else if(mode === 'base' && FILTER === 'sum'){
    /* 汇总档的「会」清单：就是你在汇总这一栏点过「会」的词，同拼写只列一行。
       它们没有"被删掉"，只是从「不会」挪到了这里，点清单/复查都能看到。 */
    const own = sumOwnYesSpells(), sp1 = {};
    items = [];
    for(let k=1;k<=words.length;k++){
      const w = words[k-1]; if(!w) continue;
      const sp = String(w.w).toLowerCase();
      if(!own[sp] || sp1[sp]) continue;
      sp1[sp] = 1; items.push(k);
    }
  }
  else if(mode === 'base'){
    /* 4500：会 = 明确点过「会」的词，不能把没背过的也糊进来；同样只算当前这一档 */
    const srcY = FILC ? FILC.ks : Object.keys(state.yes).map(Number);
    items = srcY.filter(k => state.yes[k] && !state.no[k] && words[k-1]);
  }
  else { items = []; for(let k=R[0];k<=R[1] && k<=ownSeen();k++) if(!state.no[k]) items.push(k); }
  const uniq = new Set();
  items = items.filter(i=>{ const w=words[i-1]; if(!w) return false; if(uniq.has(w.w)) return false; uniq.add(w.w); return true; });
  if(!items.length){
    box.innerHTML = m==='no'
      ? '<div class="empty">本篇还没有标记「不会」的词。<br>背的时候点左边那个红色按钮，它就会进这里。</div>'
      : '<div class="empty">本篇还没有背过词。<br>按顺序往下背，凡是没点「不会」的都会自动进这个清单。</div>';
  }
  /* 面板顶部标一行口径：这一份 = 当前这一档，和顶部数字同口径，免得数字对不上以为出错 */
  const oldSc = document.getElementById('pscope'); if(oldSc) oldSc.remove();
  const sc = document.createElement('div');
  sc.id = 'pscope';
  sc.style.cssText = 'margin:0 0 8px 0;padding:7px 10px;border-radius:8px;background:#f3efe4;color:#6b6255;font-size:12px;line-height:1.5';
  const _nm = (mode === 'base') ? (TIER_NAMES[FILTER] || '全部词') : '本篇';
  sc.textContent = '这一份 = 「' + _nm + '」里的 ' + items.length + ' 个词，和顶部数字同口径';
  $('panel').insertBefore(sc, box);
  const oldXp = document.getElementById('xpbtn'); if(oldXp) oldXp.remove();
  if(items.length){
    const xp = document.createElement('div');
    xp.id = 'xpbtn'; xp.className = 'xpbar';
    xp.innerHTML = '<span>⬇ 导出这份清单</span><span class="go">Excel · ' + items.length + ' 个词 ›</span>';
    xp.onclick = function(ev){ ev.stopPropagation(); exportPanel(m, items); };
    $('panel').insertBefore(xp, box);
  }
  if(m==='no' && items.length){
    const rb = document.createElement('div');
    rb.className = 'revbtn';
    rb.innerHTML = '<span>⟳ 把这一篇的 ' + items.length + ' 个不会词再刷一遍</span><span class="go">开始回炉 ›</span>';
    rb.onclick = ()=>{ closePanel(); startReview(items); };
    $('panel').insertBefore(rb, box);
  }
  /* 会清单：也从这里进复查——随机抽 30 个「会」的词再过一遍，防止当时手快点了会其实没记住 */
  if(m==='yes' && items.length){
    const rb2 = document.createElement('div');
    rb2.className = 'revbtn';
    rb2.innerHTML = '<span>⟳ 把这 ' + items.length + ' 个会的词全部过一遍</span><span class="go">开始复查 ›</span>';
    rb2.onclick = ()=>{ closePanel(); startCheck(items); };
    $('panel').insertBefore(rb2, box);
  }
  let shown = 0;
  const rowOf = function(i){
    const w = words[i-1]; if(!w) return null;
    const dp = document.createElement('div'); dp.className='row';
    const mt = mergedTr(w);
    const def = (mt && mt.length)
      ? mt.map(t=>(t.pos? t.pos+' ':'')+t.cn).join('；')
      : (defGet(w.w) || (w.custom ? '不在四级 4500 表 · 点开可补释义' : ''));
    const tag = (mode !== 'base' && (w.ct || w.c)) ? (' · ' + (w.ct || w.c) + '次') : '';
    const dup = sameInSet(w.w, ownSeen()).length;
    dp.innerHTML = '<span class="k">'+w.w+'</span><span class="v">'+def+'</span><span class="n">#'+w.i+tag+(dup>1?' ×'+dup:'')+'</span><span class="x" role="button" aria-label="移除">✕</span>';
    dp.onclick = ()=>{
      if(!(i >= 1 && i <= words.length)) return;
      try{
        if(mode === 'base' && FILC && FILC.idx[i] === undefined){
          /* 这个词不在当前筛选档里：切到「全部」，让用户点到哪就看到哪，别把位置甩到别的词 */
          setFilter('all');
          state.i = Math.min(i - 1, words.length - 1);
        } else {
          state.i = i - 1;
          if(!REV) snapIntoFilter();
        }
      }catch(e){ state.i = Math.max(0, Math.min(i - 1, words.length - 1)); }
      save(); render(); buildYears(); closePanel();
    };
    const x = dp.querySelector('.x');
    x.onclick = ev=>{
      ev.stopPropagation();
      if(Date.now() - delLock < 360) return;        /* 连点第二下别误删下一行 */
      delLock = Date.now();
      const all = sameInSet(w.w, (mode === 'base') ? words.length : ownSeen());
      if(m==='no'){
        /* 从「不会」里移出 = 归到「会」；不能只是删掉，否则这词变成没标过、两个清单都找不到 */
        all.forEach(k=>{ delete state.no[k]; state.yes[k] = 1; });
        save();
        /* v57：这里原本会广播到六档 + 阅读，把别人那一栏也改成会；现在只改汇总自己的存档 */
      } else {
        all.forEach(k=>{ state.no[k] = 1; delete state.yes[k]; });
        save();
      }
      const keep = box.scrollTop;      /* 重排后保持滚动位置，别把人甩回顶部点错行 */
      render();
      openPanel(panelMode);
      box.scrollTop = keep;
      toast(w.w + (m==='no' ? ' 已移到「会」' : ' 已移到「不会」'));
    };
    return dp;
  }
  /* 清单一次画几千行在手机上会卡住（点一下要等半秒到一秒），
     所以先画 60 条，滑到底或者点下面的按钮再追加 60 条。 */
  const CHUNK = 60;
  const startTarget = Math.min(Math.max(panelShown || CHUNK, CHUNK), items.length);
  shown = 0;
  const addChunk = function(){
    const endN = Math.min(items.length, shown + CHUNK);
    for(let n = shown; n < endN; n++){ const dp = rowOf(items[n]); if(dp) box.appendChild(dp); }
    shown = endN; panelShown = shown;
    const oldMore = box.querySelector('.morebar'); if(oldMore) oldMore.remove();
    if(shown < items.length){
      const mb = document.createElement('div');
      mb.className = 'morebar';
      mb.style.cssText = 'margin:10px 0 4px;padding:11px;border-radius:9px;background:#f3efe4;color:#0f6a60;text-align:center;font-size:13px;font-weight:700';
      mb.textContent = '还有 ' + (items.length - shown) + ' 个 · 点这里再看 ' + Math.min(CHUNK, items.length - shown) + ' 个';
      mb.onclick = function(ev){ ev.stopPropagation(); addChunk(); };
      box.appendChild(mb);
    }
  };
  while(shown < startTarget) addChunk();   /* 先把上次看到的位置补齐，再挂滚动追加 */
  box.onscroll = function(){
    if(box.scrollTop + box.clientHeight >= box.scrollHeight - 100) addChunk();
  };
  $('panel').classList.add('open');
  if(panelShown) box.scrollTop = 0;
}
/* 把当前清单导成 Excel：7 列（序号/单词/音标/词性释义/真题次数/真题原句/状态）。
   导出库已拆到外部 xlsx.js，首屏不加载；点导出时才临时拉取，文件名带档位、会不会、日期。 */
function exportPanel(m, items){
  if(!items || !items.length){ toast('这份清单是空的，没东西可导'); return; }
  ensureXlsx().then(function(XLSX){
    const rows = items.map(function(i){
      const w = words[i-1] || {};
      const mt = mergedTr(w);
      const def = (mt && mt.length)
        ? mt.map(function(t){ return (t.pos ? t.pos + ' ' : '') + (t.cn || ''); }).join('；')
        : (defGet(w.w) || '');
      const cnt = BASE_CNT[String(w.w || '').toLowerCase()] || 0;
      const bx = BASE_EX[String(w.w || '').toLowerCase()];
      return {
        '序号': w.i || i,
        '单词': w.w || '',
        '音标': w.ph ? ('/' + String(w.ph).replace(/^\/|\/$/g, '') + '/') : '',
        '词性释义': def,
        '真题出现次数': cnt,
        '真题原句': (bx && bx.s) ? String(bx.s).replace(/<[^>]+>/g, '') : '',
        '状态': (m === 'no' ? '不会' : '会')
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{wch:6},{wch:18},{wch:20},{wch:42},{wch:12},{wch:60},{wch:8}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (m === 'no' ? '不会' : '会的词'));
    const d = new Date();
    const p2 = function(n){ return (n < 10 ? '0' : '') + n; };
    const tier = (FILTER && TIER_NAMES[FILTER]) ? TIER_NAMES[FILTER] : '全部';
    const fn = '四级4500_' + tier + '_' + (m === 'no' ? '不会' : '会') + '_' + d.getFullYear() + p2(d.getMonth()+1) + p2(d.getDate()) + '.xlsx';
    try{
      XLSX.writeFile(wb, fn);
      toast('已导出 ' + rows.length + ' 个词：' + fn);
    }catch(e){
      toast('导出失败了，换个浏览器再试一次');
    }
  }).catch(function(){ toast('导出组件没载入好，检查网络后再点一次'); });
}
/* 【这是什么】关掉清单面板，并把"看到第几条"清零，下次打开从第一页开始画。 */
function closePanel(){ $('panel').classList.remove('open'); panelShown = 0; }  /* 关掉清单就把分页计数归零 */

$('modes').querySelectorAll('.mbtn').forEach(b => { b.onclick = ()=>switchMode(b.dataset.m); b.classList.toggle('on', b.dataset.m === mode); });
try{ if($('msel')){ $('msel').value = mode; $('msel').onchange = function(){ switchMode(this.value); }; } }catch(e){}
try{ essayBind(); }catch(e){}
try{ appletBind(); }catch(e){}
$('reveal').onclick = reveal;
$('main').onclick = e=>{ if(!$('tr').classList.contains('show')) reveal(); };
$('qzbtn').onclick = ()=> { if(QZ){ qzExit(); } else { qpOpen(); } };
$('spzbtn').onclick = ()=> { spzOpen(); };   /* v56：拼写和选择题并列 */
$('qpClose').onclick = ()=> qpClose();
$('btnYes').onclick = ()=> REV ? reviewMark(true) : mark(true);
$('btnNo').onclick = ()=> REV ? reviewMark(false) : mark(false);
$('review').onclick = ()=> REV ? endReview() : startReview();
if($('ksbtn')) $('ksbtn').onclick = ()=>{ ksOpen(); };
if($('ksClose')) $('ksClose').onclick = ()=>{ ksClose(); };
if($('ksDef')) $('ksDef').onclick = ()=>{ ksResetAll(); };
if($('keyset')) $('keyset').onclick = function(ev){ if(ev.target === $('keyset')) ksClose(); };
try{ hintRefresh(); }catch(e){}
$('prev').onclick = ()=>{
  /* 回炉 / 复查里往回翻一道：只改回炉自己的序号，不动会 / 不会，
     原来这里走的是普通卡片顺序，回炉期间位置被锁回当前题，所以点了像没反应 */
  if(REV){
    if(REV.idx <= 0){ toast('已经是' + (REV.check ? '复查' : '回炉') + '的第一个词了'); return; }
    REV.idx--;
    state.i = REV.list[REV.idx] - 1;
    save(); render(); return;
  }
  if(FILC && FILC.ks.length){
    /* 和「下一个」对称：按本档自己的顺序往回走（高频档就是次数更高那个） */
    const pos = FILC.idx[state.i + 1];
    const n = (pos === undefined) ? (nearPos(state.i + 1) - 1) : (pos - 1);
    if(!(n >= 0)){
      toast('已经是这个筛选里的第一个词了');
      return;
    }
    state.i = FILC.ks[n] - 1; save(); render(); return;
  }
  if(mode !== 'base'){
    /* 阅读模块：不跨篇，退到本篇第一个就停 */
    const r = curRange();
    if(state.i <= r[0] - 1){ toast('已经是这一篇的第一个词了'); return; }
    state.i--; save(); render(); buildYears(); return;
  }
  buildDup();
  const prvU = prevUniq(state.i);              /* 当前编号往前找第一个不重复的 */
  if(prvU){ state.i = prvU - 1; save(); render(); buildYears(); } else toast('已经是第一个词了');
};
if($('speak')) $('speak').onclick = speakAll;
$('sayw').onclick = speak;
$('auto').onclick = toggleAuto;
$('voice').onclick = buildVBox;
$('auto').textContent = AUTO ? '自动读句子·开' : '自动读句子';
$('auto').classList.toggle('on', AUTO);
if($('zbtn')) $('zbtn').onclick = translateSent;
try{
  const _tools = document.querySelector('.tools');
  if(_tools && !$('aiscan')){
    const _b = document.createElement('button');
    _b.className = 'mini'; _b.id = 'aiscan'; _b.textContent = 'AI 释义';
    const _z = $('zbtn');
    if(_z && _z.nextSibling) _tools.insertBefore(_b, _z.nextSibling); else if(_z) _tools.insertBefore(_b, _z.nextElementSibling); else _tools.appendChild(_b);
    _b.onclick = aiScanAll;
    const _b2 = document.createElement('button');
    _b2.className = 'mini'; _b2.id = 'zhall'; _b2.textContent = 'AI 补译';
    _b2.title = '用 DeepSeek 把本篇还没有中文的例句一次补齐';
    _tools.appendChild(_b2);
    _b2.onclick = zhAll;
    const _b3 = document.createElement('button');
    _b3.className = 'mini'; _b3.id = 'synco'; _b3.textContent = '导出进度';
    _b3.title = '把两端的进度搬来搬去';
    _tools.appendChild(_b3);
    _b3.onclick = function(){ syncBox('export'); };
    const _b4 = document.createElement('button');
    _b4.className = 'mini'; _b4.id = 'synci'; _b4.textContent = '导入进度';
    _tools.appendChild(_b4);
    _b4.onclick = function(){ syncBox('import'); };
    const _b5 = document.createElement('button');
    _b5.className = 'mini'; _b5.id = 'synct'; _b5.textContent = '立即同步';
    _b5.title = '自动同步已开启：背词时自动上传，换设备打开自动下载';
    _tools.appendChild(_b5);
    _b5.onclick = function(){
      toast('正在同步…');
      cloudPull(false, false).then(function(r){
        if(r === 'local') toast('本机模式：这台设备没连云端，进度都存在本机（可用「本机备份」找回）');
        if(r === 'push' || r === 'idle') toast('已和云端对齐，没有新数据可拉');
      }, function(){
        cloudMark('同步失败', false);
        toast('这次没连上云端，等会儿会自动重试');
      });
    };
    const _b6 = document.createElement('button');
    _b6.className = 'mini'; _b6.id = 'bkbtn'; _b6.textContent = '本机备份';
    _b6.title = '页面会自动在本机留 6 份进度备份，出事可以从这里退回';
    _tools.appendChild(_b6);
    _b6.onclick = function(){
      const list = bkList();
      if(!list.length){ toast('还没有自动备份，背几分钟再点'); return; }
      ask('本机有 ' + list.length + ' 份备份，输入编号恢复（1=最近）', function(v){
        const n = parseInt(v, 10);
        if(!n || n < 1 || n > list.length){ toast('编号不对'); return; }
        bkRestore(n - 1);
      });
    };
  }
}catch(e){}
function voiceWarn(){}   // 已改为在音色面板里提示，不再自动弹

/* 启动：先静默拉一次云端（比本地新就覆盖）；之后由下面统一的 15 秒轮询接手 */
setTimeout(function(){ cloudPull(true); }, 900);
/* 打开 12 秒后，用免费通道悄悄补几段缺译文（不影响背词） */
setTimeout(function(){ try{ zhAutoFill(15); }catch(e){} }, 12000);

window.addEventListener('load', function(){ setTimeout(function(){ try{ document.querySelector('main').scrollTop = 0; }catch(e){} }, 30); });
/* 【这是什么】"%s"这种小弹窗的通用实现：给个标题，弹出来等你输入，点确定把输入的内容交出去。
   点「跳转」用的就是这个。 */
function ask(title, onOk){
  $('askTitle').textContent = title;
  $('askInput').style.display = '';
  $('askInput').value = '';
  $('ask').classList.add('open');
  setTimeout(()=>$('askInput').focus(), 50);
  $('askOk').onclick = ()=>{ const v=$('askInput').value; $('ask').classList.remove('open'); try{ $('askInput').blur(); }catch(e){} onOk(v); };
  $('askCancel').onclick = ()=>{ $('ask').classList.remove('open'); try{ $('askInput').blur(); }catch(e){} };
  $('askInput').onkeydown = e=>{ if(e.key==='Enter'){ e.preventDefault(); $('askOk').click(); } };
}
function askConfirm(msg, onOk){
  $('askTitle').textContent = msg;
  $('askInput').style.display = 'none';
  $('ask').classList.add('open');
  $('askOk').onclick = ()=>{ $('ask').classList.remove('open'); $('askInput').style.display=''; try{ $('askInput').blur(); }catch(e){} onOk(); };
  $('askCancel').onclick = ()=>{ $('ask').classList.remove('open'); $('askInput').style.display=''; try{ $('askInput').blur(); }catch(e){} };
}
$('jump').onclick = ()=>{
  /* 跳转按「当前这一档」算：高频档就填 1~1477，全部档就填 1~4487，不再拿 4487 硬套所有档 */
  const inBase = (mode === 'base' && FILC && FILC.ks && FILC.ks.length);
  buildDup();
  const total = inBase ? FILC.ks.length : spCount();   /* 全部档按「不同单词」数算，1~4404 */
  const tierName = inBase ? (TIER_NAMES[FILTER] || '当前这档') : '';
  const nowPos = inBase ? (FILC.idx[state.i+1] !== undefined ? FILC.idx[state.i+1] + 1 : '-') : uniqPos(state.i + 1);
  ask('跳到第几个词？（当前这档共 '+total+' 个，现在在第 '+nowPos+' 个）也可以直接输单词：', v=>{
  if(!v) return;
  const s = v.trim(); let idx = -1, hitPos = -1;
  if(/^\d+$/.test(s)){
    const n = parseInt(s, 10);
    if(n >= 1 && n <= total){
      /* 档内第 n 个 → 换算成词表里的全局位置 */
      idx = inBase ? (FILC.ks[n-1] - 1) : (UNIQ_LIST[n-1] - 1);
      hitPos = n;
    } else {
      toast('这档只有 '+total+' 个，请输入 1-'+total);
      return;
    }
  }
  if(idx < 0){
    /* 先在当前档里找，找得到就在原地跳，不切档 */
    if(inBase){
      const low = s.toLowerCase();
      for(let k=0;k<FILC.ks.length;k++){
        const w = words[FILC.ks[k]-1]; if(!w) continue;
        const wl = String(w.w).toLowerCase();
        if(wl === low || wl.startsWith(low)){ idx = FILC.ks[k]-1; hitPos = k+1; break; }
      }
    } else {
      idx = words.findIndex(x=>String(x.w).toLowerCase()===s.toLowerCase());
      if(idx < 0) idx = words.findIndex(x=>String(x.w).toLowerCase().startsWith(s.toLowerCase()));
    }
  }
  if(idx >= 0){
    state.i = idx; save(); render(); buildYears();
    toast(hitPos > 0 ? ('已跳到'+tierName+'第 '+hitPos+' 个 · '+words[idx].w) : ('已跳到 · '+words[idx].w));
  } else {
    /* 当前档里没有，再去全表找；找到就切到「全部」并跳过去，找不到才提示 */
    const low = s.toLowerCase();
    let gi = words.findIndex(x=>String(x.w).toLowerCase()===low);
    if(gi < 0) gi = words.findIndex(x=>String(x.w).toLowerCase().startsWith(low));
    if(gi >= 0){
      if(FILTER !== 'all') setFilter('all');
      state.i = gi; save(); render(); buildYears();
      toast('这个词不在'+tierName+'，已切到「全部」并跳过去 · '+words[gi].w);
    } else {
      toast('没找到：'+s);
    }
  }
  });
};
/* 双击 / 双指手势一律拦下：只是防止页面被放大，不影响点击和滑动 */
document.addEventListener('dblclick', function(e){ if(e.cancelable) e.preventDefault(); }, {passive:false});
document.addEventListener('gesturestart', function(e){ if(e.cancelable) e.preventDefault(); }, {passive:false});
let resetArmed = false, resetTimer = null;
$('reset').onclick = ()=>{
  const modName = SETS[mode].title.replace(' · 背词台','');
  const g0 = (mode === 'base') ? -1 : curG();
  const gName = (g0 >= 0 && SETS[mode].data && SETS[mode].data.groups && SETS[mode].data.groups[g0]) ? SETS[mode].data.groups[g0].lb : '';
  const scope = (mode === 'base')
    ? ('「' + (TIER_NAMES[FILTER] || '全部词') + '」这一档')
    : ('「' + modName + (gName ? ' · ' + gName : '') + '」这一篇');
  askConfirm('重置只清' + scope + '的会／不会记录和当前位置，其它档、其它篇、其它模块都不动，且无法恢复。确定吗？', ()=>{
    REV = null;
    if(mode === 'base'){
      state={i:0,yes:{},no:{},done:0,pt:{},idx:0};
      try{ filBuild(); }catch(e){}
      /* 重置后停在「这一档」的第一个词上，高频档就是次数最高的那个 */
      if(FILC && FILC.ks.length) state.i = FILC.ks[0] - 1;
      save();
    } else {
      const g = (g0 >= 0) ? g0 : lastG(mode);
      state={i:0,yes:{},no:{},done:0,pt:{},idx:0};
      saveGrp(mode, g);                 /* 只把这一篇清空，其它篇原样留在存档里 */
      state = grpState(mode, g);
      const r = groupRange(mode, g);
      state.i = Math.max(0, r[0] - 1);
      saveGrp(mode, g);
    }
    render(); buildYears();
    /* 打上「刚被重置」的时间戳，云端旧记录就压不过它了；立刻推一次 */
    try{ rsSet(skname(mode), Date.now()); cloudPushNow(); }catch(e){}
    toast('已重置' + (mode === 'base' ? '「' + (TIER_NAMES[FILTER] || '全部词') + '」' : ('「' + (gName || '本篇') + '」')));
  });
};
$('openNo').onclick = ()=>openPanel('no');
$('openYes').onclick = ()=>openPanel('yes');
$('tabNo').onclick = ()=>openPanel('no');
$('tabYes').onclick = ()=>openPanel('yes');
$('closePanel').onclick = closePanel;

/* ================= 快捷键（可自己改） =================
   默认：← 上一词 / → 下一词 / 空格 看释义 / 1 不会 / 2 会 / 3、4 选择题 C、D / z 译文 / s 朗读 / a 自动读
   用户改过的键存在本机 cet4-keys-v1，不跟云端：换设备各用各的键盘习惯，不会互相带走。 */
const DEF_KEYS = { prev:'ArrowLeft', next:'ArrowRight', reveal:' ', no:'1', yes:'2', quizC:'3', quizD:'4', zh:'z', speak:'s', auto:'a' };
const KEY_LABELS = { prev:'上一个词', next:'下一个词', reveal:'看释义', no:'不会', yes:'会', quizC:'选择题 C', quizD:'选择题 D', zh:'整句译文', speak:'朗读整句', auto:'自动读句子' };
let KCFG = Object.assign({}, DEF_KEYS);
try{
  const raw = localStorage.getItem('cet4-keys-v1');
  if(raw){ const o = JSON.parse(raw) || {}; Object.keys(DEF_KEYS).forEach(function(k){ if(typeof o[k] === 'string' && o[k]) KCFG[k] = o[k]; }); }
}catch(e){}
let CATCH = null;              // 正在等用户按新键的动作；null = 没在改键
/* 【这是什么】把你自己改的快捷键存到本机，下次打开还是这套。 */
function keysSave(){ try{ localStorage.setItem('cet4-keys-v1', JSON.stringify(KCFG)); }catch(e){} }
function keyShow(k){           // 按键转成人看得懂的写法
  if(k === 'ArrowLeft') return '←';
  if(k === 'ArrowRight') return '→';
  if(k === 'ArrowUp') return '↑';
  if(k === 'ArrowDown') return '↓';
  if(k === 'Escape') return 'Esc';
  if(k === 'Enter') return '回车';
  if(k === 'Tab') return 'Tab';
  if(k === ' ') return '空格';
  if(/^[a-z]$/.test(k)) return k.toUpperCase();
  return String(k);
}
/* 【这是什么】判断"按下的这个键"是不是"设置里那个键"。空格、方向键这些特殊键要单独写法，所以不能直接比字符串。 */
function keyEq(a, b){ return String(a).toLowerCase() === String(b).toLowerCase(); }
function ksRender(){           // 画面板里的 9 行：动作名 + 现在的键 + 「改」
  const box = $('ksbody'); if(!box) return;
  box.innerHTML = '';
  Object.keys(DEF_KEYS).forEach(function(act){
    const row = document.createElement('div'); row.className = 'ksrow';
    const isCat = (CATCH === act);
    row.innerHTML = '<span class="ksn">' + KEY_LABELS[act] + '</span>' +
      '<span class="ksk' + (isCat ? ' cat' : '') + '">' + (isCat ? '按一下你要的键…' : keyShow(KCFG[act])) + '</span>' +
      '<span class="ksb">' + (isCat ? '取消' : '改') + '</span>';
    const pick = function(ev){
      ev.stopPropagation();
      if(CATCH === act){ CATCH = null; ksRender(); return; }
      CATCH = act; ksRender();
    };
    row.querySelector('.ksb').onclick = pick;
    row.querySelector('.ksk').onclick = pick;
    box.appendChild(row);
  });
}
/* 【这是什么】打开「⌨ 键」这个设置面板，里面每一行是一个动作，点「改」再按一下新键就能换。 */
function ksOpen(){ ksRender(); $('keyset').classList.add('open'); }
function ksClose(){ CATCH = null; $('keyset').classList.remove('open'); }
function hintRefresh(){        // 底部那行提示跟着改过的键一起变
  const h = document.querySelector('footer .hint'); if(!h) return;
  h.textContent = keyShow(KCFG.no) + ' 不会 / ' + keyShow(KCFG.yes) + ' 会 · ' + keyShow(KCFG.reveal) +
    ' 看释义 · ' + keyShow(KCFG.prev) + ' ' + keyShow(KCFG.next) + ' 翻词 · 进度自动保存、自动同步';
}
function ksResetAll(){ Object.assign(KCFG, DEF_KEYS); keysSave(); ksRender(); hintRefresh(); toast('快捷键已恢复默认'); }

/* 记下“用户亲手点进去”的那个输入框：在里面打字时快捷键不抢键；点别处就清空 */
var EDITBOX = null;
var LAST_ACT = 0;                        /* 最后一次点屏幕/敲键的时间，给云同步让步用 */
document.addEventListener('pointerdown', function(ev){
  LAST_ACT = Date.now();
  var t = ev.target;
  EDITBOX = (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) ? t : null;
}, true);
document.addEventListener('keydown', e=>{
  /* v69：翻译模块有自己的键位（空格看答案 / 1 2 3 自评 / ← → 翻），先进这里，不往下走 */
  if(mode === 'lxypred' || mode === 'pmat' || mode === 'essay' || mode === 'applet'){
    const tg = e.target;
    if(tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
    if(mode === 'pmat') pmKey(e); else if(mode === 'lxypred') pdKey(e);
    return;
  }
  LAST_ACT = Date.now();
  /* 正在改键：这一次按键直接当成新键，不触发原来的功能 */
  if(CATCH){
    e.preventDefault();
    const act = CATCH; CATCH = null;
    if(e.key === 'Escape'){ ksRender(); return; }        /* Esc 留给「取消」 */
    const nk = e.key;
    let swap = null;
    Object.keys(KCFG).forEach(function(k){ if(k !== act && keyEq(KCFG[k], nk)) swap = k; });
    if(swap){                                            /* 撞了别的动作就对调，省得改一个废一个 */
      const old = KCFG[act]; KCFG[act] = nk; KCFG[swap] = old;
      toast(KEY_LABELS[act] + ' 换成「' + keyShow(nk) + '」，和' + KEY_LABELS[swap] + ' 对调了');
    } else {
      KCFG[act] = nk;
      toast(KEY_LABELS[act] + ' 已改成「' + keyShow(nk) + '」');
    }
    keysSave(); ksRender(); hintRefresh();
    return;
  }
  /* 拼写模式下：1=看答案（算不会），2 或 → 或回车=下一题（v55） */
  if(SPZ && !(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))){
    if(e.key === '1'){ e.preventDefault(); if(SPZ.answered) spzNext(); else spzPeek(); return; }
    if(e.key === '2' || e.key === 'ArrowRight' || e.key === 'Enter'){ e.preventDefault(); if(SPZ.answered) spzNext(); return; }
  }
  /* 设置面板开着的时候，别的键都不响应，免得在面板里按空格又把释义翻出来 */
  if($('keyset') && $('keyset').classList.contains('open')){
    if(e.key === 'Escape'){ ksClose(); }
    return;
  }
  /* 光标在看得见的输入框里（跳转、查词那种）就让它正常打字，快捷键一律让路；
     输入框已经收起来了（面板关闭后焦点还残留在里面）就放行快捷键并顺手失焦 */
  if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){
    const t = e.target;
    const vis = !!(t.offsetWidth || t.offsetHeight || t.getClientRects().length);
    /* 在输入框里按 Esc = 关掉这个小窗并放开快捷键 */
    if(vis && e.key === 'Escape'){
      try{ if($('ask') && $('ask').classList.contains('open')) $('ask').classList.remove('open'); }catch(err){}
      try{ t.blur(); }catch(err){}
      EDITBOX = null;
      return;
    }
    if(vis) return;
    try{ t.blur(); }catch(err){}
    EDITBOX = null;
  }
  if(e.key === 'Escape'){
    EDITBOX = null;
    try{ if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); }catch(err){}
    try{ if($('ask') && $('ask').classList.contains('open')) $('ask').classList.remove('open'); }catch(err){}   /* Esc 也能关掉跳转/查词那个小窗 */
  }
  if($('panel').classList.contains('open') && e.key==='Escape'){ closePanel(); return; }
  if(keyEq(e.key, KCFG.reveal)){
    if(QZ && QUIZ && QUIZ.cur && !QUIZ.cur.q.done) return;
    e.preventDefault(); reveal(); return;
  }
  if(keyEq(e.key, KCFG.no)){ if(REV){ reviewMark(false); } else if(QZ || QUIZ){ quizPick(0); } else { mark(false); } return; }
  if(keyEq(e.key, KCFG.yes)){ if(REV){ reviewMark(true); } else if(QZ || QUIZ){ quizPick(1); } else { mark(true); } return; }
  if(keyEq(e.key, KCFG.quizC)){ if(!REV && (QZ || QUIZ)) quizPick(2); return; }
  if(keyEq(e.key, KCFG.quizD)){ if(!REV && (QZ || QUIZ)) quizPick(3); return; }
  if(keyEq(e.key, KCFG.zh)){ translateSent(); return; }
  if(keyEq(e.key, KCFG.speak)){ speakAll(); return; }
  if(keyEq(e.key, KCFG.auto)){ toggleAuto(); return; }
  if(keyEq(e.key, KCFG.prev)){
    /* 回炉 / 复查里也往回翻一道 */
    if(REV){
      if(REV.idx <= 0){ toast('已经是' + (REV.check ? '复查' : '回炉') + '的第一个词了'); return; }
      REV.idx--; state.i = REV.list[REV.idx] - 1; save(); render(); return;
    }
    if(FILC && FILC.ks.length){
      const pos = FILC.idx[state.i + 1];
      const n = (pos === undefined) ? Math.max(0, nearPos(state.i + 1) - 1) : Math.max(0, pos - 1);
      state.i = FILC.ks[n] - 1; save(); render(); buildYears(); return;
    }
    if(mode !== 'base'){
      const r = curRange();
      if(state.i <= r[0] - 1) return;
      state.i--; save(); render(); buildYears(); return;
    }
    if(state.i>0){ state.i--; save(); render(); buildYears(); }
    else { toast('已经是第一个词了'); }
    return;
  }
  if(keyEq(e.key, KCFG.next)){
    if(REV){ toast('回炉里用「会了」/「还不会」往前走（键盘按 ' + keyShow(KCFG.yes) + ' / ' + keyShow(KCFG.no) + '）'); return; }
    if(QZ){ qzNext(); } else { advance(); }
    return;
  }
});
function bootPaint(){
  /* v61：老用户从「出现过」档切过来时，明确说一句，别让他以为词变多了 */
  if(FILTER_MOVED){ try{ localStorage.setItem('cet4-filter-v1', FILTER); }catch(e){}
    setTimeout(function(){ toast('你原来停的那一档并到「有原文例句」了'); }, 900); }
  document.title = SETS[mode].title;
  tagGroupsAll();
  tagFreqAll();
  applyAdds(mode);
  words = SETS[mode].data.words;
  state = loadModState(mode);
  document.title = SETS[mode].title;
  buildYears();
  /* 停的位置如果不在当前筛选档里（比如刚切到高频档），落到本档里最近的那个词 */
  try{
    /* v63：开机时如果停的那个词已经不在这一档了（比如那一档被并掉了），
       从这一档的第一张开始看，别一打开就落在最后一张 */
    if(mode === 'base'){ try{ filBuild(); }catch(e){} }   /* 先把这一档的词排好，才判断得了 */
    if(mode === 'base' && FILC && FILC.ks.length && FILC.idx[state.i+1] === undefined) state.i = FILC.ks[0] - 1;
    else if(mode === 'base' && FILC && FILC.ks.length) snapIntoFilter();
  }catch(e){}
  if(mode === 'base'){ try{ loadEx(); }catch(e){} }

  // 把“词义”提到例句上方，保证第一屏就能看到意思
  try{ $('main').insertBefore($('tr'), $('sent')); }catch(e){}
  render();
  refreshVC();
  try{ var _h=document.querySelector('.hint'); if(_h) _h.textContent = '空格显示释义 · 1 不会 / 2 会 · 进度自动保存 · v117'; }catch(e){}
  window.CET4_VERSION = 'v117-2026.12.11';
  /* v69：上次关在翻译模块，就自动回去；v108：开机先并行预热目标模块，不等 60ms，缩短二次切换等待 */
  try{
    if(PDBOOT){
      const t = PDBOOT; PDBOOT = false;
      try{ loadMod(t); }catch(e){}
      setTimeout(function(){ try{ switchMode(t); }catch(e){} }, 60);
    }
  }catch(e){}
  /* v108：首屏画完后，后台把常用小模块词表备好，手动切换时不再卡在单词页；大阅读模块仍按需加载 */
  try{
    setTimeout(function(){
      ['essay','applet','lxypred','lxytr','lxycore','lxylisten','lxy1260','pmat'].forEach(function(m){
        try{ loadMod(m); }catch(e){}
      });
    }, 1500);
  }catch(e){}
  /* 每 5 秒对一次账：下拉里「汇总不会 N 词」只要和真实剩余数不一致就当场改过来，
     这样页面停着不动、或者在别的设备上刚同步过来，数字也不会卡在旧值上（v52） */
  try{
    if(!window.__sumTick){
      window.__sumTick = setInterval(function(){ try{ refreshSumLabel(); }catch(e){} }, 5000);
    }
  }catch(e){}
  try{
    toast('新版 ' + (window.CET4_VERSION || 'v117') + ' 已生效');
    clearTimeout($('toast')._h);
    $('toast')._h = setTimeout(function(){ $('toast').classList.remove('on'); }, 3400);
  }catch(e){}
}
(function(){
  var want = mode;
  function hasAnySave(){
    try{
      return ['cet4-base-all-v1','cet4-base-hi-v1','cet4-base-mid-v1','cet4-base-ex-v1','cet4-base-seen-v1','cet4-base-noex-v1','cet4-progress-v2','cet4-p1-v4','cet4-p2-v4','cet4-long-v4'].some(function(k){ return !!localStorage.getItem(k); });
    }catch(e){ return false; }
  }
  function migNeeded(){
    try{
      if(localStorage.getItem(MIG_KEY) === '1') return false;
      if(!hasAnySave()){ localStorage.setItem(MIG_KEY,'1'); return false; }  // 新设备没有旧存档，无需迁移
      return true;
    }catch(e){ return false; }
  }
  function start(){
    if(SETS[want].data){ bootPaint(); return; }
    mode = 'base'; bootPaint();
    loadMod(want).then(function(){ switchMode(want); })
      .catch(function(){ toast('「' + SETS[want].title.replace(' · 背词台','') + '」载入失败，检查网络后重试'); });
  }
  if(migNeeded()){
    Promise.all([loadMod('p1'), loadMod('p2'), loadMod('long')])
      .then(function(){ try{ migDo(); }catch(e){} start(); })
      .catch(start);
  } else { start(); }
})();
/* 从后台切回前台时立刻拉一次 */
document.addEventListener('visibilitychange', function(){
  try{
    if(document.hidden) return;
    if(REV) return;
    cloudPull(true, false);
  }catch(e){}
});
/* 挂着的页面每 15 秒静默拉一次云端进度：电脑点了同步，手机基本十几秒内就跟上 */
setInterval(function(){
  try{
    if(typeof cloudPull !== 'function') return;
    if(document.hidden) return;                    /* 页面不在前台就先跳过 */
    if(REV) return;                                /* 回炉中不打扰 */
    const p = document.getElementById('panel');
    if(p && p.classList.contains('open')) return;   /* 清单面板打开时不重绘 */
    if(QZ || QUIZ) return;                          /* 选择题答题中不拉，免得题面被云端位置顶掉 */
    if(Date.now() - LAST_ACT < 5000) return;        /* 刚点过就跳过，别和用户抢 */
    cloudPull(true, false);
  }catch(e){}
}, 15000);

/* 你一碰屏幕（点了、滑了、按键）就顺手拉一次：电脑上页面被放到后台、定时器被浏览器
   冻结后，这一下也能立刻对齐，不用再手点「立即同步」。12 秒内只拉一次，避免打网络。 */
let lastTouchPull = 0;
function touchPull(){
  try{
    const now = Date.now();
    if(now - lastTouchPull < 12000) return;
    lastTouchPull = now;
    if(document.hidden || REV) return;
    const p = document.getElementById('panel');
    if(p && p.classList.contains('open')) return;
    if(typeof cloudPull === 'function') cloudPull(true, false);
  }catch(e){}
}
document.addEventListener('pointerdown', touchPull, {passive:true});
document.addEventListener('touchstart', touchPull, {passive:true});
document.addEventListener('keydown', touchPull);

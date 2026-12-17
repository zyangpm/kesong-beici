/* ===== 08-dict · 查词与释义 · 生词标注 · DeepSeek AI 释义 · 进度导出导入 =====
   对应原 app.html 第 5216-5673 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* 加自定义词。只在「有原文例句」那一档开放：其它档的判定都靠例句数据，加了也没地方显示。
   想放开就把 FILTER !== 'ex' 那个判断改掉，但要想清楚新词怎么分档。 */
/* 【这是什么】把你自己遇到的生词加进词库（只有「有原文例句」这一档允许加，加了就存在本机）。 */
function addCustomWord(word, pos){
  const w = cur(); if(!w || !word) return;
  if(mode === 'base'){
    if(FILTER !== 'ex'){ toast('4500 只有「有原文例句」档可以加词'); return; }
    const bex = (typeof BASE_EX !== 'undefined') ? (BASE_EX[String(word).toLowerCase()] || {}) : {};
    const curBex = (typeof BASE_EX !== 'undefined') ? (BASE_EX[String(w.w).toLowerCase()] || {}) : {};
    const at = (pos === 'b') ? state.i : state.i + 1;
    const obj = { i: w.i, w: word, sy: String(word).toLowerCase(), ns: 0, ph: '', tr: [], c: 1,
                  s: bex.s || curBex.s || '', z: bex.z || curBex.z || '', y: '', st: '', pt: '', k: 0, n: 0, custom: 1, g: -1, src: bex.src || '' };
    words.splice(at, 0, obj);
    const nNo = {}; Object.keys(state.no).forEach(k => { const n = +k; nNo[n >= at+1 ? n+1 : n] = state.no[k]; });
    const nYes = {}; Object.keys(state.yes).forEach(k => { const n = +k; nYes[n >= at+1 ? n+1 : n] = state.yes[k]; });
    state.no = nNo; state.yes = nYes;
    if(state.done >= at + 1) state.done += 1;
    if(at <= state.i) state.i += 1;
    try{
      const A = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}');
      const L = A.base || (A.base = []);
      L.push({ afterId: w.i, pos: pos, w: word, seq: L.length, s: bex.s || curBex.s || '', z: bex.z || curBex.z || '', src: bex.src || '' });
      localStorage.setItem('cet4-adds-v1', JSON.stringify(A));
    }catch(e){}
    try{ filBuild(); }catch(e){}
    save(); buildYears(); render();
    toast('「' + word + '」已' + (pos === 'b' ? '加到前面' : '加到后面'));
    return;
  }
  const at = (pos === 'b') ? state.i : state.i + 1;
  const nxw = words[at];
  const gTag2 = (nxw && nxw.g != null) ? nxw.g : w.g;
  const obj = { i: w.i, w: word, sy: word.toLowerCase(), ns: 0, ph: '', tr: [], c: 1,
                s: w.s, z: w.z || '', y: w.y, st: w.st, pt: w.pt, k: w.k, n: w.n, custom: 1, g: gTag2 };
  words.splice(at, 0, obj);
  adjustGroups(at);
  const nNo = {}; Object.keys(state.no).forEach(k => { const n = +k; nNo[n >= at+1 ? n+1 : n] = state.no[k]; });
  const nYes = {}; Object.keys(state.yes).forEach(k => { const n = +k; nYes[n >= at+1 ? n+1 : n] = state.yes[k]; });
  state.no = nNo; state.yes = nYes;
  if(state.done >= at + 1) state.done += 1;
  if(at <= state.i) state.i += 1;
  try{
    const A = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}');
    const L = A[mode] || (A[mode] = []);
    L.push({ k: w.k, y: w.y, st: w.st, pt: w.pt, pos: pos, w: word, seq: L.length });
    localStorage.setItem('cet4-adds-v1', JSON.stringify(A));
  }catch(e){}
  save(); buildYears(); render();
  toast('「' + word + '」已' + (pos === 'b' ? '加到前面' : '加到后面'));
}
function openWMenu(word, x, y){
  let box = $('wmenu');
  if(!box){ box = document.createElement('div'); box.id = 'wmenu'; document.body.appendChild(box); }
  box.innerHTML = '<div class="wm-t">' + word + '</div>'
    + '<button data-pos="b">加到当前词前面</button>'
    + '<button data-pos="a">加到当前词后面</button>'
    + '<button data-pos="x">取消</button>';
  box.style.left = Math.max(8, Math.min(x, window.innerWidth - 190)) + 'px';
  box.style.top = Math.min(y + 12, window.innerHeight - 130) + 'px';
  box.classList.add('on');
  box.querySelectorAll('button').forEach(function(b){
    b.onclick = function(ev){
      ev.stopPropagation();
      const pos = b.dataset.pos;
      box.classList.remove('on');
      if(pos === 'x') return;
      addCustomWord(word, pos);
    };
  });
}
document.addEventListener('click', function(e){
  const t = e.target && e.target.closest ? e.target.closest('.wclick') : null;
  if(t){
    e.preventDefault(); e.stopPropagation();
    const raw = t.dataset.w || '';
    const key = String(raw).toLowerCase().replace(/[\u2019']/g, '');
    if(!key) return;
    /* 正在学的那个词（深绿 b）不参与标注，直接看释义 */
    if(t.querySelector('b')){ openWPop(raw, t); return; }
    /* 两个字母以内的（to / of / in / is 这类）不占用标注，点了直接看意思 */
    if(raw.length <= 2){ openWPop(raw, t); return; }
    const inPm = (mode === 'pmat');
    const inTpl = (mode === 'essay' || mode === 'applet');
    /* v109：模板视图用自己的生词本判断，不依赖全局 MARKS，避免以前标过的词在模板里标不进去 */
    if(inTpl){
      const S = tplSet(mode);
      if(!S.has(key)){ S.add(key); tplMarkSave(); markSameWord(key, true); toast('已标注「' + raw + '」· 再点一下看意思'); }
      else openWPop(raw, t);
      return;
    }
    if(inPm ? !pmMarkHas(key) : !MARKS.has(key)){
      if(!MARKS.has(key)){ MARKS.add(key); marksSave(); }
      if(inPm){ pmMarkAdd(key); pmMarkSave(); }
      markSameWord(key, true);      /* 同一句里重复出现的这个词一起变橙 */
      if(mode === 'lxypred'){
        pdMarkRefresh(raw);         /* v79：标完立刻把「生词」页签上的数字 +1，并提示进没进本子 */
      }else{
        toast('已标注「' + raw + '」· 再点一下看意思');
      }
      return;
    }
    openWPop(raw, t); return;
  }
  const box = $('wmenu');
  if(box && !(e.target && e.target.closest && e.target.closest('#wmenu'))) box.classList.remove('on');
  const pop = document.getElementById('wpop');
  if(pop && !(e.target && e.target.closest && e.target.closest('#wpop'))) pop.classList.remove('on');
}, true);
/* 派生词还原：把 -ing / -ed / -er / -est / -ly / -s 这些还原成原形候选。
   去后缀之外还试「补 e」（using→use）、「双写辅音还原」（stopped→stop），
   这样 consuming、closer、featuring 这类都能本地查到，不用每次都去问 AI。 */
function deriveCands(w){
  const out = [], seen = {};
  function push(x){ if(!x || x === w || x.length < 3 || seen[x]) return; seen[x] = 1; out.push(x); }
  if(/ies$/.test(w)) push(w.replace(/ies$/, 'y'));
  if(/ied$/.test(w)) push(w.replace(/ied$/, 'y'));
  if(/es$/.test(w)) push(w.replace(/es$/, ''));
  if(/s$/.test(w) && !/ss$/.test(w)) push(w.replace(/s$/, ''));
  ['ing','ed','er','est'].forEach(function(suf){
    if(!new RegExp(suf + '$').test(w)) return;
    const b = w.replace(new RegExp(suf + '$'), '');
    push(b); push(b + 'e');
    if(/([bdfgklmnprt])\1$/.test(b)) push(b.slice(0, -1));
  });
  if(/ier$/.test(w)) push(w.replace(/ier$/, 'y'));
  if(/iest$/.test(w)) push(w.replace(/iest$/, 'y'));
  if(/ily$/.test(w)) push(w.replace(/ily$/, 'y'));
  if(/ly$/.test(w)) push(w.replace(/ly$/, ''));
  if(/ally$/.test(w)) push(w.replace(/ally$/, 'al'));
  if(/ment$/.test(w)) push(w.replace(/ment$/, ''));
  if(/ness$/.test(w)) push(w.replace(/ness$/, ''));
  if(/tion$/.test(w)){ push(w.replace(/tion$/, 't')); push(w.replace(/tion$/, '')); }
  if(/ive$/.test(w)) push(w.replace(/ive$/, ''));
  if(/al$/.test(w)) push(w.replace(/al$/, ''));
  return out;
}
/* 阅读三篇（p1/p2/long）词表里的词也参与查释义，覆盖比 4500 表更广 */
function otherMap(){
  if(otherMap.c) return otherMap.c;
  const mp = {};
  ['p1','p2','long'].forEach(function(m){
    const d = SETS[m] && SETS[m].data;
    if(!d || !d.words) return;
    d.words.forEach(function(o){ const k = (o.w||'').toLowerCase(); if(!mp[k]) mp[k] = o; });
  });
  otherMap.c = mp; return mp;
}
function findBase(){        // 按词形找释义：先 4500 表，再阅读三篇词表，都查不到再还原派生词
  const base = (SETS.base && SETS.base.data && SETS.base.data.words) || [];
  if(!findBase.map){ const mp = {}; base.forEach(o => { const k = (o.w||'').toLowerCase(); if(!mp[k]) mp[k] = o; }); findBase.map = mp; }
  return function(w0){
    const w = String(w0||'').toLowerCase().replace(/[^a-z'\-]/g,'');
    const mp = findBase.map, mp2 = otherMap();
    const hit0 = mp[w] || mp2[w];
    if(hit0) return { tr: hit0.tr, sy: hit0.sy, ns: hit0.ns, ph: hit0.ph, from: '' };
    const cands = deriveCands(w);
    for(const t of cands){
      const hit = mp[t] || mp2[t];
      if(hit && hit.tr && hit.tr.length) return { tr: hit.tr, sy: hit.sy, ns: hit.ns, ph: hit.ph, from: t };
    }
    return null;
  };
}
function defStore(){ try{ return JSON.parse(localStorage.getItem('cet4-defs-v1') || '{}'); }catch(e){ return {}; } }
/* 标注/取消标注时，同一句里同拼写的词一起变、一起恢复 */
function markSameWord(key, on){
  try{
    document.querySelectorAll('#sent .wclick, #pdBody .wclick, #matBody .wclick, #essayBody .wclick, #appletBody .wclick').forEach(function(x){
      const k = String(x.dataset.w || '').toLowerCase().replace(/[\u2019']/g, '');
      if(k === key) x.classList.toggle('mk', !!on);
    });
  }catch(e){}
}
/* 查一个词的中文意思：先查 4500 表（含派生词），再查自己补过的释义 */
/* 【这是什么】查一个英文单词的意思：先查本地词库，查不到再试着用构词法（前缀/后缀/词根）推。 */
/* v76：把所有已经载入的词库拼成一张查词表。
   原来只查主词库，翻译模块里点到 banquet 这种「只在核心词库里」的词就查不到，
   现在按 主词库 → 补充释义 → 其它已载入词库 → 短语 的顺序找。 */
let _defMap = null, _defSig = '';
function defAllMap(){
  const keys = Object.keys(SETS).filter(function(k){ return SETS[k] && SETS[k].data && SETS[k].data.words; });
  const sig = keys.join(',');
  if(_defMap && _defSig === sig) return _defMap;
  const mp = new Map();
  keys.forEach(function(k){
    (SETS[k].data.words || []).forEach(function(x){
      if(!x || !x.w) return;
      const key = String(x.w).toLowerCase();
      const had = mp.get(key);
      if(!had || !(had.tr && had.tr.length)) mp.set(key, x);
    });
  });
  _defMap = mp; _defSig = sig;
  return mp;
}
function findAnyMod(raw){
  try{
    const k = String(raw || '').toLowerCase().replace(/[^a-z'\-]/g, '');
    if(!k) return null;
    return defAllMap().get(k) || null;
  }catch(e){ return null; }
}
function wordDefOf(raw){
  const f = findBase()(raw);
  if(f && f.tr && f.tr.length) return f;
  const d = defGet(raw);
  if(d) return { tr: [{ pos:'', cn: d }], from: '' };
  const g = findAnyMod(raw);
  if(g && g.tr && g.tr.length) return g;
  /* v72：翻译模块里点的词，如果在「重点短语」里出现过，就把那条短语和中文一起给它，
     比如点 signature 会告诉你「signature dish → 拿手菜」，比干说"查不到"有用 */
  try{
    const ph = pdPhraseDef(raw);
    if(ph) return { tr: [{ pos:'', cn: ph }], from: '' };
  }catch(e){}
  return null;
}
var POP_TOKEN = 0;
/* 小卡片贴在词上方，上面放不开就放下面；内容变高变矮会重新算 */
function placePop(box, el){
  if(!el) return;
  const r = el.getBoundingClientRect();
  const w = box.offsetWidth, h = box.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  let top = r.top - h - 8;
  if(top < 8) top = r.bottom + 8;
  box.style.left = left + 'px'; box.style.top = top + 'px';
}
/* 点已标注的词：在词的上方弹一张小卡，显示音标和中文意思，可以在这里取消标注 */
/* 【这是什么】点例句里某个词时，在它旁边弹出一个小浮层显示这个词的意思。
   本地词库里查不到，就去问 AI（DeepSeek），要你自己填过一次 key 才能用。 */
function openWPop(raw, el){
  let box = document.getElementById('wpop');
  if(!box){ box = document.createElement('div'); box.id = 'wpop'; document.body.appendChild(box); }
  const d = wordDefOf(raw);
  const lines = (d && d.tr && d.tr.length) ? d.tr.map(function(t){ return (t.pos ? t.pos + ' ' : '') + (t.cn || ''); }).join('；') : '';
  const ph = (d && d.ph) ? d.ph : '';
  const from = (d && d.from) ? ('（按 ' + d.from + ' 查的）') : '';
  let cnt = 0; try{ cnt = BASE_CNT[String(raw).toLowerCase()] || 0; }catch(e){}
  box.innerHTML = '<div class="wp-h"><b></b><span class="wp-ph"></span></div><div class="wp-b"></div><div class="wp-f"><span class="wp-n"></span><span class="wp-x">取消标注</span></div>';
  box.querySelector('.wp-h b').textContent = raw;
  box.querySelector('.wp-ph').textContent = ph;
  box.querySelector('.wp-b').textContent = lines ? (lines + from) : '这个词不在 4500 表里，这边暂时没有现成释义';
  /* v72：翻译模块里点词，额外把「重点短语」里那一条列出来（点 signature 会看到 signature dish → 拿手菜） */
  try{
    if(mode === 'lxypred'){
      const ph = pdPhraseDef(raw);
      /* 上面 wordDefOf 已经用短语兜过底的，这里就不重复贴一遍 */
      if(ph && String(lines || '').indexOf(ph) < 0){
        const pw = document.createElement('div');
        pw.className = 'wp-ph2';
        pw.textContent = '短语里：' + ph;
        box.querySelector('.wp-b').appendChild(pw);
      }
    }
  }catch(e){}
  box.querySelector('.wp-n').textContent = cnt ? ('真题里出现 ' + cnt + ' 次') : '';
  box.classList.add('on');
  placePop(box, el);
  /* 本地查不到就现场问 AI（填过 DeepSeek 密钥的话），查到就顺手存起来，下次直接有 */
  if(!lines){
    const wb = box.querySelector('.wp-b');
    if(dsKey()){
      wb.classList.add('busy'); wb.textContent = '正在用 AI 查这个词…';
      const tok = ++POP_TOKEN;
      dsAsk(raw).then(function(t){
        const dd = cleanDef(t);
        if(dd) defSet(raw, dd);
        if(POP_TOKEN !== tok) return;
        if(dd){ wb.classList.remove('busy'); wb.textContent = dd; placePop(box, el); }
        else { wb.classList.remove('busy'); wb.textContent = 'AI 也没查出这个词的意思'; placePop(box, el); }
      }).catch(function(e){
        if(POP_TOKEN !== tok) return;
        wb.classList.remove('busy');
        let msg = '网络没通，AI 没连上';
        if(e && e.name === 'AbortError') msg = 'AI 10 秒没回应，网络有点慢';
        else if(e && (e.status === 401 || e.status === 403)) msg = 'DeepSeek 密钥无效，重新填一次';
        else if(e && e.status === 402) msg = 'DeepSeek 账户没额度了';
        else if(e && e.status === 429) msg = '请求太频繁，等几秒再试';
        else if(e && e.status >= 500) msg = 'DeepSeek 那边忙，过一会儿再试';
        wb.innerHTML = '';
        wb.textContent = msg + ' ';
        const rt = document.createElement('span');
        rt.className = 'wp-ai'; rt.textContent = '重试';
        rt.onclick = function(ev){ ev.stopPropagation(); openWPop(raw, el); };
        wb.appendChild(rt);
        placePop(box, el);
      });
    } else {
      wb.innerHTML = '这个词不在 4500 表里，可以 <span class="wp-ai">用 AI 查一下</span>';
      const ai = wb.querySelector('.wp-ai');
      if(ai) ai.onclick = function(ev){ ev.stopPropagation(); needKey(function(){ openWPop(raw, el); }); };
    }
  }
  box.querySelector('.wp-x').onclick = function(ev){
    ev.stopPropagation();
    const key = String(raw).toLowerCase().replace(/[\u2019']/g, '');
    MARKS.delete(key); marksSave();
    if(mode === 'essay' || mode === 'applet'){ const S = tplSet(mode); if(S.has(key)){ S.delete(key); tplMarkSave(); } }
    /* v112：模板词不进段落匹配 PM 生词本，取消时跳过 PM 同步，避免 PM 未载入抛错、浮层关不掉 */
    if(mode !== 'essay' && mode !== 'applet' && pmMarkHas(key)){ pmMarkDelete(key); pmMarkSave(); }
    markSameWord(key, false);
    if(el) el.classList.remove('mk');
    box.classList.remove('on');
  };
}
function defGet(w){ return defStore()[String(w||'').toLowerCase()] || ''; }
function defSet(w, v){ const d = defStore(); d[String(w||'').toLowerCase()] = v; try{ localStorage.setItem('cet4-defs-v1', JSON.stringify(d)); }catch(e){} cloudPushLater(); }
function applyAdds(m){
  let A; try{ A = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}'); }catch(e){ return; }
  const list = A[m]; if(!list || !list.length) return;
  resetData(m);
  const lookup = findBase();
  const arr = SETS[m].data.words;
  list.slice().sort((x, y) => x.seq - y.seq).forEach(function(it){
    const arr = SETS[m].data.words;
    let idx = -1;
    for(let j = 0; j < arr.length; j++){
      const o = arr[j];
      if(o.custom) continue;
      if(m === 'base'){ if(o.i === it.afterId){ idx = j; break; } }
      else if(o.k === it.k && o.y === it.y && o.st === it.st && o.pt === it.pt){ idx = j; break; }
    }
    if(idx < 0) return;
    const anchor = arr[idx];
    const at = (it.pos === 'b') ? idx : idx + 1;
    const nx = arr[at];
    const gTag = (nx && nx.g != null && nx.g !== anchor.g) ? nx.g : anchor.g;
    const hit = lookup(it.w);
    arr.splice(at, 0, { i: anchor.i, w: it.w,
                        sy: hit ? hit.sy : String(it.w).toLowerCase(),
                        ns: hit ? hit.ns : null,
                        ph: hit ? (hit.ph || '') : '',
                        tr: hit ? (hit.tr || []) : [],
                        from: hit ? (hit.from || '') : '',
                        c: 1,
                        s: (m === 'base') ? (it.s || ((typeof BASE_EX !== 'undefined' && BASE_EX[String(it.w).toLowerCase()] || {}).s) || anchor.s) : anchor.s,
                        z: (m === 'base') ? (it.z || ((typeof BASE_EX !== 'undefined' && BASE_EX[String(it.w).toLowerCase()] || {}).z) || '') : (anchor.z || ''),
                        src: (m === 'base') ? (it.src || '') : '',
                        y: anchor.y, st: anchor.st, pt: anchor.pt,
                        k: anchor.k, n: anchor.n, custom: 1, g: gTag });
    adjustGroups(at);
  });
}
/* ---- AI 释义（DeepSeek，密钥只存本机） ---- */
function dsKey(){ try{ return localStorage.getItem('cet4-ds-key') || ''; }catch(e){ return ''; } }
function dsSetKey(v){ try{ localStorage.setItem('cet4-ds-key', v); }catch(e){} }
function cleanDef(t){
  return String(t||'').split(/\n/)[0].replace(/^[：:\-\s]+/, '').replace(/[；;，,\s]+$/, '').trim().slice(0, 60);
}
async function dsAsk(word){
  const key = dsKey();
  if(!key){ const e = new Error('nokey'); e.nokey = true; throw e; }
  /* 10 秒没回就断开，免得小卡片一直转圈 */
  const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const tm = ac ? setTimeout(function(){ try{ ac.abort(); }catch(e){} }, 10000) : 0;
  try{
    const r = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: 'deepseek-chat', temperature: 0.2, max_tokens: 100,
        messages: [
          { role: 'system', content: '你是英汉词典。只输出一行中文释义：先词性缩写（n./v./vt./a./ad./prep./conj./pron. 等），再中文，多个义项用；分隔。不要例句、不要英文解释、不要编号，总字数不超过40字。' },
          { role: 'user', content: word }
        ]
      }),
      signal: ac ? ac.signal : undefined
    });
    if(!r.ok){ const t = await r.text().catch(()=>''); const e = new Error('http ' + r.status + ' ' + String(t).slice(0,60)); e.status = r.status; throw e; }
    const d = await r.json();
    return ((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
  } finally { if(tm) clearTimeout(tm); }
}
function needKey(andThen){
  ask('粘贴 DeepSeek 密钥（会同步到你自己的其它设备）', v => {
    if(v && v.trim()){ dsSetKey(v.trim()); toast('密钥已保存，继续'); cloudPushLater(); if(andThen) andThen(); }
  });
}
function aiDef(word){
  if(!word) return;
  if(!dsKey()){ needKey(() => aiDef(word)); return; }
  toast('AI 正在查「' + word + '」…');
  dsAsk(word).then(t => {
    const d = cleanDef(t);
    if(d){ defSet(word, d); toast('已填：' + d); render(); }
    else toast('AI 没给出释义，再点一次');
  }).catch(e => {
    if(e.nokey){ needKey(() => aiDef(word)); return; }
    if(e.status === 401 || e.status === 403){ toast('密钥无效或没额度，重新填一次'); needKey(); return; }
    toast('AI 没连上：' + String(e.message || '').slice(0, 36));
  });
}
/* v113：翻译预测生词本卡片的 AI 补释义——查到存本地后刷新翻译卡片；没密钥先引导填密钥；失败按钮可重试 */
function pdAiDef(word, btn){
  if(!word) return;
  if(!dsKey()){ needKey(function(){ pdAiDef(word, btn); }); return; }
  if(btn){ btn.disabled = true; btn.textContent = 'AI 查词中…'; }
  dsAsk(word).then(function(t){
    const d = cleanDef(t);
    if(d){ defSet(word, d); toast('已填：' + d); pdShow(); }
    else { if(btn){ btn.disabled = false; btn.textContent = 'AI 没给出，重试'; } }
  }).catch(function(e){
    if(e.nokey){ needKey(function(){ pdAiDef(word, btn); }); return; }
    if(e.status === 401 || e.status === 403){ toast('密钥无效或没额度，重新填一次'); needKey(); return; }
    if(btn){ btn.disabled = false; btn.textContent = '没连上，重试'; }
  });
}
async function dsAskZh(sent){
  const key = dsKey();
  if(!key){ const e = new Error('nokey'); e.nokey = true; throw e; }
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
    body: JSON.stringify({
      model: 'deepseek-chat', temperature: 0.3, max_tokens: 300,
      messages: [
        { role: 'system', content: '你是英译中翻译。只输出一句地道、通顺的中文译文，不要英文原文、不要解释、不要引号。保留原文中的（中文注释）不译。' },
        { role: 'user', content: sent.slice(0, 1200) }
      ]
    })
  });
  if(!r.ok){ const e = new Error('http ' + r.status); e.status = r.status; throw e; }
  const d = await r.json();
  let t = ((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
  t = t.replace(/^["“]|["”]$/g, '').split('\n')[0].trim();
  return t;
}
function zhAll(){
  if(mode === 'base'){ toast('4500 正序模块没有原文句子'); return; }
  const g = curG();
  const has = zLoad();
  const todo = [];
  words.forEach(function(w){
    if(w.g !== g || !w.s) return;
    const k = plainSent(w.s);
    if(w.z || has[k]) return;
    if(todo.indexOf(k) < 0) todo.push(k);
  });
  if(!todo.length){ toast('本篇译文已经齐全'); return; }
  if(!dsKey()){ needKey(() => zhAll()); return; }
  let i = 0, done = 0, bad = 0;
  (function step(){
    if(i >= todo.length){
      toast('本篇补译完成：新增 ' + done + ' 句' + (bad ? '，失败 ' + bad + ' 句' : ''));
      try{ cloudPushLater(); }catch(e){}      /* 补完马上存云端，手机打开就能拿到 */
      render(); return;
    }
    const k = todo[i++];
    toast('补译中 ' + i + '/' + todo.length + ' 句…');
    dsAskZh(k).then(t => {
      if(t){ zPut(k, t); done++; } else bad++;
    }).catch(e => {
      bad++;
      if(e.status === 401 || e.status === 403 || e.nokey) i = todo.length;
    }).then(() => setTimeout(step, 280));
  })();
}

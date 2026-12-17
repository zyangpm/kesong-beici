/* ===== 02-sync · 云端同步 · 本机备份（cloudPushLater / cloudPull / BK_KEY） =====
   对应原 app.html 第 948-1623 行（构建时按顺序拼成 app.js，全局作用域与原单文件完全一致） */
/* ================= 云端自动同步（电脑/手机同一份进度） ================= */
/* ================== 第三层：云同步 ==================
   本机存一份（localStorage），云端也存一份。换设备、清缓存时靠云端把进度找回来。
   云同步相关的函数都在这一块，正常背词不用管它。 */
const CLOUD_URL = 'https://4m77yd41bgx0a.doubaoapps.com/app/app_17fh9tzgb6q/openapi/progress';
/* 正式版加的判断：这个云端接口是原来那个平台给的，只有页面本身就跑在同一个域名下才能用；
   换到本地 127.0.0.1 或者自己的域名，浏览器会直接跨域拦掉，每次都白等 12 秒再报失败。
   所以域名对不上就自动进「本机模式」：进度只存本机（含 6 份自动备份 + 导出 JSON），不再发请求、不再弹提示。 */
const CLOUD_SAME_ORIGIN = (function(){
  try{ return location.origin === new URL(CLOUD_URL).origin; }catch(e){ return false; }
})();

/* 【这是什么】跟云端打电话的专用通道（v44 加的）。
   以前网络一慢就卡着等，然后报「同步失败」。现在：
   - 超过 12 秒还没回话就直接放弃这一通；
   - 放弃后自动再打一次（只重试一次，不无限重试）；
   - 全程不弹窗打扰你，只把右上角按钮改成「未同步·点我重试」。 */
const CLOUD_FETCH_MS = 12000;
function cloudFetch(url, opt, ms){
  const wait = ms || CLOUD_FETCH_MS;
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  let timer = 0;
  const o = Object.assign({}, opt || {});
  if(ctrl){ o.signal = ctrl.signal; timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, wait); }
  return fetch(url, o).then(function(r){ clearTimeout(timer); return r; },
                            function(e){ clearTimeout(timer); throw e; });
}
function cloudFetchOnce(url, opt, ms){
  return cloudFetch(url, opt, ms).catch(function(e){
    /* 第一次没打通，等 2.5 秒再打一次；第二次还不行就真的失败 */
    return new Promise(function(res){ setTimeout(res, 2500); }).then(function(){ return cloudFetch(url, opt, ms); });
  });
}
const CLOUD_KEY = 'UDTiUBT-kAcX-RpJFfTFBzVVzcv9CbVyxh63jw43sGM';
const CLOUD_NS  = 'cet4';          // 兼容旧页面的整包镜像
const CLOUD_META = 'cet4_meta';    // 自建词/释义/音色单独存
const CLOUD_HIST = 'cet4_hist';    // 被替换掉的旧模块版本，可回滚
const CLOUD_P   = 'cet4_';         // 每个模块一个独立键：cet4_base / cet4_p1 / cet4_p2 / cet4_long
const CLOUD_TS  = 'cet4-cloud-ts'; // 本机已知的云端版本时间戳
let cloudOthers = null;            // 云端里不属于本程序的其它数据，推送时要原样带回
let cloudTimer = null;
let cloudPulling = false;
let cloudState = 'init';

/* 两边的译文缓存按句子取并集：谁翻过哪句都留下 */
function cloudMergeZ(a, b){
  let A = {}, B = {};
  try{ A = JSON.parse(a || '{}') || {}; }catch(e){ A = {}; }
  try{ B = JSON.parse(b || '{}') || {}; }catch(e){ B = {}; }
  const out = {};
  Object.keys(B).forEach(function(k){ out[k] = B[k]; });
  Object.keys(A).forEach(function(k){ if(A[k]) out[k] = A[k]; });
  try{ return JSON.stringify(out); }catch(e){ return b || '{}'; }
}
const RS_KEY = 'cet4-rs-v1';     /* 每个模块最后一次「重置」的时间戳，用来压过云端的旧记录 */
function rsGet(){ try{ return JSON.parse(localStorage.getItem(RS_KEY) || '{}') || {}; }catch(e){ return {}; } }
function rsSet(k, v){ const r = rsGet(); r[k] = Number(v) || Date.now(); try{ localStorage.setItem(RS_KEY, JSON.stringify(r)); }catch(e){} }
function cloudSnapshot(){
  const d = {ts: Date.now()};
  Object.keys(KEYS).forEach(function(k){
    try{ const raw = localStorage.getItem(KEYS[k]); d[k] = raw ? JSON.parse(raw) : null; }catch(e){}
  });
  try{ d.adds = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}'); }catch(e){ d.adds = {}; }
  try{ d.defs = JSON.parse(localStorage.getItem('cet4-defs-v1') || '{}'); }catch(e){ d.defs = {}; }
  try{ d.ao = localStorage.getItem('cet4-autoread') || ''; }catch(e){}
  try{ d.ve = localStorage.getItem('cet4-voice-en') || ''; }catch(e){}
  try{ d.vz = localStorage.getItem('cet4-voice-zh') || ''; }catch(e){}
  try{ d.ds = localStorage.getItem('cet4-ds-key') || ''; }catch(e){ d.ds = ''; }
  try{ d.zd = localStorage.getItem('cet4-zcache-v1') || '{}'; }catch(e){ d.zd = '{}'; }
  d.rs = rsGet();
  /* v115：翻译预测记录（句子/生词评分）也进云端快照，换设备、清缓存不丢 */
  try{ d.pred = localStorage.getItem(PD_KEY) || null; }catch(e){ d.pred = null; }
  return d;
}
/* v115：翻译记录按条目并集合并——本地已评的档位保留，本地缺的从云端补；位置字段以本地为准 */
function cloudMergePred(lp, cp){
  let L = null, C = null;
  try{ L = lp ? JSON.parse(lp) : null; }catch(e){ L = null; }
  try{ C = cp ? JSON.parse(cp) : null; }catch(e){ C = null; }
  if(!L && !C) return null;
  const base = L || C;
  const out = Object.assign({}, base);
  const mergeMap = function(a, b){
    const r = Object.assign({}, a || {});
    Object.keys(b || {}).forEach(function(k){ if(r[k] === undefined) r[k] = b[k]; });
    return r;
  };
  out.m = mergeMap(L && L.m, C && C.m);
  out.w = mergeMap(L && L.w, C && C.w);
  return JSON.stringify(out);
}
/* 一个模块进度的“多少”：会/不会/已看条数之和，用来判断哪边更全 */
/* 【这是什么】给一份进度打分：标了多少个词。分高的那份更新，合并时拿它当底。 */
function cloudScore(v){
  if(!v || typeof v !== 'object') return 0;
  if(v.mv === 2 && v.g && typeof v.g === 'object'){
    /* 按篇结构只按「已标条数」计，done 是篇内位置不能累加 */
    let s = 0;
    Object.keys(v.g).forEach(function(gk){
      const it = v.g[gk]; if(!it || typeof it !== 'object') return;
      s += Object.keys(it.yes || {}).length + Object.keys(it.no || {}).length;
    });
    return s;
  }
  return (Number(v.done) || 0) + Object.keys(v.yes || {}).length + Object.keys(v.no || {}).length;
}
/* 本机所有模块加起来的进度量（可排除某个模块） */
function cloudLocalScore(exceptMode){
  let sc = 0;
  Object.keys(KEYS).forEach(function(k){
    if(k === exceptMode) return;
    try{ sc += cloudScore(JSON.parse(localStorage.getItem(KEYS[k]) || 'null')); }catch(e){}
  });
  try{
    const a = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}');
    Object.keys(a).forEach(function(k){ sc += (a[k] || []).length; });
  }catch(e){}
  return sc;
}
let cloudLast = null;   // 最近一次从云端读到的 cet4 快照
/* 把云端 data（分键存储）还原成一份快照；没有分键时退回旧的整包 cet4 */
function cloudRead(data){
  const old = (data && typeof data[CLOUD_NS] === 'object' && data[CLOUD_NS]) || {};
  const meta = (data && typeof data[CLOUD_META] === 'object' && data[CLOUD_META]) || {};
  const out = {ts: Number(meta.ts || old.ts) || 0};
  out.rs = (meta.rs && typeof meta.rs === 'object') ? meta.rs : ((old.rs && typeof old.rs === 'object') ? old.rs : {});
  Object.keys(KEYS).forEach(function(k){
    const v = data && data[CLOUD_P + k];
    out[k] = (v && typeof v === 'object') ? v : ((old[k] && typeof old[k] === 'object') ? old[k] : null);
  });
  /* 4500 老结构只有一份 cet4_base（全档共用）：拆成四个档，各档此后独立；
     只要四档里已经有任意一份，就不再拿老的那份去覆盖 */
  const legacyBase = (data && typeof data[CLOUD_P + 'base'] === 'object' && data[CLOUD_P + 'base'])
    || (old && typeof old.base === 'object' && old.base) || null;
  let anyTier = false;
  BASE_KEYS.forEach(function(k){ if(out[k]) anyTier = true; });
  if(!anyTier && legacyBase){
    BASE_KEYS.forEach(function(k){ out[k] = legacyBase; });
  }
  out.adds = (meta.adds && typeof meta.adds === 'object') ? meta.adds : ((old.adds && typeof old.adds === 'object') ? old.adds : {});
  out.defs = (meta.defs && typeof meta.defs === 'object') ? meta.defs : ((old.defs && typeof old.defs === 'object') ? old.defs : {});
  out.ao = (meta.ao !== undefined) ? meta.ao : (old.ao || '');
  out.ve = (meta.ve !== undefined) ? meta.ve : (old.ve || '');
  out.vz = (meta.vz !== undefined) ? meta.vz : (old.vz || '');
  out.ds = (meta.ds !== undefined && meta.ds) ? meta.ds : (old.ds || '');
  out.zd = (meta.zd !== undefined && meta.zd) ? meta.zd : (old.zd || '{}');
  /* 云端存的是瘦身数组格式 → 这里统一还成对象，后面的逻辑只认对象（老格式对象原样通过） */
  Object.keys(KEYS).forEach(function(k){ out[k] = cloudFat(out[k]); });
  return out;
}
/* 单模块合并：会/不会按「词」取并集，两边的标记都留下，谁也丢不了 */
function isModNew(v){ return !!(v && v.mv === 2 && v.g && typeof v.g === 'object'); }
function cloudMergeMod(local, cloud){
  if(!local || typeof local !== 'object') return (cloud && typeof cloud === 'object') ? cloud : null;
  if(!cloud || typeof cloud !== 'object') return local;
  /* 阅读模块的「按篇独立」新结构：先按篇拆好再合并，一篇也不会被整块盖掉 */
  if(isModNew(local) || isModNew(cloud)){
    const L = isModNew(local) ? local : null, C = isModNew(cloud) ? cloud : null;
    if(L && !C) return L;      /* 一边是新结构：以新结构为准（旧结构的标记已经迁过去了） */
    if(!L && C) return C;
    const out = {mv:2, g:{}};
    Object.keys(Object.assign({}, L.g, C.g)).forEach(function(gk){
      const a = L.g[gk] || blankG(), b = C.g[gk] || blankG();
      const yes = {}, no = {};
      Object.keys(b.yes || {}).forEach(function(k){ yes[k] = 1; });
      Object.keys(b.no || {}).forEach(function(k){ if(!yes[k]) no[k] = 1; });
      /* 本机刚操作过的判断优先 */
      Object.keys(a.yes || {}).forEach(function(k){ yes[k] = 1; delete no[k]; });
      Object.keys(a.no || {}).forEach(function(k){ delete yes[k]; no[k] = 1; });
      /* 位置同样按「谁最后动过」取，不取最大值，避免往回跳后被推回 */
      const at = Number(a.t) || 0, bt = Number(b.t) || 0;
      const ai = (typeof a.i === 'number') ? a.i : null;
      const bi = (typeof b.i === 'number') ? b.i : null;
      const pi = (bt > at && bi !== null) ? bi : (ai !== null ? ai : (bi || 0));
      out.g[gk] = {i: pi, t: Math.max(at, bt),
                   yes: yes, no: no,
                   done: Math.max(Number(a.done) || 0, Number(b.done) || 0, Object.keys(yes).length + Object.keys(no).length)};
    });
    return out;
  }
  const out = {i: 0, done: 0, yes: {}, no: {}, pt: {}};
  /* 位置 i 不再取两边最大值（那会让人往回跳之后又被拽回更靠后的位置）。
     改为「谁最后动过就用谁的」，两边的 i 各自由自己的更新时间 t 作数。 */
  const ta = Number(local.t) || 0, tb = Number(cloud.t) || 0;
  out.i = (tb > ta) ? (Number(cloud.i) || 0) : (Number(local.i) || 0);
  out.t = Math.max(ta, tb);
  const lp = (local.pt && typeof local.pt === 'object') ? local.pt : {};
  const cp = (cloud.pt && typeof cloud.pt === 'object') ? cloud.pt : {};
  out.pt = Object.assign({}, cp, lp);
  const ly = local.yes || {}, ln = local.no || {}, cy = cloud.yes || {}, cn = cloud.no || {};
  Object.keys(cy).forEach(function(k){ out.yes[k] = cy[k]; });
  Object.keys(ly).forEach(function(k){ out.yes[k] = ly[k]; });
  Object.keys(cn).forEach(function(k){ out.no[k] = cn[k]; });
  Object.keys(ln).forEach(function(k){ out.no[k] = ln[k]; });
  /* 同一个词两边判断相反：以本机（刚刚操作过的那一台）为准 */
  Object.keys(ly).forEach(function(k){ if(out.no[k] !== undefined && ln[k] === undefined) delete out.no[k]; });
  Object.keys(ln).forEach(function(k){ if(out.yes[k] !== undefined && ly[k] === undefined) delete out.yes[k]; });
  const yn = Object.keys(out.yes).length, nn = Object.keys(out.no).length;
  out.done = Math.max(Number(local.done) || 0, Number(cloud.done) || 0, yn + nn);
  return out;
}
function cloudMergeAdds(a, b){
  const out = {};
  a = a || {}; b = b || {};
  Object.keys(Object.assign({}, a, b)).forEach(function(pt){
    const seen = {}, res = [];
    ((b[pt] || []).concat(a[pt] || [])).forEach(function(it){
      const key = [it && it.y, it && it.st, it && it.pt, it && it.k, it && it.w].join('|');
      if(seen[key]) return; seen[key] = 1; res.push(it);
    });
    out[pt] = res;
  });
  return out;
}
/* 本机快照 + 云端快照 → 合并结果（每个模块都只会更全） */
function cloudCombine(a, b){
  const out = {ts: Date.now()};
  const rsA = (a && a.rs) || {}, rsB = (b && b.rs) || {}, rsOut = {};
  Object.keys(KEYS).forEach(function(k){
    const ra = Number(rsA[k]) || 0, rb = Number(rsB[k]) || 0;
    if(ra > rb){ out[k] = (a && a[k]) || null; rsOut[k] = ra; }          /* 本机在这之后重置过 → 以本机为准 */
    else if(rb > ra){ out[k] = (b && b[k]) || null; rsOut[k] = rb; }      /* 云端在这之后重置过 → 以云端为准 */
    else out[k] = cloudMergeMod(a ? a[k] : null, b ? b[k] : null);
  });
  out.rs = rsOut;
  out.adds = cloudMergeAdds((a && a.adds) || {}, (b && b.adds) || {});
  out.defs = Object.assign({}, (b && b.defs) || {}, (a && a.defs) || {});
  out.ao = (a && a.ao) || (b && b.ao) || '';
  out.ve = (a && a.ve) || (b && b.ve) || '';
  out.vz = (a && a.vz) || (b && b.vz) || '';
  out.ds = (a && a.ds) || (b && b.ds) || '';
  out.zd = cloudMergeZ((a && a.zd) || '{}', (b && b.zd) || '{}');
  return out;
}
/* 打包成云端 data：分键 + meta + 历史 + 旧页面兼容镜像，其它程序的数据原样带回 */
/* 【这是什么】给进度「打包瘦身」（v45）。
   你的存档里「不会」是 {"1":1,"2":1,…} 这种写法，一个词要 7 个字；
   改成 [1,2,…] 只要 3 个字，整包从 15 万字符降到 7 万左右，手机上更容易传上去。
   只在上传时转、下载后立刻转回来，你本机的存档格式一点没变。 */
function keysToArr(o){
  if(Array.isArray(o)) return o;
  const a = [];
  if(o && typeof o === 'object') Object.keys(o).forEach(function(k){ if(o[k]){ const n = +k; if(isFinite(n) && n > 0) a.push(n); } });
  return a;
}
function arrToObj(a){
  const o = {};
  if(Array.isArray(a)) a.forEach(function(n){ if(n > 0) o[n] = 1; });
  else if(a && typeof a === 'object') Object.keys(a).forEach(function(k){ o[k] = a[k]; });
  return o;
}
function cloudSlim(rec){
  if(!rec || typeof rec !== 'object' || Array.isArray(rec)) return rec;
  const o = Object.assign({}, rec);
  ['no', 'yes'].forEach(function(f){ if(o[f]) o[f] = keysToArr(o[f]); });
  if(o.mv === 2 && o.g && typeof o.g === 'object' && !Array.isArray(o.g)){
    const g = {};
    Object.keys(o.g).forEach(function(gk){
      const it = o.g[gk] || {};
      g[gk] = {i: it.i, done: it.done, no: keysToArr(it.no || {}), yes: keysToArr(it.yes || {})};
    });
    o.g = g;
  }
  return o;
}
function cloudFat(rec){
  if(!rec || typeof rec !== 'object' || Array.isArray(rec)) return rec;
  const o = Object.assign({}, rec);
  ['no', 'yes'].forEach(function(f){ if(o[f]) o[f] = arrToObj(o[f]); });
  if(o.mv === 2 && o.g && typeof o.g === 'object' && !Array.isArray(o.g)){
    const g = {};
    Object.keys(o.g).forEach(function(gk){
      const it = o.g[gk] || {};
      g[gk] = {i: it.i, done: it.done, no: arrToObj(it.no || {}), yes: arrToObj(it.yes || {})};
    });
    o.g = g;
  }
  return o;
}
function cloudBundle(snap, hist, others){
  const p = {};
  Object.keys(others || {}).forEach(function(k){ p[k] = others[k]; });
  Object.keys(KEYS).forEach(function(k){ p[CLOUD_P + k] = snap[k] ? cloudSlim(snap[k]) : null; });
  p[CLOUD_META] = {adds: snap.adds || {}, defs: snap.defs || {}, ao: snap.ao || '', ve: snap.ve || '', vz: snap.vz || '', ds: snap.ds || '', zd: snap.zd || '{}', ts: snap.ts, rs: snap.rs || {}};
  p[CLOUD_HIST] = hist || [];
  const slimNS = {};
  Object.keys(snap).forEach(function(k){ slimNS[k] = cloudSlim(snap[k]); });
  p[CLOUD_NS] = slimNS;
  return p;
}
/* 拉取：按模块取更全的一份，本机更全的模块一律保留，绝不整包覆盖 */
function canon(v){
  if(v === null || typeof v !== 'object') return JSON.stringify(v);
  if(Object.prototype.toString.call(v) === '[object Array]') return '[' + v.map(canon).join(',') + ']';
  const ks = Object.keys(v).sort();
  return '{' + ks.map(function(k){ return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
}
function safeReload(ms){
  /* 8 秒内只刷一次：数据等价时不会被反复刷新，页面就不会一闪一闪 */
  let last = 0;
  try{ last = parseInt(sessionStorage.getItem('cet4-rlt') || '0', 10) || 0; }catch(e){}
  const now = Date.now();
  if(now - last < 8000) return;
  try{ sessionStorage.setItem('cet4-rlt', String(now)); }catch(e){}
  setTimeout(function(){ location.reload(); }, ms || 150);
}
/* 云端进度并进本机后，原地重载当前板块的进度并重绘（不刷新页面、不自动朗读） */
function softRefresh(){
  try{ try{ refreshSumLabel(); }catch(e){} }catch(e){}
  try{
    if(!SETS[mode] || !SETS[mode].data) return;
    window.__silentPaint = 1;
    words = SETS[mode].data.words;
    state = loadModState(mode);
    let g = curG();
    if(!(g >= 0)){ try{ g = lastG(mode); }catch(e){ g = 0; } }
    if(!(g >= 0)) g = 0;
    if(mode === 'base'){
      const curI = Number(state.i) || 0;
      if(!(curI >= 0) || curI >= words.length) state.i = 0;   /* 0-based：0 就是第一个词，不能当越界 */
      /* 同步回来的位置如果不在当前档里，就地拉回最近的词，别跳回第一个 */
      try{ filBuild(); if(FILC) snapIntoFilter(); }catch(e){}
    } else {
      const R = groupRange(mode, g);
      const curI = Number(state.i) || 0;
      if(R && curI < R[0]) state.i = R[0];
      if(R && curI > R[1]) state.i = R[1];
    }
    render();
  }catch(e){} finally {
    setTimeout(function(){ window.__silentPaint = 0; }, 800);
  }
}
/* 【这是什么】云端数据拿回来以后，决定用云端的还是本机的（谁的标记更多就用谁），然后刷到画面上。 */
function cloudApply(d){
  if(!d || typeof d !== 'object') return false;
  let changed = false;
  const put = function(k, v){
    try{
      const after = (typeof v === 'string') ? v : JSON.stringify(v);
      const before = localStorage.getItem(k) || '';
      if(before === after) return;
      if(before.charAt(0) === '{' && after.charAt(0) === '{'){
        try{ if(canon(JSON.parse(before)) === canon(JSON.parse(after))) return; }catch(e){}
      }
      localStorage.setItem(k, after); changed = true;
    }catch(e){}
  };
  Object.keys(KEYS).forEach(function(k){
    const c = d[k];
    if(!c || typeof c !== 'object') return;
    let l = null;
    try{ l = JSON.parse(localStorage.getItem(KEYS[k]) || 'null'); }catch(e){}
    const rsC = Number(((d.rs || {})[k]) || 0), rsL = Number(rsGet()[k] || 0);
    if(rsC > rsL){                                  // 云端在更晚的时间点重置过这个模块 → 以云端为准
      put(KEYS[k], c); rsSet(k, rsC); changed = true;
      return;
    }
    if(isModNew(l) && !isModNew(c)) return;         // 本机已拆成按篇结构，别被云端的旧整块覆盖
    if(Number(rsGet()[k] || 0) > rsC) return;       // 本机在这个模块之后重置过 → 以本机为准
    /* 拉取也走合并：两边取并集，手机上已经标过的词不会被云端那一份替换掉 */
    const use = cloudMergeMod(l, c) || c;
    put(KEYS[k], use);
  });
  /* 自建词与自定义释义取并集 */
  try{
    const la = JSON.parse(localStorage.getItem('cet4-adds-v1') || '{}');
    const ca = (d.adds && typeof d.adds === 'object') ? d.adds : {};
    const ma = {};
    Object.keys(Object.assign({}, la, ca)).forEach(function(k){
      const seen = {}, res = [];
      ((la[k] || []).concat(ca[k] || [])).forEach(function(it){
        const key = [it && it.y, it && it.st, it && it.pt, it && it.k, it && it.w].join('|');
        if(seen[key]) return;
        seen[key] = 1; res.push(it);
      });
      ma[k] = res;
    });
    put('cet4-adds-v1', JSON.stringify(ma));
  }catch(e){}
  try{
    const ld = JSON.parse(localStorage.getItem('cet4-defs-v1') || '{}');
    const cd = (d.defs && typeof d.defs === 'object') ? d.defs : {};
    put('cet4-defs-v1', JSON.stringify(Object.assign({}, cd, ld)));
  }catch(e){}
  /* 云端译文并进本机缓存，本机已有的不动 */
  try{ if(d.zd && d.zd !== '{}'){
    const lz = localStorage.getItem('cet4-zcache-v1') || '{}';
    put('cet4-zcache-v1', cloudMergeZ(lz, d.zd));
  } }catch(e){}
  /* DeepSeek 密钥：本机没有就从云端补上，本机已有就不覆盖 */
  try{ if(d.ds && !localStorage.getItem('cet4-ds-key')) put('cet4-ds-key', d.ds); }catch(e){}
  if(d.ao){ try{ put('cet4-autoread', d.ao); }catch(e){} }
  if(d.ve){ try{ put('cet4-voice-en', d.ve); }catch(e){} }
  if(d.vz){ try{ put('cet4-voice-zh', d.vz); }catch(e){} }
  /* v115：翻译记录并集补进本机（本地已评的不被覆盖）；v117：写盘后同步刷新内存，避免旧内存再覆盖回去 */
  try{
    const lp = localStorage.getItem(PD_KEY) || null;
    const merged = cloudMergePred(lp, d.pred || null);
    if(merged && merged !== lp){
      put(PD_KEY, merged);
      try{ const mo = JSON.parse(merged); if(pdLoaded){ PD.m = mo.m || {}; PD.w = mo.w || {}; PD.wi = mo.wi | 0; } }catch(e){}
    }
  }catch(e){}
  MODGRP.p1 = MODGRP.p2 = MODGRP.long = null;   /* 存档被云端改写过，内存缓存作废 */
  return changed;
}
/* 推送用的快照：本机快照与最近读到的云端快照按模块合并，云端更全的模块也带上去，避免互相覆盖 */
function cloudSnapMerged(){
  const snap = cloudSnapshot();
  if(cloudLast && typeof cloudLast === 'object'){
    const rs = snap.rs || {}, rsC = cloudLast.rs || {};
    Object.keys(KEYS).forEach(function(k){
      if(Number(rs[k] || 0) > Number(rsC[k] || 0)) return;   /* 本机重置过，别把云端旧记录补回来 */
      if(cloudScore(cloudLast[k]) > cloudScore(snap[k])) snap[k] = cloudLast[k];
    });
    /* v115：翻译记录同样取并集，本机空快照别覆盖云端旧评分 */
    if(cloudLast.pred){
      const mp = cloudMergePred(snap.pred, cloudLast.pred);
      if(mp) snap.pred = mp;
    }
  }
  return snap;
}
function cloudMergeOthers(data){
  /* cet4 开头的键都是本程序自己的，不算「别人的数据」 */
  const o = {};
  if(data && typeof data === 'object'){
    Object.keys(data).forEach(function(k){ if(k.indexOf(CLOUD_NS) !== 0) o[k] = data[k]; });
  }
  cloudOthers = o;
}
let cloudRetryN = 0;   /* 连续失败几次，用来把重试间隔越拉越长 */
/* 一联网就自动补推一次：不用你点按钮 */
try{
  window.addEventListener('online', function(){ try{ cloudPushLater(); }catch(e){} });
}catch(e){}

function cloudMark(txt, ok){
  cloudState = txt;
  try{
    const el = document.getElementById('synct');
    if(el){ el.textContent = !CLOUD_SAME_ORIGIN ? '本机模式' : (ok === false ? '未同步 · 点我重试' : '立即同步');
      el.style.color = (CLOUD_SAME_ORIGIN && ok === false) ? '#c0392b' : ''; }
    /* 失败不再弹窗打扰：只把按钮改成「未同步 · 点我重试」。
       真的连续失败、且距上次提醒超过 10 分钟，才小声说一句。 */
    try{
      if(ok === false){
        /* 只数「连接失败」的次数：失败 1、2 次完全不出声（弱网抖一下很常见），
           连续第 3 次才小声说一句，且 10 分钟内不再重复说。 */
        window.__syncFailN = (window.__syncFailN || 0) + 1;
        const now = Date.now();
        if(window.__syncFailN >= 3 && (!window.__syncWarnT || now - window.__syncWarnT > 600000)){
          window.__syncWarnT = now;
          toast('网有点慢，进度都存手机里了，等会儿会自己补传到云端', true);
        }
      } else if(txt === '已同步'){ window.__syncFailN = 0; window.__syncWarnT = 0; }
    }catch(e){}
  }catch(e){}
}
function cloudPost(rec){
  /* 从未成功读到过云端 → 绝不写入，避免用残缺快照把云端进度盖掉 */
  if(cloudOthers === null){ cloudMark('等待同步', true); return Promise.resolve('nocloud'); }
  const mine = rec || cloudSnapMerged();
  /* 空进度绝不上传：本机什么都没背时，上传只会把云端进度抹掉 */
  const total = Object.keys(KEYS).reduce(function(s, k){ return s + cloudScore(mine[k]); }, 0);
  const addsN = (function(){ try{ const a = mine.adds || {}; let n = 0; Object.keys(a).forEach(function(k){ n += (a[k] || []).length; }); return n; }catch(e){ return 0; } })();
  const rsN = Object.keys(mine.rs || {}).length;
  if(total <= 0 && addsN <= 0 && !rsN){ cloudMark('等待同步', true); return Promise.resolve('empty'); }
  /* 先读云端最新，按模块合并后再整体写回：只会变多，不会被别的设备清空 */
  return cloudFetchOnce(CLOUD_URL, {headers: {'Authorization': 'Bearer ' + CLOUD_KEY}})
    .then(function(r){ return r.json(); })
    .then(function(cl){
      const data = (cl && cl.data) || {};
      cloudOthers = {};
      Object.keys(data).forEach(function(k){ if(k.indexOf(CLOUD_NS) !== 0) cloudOthers[k] = data[k]; });
      const cloudSnap = cloudRead(data);
      const merged = cloudCombine(mine, cloudSnap);
      /* 被本次合并「替换掉」的云端旧值留档，用于回滚 */
      let hist = Array.isArray(data[CLOUD_HIST]) ? data[CLOUD_HIST] : [];
      Object.keys(KEYS).forEach(function(k){
        const before = (cloudSnap && cloudSnap[k]) || null;
        if(before && Object.keys(before).length && cloudScore(merged[k]) > cloudScore(before)){
          hist.unshift({t: cloudSnap.ts || 0, k: k, v: before});
        }
      });
      const per = {}, keep = [];
      for(let i = 0; i < hist.length; i++){
        const h = hist[i];
        if(!h || !h.k || !h.v) continue;
        per[h.k] = (per[h.k] || 0) + 1;
        if(per[h.k] <= 2) keep.push(h);
        if(keep.length >= 14) break;
      }
      const payload = cloudBundle(merged, keep, cloudOthers);
      return cloudFetchOnce(CLOUD_URL, {
        method: 'POST',
        headers: {'Authorization': 'Bearer ' + CLOUD_KEY, 'Content-Type': 'application/json'},
        body: JSON.stringify({updated_at: merged.ts, data: payload})
      }).then(function(r){
        if(r.ok){
          try{ localStorage.setItem(CLOUD_TS, String(merged.ts)); }catch(e){}
          cloudLast = merged;
          /* 关键：把合并结果写回本机，否则手机上只推不拉，数字永远不变 */
          let ch = false;
          try{ ch = cloudApply(merged); }catch(e){}
          cloudRetryN = 0;
          cloudMark('已同步', true);
          if(ch) softRefresh();
        } else { cloudRetryN = (cloudRetryN || 0) + 1; cloudMark('同步失败', false); }
      });
    })
    .catch(function(){ cloudRetryN = (cloudRetryN || 0) + 1; cloudMark('同步失败', false); });
}
/* 【这是什么】把本机进度推到云端（防丢）。标记完会稍微等一下再推，不每次点都立刻发请求。 */
function cloudPushNow(){
  clearTimeout(cloudTimer);
  if(!CLOUD_SAME_ORIGIN){ cloudMark('本机模式', true); return Promise.resolve('local'); }
  /* 手机明摆着没网（飞行模式/信号断了）就不用试了，等联网事件来了自动补 —— 免得白等 12 秒再报失败 */
  try{
    if(navigator && navigator.onLine === false){ cloudMark('等待同步', true); return Promise.resolve('offline'); }
  }catch(e){}
  const go = function(){ return cloudPost(cloudSnapMerged()).catch(function(){ cloudMark('同步失败', false); }); };
  if(cloudOthers === null){
    /* 必须先成功读到云端再决定推不推；读失败就绝不推，避免覆盖云端 */
    return cloudPull(true).then(function(r){
      if(r === 'pull' || r === 'push' || r === 'idle') return r;
      cloudMark('等待同步', true);
      return r;
    }, function(){ cloudMark('同步失败', false); return 'fail'; });
  }
  return go();
}
function cloudPushLater(){
  clearTimeout(cloudTimer);
  /* 连续点词不要每个都发一次：至少隔 3 秒发一次；之前失败过就逐步拉长（3s→6s→12s→24s→30s 封顶） */
  const gap = cloudRetryN ? Math.min(30000, 3000 * Math.pow(2, cloudRetryN)) : 3000;
  cloudTimer = setTimeout(cloudPushNow, gap);
  bkSchedule();          /* 顺手排一次本机自动备份 */
}
/* 云端同步（拉）：拿云端进度和本机比时间，云端更新就覆盖本机；连不上只弹一句提示，不打断背词。 */
/* 【这是什么】去云端把最新进度拉下来——换手机、清缓存以后就靠它把进度找回来。
   每 15 秒自动跑一次；正在做题或刚点过屏幕时会跳过，免得把你正在看的词顶掉。 */
function cloudPull(silent, forPush){
  if(cloudPulling) return Promise.resolve('busy');
  if(!CLOUD_SAME_ORIGIN) return Promise.resolve('local');
  cloudPulling = true;
  return cloudFetchOnce(CLOUD_URL, {headers:{'Authorization': 'Bearer ' + CLOUD_KEY}})
    .then(function(r){ return r.json(); })
    .then(function(cl){
      cloudPulling = false;
      const data = (cl && cl.data) || {};
      cloudMergeOthers(data);
      const mine = cloudRead(data);
      cloudLast = (mine && typeof mine === 'object') ? mine : null;
      const cts = (mine && Number(mine.ts)) || 0;
      let lts = 0;
      try{ lts = parseInt(localStorage.getItem(CLOUD_TS) || '0', 10) || 0; }catch(e){}
      const localSc = cloudLocalScore();
      const cloudSc = mine ? Object.keys(KEYS).reduce(function(s, k){ return s + cloudScore(mine[k]); }, 0) : 0;
      /* 两边都空：什么都不做，不写空数据上去 */
      if(cts === 0 && localSc === 0 && !forPush){ cloudMark('等待同步', true); return 'idle'; }
      /* 云端比本机新，且本机没进度或云端更全 → 拉取（按模块合并，本机更全的模块保留） */
      if(cts > 0 && !forPush && (localSc === 0 || cloudSc > localSc)){
        /* 只有真的写进了新数据才刷新页面；否则（云端被本机新结构/重置墓碑挡住）
           继续走下面的推送，避免「判云端更全 → 刷新 → 再判 → 再刷新」的死循环闪烁 */
        const ch = cloudApply(mine);
        try{ localStorage.setItem(CLOUD_TS, String(cts)); }catch(e){}
        if(ch){
          cloudMark('已同步', true);
          if(!silent) toast('已拉取云端最新进度');
          softRefresh();
          return 'pull';
        }
      }
      return cloudPost(cloudSnapMerged()).then(function(){
        if(!silent) toast('进度已同步到云端');
        return 'push';
      });
    })
    .catch(function(){
      cloudPulling = false;
      cloudMark('同步失败', false);
      if(!silent) toast('云端连不上，本地照常使用');
      return 'fail';
    });
}

/* 应急回滚：地址后加 ?rollback=0 用云端最近一条历史恢复对应模块 */
(function(){
  const m = /[?&]rollback=(\d+)/.exec(location.search);
  if(!m) return;
  const idx = parseInt(m[1], 10) || 0;
  cloudFetchOnce(CLOUD_URL, {headers: {'Authorization': 'Bearer ' + CLOUD_KEY}})
    .then(function(r){ return r.json(); })
    .then(function(cl){
      const hist = ((cl.data || {})[CLOUD_HIST]) || [];
      let n = 0;
      hist.forEach(function(h){ if(!h || !h.k || !h.v) return;
        if(n === idx){
          const key = KEYS[h.k] || (h.k === 'base' ? skey('base') : null);
          if(key){ try{ localStorage.setItem(key, JSON.stringify(h.v)); toast('已把 ' + h.k + ' 恢复到旧版本'); }catch(e){} }
        }
        n++;
      });
      if(n === 0) toast('云端没有可回滚的历史版本');
      setTimeout(function(){ location.href = location.pathname; }, 1500);
    })
    .catch(function(){ toast('回滚失败：云端连不上'); });
})();

/* ============ 本机自动备份：完全不依赖云端，出事能退回 ============ */
const BK_KEY = 'cet4-bk-v1';
const BK_MAX = 6;
let bkTimer = null;
function bkSnap(){
  const d = {t: Date.now()};
  Object.keys(KEYS).forEach(function(k){ try{ d[k] = localStorage.getItem(KEYS[k]) || null; }catch(e){ d[k] = null; } });
  try{ d.adds = localStorage.getItem('cet4-adds-v1') || '{}'; }catch(e){ d.adds = '{}'; }
  try{ d.defs = localStorage.getItem('cet4-defs-v1') || '{}'; }catch(e){ d.defs = '{}'; }
  try{ d.pred = localStorage.getItem(PD_KEY) || null; }catch(e){ d.pred = null; }
  return d;
}
function bkList(){ try{ const a = JSON.parse(localStorage.getItem(BK_KEY) || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } }
function bkSave(force){
  const cur = bkSnap();
  const list = bkList();
  const prev = list[0];
  if(prev && !force){
    let same = true;
    Object.keys(KEYS).concat(['adds','defs','pred']).forEach(function(k){ if(prev[k] !== cur[k]) same = false; });
    if(same) return false;
  }
  list.unshift(cur);
  try{ localStorage.setItem(BK_KEY, JSON.stringify(list.slice(0, BK_MAX))); }catch(e){}
  return true;
}
function bkSchedule(){
  if(bkTimer) return;
  bkTimer = setTimeout(function(){ bkTimer = null; bkSave(false); }, 8000);
}
/* 用本机快照直接覆盖云端（恢复备份后调用，不走合并） */
function cloudForcePush(){
  const snap = cloudSnapshot(); snap.ts = Date.now();
  return cloudFetchOnce(CLOUD_URL, {headers: {'Authorization': 'Bearer ' + CLOUD_KEY}})
    .then(function(r){ return r.json(); })
    .then(function(cl){
      const data = (cl && cl.data) || {};
      const others = {};
      Object.keys(data).forEach(function(k){ if(k.indexOf(CLOUD_NS) !== 0) others[k] = data[k]; });
      const hist = Array.isArray(data[CLOUD_HIST]) ? data[CLOUD_HIST] : [];
      const payload = cloudBundle(snap, hist, others);
      return cloudFetchOnce(CLOUD_URL, {
        method: 'POST',
        headers: {'Authorization': 'Bearer ' + CLOUD_KEY, 'Content-Type': 'application/json'},
        body: JSON.stringify({updated_at: snap.ts, data: payload})
      });
    })
    .then(function(r){ cloudMark(r && r.ok ? '已同步' : '同步失败', r && r.ok ? true : false); return 'forced'; })
    .catch(function(){ cloudMark('同步失败', false); return 'fail'; });
}
function bkRestore(idx){
  const b = bkList()[idx];
  if(!b){ toast('没有这一份备份'); return false; }
  Object.keys(KEYS).forEach(function(k){
    if(b[k]){ try{ localStorage.setItem(KEYS[k], b[k]); }catch(e){} }
  });
  try{ if(b.adds) localStorage.setItem('cet4-adds-v1', b.adds); }catch(e){}
  try{ if(b.defs) localStorage.setItem('cet4-defs-v1', b.defs); }catch(e){}
  try{ if(b.pred) localStorage.setItem(PD_KEY, b.pred); }catch(e){}
  toast('已恢复到 ' + new Date(b.t).toLocaleString() + ' 的本机备份');
  cloudForcePush().then(function(){ setTimeout(function(){ location.reload(); }, 1400); },
                        function(){ setTimeout(function(){ location.reload(); }, 1400); });
  return true;
}
setTimeout(function(){ bkSave(true); }, 200);   /* 打开就先留一份基线，早于云端拉取 */
/* 应急入口：地址后加 ?restore=N 恢复第 N 份本机备份（1=最近） */
(function(){
  const m = /[?&]restore=(\d+)/.exec(location.search);
  if(!m) return;
  const idx = Math.max(0, (parseInt(m[1], 10) || 1) - 1);
  bkRestore(idx);
})();


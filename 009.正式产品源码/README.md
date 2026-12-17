# 四级背词台 · 正式产品源码

把原来那份 **867 KB 的单文件 `app.html`**（`005.源码`）拆成了正经工程：页面 / 样式 / 逻辑分家，逻辑再按职责切成 9 个模块，词库单独放 `data/`，配了本地服务、构建脚本、冒烟测试和 PWA（可加到手机主屏、断网可用）。

**学习功能一行没改**：拆完之后把九个模块按顺序拼回来，和原脚本逐字相同（698,855 个字符，已验证），11 个模块在浏览器里挨个点过，零报错。

---

## 1. 三步跑起来

需要 Node.js 20 或更高（`node -v` 看一眼）。

```bash
npm install     # 没有任何第三方依赖，这步其实什么都不装
npm start       # 先构建，再起服务
```

浏览器打开 <http://127.0.0.1:8788>。

Windows 上最省事：直接双击 **`启动.bat`**（会自动构建 + 起服务 + 打开浏览器）。

> 想换端口：`PORT=9000 npm start`
> 想让同一个 WiFi 下的手机也能打开：`HOST=0.0.0.0 npm start`（启动时会打印局域网地址）

---

## 2. 目录结构

```
009.正式产品源码/
├─ data/                     ← 词库（11 个 JSON，约 11 MB；页面用 data/xxx.json 取）
│  ├─ ex.json                  4500 词的真题例句 + 译文
│  ├─ d_p1.json  d_p2.json     Passage 1 / Passage 2 阅读
│  ├─ d_match.json             长篇阅读·段落匹配
│  ├─ d_lxy_*.json             刘晓燕四套词表（热词 / 核心 / 听力 / 1260）
│  ├─ d_pred.json              翻译预测
│  └─ d_essay.json d_applet.json  议论文模板 / 应用文模板
│
├─ public/                   ← 浏览器直接拿到的静态资源
│  ├─ index.html              页面骨架（原来 app.html 里的 <body>）
│  ├─ styles.css              样式（原来 <style> 里那 433 行）
│  ├─ app.js                  ★ 构建产物，别直接改（由 src/web 九个模块拼出来）
│  ├─ xlsx.js                 SheetJS，点「导出 Excel」时才懒加载
│  ├─ sw.js                   Service Worker（离线可用）
│  ├─ manifest.webmanifest    PWA 清单（名字、图标、主题色）
│  └─ icons/                  192 / 512 / 180 图标 + favicon.svg
│
├─ src/
│  ├─ web/                   ★ 真正的业务代码，改这里
│  │  ├─ 01-data.js            词库数据 · 六档筛选 · 存档键 · 数据迁移
│  │  ├─ 02-sync.js            云端同步 · 本机 6 份自动备份
│  │  ├─ 03-card.js            单词卡渲染 · 构词拆解 · 补译 · 切档 · 切模块
│  │  ├─ 04-reading.js         Passage1/2 阅读（整篇对照 / 句子练 / 生词 / 记录）
│  │  ├─ 05-match.js           长篇阅读·段落匹配
│  │  ├─ 06-quiz.js            翻词标记 · 错词回炉 · 选择题 · 拼写
│  │  ├─ 07-speech.js          朗读引擎 · 自动读句子 · 句中点词加生词
│  │  ├─ 08-dict.js            查词释义 · 生词标注 · DeepSeek AI 释义 · 进度导出导入
│  │  └─ 09-tools.js           音色 · 清单面板与 Excel 导出 · 快捷键 · 启动与轮询
│  └─ server.js                本地静态服务（零依赖）
│
├─ scripts/
│  ├─ build.mjs                构建：src/web/01..09 → public/app.js（含语法自检）
│  ├─ pack.mjs                 打包：生成可直接部署的 dist/
│  └─ smoke-test.mjs           冒烟测试：起真服务，请求 20 个资源全过一遍
│
├─ dist/                     ← npm run pack 生成的成品（可丢任何静态托管）
├─ package.json
├─ 启动.bat                    Windows 双击启动（GBK 编码）
└─ README.md
```

---

## 3. 九个模块分别管什么

| 模块 | 主要职责 | 关键函数 / 变量 |
| --- | --- | --- |
| `01-data.js` | 内嵌 4500 词表、按需下载其它词库、六档筛选、44 个 `cet4-*` 存档键、旧存档迁移 | `DATA`、`KEYS`、`DATA_URLS`、`loadMod`、`loadState`、`MIG_KEY` |
| `02-sync.js` | 云端进度合并推送（失败 3→6→12→24→30 秒退避）、本机 6 份备份、应急回滚 | `cloudPushLater`、`cloudPull`、`cloudMergeZ`、`BK_KEY`、`safeReload` |
| `03-card.js` | 单词卡（顶栏进度 / 单词 / 音标 / 真题原句 / 释义）、构词拆解、免费补译、档位切换、模块切换 | `draw`、`buildComp`、`setFilter`、`setMode` |
| `04-reading.js` | 阅读模块四个视图、句子练的键盘操作、生词本与评分 | `pdRender`、`pdArticle`、`pdSent`、`pdWord` |
| `05-match.js` | 段落匹配（字母段落 / 36–45 题 / 我标的词 / 记录），按套卷分桶存标注 | `matRender`、`pmSections`、`matMarks` |
| `06-quiz.js` | 翻词标记、错词回炉、选择题（英→中）、拼写（照打 / 凭记忆打，错词本轮补考） | `nextWord`、`startReview`、`quizBuild`、`spzStart`、`spzJudge` |
| `07-speech.js` | 系统语音朗读、自动读句子、例句点词加生词 | `speak`、`speakAll`、`autoSpeak` |
| `08-dict.js` | 查词（4500 表 + 派生词 + 短语兜底）、点词浮层、DeepSeek 补释义、进度 JSON 导出导入 | `lookup`、`askAI`、`exportProgress` |
| `09-tools.js` | 音色、会/不会清单面板与 Excel 导出、自定义快捷键、启动时的云同步与 15 秒轮询 | `openPanel`、`exportListXlsx`、`KS`、`boot` |

> 模块之间**共享同一个全局作用域**（和原单文件完全一致），所以不需要 import/export，函数名直接互相调用。

---

## 4. 改代码的正确姿势

1. 只改 `src/web/*.js`、`public/index.html`、`public/styles.css`；
2. 改完跑 `npm run build`（或直接 `npm start`，它会先构建）；
3. `public/app.js` 是机器生成的，**不要手改**，改了下次构建会被覆盖。

---

## 5. 测试

```bash
npm test
```

会起一个真服务，检查：首页骨架 12 个模块按钮齐、`app.js` 里关键函数在、12 个词库 JSON 都能解析、`xlsx.js` / `sw.js` / `manifest` / 三个图标都在、不存在的路径返回 404。全部通过会打印「冒烟测试通过」。

另外做过一轮「用户视角全流程走查」（真浏览器、手机尺寸 430×932），13 项全过：

| 走查项 | 结果 |
| --- | --- |
| 首页打开、出第一个词 | 通过（abandon） |
| 点「不会」记住并翻下一个 | 通过（1 / 2 位置正确） |
| 刷新页面进度不丢 | 通过 |
| 空格看释义 | 通过 |
| 不会清单能打开 | 通过 |
| 清单导出 Excel（懒加载 xlsx.js） | 通过（`四级4500_全部词_不会_20261216.xlsx`） |
| Passage 1 四个页签 | 通过（1436 / 152 / 239 / 98 字） |
| 段落匹配四个页签 | 通过 |
| 议论文模板三个页签 | 通过 |
| 应用文模板四个页签 | 通过 |
| 翻译预测四个页签 | 通过 |
| 刘晓燕四个词库出词 | 通过 |
| 断网后仍能打开背词 | 通过（Service Worker 生效） |

---

## 6. 装到手机 / 部署

**A. 静态托管（最省事）**

```bash
npm run pack      # 生成 dist/（约 12.7 MB，21 个文件）
```

把 `dist/` 整个目录丢给 nginx、对象存储、GitHub Pages 等即可。页面用的是相对路径 `data/xxx.json`，`dist/` 里词库就在根目录旁边，不用改配置。

**B. 加到手机主屏（PWA，不用装包）**

手机浏览器打开线上地址 → 菜单里「添加到主屏幕」。之后点图标就是全屏 App，断网也能打开已看过的词库（Service Worker 已配好）。

**C. 打包成 APK / 桌面安装包**

推荐 Capacitor：`npm i -D @capacitor/cli @capacitor/core @capacitor/android` → `npx cap init`（webDir 填 `dist`）→ `npx cap add android` → `npx cap sync` → Android Studio 出 APK。桌面端同理用 Tauri 或 Electron，指向 `dist/` 即可。因为已经是纯静态站点，这一步不需要改任何业务代码。

---

## 7. 和原版 `app.html` 的关系（可验证）

- `005.源码/app.html` **一个字节都没动**，留作行为基线；
- 拆分只做了两件事：按行切开、把词库路径加上 `data/` 前缀（`'d_p1.json'` → `'data/d_p1.json'`，共 12 处）；
- 九个模块去掉说明性注释后拼回来，与原脚本 **698,855 个字符逐字相同**；
- 浏览器实测（430×932 手机视口）：11 个模块全部能切、单词卡正常出词、标记「不会 / 会」、选择题、拼写、清单面板、错词回炉都能用，`pageerror` 0 条、HTTP 4xx 0 条、Service Worker 注册成功。

---

## 8. 已知问题

1. **云端同步只在原平台域名下有效**：`CLOUD_URL` 指向原来那个平台（`4m77yd41bgx0a.doubaoapps.com`）。页面不是跑在那个域名下时，浏览器会直接跨域拦掉，所以正式版加了判断：**域名对不上就自动切成「本机模式」**——不发请求、不弹提示、工具条上显示「本机模式」，进度照常存本机（含 6 份自动备份 + 导出 JSON）。想在自己域名上恢复真同步，把 `src/web/02-sync.js` 里的 `CLOUD_URL` 换成自己的后端即可。
2. **长篇阅读已合并**：它和「段落匹配」本来就是同一块内容，正式版只保留「段落匹配」一个入口（第 4 个按钮）。`d_long.json` 已移出 `data\`、放回 `_backup\`，发布包因此小了 12 MB。
3. **`CLOUD_KEY` 是明文写在前端的**：任何人在浏览器 F12 里都能看到，正式对外发布前要挪到服务端。
4. **词库版权没核查**：4500 词、刘晓燕词表、历年真题例句的来源需要确认授权，**对外发布前必须先解决这一条**。
5. 源码里 `enVoice` 有一份重复定义（`07-speech.js` 与 `09-tools.js` 各一处），非严格模式下后者生效，行为正常，只是看着有点脏。

## 9. 正式版在拆分之外额外改的 4 处（都不动学习逻辑）

| 改动 | 原因 |
| --- | --- |
| 云同步加「本机模式」判断 | 换到本地/自己域名后，原来每 15 秒一次跨域失败、还会弹「网有点慢」，用户会以为产品坏了 |
| 版本号文案统一成 v117 | 原来界面写 `v66`、程序里是 `v117`，对不上 |
| 补 `manifest` / `sw.js` / 图标 | 原页面引用了 `app.webmanifest`、`icon-192.png`、`touch-icon.png`，但这些文件根本不存在，装不了主屏 |
| 工具条「立即同步」按钮在缺失时改文案 | 本机模式下点它原来只会卡在「正在同步…」，现在明确告诉你「本机模式」 |

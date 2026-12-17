/**
 * 冒烟测试：npm test
 * 起一个真服务，把首页、样式、构建产物、词库、PWA 三件套全部请求一遍，
 * 再检查页面骨架里该有的东西在不在。改完代码跑一遍，能确认主链路没被改坏。
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 8799;

const server = spawn(process.execPath, [path.join(root, 'src', 'server.js')], {
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
server.stdout.on('data', (c) => (output += c.toString()));
server.stderr.on('data', (c) => (output += c.toString()));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;

async function get(pathname, expectType) {
  const res = await fetch(`http://127.0.0.1:${port}${pathname}`);
  if (!res.ok) throw new Error(`${pathname} 返回 ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (expectType && !type.includes(expectType)) throw new Error(`${pathname} 的 Content-Type 是 ${type}，期望含 ${expectType}`);
  const buf = Buffer.from(await res.arrayBuffer());
  passed += 1;
  return { type, text: buf.toString('utf8'), bytes: buf.length };
}

try {
  for (let i = 0; i < 40; i += 1) {
    if (output.includes('已启动')) break;
    await sleep(150);
  }
  if (!output.includes('已启动')) throw new Error('服务没起来：' + output);

  // 1. 页面骨架
  const html = await get('/', 'text/html');
  const mustHave = ['id="boot"', 'id="msel"', 'id="main"', 'id="pred"', 'id="mat"', 'id="essay"', 'id="applet"', 'id="panel"', 'styles.css', 'app.js', 'manifest.webmanifest', 'sw.js'];
  for (const token of mustHave) {
    if (!html.text.includes(token)) throw new Error('首页缺少 ' + token);
  }
  const moduleCount = (html.text.match(/data-m="/g) || []).length;
  if (moduleCount !== 11) throw new Error('首页模块按钮数量是 ' + moduleCount + '，应为 11');

  // 2. 样式与构建产物
  const css = await get('/styles.css', 'text/css');
  if (!css.text.includes('--teal')) throw new Error('styles.css 里没有设计令牌');
  const app = await get('/app.js', 'javascript');
  for (const token of ['const DATA =', 'const KEYS', 'CLOUD_P', 'cloudPushLater', 'spzJudge', 'CET4_VERSION']) {
    if (!app.text.includes(token)) throw new Error('app.js 里没有 ' + token);
  }

  // 3. 词库
  const dataFiles = ['ex.json', 'd_p1.json', 'd_p2.json', 'd_match.json', 'd_lxy_tr.json', 'd_lxy_core.json', 'd_lxy_listen.json', 'd_lxy_1260.json', 'd_pred.json', 'd_essay.json', 'd_applet.json'];
  for (const name of dataFiles) {
    const r = await get('/data/' + name, 'json');
    JSON.parse(r.text);
    if (r.bytes < 1024) throw new Error(name + ' 体积异常：' + r.bytes);
  }

  // 4. 导出库与 PWA
  await get('/xlsx.js', 'javascript');
  const manifest = await get('/manifest.webmanifest');
  const mf = JSON.parse(manifest.text);
  if (!mf.icons || mf.icons.length < 2) throw new Error('manifest 缺少图标');
  const sw = await get('/sw.js', 'javascript');
  if (!sw.text.includes('caches.open')) throw new Error('sw.js 不像一个 Service Worker');
  for (const icon of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    await get('/icons/' + icon, 'image/png');
  }

  // 5. 兜底：404 要给人话
  const miss = await fetch(`http://127.0.0.1:${port}/not-exist.js`);
  if (miss.status !== 404) throw new Error('不存在的文件应返回 404，实际 ' + miss.status);

  console.log(`冒烟测试通过：${passed} 个请求全部正常，首页 11 个模块骨架齐、词库 11 个 JSON 可解析、PWA 三件套就位。`);
} catch (err) {
  console.error('冒烟测试失败：' + err.message);
  process.exitCode = 1;
} finally {
  server.kill('SIGTERM');
}

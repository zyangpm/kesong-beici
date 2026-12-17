/**
 * 四级背词台 · 本地服务（零依赖，只用 Node 内置模块）
 *
 *   node src/server.js            → http://127.0.0.1:8788
 *   PORT=9000 node src/server.js  → 换端口
 *   HOST=0.0.0.0 node src/server.js → 同一 WiFi 下手机也能打开（地址见启动时打印的局域网 IP）
 *
 * 只做三件事：把 public/ 当静态站点发出去、给个默认首页、缺文件时给人话提示。
 * 正式部署到 nginx / 静态托管时，直接把 public/ 整个目录丢上去就行，这个服务可以不要。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(root, 'public');
const DATA_DIR = path.join(root, 'data');

const PORT = Number(process.env.PORT || 8788);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function send(res, status, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(text);
}

function serveFile(res, filePath, urlPath) {
  let stream;
  try {
    stream = fs.createReadStream(filePath);
  } catch {
    send(res, 500, '读取文件失败：' + urlPath);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  // 词库 JSON 很大（合计约 11MB），让浏览器缓存住；页面三件套不缓存，改完刷新即生效
  const isAsset = urlPath.startsWith('/data/') || urlPath.startsWith('/icons/') || ext === '.png' || ext === '.svg';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=3600' : 'no-cache',
    'Content-Length': fs.statSync(filePath).size,
  });
  stream.pipe(res);
  stream.on('error', () => res.end());
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, '只支持 GET');
    return;
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    send(res, 400, '地址不合法');
    return;
  }
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  // 词库放在项目根的 data/，页面里用 data/xxx.json 取；其它资源都在 public/
  const baseDir = urlPath.startsWith('/data/') ? DATA_DIR : PUBLIC_DIR;
  const rel = urlPath.startsWith('/data/') ? urlPath.slice('/data'.length) : urlPath;
  const filePath = path.join(baseDir, path.normalize(rel).replace(/^([/\\])+/, ''));

  if (!filePath.startsWith(baseDir)) {
    send(res, 403, '越界访问');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      if (urlPath === '/app.js') {
        send(res, 500, 'public/app.js 还没生成，先在项目根执行：npm run build');
        return;
      }
      send(res, 404, '404 没有这个文件：' + urlPath);
      return;
    }
    serveFile(res, filePath, urlPath);
  });
});

server.listen(PORT, HOST, () => {
  console.log('四级背词台 已启动 http://' + HOST + ':' + PORT);
  if (HOST === '0.0.0.0') {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const item of list || []) {
        if (item.family === 'IPv4' && !item.internal) console.log('  手机同一 WiFi 打开：http://' + item.address + ':' + PORT);
      }
    }
  }
  console.log('  按 Ctrl+C 停止');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
  });
}

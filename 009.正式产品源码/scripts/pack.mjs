/**
 * 打包：生成一个「丢到任何静态托管都能跑」的 dist/ 目录（也用于安卓 / 桌面壳打包）。
 *
 *   npm run pack  →  dist/
 *                     index.html  styles.css  app.js  xlsx.js  sw.js  manifest.webmanifest
 *                     icons/  data/
 *
 * 开发时词库在项目根的 data/，由 src/server.js 提供 /data/*；打包后 data/ 直接放进 dist/，
 * 页面里用的相对路径 data/xxx.json 在两种情况下都成立，所以不需要改代码。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const copy = (from, to) => {
  const target = to ?? path.basename(from);
  fs.cpSync(path.join(root, from), path.join(dist, target), { recursive: true });
  console.log('  + ' + target);
};

copy('public/index.html');
copy('public/styles.css');
copy('public/app.js');
copy('public/xlsx.js');
copy('public/sw.js');
copy('public/manifest.webmanifest');
copy('public/icons');
copy('data');

const files = [];
const walk = (dir) => {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) walk(full);
    else files.push(full);
  }
};
walk(dist);

const total = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
console.log('\ndist/ 打包完成：' + files.length + ' 个文件，合计 ' + (total / 1024 / 1024).toFixed(1) + ' MB');
console.log('用法：把 dist/ 整个目录丢到任意静态托管（nginx / 对象存储 / GitHub Pages）即可；手机浏览器打开后「加到主屏」就是 App。');

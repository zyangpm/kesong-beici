/**
 * 构建：把 src/web/01..09 九个前端模块按文件名顺序拼成 public/app.js。
 *
 * 为什么是「拼接」而不是 ES Module：
 * 原产品是一个 <script> 里的单文件程序，顶层 const/let/function 共享同一个作用域；
 * 按顺序拼接能 100% 保证作用域、提升（hoisting）、执行顺序与原文件完全一致，
 * 拆模块只为「读代码时找得到地方」，不改变任何运行时行为。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src', 'web');
const outFile = path.join(root, 'public', 'app.js');

const files = fs
  .readdirSync(srcDir)
  .filter((f) => /^\d{2}-[a-z]+\.js$/.test(f))
  .sort();

if (files.length === 0) {
  console.error('src/web 下没有找到模块文件，构建中止');
  process.exit(1);
}

const parts = files.map((name) => ({
  name,
  code: fs.readFileSync(path.join(srcDir, name), 'utf8').replace(/\n$/, '') + '\n',
}));

const banner = [
  '/*! 四级背词台 · app.js（构建产物，不要直接改这个文件）',
  ' *  源码   ：src/web/01-data.js … 09-tools.js，按文件名顺序拼接',
  ' *  构建   ：npm run build',
  ' *  生成   ：' + new Date().toISOString(),
  ' *  说明   ：九个模块共享同一个全局作用域，等价于原来那份单文件程序。',
  ' */',
  '',
].join('\n');

const body = parts
  .map((p) => `/* ---------- ${p.name} ---------- */\n${p.code}`)
  .join('\n');

fs.writeFileSync(outFile, banner + body, 'utf8');

// 语法自检：按浏览器的「非严格模式」编译一遍（原程序里有个同名函数声明，严格模式会报重复声明）
try {
  new Function(banner + body);
} catch (err) {
  console.error('构建产物语法错误：' + err.message);
  process.exit(1);
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log('构建完成 → public/app.js  ' + kb(Buffer.byteLength(banner + body)) + '，共 ' + parts.length + ' 个模块：');
for (const p of parts) console.log('  · ' + p.name.padEnd(14) + kb(Buffer.byteLength(p.code)));

#!/usr/bin/env node
/**
 * 零依赖构建脚本。
 * 把 src/meta.txt（油猴元数据头）与 src/modules/*.js（按文件名排序）拼接进一个
 * IIFE，输出可直接安装的用户脚本 dist/github-ai-translate.user.js。
 *
 * 用法：node build.js [--check]
 *   --check  仅做语法检查（构建后用 node --check 验证产物）
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const META = path.join(ROOT, 'src', 'meta.txt');
const MODULES_DIR = path.join(ROOT, 'src', 'modules');
const OUT = path.join(ROOT, 'dist', 'github-ai-translate.user.js');

function build() {
  const meta = fs.readFileSync(META, 'utf8').trimEnd();

  const files = fs
    .readdirSync(MODULES_DIR)
    .filter((f) => f.endsWith('.js'))
    .sort(); // 00-、01- … 前缀保证顺序

  const parts = files.map((f) => {
    const code = fs.readFileSync(path.join(MODULES_DIR, f), 'utf8').trimEnd();
    return `  // ---- module: ${f} ----\n${indent(code, 2)}`;
  });

  const banner =
    '// 本文件由 build.js 自动生成，请勿直接编辑；源码在 src/modules/，修改后运行 `npm run build`。';

  const output =
    `${meta}\n\n${banner}\n\n/* eslint-disable */\n(function () {\n  'use strict';\n\n` +
    parts.join('\n\n') +
    `\n})();\n`;

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, output, 'utf8');

  // 语法校验产物
  execSync(`node --check "${OUT}"`, { stdio: 'inherit' });

  const kb = (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1);
  console.log(`✓ 构建完成：${path.relative(ROOT, OUT)}（${files.length} 个模块，${kb} KB）`);
}

function indent(code, n) {
  const pad = ' '.repeat(n);
  return code
    .split('\n')
    .map((line) => (line.length ? pad + line : line))
    .join('\n');
}

build();

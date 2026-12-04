// 内联像素胸像与表情 overlay，生成 client.js
const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const sprites = path.join(dir, 'sprites');

const toUri = (buf) => 'data:image/png;base64,' + buf.toString('base64');

const bust = fs.readFileSync(path.join(sprites, 'bust-pixel.png'));

const faceFiles = fs.readdirSync(sprites).filter((f) => f.startsWith('face-') && f.endsWith('.png')).sort();
const faces = faceFiles.map((f) => {
  const name = f.replace(/^face-/, '').replace(/\.png$/, '');
  const buf = fs.readFileSync(path.join(sprites, f));
  return `      ${name}: '${toUri(buf)}',`;
}).join('\n');

const tpl = fs.readFileSync(path.join(dir, 'client.template.js'), 'utf8');
const out = tpl
  .replace('__BUST__', toUri(bust))
  .replace('__FACES__', '{\n' + faces + '\n    }');

if (out.includes('__BUST__') || out.includes('__FACES__')) {
  throw new Error('placeholder left in output');
}

// 统一 LF 写出：模板在 Windows 上可能带 CRLF，混进产物后
// 「构建产物与提交一致」这条 CI 检查会永远失败，也分不清是不是忘了跑构建。
const lf = out.split('\r\n').join('\n');
fs.writeFileSync(path.join(dir, 'client.js'), lf, 'utf8');
const faceBytes = faceFiles.reduce((s, f) => s + fs.statSync(path.join(sprites, f)).size, 0);
console.log(
  'client.js', (out.length / 1024).toFixed(1), 'KB',
  '| bust', (bust.length / 1024).toFixed(1), 'KB',
  '| faces', faceFiles.length, (faceBytes / 1024).toFixed(1), 'KB',
);

// 从 bilibili 搜索 JSON / 360 / 搜狗 HTML 里抽正文片段
const fs = require('node:fs');

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

let report = '';

// 1) bilibili 专栏搜索
try {
  const json = JSON.parse(fs.readFileSync('bili-search.json', 'utf8'));
  const items = (json.data && json.data.result) || [];
  report += `\n===== bilibili 专栏搜索 (${items.length}) =====\n`;
  for (const it of items.slice(0, 10)) {
    report += `· [${it.id}] ${String(it.title || '').replace(/<[^>]+>/g, '')}\n`;
    report += '  ' + String(it.desc || '').replace(/<[^>]+>/g, '').slice(0, 300) + '\n';
  }
} catch (err) {
  report += '\nbilibili parse failed: ' + err.message + '\n';
}

// 2) HTML 搜索页：按关键词抓上下文
for (const [file, label] of [['so.html', '360搜索'], ['sogou.html', '搜狗']]) {
  if (!fs.existsSync(file)) continue;
  const text = stripHtml(fs.readFileSync(file, 'utf8'));
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 12);
  const hits = [];
  for (const line of lines) {
    if (/三笠|阿克曼/.test(line) && /性格|话|冷|艾伦|台词|台词|寡言|沉默|直率/.test(line)) hits.push(line);
  }
  report += `\n===== ${label} (${hits.length} hits) =====\n`;
  for (const h of hits.slice(0, 25)) report += '· ' + h.slice(0, 320) + '\n';
}

fs.writeFileSync('research.md', report, 'utf8');
console.log('research.md', report.length, 'chars');

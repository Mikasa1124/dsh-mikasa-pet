// 从 bilibili 专栏 JSON 和搜狗台词页里抽段落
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

for (const id of ['3330682', '2962550']) {
  const file = `bili-art-${id}.json`;
  if (!fs.existsSync(file)) continue;
  try {
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    const data = json.data || {};
    const text = stripHtml(String(data.content || ''));
    const paras = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 20);
    const keep = paras.filter((p) => /性格|寡言|冷静|沉默|话|温柔|艾伦|执念|保护|直率|冷淡|情绪/.test(p));
    report += `\n===== bilibili ${id} ${data.title || ''} (${keep.length}/${paras.length}) =====\n`;
    for (const p of keep.slice(0, 14)) report += '· ' + p.slice(0, 300) + '\n';
  } catch (err) {
    report += `\nbili ${id} failed: ${err.message}\n`;
  }
}

if (fs.existsSync('sogou-lines.html')) {
  const text = stripHtml(fs.readFileSync('sogou-lines.html', 'utf8'));
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 8);
  const hits = lines.filter((l) => /三笠/.test(l) && /[「“"]|台词|语录|说/.test(l));
  report += `\n===== 搜狗台词 (${hits.length}) =====\n`;
  for (const h of hits.slice(0, 30)) report += '· ' + h.slice(0, 300) + '\n';
}

fs.writeFileSync('research2.md', report, 'utf8');
console.log('research2.md', report.length, 'chars');

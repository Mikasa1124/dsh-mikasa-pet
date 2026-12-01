// 解析 Bing RSS：标题 / 链接 / 摘要
const fs = require('node:fs');

function pick(block, tag) {
  const start = block.indexOf('<' + tag + '>');
  if (start < 0) return '';
  const end = block.indexOf('</' + tag + '>', start);
  if (end < 0) return '';
  return block
    .slice(start + tag.length + 2, end)
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parse(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf('<item>', from);
    if (start < 0) break;
    const end = text.indexOf('</item>', start);
    if (end < 0) break;
    const block = text.slice(start, end);
    out.push({ title: pick(block, 'title'), link: pick(block, 'link'), desc: pick(block, 'description') });
    from = end + 7;
  }
  return out;
}

const files = process.argv.slice(2);
let report = '';
for (const file of files) {
  const items = parse(file);
  report += '\n===== ' + file + ' (' + items.length + ') =====\n';
  for (const it of items) {
    report += '· ' + it.title + '\n';
    if (it.link) report += '  ' + it.link + '\n';
    report += '  ' + it.desc.slice(0, 260) + '\n';
  }
}
fs.writeFileSync('rss-out.md', report, 'utf8');
console.log('wrote rss-out.md', report.length, 'chars');

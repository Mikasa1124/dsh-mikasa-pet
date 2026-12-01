// 用真实 provider 验证新人设：从 index.js 里直接取 MIKASA_SYSTEM，跑多轮对话
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const key = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];

const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const m = /const MIKASA_SYSTEM = (\[[\s\S]*?\]\.join\('\\n'\));/.exec(src);
if (!m) throw new Error('MIKASA_SYSTEM not found');
const SYSTEM = eval(m[1]); // 本地文件里的字面量数组，安全
console.log('--- system prompt (' + SYSTEM.length + ' chars) ---');
console.log(SYSTEM);
console.log('--- dialogue ---');

const TURNS = [
  '我是你什么人',
  '你有点冷淡啊',
  '我今天被老板夸了',
  '我今晚想再撑两个小时',
  '你喜欢我吗',
  '我走了啊',
];

async function call(messages, maxTokens = 900, attempt = 1) {
  const started = Date.now();
  let res;
  try {
    res = await fetch('http://117.50.83.162:4000/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: 'ym-code-pro', messages, max_tokens: maxTokens, temperature: 0.85 }),
    });
  } catch (err) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 700 * attempt));
      return call(messages, maxTokens, attempt + 1);
    }
    throw err;
  }
  const json = await res.json();
  const choice = (json.choices && json.choices[0]) || {};
  return {
    status: res.status,
    ms: Date.now() - started,
    content: (choice.message && choice.message.content) || '',
    finish: choice.finish_reason,
    usage: json.usage || null,
  };
}

(async () => {
  const history = [{ role: 'system', content: SYSTEM }];
  let total = 0;
  for (const text of TURNS) {
    history.push({ role: 'user', content: text });
    const out = await call(history);
    total += (out.usage && out.usage.total_tokens) || 0;
    console.log(`他：${text}`);
    console.log(`笠：${out.content}   [${out.ms}ms · ${out.usage && out.usage.total_tokens} tok · ${out.finish}]`);
    console.log('');
    history.push({ role: 'assistant', content: out.content });
  }
  console.log('累计', total, 'tok');
})();

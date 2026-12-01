// 复现「empty reply」：这句话模型把预算全花在思考上了吗？
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const key = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];
const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const SYSTEM = eval(/const MIKASA_SYSTEM = (\[[\s\S]*?\]\.join\('\\n'\));/.exec(src)[1]);

async function call(messages, maxTokens, attempt = 1) {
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
      await new Promise((r) => setTimeout(r, 600 * attempt));
      return call(messages, maxTokens, attempt + 1);
    }
    throw err;
  }
  const json = await res.json();
  const choice = (json.choices && json.choices[0]) || {};
  const msg = choice.message || {};
  return {
    ms: Date.now() - started,
    finish: choice.finish_reason,
    content: msg.content || '',
    reasoning: msg.reasoning_content || '',
    usage: json.usage || null,
  };
}

(async () => {
  const text = process.argv[2] || '我是你什么人';
  const history = [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }];
  for (const budget of [800, 1200, 2000]) {
    try {
      const out = await call(history, budget);
      console.log(`\n[${text}] max_tokens=${budget} finish=${out.finish} ${out.ms}ms`);
      console.log('  content  :', JSON.stringify(out.content));
      console.log('  reasoning:', JSON.stringify(out.reasoning.slice(0, 100)) + (out.reasoning.length > 100 ? '…' : '') + ` (${out.reasoning.length} 字)`);
      console.log('  usage    :', JSON.stringify(out.usage));
    } catch (err) {
      console.log(`\n[${text}] max_tokens=${budget} FAILED: ${err.message}`);
    }
  }
})();

// 量一下「深度问题」的思考开销：改了提示词之后还慢不慢
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const key = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];
const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const SYSTEM = eval(/const MIKASA_SYSTEM = (\[[\s\S]*?\]\.join\('\\n'\));/.exec(src)[1]);

async function call(text, budget, attempt = 1) {
  const started = Date.now();
  let res;
  try {
    res = await fetch('http://117.50.83.162:4000/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: 'ym-code-pro',
        max_tokens: budget,
        temperature: 0.85,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: text },
        ],
      }),
    });
  } catch (err) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 600 * attempt));
      return call(text, budget, attempt + 1);
    }
    throw err;
  }
  const json = await res.json();
  const choice = (json.choices && json.choices[0]) || {};
  const msg = choice.message || {};
  const u = json.usage || {};
  return {
    ms: Date.now() - started,
    finish: choice.finish_reason,
    content: msg.content || '',
    reasoningTokens: (u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) || 0,
    outputTokens: u.completion_tokens || 0,
  };
}

(async () => {
  const text = '我是你什么人';
  for (let i = 1; i <= 3; i++) {
    const out = await call(text, 1500);
    console.log(
      `#${i} ${out.ms}ms finish=${out.finish} out=${out.outputTokens}tok(思考${out.reasoningTokens}) → ${JSON.stringify(out.content)}`,
    );
  }
})();

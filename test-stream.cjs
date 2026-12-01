// 用 stream:true 复现 DSH 的调用方式，看 content 到底有没有流出来
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const key = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];
const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const SYSTEM = eval(/const MIKASA_SYSTEM = (\[[\s\S]*?\]\.join\('\\n'\));/.exec(src)[1]);

(async () => {
  const text = process.argv[2] || '我是你什么人';
  const res = await fetch('http://117.50.83.162:4000/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model: 'ym-code-pro',
      stream: true,
      max_tokens: 800,
      temperature: 0.85,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: text },
      ],
    }),
  });
  console.log('status', res.status);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let content = '';
  let reasoning = '';
  const keys = new Map();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') {
        console.log('-- [DONE] --');
        continue;
      }
      let json;
      try {
        json = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = (json.choices && json.choices[0] && json.choices[0].delta) || {};
      for (const k of Object.keys(delta)) keys.set(k, (keys.get(k) || 0) + 1);
      if (typeof delta.content === 'string') content += delta.content;
      if (typeof delta.reasoning_content === 'string') reasoning += delta.reasoning_content;
      if (json.usage) console.log('usage:', JSON.stringify(json.usage));
      const fr = json.choices && json.choices[0] && json.choices[0].finish_reason;
      if (fr) console.log('finish_reason:', fr);
    }
  }
  console.log('delta keys:', JSON.stringify([...keys.entries()]));
  console.log('content  :', JSON.stringify(content));
  console.log('reasoning:', JSON.stringify(reasoning.slice(0, 80)) + ` (${reasoning.length} 字)`);
})();

// 日常对话感测试：连续多轮，看会不会摆烂成「我在。」
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const KEY = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];
const ENDPOINT = 'http://117.50.83.162:4000/v1/chat/completions';

const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const SYSTEM = eval(/const MIKASA_SYSTEM = (\[[\s\S]*?\]\.join\('\\n'\));/.exec(src)[1]);

const TURNS = [
  '1+1',
  '我能和你聊什么',
  '今天上班好无聊',
  '我同事老抢我活',
  '你猜我现在在干嘛',
  '给我讲个你的事',
  '我好饿',
  '你会不会觉得我很烦',
];

async function ask(history, attempt = 1) {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + KEY },
      body: JSON.stringify({
        model: 'ym-code-pro',
        max_tokens: 1500,
        temperature: 0.85,
        messages: [{ role: 'system', content: SYSTEM }].concat(history),
      }),
    });
    const json = await res.json();
    const msg = (json.choices && json.choices[0] && json.choices[0].message) || {};
    return msg.content || '';
  } catch (err) {
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 700));
      return ask(history, attempt + 1);
    }
    throw err;
  }
}

(async () => {
  const history = [];
  let total = 0;
  for (const text of TURNS) {
    history.push({ role: 'user', content: text });
    const reply = (await ask(history)).trim();
    history.push({ role: 'assistant', content: reply });
    const chars = reply.replace(/\s/g, '').length;
    total += chars;
    console.log(`他：${text}\n笠：${reply}    [${chars} 字]`);
    if (history.length > 16) history.splice(0, 2);
  }
  console.log(`\n八轮平均 ${(total / TURNS.length).toFixed(1)} 字`);
})();

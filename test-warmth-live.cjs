// 端到端：走真实路由 + 真实模型，看 0/2/4 三档语气差多少
const fs = require('node:fs');
const path = require('node:path');

const yaml = fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', '.credentials.yaml'), 'utf8');
const KEY = /YM_CODE_PRO_API_KEY:\s*(\S+)/.exec(yaml)[1];
const ENDPOINT = 'http://117.50.83.162:4000/v1/chat/completions';

// 假 llm 服务：把 llm.stream() 的调用翻成真实 HTTP 流式请求
const llm = {
  async *stream(options) {
    const messages = [{ role: 'system', content: options.system }].concat(
      options.messages.map((m) => ({ role: m.role, content: m.content[0].text })),
    );
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + KEY },
      body: JSON.stringify({ model: 'ym-code-pro', stream: true, max_tokens: options.maxTokens, temperature: 0.85, messages }),
    });
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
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
        if (payload === '[DONE]') continue;
        let json;
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        const delta = (json.choices && json.choices[0] && json.choices[0].delta) || {};
        const fr = json.choices && json.choices[0] && json.choices[0].finish_reason;
        if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
          yield { type: 'reasoning-delta', index: 0, text: delta.reasoning_content };
        }
        if (typeof delta.content === 'string' && delta.content) {
          yield { type: 'text-delta', index: 0, text: delta.content };
        }
        if (json.usage) yield { type: 'usage', usage: json.usage };
        if (fr) yield { type: 'finish', finish: { kind: fr === 'length' ? 'length' : 'stop' } };
      }
    }
  },
};

(async () => {
  const mod = await import('./index.js');
  const routes = new Map();
  mod.apply({
    get: (n) => ({ agentDefaultModel: { currentSelection: () => ({ provider: 'ym-code-pro', model: 'ym-code-pro' }) }, llm })[n],
    connection: { fetch: { register: (o) => (routes.set(o.path, o), () => {}) } },
    effect: (fn) => fn(),
  });
  const chat = routes.get('/api/mikasa-pet.chat');

  const ask = async (text, warmth) => {
    const started = Date.now();
    const res = await chat.fetch(new Request('http://localhost/x', {
      method: 'POST',
      body: JSON.stringify({ messages: [{ role: 'user', text }], warmth }),
    }));
    const data = await res.json();
    return { reply: data.reply, fallback: data.fallback, ms: Date.now() - started };
  };

  for (const text of ['我今天好累', '你喜欢我吗']) {
    console.log(`\n===== 他：${text} =====`);
    for (const warmth of [0, 1, 2, 3, 4]) {
      const out = await ask(text, warmth);
      console.log(`  温度${warmth} → ${JSON.stringify(out.reply)}${out.fallback ? ' [兜底]' : ''}  ${out.ms}ms`);
    }
  }
})();

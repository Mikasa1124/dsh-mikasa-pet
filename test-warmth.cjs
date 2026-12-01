// 联调：温度档位有没有真的改到 system prompt，并且 4 档跑出来语气不同
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const mod = await import('./index.js');
  const routes = new Map();
  const captured = [];
  const services = {
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
    llm: {
      async *stream(options) {
        captured.push(options.system);
        yield { type: 'text-delta', index: 0, text: 'ok' };
        yield { type: 'finish', finish: { kind: 'stop' } };
      },
    },
  };
  mod.apply({
    get: (n) => services[n],
    connection: { fetch: { register: (o) => (routes.set(o.path, o), () => {}) } },
    effect: (fn) => fn(),
  });
  const chat = routes.get('/api/mikasa-pet.chat');

  for (const warmth of [undefined, 0, 1, 2, 3, 4, 9, -3, 'x']) {
    captured.length = 0;
    const body = warmth === undefined
      ? { messages: [{ role: 'user', text: '在吗' }] }
      : { messages: [{ role: 'user', text: '在吗' }], warmth };
    const res = await chat.fetch(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }));
    const data = await res.json();
    const sys = captured[0] || '';
    const tail = sys.slice(sys.indexOf('【今晚的温度') >= 0 ? sys.indexOf('【今晚的温度') : sys.length);
    const header = sys.includes('【今晚的温度') ? tail.split('\n')[0] : '(默认，无修饰)';
    console.log(
      `warmth=${String(warmth).padEnd(9)} status=${res.status} systemChars=${String(sys.length).padEnd(5)} 头: ${header}`,
    );
  }
})();

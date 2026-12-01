// 上游「挂住」时应该被看门狗砍掉并重发，而不是让用户干等
process.env.DSH_MIKASA_IDLE_MS = '300';

(async () => {
  const mod = await import('./index.js');
  const routes = new Map();
  const ctx = {
    get: (name) => services[name],
    connection: { fetch: { register: (opts) => (routes.set(opts.path, opts), () => {}) } },
    effect: (fn) => fn(),
  };
  const services = {
    agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
    llm: {
      async *stream(options) {
        // 第一次调用：一直不说话（模拟挂住的 socket），只能被 abort 打断
        if (!globalThis.__stalled) {
          globalThis.__stalled = true;
          console.log('[stall-test] 第一次调用故意卡住');
          await new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(new Error('aborted by watchdog')));
          });
        }
        console.log('[stall-test] 第二次调用正常返回');
        yield { type: 'text-delta', index: 0, text: '……刚才走神了。' };
        yield { type: 'finish', finish: { kind: 'stop' } };
      },
    },
  };

  mod.apply(ctx);
  const started = Date.now();
  const res = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '你有点冷淡啊' }] }),
  }));
  const data = await res.json();
  console.log('status', res.status, `${Date.now() - started}ms`, JSON.stringify(data));
})();

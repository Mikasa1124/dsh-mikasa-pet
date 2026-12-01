// 校验 host 路由：注入假 ctx，直接调用处理函数
(async () => {
  const mod = await import('./index.js');
  const routes = new Map();
  const ctx = {
    connection: {
      fetch: {
        register(opts) {
          routes.set(opts.path, opts.fetch);
          return () => routes.delete(opts.path);
        },
      },
    },
    effect(fn) {
      return fn();
    },
    get() {
      return undefined;
    },
  };
  mod.apply(ctx);
  const handler = routes.get('/api/mikasa-pet.usage');
  if (!handler) throw new Error('route not registered: ' + [...routes.keys()].join(','));
  const res = await handler(new Request('http://localhost/api/mikasa-pet.usage'));
  const data = await res.json();
  console.log('status', res.status);
  console.log(JSON.stringify(data, null, 2));
  const started = Date.now();
  await handler(new Request('http://localhost/api/mikasa-pet.usage'));
  console.log('second call (cached) ms:', Date.now() - started);
})();

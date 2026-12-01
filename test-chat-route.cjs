// 校验聊天路由：用假 llm / agentDefaultModel 走一遍
(async () => {
  const mod = await import('./index.js');
  const routes = new Map();

  const makeCtx = (services) => ({
    get(name) {
      return services[name];
    },
    connection: {
      fetch: {
        register(opts) {
          routes.set(opts.path, opts);
          return () => routes.delete(opts.path);
        },
      },
    },
    effect(fn) {
      return fn();
    },
  });

  const fakeLlm = {
    async *stream(options) {
      console.log('[llm] options keys:', Object.keys(options).join(','));
      console.log('[llm] provider/model:', options.provider, options.model, 'maxTokens:', options.maxTokens);
      console.log('[llm] system head:', options.system.split('\n')[0].slice(0, 24));
      console.log('[llm] messages:', JSON.stringify(options.messages));
      console.log('[llm] signal aborted?', options.signal.aborted);
      yield { type: 'block-start', index: 0, block: { type: 'text' } };
      yield { type: 'text-delta', index: 0, text: '……嗯。' };
      yield { type: 'text-delta', index: 0, text: '你回来了。' };
      yield { type: 'usage', usage: { inputTokens: 120, outputTokens: 12, totalTokens: 132 } };
      yield { type: 'finish', finish: { kind: 'stop' } };
    },
  };

  const noModel = { currentSelection: () => ({ provider: '', model: '' }) };
  const goodModel = { currentSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-v4-flash' }) };

  // 1) 正常
  mod.apply(makeCtx({ llm: fakeLlm, agentDefaultModel: goodModel }));
  const chat = routes.get('/api/mikasa-pet.chat');
  console.log('routes:', [...routes.keys()].join(', '));
  const ok = await chat.fetch(new Request('http://localhost/api/mikasa-pet.chat', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '在吗' }] }),
  }));
  console.log('ok status', ok.status, JSON.stringify(await ok.json()));

  // 2) 没有选模型
  routes.clear();
  mod.apply(makeCtx({ llm: fakeLlm, agentDefaultModel: noModel }));
  const noRoute = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '在吗' }] }),
  }));
  console.log('no-model status', noRoute.status, JSON.stringify(await noRoute.json()));

  // 3) 没有 llm 服务
  routes.clear();
  mod.apply(makeCtx({ agentDefaultModel: goodModel }));
  const noLlm = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '在吗' }] }),
  }));
  console.log('no-llm status', noLlm.status, JSON.stringify(await noLlm.json()));

  // 4) 坏 JSON / 空历史
  routes.clear();
  mod.apply(makeCtx({ llm: fakeLlm, agentDefaultModel: goodModel }));
  const bad = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: 'not-json',
  }));
  console.log('bad-json status', bad.status, JSON.stringify(await bad.json()));
  const empty = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [] }),
  }));
  console.log('empty status', empty.status, JSON.stringify(await empty.json()));

  // 5) 正文全空（只有思考片段）→ 应走兜底台词，仍是 200
  const thinkingOnlyLlm = {
    async *stream(options) {
      console.log('[fallback-test] budget:', options.maxTokens);
      yield { type: 'reasoning-delta', index: 0, text: '（他问这个……）' };
      yield { type: 'reasoning-delta', index: 0, text: '（说不出口。）' };
      yield { type: 'usage', usage: { inputTokens: 700, outputTokens: 40, totalTokens: 740 } };
      yield { type: 'finish', finish: { kind: 'stop' } };
    },
  };
  routes.clear();
  mod.apply(makeCtx({ llm: thinkingOnlyLlm, agentDefaultModel: goodModel }));
  const fb = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '我是你什么人' }] }),
  }));
  console.log('thinking-only status', fb.status, JSON.stringify(await fb.json()));

  // 6) 上游直接抛错一次 → 应重试一次后成功
  let throws = 1;
  const flakyLlm = {
    async *stream(options) {
      if (throws-- > 0) throw new Error('read ECONNRESET');
      yield { type: 'text-delta', index: 0, text: '重试成功。' };
      yield { type: 'finish', finish: { kind: 'stop' } };
    },
  };
  routes.clear();
  mod.apply(makeCtx({ llm: flakyLlm, agentDefaultModel: goodModel }));
  const retried = await routes.get('/api/mikasa-pet.chat').fetch(new Request('http://localhost/x', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', text: '在吗' }] }),
  }));
  console.log('retry status', retried.status, JSON.stringify(await retried.json()));
})();

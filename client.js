// —— 自检探针：bundle 没跑起来 / 组件炸了，都要在页面上留下可见证据 ——
(function () {
  var boot = { loaded: false, errors: [] };
  window.__mikasaBoot = boot;
  function record(text) {
    try {
      boot.errors.push(String(text).slice(0, 400));
      if (boot.errors.length > 6) boot.errors.shift();
    } catch (err) { /* ignore */ }
  }
  window.addEventListener('error', function (e) {
    if (!e) return;
    var where = e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '';
    record((e.message || 'error') + where);
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    record('promise: ' + (r && r.message ? r.message : String(r)));
  });
  function paint() {
    try {
      if (!document.body) return;
      if (window.__mikasaBoot.loaded && document.querySelector('.mikasa-pet')) return;
      // 她自己躲起来了（只剩那枚「笠」）或兜底副本在撑场：不算异常，别弹诊断框
      if (document.querySelector('.mikasa-pet-ghost') || document.querySelector('.mikasa-pet-fallback')) return;
      if (document.getElementById('mikasa-diag')) return;
      var box = document.createElement('div');
      box.id = 'mikasa-diag';
      box.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483647;max-width:min(560px,82vw);'
        + 'background:#2a1113;color:#ffd9d9;border:1px solid #b5343c;border-radius:8px;'
        + 'padding:8px 26px 8px 10px;font:11px/1.5 ui-monospace,Consolas,monospace;'
        + 'white-space:pre-wrap;box-shadow:0 10px 30px rgba(0,0,0,.5)';
      box.textContent = '三笠没出来\n'
        + 'bundle: ' + (window.__mikasaBoot.loaded ? '已执行' : '没执行（宿主没下发这个 bundle）') + '\n'
        + 'dom: ' + (document.querySelector('.mikasa-pet') ? '在' : '不在') + '\n'
        + (window.__mikasaBoot.errors.length ? window.__mikasaBoot.errors.join('\n') : '(没捕获到报错)');
      var close = document.createElement('span');
      close.textContent = '×';
      close.style.cssText = 'position:absolute;right:7px;top:3px;cursor:pointer;color:#ff9a9a;font-size:13px';
      close.onclick = function () { box.remove(); };
      box.appendChild(close);
      document.body.appendChild(box);
    } catch (err) { /* ignore */ }
  }
  // —— 宿主黑匣子：bundle 里的每一步都报一次，页面上看不到也能事后查 ——
  function beacon(ev, extra) {
    try {
      var body = { ev: ev, at: Date.now() };
      if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k];
      if (typeof fetch === 'function') {
        fetch('api/mikasa-pet.diag', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          keepalive: true,
        }).catch(function () { /* ignore */ });
      }
    } catch (err) { /* ignore */ }
  }
  window.__mikasaBeacon = beacon;
  beacon('bundle-exec', { href: (function () { try { return String(window.location.href).slice(0, 160); } catch (e) { return ''; } })() });

  function ready() {
    try {
      // 兜底副本不算「在」：它没有真正的组件逻辑，不能被它骗过去
      var el = document.querySelector('.mikasa-pet-img') || document.querySelector('.mikasa-pet:not(.mikasa-pet-fallback)');
      if (!el) return false;
      // 在视口里才算「在」：贴在屏幕外的那种，兜底也要接手
      var r = el.getBoundingClientRect();
      return r.width > 8 && r.height > 8
        && r.right > 8 && r.bottom > 8
        && r.left < window.innerWidth - 8 && r.top < window.innerHeight - 8;
    } catch (err) { return false; }
  }

  // 兜底：slot 注册/渲染哪一环掉了，就用纯 DOM 把她挂上去 —— 保证「人还在」
  function plainFallback() {
    try {
      if (ready()) return true;
      var art = window.__mikasaArt;
      if (!art || !art.bust) { record('fallback: 没有图片数据'); return false; }
      var stage = document.createElement('div');
      stage.className = 'mikasa-pet mikasa-pet-fallback';
      stage.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:2147483000;'
        + 'width:' + Math.round(244 * 0.55) + 'px;height:' + Math.round(300 * 0.55) + 'px;'
        + 'cursor:grab;touch-action:none;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))';
      var bust = document.createElement('img');
      bust.src = art.bust;
      bust.style.cssText = 'width:100%;height:100%;display:block;image-rendering:pixelated';
      stage.appendChild(bust);
      var face = art.faces && art.faces.neutral;
      if (face) {
        var f = document.createElement('img');
        f.src = face;
        f.style.cssText = 'position:absolute;left:' + (58 / 244 * 100).toFixed(3) + '%;top:' + (136 / 300 * 100).toFixed(3)
          + '%;width:' + (146 / 244 * 100).toFixed(3) + '%;height:' + (84 / 300 * 100).toFixed(3)
          + '%;image-rendering:pixelated;pointer-events:none';
        stage.appendChild(f);
      }
      document.body.appendChild(stage);

      var drag = null;
      stage.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        drag = { x: e.clientX, y: e.clientY, rect: stage.getBoundingClientRect() };
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      stage.addEventListener('pointermove', function (e) {
        if (!drag) return;
        if (e.buttons === 0) { drag = null; return; }
        // 兜底副本也要夹在视口内，否则一拖出去就再也找不回来
        var w = stage.offsetWidth;
        var h = stage.offsetHeight;
        var nx = Math.min(Math.max(drag.rect.left + e.clientX - drag.x, 0), Math.max(0, window.innerWidth - w));
        var ny = Math.min(Math.max(drag.rect.top + e.clientY - drag.y, 0), Math.max(0, window.innerHeight - h));
        stage.style.left = nx + 'px';
        stage.style.top = ny + 'px';
        stage.style.right = 'auto';
        stage.style.bottom = 'auto';
      });
      stage.addEventListener('pointerup', function () { drag = null; });
      stage.addEventListener('pointercancel', function () { drag = null; });
      stage.addEventListener('lostpointercapture', function () { drag = null; });

      beacon('fallback-mount', {});
      retireWhenReal();
      return true;
    } catch (err) {
      record('fallback: ' + ((err && err.message) || err));
      return false;
    }
  }

  // 兜底挂上之后，真正的那个如果姗姗来迟，就把兜底的撤掉，免得出现两只
  function retireWhenReal() {
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (tries > 60) { clearInterval(timer); return; }
      try {
        var real = document.querySelector('.mikasa-pet:not(.mikasa-pet-fallback) .mikasa-pet-img');
        if (!real) return;
        var r = real.getBoundingClientRect();
        if (!(r.width > 8 && r.height > 8)) return;
        var ghost = document.querySelector('.mikasa-pet-fallback');
        if (ghost) ghost.remove();
        clearInterval(timer);
        beacon('fallback-retire', {});
      } catch (err) { /* ignore */ }
    }, 500);
  }

  // 4s 还没画出正常的她：factory 跑过就兜底挂 DOM，factory 都没跑就弹诊断框
  setTimeout(function () {
    try {
      if (ready()) return;
      if (window.__mikasaBoot && window.__mikasaBoot.loaded) {
        beacon('fallback-trigger', {});
        plainFallback();
      } else {
        paint();
      }
    } catch (err) { /* ignore */ }
  }, 4000);
  setTimeout(paint, 8000);
})();

window.__ModuleLoader__.load({
  id: 'dsh-mikasa-pet',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    if (window.__mikasaBoot) window.__mikasaBoot.loaded = true;

    const POS_KEY = 'dsh-mikasa-pet:pos';
    const SLEEP_KEY = 'dsh-mikasa-pet:sleep';
    const SCALE_KEY = 'dsh-mikasa-pet:scale';
    const HIDDEN_KEY = 'dsh-mikasa-pet:hidden';
    const WARMTH_KEY0 = 'dsh-mikasa-pet:warmth';

    // —— 黑匣子：把 boot / mount / 报错 都报到宿主，落盘成日志 ——
    // 之所以要它：她「不见了」两次，而页面上什么证据都没留下。
    function beacon(ev, extra) {
      try {
        var body = { ev: ev, at: Date.now() };
        if (extra) {
          for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k];
        }
        if (typeof fetch === 'function') {
          fetch('api/mikasa-pet.diag', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            keepalive: true,
          }).catch(function () { /* ignore */ });
        }
      } catch (err) { /* ignore */ }
    }

    // ?mikasa=reset —— 一键把她叫回来：清掉隐藏/位置/缩放/温度所有本地状态
    try {
      var qs = String(window.location.search || '');
      if (qs.indexOf('mikasa=reset') >= 0) {
        [POS_KEY, SCALE_KEY, WARMTH_KEY0, SLEEP_KEY, HIDDEN_KEY].forEach(function (k) {
          try { window.localStorage.removeItem(k); } catch (e1) { /* ignore */ }
          try { window.sessionStorage.removeItem(k); } catch (e2) { /* ignore */ }
        });
        beacon('reset-flag', { href: String(window.location.href).slice(0, 200) });
      }
    } catch (err) { /* ignore */ }

    beacon('factory', { href: (function () { try { return String(window.location.href).slice(0, 200); } catch (e) { return ''; } })() });

    // build.cjs 注入 base64
    const SPRITE = 'data:image/png;base64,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';
    const FACES = {
      angry: 'data:image/png;base64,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',
      blink: 'data:image/png;base64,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',
      blush: 'data:image/png;base64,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',
      dizzy: 'data:image/png;base64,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',
      happy: 'data:image/png;base64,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',
      neutral: 'data:image/png;base64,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',
      sleep: 'data:image/png;base64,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',
      smug: 'data:image/png;base64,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',
      surprise: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJIAAABUCAMAAABeFJ4VAAACDVBMVEX/8+v/8u0uKS1GRUgCAQL+/PwEBAMAAAACAAH+qawFBAX///9GRUr98unBwMb8qav97+z6+fr9wqU+OztuMCQBAAO/vcIAAgH98e7NzND///3+paj/9u777+dUICECAQT4uLjAREvISE4uLC4sKS3BREgvKi6/QkYpJyn8vqMdGx306+UsKSs/FxcbGBr5v6CTNi7knJ76p6f/tbhCP0NfXF8xLDCPNipORkj//PP/+/dNS07GxMhVUlb79uqWTDwEAQL/rquWOjWKgH3/z7QxKC1EQUYUEhQNCgz/r7IhHiD79PH6ycklIyb00r6hoKDw7vDa0c4tKCyPNS4GAgT2wqr+wagzMDP64tMvKC0AAAIKCAljQkONcGx4dXr/yawjDw6UOTOUjYkHBgfHjZAQDhCRNC2dcG76q7D32ccjICMwKy8YFRjSysOSNi9ZV1ovLTASEBLp5+pDOz6PNzWaOTPFvLuSNiv66toqJyuUkpXms6JqLSwNDQ9LQkLm3tu1sriCgIUPBQXKkI1kYGWwi36mf3QcDAwtKC0qGBYoIyguKS67RUmHZ15PODWQjJIWCAiCMTJLISCXNzBAMi+/REgsKi+EgYigOTevR0t7Ly7ZnJznzMELAgNUKSfDR0+NipDDREs3NDibdXZrZ2uGgoiKNC6zSFCANjOsPT5cQkJwbHOKho3Vs62Ig4mk45v7AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAJwElEQVRo3u2ai1sTVxbAJ2WSO+aBIYqTIHTYklIJSFylahBjSlFoEF+EAGEVKMKqRMAKAlq1Plrdql0ftWurfWzbfT/+xj333Hsn80jCI8jS/fbXT/uZ3Dn3lzN3ztx7ZyRZMVCZyNy7FmgIBAIN6ehAtWTG4eugXwUC0Y5HxIXtM2On6t9AJseJqihES5EvhhuwWUPfQtxnCuCTFuDzNP1u+EsWIQdx7WChJJOSIoNSmgZM51EK+o7llFJMyW1WkhVUwlaBnJLD4UCl6oU0GgXSy1bSNAJZigINDdHzwRqG/lODxwK60hjP0uIpRv04UQoq+XikmoEGiAz0rUipr4Oz4KliOIPd3fgra/qiGDE6nDtxg5N7kX6u5MITx/oVSr4YRPEAVXEee7jjS6JZlNxNLJJFKZHpenSa8/6HnOPdQabkO884NnCan7hKd7NgSBFKA7zZ+YU4N7oiQn0ogp++QGRrlnggyfy5IsvEgotsaeVZEtRUvU/c2LpSy4h2PICL3KgKOqoRvfkZiGLBIoRSDMn2hUvHjQyRy7qSj2FU0jSZkVNq9fv92NSgNMSCufXgeZQgiCqrql3JpmhQsmepslK2Nr/h9PMrzJglZdn87ykZzpjxxDkszddRKW/zG63mmr1qJVk2D1P4hI3DMVAKdvvZwC6ixA93G5T0q+EMGeOjWrH1JxdUIpaLWf8EioCnFYnFimVJb96iK8UAOK7bkysCiq0/UkCJdCUjjGYXayOT7I4eJHLgpKBR8hVSItnfMe5Nx8RtRBx280wzj5UUAqST9xe5RPIquUhZaBtS/sklVsXc5KqnwlkBeLYRVk7c5EprASXVRT7t6EMajnGh6sZm4k5BLRojtzwViCdEMjL7wT+0sQ5DtnFmUCqntJmUqpxOJ1VyqTTB8hJKDel0ui9gUMqShAy1FJXoLc5pULoawv6WVoIsdRqzJJRwHLqKKGnk0+Eo3v/NWdJQ6U8iVIhUcqXf8w6Xk6V8SjIWRVfxLPE5iUlJ0+A4NyrxLK2dEmt1JbZCJfpLQOlWUSX3f0nJs5GUzMN7dUo4mMeoUgUvArLCh7ddySVqfOEsmYqAxq+UPEoqw1qXtkERUFgVvip+Wjn7BP62KkGPYkZGrzg6uY1GTUoww8uYThyv2Ma65LZM4WSmNF3xEXLiZktdP1JXNn0QmS5rZnU2mbUqqWT8M8GrhQHGgq40k00ikS3TB6eBg9MH+zlNn5xgHVZcFUquCLuDsCy5ybvsd1R5TkyXHfBSDiR5cshQHWPm84sWJRcZYauH4eGOhRid28bj8W5dqWUHnd5P1vd3slAKuX6AUxby0GsQej3OlYibdyPJuhIdyhXOEwdbyo5QvEkyhnNTbTy8iIQvWJW0TOc1usSKwvkaiPuMswWqdPnzQWQyq2GoMe1SGaclJC4eoaS4dzQhZiWn05NTihBa52C0dIWhISyw6m1KKulky75ooG+gGmx8vrhJ6TCyN8tCaeT66pSOsIPgxAmlOmgYDoe/6rEqyVQJF5vpNChJ+toWppVFlbx5lYxLy1+gUhgpohRYLyW8j2uZ6zN5rrghnEEp2aJKi7iiPty/VkoRvQj0JJMXKM1XYn6h5GJX9Tgf3g19eZR+jOBhyR7YVeFFoCQlb102QpfokWzTu5zpk7EgKsWO7+d19O6rY5wFm1LNP/hxd7d0suV+NlmSUpmXV7UjP4fa2kKUtsZqvlEU83CqulEknqtHQgn2fkKck/88opfIkpT0EnK3nN//tjXqOw81frpd5PfXBHE5BbsAOSddCW5jeGttu7XFa465UiWvVamNzRLKc0r67ho3oGs2KY8SOy50q6VUpRxcqVxXckjLRyhtC/2hxWvBokR+UUoVFiU8emNlyarkWF8lNu+DmYDXdOa8xuHtCDpWo0SvOMMA99pmAvmVunF27DwxfWO/mRs/0yy1AeWNDv+KlHh2Q/++vN8aNMSm492FlFzkN0fP1TJ+beNfjQK/tCLEYTWvXtqCntuDvZ07+hNdWuZV2rN7O2MT5T0Dm2pzc0WfT1oF1Ue3v2eF97Z7z2/zKhE3Vdq0OT+7a/XbxWqE4FhQ2m0Liz99UyEllSlxcu0Z22vjq8qNKUvmkDmWp2Tl/0rLVApuQKUi1WgrYwMpbd26tNP6KnGZ4k7rqpQzKea0nkrc49ASTksopfLMKktTOkTZQEqSriStmRIuH0tROnRIT9MaKal6ljYXvu2uRZbysmkzG94mJdz8TBmUUP6cgc1wQwmWOJb02LbfC0pu9gQsN5boiaNKmz9gbLdRK/njpV5x2/l07AML5/b8JB6MuZpgD7F+clIaolwnf3959g6j1sZRRyGlZdYl6agIde3OWRN3zr58pHShw1DXhZ6eC/BHegB89WAmorjYfnTnzWpfkEEnk/T/flhkl1S94/iaCDy+jF1UEolEKiFIJVypzpkmulPUVLfDrcgJcJBOvXE/HD61N4JPAGDP5dLNavoA2xEMOnxsMR2E/0q7x/GXBvz+1ouW54HQ4XhdE26ooRI+HRjkSoquFPNRA/25ukMs8Vc/ExCBmJL5pQqjEt3QokqDIGXKEihhBOuuQwnA8TTI0kqYpcPgtLSSVKoSjoVlKg3SUiCUYD8UxpLPvD4Soz0YLFEJs6TiYx2V8GcmVGkRN4xXpOQXSo5SoJcuKIEOkJAVtWCWTqHSpFHJb0EY+UsmBlnSGKpZCfKkK01S6vuTClfq/MjjrMqPs1RaPSehLtF+vk3oWbo0E2Z72ItCqQsZH0rwQjH245bXyBcfC+6JfWd3l4C/6iHZXrIgrw+F3Gt/Nvrs2ejoaPuI/p6X9U0PyfYyiuv14dZGZqd6kdmckmIxkJT1gr6jlhkZnZratWvXhElpxe8vrRX0MiOg1LtxlPB6HhntxSxNbAAlHCrLVLK/3LV2mF4Yg3+nyMjsvt6pqQnT8LY2l0jh169Kv+jFOwl6ERhpf9Y+B7TnioCtudTJuJ4Rv2ennTdXx9PbKutWHRGRnn7Hv/vucUbFqYd6T+9GVO+6GaCuP8mlK2//FX6CidG/vfX992+tgr88Vvld6s0XUBwh0tw3RM8Yu10kyM52/Gq0ffa2uO3ev38/vFgX0ZWe0GK2z8jcw4cP31khz5+/8/bXj+EWhkpPR/+MkeY/VlPfJlIw5dZUXhrIzjn8qrf3G6E0COuU+qYZrqSC0ujs7Cy9LDhTEy9A6Vcr54+gBPMQVJqb2Dc/Mb/vGWQJBo9Kb77oBM6gNEHZ9cSgVP8gp5S5/WTX1JTBCK7YF8+hg7dXynNUYifuKWRifn4esqSwl3xQlZ+4OfbVvFD6D25vC/9WXE04AAAAAElFTkSuQmCC',
    };

    // 兜底渲染要用到的图片数据（纯 DOM 兜底在 bundle 顶层，拿不到这里的闭包）
    try { window.__mikasaArt = { bust: SPRITE, faces: FACES }; } catch (err) { /* ignore */ }

    // 精灵图原始尺寸 & 脸部 overlay 位置
    const ART = { w: 244, h: 300 };
    const FACE_BOX = { x: 58, y: 136, w: 146, h: 84 };

    const SCALE_DEFAULT = 0.55;
    const SCALE_MIN = 0.3;
    const SCALE_MAX = 1;

    const WORK_SECONDS = 25 * 60;
    const BREAK_SECONDS = 5 * 60;

    const LINES = [
      '艾伦…',
      '我会保护你。',
      '这个世界是残酷的，但也很美丽。',
      '走吧，回家了。',
      '别回头。',
      '…没事的。',
      '调查兵团，三笠·阿克曼。',
      '你又在发呆了。',
      '围巾，还给你了。',
      '战斗吧。',
      '……',
      '别乱来。',
    ];

    const TIME_LINES = {
      late: ['这么晚了…还不睡吗。', '明天会没精神的。', '熄灯了。', '我陪你到最后。'],
      morning: ['早上好。', '今天的风很舒服。', '先吃饭。', '别空着肚子出门。'],
      afternoon: ['还没吃午饭吧。', '休息一下。', '别一直盯着屏幕。', '喝点水。'],
      evening: ['辛苦了。', '该回去了。', '今天的你，做得不错。', '天黑了，小心点。'],
    };

    function currentTimeLines() {
      const hr = new Date().getHours();
      if (hr < 6) return TIME_LINES.late;
      if (hr < 12) return TIME_LINES.morning;
      if (hr < 18) return TIME_LINES.afternoon;
      return TIME_LINES.evening;
    }

    const REACTIONS = ['happy', 'angry', 'surprise', 'blush', 'smug'];
    const HEAD_LINES = ['…！', '别乱摸。', '……（耳朵有点热）', '干什么。'];
    const SCARF_LINES = ['围巾…别弄乱了。', '这是重要的东西。', '嗯。'];
    const BODY_LINES = ['别闹。', '有事？', '……'];
    const DIZZY_LINES = ['框框……', '撞到了…', '别推我。', '唔…']; 

    // 聊天「温度」：0 冷淡 … 4 热情，2 是默认（就是现在这样）
    const WARMTH_KEY = 'dsh-mikasa-pet:warmth';
    const WARMTH_DEFAULT = 2;
    const WARMTH_LABELS = ['很冷淡', '偏冷', '正好', '偏热', '很热情'];
    const clampWarmth = (v) => Math.max(0, Math.min(4, Math.round(v)));

    // 宿主回来的技术报错换成能看懂的话
    const FRIENDLY_ERRORS = {
      'empty reply from model': '她没接话，再问一次',
      aborted: '等太久了，再问一次',
      'model error': '模型报错了，再问一次',
      'llm service unavailable': '模型服务没连上',
      'no model selected in DSH settings': 'DSH 里还没选模型',
    };

    const EDGE_SNAP = 28;
    const EDGE_GAP = 8;

    const CSS = `
.mikasa-pet {
  position: fixed;
  z-index: 2147483000;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.mikasa-pet:active { cursor: grabbing; }
.mikasa-pet-body { position: relative; display: block; }
.mikasa-pet-stage { position: relative; display: block; pointer-events: none; }
/* 底图与脸部 overlay 的共同容器：浮动/弹跳/倾斜都作用在它身上，保证绝对同步 */
.mikasa-pet-art {
  position: relative;
  display: block;
  transition: transform .16s ease-out;
  will-change: transform;
  animation: mikasa-float 3.6s ease-in-out infinite;
  transform-origin: 50% 92%;
}
.mikasa-pet-img {
  display: block;
  pointer-events: none;
  image-rendering: pixelated;
}
.mikasa-pet-face {
  position: absolute;
  pointer-events: none;
  display: block;
  image-rendering: pixelated;
}
@keyframes mikasa-float {
  0%, 100% { translate: 0 0; }
  50% { translate: 0 -3px; }
}
.mikasa-pet-stage.pop .mikasa-pet-art { animation: mikasa-pop-bounce .42s ease-out; }
@keyframes mikasa-pop-bounce {
  0% { scale: 1 1; }
  28% { scale: 1.1 .92; }
  55% { scale: .95 1.06; }
  78% { scale: 1.02 .99; }
  100% { scale: 1 1; }
}
/* 撞墙：晕——左右摇一下（rotate 与 float 的 translate、pop 的 scale 互不冲突） */
.mikasa-pet-art.wobble { animation: mikasa-wobble .85s cubic-bezier(.36,.07,.19,.97); }
@keyframes mikasa-wobble {
  0% { rotate: 0deg; }
  12% { rotate: -8deg; }
  30% { rotate: 7deg; }
  48% { rotate: -5deg; }
  66% { rotate: 3.5deg; }
  84% { rotate: -1.5deg; }
  100% { rotate: 0deg; }
}
.mikasa-pet-shadow {
  position: absolute;
  left: 50%;
  bottom: -1px;
  translate: -50% 0;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(0,0,0,.34), rgba(0,0,0,0));
  pointer-events: none;
  animation: mikasa-shadow 3.6s ease-in-out infinite;
}
@keyframes mikasa-shadow {
  0%, 100% { scale: 1 1; opacity: .55; }
  50% { scale: .9 .82; opacity: .34; }
}
.mikasa-pet-bubble {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 22px);
  transform: translateX(-50%);
  max-width: 210px;
  white-space: nowrap;
  background: #fff;
  color: #1a1a1a;
  font: 12px/1.55 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  padding: 5px 9px;
  border-radius: 9px;
  border: 1px solid rgba(0,0,0,.08);
  box-shadow: 0 4px 14px rgba(0,0,0,.16);
  animation: mikasa-bubble .2s ease-out;
  pointer-events: none;
}
.mikasa-pet-bubble::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 100%;
  margin-left: -5px;
  border: 5px solid transparent;
  border-top-color: #fff;
}
@keyframes mikasa-bubble {
  from { opacity: 0; translate: 0 4px; scale: .95; }
  to   { opacity: 1; translate: 0 0; scale: 1; }
}
.mikasa-pet-timer {
  position: absolute;
  left: 50%;
  bottom: -14px;
  translate: -50% 0;
  font: 600 10px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
  color: #e8eef6;
  background: rgba(24,28,34,.82);
  border: 1px solid rgba(255,255,255,.12);
  padding: 2px 6px;
  border-radius: 6px;
  white-space: nowrap;
  pointer-events: none;
}
.mikasa-pet-timer.work { color: #ffd2d2; }
.mikasa-pet-timer.break { color: #cfe7c9; }
.mikasa-pet-heart {
  position: absolute;
  font-size: 11px;
  color: #ff7d9c;
  pointer-events: none;
  animation: mikasa-heart 1.2s ease-out forwards;
  text-shadow: 0 1px 2px rgba(0,0,0,.18);
}
@keyframes mikasa-heart {
  0% { opacity: 0; translate: 0 4px; scale: .7; }
  22% { opacity: 1; scale: 1; }
  100% { opacity: 0; translate: 0 -26px; scale: 1.05; }
}
.mikasa-pet-zzz {
  position: absolute;
  right: 0;
  top: -8px;
  font: 700 12px/1 system-ui, sans-serif;
  color: #8fb8d8;
  letter-spacing: 1.5px;
  pointer-events: none;
  text-shadow: 0 1px 3px rgba(0,0,0,.25);
  animation: mikasa-zzz 2.6s ease-in-out infinite;
}
@keyframes mikasa-zzz {
  0%, 100% { opacity: .25; translate: 0 0; }
  50% { opacity: 1; translate: 0 -5.5px; }
}
.mikasa-pet-hint {
  position: absolute;
  left: 50%;
  top: calc(100% + 10px);
  translate: -50% 0;
  font: 10px/1.4 system-ui, sans-serif;
  color: rgba(255,255,255,.92);
  background: rgba(0,0,0,.45);
  padding: 2px 6px;
  border-radius: 7px;
  opacity: 0;
  transition: opacity .2s;
  pointer-events: none;
  white-space: nowrap;
}
.mikasa-pet:hover .mikasa-pet-hint { opacity: 1; }
.mikasa-pet-chips {
  position: absolute;
  left: -2px;
  top: -17px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 5px;
  pointer-events: none;
}
.mikasa-pet-chips > * { pointer-events: auto; }
.mikasa-pet-usage {
  font: 600 10px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
  color: #cfe0f2;
  background: rgba(24,28,34,.82);
  border: 1px solid rgba(255,255,255,.12);
  padding: 2px 6px;
  border-radius: 6px;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: background .15s, color .15s;
}
.mikasa-pet-usage:hover { background: rgba(40,48,60,.95); color: #fff; }
.mikasa-pet-chatbtn {
  font: 600 10px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #f3e2e4;
  background: rgba(92,34,40,.86);
  border: 1px solid rgba(255,255,255,.14);
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: background .15s, color .15s;
}
.mikasa-pet-chatbtn:hover,
.mikasa-pet-chatbtn.on { background: #b5343c; color: #fff; }
.mikasa-pet-bubble.tall {
  left: auto;
  right: -8px;
  transform: none;
  width: 226px;
  max-width: none;
  white-space: pre-line;
  text-align: left;
  font-size: 11px;
  line-height: 1.65;
  padding: 7px 10px;
  border-radius: 10px;
}
.mikasa-pet-bubble.tall::after {
  left: auto;
  right: 40px;
  margin-left: 0;
}
/* 聊天面板：贴着桌宠朝左上方展开 */
.mikasa-pet-chat {
  position: absolute;
  right: -8px;
  bottom: calc(100% + 22px);
  width: 274px;
  display: flex;
  flex-direction: column;
  background: rgba(24,27,33,.96);
  border: 1px solid rgba(255,255,255,.13);
  border-radius: 12px;
  box-shadow: 0 14px 38px rgba(0,0,0,.46);
  backdrop-filter: blur(10px);
  overflow: hidden;
  pointer-events: auto;
  user-select: text;
  -webkit-user-select: text;
  z-index: 4;
  animation: mikasa-menu .16s ease-out;
}
.mikasa-pet-chat.below { bottom: auto; top: calc(100% + 12px); }
.mikasa-pet-chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 9px;
  border-bottom: 1px solid rgba(255,255,255,.08);
  font: 600 11px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #cfd8e4;
}
.mikasa-pet-chat-head button {
  all: unset;
  cursor: pointer;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 14px;
  line-height: 1;
  color: #8b95a5;
}
.mikasa-pet-chat-head button:hover { color: #fff; background: rgba(255,255,255,.1); }
.mikasa-pet-chat-log {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-height: 84px;
  max-height: 230px;
  overflow-y: auto;
  padding: 9px;
  scrollbar-width: thin;
}
.mikasa-pet-chat-log::-webkit-scrollbar { width: 6px; }
.mikasa-pet-chat-log::-webkit-scrollbar-thumb { background: rgba(255,255,255,.16); border-radius: 3px; }
.mikasa-pet-msg {
  max-width: 88%;
  padding: 5px 9px;
  border-radius: 10px;
  font: 11.5px/1.55 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  white-space: pre-wrap;
  word-break: break-word;
}
.mikasa-pet-msg.user { align-self: flex-end; background: #2c4a72; color: #eaf1fa; border-bottom-right-radius: 3px; }
.mikasa-pet-msg.assistant { align-self: flex-start; background: rgba(255,255,255,.08); color: #e6ebf2; border-bottom-left-radius: 3px; }
.mikasa-pet-msg.pending { color: #8b95a5; letter-spacing: 3px; }
.mikasa-pet-chat-empty {
  padding: 18px 0;
  text-align: center;
  font: 11px/1.6 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #6f7a89;
}
.mikasa-pet-chat-input {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 7px;
  border-top: 1px solid rgba(255,255,255,.08);
}
.mikasa-pet-chat-input textarea {
  all: unset;
  flex: 1 1 auto;
  height: 30px;
  max-height: 74px;
  overflow-y: auto;
  padding: 7px 8px;
  border-radius: 8px;
  background: rgba(255,255,255,.06);
  border: 1px solid rgba(255,255,255,.1);
  font: 11.5px/1.4 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #e6ebf2;
  cursor: text;
}
.mikasa-pet-chat-input textarea::placeholder { color: #6f7a89; }
.mikasa-pet-chat-input button {
  all: unset;
  cursor: pointer;
  padding: 7px 10px;
  border-radius: 8px;
  background: #b5343c;
  color: #fff;
  font: 600 11px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
}
.mikasa-pet-chat-input button:disabled { opacity: .45; cursor: default; }
.mikasa-pet-chat-foot {
  padding: 0 9px 7px;
  font: 10px/1 ui-monospace, "Cascadia Mono", Consolas, monospace;
  color: #6f7a89;
}
.mikasa-pet-menu {  position: absolute;
  right: 0;
  bottom: calc(100% + 10px);
  min-width: 150px;
  max-height: min(70vh, 420px);
  overflow-y: auto;
  padding: 5px;
  background: rgba(255,255,255,.98);
  border: 1px solid rgba(0,0,0,.1);
  border-radius: 10px;
  box-shadow: 0 8px 26px rgba(0,0,0,.22);
  display: flex;
  flex-direction: column;
  gap: 1px;
  pointer-events: auto;
  animation: mikasa-menu .14s ease-out;
}
@keyframes mikasa-menu {
  from { opacity: 0; transform: translateY(4px) scale(.97); }
  to { opacity: 1; transform: none; }
}
.mikasa-pet-menu button {
  all: unset;
  cursor: pointer;
  font: 12px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #24292f;
  padding: 7px 9px;
  border-radius: 7px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.mikasa-pet-menu button:hover { background: #eef2f7; }
.mikasa-pet-menu button span:last-child { color: #8b95a5; }
.mikasa-pet-menu hr { border: 0; border-top: 1px solid rgba(0,0,0,.08); margin: 3px 4px; }
.mikasa-pet-warmth { padding: 6px 9px 7px; user-select: none; }
.mikasa-pet-warmth-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font: 600 11px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #24292f;
  margin-bottom: 5px;
}
.mikasa-pet-warmth-head span:last-child { color: #b5343c; }
.mikasa-pet-warmth input[type="range"] {
  width: 100%;
  height: 16px;
  margin: 0;
  accent-color: #b5343c;
  cursor: pointer;
}
.mikasa-pet-warmth-scale {
  display: flex;
  justify-content: space-between;
  font: 10px/1 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  color: #8b95a5;
  margin-top: 1px;
}
.mikasa-pet-ghost {
  position: fixed;
  right: 22px;
  bottom: 22px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255,255,255,.18);
  background: rgba(24,27,33,.92);
  color: #cfd8e4;
  font: 600 13px/1 system-ui, -apple-system, "Microsoft YaHei", sans-serif;
  cursor: pointer;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 22px rgba(0,0,0,.42);
  transition: transform .16s ease, background .16s ease, color .16s ease;
}
.mikasa-pet-ghost:hover {
  transform: scale(1.08);
  background: #b5343c;
  color: #fff;
}
@media (prefers-reduced-motion: reduce) {
  .mikasa-pet-img, .mikasa-pet-shadow, .mikasa-pet-zzz, .mikasa-pet-heart { animation: none; }
}`;

    function pick(list) {
      return list[Math.floor(Math.random() * list.length)];
    }

    function readJson(key) {
      try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch (err) { return null; }
    }

    function readString(key, fallback) {
      try { return window.localStorage.getItem(key) || fallback; } catch (err) { return fallback; }
    }

    function write(key, value) {
      try { window.localStorage.setItem(key, value); } catch (err) { /* ignore */ }
    }

    function readSession(key, fallback) {
      try { return window.sessionStorage.getItem(key) || fallback; } catch (err) { return fallback; }
    }

    function writeSession(key, value) {
      try { window.sessionStorage.setItem(key, value); } catch (err) { /* ignore */ }
    }

    function clampScale(v) {
      return Math.min(SCALE_MAX, Math.max(SCALE_MIN, v));
    }

    function clampPos(p, w, h) {
      // 顶部留 20px：那排「今日用量 / 聊天」胶囊在头顶上方，别让视口切掉
      const minY = 20;
      const x = Math.min(Math.max(p.x, -16), Math.max(0, window.innerWidth - w + 16));
      const y = Math.min(Math.max(p.y, minY), Math.max(minY, window.innerHeight - h + 16));
      return { x, y };
    }

    function snapPos(p, w, h) {
      const maxX = Math.max(0, window.innerWidth - w);
      const maxY = Math.max(0, window.innerHeight - h);
      let x = p.x;
      let y = p.y;
      if (x < EDGE_SNAP) x = EDGE_GAP;
      else if (x > maxX - EDGE_SNAP) x = maxX - EDGE_GAP;
      if (y < EDGE_SNAP + 12) y = 20;
      else if (y > maxY - EDGE_SNAP) y = maxY - EDGE_GAP;
      return { x, y };
    }

    function fmt(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    // 12345678 -> 1234.6万
    function fmtTok(n) {
      const v = Number(n) || 0;
      if (v >= 1e8) return (v / 1e8).toFixed(2) + '亿';
      if (v >= 1e4) return (v / 1e4).toFixed(1) + '万';
      return String(Math.round(v));
    }

    function MikasaPet() {
      const [scale, setScale] = React.useState(() => {
        const raw = Number(readString(SCALE_KEY, String(SCALE_DEFAULT)));
        return Number.isFinite(raw) ? clampScale(raw) : SCALE_DEFAULT;
      });

      const dispW = Math.round(ART.w * scale);
      const dispH = Math.round(ART.h * scale);

      const [pos, setPos] = React.useState(() => {
        // 存档可能被改坏（缺字段 / 变成字符串），形状不对就当没存
        const v = readJson(POS_KEY);
        return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x, y: v.y } : null;
      });
      const [sleep, setSleep] = React.useState(() => readString(SLEEP_KEY, '0') === '1');
      const [expr, setExpr] = React.useState('neutral');
      const [line, setLine] = React.useState('');
      const [showLine, setShowLine] = React.useState(false);
      const [pop, setPop] = React.useState(false);
      const [tilt, setTilt] = React.useState({ x: 0, y: 0 });
      const [menuOpen, setMenuOpen] = React.useState(false);
      // 隐藏只在本页面生效：不再写 sessionStorage。
      // 之前存了却写着「刷新恢复」，结果一刷新她还是没的，正是「三笠不见了」的来源。
      const [hidden, setHidden] = React.useState(false);
      const [hearts, setHearts] = React.useState([]);
      const [focus, setFocus] = React.useState({ mode: 'idle', remain: 0 });
      const [usage, setUsage] = React.useState(null);
      const [wobble, setWobble] = React.useState(false);
      const [chatOpen, setChatOpen] = React.useState(false);
      const [messages, setMessages] = React.useState([]);
      const [draft, setDraft] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [chatUsage, setChatUsage] = React.useState(0);
      const [chatModel, setChatModel] = React.useState('');
      const [warmth, setWarmth] = React.useState(() => {
        const raw = Number(readString(WARMTH_KEY, String(WARMTH_DEFAULT)));
        return Number.isFinite(raw) ? clampWarmth(raw) : WARMTH_DEFAULT;
      });

      const posRef = React.useRef(pos);
      const exprRef = React.useRef('neutral');
      const dragRef = React.useRef(null);
      const rootRef = React.useRef(null);
      const logRef = React.useRef(null);
      const seqRef = React.useRef(0);
      const mountedRef = React.useRef(true);
      const lineTimer = React.useRef(null);
      const popTimer = React.useRef(null);
      const exprTimer = React.useRef(null);
      const heartSeq = React.useRef(0);
      const rafRef = React.useRef(0);
      const dizzyAt = React.useRef(0);
      const wobbleTimer = React.useRef(null);

      // 黑匣子：真的画出来了才报 rendered
      React.useEffect(() => {
        if (window.__mikasaBoot) window.__mikasaBoot.rendered = true;
        // 正主已经画出来了，把 4s 兜底挂的那份 DOM 副本撤掉，别留两只
        try {
          const ghost = document.querySelector('.mikasa-pet-fallback');
          if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        } catch (err) { /* ignore */ }
        beacon('rendered', { w: window.innerWidth, h: window.innerHeight });
      }, []);

      React.useEffect(() => { posRef.current = pos; }, [pos]);
      React.useEffect(() => { exprRef.current = expr; }, [expr]);

      // —— 自愈：存档位置可能来自更大的窗口，挂载后必须立刻拉回视口内 ——
      // 以前只在 resize 时才 clamp，窗口变小后她就一直待在屏幕外面（DOM 在、报 rendered、就是看不见）
      // 判据收窄过：位置越界只清 pos，绝不动缩放/隐藏；DOM 还没布局就重试，不清存档
      React.useEffect(() => {
        const dropPos = () => {
          try { window.localStorage.removeItem(POS_KEY); } catch (err) { /* ignore */ }
          setPos(null); // null => right/bottom 22px，肯定在视口里
        };

        if (posRef.current) {
          const fixed = clampPos(posRef.current, dispW, dispH);
          if (fixed.x !== posRef.current.x || fixed.y !== posRef.current.y) {
            beacon('pos-clamped', { from: posRef.current, to: fixed });
            setPos(fixed);
            write(POS_KEY, JSON.stringify(fixed));
          }
        }

        let tries = 0;
        let timer = 0;
        const check = () => {
          try {
            // 她自己躲起来了 / 兜底副本在撑着：都不是异常，别动
            if (document.querySelector('.mikasa-pet-ghost')) return;
            const el = document.querySelector('.mikasa-pet-img');
            if (!el) {
              // 容器可能还没布局（窗口最小化、slot 刚挂），重试两次再说
              if (tries < 2) { tries += 1; timer = setTimeout(check, 1200); return; }
              beacon('selfheal', { why: 'no-dom' }); // 只上报，不清存档
              return;
            }
            const r = el.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const inView = r.width > 8 && r.height > 8
              && r.right > 8 && r.bottom > 8 && r.left < vw - 8 && r.top < vh - 8;
            beacon(inView ? 'visible' : 'offscreen', {
              x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vw: vw, vh: vh,
            });
            if (!inView) {
              beacon('selfheal', { why: 'offscreen', x: Math.round(r.x), y: Math.round(r.y) });
              dropPos();
            }
          } catch (err) { /* ignore */ }
        };
        timer = setTimeout(check, 1500);
        return () => clearTimeout(timer);
      }, []);

      const say = React.useCallback((text) => {
        setLine(text);
        setShowLine(true);
        if (lineTimer.current) clearTimeout(lineTimer.current);
        lineTimer.current = setTimeout(() => setShowLine(false), 3200);
      }, []);

      const bounce = React.useCallback(() => {
        setPop(true);
        if (popTimer.current) clearTimeout(popTimer.current);
        popTimer.current = setTimeout(() => setPop(false), 460);
      }, []);

      const flash = React.useCallback((name, ms = 1600) => {
        setExpr(name);
        if (exprTimer.current) clearTimeout(exprTimer.current);
        exprTimer.current = setTimeout(() => setExpr('neutral'), ms);
      }, []);

      // 撞到视口边框：晕 + 摇一摇，1.4s 内不重复触发
      const hitEdge = React.useCallback(() => {
        const now = performance.now();
        if (now - dizzyAt.current < 1400) return;
        dizzyAt.current = now;
        flash('dizzy', 1500);
        setWobble(true);
        if (wobbleTimer.current) clearTimeout(wobbleTimer.current);
        wobbleTimer.current = setTimeout(() => setWobble(false), 880);
        if (Math.random() < 0.5) say(pick(DIZZY_LINES));
      }, [flash, say]);

      React.useEffect(() => () => {
        mountedRef.current = false;
        if (lineTimer.current) clearTimeout(lineTimer.current);
        if (popTimer.current) clearTimeout(popTimer.current);
        if (exprTimer.current) clearTimeout(exprTimer.current);
        if (wobbleTimer.current) clearTimeout(wobbleTimer.current);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      }, []);

      // 聊天：新消息后把日志滚到底
      React.useEffect(() => {
        const el = logRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [messages, busy]);

      // 聊天：一次请求走宿主的 /api/mikasa-pet.chat
      // messages 只在内存里，加个上限免得 DOM 无限增长
      const pushMessage = React.useCallback((msg) => {
        setMessages((prev) => prev.concat(msg).slice(-60));
      }, []);

      function sendChat() {
        const text = draft.trim();
        if (!text || busy) return;
        seqRef.current += 1;
        const next = messages.concat({ id: seqRef.current, role: 'user', text }).slice(-60);
        setMessages(next);
        setDraft('');
        setBusy(true);
        // 错误/超时占位不当作她说过的话回传，否则模型会照着复读
        const history = next.filter((m) => !m.err).slice(-12).map((m) => ({ role: m.role, text: m.text }));
        // 客户端自己也掐个表：宿主最坏 90s×2 次，别让「…」一直转下去
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const kill = ctrl ? setTimeout(() => ctrl.abort(), 120000) : 0;
        fetch('api/mikasa-pet.chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ messages: history, warmth }),
          signal: ctrl ? ctrl.signal : undefined,
        })
          // 错误体不一定是 JSON（网关 502 常回 HTML），别让它变成一条英文异常
          .then(async (res) => {
            let data = null;
            try { data = await res.json(); } catch (err) { data = { error: 'HTTP ' + res.status }; }
            return { ok: res.ok, data };
          })
          .then(({ ok, data }) => {
            seqRef.current += 1;
            const raw = (data && data.error) || '没有回应';
            const failure = FRIENDLY_ERRORS[raw] || raw;
            pushMessage({
              id: seqRef.current,
              role: 'assistant',
              text: ok && data && data.reply ? data.reply : '……（' + failure + '）',
              err: !(ok && data && data.reply),
            });
            if (ok && data && data.reply) {
              const u = data.usage || {};
              const spent = u.totalTokens || (u.inputTokens || 0) + (u.outputTokens || 0);
              setChatUsage((prev) => prev + spent);
              if (data.model) setChatModel(data.model);
              if (data.fallback) {
                // 兜底台词：模型没给正文，边上留一行小字方便排查
                if (data.debug) console.warn('[dsh-mikasa-pet] fallback reply', data.debug);
                flash('neutral', 1200);
              } else {
                // 傲娇：三分之一的概率红一下脸
                flash(Math.random() < 0.35 ? 'blush' : 'happy', 1400);
              }
            } else {
              flash('angry', 1400);
            }
          })
          .catch((err) => {
            seqRef.current += 1;
            const aborted = err && (err.name === 'AbortError' || err.code === 20);
            pushMessage({
              id: seqRef.current,
              role: 'assistant',
              text: '……（' + (aborted ? '等太久了，再说一次' : String((err && err.message) || err)) + '）',
              err: true,
            });
            flash('angry', 1400);
          })
          .finally(() => {
            if (kill) clearTimeout(kill);
            setBusy(false);
          });
      }

      // 滚轮缩放
      React.useEffect(() => {
        const el = rootRef.current;
        if (!el) return undefined;
        const onWheel = (e) => {
          // 聊天面板和右键菜单里滚自己的内容时，不要缩放桌宠
          const target = e.target;
          if (target && typeof target.closest === 'function'
            && (target.closest('.mikasa-pet-chat') || target.closest('.mikasa-pet-menu'))) return;
          e.preventDefault();
          const step = e.deltaY > 0 ? -0.06 : 0.06;
          setScale((prev) => {
            const next = clampScale(Math.round((prev + step) * 100) / 100);
            write(SCALE_KEY, String(next));
            return next;
          });
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
      }, []);

      // 随机眨眼（副作用全部搬出 updater：StrictMode 重放不会再排一串定时器）
      React.useEffect(() => {
        if (sleep) return undefined;
        let alive = true;
        let timer = 0;
        let resetTimer = 0;
        const loop = () => {
          timer = setTimeout(() => {
            if (!alive) return;
            if (exprRef.current === 'neutral') {
              setExpr('blink');
              resetTimer = setTimeout(() => { if (alive) setExpr('neutral'); }, 140);
            }
            loop();
          }, 2600 + Math.random() * 3800);
        };
        loop();
        return () => {
          alive = false;
          clearTimeout(timer);
          clearTimeout(resetTimer);
        };
      }, [sleep]);

      // 头朝鼠标（rAF 节流：每帧最多量一次布局，位移太小就不 setState，别为了几像素重渲染整棵树）
      React.useEffect(() => {
        let raf = 0;
        let pending = null;
        let last = { x: 0, y: 0 };
        const apply = () => {
          raf = 0;
          const e = pending;
          pending = null;
          if (!e) return;
          const el = document.querySelector('.mikasa-pet-img');
          if (!el) return;
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height * 0.45;
          const dx = (e.clientX - cx) / Math.max(240, window.innerWidth / 3);
          const dy = (e.clientY - cy) / Math.max(240, window.innerHeight / 3);
          const nx = Math.max(-1, Math.min(1, dx)) * 5;
          const ny = Math.max(-1, Math.min(1, dy)) * 4;
          if (Math.abs(nx - last.x) < 0.5 && Math.abs(ny - last.y) < 0.5) return;
          last = { x: nx, y: ny };
          setTilt({ x: nx, y: ny });
        };
        const onMove = (e) => {
          pending = e;
          if (!raf) raf = requestAnimationFrame(apply);
        };
        window.addEventListener('mousemove', onMove, { passive: true });
        return () => {
          window.removeEventListener('mousemove', onMove);
          if (raf) cancelAnimationFrame(raf);
        };
      }, []);

      // 窗口缩放回收
      React.useEffect(() => {
        const onResize = () => {
          if (!posRef.current) return;
          const next = clampPos(posRef.current, dispW, dispH);
          if (next.x !== posRef.current.x || next.y !== posRef.current.y) {
            setPos(next);
            write(POS_KEY, JSON.stringify(next));
          }
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, [dispW, dispH]);

      // 闲置自言自语
      React.useEffect(() => {
        if (sleep) return undefined;
        let timer = 0;
        const loop = () => {
          timer = setTimeout(() => {
            const pool = Math.random() < 0.5 ? currentTimeLines() : LINES;
            say(pick(pool));
            loop();
          }, 90000 + Math.random() * 90000);
        };
        loop();
        return () => clearTimeout(timer);
      }, [sleep, say]);

      // 专注计时：秒级递减
      React.useEffect(() => {
        if (focus.mode !== 'work' && focus.mode !== 'break') return undefined;
        const id = setInterval(() => {
          setFocus((prev) => ((prev.mode === 'work' || prev.mode === 'break')
            ? { ...prev, remain: Math.max(0, prev.remain - 1) }
            : prev));
        }, 1000);
        return () => clearInterval(id);
      }, [focus.mode]);

      // 计时结束
      React.useEffect(() => {
        if (focus.mode === 'work' && focus.remain === 0) {
          say('25 分钟到了，休息一下。');
          flash('happy', 2600);
          bounce();
          setFocus({ mode: 'break', remain: BREAK_SECONDS });
        } else if (focus.mode === 'break' && focus.remain === 0) {
          say('休息结束，继续吧。');
          flash('happy', 2000);
          setFocus({ mode: 'idle', remain: 0 });
        }
      }, [focus.mode, focus.remain, say, flash, bounce]);

      function addHeart() {
        heartSeq.current += 1;
        const id = heartSeq.current;
        const x = 38 + Math.random() * 56;
        setHearts((prev) => prev.concat({ id, x, delay: Math.random() * 0.18 }));
        setTimeout(() => {
          if (!mountedRef.current) return;
          setHearts((prev) => prev.filter((it) => it.id !== id));
        }, 1300);
      }

      function usageText(data) {
        const d = data || usage;
        if (!d || !d.today) return '今天的用量还没读到。';
        const t = d.today;
        const y = d.yesterday || { total: 0 };
        const lines = [
          '今日 ' + fmtTok(t.total) + ' tok',
          '输入 ' + fmtTok(t.input) + ' · 缓存 ' + fmtTok(t.cacheRead),
          '输出 ' + fmtTok(t.output) + ' · ' + t.calls + ' 次',
          '会话 ' + t.sessions + ' · 昨日 ' + fmtTok(y.total),
        ];
        return lines.join('\n');
      }

      function showUsage() {
        say(usageText());
        setMenuOpen(false);
      }

      // 今日 token 用量：宿主路由汇总 session 日志，60s 刷新一次
      React.useEffect(() => {
        let stopped = false;
        let timer = 0;
        const load = () => {
          if (typeof fetch !== 'function') return;
          fetch('api/mikasa-pet.usage', { headers: { accept: 'application/json' } })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (stopped || !data || !data.today) return;
              setUsage(data);
            })
            .catch(() => {});
        };
        load();
        timer = setInterval(load, 60000);
        const onVisible = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') load();
        };
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
        return () => {
          stopped = true;
          clearInterval(timer);
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
        };
      }, []);

      function onPointerDown(e) {
        if (e.button !== 0) return;
        if (menuOpen) setMenuOpen(false);
        if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
        const rect = e.currentTarget.getBoundingClientRect();
        dragRef.current = {
          id: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          bx: rect.left,
          by: rect.top,
          moved: false,
          samples: [{ t: performance.now(), x: rect.left, y: rect.top }],
        };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }

      function onPointerMove(e) {
        const d = dragRef.current;
        if (!d || e.pointerId !== d.id) return;
        // 指针被系统拿走（Alt-Tab / 系统弹窗 / 触摸被接管）后按钮其实已经松开：立刻收尾，
        // 否则 dragRef 永不清空，之后不按键移动鼠标她都跟着光标飘
        if (e.buttons === 0) { dragRef.current = null; return; }
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        if (!d.moved) return;
        const want = { x: d.bx + dx, y: d.by + dy };
        const next = clampPos(want, dispW, dispH);
        // 被夹住就说明真的顶到边了；clampPos 的 minY=20 让「next.y<=1」这种判断永远不成立
        if (next.x !== want.x || next.y !== want.y) hitEdge();
        setPos(next);
        d.samples.push({ t: performance.now(), x: next.x, y: next.y });
        if (d.samples.length > 4) d.samples.shift();
      }

      // 指针被取消 / 捕获丢失：只收尾，不做惯性
      function cancelDrag() {
        if (!dragRef.current) return;
        dragRef.current = null;
        if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
      }

      function glide(d) {
        const s = d.samples;
        if (s.length < 2) {
          setPos((prev) => {
            if (!prev) return prev;
            const snapped = snapPos(prev, dispW, dispH);
            write(POS_KEY, JSON.stringify(snapped));
            return snapped;
          });
          return;
        }
        const last = s[s.length - 1];
        const prev = s[0];
        const dt = Math.max(16, last.t - prev.t);
        let vx = ((last.x - prev.x) / dt) * 16;
        let vy = ((last.y - prev.y) / dt) * 16;
        // 太慢就直接吸附，不做惯性
        if (Math.abs(vx) + Math.abs(vy) < 1.2) {
          setPos((cur) => {
            if (!cur) return cur;
            const snapped = snapPos(cur, dispW, dispH);
            write(POS_KEY, JSON.stringify(snapped));
            return snapped;
          });
          return;
        }
        let x = last.x;
        let y = last.y;
        const maxX = Math.max(0, window.innerWidth - dispW);
        const maxY = Math.max(0, window.innerHeight - dispH);
        const step = () => {
          vx *= 0.9;
          vy *= 0.9;
          x += vx;
          y += vy;
          let hitX = false;
          let hitY = false;
          if (x < 0) { x = 0; hitX = true; }
          if (x > maxX) { x = maxX; hitX = true; }
          if (y < 0) { y = 0; hitY = true; }
          if (y > maxY) { y = maxY; hitY = true; }
          if (hitX) vx = -vx * 0.42;
          if (hitY) vy = -vy * 0.42;
          if (hitX || hitY) hitEdge();
          setPos({ x: Math.round(x), y: Math.round(y) });
          if (Math.abs(vx) + Math.abs(vy) > 0.35) {
            rafRef.current = requestAnimationFrame(step);
          } else {
            rafRef.current = 0;
            setPos((cur) => {
              if (!cur) return cur;
              const snapped = snapPos(cur, dispW, dispH);
              write(POS_KEY, JSON.stringify(snapped));
              return snapped;
            });
          }
        };
        rafRef.current = requestAnimationFrame(step);
      }

      function onPointerUp(e) {
        const d = dragRef.current;
        if (!d || e.pointerId !== d.id) return;
        dragRef.current = null;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (d.moved) {
          glide(d);
          return;
        }
        // 单击：按热区区分反应
        const rect = e.currentTarget.getBoundingClientRect();
        const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
        bounce();
        if (ry < 0.42) {
          flash('blush', 2200);
          say(pick(HEAD_LINES));
          addHeart();
          addHeart();
        } else if (ry < 0.74) {
          flash(pick(['happy', 'smug']), 1600);
          say(pick(SCARF_LINES));
        } else {
          flash(pick(REACTIONS), 1500);
          say(pick(BODY_LINES));
        }
      }

      function toggleSleep() {
        const next = !sleep;
        setSleep(next);
        write(SLEEP_KEY, next ? '1' : '0');
        if (next) { say('…晚安。'); setExpr('sleep'); } else { setExpr('neutral'); }
      }

      function openMenu(e) {
        if (e && e.preventDefault) e.preventDefault();
        setMenuOpen((v) => !v);
      }

      function zoom(delta) {
        setScale((prev) => {
          const next = clampScale(Math.round((prev + delta) * 100) / 100);
          write(SCALE_KEY, String(next));
          return next;
        });
      }

      function resetPosition() {
        setPos(null);
        try { window.localStorage.removeItem(POS_KEY); } catch (err) { /* ignore */ }
        setMenuOpen(false);
      }

      function hidePet() {
        setHidden(true);
        // 不落盘：刷新就回来（菜单上写的「刷新恢复」现在才真的成立）
        try { window.sessionStorage.removeItem(HIDDEN_KEY); } catch (err) { /* ignore */ }
        beacon('hide');
      }

      function startFocus(minutes) {
        setFocus({ mode: 'work', remain: minutes * 60 });
        say('开始专注。');
        setMenuOpen(false);
      }

      function startBreak() {
        setFocus({ mode: 'break', remain: BREAK_SECONDS });
        say('先休息 5 分钟。');
        setMenuOpen(false);
      }

      function stopFocus() {
        setFocus({ mode: 'idle', remain: 0 });
        setMenuOpen(false);
      }

      // 隐藏之后要留一条回来的路：桌面端没有刷新快捷键，全靠刷新恢复等于把她弄丢
      // 注意：<style> 必须两支都渲染，否则隐藏后 CSS 被卸载，这个固定定位的按钮会退化成流式元素
      if (hidden) {
        return h('div', null,
          h('style', null, CSS),
          h('button', {
            type: 'button',
            className: 'mikasa-pet-ghost',
            title: '三笠躲起来了 · 点一下叫她回来',
            onClick: () => { setHidden(false); flash('surprise', 1400); say('……躲一会儿都不行。'); },
          }, '笠'));
      }

      const style = pos
        ? { left: pos.x + 'px', top: pos.y + 'px' }
        : { right: '22px', bottom: '22px' };

      const transform = sleep
        ? 'rotate(-3deg)'
        : `translate(${tilt.x}px, ${tilt.y}px) rotate(${tilt.x * 0.3}deg)`;

      const faceSrc = FACES[sleep ? 'sleep' : expr] || FACES.neutral;

      const timerText = focus.mode === 'idle'
        ? ''
        : (focus.mode === 'work' ? '专注 ' : '休息 ') + fmt(focus.remain);

      // —— 聊天面板展开方向 ——
      // 旧写法 chatBelow = !pos || pos.y < 420 有两个坑：
      // 1) pos 为 null（默认 right/bottom:22px）时 !pos 恒真 → 面板从身体下沿开，直接穿出视口底；
      // 2) 420 是写死的猜测，跟面板真实高度和视口高度都无关。
      // 另外面板在 .mikasa-pet-body（position:relative）里，left/top 会被叠加宠物坐标，
      // 所以这里改成 position:fixed 直接用视口坐标定位，避免二次偏移把她顶到屏幕外。
      const CHAT_PANEL_H = 340; // head + log(230 上限) + input + foot 的保守上限
      const CHAT_PANEL_W = 274; // 与 CSS 的 width 一致
      const CHAT_GAP = 22; // 面板与身体之间的缝隙
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const petLeft = pos ? pos.x : Math.max(0, vw - dispW - 22);
      const petTop = pos ? pos.y : Math.max(0, vh - dispH - 22);
      const petBottom = petTop + dispH;
      const spaceAbove = petTop - CHAT_GAP - 8;
      const spaceBelow = vh - petBottom - 12 - 8;
      // 上面放得下就朝上（默认，也避开头顶那排胶囊）；放不下再朝下；两边都不够挑空间大的
      const chatBelow = spaceAbove < CHAT_PANEL_H && spaceBelow >= spaceAbove;
      const chatRoom = Math.max(160, Math.min(CHAT_PANEL_H, chatBelow ? spaceBelow : spaceAbove));
      const chatStyle = {
        position: 'fixed',
        left: Math.round(Math.min(Math.max(petLeft + dispW / 2 - CHAT_PANEL_W / 2, 8), Math.max(8, vw - CHAT_PANEL_W - 8))) + 'px',
        maxHeight: Math.round(chatRoom) + 'px',
        right: 'auto',
        top: chatBelow ? Math.round(petBottom + 12) + 'px' : 'auto',
        bottom: chatBelow ? 'auto' : Math.round(vh - petTop + CHAT_GAP) + 'px',
      };

      const menuItems = [
        { label: '开始专注', hint: '25 分', onClick: () => startFocus(25) },
        { label: '开始专注', hint: '50 分', onClick: () => startFocus(50) },
        { label: '休息一下', hint: '5 分', onClick: startBreak },
        focus.mode === 'idle' ? null : { label: '停止计时', hint: '', onClick: stopFocus },
        { divide: true },
        { label: '放大', hint: '滚轮↑', onClick: () => zoom(0.12) },
        { label: '缩小', hint: '滚轮↓', onClick: () => zoom(-0.12) },
        { label: '还原大小', hint: Math.round(SCALE_DEFAULT * 100) + '%', onClick: () => zoom(SCALE_DEFAULT - scale) },
        { divide: true },
        { label: sleep ? '叫醒' : '睡觉', hint: '双击', onClick: () => { toggleSleep(); setMenuOpen(false); } },
        { label: '今日用量', hint: usage ? fmtTok(usage.today.total) : '读取中', onClick: showUsage },
        { label: chatOpen ? '收起聊天' : '和三笠聊天', hint: busy ? '…' : 'Enter', onClick: () => { setChatOpen((v) => !v); setMenuOpen(false); } },
        { divide: true },
        { slider: true },
        { label: '回到右下角', hint: '', onClick: resetPosition },
        { label: '隐藏', hint: '刷新恢复', onClick: hidePet },
      ].filter(Boolean);

      return h('div', {
        className: 'mikasa-pet',
        ref: rootRef,
        style,
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel: cancelDrag,
        onLostPointerCapture: cancelDrag,
        onDoubleClick: toggleSleep,
        onContextMenu: openMenu,
        title: '三笠 · 拖动移动 / 单击摸头 / 双击睡觉 / 滚轮缩放 / 右键菜单',
        'aria-label': '三笠桌宠',
      },
        h('style', null, CSS),
        h('div', { className: 'mikasa-pet-body' },
          chatOpen && h('div', {
            className: 'mikasa-pet-chat' + (chatBelow ? ' below' : ''),
            style: chatStyle,
            onPointerDown: (e) => e.stopPropagation(),
            onPointerMove: (e) => e.stopPropagation(),
            onPointerUp: (e) => e.stopPropagation(),
            onDoubleClick: (e) => e.stopPropagation(),
            onContextMenu: (e) => { e.preventDefault(); e.stopPropagation(); },
          },
          h('div', { className: 'mikasa-pet-chat-head' },
            h('span', null, '三笠'),
            h('button', {
              type: 'button',
              title: '关闭',
              onClick: () => setChatOpen(false),
            }, '×')),
          h('div', { className: 'mikasa-pet-chat-log', ref: logRef },
            messages.length === 0
              ? h('div', { className: 'mikasa-pet-chat-empty' }, '……（她在等你说点什么）')
              : messages.map((m) => h('div', {
                key: m.id,
                className: 'mikasa-pet-msg ' + m.role,
              }, m.text)),
            busy ? h('div', { className: 'mikasa-pet-msg assistant pending' }, '…') : null),
          h('div', { className: 'mikasa-pet-chat-input' },
            h('textarea', {
              value: draft,
              rows: 1,
              placeholder: '说点什么…（Enter 发送）',
              onChange: (e) => setDraft(e.target.value),
              onKeyDown: (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendChat();
                }
              },
            }),
            h('button', {
              type: 'button',
              disabled: busy || !draft.trim(),
              onClick: sendChat,
            }, busy ? '…' : '发送')),
          chatUsage > 0 ? h('div', { className: 'mikasa-pet-chat-foot' },
            '本次 ' + fmtTok(chatUsage) + ' tok' + (chatModel ? ' · ' + chatModel : '')) : null),
          showLine && h('div', { className: 'mikasa-pet-bubble' + (line.indexOf('\n') >= 0 ? ' tall' : '') }, line),
          menuOpen && h('div', {
            className: 'mikasa-pet-menu',
            onPointerDown: (e) => e.stopPropagation(),
            onPointerUp: (e) => e.stopPropagation(),
            onContextMenu: (e) => { e.preventDefault(); e.stopPropagation(); },
          }, menuItems.map((item, i) => {
            if (item.divide) return h('hr', { key: 'hr' + i });
            if (item.slider) {
              return h('div', {
                key: 'warmth',
                className: 'mikasa-pet-warmth',
                onPointerDown: (e) => e.stopPropagation(),
                onPointerUp: (e) => e.stopPropagation(),
              },
              h('div', { className: 'mikasa-pet-warmth-head' },
                h('span', null, '温度'),
                h('span', null, WARMTH_LABELS[warmth])),
              h('input', {
                type: 'range',
                min: 0,
                max: 4,
                step: 1,
                value: warmth,
                'aria-label': '三笠的说话温度',
                onChange: (e) => {
                  const next = clampWarmth(Number(e.target.value));
                  setWarmth(next);
                  write(WARMTH_KEY, String(next));
                },
              }),
              h('div', { className: 'mikasa-pet-warmth-scale' },
                h('span', null, '冷淡'),
                h('span', null, '热情')));
            }
            return h('button', {
              key: item.label + (item.hint || '') + i,
              type: 'button',
              onClick: item.onClick,
            },
            h('span', null, item.label),
            item.hint ? h('span', null, item.hint) : null);
          })),
          h('div', {
            className: 'mikasa-pet-shadow',
            style: { width: dispW * 0.52, height: Math.max(4, dispH * 0.05) },
          }),
          h('div', { className: 'mikasa-pet-stage' + (pop ? ' pop' : ''), style: { width: dispW, height: dispH } },
            h('div', { className: 'mikasa-pet-art' + (wobble ? ' wobble' : ''), style: { transform } },
              h('img', {
                className: 'mikasa-pet-img',
                src: SPRITE,
                width: dispW,
                height: dispH,
                draggable: false,
                alt: '',
              }),
              h('img', {
                className: 'mikasa-pet-face',
                src: faceSrc,
                draggable: false,
                alt: '',
                style: {
                  left: (FACE_BOX.x / ART.w) * 100 + '%',
                  top: (FACE_BOX.y / ART.h) * 100 + '%',
                  width: (FACE_BOX.w / ART.w) * 100 + '%',
                  height: (FACE_BOX.h / ART.h) * 100 + '%',
                },
              }),
            ),
          ),
          hearts.map((it) => h('div', {
            key: it.id,
            className: 'mikasa-pet-heart',
            style: { left: it.x + '%', top: '18%', animationDelay: it.delay + 's' },
          }, '♥')),
          sleep && h('div', { className: 'mikasa-pet-zzz' }, 'z Z'),
          timerText ? h('div', {
            className: 'mikasa-pet-timer ' + (focus.mode === 'work' ? 'work' : 'break'),
          }, timerText) : null,
          h('div', { className: 'mikasa-pet-chips' },
            usage && usage.today ? h('div', {
              className: 'mikasa-pet-usage',
              onPointerDown: (e) => e.stopPropagation(),
              onPointerUp: (e) => e.stopPropagation(),
              onClick: (e) => { e.stopPropagation(); showUsage(); },
              onDoubleClick: (e) => e.stopPropagation(),
              title: '今日 token 用量（点击看明细）',
            }, '今日 ' + fmtTok(usage.today.total)) : null,
            h('div', {
              className: 'mikasa-pet-chatbtn' + (chatOpen ? ' on' : ''),
              onPointerDown: (e) => e.stopPropagation(),
              onPointerUp: (e) => e.stopPropagation(),
              onClick: (e) => { e.stopPropagation(); setChatOpen((v) => !v); },
              onDoubleClick: (e) => e.stopPropagation(),
              title: chatOpen ? '收起聊天' : '和三笠聊天（走当前模型，消耗 token）',
            }, chatOpen ? '收起' : '聊天')),
          h('div', { className: 'mikasa-pet-hint' }, sleep ? '双击叫醒' : '拖动 / 摸头 / 双击 / 滚轮 / 右键'),
        ),
      );
    }

    // 渲染出错时把原因留在页面上，不要静默消失
    const PetBoundary = React.Component ? class extends React.Component {
      constructor(props) {
        super(props);
        this.state = { err: null };
      }

      static getDerivedStateFromError(err) {
        return { err };
      }

      componentDidCatch(err) {
        if (!window.__mikasaBoot) return;
        try {
          window.__mikasaBoot.errors.push('render: ' + String((err && err.stack) || err).slice(0, 400));
        } catch (e) { /* ignore */ }
        beacon('render-error', { err: String((err && err.message) || err).slice(0, 300) });
      }

      render() {
        if (this.state.err) {
          const msg = String((this.state.err && this.state.err.message) || this.state.err);
          return h('div', {
            style: {
              position: 'fixed',
              left: '10px',
              bottom: '10px',
              zIndex: 2147483647,
              maxWidth: 'min(560px, 82vw)',
              background: '#2a1113',
              color: '#ffd9d9',
              border: '1px solid #b5343c',
              borderRadius: '8px',
              padding: '8px 10px',
              font: '11px/1.5 ui-monospace, Consolas, monospace',
              whiteSpace: 'pre-wrap',
            },
          }, '三笠渲染出错：' + msg);
        }
        return this.props.children;
      }
    } : null;

    const PetView = PetBoundary
      ? function MikasaPetView() { return h(PetBoundary, null, h(MikasaPet)); }
      : MikasaPet;

    // 同一个 ctx 只允许注册一次：inject 回调重入会造成两只宠物（两套定时器、互抢 POS_KEY）；
    // 但换了新的 ctx（插件被重新 apply / 重连）必须还能再注册，否则她会永久消失
    let registeredCtx = null;

    function mount(ctx) {
      const trySlot = (slotName) => {
        try {
          ctx.slots.inject(slotName, () => {
            if (registeredCtx === ctx) return;
            registeredCtx = ctx;
            try {
              ctx.slots.register({ name: slotName, id: 'dsh-mikasa-pet', order: 90 }, PetView);
              beacon('register', { slot: slotName });
            } catch (err) {
              registeredCtx = null;
              console.warn('[dsh-mikasa-pet] register failed on ' + slotName, err);
              beacon('register-error', { slot: slotName, err: String((err && err.message) || err).slice(0, 300) });
            }
          });
          beacon('inject', { slot: slotName });
          return true;
        } catch (err) {
          beacon('inject-error', { slot: slotName, err: String((err && err.message) || err).slice(0, 300) });
          return false;
        }
      };
      if (trySlot('shell.overlay')) return;
      trySlot('conversation.composer.dock');
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          mount(ctx);
        } catch (err) {
          beacon('apply-error', { err: String((err && err.message) || err).slice(0, 300) });
          throw err;
        }
      },
    };
  },
});

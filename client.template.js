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
    const SPRITE = '__BUST__';
    const FACES = __FACES__;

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

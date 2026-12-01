// 本地桩测试：模块注册、槽位挂载、组件渲染、热区点击与拖拽路径不抛错
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, 'client.js');
const src = fs.readFileSync(file, 'utf8');

const calls = [];
const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  Fragment: 'Fragment',
  useCallback: (fn) => fn,
  useEffect: () => {},
  useRef: (v) => ({ current: v }),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
};

let registration;
const sandbox = {
  console,
  performance: { now: () => Date.now() },
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  document: { querySelector: () => null },
  window: {
    __ModuleLoader__: {
      load: (def) => { registration = def; },
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'client.js' });

if (!registration) throw new Error('模块未通过 __ModuleLoader__.load 注册');
if (registration.id !== 'dsh-mikasa-pet') throw new Error('id 不匹配: ' + registration.id);

const mod = registration.factory((name) => {
  if (name === 'react') return fakeReact;
  throw new Error('意外的 require: ' + name);
});

if (!Array.isArray(mod.inject) || !mod.inject.includes('slots')) throw new Error('inject 缺少 slots');
if (typeof mod.apply !== 'function') throw new Error('apply 缺失');

const ctx = {
  slots: {
    inject(slot, cb) { calls.push('inject:' + slot); cb(); },
    register(desc, Comp) { calls.push('register:' + desc.name); calls.push('order:' + desc.order); calls.push('id:' + desc.id); calls.push('comp:' + typeof Comp); },
  },
};

mod.apply(ctx);

const expected = ['inject:shell.overlay', 'register:shell.overlay', 'order:90', 'id:dsh-mikasa-pet', 'comp:function'];
for (const want of expected) {
  if (!calls.includes(want)) throw new Error('缺少调用: ' + want + ' -> ' + JSON.stringify(calls));
}

// 抓取组件并渲染
let captured = null;
const ctx2 = {
  slots: {
    inject(slot, cb) { cb(); },
    register(desc, C) { captured = C; },
  },
};
mod.apply(ctx2);

const tree = captured();
if (!tree || tree.type !== 'div') throw new Error('组件没有返回根 div');

// 交互路径：头部点击 / 身体点击 / 拖拽带惯性
const rect = { left: 100, top: 200, width: 134, height: 165 };
const target = {
  getBoundingClientRect: () => rect,
  setPointerCapture: () => {},
  releasePointerCapture: () => {},
};

function ev(x, y, extra) {
  return Object.assign({
    button: 0,
    pointerId: 1,
    clientX: x,
    clientY: y,
    currentTarget: target,
    preventDefault() {},
    stopPropagation() {},
  }, extra || {});
}

// 头部（ry≈0.12）
tree.props.onPointerDown(ev(140, 220));
tree.props.onPointerUp(ev(140, 220));

// 围巾（ry≈0.6）
tree.props.onPointerDown(ev(140, 300));
tree.props.onPointerUp(ev(140, 300));

// 身体（ry≈0.85）
tree.props.onPointerDown(ev(140, 340));
tree.props.onPointerUp(ev(140, 340));

// 拖拽 + 松手惯性
tree.props.onPointerDown(ev(140, 260));
tree.props.onPointerMove(ev(180, 280));
tree.props.onPointerMove(ev(240, 320));
tree.props.onPointerUp(ev(240, 320));

// 菜单 / 双击 / 右键
tree.props.onContextMenu(ev(140, 260));
tree.props.onDoubleClick(ev(140, 260));

// 拖拽中途指针被系统拿走（Alt-Tab）：必须能收尾，不能让她继续跟着光标
tree.props.onPointerDown(ev(140, 260));
tree.props.onPointerMove(ev(200, 300));
if (typeof tree.props.onPointerCancel === 'function') tree.props.onPointerCancel(ev(200, 300));

// —— 结构性回归钉子（这两个坑都真踩过）——
// 1) 隐藏分支必须自带 <style>，否则 ghost 按钮的 position:fixed 会失效 = 隐藏后永远找不回
if (!/if \(hidden\) \{\s*\n\s*return h\('div', null,\s*\n\s*h\('style', null, CSS\),/.test(src)) {
  throw new Error('隐藏分支缺少 <style>：ghost 按钮会失去固定定位');
}
// 2) 聊天面板必须用 position:fixed，否则 left/top 会被父容器叠加宠物坐标而跑到屏幕外
if (!/const chatStyle = \{\s*\n\s*position: 'fixed',/.test(src)) {
  throw new Error('聊天面板不是 position:fixed：会被二次偏移顶出视口');
}
// 3) 面板两侧都给了锚点，不能再依赖 CSS 的 bottom: calc(100% + 22px)
if (!/top: chatBelow \?/.test(src) || !/bottom: chatBelow \?/.test(src)) {
  throw new Error('聊天面板缺少上/下锚点计算');
}

console.log('OK  slots=' + JSON.stringify(calls.slice(0, 5)));
console.log('OK  root.children=' + tree.children.filter(Boolean).length);
console.log('OK  interaction=pointerdown/up/move/contextmenu/dblclick/pointercancel');
console.log('OK  structure=ghost-style / chat-fixed / chat-anchors');

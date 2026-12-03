// 修三笠宿主的两个问题：
//   1) 结束原因读错字段：DSH 发的是 {type:'finish', reason:{kind,failure}}，
//      代码读 chunk.finish，永远 undefined → provider 报错被吞掉，只剩兜底台词「嗯」「你说呢」。
//   2) 兜底/报错时不落日志，事后无从判断。补上 diagLog。
//
// 用法：
//   node fix-finish-reason.cjs --check   只看会改哪几行
//   node fix-finish-reason.cjs           写入工作区 + 同步到 profile（应用在跑会拒绝）
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execSync } = require('node:child_process');

const argv = process.argv.slice(2);
const checkOnly = argv.includes('--check');

const src = path.join(__dirname, 'index.js');
const dest = path.join(os.homedir(), '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-mikasa-pet', 'index.js');

let code = fs.readFileSync(src, 'utf8');
const before = code;
const steps = [];

/* 1) 结束原因读 reason */
const oldFinish = "        else if (kind === 'finish') finish = chunk.finish;";
const newFinish = [
  "        // DSH 的分片把结束原因放在 reason 上：{type:'finish', reason:{kind,failure}}。",
  "        // 只读 chunk.finish 永远拿到 undefined，于是 provider 报错被吞掉、只剩兜底台词。",
  "        else if (kind === 'finish') finish = chunk.reason || chunk.finish || null;",
].join('\n');
if (code.includes(oldFinish)) {
  code = code.replace(oldFinish, newFinish);
  steps.push('finish 改读 reason');
} else if (code.includes('finish = chunk.reason || chunk.finish || null')) {
  steps.push('finish 已修（跳过）');
} else {
  console.error('✗ 找不到 finish 赋值那一行，代码结构变了');
  process.exit(1);
}

/* 2) 报错时落日志 */
const oldThrow = [
  "    const { usage, finish, reasoning, seen } = out;",
  "    if (finish && finish.kind === 'error') throw new Error((finish.failure && finish.failure.message) || 'model error');",
].join('\n');
const newThrow = [
  "    const { usage, finish, reasoning, seen } = out;",
  "    if (finish && finish.kind === 'error') {",
  "      diagLog({",
  "        ev: 'chat-error', provider: route.provider, model: route.model,",
  "        finishKind: finish.kind,",
  "        failure: (finish.failure && finish.failure.message) || null,",
  "        reasoningChars: reasoning.length, textChars: out.text.length, seen,",
  "      });",
  "      throw new Error((finish.failure && finish.failure.message) || 'model error');",
  "    }",
].join('\n');
if (code.includes(oldThrow)) {
  code = code.replace(oldThrow, newThrow);
  steps.push('报错落日志');
} else if (code.includes("ev: 'chat-error'")) {
  steps.push('报错日志已存在（跳过）');
} else {
  console.error('✗ 找不到 finish.kind === error 那段');
  process.exit(1);
}

/* 3) 兜底时落日志（含实际收到的分片统计） */
const oldFallback = "    // 还是空的：用兜底台词顶上，把现场信息带回去";
const newFallback = [
  "    // 还是空的：用兜底台词顶上，同时把现场写进日志（seen 是收到的分片类型计数）",
  "    diagLog({",
  "      ev: 'chat-fallback', provider: route.provider, model: route.model,",
  "      finishKind: finish && finish.kind, seen,",
  "      reasoningChars: reasoning.length, textChars: out.text.length,",
  "    });",
].join('\n');
if (code.includes(oldFallback)) {
  code = code.replace(oldFallback, newFallback);
  steps.push('兜底落日志');
} else if (code.includes("ev: 'chat-fallback'")) {
  steps.push('兜底日志已存在（跳过）');
}

/* 4) 正常回复也留一行，便于确认链路通了 */
const oldOk = "    if (reply) return { reply, usage, provider: route.provider, model: route.model };";
const newOk = [
  "    if (reply) {",
  "      diagLog({ ev: 'chat-ok', provider: route.provider, model: route.model, textChars: reply.length, seen });",
  "      return { reply, usage, provider: route.provider, model: route.model };",
  "    }",
].join('\n');
if (code.includes(oldOk)) {
  code = code.replace(oldOk, newOk);
  steps.push('成功落日志');
} else if (code.includes("ev: 'chat-ok'")) {
  steps.push('成功日志已存在（跳过）');
}

/* 5) 兜底台词后面缀上真实原因：让它在聊天框里直接可见，不用翻日志 */
const helperAnchor = 'async function chat(ctx, request) {';
const helper = [
  '/** 兜底时把现场压缩成一句人话，缀在台词后面，聊天框里直接可见。 */',
  'function fallbackReason(finish, seen, text, reasoning) {',
  '  const parts = [];',
  '  if (finish) {',
  '    parts.push("finish=" + finish.kind);',
  '    if (finish.failure && finish.failure.message) parts.push(String(finish.failure.message).slice(0, 90));',
  '    if (finish.failure && finish.failure.code) parts.push("code=" + finish.failure.code);',
  '  } else parts.push("没有 finish 分片");',
  '  const keys = Object.keys(seen || {});',
  '  parts.push("分片 " + (keys.length ? keys.map((k) => k + ":" + seen[k]).join(" ") : "一个都没收到"));',
  '  parts.push("正文" + text.length + "字 思考" + reasoning.length + "字");',
  '  return parts.join(" · ");',
  '}',
  '',
].join('\n');
if (!code.includes('function fallbackReason')) {
  code = code.replace(helperAnchor, helper + helperAnchor);
  steps.push('兜底原因函数');
}

const oldReplyLine = '      reply: CHAT_FALLBACK_LINES[seed % CHAT_FALLBACK_LINES.length],';
const newReplyLine = "      reply: CHAT_FALLBACK_LINES[seed % CHAT_FALLBACK_LINES.length] + '〔' + fallbackReason(finish, seen, out.text, reasoning) + '〕',";
if (code.includes(oldReplyLine)) {
  code = code.replace(oldReplyLine, newReplyLine);
  steps.push('兜底台词缀原因');
} else if (code.includes('fallbackReason(finish, seen, out.text, reasoning)')) {
  steps.push('兜底缀原因已存在（跳过）');
} else {
  console.error('✗ 找不到兜底台词那一行');
  process.exit(1);
}

/* 6) 真正让聊天失败的那一条：assistant 历史消息必须带 source 元数据。
 *
 * dsh-llm-pi-ai/lib/index.js:242 toPiAssistant()：
 *     const source = message.source;
 *     if (source.replayState === void 0) return foreignAssistant(message);
 * 没有 source 时 source 是 undefined，读 .replayState 直接抛
 *     TypeError: Cannot read properties of undefined (reading 'replayState')
 * 带上一份 {kind:'model', provider, model} 就会走设计好的降级路径 foreignAssistant()。
 * 这也解释了为什么第一句能通、第二句开始必炸：历史里一旦出现 assistant 消息就触发。 */
const oldCall = '  const messages = toMessages(payload && payload.messages);';
const newCall = '  let messages = toMessages(payload && payload.messages);';
if (code.includes(oldCall)) {
  code = code.replace(oldCall, newCall);
  steps.push('messages 改为可再加工');
} else if (code.includes('let messages = toMessages(')) {
  steps.push('messages 已可再加工（跳过）');
}

const oldGuard = [
  '  if (!route || !route.provider || !route.model) {',
  "    throw new Error('no model selected in DSH settings');",
  '  }',
].join('\n');
const newGuard = [
  oldGuard,
  '',
  '  // assistant 历史必须带 source：否则 dsh-llm-pi-ai 的 toPiAssistant() 会读 undefined.replayState 崩掉。',
  '  // 不带 replayState 就能走它的 foreignAssistant() 降级路径（provider 中立的历史）。',
  "  messages = messages.map((m) => (m.role === 'assistant'",
  "    ? { ...m, source: { kind: 'model', provider: route.provider, model: route.model } }",
  '    : m));',
].join('\n');
if (code.includes(oldGuard) && !code.includes("source: { kind: 'model', provider: route.provider")) {
  code = code.replace(oldGuard, newGuard);
  steps.push('assistant 补 source');
} else if (code.includes("source: { kind: 'model', provider: route.provider")) {
  steps.push('assistant source 已存在（跳过）');
} else {
  console.error('✗ 找不到 route 校验那段');
  process.exit(1);
}

console.log('改动：' + steps.join('、'));
console.log('文件大小 ' + before.length + ' → ' + code.length + ' chars');

// 语法自检：不允许把宿主编译坏。用 node --check（ESM，new Function 处理不了 import.meta）
const tmpCheck = src + '.tmp-check-' + process.pid + '.mjs';
try {
  fs.writeFileSync(tmpCheck, code);
  execSync('node --check "' + tmpCheck + '"', { stdio: 'pipe' });
} catch (err) {
  const msg = (err.stderr && err.stderr.toString()) || err.message;
  console.error('✗ 改完语法不过关，已中止：' + msg.split('\n').slice(0, 4).join('\n'));
  fs.unlinkSync(tmpCheck);
  process.exit(1);
} finally {
  if (fs.existsSync(tmpCheck)) fs.unlinkSync(tmpCheck);
}
console.log('语法自检通过');

if (checkOnly) {
  console.log('(--check 模式，未写文件)');
  process.exit(0);
}

function appRunning() {
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq DeepSeek Harness.exe"', {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.toLowerCase().indexOf('deepseek harness.exe') >= 0;
  } catch { return false; }
}

if (appRunning()) {
  console.error('\n拒绝写入：DSH 正在运行。改 node_modules 里的插件代码会触发热重载');
  console.error('（dsh-desktop-host 的重载 bug 会抛 INACTIVE_EFFECT 让应用打不开）。请先完全退出。');
  process.exit(2);
}

fs.copyFileSync(src, src + '.bak-' + Date.now());
fs.writeFileSync(src, code);
if (fs.existsSync(dest)) {
  fs.copyFileSync(src, dest);
  console.log('已写入工作区，并同步到 profile');
} else {
  console.log('已写入工作区（profile 里没有这个插件，跳过同步）');
}
console.log('现在重新打开 DeepSeek Harness，再跟三笠说一句话；失败会在 diag.log 里留下 chart-error/chat-fallback。');

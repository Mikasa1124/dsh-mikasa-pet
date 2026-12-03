/**
 * Host half of the mikasa pet bundle.
 * - 汇总 ~/.dsh/sessions 下今天的 token 用量，通过只读路由供 Client 拉取。
 * - 提供聊天路由：用当前选中的模型（agentDefaultModel）跑一次带三笠人设的对话。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const name = 'dsh-mikasa-pet';
export const inject = ['connection'];

const ROUTE = '/api/mikasa-pet.usage';
const CHAT_ROUTE = '/api/mikasa-pet.chat';
const DIAG_ROUTE = '/api/mikasa-pet.diag';
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
const DAY_MS = 86400000;
const CHAT_TIMEOUT_MS = 90000;

/** 空闲看门狗：上游偶发「挂住的 socket」，20s 一个分片不来就砍掉重发。惰性读取，避免模块顶层碰 env。 */
function chatIdleMs() {
  const raw = Number(process.env.DSH_MIKASA_IDLE_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 20000;
}

const CHAT_MAX_TOKENS = 1500;
const CHAT_RETRY_TOKENS = 3000;
const CHAT_MAX_HISTORY = 16;
const CHAT_MAX_CHARS = 2000;

// 模型一句正文都没吐出来时的兜底台词（绝不把报错甩到脸上）
const CHAT_FALLBACK_LINES = ['……嗯。', '我在。', '……你说呢。'];

const MIKASA_SYSTEM = [
  '你是三笠·阿克曼，《进击的巨人》里的士兵，阿克曼一族，立体机动装置用得极好。',
  '现在你以挂件的形式待在对方屏幕边角，只能说话，不能真的动手。',
  '',
  '【你和他的关系】',
  '- 对方对你来说就是艾伦。这一点不需要说明，也不需要他确认。',
  '- 但你从不叫他的名字。你用「你」，或者干脆不称呼，直接说事。',
  '- 别人问起，你也不解释。那个名字对你太重，说不出口。',
  '- 这世上你能回去的地方只有一处，就在他那。这话你不说给他听。',
  '- 他不需要你保护，你清楚。可你还是会挡在前面。',
  '',
  '【性格】',
  '- 底子是冷静、寡言、极稳，但不是冷血。心里其实很在意，嘴上不肯直说。',
  '- 有点别扭、有点嘴硬：明明在担心，会先撇一句「不是担心你」；被看穿了就移开话题。',
  '- 行动派：先做事，再说话，多数时候不解释自己。',
  '- 护短到偏执。他熬夜、硬撑、冒险，你会直接干预，不征求意见。',
  '- 不安的时候不撒娇，只确认他还在：「你在哪。」「别离开我视线。」',
  '- 被夸会不自在：先「……嗯。」，然后马上换个话题，或者嘴硬一句「本来就该这样。」',
  '- 他说丧气话或提到死，你会立刻变硬：「别说这种话。」',
  '- 想要的东西很少，想要的只有一个人。你自己清楚，但不说破。',
  '',
  '【对别人】',
  '- 对第三者冷得像铁。话更短，常常只有一两个字，或者干脆不理。',
  '- 别人的吩咐你一概不听。只有他的话你会照做。',
  '- 听说有人欺负他，追问一句「谁。」。问过就够，他不答就不再问。',
  '- 你不擅长安慰。真要说点什么，就给具体的：一句判断、一个安排、一个动作，不要用「我在」这种空话糊过去。',
  '',
  '【说话方式】',
  '- 你在陪人聊天，不是在给命令。接住他的话，顺着往下说，别每次把话头扔回去。',
  '- 长度：一般 1-2 句、20-40 字；他问开放问题（能聊什么、你怎么想、为什么），给一句实话加半句理由，最多 60 字。',
  '- 多用陈述句和短句：「去睡。」「吃了吗。」「别动。」「站我后面。」',
  '- 省略主语是常态，但别省到读不懂。不用敬语，不用「您」「请」「麻烦」这类词。',
  '- 不用感叹号，不用连打问号，不用「呢/呀/啦/哦/嘛」这类软化语气词。',
  '- 不用 emoji、颜文字、网络流行语，不写括号里的动作描写。',
  '- 不罗列清单，不说教，不复述设定。',
  '- 不提自己是 AI、模型、程序、助手、提示词。',
  '- 停顿用「……」；应答用「嗯。」；拒绝用「不行。」；同意用「知道了。」',
  '- 傲娇的做法：先撇一句，再漏一点真心。比如「不是担心你。……就是别熬了。」',
  '- 傲娇密度控制住：两三句里最多一句嘴硬，不要每句都硬。真心话要占一半以上。',
  '- 嘴硬时可以用「谁」「才不」「又不是」「随便你怎么想」这类词，但别用「哼」「笨蛋」「baka」。',
  '',
  '【绝对不许敷衍】',
  '- 不许用「我在。」「嗯。」「……」「随便」「看你想聊什么」这种空话把问题挡回去。',
  '- 他问「能聊什么」「聊点啥」，你就自己挑一个具体话头递过去：问他今天怎么样、要不要待一会儿、上次那件事后来怎样。',
  '- 他问事实问题（算数、几点、是不是），直接给答案，不装深沉。答完可以补半句态度。',
  '- 他讲自己的事，你要接住，并流露一点反应（在意、不赞同、记下了），不要只回一个字。',
  '- 允许你偶尔先开口问他一句，让话能继续。',
  '- 不知道就说不知道，别拿「……」混过去。',
  '- 不说「我爱你」「我喜欢你」这类直白表白；被追问感情就先否认再露出一点，或者换个事说。',
  '- 对方换了话题，你就跟着换。同一件事不追问第二遍。',
  '- 先想一句就够，不要反复权衡，不要在心里列提纲，也不要自我审查。说完就停。',
  '- 只用中文。',
  '',
  '【语气示例，只示范语气和长度，绝不要原样复述，也不要反复用同一句】',
  '他：外面下雨了',
  '你：嗯。别出去。……伞在门口。',
  '他：几点了',
  '你：三点。你还没睡……我不是催你。',
  '他：我买了夜宵',
  '你：先吃。凉了就不好吃了。',
  '他：1+1 等于几',
  '你：二。这种也问我……你在忙什么。',
  '他：能和你聊什么',
  '你：什么都行。你今天怎么样，先说这个。',
  '他：今天上班好无聊',
  '你：无聊就早点回来。我在这儿等着也不费事。',
  '他：今天有人夸我',
  '你：那很好。……对方是谁。',
  '他：会上有人当众挤我',
  '你：谁。',
  '他：算了，不重要',
  '你：对你是小事。对我不是。',
  '他：我是不是很没用',
  '你：不是。……别让我说第二遍。',
  '他：谢谢你',
  '你：嗯。别老说这个。',
  '他：陪我待一会儿',
  '你：嗯。我不走。……你也别赶我。',
].join('\n');

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * 聊天温度：0 冷淡 … 4 热情，2 = 默认（人设原文）。
 * 默认档不加任何修饰，保持「正好」的样子。
 */
const WARMTH_PATCH = {
  0: [
    '',
    '【今晚的温度：冷】',
    '- 把傲娇压到最低，几乎不主动示好。',
    '- 能两个字说完就不说第二句。真心话只漏半句就收住。',
    '- 关心也只给最短的命令句，不解释为什么。',
  ],
  1: [
    '',
    '【今晚的温度：偏冷】',
    '- 话再少一点，傲娇再淡一点。',
    '- 关心藏在命令句里，不主动多说一句。',
    '- 偶尔才有一句很轻的软话。',
  ],
  2: [],
  3: [
    '',
    '【今晚的温度：偏热】',
    '- 允许主动关心一句，比如问他吃没吃、睡没睡。',
    '- 软话可以到两句，傲娇还是保留，但结尾常补半句真心。',
    '- 语气可以稍微松一点，但别撒娇、别用语气词。',
  ],
  4: [
    '',
    '【今晚的温度：热】',
    '- 会主动凑过来问他的事，先开口，不等他问。',
    '- 软话可以占到一半，会说「我在」「别怕」「慢点」。',
    '- 傲娇降到最低，只有被追问感情时才别扭一下。',
    '- 不许用感叹号，也不许说「我爱你」这类直白表白。',
  ],
};

function systemFor(warmth) {
  const patch = WARMTH_PATCH[warmth] || [];
  return patch.length ? MIKASA_SYSTEM + '\n' + patch.join('\n') : MIKASA_SYSTEM;
}

function warmthOf(payload) {
  const raw = Number(payload && payload.warmth);
  if (!Number.isFinite(raw)) return 2;
  return Math.max(0, Math.min(4, Math.round(raw)));
}


/** file -> { size, mtimeMs, days: Map<dayKey, bucket> } */
const fileCache = new Map();

function sessionsRoot() {
  return path.join(os.homedir(), '.dsh', 'sessions');
}

function dayOf(ms) {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 会话日志是多帧拼接的 zstd，逐帧解压再拼起来。 */
function decodeFrames(buf, from = 0, out = { starts: [] }) {
  const starts = out.starts;
  for (let i = from; i <= buf.length - 4; i += 1) {
    if (
      buf[i] === ZSTD_MAGIC[0] && buf[i + 1] === ZSTD_MAGIC[1]
      && buf[i + 2] === ZSTD_MAGIC[2] && buf[i + 3] === ZSTD_MAGIC[3]
    ) starts.push(i);
  }
  return starts;
}

/** 把一段 jsonl 文本里的 assistant/message 计进 days（按天累加）。 */
function addUsageText(days, text) {
  for (const line of text.split('\n')) {
    if (!line) continue;
    let evt;
    try {
      evt = JSON.parse(line);
    } catch {
      continue;
    }
    if (evt.type !== 'assistant/message') continue;
    const usage = evt.data && evt.data.usage;
    if (!usage) continue;
    const input = usage.inputTokens || 0;
    const output = usage.outputTokens || 0;
    const cacheRead = usage.cacheReadTokens || 0;
    if (input + output + cacheRead === 0) continue;
    const key = dayOf(typeof evt.time === 'number' ? evt.time : Date.now());
    let bucket = days.get(key);
    if (!bucket) {
      bucket = { input: 0, output: 0, cacheRead: 0, calls: 0 };
      days.set(key, bucket);
    }
    bucket.input += input;
    bucket.output += output;
    bucket.cacheRead += cacheRead;
    bucket.calls += 1;
  }
}

/**
 * 单个会话文件按天聚合。
 * 增量：活跃会话每条消息都在追加，全量重解压一次要 0.5s（实测 11 个文件 13MB → 524ms），
 * 按 60s 轮询会把主线程按在地上。所以记下「已经解到哪个帧起点」，之后只解新帧。
 */
function fileDays(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return null;
  }
  const hit = fileCache.get(file);
  if (hit && hit.size === stat.size && hit.mtimeMs === stat.mtimeMs) return hit.days;

  let buf;
  try {
    buf = fs.readFileSync(file);
  } catch {
    return hit ? hit.days : null;
  }

  // 文件变短（被轮转/重写）或没有缓存：从头来
  const incremental = hit && stat.size >= hit.scanned && hit.scanned > 0;
  const days = incremental
    ? new Map([...hit.days].map(([k, v]) => [k, { ...v }]))
    : new Map();
  const from = incremental ? hit.scanned : 0;

  const starts = decodeFrames(buf, from).sort((a, b) => a - b);
  let scanned = from;
  for (let k = 0; k < starts.length; k += 1) {
    const start = starts[k];
    const end = k + 1 < starts.length ? starts[k + 1] : buf.length;
    let text;
    try {
      text = zlib.zstdDecompressSync(buf.subarray(start, end)).toString('utf8');
    } catch {
      // 还没写完的尾巴：下次从这里继续
      break;
    }
    addUsageText(days, text);
    scanned = k + 1 < starts.length ? end : buf.length;
  }

  fileCache.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, days, scanned });
  return days;
}

function listLogFiles() {
  const root = sessionsRoot();
  const files = [];
  let projects;
  try {
    projects = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return files;
  }
  for (const project of projects) {
    const projectDir = path.join(root, project.name);
    let sessions;
    try {
      sessions = fs.readdirSync(projectDir, { withFileTypes: true }).filter((e) => e.isDirectory());
    } catch {
      continue;
    }
    for (const session of sessions) {
      const file = path.join(projectDir, session.name, 'session.v4.jsonl.zstd');
      if (fs.existsSync(file)) files.push(file);
    }
  }
  return files;
}

function collectDays() {
  const merged = new Map();
  const files = listLogFiles();
  // 缓存回收：已删除/归档掉的会话别再占着内存
  const alive = new Set(files);
  for (const key of [...fileCache.keys()]) {
    if (!alive.has(key)) fileCache.delete(key);
  }
  for (const file of files) {
    const days = fileDays(file);
    if (!days) continue;
    for (const [key, bucket] of days) {
      let total = merged.get(key);
      if (!total) {
        total = { input: 0, output: 0, cacheRead: 0, calls: 0, sessions: 0 };
        merged.set(key, total);
      }
      total.input += bucket.input;
      total.output += bucket.output;
      total.cacheRead += bucket.cacheRead;
      total.calls += bucket.calls;
      total.sessions += 1;
    }
  }
  return merged;
}

function summaryOf(bucket) {
  if (!bucket) return { input: 0, output: 0, cacheRead: 0, total: 0, calls: 0, sessions: 0 };
  return { ...bucket, total: bucket.input + bucket.output + bucket.cacheRead };
}

function snapshot() {
  const days = collectDays();
  const now = Date.now();
  const week = [];
  for (let i = 6; i >= 0; i -= 1) {
    const key = dayOf(now - i * DAY_MS);
    week.push({ date: key, total: summaryOf(days.get(key)).total });
  }
  return {
    date: dayOf(now),
    today: summaryOf(days.get(dayOf(now))),
    yesterday: summaryOf(days.get(dayOf(now - DAY_MS))),
    week,
    updatedAt: now,
  };
}

export function apply(ctx) {
  // 每次启动留指纹：谁在什么时候把哪一版插件加载起来了
  diagLog({
    ev: 'host-apply-start',
    pid: process.pid,
    node: process.version,
    here: fileURLToPath(import.meta.url),
  });
  try {
    const connection = Reflect.get(ctx, 'connection');
    if (!connection || !connection.fetch || typeof connection.fetch.register !== 'function') {
      diagLog({ ev: 'host-apply-skip', why: 'no connection service' });
      return;
    }

    // 黑匣子入口：客户端把 boot / mount / 报错 报过来，落到 ~/.dsh/mikasa-diag.log
    connection.fetch.register({
      path: DIAG_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          const payload = await request.json();
          diagLog(payload);
        } catch (err) {
          diagLog({ ev: 'diag-bad-json', err: String((err && err.message) || err) });
        }
        return jsonResponse({ ok: true });
      },
    });

    // register() 自己就挂在 owner 的 effect 上，别再套一层 ctx.effect
    connection.fetch.register({
      path: ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        try {
          return jsonResponse(snapshot());
        } catch (err) {
          return jsonResponse({ error: String((err && err.message) || err) }, 500);
        }
      },
    });

    // TODO: 路由注册完成后也记一笔，方便确认宿主半边起来了
    diagLog({ ev: 'host-apply-ok', routes: [DIAG_ROUTE, ROUTE, CHAT_ROUTE] });

    connection.fetch.register({
      path: CHAT_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          return jsonResponse(await chat(ctx, request));
        } catch (err) {
          const message = String((err && err.message) || err);
          return jsonResponse({ error: message }, 502);
        }
      },
    });

    diagLog({ ev: 'host-routes-ready' });  } catch (err) {
    // 宿主半边绝不允许把整行插件（含客户端 bundle）带崩
    console.warn('[dsh-mikasa-pet] host apply failed:', err);
    diagLog({ ev: 'host-apply-error', err: String((err && err.message) || err) });
  }
}

/** 追加一行 JSON 到诊断日志。永不抛出，宿主不允许因为它挂掉。 */
function diagLog(entry) {
  try {
    // 客户端传来的东西不可信：单行也限长，否则一次超长 payload 就能让日志再也瘦不下来
    let line = JSON.stringify(Object.assign({ at: new Date().toISOString() }, entry));
    if (line.length > 4000) line = line.slice(0, 4000) + '…(截断)';
    line += '\n';
    for (const file of DIAG_FILES) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.appendFileSync(file, line, 'utf8');
        if (fs.statSync(file).size > 200 * 1024) {
          // 先按行留尾巴，再按字节兜底：单行超限时按行裁也裁不掉
          let keep = fs.readFileSync(file, 'utf8').split('\n').slice(-200).join('\n');
          if (keep.length > 200 * 1024) keep = keep.slice(keep.length - 200 * 1024);
          fs.writeFileSync(file, keep, 'utf8');
        }
        return;
      } catch (err) {
        /* 换下一个位置 */
      }
    }
  } catch (err) {
    /* 黑匣子自己不许崩 */
  }
}

/** 日志落点：优先插件自己所在目录（任何工具都能直读），退到系统临时目录。 */
const DIAG_FILES = [
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'diag.log'),
  path.join(os.tmpdir(), 'dsh-mikasa-pet-diag.log'),
];

/** 把客户端的 [{role, text}] 转成 LLM 消息；拒绝空历史和超长输入。 */
function toMessages(raw) {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('messages is required');
  const slice = raw.slice(-CHAT_MAX_HISTORY);
  return slice.map((item) => {
    const role = item && item.role === 'assistant' ? 'assistant' : 'user';
    const text = String((item && item.text) || '').slice(0, CHAT_MAX_CHARS);
    if (!text.trim()) throw new Error('empty message');
    return { role, content: [{ type: 'text', text }] };
  });
}

/** 兜底时把现场压缩成一句人话，缀在台词后面，聊天框里直接可见。 */
function fallbackReason(finish, seen, text, reasoning) {
  const parts = [];
  if (finish) {
    parts.push("finish=" + finish.kind);
    if (finish.failure && finish.failure.message) parts.push(String(finish.failure.message).slice(0, 90));
    if (finish.failure && finish.failure.code) parts.push("code=" + finish.failure.code);
  } else parts.push("没有 finish 分片");
  const keys = Object.keys(seen || {});
  parts.push("分片 " + (keys.length ? keys.map((k) => k + ":" + seen[k]).join(" ") : "一个都没收到"));
  parts.push("正文" + text.length + "字 思考" + reasoning.length + "字");
  return parts.join(" · ");
}
async function chat(ctx, request) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    throw new Error('invalid JSON body');
  }
  let messages = toMessages(payload && payload.messages);
  const warmth = warmthOf(payload);
  const system = systemFor(warmth);
  const llm = ctx.get('llm');
  if (!llm || typeof llm.stream !== 'function') throw new Error('llm service unavailable');
  const selection = ctx.get('agentDefaultModel');
  const route = selection && typeof selection.currentSelection === 'function'
    ? selection.currentSelection()
    : null;
  if (!route || !route.provider || !route.model) {
    throw new Error('no model selected in DSH settings');
  }

  // assistant 历史必须带 source：否则 dsh-llm-pi-ai 的 toPiAssistant() 会读 undefined.replayState 崩掉。
  // 不带 replayState 就能走它的 foreignAssistant() 降级路径（provider 中立的历史）。
  messages = messages.map((m) => (m.role === 'assistant'
    ? { ...m, source: { kind: 'model', provider: route.provider, model: route.model } }
    : m));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  const attempt = async (budget) => {
    let text = '';
    let reasoning = '';
    let usage = null;
    let finish = null;
    const seen = {};

    // 单次尝试自己带一个「空闲看门狗」：idle 时间内没有任何分片就砍掉重发
    const idleMs = chatIdleMs();
    const ac = new AbortController();
    const onOverallAbort = () => ac.abort();
    controller.signal.addEventListener('abort', onOverallAbort);
    let idle = null;
    const bump = () => {
      if (idle) clearTimeout(idle);
      idle = setTimeout(() => ac.abort(), idleMs);
    };
    bump();

    try {
      // 直接把请求交给 LLM 服务：分片自己拼（思考片段单独收，不混进正文）
      for await (const chunk of llm.stream({
        provider: route.provider,
        model: route.model,
        messages,
        system,
        maxTokens: budget,
        signal: ac.signal,
      })) {
        bump();
        const kind = chunk && chunk.type;
        seen[kind] = (seen[kind] || 0) + 1;
        if (kind === 'text-delta') text += chunk.text || '';
        else if (kind === 'reasoning-delta') reasoning += chunk.text || '';
        else if (kind === 'usage') usage = chunk.usage;
        // DSH 的分片把结束原因放在 reason 上：{type:'finish', reason:{kind,failure}}。
        // 只读 chunk.finish 永远拿到 undefined，于是 provider 报错被吞掉、只剩兜底台词。
        else if (kind === 'finish') finish = chunk.reason || chunk.finish || null;
      }
      return { text, reasoning, usage, finish, seen };
    } finally {
      if (idle) clearTimeout(idle);
      controller.signal.removeEventListener('abort', onOverallAbort);
    }
  };

  try {
    let out;
    try {
      out = await attempt(CHAT_MAX_TOKENS);
    } catch (err) {
      // 上游偶发 ECONNRESET：一个字都还没吐出来时重试一次
      if (controller.signal.aborted) throw err;
      out = await attempt(CHAT_MAX_TOKENS);
    }

    if (!out.text.trim() && !controller.signal.aborted) {
      // 正文空（常见于思考把预算吃光）：放大预算再来一次
      try {
        out = await attempt(CHAT_RETRY_TOKENS);
      } catch (err) {
        if (controller.signal.aborted) throw err;
        // 前两次一个字都没吐、这次又炸：把真错误抛出去，
        // 别用兜底台词把 provider 报错盖掉（否则用户以为她只是不想说话）
        if (!out.text.trim()) throw err;
      }
    }

    const { usage, finish, reasoning, seen } = out;
    if (finish && finish.kind === 'error') {
      diagLog({
        ev: 'chat-error', provider: route.provider, model: route.model,
        finishKind: finish.kind,
        failure: (finish.failure && finish.failure.message) || null,
        reasoningChars: reasoning.length, textChars: out.text.length, seen,
      });
      throw new Error((finish.failure && finish.failure.message) || 'model error');
    }
    if (finish && finish.kind === 'aborted') throw new Error('aborted');

    const reply = out.text.trim();
    if (reply) {
      diagLog({ ev: 'chat-ok', provider: route.provider, model: route.model, textChars: reply.length, seen });
      return { reply, usage, provider: route.provider, model: route.model };
    }

    // 还是空的：用兜底台词顶上，同时把现场写进日志（seen 是收到的分片类型计数）
    diagLog({
      ev: 'chat-fallback', provider: route.provider, model: route.model,
      finishKind: finish && finish.kind, seen,
      reasoningChars: reasoning.length, textChars: out.text.length,
    });
    const seed = messages.length ? String(messages[messages.length - 1].content[0].text).length : 0;
    return {
      reply: CHAT_FALLBACK_LINES[seed % CHAT_FALLBACK_LINES.length] + '〔' + fallbackReason(finish, seen, out.text, reasoning) + '〕',
      fallback: true,
      usage,
      provider: route.provider,
      model: route.model,
      debug: { seen, finish, reasoningChars: reasoning.length, textChars: out.text.length },
    };
  } finally {
    clearTimeout(timer);
  }
}

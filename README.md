# 三笠桌宠 · dsh-mikasa-pet

[English](./README.en.md) | 中文

给 DeepSeek Harness（DSH）桌面端用的像素桌宠。角色是《进击的巨人》的三笠·阿克曼。

挂在 DSH 的 `shell.overlay` 槽位上，跟主界面解耦：能拖、能摸头、会眨眼、会晕、会说话，还能用当前选中的模型跟她聊天（消耗你自己的 token）、实时显示今天的 token 用量。

![常规形态](preview-normal.png)

![摸头 / 专注计时 / 拖到边缘吸附](preview-features.png)

---


## 装

```bash
# 1. 放进 profile 的 node_modules（或在工作区里 pnpm link）
git clone <this-repo> dsh-mikasa-pet

# 2. profile 的 package.json 里加一条 file: 依赖 + bundles
#    C:\Users\<你>\.dsh\profiles\desktop\package.json
{
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "dsh-mikasa-pet"] } },
  "dependencies": { "dsh-mikasa-pet": "file:D:/path/to/dsh-mikasa-pet" }
}

# 3. 重启 DSH（宿主半边要重新加载），客户端 bundle 会自己跟着换
```

装完右下角会出现她。拖不动或看不见的话看 [排查](#排查) 一节。

## 用法

| 操作 | 结果 |
| --- | --- |
| 拖动 | 移动；松手有惯性，撞到视口边缘会滑回来 |
| 单击上半部 | 摸头，脸红 + 冒心心 |
| 单击中间 | 围巾 / 表情反应 |
| 单击下半部 | 身子反应，说一句 |
| 双击 | 睡觉 / 叫醒（`z Z`） |
| 滚轮 | 缩放 30%–100% |
| 右键 | 菜单：专注计时、缩放、睡觉、今日用量、聊天、温度、回到右下角、隐藏 |
| 头顶胶囊 | 「今日 xxx」看用量明细；「聊天」开聊天面板 |

**聊天**走宿主的 `/api/mikasa-pet.chat`，用你在 DSH 里当前选中的模型，因此会消耗你自己的 token，右下角会显示本次花了多少。历史只带最近 12 条，避免上下文无限长。

**温度**滑块（右键菜单里，0–4）只改语气：0 很冷淡 → 2 正好（默认）→ 4 很热情。人设不变的，她不会因为你调热就变成另一个人。

**专注计时**：25 / 50 分钟正计时，结束会提醒，可以接着休息 5 分钟。计时期间不影响她说话。

## 人设

- 对她来说，你是**艾伦**——但她从不叫你的名字，一次也不叫。
- 先想一句就够，不反复权衡（这条直接决定响应速度：龙椅思考型模型从 60s 压回 1.5s）。
- 绝不敷衍：不许用「嗯。」「我在。」这种两字打发，默认 20–40 字，需要展开时 60 字。
- 不承认自己是 AI，不谈模型、不谈系统。

完整提示词在 `index.js` 的 `MIKASA_SYSTEM`，可以直接改；`WARMTH_PATCH` 是按温度追加的修饰片段。

## 实现要点

- **两半**：`index.js` 是宿主半边（cordis 插件，注册三条路由）；`client.template.js` 是浏览器半边（`window.__ModuleLoader__.load` + `ctx.slots.register`）。
- **构建**：`node build.cjs` 把 `sprites/*.png` 内联成 base64 塞进 `client.js`，产物是单文件、无外部依赖。
- **路由**（宿主）：

  | 路由 | 方法 | 作用 |
  | --- | --- | --- |
  | `/api/mikasa-pet.usage` | GET | 扫 `~/.dsh/sessions` 汇总今天/昨天的 token |
  | `/api/mikasa-pet.chat` | POST | 用当前模型生成一句回复 |
  | `/api/mikasa-pet.diag` | POST | 客户端黑匣子，落到 `diag.log` |

- **上游抖动**：思考型模型偶尔会把预算吃光只吐 reasoning。宿主先 1500 token，空正文再放大到 3000，还空就用兜底台词顶上，并把 `debug` 带回来；单次尝试另有 20s 空闲看门狗，socket 挂住会砍掉重发。
- **美术**：`sprites/bust-pixel.png` 是底图，`face-*.png` 是 146×84 的脸部覆盖层（9 种表情：neutral / blink / happy / smug / blush / angry / surprise / sleep / dizzy）。`make-dizzy.cjs` 从眨眼脸重建晕眩脸——先把原眼睛整块擦成皮肤色再画 X，否则会重影。

## 排查

```bash
node check.cjs     # 文件体检 + 上次启动链路（diag.log）
node sync.cjs      # 构建产物同步进 profile，带清零/JSON 校验
node selftest.cjs  # 槽位注册 / 渲染 / 交互事件自测
```

`diag.log` 里正常的一串是：

```
host-apply-start → host-apply-ok → host-routes-ready
bundle-exec → factory → inject → register → rendered → visible
```

断在哪一环就是哪一环的问题：没有 `bundle-exec` 说明宿主没下发 bundle；有 `rendered` 没有 `visible` 说明她跑到视口外了（会自愈并记一行 `selfheal`）。

地址后面加 `?mikasa=reset` 可清掉位置/缩放/温度/睡眠/隐藏所有本地状态（桌面端拿不到地址栏，改用在控制台执行 `localStorage.clear()`）。

## 已知边界

- 只做了 web 平台（`platform: "web"`），没做原生。
- 聊天历史只存在内存里，刷新就没了（上限 60 条）。
- 她只活在 DSH 窗口里，不浮在桌面上。
- 桌面端永远只有一只：外壳是单实例（`requestSingleInstanceLock`）、只有一个主窗口，也没有「新建窗口」入口，再点一次图标只是把窗口叫到前面。网页版则是**每个浏览器标签一只**——插件挂在渲染层的 `shell.overlay` 槽位上，谁渲染谁有。

## 更新记录

**0.1.1**

- 修：`finish` 分片读错字段。DSH 发的是 `{ type: 'finish', reason: { kind, failure } }`，代码读的却是 `chunk.finish`，永远是 `undefined` —— 适配器出错时并不抛异常，只产出这个终结分片，于是 `finish.kind === 'error'` 的判断形同死代码，任何 provider 报错都被伪装成兜底台词「……嗯。」。
- 修：assistant 历史缺 `source` 元数据，第二句起必崩。`RequestMessage` 的 assistant 分支要求 `source`，而 `dsh-llm-pi-ai` 的 `toPiAssistant()` 和 `dsh-llm` 的 `forAdapter()` 都没有空值保护（`const source = message.source; if (source.replayState === undefined)`）→ `TypeError: Cannot read properties of undefined (reading 'replayState')`。补上 `{ kind: 'model', provider, model }` 后会走它们设计好的 `foreignAssistant()` 降级路径（provider 中立历史）。
- 新：兜底台词后面缀上现场（`finish=` / `failure` / 收到的分片类型计数 / 正文字数），聊天框里直接可见，不必翻日志。
- 新：`chat-ok` / `chat-error` / `chat-fallback` 三类事件写进 `diag.log`，带 `seen`（分片类型计数）。

**0.1.0**

- 初版：拖动惯性 / 边缘吸附 / 撞墙晕眩、三段热区反应、双击睡觉、滚轮缩放、专注计时、今日用量、聊天、温度滑块。
- 修：存档位置来自更大窗口时她停在视口外（挂载即 clamp + 1.5s 视口自愈）。
- 修：聊天面板朝下开会穿出视口底；面板坐标系从「相对身体」改为视口固定定位，避免二次偏移。
- 修：隐藏后没有回来的路 → 留一枚可点回的「笠」按钮（并且隐藏分支也渲染 `<style>`，否则按钮会失去定位）。
- 修：拖拽丢了 `pointerup` 后她会一直跟着光标走（补 `e.buttons` 守卫 + pointercancel / lostpointercapture）。
- 修：兜底 DOM 与真正的组件可能同时挂载（4s 兜底后正主才到）→ 正主出现即撤销兜底，`ready()` 不再被兜底骗过。
- 修：宿主每次轮询都在主线程全量同步解压会话日志（实测 13 MB → 524 ms）→ 改为按帧增量解析，只解新帧（实测 4 ms）。
- 修：第三次重试的异常被吞成兜底台词，provider 报错被伪装成她不想说话。
- 修：`mousemove` 每帧都量布局并重渲染整棵树 → rAF 节流 + 亚像素过滤。
- 修：错误/超时占位被当历史回传给模型；`messages` 无上限。
- 修：`diag.log` 单行超限后按行裁剪永远裁不干净 → 补按字节兜底，并限制单条 payload 长度。

## License

MIT。美术素材随仓库仅供个人桌面装饰使用。

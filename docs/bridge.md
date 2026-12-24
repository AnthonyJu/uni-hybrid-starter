# JS Bridge 协议与维护指南

> 最后核对：2026-12-24；协议版本：`1`。本文是桥接协议与更新方法的唯一真源，`README.md` 和 `AGENTS.md` 只引用本文，不复制完整协议；鸿蒙专项配置、实现位置和调试方法统一见 [harmony.md](harmony.md)。

## 1. 范围与原则

- 壳只承载远程 H5 和少量原生能力。登录、业务接口、账号信息、业务数据都不属于本模板。
- 协议是 **H5 主动请求、壳层响应**，不提供任意 JS 执行、动态代码加载或 H5 到 H5 的透传。
- H5 只能调用 `bridge/handlers.js` 中显式注册的命令；页面和调度层不按命令名写 `if` 分支。
- 平台差异放在 `bridge/handlers.js` 的条件编译块、或鸿蒙 UTS 插件里。

## 2. 核心文件职责

| 文件 | 职责 | 什么时候改 |
| --- | --- | --- |
| `pages/web-view/index.vue` | WebView 宿主页；生命周期、加载、APP-PLUS 与鸿蒙的收发适配 | 仅底层承载或注入方式变化时 |
| `bridge/index.js` | 协议 1 的消息归一、命令分发、错误包装、安全注入包装 | 仅协议或调度规则变化时 |
| `bridge/handlers.js` | 白名单命令及其平台实现 | **新增/修改原生能力主要改这里** |
| `config/index.js` | `appName` 与 `appUrl` 占位配置 | 换接入地址或名称时 |
| `uni_modules/uni-statusbar/` | 鸿蒙状态栏显隐/样式 UTS 插件 | 仅鸿蒙系统栏适配变化时，必须真机验证 |

依赖方向：`H5 → 页面收发层 → bridge/index.js → handlers.js → 平台 API → 页面回注 → window.__uniBridge.receive`。页面不能反向包含命令实现。

## 3. 消息协议（版本 1）

### 3.1 H5 → 壳：请求

H5 侧通过 `uni.postMessage({ data: 请求对象 })` 发送一个可 JSON 序列化的对象：

```json
{ "id": "h5-1", "method": "app.getInfo", "params": {} }
```

- `id`：必填，非空字符串或有限数字；H5 每次请求自行生成并在当前页面内唯一。
- `method`：必填，命令白名单中的名字，格式约定为 `domain.action`。
- `params`：可选，必须是普通对象，省略等价于 `{}`；嵌套值必须可 JSON 序列化。
- 没有有效 `id` 或非法 JSON 的载荷会被忽略并在控制台警告，因为无法安全关联响应。
- 同一次原始事件里包含多条消息时，按到达顺序依次处理。

### 3.2 壳 → H5：响应

壳层通过 `evalJS` 注入脚本，只调用固定的 `window.__uniBridge.receive(response)`。响应与请求的 `id` 对应：

```json
{ "id": "h5-1", "ok": true, "data": { "bridgeProtocol": 1, "platform": "android" } }
```

```json
{ "id": "h5-1", "ok": false, "error": { "code": "INVALID_PARAMS", "message": "orientation 必须是 landscape 或 portrait" } }
```

- 成功时业务结果在 `data`；处理器返回 `undefined` 时按 `null` 返回。
- 失败时 `error.code` 是稳定的机器可读错误码，`message` 只用于诊断，不要依赖它做业务判断。
- 处理器抛出的非 `BridgeError` 异常统一包装为 `COMMAND_FAILED`，不把堆栈返回给 H5。
- H5 必须在发起请求前定义 `window.__uniBridge.receive`；超时与请求记录由 H5 侧管理。

### 3.3 H5 客户端示例

H5 需要引入 DCloud 的 `uni.webview.js`（源项目放在 H5 的 `public/uni.webview.js` 并由 `index.html` 引入），在 `UniAppJSBridgeReady` 后发送消息。下面示例负责请求 id、超时与响应匹配：

```js
const pending = new Map()
let seq = 0

window.__uniBridge = {
  receive(response) {
    const item = pending.get(response.id)
    if (!item) return
    pending.delete(response.id)
    if (response.ok) {
      item.resolve(response.data)
      return
    }
    const error = new Error(response.error?.message || '原生调用失败')
    error.code = response.error?.code || 'UNKNOWN_BRIDGE_ERROR'
    item.reject(error)
  },
}

export function callNative(method, params = {}, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    if (!window.uni?.postMessage) {
      reject(new Error('UniApp WebView SDK 尚未就绪'))
      return
    }
    const id = `h5-${Date.now()}-${++seq}`
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('桥接调用超时'))
    }, timeoutMs)
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value) },
      reject: (error) => { clearTimeout(timer); reject(error) },
    })
    try {
      window.uni.postMessage({ data: { id, method, params } })
    }
    catch (error) {
      clearTimeout(timer)
      pending.delete(id)
      reject(error)
    }
  })
}

window.addEventListener('UniAppJSBridgeReady', () => {
  callNative('app.getInfo').then((info) => console.log('壳信息', info)).catch(console.error)
}, { once: true })
```

原 H5 对 iOS 还有“直接立即初始化 + 监听事件”的兜底；不同 `uni.webview.js` 版本的就绪事件触发时机可能不同，首屏调用前应以真机日志确认 `uni.postMessage` 已可用。

## 4. 当前命令

| method | params | 成功 data | 支持端与说明 |
| --- | --- | --- | --- |
| `app.getInfo` | `{}` | `{ appName, appVersion, platform, system, bridgeProtocol }` | Android/iOS、鸿蒙；返回公开壳信息，不含登录态或敏感配置 |
| `screen.setOrientation` | `{ orientation: 'landscape' \| 'portrait' }` | APP-PLUS：`{ orientation, mode: 'native' }`；鸿蒙：`{ orientation, mode: 'css' }` | Android/iOS 原生锁定方向；鸿蒙由壳隐藏/恢复状态栏并返回 `mode: 'css'`，H5 必须自己按方向旋转页面布局；H5 浏览器返回 `UNSUPPORTED_PLATFORM` |
| `screen.setStatusBarStyle` | `{ style: 'light' \| 'dark' }` | `{ style, mode: 'native' }` | Android/iOS 调用 `plus.navigator.setStatusBarStyle`；鸿蒙调用 UTS 插件切换状态栏文字/图标明暗；H5 返回 `UNSUPPORTED_PLATFORM` |
| `app.openSettings` | `{}` | `{}` | iOS 打开 `app-settings:`；Android/鸿蒙调用 `uni.openAppAuthorizeSetting`；不可用平台返回 `UNSUPPORTED_PLATFORM`，用户取消失败返回 `OPEN_SETTINGS_FAILED` |

### 4.1 错误码

| code | 触发条件 |
| --- | --- |
| `INVALID_REQUEST` | `method` 为空或不是字符串，或 `params` 不是对象 |
| `INVALID_PARAMS` | 命令参数校验失败，例如方向不是 `landscape/portrait` |
| `UNKNOWN_METHOD` | 不在白名单中的命令 |
| `UNSUPPORTED_PLATFORM` | 当前端没有实现该命令，或缺少对应系统 API |
| `OPEN_SETTINGS_FAILED` | 系统授权/设置页打开失败 |
| `COMMAND_FAILED` | 处理器抛出未分类异常 |

## 5. 各端收发细节

### 5.1 APP-PLUS（Android / iOS）

- 页面在 `onLoad` 里通过 `plus.webview.create('', 'app-webview', ...)` 创建 WebView，`loadURL(appConfig.appUrl)` 后挂到当前页面宿主。
- H5 → 壳：监听 `plus.globalEvent` 的 `plusMessage`，取 `event.data.args.data`，当 `name === 'postMessage'` 时把 `arg` 交给 `bridge.receive`。
- 壳 → H5：`webviewInstance.evalJS(script)`；`script` 由 `bridge/index.js` 的 `wrapBridgeResult` 生成。页面退出时移除监听并尽量关闭原生实例。
- 加载失败：`webviewInstance.onerror` 弹出提示，提示包含当前配置的 H5 地址，方便排查占位地址未替换或网络不可达。

### 5.2 APP-HARMONY（鸿蒙）

- 承载方式、上下文兼容、缓存参数、配置和调试均见 [harmony.md](harmony.md)；本节只保留桥接契约结论。
- H5 经页面级 `<web-view>` 的 `@message` 进入 `bridge.receive`（兼容数组、对象和 JSON 字符串）；响应通过兼容的上下文 API 回注。
- 本模板里鸿蒙 `screen.setOrientation` 返回 `mode: 'css'`，壳只隐藏/恢复状态栏，H5 必须自己旋转页面布局。

### 5.3 H5 浏览器

模板保留页面级 `<web-view>` 分支用于页面预览，但浏览器环境不保证具有原生 `uni.postMessage`、`evalJS` 或系统栏能力。桥接验收以目标 App 端为准，不能拿 H5 预览替代。

## 6. 鸿蒙专项文档

从原壳带出的全部鸿蒙适配——`manifest.json` 的 `app-harmony` 配置、页面收发兼容、状态栏 UTS 插件、修改位置、调用与日志排查、旧消息迁移和故意未抽范围——统一记录在 [harmony.md](harmony.md)。改鸿蒙功能、配置或 UTS 插件前先读并同步该文；桥接命令或返回结构变化时，仍需同步更新本文命令表与变更记录。

## 7. 新增或修改一条命令

1. **先改本文**：在命令表写清命令名、参数、成功 `data`、失败码、支持端、是否要求 H5 自己处理布局；破坏兼容时先定义新命令或新版本。
2. **实现处理器**：在 `bridge/handlers.js` 导出函数。先在开始时校验参数，不可预期失败抛 `new BridgeError(code, message)`；返回值和错误信息必须可 JSON 序列化，不要返回登录态或密钥。
3. **注册白名单**：把处理器加入文件末尾 `handlers` 的 `Object.freeze({...})` 映射。只修改这个映射，不在页面加命令名判断。
4. **处理平台差异**：用 `// #ifdef APP-PLUS`、`// #ifdef APP-HARMONY` 等条件编译块；不支持的端在函数末尾抛 `UNSUPPORTED_PLATFORM`。鸿蒙 UTS/C++ 等原生实现放对应 `uni_modules` 插件，导入必须保留条件编译，避免非鸿蒙构建解析不到模块；具体位置和注意事项查 [harmony.md](harmony.md)。
5. **调用与验证**：先在 H5 用第 3.3 节 `callNative(method, params)` 验证成功、非法参数、未知命令和超时；再在目标 App 端分别验证成功与失败路径。涉及权限或系统栏变化时必须在真机或对应模拟器复测。
6. **同步记录**：更新本文命令表、错误码（如有）、第 9 节变更记录；若影响项目约束，同时更新 `AGENTS.md`；`README.md` 只在能力概览变化时改。

处理器骨架示例（仅说明写法，示例中的 `example.ping` 并未注册）：

```js
export async function ping(params) {
  if (typeof params.value !== 'string') {
    throw new BridgeError('INVALID_PARAMS', 'value 必须是字符串')
  }
  return { value: params.value }
}
// 然后加入 handlers: { 'example.ping': ping }
```

## 8. 兼容性与安全规则

- **协议版本**：`bridge/index.js` 的 `BRIDGE_PROTOCOL_VERSION` 是信封版本，`app.getInfo` 会通过 `bridgeProtocol` 返回。仅当请求/响应信封或通用错误结构发生破坏性变化时递增，并在变更记录写迁移方式。
- **命令兼容**：新增可选参数、新增响应字段、增加新命令通常向后兼容；删除/重命名命令、让可选参数变必填、改变已有字段语义属于破坏性改动，改用新命令名或新版本，不能悄悄改写。
- **注入边界**：壳只执行 `window.__uniBridge.receive(<JSON>)` 这条固定脚本；`wrapBridgeResult` 对 `<`、U+2028、U+2029 做转义。绝不能把 H5 字符串直接交给 `evalJS` 或动态 `import()`。
- **白名单**：所有命令在 `handlers` 显式注册；不要通过字符串拼出处理器名或开放任意原生调用。
- **可信页面**：`appUrl` 指向的 H5 可以调用全部白名单能力；只加载自己控制、受信任的 HTTPS 页面，不把 URL 暴露为可被外部输入随意替换的参数。
- **最小泄露**：桥接只传完成任务所需的公开字段；认证信息、token、证书、密钥、公司域名、客户数据不上行也不下行。壳不支持跨域代理，业务请求应由 H5 自己发。

## 9. 已知限制与验收提醒

- 本仓库没有 H5 业务站、登录页或真实设备工程；目标平台的正式打包仍需配置自己的 DCloud AppID、图标、签名、包名和商店隐私材料。
- 鸿蒙横屏采用“壳隐藏状态栏 + H5 CSS 旋转”的协作模式，壳不会强制旋转系统 Activity；收到 `mode: 'css'` 后 H5 不旋转就会出现半屏/方向不一致。
- `app.openSettings` 能打开授权设置页，不代表应用已声明对应权限；需要权限时另按最小必要原则补 `manifest.json` 和目标端权限说明。
- 桥接是异步的：H5 未定义 `window.__uniBridge.receive` 时响应会被注入脚本的安全判断丢弃；H5 应通过超时提示而非假定同步返回。

## 10. 变更记录

| 日期 | 协议版本 | 变更 |
| --- | --- | --- |
| 2026-12-24 | 1 | 从源项目清理出通用壳：建立 `{ id, method, params }` 请求/响应协议；内置 `app.getInfo`、`screen.setOrientation`、`screen.setStatusBarStyle`、`app.openSettings`；纳入 APP-PLUS 与 APP-HARMONY 两种 WebView 收发适配和 `uni-statusbar` 鸿蒙 UTS 插件。 |

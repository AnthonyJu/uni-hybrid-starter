# 鸿蒙适配与配置说明

> 最后核对：2026-12-24。本文只记录从原 UniApp 壳中抽出的、本仓库实际保留的鸿蒙适配；不引入新的鸿蒙能力或上架教程。协议格式与命令契约见 [bridge.md](bridge.md)。

## 1. 范围：原壳带出的鸿蒙部分

| 原壳里的鸿蒙逻辑 | 本仓库对应位置 | 处理方式 |
| --- | --- | --- |
| 鸿蒙用 `<web-view>` 组件承载 H5，并把组件消息送入统一处理 | [pages/web-view/index.vue](../pages/web-view/index.vue) 的 `APP-HARMONY` 分支 | 保留 |
| 鸿蒙上下文创建与脚本注入的版本兼容 | [pages/web-view/index.vue](../pages/web-view/index.vue) 的 `injectToPage` | 保留 |
| 鸿蒙首次加载给 H5 地址追加 `timeStamp` 规避 WebView 缓存 | [pages/web-view/index.vue](../pages/web-view/index.vue) 的 `buildWebviewSrc` | 保留 |
| 横竖屏时隐藏/恢复状态栏、切换状态栏文字明暗的 UTS 插件 | [uni_modules/uni-statusbar](../uni_modules/uni-statusbar/package.json) | 保留并集中说明 |
| 命令按端分流到 `plus` 或鸿蒙 UTS 插件 | [bridge/handlers.js](../bridge/handlers.js) | 保留，统一进协议白名单 |
| `manifest.json` 的 `app-harmony` 基础配置 | [manifest.json](../manifest.json) | 保留字段，去掉原项目值 |
| 原壳登录/实人认证、业务权限、证书与签名密码、AppID | 无 | 故意不抽，见第 6 节 |

## 2. 文件地图：以后改哪里

| 想改什么 | 改哪里 | 同时注意什么 |
| --- | --- | --- |
| H5 地址、应用名 | [config/index.js](../config/index.js) | 鸿蒙和其他端共用；只填自己受信任的地址 |
| 鸿蒙应用包名 | [manifest.json](../manifest.json) 的 `app-harmony.distribute.bundleName` | 当前是占位值 `com.example.unihybridstarter`；发布时改成自己的包名，并保证证书/Profile 与包名一致 |
| 鸿蒙设备类型 | [manifest.json](../manifest.json) 的 `app-harmony.distribute.deviceTypes` | 当前是 `phone`、`tablet` |
| 鸿蒙原生模块 | [manifest.json](../manifest.json) 的 `app-harmony.distribute.modules` | 当前为空；原项目的实人认证等业务模块未带入，不要凭空加回 |
| 鸿蒙应用图标、启动图、签名/证书配置 | [manifest.json](../manifest.json) 的 `app-harmony.distribute` 或 HBuilderX 的鸿蒙配置界面 | 原壳的这些字段带公司资源与签名信息，本仓库没有复制；只填自己的真实值，绝不提交证书、密码、keystore、Profile |
| 鸿蒙是否向 H5 注入脚本、如何兼容旧版上下文 API | [pages/web-view/index.vue](../pages/web-view/index.vue) 的 `injectToPage` | 保留 `createWebViewContext || createWebviewContext`、`evalJS || evalJs`，调用时要 `.call(context, script)` |
| 鸿蒙 H5 首载缓存参数 | [pages/web-view/index.vue](../pages/web-view/index.vue) 的 `buildWebviewSrc` | 目前每次构造页面数据时追加 `timeStamp=<毫秒>`；已有查询串时用 `&` |
| 鸿蒙横竖屏行为 | [bridge/handlers.js](../bridge/handlers.js) 的 `setOrientation` + UTS 插件的 `setStatusBar` | 壳不会翻系统页面；H5 收到 `mode: "css"` 后必须自己按方向旋转布局 |
| 鸿蒙状态栏明暗 | [bridge/handlers.js](../bridge/handlers.js) 的 `setStatusBarStyle` + UTS 插件的 `setStatusBarStyle` | 只改状态栏文字/图标颜色，不改页面背景 |
| 鸿蒙状态栏如何找主窗口、失败怎么兜底 | [uni_modules/uni-statusbar/utssdk/app-harmony/index.uts](../uni_modules/uni-statusbar/utssdk/app-harmony/index.uts) | 先看 `setStatusBar`、`applyStatusBar`；不要改成 `setWindowLayoutFullScreen`，原因见第 5 节 |

原壳里还有 `harmony-configs/entry/src/main/module.json5` 一类业务工程配置（定位、相机、麦克风、实人认证模块等）。本模板没有申请这些业务权限，也没有带入该目录；以后确需新权限时，只按对应功能补最小必要项，不复制原项目整份配置。

## 3. 清单与版本：现有文件里做了什么

### 3.1 `manifest.json` 的鸿蒙段

```json
"app-harmony": {
  "distribute": {
    "bundleName": "com.example.unihybridstarter",
    "deviceTypes": ["phone", "tablet"],
    "modules": {}
  }
}
```

- 这是清理后的基础值；原壳里的 `signingConfigs`、公司 `bundleName`、图标/启动图、实名认证模块和签名密码都没有照搬。
- 需要正式打包时，优先在 HBuilderX 的 `manifest.json → 鸿蒙 App 配置`里改；签名证书由 HBuilderX/DevEco 生成或配置后，不要把含密码的配置写进公开仓库。
- `manifest.json` 的 `name`、`versionName`、`versionCode` 与鸿蒙共用；改版本时注意保持这一处一致。

### 3.2 `pages/web-view/index.vue` 的鸿蒙分支

模板部分：APP-HARMONY 走非 APP-PLUS 分支，渲染：

```html
<web-view id="app-webview" :src="webviewSrc" @message="onWebviewMessage" />
```

脚本部分：

- `buildWebviewSrc()`：只有在 APP-HARMONY 构建时给 `appConfig.appUrl` 追加 `timeStamp=<Date.now()>`；其他端返回原地址。
- `onWebviewMessage(event)`：把 `event.detail.data` 交给 `bridge.receive`；`bridge/index.js` 兼容数组、对象和 JSON 字符串。
- `injectToPage(script)`：没有 `plus.webview` 实例时，取 `uni.createWebViewContext || uni.createWebviewContext`，用 `('app-webview', pageProxy)` 创建上下文，再取 `context.evalJS || context.evalJs` 并 `evalFn.call(context, script)`。不要在鸿蒙分支里走 `plus.webview`、`plus.screen`、`plus.navigator`，鸿蒙构建里没有这些能力。
- `pageProxy` 在 `onLoad` 中由页面实例赋值，页面卸载时清空；写回调用链时保持这个顺序。

### 3.3 `bridge/handlers.js` 的鸿蒙分支

两个命令通过条件编译导入 UTS 插件：

```js
// #ifdef APP-HARMONY
import { setStatusBar as setHarmonyStatusBar, setStatusBarStyle as setHarmonyStatusBarStyle } from '@/uni_modules/uni-statusbar'
// #endif
```

| H5 调用 | 鸿蒙分支实际动作 | 返回给 H5 的 data |
| --- | --- | --- |
| `screen.setOrientation({ orientation: 'landscape' })` | `setHarmonyStatusBar(false)`，隐藏状态栏但保留底部导航栏 | `{ orientation: 'landscape', mode: 'css' }` |
| `screen.setOrientation({ orientation: 'portrait' })` | `setHarmonyStatusBar(true)`，恢复状态栏和导航栏 | `{ orientation: 'portrait', mode: 'css' }` |
| `screen.setStatusBarStyle({ style: 'light' })` | `setHarmonyStatusBarStyle(true)`，状态栏文字/图标变白 | `{ style: 'light', mode: 'native' }` |
| `screen.setStatusBarStyle({ style: 'dark' })` | `setHarmonyStatusBarStyle(false)`，状态栏文字/图标变黑 | `{ style: 'dark', mode: 'native' }` |

- 鸿蒙分支只在 `// #ifdef APP-HARMONY` 内；`plus` 分支只在 `// #ifdef APP-PLUS` 内；条件编译不能删掉，否则非目标端可能解析不到 UTS 插件或误走 `plus`。
- 打开系统设置命令 `app.openSettings` 在鸿蒙走 `uni.openAppAuthorizeSetting`，与 Android 的兜底路径一致；iOS 的 `app-settings:` 只在 APP-PLUS 分支。

### 3.4 UTS 插件 `uni_modules/uni-statusbar`

文件：

- [package.json](../uni_modules/uni-statusbar/package.json)：插件声明，`version` 为 `0.0.1`。
- [utssdk/app-harmony/index.uts](../uni_modules/uni-statusbar/utssdk/app-harmony/index.uts)：唯一实现。

插件职责：

- `setStatusBar(show)`：横屏时 `show=false`，调用 `setWindowSystemBarEnable(['navigation'])` 隐藏状态栏、保留底部导航；竖屏时 `show=true`，传 `['status', 'navigation']`。若新 API 失败，回退到 `setSpecificSystemBarEnabled('status', show)`。
- `setStatusBarStyle(light)`：调用 `setWindowSystemBarProperties({ statusBarContentColor })`，白色或黑色，只改状态栏字体。
- 主窗口来源：`UTSHarmony.onAppAbilityWindowStageCreate` 时缓存主窗口；未触发时依次回退 `UTSHarmony.getCurrentWindow()`、`window.getLastWindow(getContext())`。不要把这段兜底简化成只取一次，原实现特别处理了“生命周期回调可能不触发”的情况。

## 4. 怎么调、怎么改

### 4.1 调用链与日志

1. H5 先按 [bridge.md](bridge.md) 第 3.3 节定义 `window.__uniBridge.receive`，在 `UniAppJSBridgeReady` 后调用 `callNative(...)`。
2. 鸿蒙壳通过 `<web-view>` 的 `@message` 收消息，经 `bridge/index.js` 白名单分发到 `bridge/handlers.js`，再由 `injectToPage` 注入响应。
3. 先调 `app.getInfo`，确认返回 `bridgeProtocol: 1`；再分别调横竖屏与状态栏命令，验证 H5 的 CSS 旋转和壳层系统栏效果。
4. 壳层控制台日志按前缀定位：
   - `[web-view] 当前上下文不支持 createWebViewContext/createWebviewContext`：当前基础库/版本没取到上下文构造器。
   - `[web-view] 当前上下文不支持 evalJS/evalJs`：取到了上下文对象但两个注入方法都不可用。
   - `[web-view] 向 H5 注入脚本失败:` 或 `[web-view] 桥接消息处理失败:`：看后续异常。
   - `[bridge] 忽略缺少有效 id 的消息`、`[bridge] 回传结果失败:`：检查 H5 请求字段或回注通道。
   - `uni-statusbar:` 开头：UTS 插件的主窗口来源、系统栏调用成功/失败。
5. 如果 H5 没反应，先确认 H5 侧 `window.__uniBridge.receive` 已定义、`uni.postMessage` 已就绪，再排查 `@message` 是否到达壳层。

### 4.2 修改检查清单

- 改鸿蒙相关代码后，先检查条件编译注释仍包围完整块，再在 HBuilderX 选择 APP-HARMONY 目标构建/运行；仅跑 H5 浏览器不能证明鸿蒙分支可用。
- 改 `injectToPage` 时，同时测试新版/旧版 `createWebViewContext`/`createWebviewContext` 与 `evalJS`/`evalJs` 的回退逻辑，保持 `this` 绑定。
- 改 `setOrientation` 时，同时更新本文、[bridge.md](bridge.md) 的命令表和 H5 侧 CSS 旋转说明；鸿蒙只负责状态栏，不负责页面旋转。
- 改 UTS 插件后重新检查 `setStatusBar` 中“先 `setWindowSystemBarEnable`、失败再 `setSpecificSystemBarEnabled`”的回退，以及主窗口三级回退。

### 4.3 已知限制（原实现就有的）

- 插件内部捕获系统调用异常并只写日志，不向 JS 抛出；因此桥接返回 `ok: true` 只能说明命令已执行到插件，不能证明系统栏状态一定切换成功。以 `uni-statusbar:` 日志和真机表现为准。
- 不要改用 `setWindowLayoutFullScreen(true)` 来实现全屏：原实现记录过模拟器上恢复后整个窗口输入坐标偏移一个状态栏高度的问题；隐藏状态栏本身已经能铺满内容。
- 鸿蒙没有 `plus.screen`；横竖屏是“壳隐藏/恢复状态栏 + H5 CSS 旋转”的协作模式，不是系统强制旋转。
- H5 里依赖 `UniAppJSBridgeReady` 就绪时机；不同 `uni.webview.js` 版本在 iOS/鸿蒙上的触发时机需以实际 H5 日志确认。

## 5. 与原壳旧消息的对应关系（迁移时参考）

原壳/H5 的零散字符串消息已统一成版本 1 的 `{ id, method, params }` 协议；以下仅列出原鸿蒙页面里实际处理过的消息与现命令的对应，供对照旧 H5 代码：

| 原 H5 的 `uni.postMessage` 旧写法 | 本仓库新调用 | 说明 |
| --- | --- | --- |
| `{ data: 'getUniAppInfo' }` | `app.getInfo` | 原响应 `window.setUniAppInfo`，现响应 `window.__uniBridge.receive` |
| `{ data: 'setLandscape' }` / `{ data: 'setPortrait' }` | `screen.setOrientation({ orientation: 'landscape' \| 'portrait' })` | 鸿蒙都返回 `mode: 'css'` |
| `{ data: 'setStatusBarLight' }` / `{ data: 'setStatusBarDark' }` | `screen.setStatusBarStyle({ style: 'light' \| 'dark' })` | 鸿蒙/APP-PLUS 共用命令名 |
| `{ data: 'openLocationSettings' }` / `{ data: 'openAppSettings' }` | `app.openSettings` | 原两个字符串都走设置页；新命令带请求 id |
| `{ data: 'getWebToken' }`、`{ data: 'logout' }`、`{ action: 'makePhoneCall' \| 'getLocation' \| 'startRecord' \| 'stopRecord' }` 等 | 未纳入 | 属于原业务登录或业务原生能力（应用 token、电话、定位、录音），本模板没有这些业务 |

## 6. 故意未抽的鸿蒙内容

为保持“简单 UniApp 混合壳”并避免带出公司业务，以下原项目里的鸿蒙相关部分没有进入本仓库：

- `App.vue` 的鸿蒙首启隐私同意门禁、`components/privacy-dialog`、`utils/privacy.js`：依赖原业务登录流程与公司隐私协议文案。
- 原 `pages/login` 的 APP-HARMONY 弹窗逻辑、实人认证页和 `uni-frv-external` 模块。
- `harmony-configs` 里的定位、相机、麦克风、实人认证等权限/模块声明。
- `manifest.json` 里原项目的 `bundleName`、`appid`、签名证书、密码、图标/启动图以及公司信息。
- 原壳的旧字符串分支与页面内旧回调没有原样保留：状态栏明暗、横竖屏、打开设置已映射为第 5 节的新命令，`window.setUniAppInfo` 改为 `window.__uniBridge.receive`；其余业务回调未带入。

需要在新项目中恢复上述哪一项时，应单独作为新需求评估，而不是从原项目整段复制。

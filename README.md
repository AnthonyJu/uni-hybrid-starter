# uni-hybrid-starter

一个最小的 **UniApp Vue 3 + WebView + JS Bridge** 混合应用壳模板。壳只负责承载自己的 H5 和少量原生能力，业务页面、登录、地图、音视频等全部留在 H5 中，按项目需要自行接入。

本仓库是从一个实际项目清理出来的通用骨架：不包含原项目的账号体系、业务接口、品牌、公司域名、证书、签名、AppID 或上架材料。

## 结构

```text
.
├── config/index.js                    # H5 地址与应用名（唯一需要先改的配置）
├── bridge/index.js                    # 桥接协议、命令分发、响应注入包装
├── bridge/handlers.js                 # 允许 H5 调用的命令与平台实现
├── pages/web-view/index.vue           # 唯一页面：WebView 宿主与平台收发适配
├── docs/bridge.md                     # 桥接协议与后续更新方法的唯一真源
├── docs/harmony.md                    # 鸿蒙已有适配：配置、改动、调试与限制
├── uni_modules/uni-statusbar/         # 鸿蒙状态栏 UTS 插件
├── App.vue / main.js / pages.json
├── manifest.json / uni.scss / index.html
└── AGENTS.md                          # 后续开发者与 AI 的项目约束
```

## 快速开始

1. 用 HBuilderX 打开本目录（Vue 3；项目不依赖 npm 包，也没有自定义 CLI 构建脚本）。
2. 修改 [config/index.js](config/index.js)：把 `appName`、`appUrl` 换成自己的名称和可访问的 HTTPS H5 地址。
3. 在自己的 H5 里接入桥接监听与 `uni.postMessage`；协议和可直接复制的客户端示例见 [docs/bridge.md](docs/bridge.md)。H5 还需引入 UniApp 的 `uni.webview.js` 并在 `UniAppJSBridgeReady` 后发送消息。
4. 用 HBuilderX 运行到目标平台。`manifest.json` 的 `appid` 为空、鸿蒙 `bundleName` 是占位值；正式打包前在 HBuilderX 中换成自己的 DCloud AppID、包名/Bundle ID，并配置图标和签名。仓库不保存这些发布材料。

当前可用的四个桥接命令：`app.getInfo`、`screen.setOrientation`、`screen.setStatusBarStyle`、`app.openSettings`。

## 端差异

| 端 | 承载方式 | 壳 → H5 | H5 → 壳 | 横屏 |
| --- | --- | --- | --- | --- |
| Android / iOS（APP-PLUS） | `plus.webview` 手动创建并挂载 | `webview.evalJS` | `plusMessage` | `plus.screen.lockOrientation` 原生旋转 |
| 鸿蒙（APP-HARMONY） | 页面级 `<web-view>` 组件 | `uni.createWebViewContext(...).evalJS`，兼容 `createWebviewContext` 与 `evalJs` 写法 | 组件 `@message` | 壳隐藏状态栏，**H5 自己用 CSS 旋转页面** |
| H5 浏览器 | `<web-view>` 预览 | 取决于浏览器与 SDK | 取决于浏览器与 SDK | 未实现，不作为原生桥接验收环境 |

鸿蒙相关配置、代码分支、UTS 插件、调试方法和限制统一记在 [docs/harmony.md](docs/harmony.md)；桥接协议仍以 [docs/bridge.md](docs/bridge.md) 为准。

## 安全边界

- `appUrl` 加载的 H5 能调用白名单中的壳能力，只接自己控制的受信任页面；不要把任意用户输入当作 URL。
- 壳不会主动向 H5 注入 token、账号或业务数据，也没有任意 JS 执行接口。不要把密钥、签名、证书、客户信息写进模板。
- 只有 `bridge/handlers.js` 中显式注册的方法可被调用；新增能力先补协议文档，再实现并验证参数和失败路径。

## 修改桥接

先读 [docs/bridge.md](docs/bridge.md) 和 [AGENTS.md](AGENTS.md)。简言之：新增或修改命令主要改 `bridge/handlers.js` 与协议文档；页面只负责平台收发，不在这里堆命令分支。

## 修改鸿蒙适配

先读 [docs/harmony.md](docs/harmony.md)。该文只记录从原壳实际抽出的鸿蒙内容：改哪一处、怎么调用、怎么看日志、旧消息怎么对应，以及哪些业务适配特意没有收录。

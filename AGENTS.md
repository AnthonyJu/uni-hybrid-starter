# AGENTS.md

> 最后核对：2026-12-24。开始改动前读 `README.md`、`docs/bridge.md`；涉及鸿蒙再读 `docs/harmony.md`。

## 1. 项目概览

- 定位：最小的 UniApp Vue 3 + WebView + JS Bridge 混合壳模板，面向 Android/iOS（APP-PLUS）与鸿蒙（APP-HARMONY）；不含业务 H5、登录、接口、实名认证、地图或业务插件。
- 形态：HBuilderX 工程，无 npm 运行依赖、无自定义 CLI 构建脚本、无自动化测试套件；入口是 `pages/web-view/index`。
- 外部服务：只有 `config/index.js` 的占位 `appUrl`；发布前由使用者替换为受信任的 HTTPS H5。

## 2. 快速检查命令

| 目的 | 做法 | 备注 |
| --- | --- | --- |
| 语法检查 | `node --check bridge/index.js`、`node --check bridge/handlers.js`、`node --check config/index.js` | 只查 JS 语法，不解析 `.vue` 或 UTS |
| 构建/运行 | 用 HBuilderX 打开仓库根目录，选择目标端运行 | 真机/平台结果为准；本仓库不承诺无 HBuilderX 的命令行构建 |
| 桥接验证 | 在受信任 H5 中引入 `uni.webview.js`，按 `docs/bridge.md` 第 3.3 节发请求 | H5 浏览器只是预览，不是原生桥接验收 |

## 3. 目录地图

| 路径 | 作用 | 需要看的时候 |
| --- | --- | --- |
| `pages/web-view/index.vue` | WebView 宿主、APP-PLUS/鸿蒙收发适配 | 改底层通道或页面生命周期时 |
| `bridge/index.js` | 协议 1、白名单分发、错误与安全注入包装 | 改协议/调度规则时 |
| `bridge/handlers.js` | 命令实现与平台条件编译 | **新增/修改命令主要改这里** |
| `config/index.js` | 名称与 H5 占位地址 | 换接入地址时 |
| `uni_modules/uni-statusbar/` | 鸿蒙状态栏 UTS 插件 | 改鸿蒙系统栏适配时 |
| `docs/bridge.md` | 协议、命令、更新步骤、已知限制的唯一真源 | 每次改桥接前必须读并同步 |
| `docs/harmony.md` | 原壳已有鸿蒙适配的唯一说明：配置、分支、UTS、调试、迁移与未抽范围 | 每次改鸿蒙配置、页面兼容或 UTS 前必须读并同步 |

## 4. 架构约束

- 数据流：`H5 → uni.postMessage → 页面收发层 → bridge/index.js → handlers.js → 平台 API → 页面 evalJS → window.__uniBridge.receive`。
- 页面只负责平台承载/注入；禁止在 `pages/web-view/index.vue` 重新堆按 `method` 判断的 `if` 链，也禁止绕过 `handlers` 白名单。
- 新增或修改命令：先改 `docs/bridge.md` 的命令表与兼容性说明，再改 `handlers.js` 实现、校验和注册，然后在目标端调用成功与失败路径。
- 鸿蒙相关内容只记录已从原壳抽出的逻辑，不引入新能力或通用上架教程；改动先对齐 `docs/harmony.md`，协议返回变化再同步 `docs/bridge.md`。
- 协议信封变化才提升 `BRIDGE_PROTOCOL_VERSION`；删除/重命名命令、改必填参数或已有字段语义属于破坏性变更，改用新命令/版本。
- APP-HARMONY 导入 UTS 插件必须留在 `// #ifdef APP-HARMONY` 条件编译内；鸿蒙与 APP-PLUS 的收发差异只在页面/平台实现里处理。

## 5. 代码约定

- 保持 `type: "module"`、2 空格缩进、无分号风格，中文注释解释平台原因、失败模式与约束。
- 可预期命令失败抛 `BridgeError(code, message)`；不要向 H5 返回堆栈、密钥、登录态或公司内部信息。
- 回注 H5 只使用 `wrapBridgeResult` 生成的固定脚本，禁止把 H5 输入拼进 `evalJS`、动态 `import()` 或 `eval`。
- 配置保持公开占位值；不得写入真实域名、内网 IP、账号密码、token、证书、keystore、公司/客户信息或原项目品牌资产。
- 不把 `app-web` 业务站、登录/实人认证或业务插件搬回来；保持模板最小。

## 6. 验证与完成标准

| 改动类型 | 最小验证 | 完成标准 |
| --- | --- | --- |
| 文档/配置 | 检查与代码实际名称一致；JSON/链接无占位符残留 | README、AGENTS、bridge、harmony 文档无冲突 |
| `bridge/index.js` | `node --check` + 临时脚本验证成功、未知命令、非法参数、错误回传和转义注入 | 不抛出未处理拒绝，不执行 H5 字符串 |
| `handlers.js` | `node --check`；HBuilderX 构建；在目标端用真实 H5 调用 | 成功、非法参数、失败路径均有正确响应 |
| 页面/鸿蒙适配/UTS | HBuilderX 构建到目标端并真机/模拟器验证 | APP-PLUS 与鸿蒙都能收发；横屏/状态栏与文档一致 |

- 没有自动化测试套件；临时验证脚本只放 `_tmp/`，用完清理，不进提交。
- H5 浏览器预览、静态语法检查不能替代目标 App 或鸿蒙真机验证；验证不到的部分必须明确说明未验证。
- 提交前自查：文档是否随协议/能力变化同步；是否误带敏感数据；`git diff` 是否只含本次任务。

## 7. 安全边界

- 这是公开仓库：提交前扫描公司名、客户名、真实域名、内网 IP、AppID、证书/签名文件、密钥、token、原项目品牌素材。
- `appUrl` 页面能调用全部已注册命令；只允许自己控制的受信任 HTTPS 页面，不把地址变成可被外部输入替换的参数。
- 不提交 `.env`、`keystore/`、`.hbuilderx/`、证书、签名配置或个人路径；`manifest.json` 只保留占位 `appid`/包名/权限。
- 推送、公开仓库创建、发 PR/评论或安装全局依赖：先取得用户明确同意。

## 8. 已知坑与历史决策

- 鸿蒙 `createWebViewContext`/`createWebviewContext`、`evalJS`/`evalJs` 都有版本差异，必须保留双写法回退；注入调用要保持 `evalFn.call(context, script)` 的 `this`。
- 鸿蒙没有 `plus.screen`：`screen.setOrientation` 返回 `mode: "css"`，只隐藏/恢复状态栏；H5 必须自己用 CSS 旋转布局。
- UTS 插件内日志错误不抛给 JS；桥接 `ok: true` 只表示命令已调用，系统栏是否生效看 `uni-statusbar:` 日志。
- 鸿蒙不要启用 `setWindowLayoutFullScreen` 做全屏切换：模拟器恢复后可能输入坐标偏移一个状态栏高度。
- 鸿蒙 `web-view` 首载追加 `timeStamp` 规避缓存；H5 需先引入 `uni.webview.js` 并确保 `UniAppJSBridgeReady` 已触发再调用。
- `manifest.json` 的 `appid` 为空、`bundleName` 是 `com.example.unihybridstarter` 占位值；正式打包前由使用者替换。

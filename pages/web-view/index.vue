<template>
  <!-- #ifdef APP-PLUS -->
  <view class="webview-host" />
  <!-- #endif -->
  <!-- #ifndef APP-PLUS -->
  <web-view id="app-webview" :src="webviewSrc" @message="onWebviewMessage" />
  <!-- #endif -->
</template>

<script>
import { appConfig } from '@/config/index.js'
import { handlers } from '@/bridge/handlers.js'
import { createBridge, wrapBridgeResult } from '@/bridge/index.js'

let webviewInstance = null
let pageProxy = null

function buildWebviewSrc() {
  // #ifdef APP-HARMONY
  // 鸿蒙 web-view 复用缓存时可能保留旧页面，首次加载用时间戳区分每次壳会话。
  const separator = appConfig.appUrl.includes('?') ? '&' : '?'
  return `${appConfig.appUrl}${separator}timeStamp=${Date.now()}`
  // #endif
  // #ifndef APP-HARMONY
  return appConfig.appUrl
  // #endif
}

/**
 * 向 H5 注入脚本：
 * - APP-PLUS 使用手动创建的 plus.webview.evalJS；
 * - APP-HARMONY 使用页面级 web-view 的上下文，兼容 createWebViewContext 与 createWebviewContext，
 *   以及 evalJS 与 evalJs 的版本差异。两个方法名只在运行时分支，不用为版本维护两套页面。
 */
function injectToPage(script) {
  if (webviewInstance) {
    webviewInstance.evalJS(script)
    return
  }

  try {
    const createContext = uni.createWebViewContext || uni.createWebviewContext
    if (typeof createContext !== 'function') {
      console.warn('[web-view] 当前上下文不支持 createWebViewContext/createWebviewContext')
      return
    }
    const context = pageProxy ? createContext('app-webview', pageProxy) : createContext('app-webview')
    const evalFn = context?.evalJS || context?.evalJs
    if (typeof evalFn !== 'function') {
      console.warn('[web-view] 当前上下文不支持 evalJS/evalJs')
      return
    }
    evalFn.call(context, script)
  }
  catch (error) {
    console.warn('[web-view] 向 H5 注入脚本失败:', error)
  }
}

function sendBridgeResponse(result) {
  injectToPage(wrapBridgeResult(result))
}

const bridge = createBridge({ handlers, send: sendBridgeResponse })

function receiveFromH5(raw) {
  bridge.receive(raw).catch((error) => {
    console.warn('[web-view] 桥接消息处理失败:', error)
  })
}

function handlePlusMessage(event) {
  const payload = event?.data?.args?.data
  if (payload?.name === 'postMessage') {
    receiveFromH5(payload.arg)
  }
}

function showLoadError() {
  uni.showModal({
    title: 'H5 加载失败',
    content: `请检查网络，并确认 H5 地址可访问：${appConfig.appUrl}`,
    showCancel: false,
  })
}

export default {
  data() {
    return {
      webviewSrc: buildWebviewSrc(),
    }
  },

  onLoad() {
    pageProxy = this
    // #ifdef APP-PLUS
    this.mountPlusWebview()
    // #endif
  },

  onUnload() {
    // #ifdef APP-PLUS
    if (typeof plus !== 'undefined') {
      plus.globalEvent.removeEventListener('plusMessage', handlePlusMessage)
    }
    if (webviewInstance) {
      try {
        webviewInstance.close()
      }
      catch {
        // 页面退出时原生实例可能已由系统回收，不需要再阻断退出。
      }
      webviewInstance = null
    }
    // #endif
    pageProxy = null
  },

  methods: {
    mountPlusWebview() {
      // #ifdef APP-PLUS
      if (typeof plus === 'undefined') return
      webviewInstance = plus.webview.create('', 'app-webview', {
        backButtonAutoControl: 'none',
        hardwareAccelerated: true,
        cachemode: 'noCache',
        userSelect: false,
      })
      webviewInstance.loadURL(appConfig.appUrl)
      webviewInstance.onerror = showLoadError

      const pages = getCurrentPages()
      const currentPage = pages[pages.length - 1]
      const host = currentPage?.$getAppWebview?.()
      if (host) {
        host.append(webviewInstance)
      }
      else {
        console.warn('[web-view] 未取得宿主页面，无法挂载原生 WebView')
      }

      plus.globalEvent.addEventListener('plusMessage', handlePlusMessage)
      // #endif
    },

    onWebviewMessage(event) {
      // 鸿蒙 / H5 / 其他平台的页面级 web-view 事件。
      receiveFromH5(event?.detail?.data)
    },
  },
}
</script>

<style>
.webview-host {
  width: 100%;
  height: 100vh;
  background-color: #ffffff;
}
</style>

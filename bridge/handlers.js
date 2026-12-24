import { appConfig } from '../config/index.js'
import { BridgeError, BRIDGE_PROTOCOL_VERSION } from './index.js'

// 鸿蒙的 UTS 插件只在 APP-HARMONY 构建中加载；其他端由预处理器移除。
// #ifdef APP-HARMONY
import { setStatusBar as setHarmonyStatusBar, setStatusBarStyle as setHarmonyStatusBarStyle } from '@/uni_modules/uni-statusbar'
// #endif

function readSystemInfo() {
  try {
    return uni.getSystemInfoSync() || {}
  }
  catch {
    return {}
  }
}

/** 读取壳层公开信息，不返回任何登录态、签名或业务配置。 */
export async function getAppInfo() {
  const info = readSystemInfo()
  return {
    appName: appConfig.appName,
    appVersion: info.appVersion || info.appWgtVersion || '',
    platform: info.platform || info.osName || '',
    system: info.system || info.osVersion || '',
    bridgeProtocol: BRIDGE_PROTOCOL_VERSION,
  }
}

/**
 * 横竖屏切换。
 * - APP-PLUS（Android/iOS）：原生锁定方向，H5 不需要自己做布局旋转。
 * - APP-HARMONY：没有 plus.screen，壳层只隐藏/恢复状态栏；H5 必须按屏幕方向用 CSS 旋转页面。
 * 返回的 mode 告诉 H5 实际采用了哪种策略。
 */
export async function setOrientation(params) {
  const orientation = params?.orientation
  if (orientation !== 'landscape' && orientation !== 'portrait') {
    throw new BridgeError('INVALID_PARAMS', 'orientation 必须是 landscape 或 portrait')
  }

  // #ifdef APP-PLUS
  plus.screen.lockOrientation(orientation === 'landscape' ? 'landscape-primary' : 'portrait-primary')
  return { orientation, mode: 'native' }
  // #endif

  // #ifdef APP-HARMONY
  // landscape 隐藏状态栏（保留底部导航栏），portrait 恢复；不切换窗口全屏布局，避免输入坐标偏移。
  await setHarmonyStatusBar(orientation === 'portrait')
  return { orientation, mode: 'css' }
  // #endif

  throw new BridgeError('UNSUPPORTED_PLATFORM', '当前平台未实现横竖屏切换')
}

/** 切换状态栏文字/图标明暗；只影响系统状态栏，不修改页面正文颜色。 */
export async function setStatusBarStyle(params) {
  const style = params?.style
  if (style !== 'light' && style !== 'dark') {
    throw new BridgeError('INVALID_PARAMS', 'style 必须是 light 或 dark')
  }

  // #ifdef APP-PLUS
  plus.navigator.setStatusBarStyle(style === 'light' ? 'light' : 'dark')
  return { style, mode: 'native' }
  // #endif

  // #ifdef APP-HARMONY
  await setHarmonyStatusBarStyle(style === 'light')
  return { style, mode: 'native' }
  // #endif

  throw new BridgeError('UNSUPPORTED_PLATFORM', '当前平台未实现状态栏样式切换')
}

/** 打开当前应用的系统授权/设置页；iOS 走 app-settings，Android 与鸿蒙走 uni API。 */
export async function openAppSettings() {
  // #ifdef APP-PLUS
  if (readSystemInfo().platform === 'ios') {
    plus.runtime.openURL('app-settings:')
    return {}
  }
  // #endif

  if (typeof uni.openAppAuthorizeSetting !== 'function') {
    throw new BridgeError('UNSUPPORTED_PLATFORM', '当前平台不支持打开应用设置页')
  }
  return new Promise((resolve, reject) => {
    uni.openAppAuthorizeSetting({
      success: () => resolve({}),
      fail: error => reject(new BridgeError('OPEN_SETTINGS_FAILED', error?.errMsg || '无法打开系统设置'))
    })
  })
}

/** 命令白名单：H5 只能调用这里显式注册的方法。 */
export const handlers = Object.freeze({
  'app.getInfo': getAppInfo,
  'screen.setOrientation': setOrientation,
  'screen.setStatusBarStyle': setStatusBarStyle,
  'app.openSettings': openAppSettings,
})

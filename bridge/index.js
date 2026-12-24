export const BRIDGE_PROTOCOL_VERSION = 1

/** 桥接命令主动抛出的可预期错误；message 和 code 会原样返回给 H5。 */
export class BridgeError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'BridgeError'
    this.code = code
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidId(id) {
  return (typeof id === 'string' && id.length > 0) || (typeof id === 'number' && Number.isFinite(id))
}

/**
 * 将 plusMessage 或 web-view @message 的原始载荷归一为消息数组。
 * 字符串只接受 JSON 对象；缺少 id 的载荷由 dispatch 忽略，因为无法安全回传。
 */
export function normalizeMessages(raw) {
  const input = Array.isArray(raw) ? raw : [raw]
  const messages = []
  for (const item of input) {
    if (typeof item === 'string') {
      try {
        const parsed = JSON.parse(item)
        if (isRecord(parsed)) messages.push(parsed)
      }
      catch {
        // 非 JSON 文本不属于当前协议，直接忽略。
      }
    }
    else if (isRecord(item)) {
      messages.push(item)
    }
  }
  return messages
}

/**
 * 注入脚本只调用固定的 window.__uniBridge.receive，不拼接或执行 H5 传入的字符串。
 * JSON 中的 < 与行分隔符转义后仍能被 JS 还原为原值，同时避免破坏注入脚本。
 */
export function wrapBridgeResult(result) {
  const json = JSON.stringify(result)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `window.__uniBridge && typeof window.__uniBridge.receive === 'function' && window.__uniBridge.receive(${json})`
}

/**
 * 创建协议处理器。handlers 是 method -> 异步处理器 的白名单，send 负责把响应送回 H5。
 * 页面只调用 receive；新增命令改 handlers.js，不在这里堆平台或业务分支。
 */
export function createBridge({ handlers, send } = {}) {
  if (!isRecord(handlers)) throw new TypeError('createBridge 需要 handlers 映射')
  if (typeof send !== 'function') throw new TypeError('createBridge 需要 send 函数')

  async function deliver(response) {
    try {
      await send(response)
    }
    catch (error) {
      console.warn('[bridge] 回传结果失败:', error)
    }
  }

  async function handle(message) {
    const { id } = message
    if (!isValidId(id)) {
      console.warn('[bridge] 忽略缺少有效 id 的消息')
      return
    }

    try {
      if (typeof message.method !== 'string' || !message.method) {
        throw new BridgeError('INVALID_REQUEST', 'message.method 必须是非空字符串')
      }
      if (message.params !== undefined && message.params !== null && !isRecord(message.params)) {
        throw new BridgeError('INVALID_REQUEST', 'message.params 必须是对象')
      }
      if (!Object.prototype.hasOwnProperty.call(handlers, message.method) || typeof handlers[message.method] !== 'function') {
        throw new BridgeError('UNKNOWN_METHOD', `不支持的桥接方法: ${message.method}`)
      }
      const data = await handlers[message.method](message.params ?? {})
      await deliver({ id, ok: true, data: data ?? null })
    }
    catch (error) {
      const code = error instanceof BridgeError ? error.code : 'COMMAND_FAILED'
      const messageText = error instanceof Error && error.message ? error.message : '桥接方法执行失败'
      await deliver({ id, ok: false, error: { code, message: messageText } })
    }
  }

  return {
    async receive(raw) {
      for (const message of normalizeMessages(raw)) {
        await handle(message)
      }
    },
  }
}

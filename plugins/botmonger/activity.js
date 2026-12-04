'use strict'
const fs = require('node:fs')

class ChannelActivity {
  delivered = new Set()
  tools = new Map()
  session = null
  receipt = null
  pendingUntil = 0

  constructor(path) {
    this.path = path?.startsWith('/') ? path : null
  }

  deliver(receipt) {
    if (!receipt) return
    this.delivered.add(receipt)
    if (this.delivered.size > 500) this.delivered.delete(this.delivered.values().next().value)
    this.pendingUntil = Date.now() + 45000
  }

  acknowledge(receipt) {
    if (!this.delivered.delete(receipt)) return
    this.clear()
    this.receipt = receipt
    if (this.path) {
      try { this.fd = fs.openSync(this.path, 'wx+', 0o600) } catch { /* Hooks are optional. */ }
    }
    this.partial = ''
    this.pendingUntil = Date.now() + 120000
  }

  clear() {
    if (this.fd !== undefined) {
      fs.closeSync(this.fd)
      this.fd = undefined
      try { fs.unlinkSync(this.path) } catch { /* The launcher may have already exited. */ }
    }
    this.receipt = null
    this.session = null
    this.turn = null
    this.pendingUntil = 0
    this.tools.clear()
  }

  observe(event) {
    if (!this.receipt) return
    if (event.type === 'PostToolUse' && event.receipt === this.receipt) {
      this.session = event.session
      this.turn = event.turn
      return
    }
    if (!this.session || event.session !== this.session) return
    if (event.type === 'UserPromptSubmit' || event.type === 'SessionEnd') return this.clear()
    if (this.turn && event.turn && this.turn !== event.turn) return
    if (event.type === 'Stop' || event.type === 'StopFailure') this.clear()
    else if (event.type === 'PreToolUse' && event.id) {
      const known = ['reading', 'editing', 'searching', 'command', 'tool']
      this.tools.set(event.id, known.includes(event.phase) ? event.phase : 'tool')
    } else this.tools.delete(event.id)
  }

  get phase() {
    this.readHooks()
    if (!this.session && this.pendingUntil < Date.now()) this.clear()
    return this.receipt ? Array.from(this.tools.values()).at(-1) ?? 'working' : 'idle'
  }

  readHooks() {
    if (this.fd === undefined) return
    const buffer = Buffer.alloc(4096)
    try {
      while (this.fd !== undefined) {
        const size = fs.readSync(this.fd, buffer, 0, buffer.length, null)
        if (!size) break
        const lines = (this.partial + buffer.toString('utf8', 0, size)).split('\n')
        this.partial = lines.pop()
        for (const line of lines) this.observe(JSON.parse(line))
      }
    } catch { this.clear() }
  }
}

module.exports = { ChannelActivity }

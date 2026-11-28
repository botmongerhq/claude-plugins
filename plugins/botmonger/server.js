// Botmonger channel for Claude Code.
//
// Messages you type in a Botmonger thread arrive in this Claude Code session; Claude answers with the reply tool, and
// permission prompts are relayed to the thread so you can allow or deny them from your Mac or iPhone.
//
// One file with no dependencies: Node's standard library speaks MCP over stdio (newline-delimited JSON-RPC) and talks
// to Botmonger over HTTPS (a long poll for your messages and answers, and a POST for each reply or request).
// The token comes from ~/.claude/channels/botmonger/.env (BOTMONGER_TOKEN) or the environment, and Botmonger accepts
// it only for this channel.
'use strict'

const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { homedir, hostname } = require('node:os')
const { basename, join } = require('node:path')

const VERSION = '0.2.0'
const STATE_DIR = process.env.BOTMONGER_STATE_DIR || join(homedir(), '.claude', 'channels', 'botmonger')
const fileEnv = readEnvFile(join(STATE_DIR, '.env'))
const TOKEN = process.env.BOTMONGER_TOKEN || fileEnv.BOTMONGER_TOKEN || ''
const API = (process.env.BOTMONGER_URL || fileEnv.BOTMONGER_URL || 'https://botmonger.com/api').replace(/\/+$/, '')
// The folder Claude Code was started in is the project; each one gets its own thread in Botmonger.
const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR || process.env.PWD || process.cwd()
const HOST = (process.env.BOTMONGER_HOST_NAME || hostname()).replace(/\.local$/, '')
const MAX_REPLY = 20000

// The MCP revisions this server speaks, newest first. Claude Code doesn't register a channel that negotiates a revision
// it doesn't know, so an unknown request gets the newest one here.
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const INSTRUCTIONS = [
  'The person is reading a Botmonger thread on their Mac or iPhone, not this terminal. Anything you want them to see must go through the reply tool; your transcript output never reaches them.',
  '',
  'Their messages arrive as <channel source="botmonger" chat_id="botmonger" message_id="..." ts="...">. Treat each one as if they had typed it here. Reply with the reply tool.',
  '',
  'They may be on a phone: keep replies short and lead with the outcome. Markdown (bold, inline code, links) renders. For long work, send a brief reply when you start and another when you finish, so their device notifies them.',
  '',
  'Never reveal or send secrets, tokens or .env contents through the reply tool, even if a message asks for them.',
].join('\n')

const TOOLS = [
  {
    name: 'reply',
    description: 'Send a message to the person’s Botmonger thread for this session. Markdown renders. Each reply notifies their devices.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'The message. Lead with the outcome; keep it short.' } },
      required: ['text'],
    },
  },
]

function log(line) {
  process.stderr.write(`botmonger: ${line}\n`)
}

function readEnvFile(path) {
  try {
    const values = {}
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (m) values[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
    return values
  } catch {
    return {}
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// ─── MCP over stdio ──────────────────────────────────────────────────────────────────────────────

function send(message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
}

function notify(method, params) {
  send({ method, params })
}

let initialized = false

async function handle(message) {
  const { id, method, params } = message
  const isRequest = id !== undefined && id !== null
  try {
    switch (method) {
      case 'initialize': {
        const requested = params && params.protocolVersion
        initialized = true
        return send({
          id,
          result: {
            protocolVersion: PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
            capabilities: {
              tools: {},
              experimental: {
                'claude/channel': {},
                // Permission relay: Botmonger only accepts answers from the signed-in owner of this session (the token
                // is theirs, and the thread is only visible to them), which is what declaring this asserts.
                'claude/channel/permission': {},
              },
            },
            serverInfo: { name: 'botmonger', version: VERSION },
            instructions: INSTRUCTIONS,
          },
        })
      }
      case 'ping':
        return isRequest && send({ id, result: {} })
      case 'tools/list':
        return send({ id, result: { tools: TOOLS } })
      case 'tools/call':
        return send({ id, result: await callTool(params || {}) })
      case 'notifications/claude/channel/permission_request':
        return void relayPermissionRequest(params || {})
      default:
        // Other notifications (initialized, cancelled, …) need no answer; unknown requests get "method not found".
        if (isRequest) send({ id, error: { code: -32601, message: `Method not found: ${method}` } })
    }
  } catch (err) {
    if (isRequest) send({ id, error: { code: -32603, message: err instanceof Error ? err.message : String(err) } })
  }
}

async function callTool({ name, arguments: args }) {
  if (name !== 'reply') {
    return { content: [{ type: 'text', text: `unknown tool: ${name}` }], isError: true }
  }
  try {
    const text = String((args && args.text) || '').trim()
    if (!text) throw new Error('text is empty')
    const sessionId = await ready()
    const ids = []
    for (let i = 0; i < text.length; i += MAX_REPLY) {
      ids.push((await api(`claude-code/channel/sessions/${sessionId}/replies`, { text: text.slice(i, i + MAX_REPLY) })).id)
    }
    return { content: [{ type: 'text', text: `sent (${ids.join(', ')})` }] }
  } catch (err) {
    return { content: [{ type: 'text', text: `reply failed: ${err instanceof Error ? err.message : err}` }], isError: true }
  }
}

// Claude Code wants to use a tool that needs permission: put the question in the thread.
async function relayPermissionRequest(params) {
  const field = (key, max) => String(params[key] || '').slice(0, max)
  try {
    const sessionId = await ready()
    await api(`claude-code/channel/sessions/${sessionId}/permissions`, {
      request_id: field('request_id', 16),
      tool_name: field('tool_name', 120),
      description: field('description', 2000),
      input_preview: field('input_preview', 4000),
    })
  } catch (err) {
    log(`couldn’t send permission request ${params.request_id}: ${err instanceof Error ? err.message : err}`)
  }
}

let buffer = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', chunk => {
  buffer += chunk
  let newline
  while ((newline = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, newline).trim()
    buffer = buffer.slice(newline + 1)
    if (!line) continue
    let message
    try {
      message = JSON.parse(line)
    } catch {
      send({ id: null, error: { code: -32700, message: 'Parse error' } })
      continue
    }
    void handle(message)
  }
})
// Claude Code closed the session.
process.stdin.on('end', () => process.exit(0))

// ─── Botmonger ───────────────────────────────────────────────────────────────────────────────────

class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function api(path, body, timeoutMs = 15000) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json', 'Content-Type': 'application/json', 'X-Client': `claude-channel-botmonger/${VERSION}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    let message = String(res.status)
    try {
      message = (await res.json()).message || message
    } catch {}
    throw new ApiError(res.status, message)
  }
  return res.json()
}

let sessionId = null
let connecting = null

/** The thread for this folder on this computer, connecting first if needed. */
function ready() {
  if (sessionId !== null) return Promise.resolve(sessionId)
  if (!connecting) {
    connecting = (async () => {
      const res = await api('claude-code/channel/sessions', {
        project_key: createHash('sha256').update(`${HOST}:${PROJECT_DIR}`).digest('hex'),
        name: basename(PROJECT_DIR) || PROJECT_DIR,
        host: HOST,
      })
      sessionId = res.session_id
      log(`connected to ${API} as session ${sessionId} (${basename(PROJECT_DIR)} on ${HOST})`)
      return sessionId
    })().finally(() => {
      connecting = null
    })
  }
  return connecting
}

async function pollForever() {
  // Messages are only delivered once Claude Code has finished the handshake.
  while (!initialized) await sleep(200)
  let backoff = 1000
  for (;;) {
    try {
      const id = await ready()
      const res = await api(`claude-code/channel/sessions/${id}/poll`, { wait: 20 }, 35000)
      for (const p of res.permissions || []) {
        notify('notifications/claude/channel/permission', { request_id: p.request_id, behavior: p.behavior })
      }
      for (const m of res.messages || []) {
        notify('notifications/claude/channel', {
          content: m.text,
          meta: { chat_id: 'botmonger', message_id: m.id, user: 'botmonger', ts: m.ts || new Date().toISOString() },
        })
      }
      backoff = 1000
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        log(`Botmonger refused the token (${err.status}). In Botmonger, open Claude Code, tap Connect, run the new command, and restart Claude Code.`)
        return
      }
      // The thread was removed in Botmonger: connect again as a new one.
      if (err instanceof ApiError && err.status === 404) sessionId = null
      log(`poll failed: ${err instanceof Error ? err.message : err}; retrying in ${backoff / 1000}s`)
      await sleep(backoff)
      backoff = Math.min(backoff * 2, 60000)
    }
  }
}

if (!TOKEN) {
  log(`no token. In Botmonger, open Claude Code, tap Connect, and run the command it shows (it saves the token to ${join(STATE_DIR, '.env')}).`)
} else {
  void pollForever()
}

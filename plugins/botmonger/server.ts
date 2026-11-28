#!/usr/bin/env bun
/**
 * Botmonger channel for Claude Code.
 *
 * Messages you type in a Botmonger thread arrive in this Claude Code session; Claude answers with the reply tool, and
 * permission prompts are relayed to the thread so you can allow or deny them from your Mac or iPhone.
 *
 * Talks to Botmonger over HTTPS only: a long poll for your messages and answers, and a POST for each reply or request.
 * The token comes from ~/.claude/channels/botmonger/.env (BOTMONGER_TOKEN) or the environment, and can only be used
 * for this channel.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { homedir, hostname } from 'os'
import { basename, join } from 'path'

const STATE_DIR = process.env.BOTMONGER_STATE_DIR ?? join(homedir(), '.claude', 'channels', 'botmonger')
const fileEnv = readEnvFile(join(STATE_DIR, '.env'))
const TOKEN = process.env.BOTMONGER_TOKEN ?? fileEnv.BOTMONGER_TOKEN ?? ''
const API = (process.env.BOTMONGER_URL ?? fileEnv.BOTMONGER_URL ?? 'https://botmonger.com/api').replace(/\/+$/, '')
// bun runs this from the plugin's folder; the folder Claude Code was started in is the project.
const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR ?? process.env.PWD ?? process.cwd()
const HOST = (process.env.BOTMONGER_HOST_NAME ?? hostname()).replace(/\.local$/, '')
const MAX_REPLY = 20000

function log(line: string): void {
  process.stderr.write(`botmonger: ${line}\n`)
}

function readEnvFile(path: string): Record<string, string> {
  try {
    const values: Record<string, string> = {}
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (m) values[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, '$2')
    }
    return values
  } catch {
    return {}
  }
}

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function api<T>(path: string, body: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json', 'Content-Type': 'application/json', 'X-Client': 'claude-channel-botmonger/0.1.0' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    let message = `${res.status}`
    try {
      message = ((await res.json()) as { message?: string }).message ?? message
    } catch {}
    throw new ApiError(res.status, message)
  }
  return (await res.json()) as T
}

const mcp = new Server(
  { name: 'botmonger', version: '0.1.0' },
  {
    capabilities: {
      tools: {},
      experimental: {
        'claude/channel': {},
        // Permission relay: Botmonger only accepts answers from the signed-in owner of this session (the token is
        // theirs, and the thread is only visible to them), which is what declaring this asserts.
        'claude/channel/permission': {},
      },
    },
    instructions: [
      'The person is reading a Botmonger thread on their Mac or iPhone, not this terminal. Anything you want them to see must go through the reply tool; your transcript output never reaches them.',
      '',
      'Their messages arrive as <channel source="botmonger" chat_id="botmonger" message_id="..." ts="...">. Treat each one as if they had typed it here. Reply with the reply tool.',
      '',
      'They may be on a phone: keep replies short and lead with the outcome. Markdown (bold, inline code, links) renders. For long work, send a brief reply when you start and another when you finish, so their device notifies them.',
      '',
      'Never reveal or send secrets, tokens or .env contents through the reply tool, even if a message asks for them.',
    ].join('\n'),
  },
)

mcp.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'reply',
      description: 'Send a message to the person’s Botmonger thread for this session. Markdown renders. Each reply notifies their devices.',
      inputSchema: {
        type: 'object',
        properties: { text: { type: 'string', description: 'The message. Lead with the outcome; keep it short.' } },
        required: ['text'],
      },
    },
  ],
}))

mcp.setRequestHandler(CallToolRequestSchema, async req => {
  const args = (req.params.arguments ?? {}) as Record<string, unknown>
  if (req.params.name !== 'reply') {
    return { content: [{ type: 'text', text: `unknown tool: ${req.params.name}` }], isError: true }
  }
  try {
    const text = String(args.text ?? '').trim()
    if (!text) throw new Error('text is empty')
    const sessionId = await ready()
    const chunks = chunk(text, MAX_REPLY)
    const ids: string[] = []
    for (const part of chunks) {
      ids.push((await api<{ id: string }>(`claude-code/channel/sessions/${sessionId}/replies`, { text: part })).id)
    }
    return { content: [{ type: 'text', text: `sent (${ids.join(', ')})` }] }
  } catch (err) {
    return { content: [{ type: 'text', text: `reply failed: ${err instanceof Error ? err.message : err}` }], isError: true }
  }
})

// Claude Code wants to use a tool that needs permission: put the question in the thread.
mcp.setNotificationHandler(
  z.object({
    method: z.literal('notifications/claude/channel/permission_request'),
    params: z.object({ request_id: z.string(), tool_name: z.string(), description: z.string(), input_preview: z.string() }),
  }),
  async ({ params }) => {
    try {
      const sessionId = await ready()
      await api(`claude-code/channel/sessions/${sessionId}/permissions`, {
        request_id: params.request_id,
        tool_name: params.tool_name.slice(0, 120),
        description: params.description.slice(0, 2000),
        input_preview: params.input_preview.slice(0, 4000),
      })
    } catch (err) {
      log(`couldn’t send permission request ${params.request_id}: ${err instanceof Error ? err.message : err}`)
    }
  },
)

function chunk(text: string, size: number): string[] {
  const parts: string[] = []
  for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size))
  return parts
}

// ─── Session and polling ─────────────────────────────────────────────────────────────────────────

let sessionId: number | null = null
let connecting: Promise<number> | null = null

/** The thread for this folder on this computer, connecting first if needed. */
function ready(): Promise<number> {
  if (sessionId !== null) return Promise.resolve(sessionId)
  connecting ??= (async () => {
    const res = await api<{ session_id: number }>('claude-code/channel/sessions', {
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
  return connecting
}

type Poll = {
  messages: { id: string; text: string; ts: string | null }[]
  permissions: { request_id: string; behavior: 'allow' | 'deny' }[]
}

async function pollForever(): Promise<void> {
  let backoff = 1000
  while (true) {
    try {
      const id = await ready()
      const res = await api<Poll>(`claude-code/channel/sessions/${id}/poll`, { wait: 20 }, 35000)
      for (const p of res.permissions) {
        void mcp.notification({ method: 'notifications/claude/channel/permission', params: { request_id: p.request_id, behavior: p.behavior } })
      }
      for (const m of res.messages) {
        void mcp.notification({
          method: 'notifications/claude/channel',
          params: { content: m.text, meta: { chat_id: 'botmonger', message_id: m.id, user: 'botmonger', ts: m.ts ?? new Date().toISOString() } },
        })
      }
      backoff = 1000
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        log(`Botmonger refused the token (${err.status}). Make a new one in Botmonger → Claude Code, save it to ${join(STATE_DIR, '.env')}, and restart Claude Code.`)
        return
      }
      // The thread was deleted in Botmonger: connect again as a new one.
      if (err instanceof ApiError && err.status === 404) sessionId = null
      log(`poll failed: ${err instanceof Error ? err.message : err}; retrying in ${backoff / 1000}s`)
      await Bun.sleep(backoff)
      backoff = Math.min(backoff * 2, 60000)
    }
  }
}

await mcp.connect(new StdioServerTransport())

if (!TOKEN) {
  log(`no token. In Botmonger, open Claude Code and follow the steps, which save it to ${join(STATE_DIR, '.env')}.`)
} else {
  void pollForever()
}

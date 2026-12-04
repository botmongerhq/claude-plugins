// Forward only a category and correlation IDs to the MCP server in this launcher.
'use strict'
const fs = require('node:fs')

async function run() {
  const path = process.env.BOTMONGER_ACTIVITY_FILE
  if (!path) return
  process.stdin.setEncoding('utf8')
  let input = ''
  for await (const chunk of process.stdin) input += chunk
  const hook = JSON.parse(input)
  if (!hook.session_id || hook.agent_id) return
  const event = { type: hook.hook_event_name, session: hook.session_id, turn: hook.turn_id, id: hook.tool_use_id }
  if (event.type === 'PostToolUse' && hook.tool_name?.endsWith('__acknowledge')) {
    event.receipt = hook.tool_input?.receipt
  } else if (event.type === 'PreToolUse') {
    const categories = new Map([['Read', 'reading'], ['Edit', 'editing'], ['Write', 'editing'], ['Grep', 'searching'], ['Glob', 'searching'], ['Bash', 'command']])
    event.phase = categories.get(hook.tool_name) ?? 'tool'
  }
  // The server creates this file only after Claude acknowledges a Botmonger message.
  const fd = fs.openSync(path, fs.constants.O_WRONLY | fs.constants.O_APPEND)
  try { fs.writeSync(fd, JSON.stringify(event) + '\n') } finally { fs.closeSync(fd) }
}

// A missing bridge must never interfere with a terminal session.
run().catch(() => {})

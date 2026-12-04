const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')

test('Claude receives attachment IDs and reads the image through the session tool', { timeout: 6000 }, async t => {
  const file = '00000000-1111-2222-3333-444444444444'
  const image = { type: 'image', mimeType: 'image/png', data: 'YWJj' }
  const transport = `
    let delivered = false
    globalThis.fetch = async (url, options) => {
      const path = new URL(url).pathname
      if (options.headers.Authorization !== 'Bearer fixture') throw Error('Missing token')
      if (path.endsWith('/sessions')) return Response.json({ session_id: 7 })
      if (path.endsWith('/7/poll')) {
        if (delivered) return new Promise(() => {})
        delivered = true
        if (!JSON.parse(options.body).attachment_types.includes('image')) throw Error('Missing capability')
        return Response.json({ messages: [{ id: '9', text: '', attachments: [{ id: '${file}', name: 'screen.png' }] }] })
      }
      if (path.endsWith('/7/attachments/${file}')) return Response.json(${JSON.stringify(image)})
      throw Error('Unexpected path')
    }`
  const child = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(transport), require.resolve('../plugins/botmonger/server')], {
    env: { ...process.env, CLAUDE_PLUGIN_OPTION_TOKEN: 'fixture', CLAUDE_PLUGIN_OPTION_API_URL: 'https://fixture.test/api' },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  t.after(() => child.kill())
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const send = message => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
  const read = async () => JSON.parse((await lines.next()).value)
  send({ method: 'notifications/initialized' })
  const event = await read()
  assert.equal(event.method, 'notifications/claude/channel')
  assert.ok(event.params.content.includes(file))
  send({ id: 1, method: 'tools/call', params: { name: 'read_attachment', arguments: { id: file } } })
  assert.deepEqual((await read()).result.content, [image])
})

# Botmonger channel for Claude Code

Chat with a Claude Code session on your computer from the Botmonger app on your Mac or iPhone. Messages you send in
Botmonger arrive in the session as if you'd typed them. Claude answers with the `reply` tool, and when it asks to run
something that needs permission, you can allow or deny it from the thread.

Claude Code keeps running on your computer, in your project, with your Claude plan. Botmonger only carries the messages.

## Setup

In the Botmonger app, open **Claude Code** (account menu) and tap **Connect**. Botmonger shows one setup command with a
code that works once, for 10 minutes. Run it in Terminal. It checks that Claude Code and [Node.js](https://nodejs.org) 18
or newer are installed, installs this plugin, saves your connection token in the plugin's settings (Claude Code keeps it
in secure storage), and adds a `botmonger-claude` command. Then, in any project folder:

```sh
botmonger-claude
```

Each project folder becomes its own conversation in Botmonger's sidebar; restarting in the same folder continues it.

`botmonger-claude` runs `claude --dangerously-load-development-channels plugin:botmonger@botmonger`, passing along any
other options you give it. Claude Code only accepts `--channels` for plugins on Anthropic's approved list; until
Botmonger is on it, Claude Code asks you to confirm the development channel when it starts. On Team and Enterprise plans,
an admin can approve it for the organization instead, with `"channelsEnabled": true` and
`"allowedChannelPlugins": [{ "marketplace": "botmonger", "plugin": "botmonger" }]` in managed settings.

Botmonger checks the connection each time the session starts. If Claude Code asks to use the Botmonger
`acknowledge` tool, approve it to finish the check. If Terminal says channels are blocked by organization
policy, ask a Claude Team owner to enable Channels in Organization settings → Claude Code, then restart
`botmonger-claude`. A missing acknowledgment leaves the draft in the composer. After recovery you can
resend individual messages marked **Delivery unconfirmed**.

## Tools

| Tool | Purpose |
| --- | --- |
| `acknowledge` | Confirm receipt of a connection check or message without posting a chat reply. |
| `reply` | Send a message to your Botmonger thread for this session. Markdown renders. Each reply notifies your devices. |

## Security

- The token can only be used for this channel. Botmonger refuses it everywhere else in its API, and connecting again
  replaces it, so earlier computers need the new command too.
- Only you can see your sessions, send to them, or answer their permission requests.
- Anyone who can send messages to this channel can steer this Claude Code session. Keep the token private.

## Settings

| Setting | |
| --- | --- |
| `token` | Your connection token. Sensitive: Claude Code keeps it in secure storage. |
| `api_url` | `https://botmonger.com/api`. Leave as is. |

Botmonger shows each session with its project folder's name and the computer's host name.

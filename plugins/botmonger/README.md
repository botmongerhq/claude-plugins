# Botmonger channel for Claude Code

Chat with a Claude Code session on your computer from the Botmonger app on your Mac or iPhone. Messages you send in
Botmonger arrive in the session as if you'd typed them. Claude answers with the `reply` tool, and when it asks to run
something that needs permission, you can allow or deny it from the thread.

Claude Code keeps running on your computer, in your project, with your Claude plan. Botmonger only carries the messages.

## Setup

In Botmonger, open **Claude Code** (account menu) and tap **Connect**. It shows one command with a setup code that works
once, for 10 minutes. Paste it in Terminal:

```sh
curl -fsSL https://botmonger.com/api/claude-code/install | sh -s -- XXXX-XXXX
```

It checks Claude Code and [Node.js](https://nodejs.org) 18 or newer are installed (the plugin is one Node file with no
packages to install), trades the code for
a token saved to `~/.claude/channels/botmonger/.env` (readable only by you), installs this plugin, and adds a
`botmonger-claude` command. Then, in any project folder:

```sh
botmonger-claude
```

Each project folder becomes its own conversation in Botmonger's sidebar; restarting in the same folder continues it.

`botmonger-claude` runs `claude --dangerously-load-development-channels plugin:botmonger@botmonger`, passing along any
other options you give it. Claude Code only accepts `--channels` for plugins on Anthropic's approved list; until
Botmonger is on it, Claude Code asks you to confirm the development channel when it starts.

### By hand

```sh
claude plugin marketplace add botmongerhq/claude-plugins && claude plugin install botmonger@botmonger
mkdir -p ~/.claude/channels/botmonger && printf 'BOTMONGER_TOKEN=%s\n' '<token>' > ~/.claude/channels/botmonger/.env && chmod 600 ~/.claude/channels/botmonger/.env
claude --dangerously-load-development-channels plugin:botmonger@botmonger
```

## Tools

| Tool | Purpose |
| --- | --- |
| `reply` | Send a message to your Botmonger thread for this session. Markdown renders. Each reply notifies your devices. |

## Security

- The token can only be used for this channel. Botmonger refuses it everywhere else in its API, and connecting again
  replaces it, so earlier computers need the new command too.
- Only you can see your sessions, send to them, or answer their permission requests.
- Anyone who can send messages to this channel can steer this Claude Code session. Keep the token private.

## Settings

| Variable | Default |
| --- | --- |
| `BOTMONGER_TOKEN` | read from `~/.claude/channels/botmonger/.env` |
| `BOTMONGER_URL` | `https://botmonger.com/api` |
| `BOTMONGER_STATE_DIR` | `~/.claude/channels/botmonger` |
| `BOTMONGER_HOST_NAME` | this computer's name |

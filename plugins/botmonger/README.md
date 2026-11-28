# Botmonger channel for Claude Code

Chat with a Claude Code session on your computer from the Botmonger app on your Mac or iPhone. Messages you send in
Botmonger arrive in the session as if you'd typed them. Claude answers with the `reply` tool, and when it asks to run
something that needs permission, you can allow or deny it from the thread.

Claude Code keeps running on your computer, in your project, with your Claude plan. Botmonger only carries the messages.

## Setup

In Botmonger, open **Claude Code** (account menu) and tap **Create a connection token**. It shows three commands to copy:

1. Install the plugin:
   ```sh
   claude plugin marketplace add botmongerhq/claude-plugins && claude plugin install botmonger@botmonger
   ```
2. Save the token. It goes in a file only you can read, never into a Claude Code conversation:
   ```sh
   mkdir -p ~/.claude/channels/botmonger && printf 'BOTMONGER_TOKEN=%s\n' '<token>' > ~/.claude/channels/botmonger/.env && chmod 600 ~/.claude/channels/botmonger/.env
   ```
3. Start Claude Code in your project with the channel:
   ```sh
   claude --dangerously-load-development-channels plugin:botmonger@botmonger
   ```
   Claude Code only accepts `--channels` for plugins on Anthropic's approved list. Until Botmonger is on it, use the
   development flag; Claude Code asks you to confirm once when it starts.

Each project folder you start Claude Code in becomes its own conversation in Botmonger's sidebar. If you restart in the
same folder, the conversation continues there.

Requires [Bun](https://bun.sh).

## Tools

| Tool | Purpose |
| --- | --- |
| `reply` | Send a message to your Botmonger thread for this session. Markdown renders. Each reply notifies your devices. |

## Security

- The token can only be used for this channel. Botmonger refuses it everywhere else in its API, and making a new token
  disables the old one.
- Only you can see your sessions, send to them, or answer their permission requests.
- Anyone who can send messages to this channel can steer this Claude Code session. Keep the token private.

## Settings

| Variable | Default |
| --- | --- |
| `BOTMONGER_TOKEN` | read from `~/.claude/channels/botmonger/.env` |
| `BOTMONGER_URL` | `https://botmonger.com/api` |
| `BOTMONGER_STATE_DIR` | `~/.claude/channels/botmonger` |
| `BOTMONGER_HOST_NAME` | this computer's name |

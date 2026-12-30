# Botmonger Memory

Keep your own notes and find them again from every AI app you connect. Ask Claude to remember a decision today, and ask about it next month, on another computer or in another app.

You need a Botmonger Memory account. You make one by signing in with your email address when you connect.

## Try it

- "Remember that our website is hosted on Netlify."
- "What did I decide about the holiday menu?"
- "We moved the team meeting to Thursdays. Update my note."
- "Show me the history of my note about the team meeting."
- "Clean up my notes."

## Set up

1. Install the plugin. In Claude Code:

   ```
   /plugin install botmonger-memory --marketplace botmongerhq/claude-plugins
   ```

2. Connect it. In Claude Code, type `/mcp`, choose **botmonger-memory** and sign in. In Claude on the web, desktop or phone, choose **Connect**.
3. Your browser opens. Sign in with your email address and allow the connection.

## What is in it

- **One connection** to the Botmonger Memory server at `https://memory.botmonger.com/mcp`, with sign-in in the browser (OAuth).
- **The skill `shared-notes`**: how to find, save, update and delete notes well.
- **The skill `tidy-notes`**: how to clean up duplicates and old notes, asking you before anything changes.

The plugin runs no programs on your computer, and has no hooks.

| Tool | What it does |
| - | - |
| `search_memory` | Finds notes by meaning, words and dates |
| `save_memory` | Saves one note |
| `update_memory` | Changes a note and keeps the earlier version |
| `rate_memory` | Marks a note as helpful, wrong or outdated |
| `show_memory_history` | Shows where a note came from and its earlier versions |
| `list_memories_to_review` | Lists likely duplicates and notes marked wrong |
| `delete_memory` | Erases a note with all its versions, for good |

## What is sent, and where

Everything goes to `memory.botmonger.com` and nowhere else: the notes that are saved, the words that are searched for, and which app sent them. Your conversations are not sent. A note can carry a short line that says where it comes from.

Notes are encrypted on our server and are not used to train AI models. It is not end-to-end encryption: we hold the keys. The server refuses notes that look like passwords, keys, card numbers or social security numbers. You can see, download and erase everything at [your notes](https://memory.botmonger.com/account/notes). More in the [privacy policy](https://memory.botmonger.com/privacy).

## When something does not work

- **The tools are missing.** Type `/mcp` in Claude Code and check that botmonger-memory is connected.
- **It will not connect.** Disconnect the app on [your account page](https://memory.botmonger.com/account), then connect again.
- **A note was not saved.** Look at [your notes](https://memory.botmonger.com/account/notes), then say "Remember that ..." in so many words.
- **Anything else.** See [Help](https://memory.botmonger.com/help) or write to hello@botmonger.com.

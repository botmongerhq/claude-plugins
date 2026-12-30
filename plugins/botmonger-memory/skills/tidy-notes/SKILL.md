---
name: tidy-notes
description: Tidy the notes saved in Botmonger Memory by merging duplicates, settling contradictions and removing what is out of date. Use when the user asks to clean up, review or organize their saved notes.
---

# Tidy notes

1. Call `list_memories_to_review`. If it finds nothing, say so and stop, unless the user named a subject; then use `search_memory` for that subject.
2. For duplicates, pick the clearest note and suggest one text that keeps everything true from all of them.
3. For notes that contradict each other, ask the user which is right. Do not pick for them.
4. Show the whole list of changes: what will be updated, what will end as outdated and what will be deleted. Wait for a yes.
5. Make the changes: `update_memory` for the note that stays, `rate_memory` with `outdated` for what used to be true. Use `delete_memory` only for notes the user chose to erase, because it cannot be undone.
6. Finish with what changed, in a few short lines.

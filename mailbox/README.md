# Meridian operator mailbox

Drop any `.md` file into `mailbox/inbox/` to steer the agent working on this
project — from Explorer, Obsidian, the web UI, or Slack (`@Meridian steer: ...`).

The agent reads every file in `inbox/` before starting work and between phases,
then moves handled files to `mailbox/archive/` with its response appended.

Rules for writing directives:
- One directive per file; filename becomes the title.
- First line may be `priority: high` to interrupt current work.
- Plain Markdown body = the instruction.

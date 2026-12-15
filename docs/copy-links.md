# Copy instead of open

In Claude Code, the inbox can copy a link wherever it would open a link or a
file. This helps when Claude Code runs on a machine with no screen of its
own, as over ssh, where opening a file or a page does nothing you can see.
The copy goes through your terminal, so it reaches your own clipboard.

Turn it on with a file on the machine Claude Code runs on,
`~/.config/inbox/links.json` (or under `$XDG_CONFIG_HOME`):

```json
{ "open": "copy", "fileLink": "https://files.example.com{path}" }
```

- `open` set to `"copy"` turns it on.
- `fileLink` makes a file's link: `{path}` stands for the file's absolute
  path, with each part percent-encoded. Without it, a file copies as
  `file://{path}`.

A link copies as it is. A button that would open several links copies them
all, one per line. The inbox reads the file when it loads, so run
`/reload-plugins` after a change. The Herdr app pane follows the setting of
the session it shows. Codex and omp do not read it.

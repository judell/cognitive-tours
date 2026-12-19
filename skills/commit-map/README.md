# commit-map

A Claude Code skill that turns the uncommitted edits to a Cognitive Tours map
(`maps/<name>/`) into a few meaningful commits. It reads the map's
`.journal.jsonl` and the git diff, proposes batches with draft messages, and
commits (or, in a repo with Bram, proposes Worklist items) only after you agree.
It never pushes.

For one commit of the whole map, use the viewer's **Commit** instead.

## Install

Link the folder into your personal skills, which makes it available in every repo:

```sh
mkdir -p ~/.claude/skills
ln -s "$(pwd)/skills/commit-map" ~/.claude/skills/commit-map
```

Run that from the root of this repo. Restart Claude Code (or start a new
session) so it is picked up. Remove it with `rm ~/.claude/skills/commit-map`.

## Use

Say "commit my map" or type `/commit-map`. The agent also offers it when the
map has uncommitted changes and the journal has 20 or more lines, or when you
stop for the day.

The skill needs `git` and `node` on the path.

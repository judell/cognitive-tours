---
name: commit-map
description: Turn the uncommitted edits to a Cognitive Tours map (maps/<name>/*.json) into a few meaningful commits, or Bram Worklist items. Use when the user says "commit my map" or "/commit-map". Also offer it (never run it unprompted) when the map has uncommitted changes and its .journal.jsonl has 20 or more lines, or when the user is ending a work session.
---

# commit-map

The viewer's **Commit** already makes one commit of everything in a map. This
skill is for splitting the edits into several. If the user just wants the map
committed, point them to that button.

A map is a folder of JSON files, one per diagram, one record per line. The app
edits them in the working tree. A local server appends each edit to
`<map folder>/.journal.jsonl` (git-ignored). Your job is to group those edits
into commits that mean something, with the user's agreement.

## Rules

- Never commit without the user agreeing to a batch in plain words.
- Never push.
- Never hand-edit a map file. The app may be writing it.
- Everything in `maps/` except `local/` is published publicly. Skim the diff
  for notes or file paths that should not be public, and say so.

## Procedure

1. **Find the map folder.** The folder under `maps/` with changes:
   `git status --short -- maps/`. If several, ask which. Call it `$M`.
2. **Read the evidence.** `git diff --stat -- $M` and `git diff -U0 -- $M`
   (one record per line, so each changed line is one record; adjacent ones share a hunk). Then `$M/.journal.jsonl`:
   one JSON object per line with `at`, `diagram` (a title), `what`, fields
   naming the record (such as `waypoint`), and `ids`. `what` can be any word
   ("moved", "retitled", ...); group any kind you find, do not assume a list.
3. **Drop stale lines.** A journal line is stale if none of its `ids` appears
   on a changed line of the diff (committed by hand, or reverted). Stale lines
   are removed in step 7, not batched.
4. **Propose batches.** Usually 2 to 5. Group by meaning, not by time:
   "built the Models diagram (5 waypoints, 4 links)", "retitled waypoints on
   Transcription", "layout tidying" (pure position moves). Records changed in
   the diff but absent from the journal go with the batch they fit, or into
   one "other edits" batch. For each batch give: a one-line summary, the
   diagram files and record ids it covers, and a draft commit message
   (subject plus a short body saying what changed and why, in the user's terms).
   Show the batches as a short numbered list and ask the user to agree or
   regroup ("merge the first two", "leave the layout out"). Left-out edits
   stay in the working tree.
5. **Decide whole-file or partial per batch.** If no other batch touches the
   same file, stage the whole file. If batches share a file, check that their
   edits are on distinct lines (they are, unless one record belongs to two
   batches). Then stage just those records (recipe below). If a record is in two
   batches, merge those batches or split by diagram file instead.
6. **Commit each agreed batch.**
   - **No `.bram/` folder at the repo root:** stage, then
     `git commit -m "<message>"`. Check with `git diff --cached --stat` that
     only the batch is staged before committing. Use the attribution lines the
     session's system reminder gives for commits.
   - **`.bram/` exists:** do not commit. Propose each batch as a Bram Worklist
     item and follow the repo's `.claude/bram-conventions.md` for how (draft in
     `.bram/worklist-drafts/<id>.md` with `# Before` and `# After`, metadata
     item in `.bram/worklist.json` listing the batch's map files in `files`).
     Do not reimplement those rules, and do not call the lifecycle routes
     until the user's Worklist **Start**/**Commit** says so. Put the batch's
     record ids and line ranges in the draft; because Worklist items stage
     whole files, batches that share a file must be merged into one item. Skip
     step 7 until the items are committed.
7. **Trim the journal.** After each commit, and again at the end, remove every
   line whose `ids` no longer appear on a changed line of `git diff -U0 -- $M`
   (committed, reverted, or stale). Keep the rest. Recipe below. Never delete
   the file; an empty file is fine.
8. **Report** each commit's short hash and subject, what is left uncommitted,
   and remind the user that pushing is theirs.

## Recipe: stage only some records of a file

Needs `node`. It builds the file as `HEAD` with only the chosen records
replaced by their working-tree lines, and stages that. It works when the file
has the same number of lines in `HEAD` and the working tree (every edit is in
place, no record added or removed). If the counts differ, batch that file
whole, or ask the user to merge the batches that share it. Run per file:

```sh
node -e '
const {execFileSync:x}=require("child_process"),fs=require("fs");
const [f,...ids]=process.argv.slice(1);
const H=x("git",["show","HEAD:"+f],{encoding:"utf8"}).split("\n"),W=fs.readFileSync(f,"utf8").split("\n");
if(H.length!==W.length){console.error("line counts differ: batch whole file");process.exit(1)}
const mine=l=>ids.some(i=>l.startsWith("{\"id\":\""+i+"\""));
const out=H.map((l,n)=>mine(l)||mine(W[n])?W[n]:l).join("\n");
const sha=x("git",["hash-object","-w","--stdin"],{input:out,encoding:"utf8"}).trim();
x("git",["update-index","--cacheinfo","100644,"+sha+","+f])' "$FILE" ID1 ID2
git diff --cached --stat   # confirm: only this batch
```

A file in the index now holds only this batch; the working tree is untouched.
Whole file: `git add -- "$FILE"`. Never `git add -A` or `git add .`.

## Recipe: trim the journal

```sh
git diff -U0 -- "$M" | grep '^[-+]' | node -e '
const fs=require("fs"),f=process.argv[1]+"/.journal.jsonl",ch=fs.readFileSync(0,"utf8");
const keep=fs.readFileSync(f,"utf8").split("\n").filter(l=>{if(!l.trim())return false;
 try{return JSON.parse(l).ids.some(i=>ch.includes("{\"id\":\""+i+"\""))}catch{return true}});
fs.writeFileSync(f,keep.map(l=>l+"\n").join(""))' "$M"
```

Unparseable lines are kept, not dropped. If the server may be appending right
now, tell the user to expect a stray line or two rather than skipping the trim.

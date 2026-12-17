# Pattern: Forked Comparison

*Two side-by-side pipelines branching from one shared goal, where relative visual mass and tour length make the contrast felt before the reader studies the details.*

## Glance-read

Before opening a single card, the eye sees one shared anchor at the top splitting into two contrasting halves on a single screen: **more on the left, less on the right** — a dense, folded cluster with maintenance loops hanging off the bottom versus a lean, straight vertical spine.

## When to use

Use **Forked Comparison** when your core story is a **contrast between two ways of achieving the same goal**:

- **Then vs. Now:** explaining a rewrite, simplification, or architectural pivot against its predecessor.
- **Option A vs. Option B:** making an architectural trade-off visible side by side so reviewers can see the operational and structural consequences of each choice.

**When not to use it:** when there is no shared goal or clear binary contrast (such as introducing a multi-genre product from scratch, where a non-linear entry hub or a single pipeline fits better).

## Spatial grammar

1. **One canvas, fits at a glance.** Keep both halves on the same diagram without doors between them. If the reader has to click into sub-diagrams to see the other half, the comparison evaporates into working memory.
2. **Shared Goal at the top apex.** Place a single **Goal** centered above both sides so it is unmistakable that both branches answer the same problem.
3. **Immediate fork into contrasting Decisions and Products.** Branch left and right straight from the Goal into each side's pivotal **Decision**, and from each Decision into its **Product** (what the user or team actually gets).
4. **Asymmetric spatial mass carries the thesis.** Do not artificially balance the two sides. Let the heavier architecture fold into a compact multi-column cluster (fitting the viewport without panning) while the simpler architecture drops cleanly in a single column. The silhouette *is* the headline.
5. **Distinguish runtime path from operational burden with edge style and placement.** Use solid arrows along the main runtime/authoring flow, and dashed arrows clustered at the bottom for recurring operational overhead (`Migrate 19 databases`, `Nightly backup job`, `Vercel Blob backups`) — visually highlighting what the simpler side eliminates altogether.
6. **Keep boxes light and cards deep.** Short labels keep the whole diagram legible at once; waypoint cards carry the reasoning, concrete scenarios, and deep links to code, commits, and ADRs.

## Element mix

In the reference map (`maps/architecture/d-map.json`, *"two architectures"*), 21 waypoints across 6 types do all the work:

| Type | Count | Role in the shape |
|---|---|---|
| **Goal** | 1 | Shared top apex (*Enable a team to publish a map*). |
| **Decision** | 2 | The fork (*Host a site per team* vs. *Publish map files*). |
| **Product** | 2 | What each decision gives the team (*19 hosted sites* vs. *One shared viewer*). |
| **Code Component** | 9 | The moving parts along each branch (6 on the left, 3 on the right). |
| **Operation** | 3 | Recurring release, migration, and backup work — all on the left side. |
| **Data** | 4 | Where map state and backups live (Turso + Blob backups on the left; JSON files + Git history on the right). |

Notice how the types aren't forced into a single horizontal pipeline: **Goal** and **Decisions** sit at the top fork, **Products** open the two bodies, **Code Components** and **Data** form each branch's mechanics, and **Operations** cluster where recurring human/scheduled work accumulates.

## Tour choreography & felt pacing

- **Two sibling tours, one shared Stop 1.** Both tours open on the shared Goal, then diverge down their respective branches:
  - *Then · Deploy a team site* — **14 stops**
  - *Now · Share a map link* — **8 stops**
- **Felt experience reinforces glance-read.** Visually the reader sees *more on the left, less on the right*; stepping linearly through the tours makes them *feel* it — nearly twice as many stops to follow one edit all the way to recovery.
- **Anchor both tours on one concrete scenario.** Both walkthroughs trace the same ordinary action (*a teammate drags a waypoint; how does another reader see it, and how do you recover if something breaks?*). Concrete motion keeps an architecture map from reading like a static inventory.
- **Order tours to follow space, not space to chase tours.** Keep the spatial arrangement stable and order each tour's stops along the visible path (`27cfbd67`). Rearranging boxes to chase a tour order breaks the carefully balanced two-shape silhouette.

## What failed first (anti-patterns)

The reference map reached this shape across four iterations on Dec 13, 2026 (`a4ddba59` → `73bb7064` → `27cfbd67` → `c1a7d23b`), ruling out four tempting traps along the way:

1. **Hiding the two halves behind nested doors (`a4ddba59`).** The first draft used an Overview plus six nested sub-diagrams (React, Declare, and Save/Publish flows for each). Nesting felt gratuitous here: readers had to remember one stack while opening doors into the other. Collapsing all seven files onto one canvas (`73bb7064`) made the contrast immediate.
2. **Three evenly spaced columns.** Laying out the heavier stack in two columns beside the lighter stack's one column with equal gaps read visually as *three* systems rather than *two*. Tightening the left side into one connected cluster restored the binary glance-read.
3. **Two tall straight vertical stacks.** Putting the 12-node left stack in a single column forced vertical panning and broke the at-a-glance comparison. Folding the heavier stack kept both architectures on screen together.
4. **Moving waypoints to match a tour's stop order (`675e16de`, reverted in `27cfbd67`).** When the right-hand tour's stops hopped out of visual order, moving the boxes broke the layout; fixing the tour stop list to follow the diagram's flow solved it cleanly.

## Live examples

- **Cognitive Tours — two architectures:** [live map](https://judell.github.io/cognitive-tours/) · [source (`maps/architecture/d-map.json`)](../../maps/architecture/d-map.json)
  - Tours: *Then · Deploy a team site* (14 stops) and *Now · Share a map link* (8 stops).

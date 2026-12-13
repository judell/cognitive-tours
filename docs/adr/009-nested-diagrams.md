# ADR 009: A Map Is a Tree of Linked Diagrams

**Status:** Accepted on Jon Udell's instance (Dec 10 2026); proposed for the owner's sites, which run the schema unchanged until she decides  
**Date:** 2026-12-10  
**Related:** CLAUDE.md "Diagrams: the data and API", `diagram-navigation`, "Doors and tours from the app", "A minimal map" (all Dec 10); Key decision "Layout adjustment, not auto-layout"; ADR 001 (Use React Flow, [superseded](001-use-react-flow.md))  
**Author:** Jon Udell (decision), Claude (research and write-up)

---

## Context

A site was one flat map. The Bram Studio map reached 26 waypoints and 39
links and stopped being legible at any zoom where labels read; Jon, Dec 10:
"a diagram like the above is not legible with zooming and if the ui expects
zoom and pan for basic use it fails." The way out is the one every
diagramming tradition took: levels, each small enough to read whole, linked
up and down.

### Prior art consulted

- **SHriMP views** (Storey et al., UVic; this repo began as "Shrimp 2.0",
  branch `001-shrimp-mvp`): nested graphs in which a composite node contains
  its children, with geometric, semantic and fisheye zoom so that the rest of
  the structure stays in view while one node is examined. The lesson taken:
  geometric zoom alone hides context, so a nested view needs another way to
  keep it.
  [ICSM 2001](https://webhome.cs.uvic.ca/~mstorey/papers/icsm2001.pdf),
  [K-CAP 2001](https://webhome.cs.uvic.ca/~mstorey/papers/kcap2001.pdf),
  [VISSOFT 2003](https://webhome.cs.uvic.ca/~mstorey/vissoft2003/submissions/storey_demo.pdf).
- **Leveled data-flow diagrams** (DeMarco, Yourdon): a context diagram, each
  process decomposed into a child diagram of about 3 to 7 processes, named
  and numbered under its parent (2 → 2.1, 2.2), and *balanced*: every flow
  crossing the parent's boundary reappears in the child.
  [UCT course notes](https://www.cs.uct.ac.za/mit_notes/software/htmls/ch06s09.html),
  [balancing](https://www.tutorialspoint.com/system_analysis_and_design/data_flow_diagram_balancing.htm),
  [formal rules](https://arxiv.org/pdf/1011.0278).
- **IDEF0** (FIPS 183): 3 to 6 boxes per diagram; a parent box's arrows carry
  over to its child as boundary arrows with codes, or are tunneled when the
  child need not show them.
  [Wikipedia](https://en.wikipedia.org/wiki/IDEF0),
  [Visio](https://support.microsoft.com/en-us/office/create-idef0-diagrams-ea7a9289-96e0-4df8-bb26-a62ea86417fc).
- **C4** (Brown): context, container, component, code; the component diagram
  is drawn inside its container's boundary, and outside things the
  components depend on are drawn greyed at the edge.
  [c4model.com](https://c4model.com/diagrams/notation),
  [C4-PlantUML externals](https://deepwiki.com/plantuml-stdlib/C4-PlantUML/3.3-component-diagrams).
- **Statecharts** (Harel): zooming in and out of a state's substates;
  transitions may cross levels.
  [Statecharts history](https://www.weizmann.ac.il/math/harel/sites/math.harel/files/users/user56/Statecharts.History.CACM_.pdf),
  [zoom-out semantics](https://www.pure.ed.ac.uk/ws/files/15418094/Zooming_out_on_Higraph_based_diagrams._Syntactic_and_Semantic_Issues.pdf).
- **Tools**: where sub-diagrams exist, double-click drills down and a
  breadcrumb comes back
  ([Visual Paradigm](https://www.visual-paradigm.com/tutorials/subdiagram.jsp),
  [Autodesk Subassembly Composer](https://help.autodesk.com/cloudhelp/2016/ENU/Civil3D-SubassemblyComposer/files/GUID-F79BF795-CF66-4499-8790-05DEACF9A8CF.htm),
  [yEd](https://yed.yworks.com/support/qa/1966/possible-have-hierarchical-diagrams-diagrams-contain-detail));
  draw.io offers only collapsible containers on one canvas
  ([discussion](https://www.github.com/jgraph/drawio/discussions/4359)).

## Decision

A site is a tree of **diagrams**. Every waypoint and every tour belongs to
one diagram; a waypoint may be a **door** that opens one diagram below. Five
rules, each from the art above:

1. **A level is a diagram you can read whole**: a budget of roughly 3 to 7
   boxes (DFD, IDEF0), so labels read without zooming.
2. **The child is the parent box opened**: the door is drawn inside the
   diagram it opens, as its frame, so "what am I inside" is never in doubt
   (DFD naming, C4 boundary).
3. **Balance across the boundary**: a link that leaves the diagram is shown
   as a stub to a greyed external box, never silently dropped (DFD
   balancing, IDEF0 boundary arrows, C4 externals). **Replaced Dec 11**
   (stubs, then chips, were removed: "get rid of the chip-style links"): a
   link whose other end is not on the diagram is not drawn there; rule 6
   brings the other end onto the diagram instead.
4. **Identity by path**: the breadcrumb and `?d=<id>` in the URL do what DFD
   numbering does; the browser's Back goes up.
5. **Double-click goes down, the breadcrumb or the frame box goes up, and the
   child is fitted on entry.** Fill-the-canvas was chosen over SHriMP's
   fisheye: context comes from the breadcrumb, the frame box and the stubs
   rather than from keeping the parent in view.
6. **A waypoint may appear on several diagrams** (Dec 11): one waypoint, one
   home diagram, and any number of *appearances*, each on another diagram at
   that diagram's own position. It draws there as if it lived there, and an
   edit anywhere is an edit everywhere. Rule 3's stub (since Dec 11 a chip)
   kept the link but lost the context: "clever but context-lossy" (Jon,
   on a Models diagram whose operations lived elsewhere). A box that belongs
   in two pictures is now in both, and only links to what is in neither
   cross the boundary.

Storage: a `Diagram` table; `diagramId` on `Waypoint` and `Tour`;
`opensDiagramId` on `Waypoint`; an `Appearance` table (waypoint, diagram,
position) since Dec 11; links carry no diagram. Positions are per
waypoint and stay as placed on each diagram (layout adjustment, not
auto-layout, as before).

## Consequences

- Existing sites are unchanged: the migration puts everything on one
  diagram, `d-map`, and old code runs on the new schema. The owner's
  one-map-per-site model is a special case of the tree.
- A tour lives on one diagram, and may open with the door that opens it
  (Dec 11): the door is drawn in the diagram as its frame box, so it counts
  as one of the diagram's waypoints, and nothing else from outside does.
- A link may join a diagram's waypoint to that door; any other link across
  diagrams was drawn to a stub (rule 3), later a chip; since Dec 11 it is
  drawn only where both ends are. Since Dec 11 (rule 6) a waypoint is
  *on* a diagram when it lives there, appears there or opens it; links,
  tour stops and drawing all use that one definition.
- A door stop's "Continue in", which carried a story down a level, was
  removed on Dec 10. Since Dec 11 a tour may cross levels: it starts on,
  and is listed under, its own diagram, its stops may be on any diagram,
  and stepping onto a stop elsewhere goes there (the breadcrumb and `?d=`
  follow); moving between diagrams no longer ends a tour.
- Every site needs the migration on its Turso database before the next
  release to `stable` (CLAUDE.md, "Applying a schema migration to
  production").
- The plugin skills still write to `d-map`; teaching them diagrams is a
  follow-up.
- Rules 2 and 3 are built by the Worklist item `feature-diagrams`; rules 1,
  4 and 5 by the Dec 10 items above.

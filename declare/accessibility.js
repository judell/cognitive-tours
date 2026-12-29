// A reflowable text view of the same live diagram. Declare owns the map, URL, saves and history.
// Native HTML gives the reader browser zoom, text selection, find, and familiar form controls.
(() => {
  const style = document.createElement("style");
  style.textContent = [
    ".ct-reader { box-sizing:border-box; width:min(46em,100%); max-width:100%; padding:0; border:0;",
    " max-height:100dvh; height:100dvh; overflow:auto; overscroll-behavior:contain;",
    " font:1.125rem/1.55 system-ui,sans-serif; text-align:left; color-scheme:light dark;",
    " background:Canvas; color:CanvasText; overflow-wrap:anywhere; user-select:text; }",
    ".ct-reader::backdrop { background:rgb(0 0 0 / .55) }",
    ".ct-reader * { box-sizing:border-box; min-width:0; max-width:100% }",
    ".ct-reader main { padding:1em clamp(12px,4vw,2em) 2em }",
    ".ct-reader h1 { margin:.5em 0; font-size:1.5em; line-height:1.3 }",
    ".ct-reader h2 { margin:1.1em 0 .4em; font-size:1.2em; line-height:1.35 }",
    ".ct-reader p { margin:.5em 0; white-space:pre-wrap }",
    ".ct-reader :is(button,summary,select,input,textarea) { font:inherit; border:1px solid; color:inherit;",
    " background:Canvas; border-radius:.4em; padding:.4em .65em; min-height:44px; min-width:min(44px,100%); }",
    ".ct-reader :is(button,summary,select) { cursor:pointer; font-weight:600; text-align:start }",
    ".ct-reader button { white-space:normal; overflow-wrap:anywhere }",
    ".ct-reader :is(button,summary):hover { text-decoration:underline }",
    ".ct-reader [aria-current] { border:3px solid; background:color-mix(in srgb,CanvasText 10%,Canvas) }",
    ".ct-reader :focus { outline:3px solid Highlight; outline-offset:3px; scroll-margin:10px }",
    ".ct-reader :focus-visible { outline-color:CanvasText; box-shadow:0 0 0 3px Canvas }",
    ".ct-reader :is(label,details,li,form) { display:block; margin:.65em 0 }",
    ".ct-reader :is(label,legend) { font-weight:600 }",
    ".ct-reader :is(input,textarea,select) { display:block; width:100%; font-weight:400; margin-top:.25em }",
    ".ct-reader textarea { min-height:8em; resize:vertical }",
    ".ct-reader :is(ol,ul) { margin:0; padding:0 }",
    ".ct-reader li { display:list-item; list-style-position:inside }",
    ".ct-reader ul li { list-style:none }",
    ".ct-reader li button { max-width:100% }",
    ".ct-reader .actions { display:flex; flex-wrap:wrap; gap:.65em; align-items:center; margin:.65em 0 }",
    ".ct-reader .actions:first-child { margin-top:0 }",
    ".ct-reader button:disabled { color:GrayText; cursor:default; border-style:dashed }",
    ".ct-reader a { text-decoration:underline; text-underline-offset:.15em; color:LinkText }",
    ".ct-reader [role=alert]:not(:empty) { border:3px solid; padding:.5em }",
    "#host :is([role=button],input,textarea,a):focus-visible { outline:3px solid Highlight!important; outline-offset:-3px!important }",
    "@media (forced-colors:active) {",
    " #host, #host * { forced-color-adjust:auto!important; color:CanvasText!important }",
    " #host a { color:LinkText!important }",
    " #host [role=button] { outline:1px solid ButtonText!important; outline-offset:-1px!important }",
    " #host [aria-disabled=true] { color:GrayText!important }",
    "}",
    "@media (forced-colors:active) and (prefers-color-scheme:dark) { #host canvas { filter:invert(1) } }",
    "@media (prefers-contrast:more) { .ct-reader :is(button,input,textarea,summary,select) { border-width:2px } }",
    "@media (prefers-reduced-motion:reduce) { .ct-reader, .ct-reader *, #host * { scroll-behavior:auto!important;",
    " animation-duration:0s!important; transition-duration:0s!important } }"
  ].join("\n");
  document.head.append(style);

  // Map content (including remote Markdown) is always text. Only HTTP(S) links can open.
  function el(tag, ...content) {
    const node = document.createElement(tag);
    node.append(...content);
    return node;
  }
  function button(label, run, disabled = false) {
    const b = el("button", label);
    b.type = "button";
    b.disabled = disabled;
    b.onclick = run;
    return b;
  }
  function actions(...controls) {
    const row = el("div", ...controls);
    row.className = "actions";
    return row;
  }
  function description(text) {
    const p = el("p");
    function words(s) {
      for (const part of s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)) {
        if (part.startsWith("**") && part.endsWith("**")) p.append(el("strong", part.slice(2, -2)));
        else if (part.startsWith("`") && part.endsWith("`")) p.append(el("code", part.slice(1, -1)));
        else p.append(part);
      }
    }
    let offset = 0;
    for (const m of text.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
      let url;
      try { url = new URL(m[2], document.baseURI); } catch { continue; }
      if (!["https:", "http:"].includes(url.protocol)) continue;
      const a = el("a", m[1]);
      a.href = url.href;
      words(text.slice(offset, m.index));
      p.append(a);
      offset = m.index + m[0].length;
    }
    words(text.slice(offset));
    return p;
  }
  function field(label, value, type = "text") {
    const input = el(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = value ?? "";
    if (type === "number") {
      input.required = true;
      input.step = "any";
    }
    if (type === "text" && label !== "Label") {
      input.required = true;
      input.pattern = ".*\\S.*";
      input.title = "Enter a name with at least one non-space character.";
    }
    return el("label", label, input);
  }
  function pick(label, options, current) {
    const select = el("select");
    for (const [id, name] of options) select.add(new Option(name, id));
    if (current != null) select.value = current;
    return el("label", label, select);
  }
  function form(label, fields, save) {
    const submit = el("button", label);
    const f = el("form", ...fields, submit);
    f.onsubmit = event => {
      event.preventDefault();
      save(...fields.map(label => label.lastElementChild.value));
    };
    return f;
  }
  function details(label, ...content) {
    return el("details", el("summary", label), ...content);
  }

  window.addEventListener("ct:text-open", event => {
    event.preventDefault();
    const app = event.detail;
    if (app.textOpen) return;
    app.textOpen = true;
    app.begun = true;   // a tour waiting at stop 1 is read here at once
    const modal = el("dialog");
    modal.className = "ct-reader";
    modal.setAttribute("aria-label", "Text view");
    const main = el("main");
    const message = el("div");
    message.setAttribute("role", "status");
    const error = el("div");
    error.setAttribute("role", "alert");
    const content = el("section");
    const size = pick("Text size", [["1.125", "Standard"], ["1.5", "Large"], ["2", "Extra large"]]);
    const scale = size.querySelector("select");
    try { scale.value = localStorage.getItem("ct-text-size") || "1.125"; } catch {}
    function resize() {
      modal.style.fontSize = (scale.value || "1.125") + "rem";
    }
    resize();
    scale.onchange = () => {
      resize();
      try { localStorage.setItem("ct-text-size", scale.value); } catch {}
    };
    const close = () => modal.close();
    const jump = button("Skip to content", () => focus(main.querySelector("h1")));
    const exit = button("Back to map", close);
    main.append(actions(exit, jump, size), error, message, content, actions(button("Back to top", () => exit.focus()), button("Back to map", close)));
    modal.append(main);
    document.body.append(modal);

    // Native Tab, text editing and arrow keys stay in the dialog. In particular, a field's
    // Backspace must never delete a link, and an arrow in a select must not step a tour.
    const keys = e => {
      if (!modal.open) return;
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", keys, true);
    // Edits are explicit in text mode. Warn before navigation or submitting another
    // form would replace fields that still contain a draft.
    const drafts = new Set();
    const discard = except => ![...drafts].some(f => f !== except) || confirm("Discard the unsaved changes in other fields?");
    modal.addEventListener("input", event => {
      if (content.contains(event.target)) {
        drafts.add(event.target.form);
        app.textEditing = true;
      }
    });
    modal.addEventListener("cancel", e => { if (!discard()) e.preventDefault(); });
    modal.addEventListener("submit", e => {
      if (!discard(e.target)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    modal.addEventListener("click", e => {
      const target = e.target.closest("button,a");
      if (!target || target.form || target === jump || target.closest("nav")) return;
      if (!discard()) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    modal.onclose = () => {
      window.removeEventListener("keydown", keys, true);
      window.removeEventListener("ct:text-update", update);
      window.removeEventListener("ct:text-reload", refresh);
      modal.remove();
      app.backToMap();
    };
    function focus(node) {
      node.tabIndex = -1;
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: "start" });
    }
    // Let Declare settle dependent datasets and tour state before reading the new selection.
    let frame;
    function refresh() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (modal.open) render();
      });
    }
    function act(run) {
      app.textEditing = false;
      run();
      refresh();
    }
    let state;
    function update() {
      const next = [app.ready, app.editable, app.location.address, app.loader.failed].join("|");
      if (state !== next) refresh();
      const status = app.save.busy ? "Saving…" : app.save.loaded && !app.save.failed ? "Saved" : "";
      const failure = app.undoNote || (app.save.busy ? "" : app.save.message);
      if (message.textContent !== status) message.textContent = status;
      if (error.textContent !== failure) error.textContent = failure;
      showHistory();
    }
    // Undo and Redo under Edit map, with the edit each would take. Kept in step in place, so an
    // edit saved elsewhere on the page doesn't rebuild a form being filled in.
    const undo = button("Undo", () => act(() => app.undo()));
    const redo = button("Redo", () => act(() => app.redo()));
    const nextUndo = el("p");
    function showHistory() {
      const done = app.edits.find(s => !s.undone), undone = app.edits.filter(s => s.undone).at(-1);
      undo.disabled = !done;
      redo.disabled = !undone;
      const where = s => s.label + (s.place ? ", on " + s.place : "");
      const says = app.historyOff || [done && "Undo takes back: " + where(done) + ".", undone && "Redo makes again: " + where(undone) + "."].filter(Boolean).join(" ")
        || "Nothing to undo yet.";
      if (nextUndo.textContent !== says) nextUndo.textContent = says;
    }
    window.addEventListener("ct:text-update", update);
    window.addEventListener("ct:text-reload", refresh);
    modal.showModal();
    render();

    function render() {
      const first = !content.childElementCount;
      drafts.clear();
      app.textEditing = false;
      state = [app.ready, app.editable, app.location.address, app.loader.failed].join("|");
      update();
      const title = el("h1", app.diagramName(app.diagramId));
      content.replaceChildren(title);
      if (!app.ready) {
        title.textContent = app.loader.failed ? "Couldn’t read this map. Check the map address and reload." : "Loading map…";
        if (!first) focus(title);
        return;
      }
      const { waypoints, edges } = app.shown.value;
      const here = app.diagramId;
      const current = app.cardShown;
      const tour = app.pickedTour;
      const name = id => app.titleOfId(id);
      function go(id) {
        act(() => {
          app.touring = false;
          app.cardId = "";
          app.selected = null;
          app.location.address = id;
        });
      }
      const choose = id => act(() => app.openCard(id));
      function step(t, i) {
        act(() => {
          app.selected = null;
          app.cardId = "";
          const id = t.stops[i].waypointId;
          const diagram = waypoints.some(w => w.id === id) ? here :
            app.files.find(f => f.waypoints.some(w => w.id === id))?.diagram.id;
          if (diagram) app.location.address = diagram + "/" + t.id + "/" + (i + 1);
        });
      }

      const nav = el("nav");
      nav.setAttribute("aria-label", "Text navigation");
      const sections = actions();
      function section(label) {
        const heading = el("h2", label);
        sections.append(button(label, () => focus(heading)));
        content.append(heading);
      }
      nav.append(sections);
      content.append(nav);
      if (app.touring && tour?.stops[app.tour.stepIndex]) {
        const i = app.tour.stepIndex;
        const progress = "Stop " + (i + 1) + " of " + tour.stops.length;
        title.textContent = (app.previewing ? "Paused at " : "") + progress + " · " + name(tour.stops[i].waypointId);
        content.append(el("p", tour.name + " · " + app.diagramName(here)),
          actions(button("Previous stop", () => step(tour, i - 1), i <= 0),
            button("Next stop", () => step(tour, i + 1), i + 1 >= tour.stops.length),
            button(app.previewing ? "Back to tour" : "End tour", () => act(() => app.closeCard()))));
      }
      if (current) {
        if (!app.touring) title.textContent = current.label;
        if (app.previewing) content.append(el("h2", current.label));
        content.append(el("p", current.type + " · " + app.diagramName(here) + (current.crossedOut ? " · Crossed out" : "")),
          description(app.readable(current.description || "") || "No description yet."));
        const links = actions();
        if (current.opensDiagramId) {
          const behind = app.tourBehind(current.type, current.opensDiagramId);
          links.append(behind ? button("Start tour " + behind.name, () => act(() => { app.cardId = ""; app.goThrough(current.id); }))
            : button("Open " + app.diagramName(current.opensDiagramId), () => go(current.opensDiagramId)));
        }
        if (!app.touring) links.append(button("Close waypoint", () => act(() => app.closeCard())));
        for (const id of app.onDiagrams.filter(id => id !== here)) {
          links.append(button("Also on " + app.diagramName(id), () => go(id)));
        }
        content.append(links);
        if (app.editable) waypointEditor(current, waypoints);
      }
      if (app.editable && app.selected) linkEditor(app.selectedLink);

      section("Tours");
      if (!app.tours.length) content.append(el("p", "No tours yet."));
      for (const t of app.tours) {
        const stops = el("ol");
        for (const [i, stop] of t.stops.entries()) {
          const at = app.touring && tour?.id === t.id && i === app.tour.stepIndex;
          const target = button((at ? "Current stop · " : "") + name(stop.waypointId), () => step(t, i));
          if (at) target.setAttribute("aria-current", "step");
          stops.append(el("li", target));
        }
        const list = details(t.name + " · " + t.stops.length + " stops", description(app.readable(t.description || "")), stops);
        if (app.editable && tour?.id !== t.id) list.append(button("Edit tour", () => act(() => {
          app.touring = false;
          app.tourId = t.id;
        })));
        list.open = tour?.id === t.id;
        content.append(list);
      }
      if (app.editable && tour) tourEditor(tour);

      section("Waypoints");
      const nodes = el("ul");
      nodes.setAttribute("role", "list");
      for (const w of waypoints) {
        const b = button(w.label, () => choose(w.id));
        if (w.id === current?.id) b.setAttribute("aria-current", "true");
        const item = el("li", b, " · " + w.type);
        if (w.crossedOut) item.append(" · Crossed out");
        if (w.opensDiagramId) item.append(" · " + app.doorSays(w.type, w.opensDiagramId));
        nodes.append(item);
      }
      content.append(nodes.childElementCount ? nodes : el("p", "No waypoints yet."));

      section("Connections");
      const connections = el("ul");
      connections.setAttribute("role", "list");
      for (const e of edges) {
        const label = e.label ? " · " + e.label : "";
        const markers = [e.startMarker, e.endMarker].map(m => app.markerName(m || "none"));
        const row = el("li", "From ", button(name(e.source), () => choose(e.source)), " to ",
          button(name(e.target), () => choose(e.target)), label,
          el("p", "Start " + markers[0] + " · End " + markers[1] + " · " + (e.lineStyle || "solid") + " line"));
        if (app.editable) row.append(button("Edit connection", () => act(() => {
          app.selected = null;
          app.selectLink(app.canvas.edgeById(e.id));
        })));
        connections.append(row);
      }
      content.append(connections.childElementCount ? connections : el("p", "No connections yet."));

      section("Diagrams");
      for (const row of app.tree) {
        const b = button(row.name, () => go(row.id));
        if (row.id === here) b.setAttribute("aria-current", "page");
        content.append(actions(b, row.depth ? "Under " + app.diagramName(app.parentOf(row.id) || app.rootId) : "Overview"));
      }
      if (app.editable) {
        section("Edit map");
        mapEditor(here);
      }
      if (!first) focus(title);
    }

    function waypointEditor(w, waypoints) {
      const edit = details("Edit waypoint",
        form("Save waypoint", [field("Title", w.label), field("Description", w.description, "textarea"),
          pick("Type", app.kindList.map(k => [k.name, k.name]), w.type)], (label, description, type) => act(() => {
            app.retitle(w.id, label.trim());
            app.describe(w.id, description);
            app.setType(w.id, type);
          })),
        form("Move waypoint", [field("Horizontal position", w.position.x, "number"),
          field("Vertical position", w.position.y, "number")], (x, y) => act(() => app.moved(w.id, Number(x), Number(y)))));
      if (app.doorPickable) {
        edit.append(form("Set door", [pick("Opens diagram", [["", "Nothing"], ...app.doorRows.map(d => [d.id, d.name])],
          app.cardOpens)], id => act(() => app.setDoor(id))));
      }
      if (app.showOnRows.length) edit.append(form("Show on diagram", [
        pick("Additional diagram", app.showOnRows.map(d => [d.id, d.name]))], id => act(() => app.showOn(id))));
      if (app.appearsHere) edit.append(button("Remove from this diagram", () => act(() => app.removeAppearance())));
      if (app.isHome(w.id) && waypoints.length > 1) {
        edit.append(form("Add connection", [pick("Connect to", waypoints.filter(v => v.id !== w.id).map(v => [v.id, v.label]))],
          id => act(() => app.addLink(w.id, id))));
      }
      if (!app.touring) edit.append(button(w.crossedOut ? "Remove the X" : "Cross out", () => act(() => app.setCrossedOut(w.id, !w.crossedOut))));
      if (app.replaceable) edit.append(button("Replace", () => act(() => app.replaceWaypoint(w.id))));
      if (!app.touring) edit.append(button("Delete waypoint", () => {
        if (confirm("Delete “" + w.label + "” and its connections and tour stops?")) act(() => app.deleteWaypoint(w.id));
      }));
      content.append(edit);
      if (app.canAddStop) content.append(button("Add to tour", () => act(() => app.addStop())));
      if (app.isStop) content.append(button("Remove from tour", () => act(() => app.removeStop())));
    }

    function linkEditor(e) {
      if (!e) return;
      const markers = app.markers.map(m => [m, app.markerName(m)]);
      const styles = ["solid", "dashed", "dotted"].map(m => [m, m]);
      if (e.lineStyle === "double") styles.push(["double", "double"]);
      const edge = app.selected;
      const shownWaypoints = app.shown.value.waypoints;
      content.append(el("h2", app.titleOfId(e.source) + " to " + app.titleOfId(e.target)),
        form("Save connection", [field("Label", e.label), pick("Start symbol", markers, e.startMarker),
          pick("End symbol", markers, e.endMarker), pick("Line style", styles, e.lineStyle)],
          (label, start, end, line) => act(() => {
            app.setLinkLabel(label);
            app.setLinkStyle("startMarker", start);
            app.setLinkStyle("endMarker", end);
            app.setLinkStyle("lineStyle", line);
          })),
        details("Change connection ends",
          form("Move ends to other waypoints", [pick("From", shownWaypoints.filter(v => app.isHome(v.id) || v.id === e.source).map(v => [v.id, v.label]), e.source),
            pick("To", shownWaypoints.map(v => [v.id, v.label]), e.target)],
            (from, to) => act(() => app.moveLinkEnds(e.id, from, to)))),
        details("Adjust attachment points",
          el("p", "These positions last until you reload the page."),
          form("Move ends", [pick("Start position", app.ports.map(p => [p, p]), edge.fromPort),
            pick("End position", app.ports.map(p => [p, p]), edge.toPort)],
            (start, end) => act(() => { edge.sourceChoice = start; edge.targetChoice = end; }))),
        actions(button("Close connection", () => act(() => app.selectLink(null))),
          button("Delete connection", () => {
            if (confirm("Delete this connection?")) act(() => app.deleteLink(e.id));
          })));
    }

    function tourEditor(t) {
      const edit = details("Edit “" + t.name + "”",
        form("Save tour", [field("Tour name", t.name), field("Tour description", t.description, "textarea")],
          (name, description) => act(() => { app.renameTour(name.trim()); app.describeTour(description); })),
        el("p", "Choose a waypoint and use Add to tour or Remove from tour."),
        actions(button("Done with tour", () => act(() => { app.touring = false; app.tourId = ""; })),
          button("Delete tour", () => {
            if (confirm("Delete tour “" + t.name + "”?")) act(() => app.deleteTour());
          })));
      edit.open = !app.touring;
      content.append(edit);
    }

    function mapEditor(id) {
      const canvas = app.canvas;
      const add = button("Add waypoint", () => act(() => app.addWaypoint(
        (canvas.width / 2 - canvas.panX) / canvas.zoom, (canvas.height / 2 - canvas.panY) / canvas.zoom)));
      const controls = actions(add);
      showHistory();
      controls.append(undo, redo);
      controls.append(button("Open the map here", () => act(() => app.setOpening(id)), id === app.rootId));
      controls.append(button("Delete diagram", () => act(() => app.deleteDiagram(id)), id === app.rootId));
      controls.append(button("Review map changes", () => {
        close();
        modal.addEventListener("close", () => app.review.show(), { once: true });
      }, app.mapDirty === false));
      content.append(controls, nextUndo,
        details("New tour", form("Create tour", [field("New tour name", "")], name => act(() => app.makeTour(name.trim())))),
        details("New diagram", form("Create diagram", [field("New diagram name", ""),
          pick("Door type", app.kindList.map(k => [k.name, k.name]), "Feature")],
          (name, type) => act(() => app.makeDiagram(name.trim(), type)))),
        details("Rename diagram", form("Save name", [field("Diagram name", app.diagramName(id))],
          name => act(() => app.renameDiagram(id, name.trim())))));
    }
  });
})();

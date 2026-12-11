import { test, expect, type APIRequestContext } from '@playwright/test';

// Diagrams, data and API only (Dec 10): a site is a tree of diagrams, each a
// view of part of the map, with door waypoints that open the diagram below.
// Every site has d-map "Map"; every waypoint and tour is on one diagram; a
// link belongs where its ends are. No UI here: these go through the API.

const rand = () => Math.random().toString(36).slice(2, 8);

type Data = {
  diagrams: { id: string; name: string; createdAt: string }[];
  waypoints: { id: string; label: string; diagramId: string; opensDiagramId: string | null }[];
  appearances: { waypointId: string; diagramId: string; position: { x: number; y: number } }[];
  edges: { id: string; source: string; target: string }[];
  tours: { id: string; diagramId: string; stops: { waypointId: string }[] }[];
};

async function getData(request: APIRequestContext): Promise<Data> {
  const res = await request.get('/api/data');
  expect(res.status()).toBe(200);
  return res.json();
}

async function makeWaypoint(request: APIRequestContext, label: string, extra: Record<string, unknown> = {}) {
  const id = `w-test-${rand()}`;
  const res = await request.post('/api/waypoints', {
    data: { id, label, type: 'Feature', position: { x: 20000, y: -20000 }, ...extra },
  });
  return { id, res };
}

// Everything a test makes, removed afterwards (diagrams last: a diagram can't
// go while it still holds a waypoint or tour).
const made = {
  diagrams: [] as string[], waypoints: [] as string[], edges: [] as string[], tours: [] as string[],
  appearances: [] as { waypointId: string; diagramId: string }[],
};

test.afterEach(async ({ request }) => {
  // Most go with their waypoint or diagram; a 404 here is fine.
  for (const a of made.appearances.splice(0)) await request.delete(`/api/appearances/${a.waypointId}/${a.diagramId}`);
  for (const id of made.tours.splice(0)) await request.delete(`/api/tours/${id}`);
  for (const id of made.edges.splice(0)) await request.delete(`/api/edges/${id}`);
  for (const id of made.waypoints.splice(0)) await request.delete(`/api/waypoints/${id}`);
  for (const id of made.diagrams.splice(0)) await request.delete(`/api/diagrams/${id}`);
});

async function makeDiagram(request: APIRequestContext, name = `Test diagram ${rand()}`) {
  const res = await request.post('/api/diagrams', { data: { name } });
  expect(res.status()).toBe(201);
  const diagram = await res.json();
  made.diagrams.push(diagram.id);
  return diagram as { id: string; name: string; createdAt: string };
}

test.describe('diagrams API', () => {
  test('GET /api/data lists diagrams, with d-map, and puts every waypoint and tour on one', async ({ request }) => {
    const data = await getData(request);
    const map = data.diagrams.find(d => d.id === 'd-map');
    expect(map).toBeTruthy();
    expect(map!.name).toBe('Map');
    const ids = new Set(data.diagrams.map(d => d.id));
    for (const w of data.waypoints) {
      expect(typeof w.diagramId).toBe('string');
      expect(ids.has(w.diagramId)).toBe(true);
      expect(w.opensDiagramId === null || typeof w.opensDiagramId === 'string').toBe(true);
    }
    for (const t of data.tours) expect(ids.has(t.diagramId)).toBe(true);
  });

  test('create, rename and delete a diagram', async ({ request }) => {
    const diagram = await makeDiagram(request, 'Speech pipeline');
    expect(diagram.id).toMatch(/^d-/);
    expect(diagram.name).toBe('Speech pipeline');
    expect((await getData(request)).diagrams.map(d => d.id)).toContain(diagram.id);

    const renamed = await request.put(`/api/diagrams/${diagram.id}`, { data: { name: 'Transcription' } });
    expect(renamed.status()).toBe(200);
    expect((await renamed.json()).name).toBe('Transcription');
    expect((await request.put(`/api/diagrams/${diagram.id}`, { data: { name: '  ' } })).status()).toBe(400);
    expect((await request.put(`/api/diagrams/d-nope-${rand()}`, { data: { name: 'x' } })).status()).toBe(404);

    const deleted = await request.delete(`/api/diagrams/${diagram.id}`);
    expect(deleted.status()).toBe(200);
    made.diagrams.pop();
    expect((await getData(request)).diagrams.map(d => d.id)).not.toContain(diagram.id);
    expect((await request.delete(`/api/diagrams/${diagram.id}`)).status()).toBe(404);
  });

  test('a diagram needs a name, and may bring its own id once', async ({ request }) => {
    expect((await request.post('/api/diagrams', { data: {} })).status()).toBe(400);
    expect((await request.post('/api/diagrams', { data: { name: '' } })).status()).toBe(400);
    const id = `d-test-${rand()}`;
    const first = await request.post('/api/diagrams', { data: { id, name: 'Mine' } });
    expect(first.status()).toBe(201);
    made.diagrams.push(id);
    expect((await first.json()).id).toBe(id);
    expect((await request.post('/api/diagrams', { data: { id, name: 'Again' } })).status()).toBe(409);
  });

  test('d-map cannot be deleted', async ({ request }) => {
    const res = await request.delete('/api/diagrams/d-map');
    expect(res.status()).toBe(400);
    expect((await getData(request)).diagrams.some(d => d.id === 'd-map')).toBe(true);
  });

  test('a waypoint created on a diagram; the diagram cannot be deleted while it holds one', async ({ request }) => {
    const diagram = await makeDiagram(request);
    const { id, res } = await makeWaypoint(request, 'On the new diagram', { diagramId: diagram.id });
    expect(res.status()).toBe(200);
    made.waypoints.push(id);
    expect((await res.json()).diagramId).toBe(diagram.id);
    const listed = (await getData(request)).waypoints.find(w => w.id === id);
    expect(listed?.diagramId).toBe(diagram.id);
    expect(listed?.opensDiagramId).toBeNull();

    const refused = await request.delete(`/api/diagrams/${diagram.id}`);
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error).toMatch(/1 waypoint/);
  });

  test('a diagram cannot be deleted while a tour is on it', async ({ request }) => {
    const diagram = await makeDiagram(request);
    const tourId = `t-test-${rand()}`;
    const res = await request.post('/api/tours', { data: { id: tourId, name: 'Empty tour', description: '', stops: [], diagramId: diagram.id } });
    expect(res.status()).toBe(200);
    made.tours.push(tourId);
    expect((await res.json()).diagramId).toBe(diagram.id);
    expect((await request.delete(`/api/diagrams/${diagram.id}`)).status()).toBe(400);
  });

  test('a waypoint without a diagram lands on d-map; an unknown diagram is refused', async ({ request }) => {
    const { id, res } = await makeWaypoint(request, 'Plain waypoint');
    expect(res.status()).toBe(200);
    made.waypoints.push(id);
    expect((await res.json()).diagramId).toBe('d-map');
    const { res: bad } = await makeWaypoint(request, 'Nowhere', { diagramId: `d-nope-${rand()}` });
    expect(bad.status()).toBe(400);
    expect((await request.put(`/api/waypoints/${id}`, { data: { diagramId: `d-nope-${rand()}` } })).status()).toBe(400);
  });

  test('a door opens another diagram, never its own, and is cleared when that diagram goes', async ({ request }) => {
    const below = await makeDiagram(request, 'Below');
    const { id, res } = await makeWaypoint(request, 'Door', { opensDiagramId: below.id });
    expect(res.status()).toBe(200);
    made.waypoints.push(id);
    expect((await res.json()).opensDiagramId).toBe(below.id);

    // Into its own diagram: refused on create and on update.
    const { res: selfDoor } = await makeWaypoint(request, 'Self door', { opensDiagramId: 'd-map' });
    expect(selfDoor.status()).toBe(400);
    expect((await request.put(`/api/waypoints/${id}`, { data: { opensDiagramId: 'd-map' } })).status()).toBe(400);
    // Moving the door onto the diagram it opens is the same mistake.
    expect((await request.put(`/api/waypoints/${id}`, { data: { diagramId: below.id } })).status()).toBe(400);
    // An unknown diagram is refused; null clears.
    expect((await request.put(`/api/waypoints/${id}`, { data: { opensDiagramId: `d-nope-${rand()}` } })).status()).toBe(400);
    const cleared = await request.put(`/api/waypoints/${id}`, { data: { opensDiagramId: null } });
    expect((await cleared.json()).opensDiagramId).toBeNull();
    const again = await request.put(`/api/waypoints/${id}`, { data: { opensDiagramId: below.id } });
    expect((await again.json()).opensDiagramId).toBe(below.id);

    // Deleting the diagram below clears the door.
    expect((await request.delete(`/api/diagrams/${below.id}`)).status()).toBe(200);
    made.diagrams.splice(made.diagrams.indexOf(below.id), 1);
    const listed = (await getData(request)).waypoints.find(w => w.id === id);
    expect(listed?.opensDiagramId).toBeNull();
  });

  test('a link across diagrams is refused, on create and on reconnect', async ({ request }) => {
    const other = await makeDiagram(request);
    const a = await makeWaypoint(request, 'A on map');
    const b = await makeWaypoint(request, 'B on other', { diagramId: other.id });
    const c = await makeWaypoint(request, 'C on map');
    made.waypoints.push(a.id, b.id, c.id);

    const across = await request.post('/api/edges', { data: { id: `e-test-${rand()}`, source: a.id, target: b.id } });
    expect(across.status()).toBe(400);

    const edgeId = `e-test-${rand()}`;
    const ok = await request.post('/api/edges', { data: { id: edgeId, source: a.id, target: c.id, label: 'leads to' } });
    expect(ok.status()).toBe(200);
    made.edges.push(edgeId);
    expect((await request.put(`/api/edges/${edgeId}`, { data: { target: b.id } })).status()).toBe(400);
    const unchanged = (await getData(request)).edges.find(e => e.id === edgeId);
    expect(unchanged?.target).toBe(c.id);
  });

  test('a tour with a stop off its diagram is refused, naming the stop', async ({ request }) => {
    const other = await makeDiagram(request);
    const a = await makeWaypoint(request, 'Stop on map');
    const b = await makeWaypoint(request, 'Stop elsewhere', { diagramId: other.id });
    made.waypoints.push(a.id, b.id);

    const mixed = await request.post('/api/tours', {
      data: { id: `t-test-${rand()}`, name: 'Mixed', description: '', stops: [{ waypointId: a.id }, { waypointId: b.id }] },
    });
    expect(mixed.status()).toBe(400);
    expect((await mixed.json()).error).toMatch(/Stop 2 \(Stop elsewhere\)/);

    expect((await request.post('/api/tours', {
      data: { id: `t-test-${rand()}`, name: 'Nowhere', description: '', stops: [], diagramId: `d-nope-${rand()}` },
    })).status()).toBe(400);

    const tourId = `t-test-${rand()}`;
    const ok = await request.post('/api/tours', { data: { id: tourId, name: 'On map', description: '', stops: [{ waypointId: a.id }] } });
    expect(ok.status()).toBe(200);
    made.tours.push(tourId);
    expect((await ok.json()).diagramId).toBe('d-map');
    // Adding a stop from another diagram, or moving the tour away from its stops, is refused.
    expect((await request.put(`/api/tours/${tourId}`, { data: { stops: [{ waypointId: a.id }, { waypointId: b.id }] } })).status()).toBe(400);
    expect((await request.put(`/api/tours/${tourId}`, { data: { diagramId: other.id } })).status()).toBe(400);
    // Moving the tour with a stop list that is on the new diagram is fine.
    const moved = await request.put(`/api/tours/${tourId}`, { data: { diagramId: other.id, stops: [{ waypointId: b.id }] } });
    expect(moved.status()).toBe(200);
    expect((await moved.json()).diagramId).toBe(other.id);
  });

  // The door that opens a diagram is a member of it (Dec 11, frame-box-as-stop):
  // a tour of the diagram may include it, and a link may join it to a
  // waypoint inside. Nothing else from outside.
  test('the door that opens a diagram may be a stop of its tour; another diagram\'s waypoint still may not', async ({ request }) => {
    const below = await makeDiagram(request);
    const door = await makeWaypoint(request, 'Door stop', { opensDiagramId: below.id });
    const inside = await makeWaypoint(request, 'Inside stop', { diagramId: below.id });
    const rootside = await makeWaypoint(request, 'Rootside stop');
    made.waypoints.push(door.id, inside.id, rootside.id);

    const tourId = `t-test-${rand()}`;
    const created = await request.post('/api/tours', {
      data: { id: tourId, name: 'Door first', description: '', diagramId: below.id, stops: [{ waypointId: door.id }, { waypointId: inside.id }] },
    });
    expect(created.status(), await created.text()).toBe(200);
    made.tours.push(tourId);

    const put = await request.put(`/api/tours/${tourId}`, { data: { stops: [{ waypointId: inside.id }, { waypointId: door.id }] } });
    expect(put.status(), await put.text()).toBe(200);
    expect((await getData(request)).tours.find(t => t.id === tourId)?.stops.map(s => s.waypointId)).toEqual([inside.id, door.id]);

    const refused = await request.put(`/api/tours/${tourId}`, { data: { stops: [{ waypointId: door.id }, { waypointId: rootside.id }] } });
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error).toMatch(/Stop 2 \(Rootside stop\)/);
    const refusedPost = await request.post('/api/tours', {
      data: { id: `t-test-${rand()}`, name: 'Outside', description: '', diagramId: below.id, stops: [{ waypointId: rootside.id }] },
    });
    expect(refusedPost.status()).toBe(400);
    expect((await refusedPost.json()).error).toMatch(/Stop 1 \(Rootside stop\)/);
  });

  test('a link may join a waypoint to the door that opens its diagram, on create and on reconnect; to any other outside waypoint it may not', async ({ request }) => {
    const below = await makeDiagram(request);
    const door = await makeWaypoint(request, 'Door end', { opensDiagramId: below.id });
    const inside = await makeWaypoint(request, 'Inside end', { diagramId: below.id });
    const inside2 = await makeWaypoint(request, 'Inside end 2', { diagramId: below.id });
    const rootside = await makeWaypoint(request, 'Rootside end');
    made.waypoints.push(door.id, inside.id, inside2.id, rootside.id);

    const toDoorId = `e-test-${rand()}`;
    const toDoor = await request.post('/api/edges', { data: { id: toDoorId, source: inside.id, target: door.id, label: 'reached through' } });
    expect(toDoor.status(), await toDoor.text()).toBe(200);
    made.edges.push(toDoorId);
    // The other way round too.
    const fromDoorId = `e-test-${rand()}`;
    const fromDoor = await request.post('/api/edges', { data: { id: fromDoorId, source: door.id, target: inside2.id } });
    expect(fromDoor.status(), await fromDoor.text()).toBe(200);
    made.edges.push(fromDoorId);

    const toRoot = await request.post('/api/edges', { data: { id: `e-test-${rand()}`, source: inside.id, target: rootside.id } });
    expect(toRoot.status()).toBe(400);

    // A link inside the diagram, its end moved onto the door: accepted.
    const innerId = `e-test-${rand()}`;
    expect((await request.post('/api/edges', { data: { id: innerId, source: inside.id, target: inside2.id } })).status()).toBe(200);
    made.edges.push(innerId);
    const onto = await request.put(`/api/edges/${innerId}`, { data: { target: door.id } });
    expect(onto.status(), await onto.text()).toBe(200);
    // ...onto a root waypoint that is not the door: refused, and unchanged.
    expect((await request.put(`/api/edges/${innerId}`, { data: { target: rootside.id } })).status()).toBe(400);
    expect((await getData(request)).edges.find(e => e.id === innerId)?.target).toBe(door.id);
    // Reverse sends both ends, and passes the same way.
    const reversed = await request.put(`/api/edges/${toDoorId}`, { data: { source: door.id, target: inside.id } });
    expect(reversed.status(), await reversed.text()).toBe(200);
  });

  test('moving a waypoint strands its link; GET /api/data still lists it', async ({ request }) => {
    const other = await makeDiagram(request);
    const a = await makeWaypoint(request, 'Moves');
    const b = await makeWaypoint(request, 'Stays');
    made.waypoints.push(a.id, b.id);
    const edgeId = `e-test-${rand()}`;
    expect((await request.post('/api/edges', { data: { id: edgeId, source: a.id, target: b.id } })).status()).toBe(200);
    made.edges.push(edgeId);

    const moved = await request.put(`/api/waypoints/${a.id}`, { data: { diagramId: other.id } });
    expect(moved.status()).toBe(200);
    expect((await moved.json()).diagramId).toBe(other.id);

    const data = await getData(request);
    expect(data.waypoints.find(w => w.id === a.id)?.diagramId).toBe(other.id);
    expect(data.waypoints.find(w => w.id === b.id)?.diagramId).toBe('d-map');
    expect(data.edges.find(e => e.id === edgeId)).toBeTruthy();
    // ...and the link is whole again once the other end follows.
    expect((await request.put(`/api/waypoints/${b.id}`, { data: { diagramId: other.id } })).status()).toBe(200);
  });

  // A waypoint may appear on several diagrams (Dec 11,
  // waypoint-on-several-diagrams): one home, and appearances elsewhere, each
  // at that diagram's own position. It counts as on each of them.
  async function makeAppearance(request: APIRequestContext, waypointId: string, diagramId: string, position = { x: 100, y: 200 }) {
    const res = await request.post('/api/appearances', { data: { waypointId, diagramId, position } });
    if (res.status() === 201) made.appearances.push({ waypointId, diagramId });
    return res;
  }

  test('an appearance is created, listed, moved and removed; the waypoint stays at home', async ({ request }) => {
    const other = await makeDiagram(request);
    const w = await makeWaypoint(request, 'Appears');
    made.waypoints.push(w.id);

    const created = await makeAppearance(request, w.id, other.id, { x: 10, y: 20 });
    expect(created.status(), await created.text()).toBe(201);
    expect(await created.json()).toEqual({ waypointId: w.id, diagramId: other.id, position: { x: 10, y: 20 } });
    let data = await getData(request);
    expect(data.appearances).toContainEqual({ waypointId: w.id, diagramId: other.id, position: { x: 10, y: 20 } });

    const moved = await request.put(`/api/appearances/${w.id}/${other.id}`, { data: { position: { x: 30, y: 40 } } });
    expect(moved.status()).toBe(200);
    expect((await moved.json()).position).toEqual({ x: 30, y: 40 });
    data = await getData(request);
    expect(data.appearances.find(a => a.waypointId === w.id)?.position).toEqual({ x: 30, y: 40 });
    // The home position is untouched.
    const home = (data.waypoints as unknown as { id: string; position: { x: number; y: number } }[]).find(x => x.id === w.id);
    expect(home?.position).toEqual({ x: 20000, y: -20000 });
    expect((await request.put(`/api/appearances/${w.id}/${other.id}`, { data: { position: { x: 'a' } } })).status()).toBe(400);

    const removed = await request.delete(`/api/appearances/${w.id}/${other.id}`);
    expect(removed.status()).toBe(200);
    data = await getData(request);
    expect(data.appearances.some(a => a.waypointId === w.id)).toBe(false);
    expect(data.waypoints.find(x => x.id === w.id)?.diagramId).toBe('d-map');
  });

  test('an appearance is refused for an unknown waypoint or diagram, at home, where it is the door, twice, or without a position', async ({ request }) => {
    const other = await makeDiagram(request);
    const below = await makeDiagram(request);
    const w = await makeWaypoint(request, 'Refused appearances', { opensDiagramId: below.id });
    made.waypoints.push(w.id);

    expect((await makeAppearance(request, `w-nope-${rand()}`, other.id)).status()).toBe(400);
    expect((await makeAppearance(request, w.id, `d-nope-${rand()}`)).status()).toBe(400);
    const atHome = await makeAppearance(request, w.id, 'd-map');
    expect(atHome.status()).toBe(400);
    expect((await atHome.json()).error).toBeTruthy();
    expect((await makeAppearance(request, w.id, below.id)).status()).toBe(400);
    expect((await request.post('/api/appearances', { data: { waypointId: w.id, diagramId: other.id } })).status()).toBe(400);
    expect((await makeAppearance(request, w.id, other.id)).status()).toBe(201);
    const twice = await makeAppearance(request, w.id, other.id);
    expect(twice.status()).toBe(400);
    expect((await twice.json()).error).toMatch(/already appears/);
  });

  test('PUT and DELETE of an appearance that does not exist are 404', async ({ request }) => {
    const other = await makeDiagram(request);
    const w = await makeWaypoint(request, 'Never appears');
    made.waypoints.push(w.id);
    expect((await request.put(`/api/appearances/${w.id}/${other.id}`, { data: { position: { x: 1, y: 2 } } })).status()).toBe(404);
    expect((await request.delete(`/api/appearances/${w.id}/${other.id}`)).status()).toBe(404);
  });

  test('a link to a waypoint appearing on the diagram is accepted, and refused without the appearance', async ({ request }) => {
    const other = await makeDiagram(request);
    const local = await makeWaypoint(request, 'Local', { diagramId: other.id });
    const visitor = await makeWaypoint(request, 'Visitor');
    const third = await makeWaypoint(request, 'Third', { diagramId: other.id });
    made.waypoints.push(local.id, visitor.id, third.id);

    const before = await request.post('/api/edges', { data: { id: `e-test-${rand()}`, source: visitor.id, target: local.id } });
    expect(before.status()).toBe(400);

    expect((await makeAppearance(request, visitor.id, other.id)).status()).toBe(201);
    const edgeId = `e-test-${rand()}`;
    const ok = await request.post('/api/edges', { data: { id: edgeId, source: visitor.id, target: local.id, label: 'uses' } });
    expect(ok.status(), await ok.text()).toBe(200);
    made.edges.push(edgeId);
    // Reconnect onto another waypoint of that diagram, and Reverse: accepted.
    expect((await request.put(`/api/edges/${edgeId}`, { data: { target: third.id } })).status()).toBe(200);
    expect((await request.put(`/api/edges/${edgeId}`, { data: { source: third.id, target: visitor.id } })).status()).toBe(200);
  });

  test('a tour stop may be a waypoint appearing on the tour\'s diagram', async ({ request }) => {
    const other = await makeDiagram(request);
    const local = await makeWaypoint(request, 'Local stop', { diagramId: other.id });
    const visitor = await makeWaypoint(request, 'Visiting stop');
    made.waypoints.push(local.id, visitor.id);

    const stops = [{ waypointId: local.id }, { waypointId: visitor.id }];
    const refused = await request.post('/api/tours', { data: { id: `t-test-${rand()}`, name: 'Visit', description: '', diagramId: other.id, stops } });
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error).toMatch(/Stop 2 \(Visiting stop\)/);

    expect((await makeAppearance(request, visitor.id, other.id)).status()).toBe(201);
    const tourId = `t-test-${rand()}`;
    const created = await request.post('/api/tours', { data: { id: tourId, name: 'Visit', description: '', diagramId: other.id, stops } });
    expect(created.status(), await created.text()).toBe(200);
    made.tours.push(tourId);
    const put = await request.put(`/api/tours/${tourId}`, { data: { stops: [...stops].reverse() } });
    expect(put.status(), await put.text()).toBe(200);
  });

  test('deleting a waypoint deletes its appearances', async ({ request }) => {
    const one = await makeDiagram(request);
    const two = await makeDiagram(request);
    const w = await makeWaypoint(request, 'Deleted with appearances');
    expect((await makeAppearance(request, w.id, one.id)).status()).toBe(201);
    expect((await makeAppearance(request, w.id, two.id)).status()).toBe(201);
    expect((await getData(request)).appearances.filter(a => a.waypointId === w.id)).toHaveLength(2);

    expect((await request.delete(`/api/waypoints/${w.id}`)).status()).toBe(200);
    expect((await getData(request)).appearances.some(a => a.waypointId === w.id)).toBe(false);
  });

  test('a waypoint moved home to, or made the door of, a diagram it appears on loses that appearance', async ({ request }) => {
    const one = await makeDiagram(request);
    const two = await makeDiagram(request);
    const w = await makeWaypoint(request, 'Moves onto its appearance');
    made.waypoints.push(w.id);
    expect((await makeAppearance(request, w.id, one.id)).status()).toBe(201);
    expect((await makeAppearance(request, w.id, two.id)).status()).toBe(201);

    expect((await request.put(`/api/waypoints/${w.id}`, { data: { diagramId: one.id } })).status()).toBe(200);
    let mine = (await getData(request)).appearances.filter(a => a.waypointId === w.id).map(a => a.diagramId);
    expect(mine).toEqual([two.id]);

    expect((await request.put(`/api/waypoints/${w.id}`, { data: { opensDiagramId: two.id } })).status()).toBe(200);
    mine = (await getData(request)).appearances.filter(a => a.waypointId === w.id).map(a => a.diagramId);
    expect(mine).toEqual([]);
  });

  test('deleting a diagram deletes the appearances on it; its home waypoints still block the delete', async ({ request }) => {
    const other = await makeDiagram(request);
    const visitor = await makeWaypoint(request, 'Visits a diagram that goes');
    made.waypoints.push(visitor.id);
    expect((await makeAppearance(request, visitor.id, other.id)).status()).toBe(201);

    // An appearance alone doesn't hold the diagram.
    expect((await request.delete(`/api/diagrams/${other.id}`)).status()).toBe(200);
    made.diagrams.splice(made.diagrams.indexOf(other.id), 1);
    const data = await getData(request);
    expect(data.appearances.some(a => a.diagramId === other.id)).toBe(false);
    expect(data.waypoints.find(w => w.id === visitor.id)?.diagramId).toBe('d-map');

    const held = await makeDiagram(request);
    const resident = await makeWaypoint(request, 'Lives there', { diagramId: held.id });
    made.waypoints.push(resident.id);
    expect((await request.delete(`/api/diagrams/${held.id}`)).status()).toBe(400);
  });
});

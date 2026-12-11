import { test, expect, type APIRequestContext } from '@playwright/test';

// Diagrams, data and API only (Dec 10): a site is a tree of diagrams, each a
// view of part of the map, with door waypoints that open the diagram below.
// Every site has d-map "Map"; every waypoint and tour is on one diagram; a
// link belongs where its ends are. No UI here: these go through the API.

const rand = () => Math.random().toString(36).slice(2, 8);

type Data = {
  diagrams: { id: string; name: string; createdAt: string }[];
  waypoints: { id: string; label: string; diagramId: string; opensDiagramId: string | null }[];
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
const made = { diagrams: [] as string[], waypoints: [] as string[], edges: [] as string[], tours: [] as string[] };

test.afterEach(async ({ request }) => {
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
});

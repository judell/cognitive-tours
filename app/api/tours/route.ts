import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { now, storedStops, updateMap } from '@/app/lib/map-store';
import { MAP_DIAGRAM_ID, type Tour } from '@/app/lib/types';

export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Tour;
    if (!body.id || !body.name) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const diagramId = body.diagramId || MAP_DIAGRAM_ID;
    return await updateMap(map => {
      if (!map.diagrams.some(d => d.id === diagramId)) {
        return Response.json({ error: `Unknown diagram ${diagramId}` }, { status: 400 });
      }
      if (map.tours.some(t => t.id === body.id)) {
        return Response.json({ error: 'Failed to create tour' }, { status: 500 });
      }
      const author = body.author?.trim();
      const stamp = now();
      const tour: Tour = {
        id: body.id,
        name: body.name,
        description: body.description ?? '',
        ...(author ? { author } : {}),
        createdAt: stamp,
        updatedAt: stamp,
        diagramId,
        stops: storedStops(body.stops),
      };
      map.tours.push(tour);
      return Response.json(tour);
    });
  } catch {
    return Response.json({ error: 'Failed to create tour' }, { status: 500 });
  }
}

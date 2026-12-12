import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { now, storedStops, updateMap } from '@/app/lib/map-store';
import type { Tour } from '@/app/lib/types';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = (await request.json()) as Partial<Tour>;
    return await updateMap(map => {
      const tour = map.tours.find(t => t.id === id);
      if (!tour) return Response.json({ error: 'Tour not found' }, { status: 404 });
      // The tour's diagram must exist. A stop may be on any diagram (Dec 11,
      // tour-across-diagrams), and a stop whose waypoint was deleted is kept
      // so undo can restore it.
      if (body.diagramId !== undefined) {
        if (!body.diagramId) return Response.json({ error: 'diagramId must not be empty' }, { status: 400 });
        if (!map.diagrams.some(d => d.id === body.diagramId)) {
          return Response.json({ error: `Unknown diagram ${body.diagramId}` }, { status: 400 });
        }
        tour.diagramId = body.diagramId;
      }
      if (body.stops !== undefined) tour.stops = storedStops(body.stops);
      if (body.name !== undefined) tour.name = body.name;
      if (body.description !== undefined) tour.description = body.description;
      if (body.author !== undefined) {
        const author = body.author.trim();
        if (author) tour.author = author;
        else delete tour.author;
      }
      // Every save counts as a change, a stops-only one too.
      tour.updatedAt = now();
      return Response.json(tour);
    });
  } catch {
    return Response.json({ error: 'Failed to update tour' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    return await updateMap(map => {
      if (!map.tours.some(t => t.id === id)) return Response.json({ error: 'Tour not found' }, { status: 404 });
      map.tours = map.tours.filter(t => t.id !== id);
      return Response.json({ id });
    });
  } catch {
    return Response.json({ error: 'Failed to delete tour' }, { status: 500 });
  }
}

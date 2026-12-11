import { requireEditPasscode } from '@/app/lib/edit-passcode';
import { prisma } from '@/app/lib/db';
import { Prisma } from '@/app/generated/prisma/client';
import { toDiagram } from '@/app/lib/db-mappers';
import type { Diagram } from '@/app/lib/types';

/** A new diagram (Dec 10): `{ id?, name }`. The id is made up when left out. */
export async function POST(request: Request) {
  const denied = requireEditPasscode(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as Partial<Diagram>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return Response.json({ error: 'name is required' }, { status: 400 });
    if (body.id !== undefined && (typeof body.id !== 'string' || !body.id.trim())) {
      return Response.json({ error: 'id must be a non-empty string' }, { status: 400 });
    }
    const id = body.id?.trim() ?? `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const row = await prisma.diagram.create({ data: { id, name } });
    return Response.json(toDiagram(row), { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return Response.json({ error: 'A diagram with that id already exists' }, { status: 409 });
    }
    console.error('diagram create failed', err);
    return Response.json({ error: 'Failed to create diagram' }, { status: 500 });
  }
}

-- A link's stored attachment points apply only on the diagram where they were
-- pinned by hand (Dec 11, link-sides-per-diagram). Nullable, no backfill:
-- null means unpinned, so every existing link attaches at the facing sides of
-- its two boxes on every diagram, and older code keeps working on the schema.
ALTER TABLE "Edge" ADD COLUMN "handlesDiagramId" TEXT;

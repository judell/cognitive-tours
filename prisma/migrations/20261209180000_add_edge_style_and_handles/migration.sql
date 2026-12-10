-- Links get a symbol at each end, a line style and an attachment point at
-- each waypoint. All nullable, no backfill: null draws as before (no symbols,
-- solid, right-middle -> left-middle), so existing links on every site look
-- the same and older code keeps working on the new schema.
ALTER TABLE "Edge" ADD COLUMN "startMarker" TEXT;
ALTER TABLE "Edge" ADD COLUMN "endMarker" TEXT;
ALTER TABLE "Edge" ADD COLUMN "lineStyle" TEXT;
ALTER TABLE "Edge" ADD COLUMN "sourceHandle" TEXT;
ALTER TABLE "Edge" ADD COLUMN "targetHandle" TEXT;

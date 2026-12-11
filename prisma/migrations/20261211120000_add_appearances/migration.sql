-- Appearances (Dec 11): a waypoint may appear on several diagrams. A waypoint
-- keeps its one home (Waypoint.diagramId, posX/posY); each appearance places
-- the same waypoint on another diagram at that diagram's own position. This
-- only adds the table, so existing data is unchanged and older code, which
-- never reads it, keeps working on the new schema (as the Dec 9 Edge columns
-- and the Dec 10 diagrams did). No foreign keys, like the rest of the schema:
-- the API deletes a waypoint's appearances with it, and a diagram's with it.
CREATE TABLE "Appearance" (
    "waypointId" TEXT NOT NULL,
    "diagramId" TEXT NOT NULL,
    "posX" REAL NOT NULL,
    "posY" REAL NOT NULL,

    PRIMARY KEY ("waypointId", "diagramId")
);

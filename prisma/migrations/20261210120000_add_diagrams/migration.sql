-- Diagrams (Dec 10): a site becomes a tree of linked diagrams, each a view of
-- part of the map, navigated through door waypoints. Every site already has
-- one diagram, d-map "Map": this creates it and points every existing
-- waypoint and tour at it through the column defaults, so older code, which
-- inserts without these columns, keeps working on the new schema (as the
-- Dec 9 Edge columns did). Links carry no diagram: a link belongs where its
-- ends are.
CREATE TABLE "Diagram" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "Diagram" ("id", "name") VALUES ('d-map', 'Map');

ALTER TABLE "Waypoint" ADD COLUMN "diagramId" TEXT NOT NULL DEFAULT 'd-map';
ALTER TABLE "Waypoint" ADD COLUMN "opensDiagramId" TEXT;

ALTER TABLE "Tour" ADD COLUMN "diagramId" TEXT NOT NULL DEFAULT 'd-map';

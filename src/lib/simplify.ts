import type { FeatureCollection, MultiLineString, Position } from "geojson";

type Coords = number[] | Coords[];

/** Every `step`th point of each line, for drawing while the map moves. */
function thin(coords: Coords, step: number): Coords {
  if (typeof coords[0] === "number") return coords;
  const parts = coords as Coords[];
  if (typeof parts[0][0] !== "number") return parts.map((c) => thin(c, step));
  return parts.filter((_, i) => i % step === 0 || i === parts.length - 1);
}

export const thinWorld = (
  world: FeatureCollection,
  step: number,
): FeatureCollection => ({
  ...world,
  features: world.features.map((f) =>
    "coordinates" in f.geometry
      ? {
          ...f,
          geometry: {
            ...f.geometry,
            coordinates: thin(f.geometry.coordinates as Coords, step),
          } as typeof f.geometry,
        }
      : f,
  ),
});

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// Edges where land was cut at the antimeridian or closed along the south
// pole: they are borders of the data, not coastline
const onDataEdge = ([lon0, lat0]: Position, [lon1, lat1]: Position) =>
  (near(Math.abs(lon0), 180) && near(lon0, lon1)) ||
  (near(lat0, -90) && near(lat1, -90));

/** The lines without their data edges, split where those edges were. */
export function dropDataEdges(lines: MultiLineString): MultiLineString {
  const coordinates: Position[][] = [];
  for (const line of lines.coordinates) {
    let run = [line[0]];
    for (let i = 1; i < line.length; i++) {
      if (onDataEdge(line[i - 1], line[i])) {
        if (run.length > 1) coordinates.push(run);
        run = [line[i]];
      } else {
        run.push(line[i]);
      }
    }
    if (run.length > 1) coordinates.push(run);
  }
  return { type: "MultiLineString", coordinates };
}

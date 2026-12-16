import { json } from "d3";
import type { FeatureCollection, MultiLineString, MultiPolygon } from "geojson";
import { feature, merge, mesh } from "topojson-client";
import type {
  GeometryCollection,
  MultiPolygon as TopoMultiPolygon,
  Polygon as TopoPolygon,
  Topology,
} from "topojson-specification";
import type { Country } from "./level";
import { dropDataEdges } from "./simplify";

export interface MapData {
  /** Low-poly countries, used for calculations */
  countries: Country[];
  /** Medium-poly countries by name, used for drawing */
  displayCountries: Map<string, Country>;
  world: FeatureCollection;
  /** Low-poly land as one shape, drawn while the map moves. */
  land: MultiPolygon;
  /** Outline of `land`, the coastline drawn while the map moves. */
  coast: MultiLineString;
}

type CountriesTopology = Topology<{
  countries: GeometryCollection<Country["properties"]>;
}>;
type LandShape =
  | TopoPolygon<Country["properties"]>
  | TopoMultiPolygon<Country["properties"]>;
type CoastlineTopology = Topology<{ coastline: GeometryCollection }>;

// TopoJSON built from data/ by `npm run data`, served from public/ so it
// stays out of the JS bundle
export async function loadMapData(): Promise<MapData> {
  const base = import.meta.env.BASE_URL;
  const [countries, displayCountries, coastline] = await Promise.all([
    json<CountriesTopology>(`${base}countries-low.topo.json`),
    json<CountriesTopology>(`${base}countries-medium.topo.json`),
    json<CoastlineTopology>(`${base}coastline.topo.json`),
  ]);
  if (!countries || !displayCountries || !coastline)
    throw new Error("Map data is empty");
  return {
    countries: feature(countries, countries.objects.countries).features,
    displayCountries: new Map(
      feature(
        displayCountries,
        displayCountries.objects.countries,
      ).features.map((c) => [c.properties.name, c]),
    ),
    world: feature(coastline, coastline.objects.coastline),
    // Merging drops the borders countries share, about half the points
    land: merge(
      countries,
      countries.objects.countries.geometries.filter(
        (g): g is LandShape => g.type === "Polygon" || g.type === "MultiPolygon",
      ),
    ),
    // Arcs used by only one country are the ones on the coast
    coast: dropDataEdges(
      mesh(countries, countries.objects.countries, (a, b) => a === b),
    ),
  };
}

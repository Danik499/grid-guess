import {
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { geoPath, type GeoProjection } from "d3";
import type { FeatureCollection, MultiLineString, MultiPolygon } from "geojson";
import { useMapProjection } from "../hooks/useMapProjection";
import { useCoarsePointer } from "../hooks/useCoarsePointer";
import { useNarrow } from "../hooks/useNarrow";
import { cellKey, type CountryCells } from "../lib/countryArea";
import {
  cellOutline,
  createGrid,
  createGridOutline,
  sameCell,
  type GridCell,
} from "../lib/GridLayer";
import { cellAtPoint } from "../lib/hitTest";
import type { Country, Level } from "../lib/level";
import { useViewTransition } from "../lib/projectionTransition";
import type { ProjectionName } from "../lib/projections";
import { thinWorld } from "../lib/simplify";

export function LevelMap({
  level,
  displayCountry,
  countryCells,
  world,
  land,
  coast,
  displayCountries,
  projectionName,
  marked,
  revealed,
  onCellClick,
}: {
  level: Level;
  displayCountry: Country;
  countryCells: CountryCells;
  world: FeatureCollection;
  /** Low-poly land as one shape, drawn while the map moves. */
  land: MultiPolygon;
  /** Outline of `land`, the coastline drawn while the map moves. */
  coast: MultiLineString;
  /** Detailed land, drawn when the map is at rest. */
  displayCountries: Map<string, Country>;
  projectionName: ProjectionName;
  /** Cells the player picked, outlined in rust. */
  marked: GridCell[];
  /** Shows the country and how it splits over the cells. */
  revealed: boolean;
  /** Leave out to make the map ignore the pointer. */
  onCellClick?: (cell: GridCell) => void;
}) {
  const { grid } = level;
  const narrow = useNarrow();
  const { width, extent, target } = useMapProjection(
    level,
    projectionName,
    narrow,
  );
  // Hit-testing uses the target, which has `invert`
  const { projection, height, frameClip } = target;

  const { projection: shown, animating } = useViewTransition(
    target,
    frameClip,
    narrow ? 450 : 750,
  );

  // A hovered cell belongs to the view it was found in, so it is dropped as
  // soon as the level or the projection changes
  const [hover, setHover] = useState<{
    cell: GridCell;
    projection: GeoProjection;
  } | null>(null);
  const hoveredCell =
    onCellClick && hover?.projection === projection ? hover.cell : null;

  // A tap only selects its cell, since a finger hides what it lands on; the
  // Confirm button below the map makes it a try. Dropped like `hover`.
  const [selection, setSelection] = useState<{
    cell: GridCell;
    projection: GeoProjection;
  } | null>(null);
  const selectedCell =
    onCellClick && selection?.projection === projection ? selection.cell : null;
  // The Confirm row is there from the start on touch devices, and otherwise
  // from the first tap, so the map does not jump each time a cell is selected
  const coarse = useCoarsePointer();
  const [touched, setTouched] = useState(false);
  // `click` does not say reliably what made it, so the pointer down does
  const pointerType = useRef("mouse");
  // Phones and tablets cannot redraw a detailed coastline every frame, so
  // they move a lighter map; desktops keep the detail
  const light = narrow || coarse;

  const detailedLand = useMemo<FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: [...displayCountries.values()],
    }),
    [displayCountries],
  );
  // Built once per level, not on every frame of a transition
  const gridLines = useMemo(() => createGrid(grid, extent), [grid, extent]);
  const gridOutline = useMemo(() => createGridOutline(extent), [extent]);
  // Every 6th point of the full coastline, for desktops while the map moves
  const thinnedWorld = useMemo(() => thinWorld(world, 6), [world]);

  // Ids for the <defs> below; several maps may be on the page at once
  const uid = useId();
  const clipId = `${uid}-grid`;
  const hatchWrongId = `${uid}-hatch-wrong`;
  const hatchCorrectId = `${uid}-hatch-correct`;

  const {
    pathGenerator,
    worldPath,
    landPath,
    countryPath,
    gridPath,
    gridOutlinePath,
  } = useMemo(() => {
    const pathGenerator = geoPath(shown);
    return {
      pathGenerator,
      landPath: pathGenerator(animating ? land : detailedLand)!,
      worldPath: pathGenerator(
        animating ? (light ? coast : thinnedWorld) : world,
      )!,
      countryPath: revealed ? pathGenerator(displayCountry)! : "",
      gridPath: pathGenerator(gridLines)!,
      gridOutlinePath: pathGenerator(gridOutline)!,
    };
  }, [
    shown,
    animating,
    revealed,
    displayCountry,
    world,
    land,
    coast,
    light,
    thinnedWorld,
    detailedLand,
    gridLines,
    gridOutline,
  ]);

  const heatmap = useMemo(() => {
    if (!revealed || animating) return [];
    const best = countryCells.cells[0].share;
    return countryCells.cells.map(({ cell, share }) => {
      const outline = cellOutline(cell);
      return {
        key: cellKey(cell),
        path: pathGenerator(outline)!,
        centre: pathGenerator.centroid(outline),
        weight: share / best,
        label: share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`,
      };
    });
  }, [revealed, animating, countryCells, pathGenerator]);

  /** The cell under the pointer, if the pointer is over the map. */
  const cellUnder = (e: MouseEvent<SVGSVGElement>): GridCell | null => {
    // The map is moving and cells are not where `projection` puts them
    if (animating || !onCellClick) return null;
    const inverse = e.currentTarget.getScreenCTM()?.inverse();
    if (!inverse) return null;
    // Pointer position in SVG (viewBox) coordinates
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      inverse,
    );
    return cellAtPoint([x, y], projection, extent, grid);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    // Touch has no hover; a tap picks its cell on click
    if (e.pointerType === "touch") return;
    const cell = cellUnder(e);
    setHover((prev) =>
      !cell
        ? null
        : prev && prev.projection === projection && sameCell(prev.cell, cell)
          ? prev
          : { cell, projection },
    );
  };

  const confirm = (cell: GridCell) => {
    setSelection(null);
    onCellClick?.(cell);
  };

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    const cell = cellUnder(e);
    if (pointerType.current !== "touch") {
      if (cell) onCellClick?.(cell);
      return;
    }
    setTouched(true);
    if (!cell || marked.some((m) => sameCell(m, cell))) {
      setSelection(null);
    } else {
      setSelection({ cell, projection });
    }
  };

  return (
    <>
      <svg
        className="min-h-0 w-full flex-1 touch-manipulation select-none"
        viewBox={`0 0 ${width} ${height}`}
        onPointerDown={(e) => (pointerType.current = e.pointerType)}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHover(null)}
        onClick={handleClick}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={gridOutlinePath} />
          </clipPath>
          <pattern
            id={hatchWrongId}
            width={8}
            height={8}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect
              width={8}
              height={8}
              fill="var(--color-wrong)"
              opacity={0.1}
            />
            <line
              y2={8}
              stroke="var(--color-wrong)"
              strokeWidth={2}
              opacity={0.45}
            />
          </pattern>
          <pattern
            id={hatchCorrectId}
            width={8}
            height={8}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect
              width={8}
              height={8}
              fill="var(--color-correct)"
              opacity={0.14}
            />
            <line
              y2={8}
              stroke="var(--color-correct)"
              strokeWidth={2}
              opacity={0.5}
            />
          </pattern>
        </defs>
        <path
          d={gridOutlinePath}
          fill="var(--color-sea)"
          pointerEvents="none"
        />
        <g clipPath={`url(#${clipId})`} pointerEvents="none">
          <path
            d={landPath}
            fill="var(--color-land)"
            // Same-color stroke closes the hairline seams between countries, so
            // no borders show; the coastline below is the only line on land.
            // The moving land is one shape, with no seams to close.
            stroke={animating ? "none" : "var(--color-land)"}
            strokeWidth={1}
            strokeLinejoin="round"
          />
          {/* Shoreline: a pale halo under the ink coastline. Wide translucent
              strokes are slow to paint, so the light map drops it while it
              moves. */}
          {!(animating && light) && (
            <path
              d={worldPath}
              fill="none"
              stroke="var(--color-paper)"
              strokeOpacity={0.7}
              strokeWidth={4}
              strokeLinejoin="round"
            />
          )}
          <path
            d={worldPath}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
        </g>
        {heatmap.map(({ key, path, weight }) => (
          <path
            key={key}
            d={path}
            fill="var(--color-heat)"
            fillOpacity={0.15 + 0.45 * weight}
            pointerEvents="none"
          />
        ))}
        {revealed && (
          <path
            d={countryPath}
            fill="var(--color-correct)"
            fillOpacity={0.5}
            stroke="currentColor"
          />
        )}
        {hoveredCell && (
          <path
            d={pathGenerator(cellOutline(hoveredCell))!}
            fill="var(--color-ink)"
            fillOpacity={0.12}
            pointerEvents="none"
          />
        )}
        {selectedCell && (
          <path
            d={pathGenerator(cellOutline(selectedCell))!}
            fill="var(--color-ink)"
            fillOpacity={0.22}
            pointerEvents="none"
          />
        )}
        <path
          d={gridPath}
          fill="none"
          stroke="var(--color-grid)"
          strokeOpacity={0.75}
          strokeWidth={1}
        />
        <path
          d={gridOutlinePath}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth={1.5}
        />
        {marked.map((cell) => (
          <path
            key={cellKey(cell)}
            d={pathGenerator(cellOutline(cell))!}
            fill={`url(#${hatchWrongId})`}
            stroke="var(--color-wrong)"
            strokeWidth={3}
            pointerEvents="none"
          />
        ))}
        {revealed && (
          <path
            d={pathGenerator(cellOutline(countryCells.cells[0].cell))!}
            fill={`url(#${hatchCorrectId})`}
            stroke="var(--color-correct)"
            strokeWidth={4}
            pointerEvents="none"
          />
        )}
        {selectedCell && (
          <path
            d={pathGenerator(cellOutline(selectedCell))!}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth={3}
            pointerEvents="none"
          />
        )}
        <g
          fontSize={narrow ? 20 : 14}
          fontWeight={600}
          fill="currentColor"
          stroke="var(--bg)"
          strokeWidth={3}
          paintOrder="stroke"
          textAnchor="middle"
          dominantBaseline="middle"
          pointerEvents="none"
          className={`transition-opacity duration-200 ${animating ? "opacity-0" : ""}`}
        >
          {heatmap.map(
            ({ key, centre: [x, y], label }) =>
              Number.isFinite(x) && (
                <text key={key} x={x} y={y}>
                  {label}
                </text>
              ),
          )}
        </g>
      </svg>
      {(coarse || touched) && (
        <button
          type="button"
          // Hidden, not removed, when the map ignores the pointer, so the
          // map keeps its size when the round ends
          className={`btn btn-active w-full max-w-xs py-2 disabled:opacity-40 ${onCellClick ? "" : "invisible"}`}
          disabled={!selectedCell}
          onClick={() => selectedCell && confirm(selectedCell)}
        >
          {selectedCell ? "Confirm" : "Tap a cell"}
        </button>
      )}
    </>
  );
}

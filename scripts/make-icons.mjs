// Draws the favicon, app icons and link-preview image into public/.
// Rerun after changing the palette or the name:
//
//   npm run icons
//
// Colours follow the old-atlas palette in src/index.css. Text is turned into
// outlines from data/fonts, so the PNGs do not depend on installed fonts.

import { readFileSync, writeFileSync } from "node:fs";
import { geoEqualEarth, geoGraticule, geoPath } from "d3";
import opentype from "opentype.js";
import sharp from "sharp";
import { merge } from "topojson-client";

const C = {
  paper: "#f1e6cf",
  paperRaised: "#f6eedc",
  ink: "#3b2a18",
  inkSoft: "#6b5236",
  rule: "#b89b70",
  sea: "#d9dfcf",
  land: "#e6d3a8",
  grid: "#9a3b26",
  correct: "#2f5d62",
};

const out = (name) => new URL(`../public/${name}`, import.meta.url);
const font = opentype.parse(
  readFileSync(new URL("../data/fonts/IMFeENrm28P.ttf", import.meta.url)).buffer,
);

/** `text` as an SVG path, left edge at x (or centred on x), baseline at y. */
function textPath(text, x, y, size, fill, { center = false } = {}) {
  const width = font.getAdvanceWidth(text, size);
  const path = font.getPath(text, center ? x - width / 2 : x, y, size);
  return `<path d="${path.toPathData(2)}" fill="${fill}"/>`;
}

// --- Icon: a 3x3 grid on paper with the answer cell filled -----------------

/** Square icon. `inset` leaves a margin (maskable icons need a safe zone). */
function iconSvg(size, { inset = 0, rounded = true } = {}) {
  const s = 32; // drawn on a 32-unit board, scaled to `size`
  const pad = 5 + inset;
  const cell = (s - 2 * pad) / 3;
  const lines = [1, 2]
    .flatMap((k) => {
      const p = pad + k * cell;
      return [`M${p} ${pad}V${s - pad}`, `M${pad} ${p}H${s - pad}`];
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${rounded ? 6 : 0}" fill="${C.paper}"/>
  <rect x="${pad + 2 * cell}" y="${pad + cell}" width="${cell}" height="${cell}" fill="${C.correct}"/>
  <path d="${lines}" stroke="${C.grid}" stroke-width="1.6" stroke-linecap="square"/>
  <rect x="${pad}" y="${pad}" width="${s - 2 * pad}" height="${s - 2 * pad}" fill="none" stroke="${C.ink}" stroke-width="2"/>
</svg>
`;
}

writeFileSync(out("favicon.svg"), iconSvg(32));
// iOS rounds corners itself and shows transparency as black
await sharp(Buffer.from(iconSvg(180, { rounded: false })))
  .png()
  .toFile(out("apple-touch-icon.png").pathname);
for (const size of [192, 512]) {
  await sharp(Buffer.from(iconSvg(size))).png().toFile(out(`icon-${size}.png`).pathname);
}
// Android crops maskable icons to a circle: keep the drawing in the middle
await sharp(Buffer.from(iconSvg(512, { inset: 3, rounded: false })))
  .png()
  .toFile(out("icon-maskable-512.png").pathname);

// --- Link preview: title beside the world map with the game's grid ---------

const W = 1200;
const H = 630;
const topo = JSON.parse(readFileSync(out("countries-low.topo.json"), "utf8"));
const land = merge(topo, topo.objects.countries.geometries);

const mapBox = { x: 520, y: 70, w: 630, h: 490 };
const projection = geoEqualEarth().fitExtent(
  [
    [mapBox.x, mapBox.y],
    [mapBox.x + mapBox.w, mapBox.y + mapBox.h],
  ],
  { type: "Sphere" },
);
const path = geoPath(projection);
const sphere = path({ type: "Sphere" });
const grid = path(geoGraticule().step([30, 30]).precision(2.5)());
// The "answer" cell: South America's bulge, 60-30°W, 30°S-0°
const answer = path({
  type: "Polygon",
  coordinates: [
    [
      // Clockwise, as d3 expects; the other way round fills the rest of the globe
      [-60, 0],
      [-30, 0],
      [-30, -30],
      [-60, -30],
      [-60, 0],
    ],
  ],
});

const preview = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.paper}"/>
  <rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${C.ink}" stroke-width="3"/>
  <rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="${C.rule}" stroke-width="1.5"/>
  <path d="${sphere}" fill="${C.sea}"/>
  <path d="${path(land)}" fill="${C.land}" stroke="${C.inkSoft}" stroke-width="0.8"/>
  <path d="${answer}" fill="${C.correct}" fill-opacity="0.35" stroke="${C.correct}" stroke-width="4"/>
  <path d="${grid}" fill="none" stroke="${C.grid}" stroke-width="1.6" stroke-opacity="0.85"/>
  <path d="${sphere}" fill="none" stroke="${C.ink}" stroke-width="2"/>
  ${textPath("The Graticule", 80, 270, 66, C.ink)}
  <path d="M84 305H420" stroke="${C.rule}" stroke-width="1.5"/>
  ${textPath("A daily map puzzle", 82, 360, 40, C.inkSoft)}
  ${textPath("Find the square that holds", 82, 430, 30, C.ink)}
  ${textPath("most of the country.", 82, 470, 30, C.ink)}
  ${textPath("Five rounds, three tries each.", 82, 510, 30, C.ink)}
</svg>
`;
await sharp(Buffer.from(preview)).png().toFile(out("og-image.png").pathname);

console.log("Wrote favicon.svg, apple-touch-icon.png, icon-*.png, og-image.png");

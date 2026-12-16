# The Graticule

A daily map puzzle: find the grid square that holds most of a country.
Five rounds a day, three tries each, plus a random mode for practice.

Live at <https://thegraticule.app>.

## Stack

- **App:** React, TypeScript, Vite, Tailwind, d3 for the map ([`src/`](src/))
- **API:** a Cloudflare Worker serving `/api/results` and `/api/stats` ([`worker/`](worker/))
- **Database:** Cloudflare D1, schema in [`migrations/`](migrations/), notes in [`docs/database.md`](docs/database.md)

The daily puzzle is generated in the browser from the date, so every player
gets the same rounds without a server round trip. The Worker only collects
anonymous results and serves the day's stats.

## Development

```sh
npm install
npm run db:migrate:local   # create the local database
npm run db:seed:local      # optional: made-up results to fill the stats charts
npm run dev
```

The Worker needs an `IP_HASH_KEY` secret. Locally it comes from `.dev.vars`
(gitignored):

```sh
echo "IP_HASH_KEY=$(openssl rand -hex 32)" > .dev.vars
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | App and Worker together, with hot reload |
| `npm run build` | Type-check and build into `dist/` |
| `npm run lint` | ESLint |
| `npm run deploy` | Build and deploy to Cloudflare |
| `npm run db:migrate` | Apply migrations to the deployed database |
| `npm run icons` | Redraw the favicon, app icons and link-preview image |
| `npm run data` | Rebuild the map files in `public/` from `data/` |
| `npm run cf-typegen` | Regenerate Worker types after changing `wrangler.jsonc` |

## Deploying

Apply new migrations before deploying code that uses them:

```sh
npm run db:migrate
npm run deploy
```

The deployed Worker's `IP_HASH_KEY` is set once with
`npx wrangler secret put IP_HASH_KEY`.

## Credits

- Title font: [IM Fell English](https://fonts.google.com/specimen/IM+Fell+English)
  by Igino Marini, SIL Open Font License ([`data/fonts/OFL.txt`](data/fonts/OFL.txt))

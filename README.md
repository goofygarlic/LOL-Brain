# LOL Brain

An app for my League of Legends games. Contains curated instructions on how I should be playing each game depending on various game circumstances.

It runs locally on your PC and is meant to sit on a second monitor during champion select. You enter the bot lane matchup (and optionally the rest of both teams), and it shows:

- **Build**: the item set your own rules pick for this enemy comp, plus any other sets whose rules also match.
- **Lane notes**: every matchup note you wrote that applies, from most specific ("Kai'Sa + Nautilus vs Draven + Thresh") to most general ("vs Draven").

Everything it shows comes from tables you edit in a spreadsheet-style grid. Nothing is sent anywhere except a download of Riot's public champion and item data.

## Quick start (Windows)

You need [Node.js](https://nodejs.org/) 22 or newer.

```powershell
cd LOL-Brain
npm install
npm run build
npm start
```

Then open <http://localhost:5174>.

## Using it

| Screen        | What it is for                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| Matchup       | Type the champions in. Results update as you type and the matchup is remembered across reloads.       |
| Pro builds    | What pro ADCs built at Worlds 2026, filtered by any rule condition. Save a suggestion as an item set. |
| Item sets     | Named builds. Item cells are lists separated by `\|`, for example `Doran's Blade \| Health Potion`.   |
| Build rules   | When to show which item set. Highest priority wins; ties keep table order.                            |
| Matchup notes | Your lane plans. Leave a champion column blank to mean "any".                                         |
| Champion tags | Your comp labels for each champion. Ranged and Melee are added automatically from attack range.       |

Every grid supports sorting, filtering, search, adding and deleting rows, and CSV import and export (for Excel or Google Sheets). Edits save automatically. Cells with a problem, like an unknown champion or a typo in a rule, turn red; hover to see why.

### Rule conditions

A build rule's condition is a short expression checked against the matchup:

| Example                                                | Meaning                                         |
| ------------------------------------------------------ | ----------------------------------------------- |
| `always`                                               | Every game (use for a champion's default build) |
| `enemy.count(ranged) >= 3`                             | Three or more ranged enemies                    |
| `enemy.has(Malphite)`                                  | Malphite is on the enemy team                   |
| `ally.count(engage) == 0`                              | Your team has no engage                         |
| `my_support in (Lulu, Karma)`                          | You are playing with Lulu or Karma              |
| `enemy_adc == "Miss Fortune"`                          | Quote names with spaces                         |
| `enemy.count(heavy_cc) >= 2 and not enemy.has(Soraka)` | Combine with `and`, `or`, `not` and parentheses |

Tags: `assassin`, `tank`, `heavy_cc`, `poke`, `engage`, `healing`, `shielding`, `burst`, `ap`, `ad`, `hybrid`, `ranged`, `melee`. Comparisons: `>=`, `>`, `<=`, `<`, `==`, `!=`. Slots: `my_champion`, `my_support`, `enemy_adc`, `enemy_support`. Keywords and champion names are not case-sensitive, and `Kai'Sa`, `Kaisa` and `kaisa` all work.

## Your data

Your tables live in `data/` as plain JSON files (one per table), and the Data Dragon cache lives in `data/ddragon/`. The folder is git-ignored so personal notes never end up on GitHub by accident; back it up or export CSVs if you want copies. On first run each table is copied from the examples in `seed/`.

### Pro builds

The Pro builds screen downloads every Worlds 2026 Main Event game from [Leaguepedia](https://lol.fandom.com) when you press **Sync**, and saves it to `data/proGames.json`. It never contacts Leaguepedia on its own, and allows at most one sync per minute (`PRO_SYNC_COOLDOWN_MS` in `src/core/proGames.ts`). Pick a champion and type a condition (the same language as build rules) to see what pros finished with in matching games, then **Save as item set** to add the suggestion to your Item sets for review.

Final items come from Leaguepedia's scoreboards. Build order, starting items and items sold (such as a Doran's item or Cull) come from Riot's game timelines, which Leaguepedia keeps for most pro games. Sync downloads each game's timeline once, keeps only the purchases and sales in `data/proTimelines.json`, and never downloads that game again. Click a game to see its build order and every visit to the shop. To add other events, edit `DEFAULT_PRO_EVENTS` in `src/core/proGames.ts`.

## Development

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | API server and web app with live reload             |
| `npm test`          | Unit tests (Vitest)                                 |
| `npm run typecheck` | TypeScript in strict mode                           |
| `npm run lint`      | ESLint with type-aware rules                        |
| `npm run format`    | Prettier                                            |
| `npm run check`     | All of the above checks; CI runs this on every push |

### Project layout

```
src/
  core/      Pure logic with no I/O, shared by server and web, fully unit-tested
    condition/   The rule language: lexer, parser, evaluator
    rules.ts     Picks item sets from build rules
    notes.ts     Finds matchup notes, most specific first
    schema.ts    Table definitions (Zod schemas); start here to add a table
    columns.ts   Column metadata used by the grids and CSV import/export
  server/    Hono API on localhost: table storage and Data Dragon cache
  web/       React app with AG Grid editors
seed/        Example data copied into data/ on first run
```

### Adding a column

1. Add the field to the table's schema in `src/core/schema.ts` with a default, so existing files keep loading.
2. Add it to the table's list in `src/core/columns.ts`. The grid and CSV import/export pick it up from there.
3. Use it wherever it matters (for example the matchup screen) and add a test.

## Roadmap

- **Phase 2**: detect champ select from the League client, and pull your match history from the Riot API to show your win rate per matchup.
- **Phase 3**: draft notes for matchups you have not written yet, imported as CSV and marked as drafts.

# taverna-web

Web of Taverna, a campaign manager and virtual tabletop for D&D 5e that runs on your own PC. The backend has its own repository, `taverna-api`, which also has the scripts that start everything.

**Where it is now:** accounts, campaigns, the story, the table and the combat. People come in through an entrance where a knight fights a dragon, see the campaigns they are in, and open each of them. A campaign is a book with an index: the DM writes the scenes, the people and the secrets in it, with the private notes in the margin, and the players have the same book with only what they know. At the table, the DM reads the script on one side and shows each thing when its moment comes. A scene fills the screen of everybody, with its picture, the words that are being read and the people who come in. Then the map comes back, and everybody moves, draws, measures and points on the same map, which is a page of the book and turns into a model on a wooden table with a button. During a combat, the header becomes a frieze with everybody who is fighting, their health, their states and whose turn it is, and the DM does everything from there. It is in Spanish and looks like an old manuscript, light or dark as the browser asks, with a button to change it. The character sheets and the monsters of the books come later, so for now the numbers are written by hand.

## Change it

The easiest way is `dev.bat` in `taverna-api`, which opens the server and the web. To open only the web:

```
npm ci
npm start
```

It opens at http://localhost:4210 and sends what starts with `/api` to the server, at http://127.0.0.1:8110. The messages with the links are at http://localhost:8125.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run build` and then `npm run e2e` | Browser tests, on a desktop and a tablet, with the files that will really be used. With `BROWSER_CHANNEL=msedge` they use the Edge of the PC |
| `npm run lint` and `npm run format:check` | Code rules and format. `npm run format` fixes the format |
| `npm run api:update` | Brings the contract from `../taverna-api` and generates the client again |
| `npm run duel:models` and then `npm run duel:pictures` | Sculpts the knight, the horse and the dragon again, and photographs them. Only needed after a change in `tools/duel` or in the scene. The pictures need a graphics card |

## How the code is organised

```
contract/openapi.json   what the server offers. It comes from taverna-api and is not edited here
src/app/
  core/                 what there is only one of: the session, the theme, the frame of the pages, the live
                        connection and the story of the campaign that is open
    api/                the client, generated from the contract. It is not in Git
  features/             one folder for each part of the application
  shared/               pieces for several features: forms, dialogs, the editor, ornaments and the duel
tools/duel/             makes the figures of the duel
```

Each feature is downloaded when it is opened. Inside it, a service talks to the server and keeps the state in signals, and the components only show it. A feature does not import another one, and what is in `core` or `shared` does not import any. ESLint fails when any of this is not true.

The table is the biggest feature, and it has its own parts:

```
features/table/
  table.ts        what the server says, together with what this person is doing
  board/          turns fingers and keys into what they mean
  scene/          draws the map with Three.js. It does not know about Angular or about the server
  geometry/       squares, hexagons, distances and shapes. Only sums, so it is the easiest part to test
  creature/       what is known of each creature: its sheet, its health and its states
  combat/         the frieze, the turns, the initiative and the blows for several
  script/         what the DM reads while playing, with the buttons that show each thing
  cinema/         a scene on the screen of everybody, and what is held up in front of them
  around/         the tools, the people and the buttons around the map
  panels/         what each tool needs, and what only the DM has
```

The unit tests and the browser tests answer the requests themselves, so none of them needs the server. The test with both pieces together is `scripts\smoke-test.ps1`, in `taverna-api`.

The reasons behind this are in [docs/decisions](docs/decisions), and the way of working in [CONTRIBUTING.md](CONTRIBUTING.md).

## The rules

The names of the states and the other words of the game are the ones of the official Spanish translation:

> This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

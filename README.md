# taverna-web

Web of Taverna, a campaign manager and virtual tabletop for D&D 5e that runs on your own PC. The backend has its own repository, `taverna-api`, which also has the scripts that start everything.

**Where it is now:** the foundations. There is one page, which says whether the server works. It has no design on purpose, because the look of Taverna is still to be chosen.

## Change it

The easiest way is `dev.bat` in `taverna-api`, which opens the server and the web. To open only the web:

```
npm ci
npm start
```

It opens at http://localhost:4210 and sends what starts with `/api` to the server, at http://127.0.0.1:8110.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run build` and then `npm run e2e` | Browser tests, on a desktop and a tablet, with the files that will really be used. With `BROWSER_CHANNEL=msedge` they use the Edge of the PC |
| `npm run lint` and `npm run format:check` | Code rules and format. `npm run format` fixes the format |
| `npm run api:update` | Brings the contract from `../taverna-api` and generates the client again |

## How the code is organised

```
contract/openapi.json   what the server offers. It comes from taverna-api and is not edited here
src/app/
  core/api/             the client, generated from the contract. It is not in Git
  features/             one folder for each part of the application
```

Each feature is downloaded when it is opened. A feature does not import another one, and ESLint fails if it does. Inside a feature, a service talks to the server and keeps the state in signals, and the components only show it.

The reasons behind this are in [docs/decisions](docs/decisions), and the way of working in [CONTRIBUTING.md](CONTRIBUTING.md).

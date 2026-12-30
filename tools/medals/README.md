# The drawings of the medals

They come from [game-icons.net](https://game-icons.net), and their licence is [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). This tool takes the ones that Taverna needs, leaves only their outlines, and writes `src/app/shared/medal/drawings.json`.

To add one, write its name in `names.json` and run:

```
npm ci
npm run draw
```

At the end it says who made them. The page of the sources, in the application, has to name all of them.

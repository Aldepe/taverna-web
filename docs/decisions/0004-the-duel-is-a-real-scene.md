# 0004. The duel of the entrance is a real 3D scene

- Status: accepted
- Date: 2026-12-29

## Context

The entrance shows a knight on horseback against a dragon, again and again. The horse has to gallop for real, the fire has to give light, and all of it has to fit in a tall frame on a PC and in a wide one on a phone, by day and by night. Whoever comes to sign in should not have to wait for any of it.

## Options

| | For | Against |
|---|---|---|
| A video | Looks the same everywhere, and any device can play it | Several megabytes for each frame and each hour, and blurry on a big screen. Changing anything means making them all again |
| Everything inside one shader | No models and no library | The graphics card works out every hair for every pixel. Too slow for a laptop |
| **Three.js with models of our own** | One scene for every size and hour, which adapts to how fast the device is | A library, 2.4 MB of models, and it needs a graphics card |

## Decision

- **The models come out of code.** `tools/duel` describes each figure as pieces of clay stuck to bones and turns it into a mesh. No 3D program is needed, and there is nothing with somebody else's license.
- **The movement is worked out, not recorded.** A hoof follows its way and the leg finds how to get there, the head of the dragon looks for the knight, and the mane, the cape and the pennon are threads in the wind. `story.ts` says what happens at each second.
- **First there is a picture.** The scene is downloaded when the form is already there, and it starts at the same moment that the picture shows, so the picture seems to come alive.
- **It does not tire the device.** If the device is slow the scene is drawn smaller, and if that is not enough the picture comes back. It stops when nobody is looking.
- **It can be stopped.** There is a button for it, as WCAG 2.2.2 asks, and the browser remembers it. For whoever asks the system for less movement it never starts by itself.

## Why

Three.js is only downloaded by who opens the entrance, and it takes nothing from the rest of the application. The maps of the next phases will need a library to draw, but that is another decision: a map seen from above has little to do with this.

On a laptop with integrated graphics each picture takes about 8 ms, which is half of what 60 pictures per second allow.

## What it costs

- The models and the pictures are in Git, so each new version of a figure stays in the history for ever. They are only made again when something changes, with `npm run duel:models` and `npm run duel:pictures`. The second one needs a browser with a graphics card.
- The machines of GitHub have no graphics card. There the test of the duel draws a few pictures with the processor, which is enough to know that nothing is broken but not that it looks good.

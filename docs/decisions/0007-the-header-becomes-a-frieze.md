# 0007. In a combat, the header becomes a frieze

- Status: accepted
- Date: 2026-12-29

## Context

During a combat everybody looks at the same things all the time: whose turn it is, who comes next, and how each one is. The map still has to take up most of the screen. Three panels were built over the real map, with ten people fighting, to choose by playing with them.

## Options

| | For | Against |
|---|---|---|
| **A frieze.** The header grows and has an arch for each one | Name, health, initiative and states are always there | It takes 70 pixels from the map |
| Medallions on the frame of the map. The first one is playing, and the line moves on | The smallest one | The names and the initiative only come out with the mouse |
| Cards that hang from the header | The most spectacular | They cover the top of the map |

## Decision

- The header is the frieze while there is a combat, and goes back to being the header afterwards. In the model it is a board over the table.
- The arch of whoever is playing is gilded, and on the map there is a sun around their token.
- Touching an arch opens what is needed at that moment: a number, and buttons to hurt, to heal and for the states. The complete sheet is at the side.
- On the map, the health goes in a bar under the token, and the fallen are crossed out in red ink. In the model they also fall on their back. **The scene draws all of it**, and not the page. There can be a hundred and fifty bars, and in the model they have to go behind what is in front of them.
- Only the numbers that go up when somebody is hurt belong to the page, because they are text and last a second.
- When it is the turn of somebody, their screen says so with a banner, a short sound and the title of the tab. The sound can be turned off, and the browser remembers it. It is made with a few lines of code, so there is no file to download.

## Why

The DM has the answer to "how is the ogre?" without touching anything, and that question is asked thirty times in a combat. It costs about a tenth of the map on a normal screen.

## What it costs

- With more than twelve people fighting on a laptop, the frieze has to be moved sideways. It follows whoever is playing.
- On a phone, only three or four fit.

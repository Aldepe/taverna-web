# 0005. The map is a page of the codex, and it can become a model

- Status: accepted
- Date: 2026-12-29

## Context

The map is where people will spend most of the time. Three tables were built with the same map and the same tokens, to choose by playing with them and not by looking at a drawing.

## Options

| | For | Against |
|---|---|---|
| **A page of the codex.** The map is its illustration, seen from above | The clearest one, and like the rest of Taverna | The tokens are flat |
| A table with coins, seen from above | The tokens have weight and shadow, and pointing is as easy | More work for the graphics card |
| **A model on a wooden table**, seen from the chair, with standing figures | The most spectacular | The figures hide squares, and pointing is harder, above all on a phone |

## Decision

- People play on the page, and a button turns it into the model: the frame opens, the table appears around it and the figures stand up. Each person chooses for themselves, and their browser remembers it.
- Both are the same scene with another camera and another light, so whatever works in one works in the other.
- It is drawn with Three.js, which the duel of the entrance already uses.
- By day the light comes from a window. By night there is a candle.
- Nothing is drawn while nothing moves. A map can be open for five hours on a tablet.

## Why

The page is for playing and the model is for enjoying it, and choosing only one meant losing something. With a library made for flat drawings, such as PixiJS, the model would be impossible and the web would load a second engine: 149 kB compressed, against the 131 of this table with Three.js, which were mostly there already.

## How it goes

On a PC without a graphics card of its own, with 150 tokens, the page is drawn 60 times each second and the model 50. With 500, which is as many as a map accepts, the page is still fine and the model goes down to 10, so a battle like that is for the page.

When a device falls behind, it is asked for fewer pixels, and in the end for no shadows. It is not asked for more again until the page is opened another time.

## What it costs

- Three.js brings nothing for flat drawings. Lines with a thickness, knowing which token is under the finger or writing a text are ours.
- A canvas says nothing to a screen reader. Each token also has a button over it that can be reached and moved with the keyboard, and what the others do is announced.
- Every new thing on the map has to look right in both, by day and by night.

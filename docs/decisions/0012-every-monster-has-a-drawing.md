# 0012. Every monster has a drawing

- Status: accepted
- Date: 2026-12-30

## Context

There are 331 monsters and none of them comes with a picture. A map full of letters is hard to read, and looking for a picture for each one is exactly the work that the catalogue is here to save.

## Options

| | For | Against |
|---|---|---|
| **Drawings of [game-icons.net](https://game-icons.net), in gold over an enamel** | One for each monster from the first day, all of one style, and they weigh nothing | They are symbols, and not portraits |
| The pictures of the public API | They are portraits | Each one is of its own style, and nobody says who made them |
| The letter of their name, as until now | Nothing to do | Six goblins and a ghoul are seven letters |

## Decision

- Each monster has the name of a drawing and the name of a colour. The colour says what it is: purple for the aberrations, green for the beasts, and each dragon its own. The API keeps the names (decision 0017 of `taverna-api`), and the web has the drawings and knows how each colour looks.
- The spells, the things and the rules have one for each kind, so that every list looks the same.
- The 266 drawings are in one file, `drawings.json`, with only their outlines, rounded to whole numbers. It is downloaded when the first medal is needed. The same outline is painted by the browser in a list and by the canvas on the map.
- The DM can put an image of their own on a monster, and the image wins.
- Who made them is in the page of the sources, because their licence, CC BY 3.0, asks for it.

## Why

A medal the size of a fingernail does not need a portrait. It needs a shape that can be told apart from the one next to it.

## What it costs

- 197 kB more, 77 when they are compressed, for whoever opens a map with monsters or one of these lists.
- Some monsters share a drawing with others that are like them.

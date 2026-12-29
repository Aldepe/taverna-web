# 0003. Taverna looks like an illuminated manuscript

- Status: accepted
- Date: 2026-12-29

## Context

Four looks were drawn with the same three screens, on a desktop and on a phone, to choose between them.

## Options

| | For | Against |
|---|---|---|
| A tavern with a notice board | Cosy, and understood at first sight | Each new phase needs its own drawings |
| Stained glass | Dark and spectacular, good for a map at night | The gothic letters are harder to read |
| A 16-bit role-playing game | The most fun, and its windows suit a combat | Pixel letters are tiring in long texts |
| **A codex** | The best one to read and write long texts | It is bright, and at night around a map it dazzles |

## Decision

- Each campaign is a chapter with its gilded letter, each person has a coat of arms, and what matters is in lapis blue, red and gold.
- There is a codex for the night too. Some books of hours were dyed black and written in gold, so the dark mode is one of those and not the light one with the colours turned around.
- It follows the browser until somebody changes it with the sun or the moon. The choice stays in that browser.
- Going to another address turns the page. Whoever asks the system for less movement gets none.
- The letters are Texturina for the titles and EB Garamond for the text. Both are free (OFL) and travel with the web, so nothing is asked to another server.

## Why

Most of what comes next is text: notes, characters, monsters, rules. The black codex solves the only problem of the winner.

The drawings are SVG made from a few shapes and not images. They stay sharp at any size, use the colours of the page and a new campaign gets its own without anybody drawing it.

## What it costs

- Both modes have to be checked each time. The browser tests go through every page in the two of them looking for problems of contrast.
- The colours use `light-dark()` in CSS, which needs a browser from 2024 or later.
- The choice between day and night is applied by a small file before the application starts (`public/theme/apply.js`). Without it, whoever chose the night would see a flash of light each time.

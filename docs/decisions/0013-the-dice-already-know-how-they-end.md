# 0013. The dice already know how they end

- Status: accepted
- Date: 2026-12-30

## Context

The server decides what comes out (decision 0021 of `taverna-api`). But a number that appears is not a die. We want to see them fall on the map, bump into each other and stop on the right side.

## Options

| | For | Against |
|---|---|---|
| **A real throw, worked out before it is seen** | It is always different, and it always ends well | A library of physics, 25 kB when it is compressed |
| An animation made by hand for each die | Light | After ten rolls everybody knows it by heart |
| A real throw, and turn the die at the end | Easy | Everybody sees it cheat |

## Decision

- `throwing.ts` makes the whole throw with [cannon-es](https://github.com/pmndrs/cannon-es) before showing anything, and looks at which side each die has ended on. Then the die is turned **before it begins**, so that the side that was going to be up is the one that the server said. It looks the same all the way, only with other numbers on it.
- If a die ends leaning on another one, that throw is thrown away and another one is made.
- They are painted with Three.js in a window of their own, over the map or over the page. They go up to be read, and a ribbon says who it was, for what and how much.
- Each person has the enamel that they like.
- The number is not said anywhere until the dice stop, not even in the list of rolls.
- Without a graphics card, or for whoever has asked for less movement, only the ribbon comes. It is also what a screen reader says.
- More than twelve dice are not painted, but the total has all of them.

## Why

The second that a die takes to stop is the best of the evening. It should not be a trick that can be seen.

## What it costs

- The file with the dice comes with the first roll, so that one takes a bit longer. Outside the table, Three.js has to come too.

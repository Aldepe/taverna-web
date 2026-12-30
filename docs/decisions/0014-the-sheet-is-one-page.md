# 0014. The sheet is one page, and part of it comes to the table

- Status: accepted
- Date: 2026-12-30

## Context

The sheets of paper have everything on two sides, and people know where each thing is. On a screen there is the temptation to hide it behind tabs. We drew three: one page with everything, a page with ribbons, and an altarpiece with the character in the middle. The one page was chosen.

## Decision

- **Everything is on one page**, in the order in which it is needed: the numbers that others ask for, the six abilities with their skills, and then the attacks, the spells and the features. In a narrow screen the columns go one under another.
- **Touching a number rolls it.** With «Cambiar», touching it says where it comes from, and lets somebody correct it.
- The slots of the spells are candles. When one is spent it goes out.
- What is left to choose is said in one line, and nobody has to choose it now.
- At the table, the same pieces are in the margin, with only what is needed in a fight, and the medals of whoever is on the map to say whom the blow is for. The DM has there the sheet of whoever plays, a monster or a character.
- To create one there is a question at a time, and the sheet grows next to it. What is half done stays in the browser.
- The pieces are in `shared/hero`, because the page and the table are different features (decision 0001).

## Why

When it is your turn, looking for something is worse than having too much in front of you.

## What it costs

- The page is long for a wizard of level 20. What is needed most is always at the top.

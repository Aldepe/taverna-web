# 0008. The campaign has an index, a page and a margin

- Status: accepted
- Date: 2026-12-29

## Context

Preparing a campaign is writing for hours and jumping from one thing to another: from the scene to the captain, and from her to the ship. Three ways were built with the same story, to try them before choosing.

## Options

| | For | Against |
|---|---|---|
| **An index on one side, the page in the middle and the notes in the margin** | Everything is one click away, and there is room to write | The least striking one, and in a tablet the index has to hide |
| An open book: choosing on the left page and writing on the right one | The most beautiful | The text gets half of the screen |
| A tapestry with a picture for each scene | The whole story at a glance | It gets long, and to write something it has to be opened |

## Decision

- The index is always there: the story with its acts, chapters and scenes, and below it people, places, factions, quests, objects, documents, lore, sessions and notes. In a narrow screen it comes out from the side.
- The notes of the DM go in the margin, in red, next to what they talk about. That is where a reader wrote theirs in a codex. When there is no margin, they go below.
- **The players have the same pages.** Their index only has what they know, and the pages cannot be changed. It is not another part of the application: it is the same one with less in it, because the server sends less.
- Everything is saved while it is written, and the page says so. There is no button for it.
- The front page of a campaign says what comes next: the next session, what is still a draft and the open quests. The people, the invitation and the settings have their own page.
- Ctrl+K searches from anywhere in the campaign.

## Why

The DM will spend more hours here than at the table, and nearly all of them writing. The other two were nicer the first day.

## What it costs

- The state of the story is needed here and at the table, so it is in `core`, which until now only had small things.
- An index of three hundred pages is long. The parts that are not being used can be folded.

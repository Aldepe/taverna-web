# 0021. A campaign in a file is a book that closes

- Status: accepted
- Date: 2026-12-31

## Context

Saving a campaign takes some seconds, and bringing one is a leap of faith: nobody knows what is in a file until it is too late.

## Decision

- To save it, its book goes back to the first page, closes, is tied and is sealed. The pages turn while the server works, so it takes as long as it really takes.
- To bring it, the seal breaks and the book opens. **Then it says what is inside and who comes back, and only then is there a button to bring it.**
- When this Taverna did not save it, it says so before, because the players will not be in it.
- The book is made of HTML with CSS in three dimensions. It does not need the graphics card, so it is there in any device.
- Whoever prefers less movement does not wait for any of it.
- **A file goes with `XMLHttpRequest`.** What the rest of the web uses to ask for things, `fetch`, cannot say how much of a file has already gone, and from another house a campaign takes minutes.
- The browser downloads it as anything else, from an address that only works for that person and for an hour. Two hundred megabytes do not go through the memory of the page.
- The trash is a list, with how many days each thing has left. What comes back flies away, and what goes for good burns.

## Why

It is the only copy that somebody keeps on their own, so it should feel like something worth keeping.

## What it costs

- One more way of sending things, only for these files.

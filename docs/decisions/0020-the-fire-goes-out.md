# 0020. When Taverna closes, the fire goes out

- Status: accepted
- Date: 2026-12-31

## Context

Until now, when the server closed, everybody saw "the connection has been cut", tried their own Wi-Fi, and asked in the chat of the group.

## Decision

- Before it closes there is a ribbon with the seconds that are left. It does not cover the map, because they may be in the middle of something.
- After five seconds without a connection, the page asks the server for anything. **If nobody answers, it is not their connection, and it says so**: the fire of the tavern has gone out.
- If it closed by itself, the fire says that it is being lit again and that nobody has to do anything. After five minutes it says who has to be told.
- When it comes back, the page goes on where it was. If there is another version, it is loaded again by itself, unless somebody is writing. Then it asks.
- The files of each version have different names. If a page asks for one that is not there any more, it is loaded again once.
- What nobody expected in a page is sent to the server, and whoever is there sees a small letter with a code.
- When somebody brings back something big, everybody asks for everything again, which is what already happens after a cut.

## Why

What makes people nervous is not that it stops. It is not knowing whether it is their fault.

## What it costs

- For the first five seconds, both things look the same.

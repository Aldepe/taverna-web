# 0001. Features that do not know each other

- Status: accepted
- Date: 2026-12-28

## Context

The web will have about a dozen parts: campaigns, maps, combat, character sheets, the catalogue and more. If any of them can use any other, in a year nobody will be able to change the combat without breaking the maps.

## Decision

- One folder in `src/app/features` for each part, downloaded when it is opened.
- A feature does not import another one. What two of them need goes to `core` (one for the whole application, such as the API client) or `shared` (pieces to reuse, such as a button). ESLint checks it.
- In each feature, a service talks to the server and keeps the state in signals. The components receive that state and show it.
- No library for the state, such as NgRx.

## Why

It is the same idea as the modules of the server, so finding the code for combat works the same way in both repositories.

Signals already come with Angular and are enough to share state inside a feature. A library adds actions, reducers and effects to write for each change, and that only pays off when many parts change the same data.

## What it costs

The map and the combat will have to share the state of the table in real time. That is the place where services with signals may fall short. If it happens, a library can come in for that feature only, because its state is already behind a service.

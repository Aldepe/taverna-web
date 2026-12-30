# 0015. What is pasted is cut in the browser

- Status: accepted
- Date: 2026-12-30

## Context

A DM copies a subclass from their book, and what they get is a column of cut lines. It has to become features with their levels (decision 0022 of `taverna-api`).

## Options

| | For | Against |
|---|---|---|
| **Read it in the browser, while it is being pasted** | They see at once what has been understood, and correct it | It is written twice, here and in the tool that reads the document |
| Send it to the server and wait | One place | They would find out later |
| A form with a box for each thing | Nothing to understand | Nobody fills it in twice |

## Decision

- `pasted.ts` puts the cut lines together, finds the names, and looks for the level next to them, under them or in the first sentence. It understands the books of 2024 and of 2014, in Spanish and in English.
- What it does not understand stays in the text of the last feature. Nothing is lost.
- Everything can be changed before it is saved, and at the side it is as the players will read it.
- For a spell it also finds what has to be rolled, so it works as the others do.

It was tried with the texts of the open books: it cut well 230 of 232 subclasses, and all of the 395 spells.

## Why

The good part is not that it is always right. It is that somebody can see when it is not.

## What it costs

- A book that is written in another way comes out as one long feature, and has to be cut by hand.

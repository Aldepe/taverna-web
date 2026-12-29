# 0010. Writing looks like reading

- Status: accepted
- Date: 2026-12-29

## Context

The DM writes texts to read aloud, notes and letters. They need some bold, a list now and then, and a way to mention somebody so that a click leads there. The players also write, in their notes.

## Options

| | For | Against |
|---|---|---|
| **An editor where it looks as it will be read** | Nothing to learn | A library: ProseMirror, about 70 kB compressed |
| Writing the marks by hand, `**like this**` | Quick for whoever knows them, and no library | The marks are in the way, and the players would have to learn them |
| Only text | The simplest | A long note is hard to read |

## Decision

- The editor is ProseMirror. It is a set of small parts, and only the ones for these texts are here: bold, italics, one size of heading, lists and mentions. It is downloaded when somebody who can write opens a page, and never by a player who is only reading.
- `@` and some letters mention a page. For the players a mention only leads somewhere if they know that page.
- What is saved is the text with marks (decision 0013 of `taverna-api`), and not the format of the library. A small file turns one into the other, and back.
- **To show a text, the library is not used.** The marks are read into a list of paragraphs and an Angular template writes them. Nothing that somebody has written is ever treated as HTML, so there is nothing to clean.
- What the editor cannot represent is lost when pasting: colours, tables and pictures of another page.

## Why

ProseMirror is what is under most of the editors of this kind, including TipTap, which adds a layer that would not be used here. Building one on top of what the browser offers looks easy, and it is one of the things that go wrong in more different ways.

## What it costs

- It has its own way of keeping its state, outside the signals. It is locked inside one component, which receives a text and gives back another.
- The marks are read in two places, here and in the server, which needs to know who is mentioned. The tests of both use the same examples.

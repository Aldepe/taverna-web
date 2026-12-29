# 0006. The hand goes before the server

- Status: accepted
- Date: 2026-12-29

## Context

A token has to follow the finger without waiting for anybody. But the server decides, and sometimes it says no: the token was in another hand, or the DM has just taken the map away.

## Decision

- The screen shows two things put together: what the server has said, and what this person is doing and has not been answered yet.
- When the answer is yes, the second one disappears because it is already in the first. When it is no, it also disappears, so the token goes back by itself to where it really is, and a message says why.
- Nothing is copied from one to the other. That is why there is no way for them to disagree for ever.
- While the connection is lost, a notice says so and nobody can take a token in the hand. When it comes back, the whole map is asked for again (decision 0008 of `taverna-api`), and what had no answer is sent another time before anything new.
- Undoing is another command: moving the token back, or drawing the line again. The server treats it like any other, with the same rules.
- The state is in a service with signals, as in the rest of the web (0001). The drawing of the map only reads it.

## Why

This is the place where the first decision said that signals could fall short. They have not: there is one writer, the service, and the changes arrive one by one and in order. A library such as NgRx would give a history of actions, and the server already has the truth.

## What it costs

- For a moment somebody can see a token where it is not, until the answer arrives. In the network of a house that is some thousandths of a second.
- Undoing only knows about what this person has done since they opened the map.

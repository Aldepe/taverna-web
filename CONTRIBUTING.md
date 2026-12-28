# How to work in this repository

## Branches

| Branch | Starts from | Goes back to | What it is for |
|---|---|---|---|
| `main` | | | The version you play with |
| `develop` | `main` | | What the next version will contain |
| `feature/name` | `develop` | `develop` | A new capability |
| `bugfix/name` | `develop` | `develop` | A fix that can wait for the next version |
| `release/x.y.z` | `develop` | `main` and `develop` | Getting a version ready |
| `hotfix/x.y.z` | `main` | `main` and `develop` | An urgent fix for the current version |

- Merge with `git merge --no-ff`, so the history shows which commits made up each change.
- Every version that reaches `main` gets a tag: `v0.1.0`, `v0.1.1`...
- Nobody works directly on `main` or `develop`.
- When a change touches both repositories, the branch has the same name in both.

## Commits

Small, in English, one idea each, with the type first: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `security`, `build` or `ci`.

## Decisions

Anything that is expensive to undo is written down in `docs/decisions` before it is built. When a decision changes, a new one replaces it and the old one stays, marked as replaced.

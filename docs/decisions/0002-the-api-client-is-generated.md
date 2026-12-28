# 0002. The API client is generated

- Status: accepted
- Date: 2026-12-28

## Context

The server publishes its contract in OpenAPI (decision 0004 of `taverna-api`). Writing the same types by hand here would be a second version of the truth.

## Decision

`contract/openapi.json` is a copy of the contract, and `ng-openapi-gen` writes the client in `src/app/core/api` after each `npm install`. The contract is in Git and the client is not.

## Why

When a field changes in the server, the web stops compiling in the places that used it, instead of failing in the middle of a session.

`ng-openapi-gen` generates small functions on top of the `HttpClient` of Angular. `openapi-typescript` is more popular, but it does not support TypeScript 6 yet, which Angular 22 needs. The official generator needs Java to build the web.

Without the generated code in Git, a change in the API is one readable diff in the contract.

## What it costs

- After cloning, the editor shows errors until `npm ci` has run.
- The address of the server has to be empty in the configuration. With the default value the requests went to `//api/v1/...`, which the browser understands as another computer called `api`. A test checks the exact address.

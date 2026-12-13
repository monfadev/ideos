# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

Headless behavior journeys for a native app, written in `bun:test`. A journey starts a harness process, then drives the app's real view models and data layer through three commands (`reset` / `ls` / `do`, one JSON per line). There is no emulator UI, no mock and no network; only the API is replaced by JSON fixtures.

The harness lives in the app's own checkout (`APP_ANDROID_ROOT`, `APP_IOS_ROOT` in `.env`), or in `harness/reference/` for the TypeScript example. The protocol it speaks is in `docs/protocol.md`. Read it before changing anything that crosses the boundary.

## Commands

| Command | What it does |
| --- | --- |
| `bun run test` | Builds every configured harness, runs every journey |
| `bun test` | Runs against the last build; enough when only TypeScript changed |
| `bun run cli [feature] [platform]` | Opens a headless process in the terminal: type `reset sample`, `ls`, `do <Action> {json}` |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run pretty` | Prettier over the project |

Run `bun run typecheck` and `bun run pretty` before finishing a change.

## Test conventions

- Test files are `*.test.ts` inside a `test/` subfolder, kebab-case.
- **Go-style table-driven.** A new scenario is a new row in `testCases`, never a new `it`. Each leaf `describe` declares an `interface TestCase`, a `const testCases: TestCase[]`, then `testCases.forEach((tc) => it(tc.name, async () => { ... }))` with one shared body asserting the `want*` fields.
- A journey row has a `setup` (entry screen, session, fixtures) and `steps`. A step without `action` waits for a state; a step with one acts, then waits.
- Step fields: `name`, `action` and `input` (both optional), `wantNode` (the focused screen), `wantState`, `wantWorld`, and `on` for a platform that legitimately differs (with the reason).
- `wantState` and `wantWorld` match partially: listed keys must match, the rest is ignored, arrays need the same length (so `items: []` asserts none).
- Fixture helpers live in `src/<feature>/<feature>-fixtures.ts`, one per API call. A failure followed by a retry is two fixtures for the same call, consumed in order.
- A new row goes next to the rows it resembles, and its `name` is one sentence saying what the person does and finds.
- To learn a screen's state keys and actions, start the process by hand and type `ls`, or read the `last snapshot` of a failed step.
- Run one journey with `bun test -t '<part of its name>'`.
- Import `describe` / `it` / `beforeAll` / `afterAll` from `bun:test` and `assert` from `node:assert`.
- One process per platform per test file: start it in `beforeAll`, `reset` per case, stop it in `afterAll`.

## Rules

- **Never add `sleep` or raise a timeout to make a journey pass.** A state that needs a pause is a finding about the app; report it.
- **A call no fixture answers must fail the step.** Do not loosen that check; script the fixture or fix the code that made the call.
- To prove a request really went out when the visible state would look the same either way, assert `pendingFixtures: []` in `wantWorld`.
- A flaky journey points at the code under test first: an instant fake API exposes races the network hides.
- Formatting is Prettier's (tabs, no semicolons, single quotes, sorted imports). Do not hand-format against it.
- Never commit `.env`.

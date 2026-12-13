# ideos-skeleton

A starting point for **headless behavior journeys** of a native app, written in `bun:test`.

A journey drives the app's real view models and data layer through a tiny CLI that speaks three commands — `reset`, `ls`, `do` — one JSON per line. There is no emulator UI, no mock of your own code and no network: only the API is replaced, by JSON fixtures. The same journey table can drive an Android harness (a JVM process) and an iOS harness (a CLI on the simulator), because both speak one protocol.

```
*.test.ts (bun:test)  →  BehaviorSession: reset / precondition / do  →  one JSON per line on stdin/stdout
                                                                         ├─ reference: harness/reference/<feature>.ts (TypeScript)
                                                                         ├─ android: JVM process (ViewModels + repository)
                                                                         └─ ios: simulator process (view models + repository)
```

The skeleton ships with a **reference harness** written in TypeScript (`harness/reference/`) and an example `todo` feature, so `bun test` is green on a fresh clone, before any app has a harness. Use them to see the protocol working, then point the journeys at your app.

## Quick start

```bash
bun install
```

```bash
bun test
```

```bash
bun run cli
```

The last one opens the example feature by hand: type `reset sample`, `ls`, `do ToggleDone {"id":"t-01"}`, `ls`, then `Ctrl+D`.

## Point it at your app

1. `cp .env.example .env` and set `APP_ANDROID_ROOT` and/or `APP_IOS_ROOT` to your checkouts.
2. In the app, build a harness for one feature that speaks [docs/protocol.md](docs/protocol.md) and writes its launcher where `launcher()` in `src/sdk/platforms.ts` looks:
    - Android: a Gradle task `:feature:<name>:behaviorCliClasspath` that writes `feature/<name>/build/behavior/cli`;
    - iOS: `scripts/behavior-cli.sh <name>` that writes `build/behavior/<name>/cli`.
3. Add the feature to that platform's `features` in `TARGETS` (`src/sdk/platforms.ts`).
4. Write the journeys: copy `src/todo/` as `src/<feature>/` and replace the fixtures and rows (see [docs/adding-a-feature.md](docs/adding-a-feature.md)).

## Commands

| Command | What it does |
| --- | --- |
| `bun run test` | Builds every configured harness, then runs every journey on every configured platform |
| `bun run test:android` / `bun run test:ios` / `bun run test:reference` | The same, narrowed to one platform (`BEHAVIOR_PLATFORM`) |
| `bun test` | Runs against the last build (enough when only TypeScript or a fixture changed) |
| `bun test -t '<part of a name>'` | One journey |
| `bun run cli [feature] [platform]` | Builds and opens a feature's headless process in the terminal (default `todo reference`) |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run pretty` | Formats with Prettier |

## Layout

```
scripts/
├── build.ts             # builds every configured platform's harness
├── harness.ts           # Gradle on Android, behavior-cli.sh on iOS, nothing for reference
└── cli.ts               # a hand session against one feature on one platform
harness/reference/
├── kit.ts               # the protocol in TypeScript: parsing, fake API, answers
└── todo.ts              # the example feature's reference harness
src/
├── sdk/                 # BehaviorSession (spawn, NDJSON, polling), partial matcher, platforms
│   └── test/
└── todo/                # the example feature
    ├── fixtures/        # API responses as JSON, shaped like the feature's DTOs
    ├── todo-fixtures.ts
    └── test/todo-journey.test.ts
docs/
├── protocol.md          # what a harness must answer
└── adding-a-feature.md
```

## Principles

- **Table-driven.** A new scenario is a new row in `testCases`, never a new `it`.
- **No `sleep`.** `precondition` and `do` poll until the expected state holds, or fail naming the fields that missed. A state that needs a pause is a finding about the app.
- **A call no fixture answers fails the step**, even when the screen recovers into an error state.
- **An instant fake API exposes races the network hides.** A flaky journey points at the code under test first.

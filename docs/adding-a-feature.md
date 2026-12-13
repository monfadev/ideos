# Adding a feature

Steps to bring a new feature (say `profile`) under journeys.

## 1. Expose it from the app

Build the harness for `profile` on each platform you want (see [protocol.md](protocol.md)), then list it in `TARGETS` in `src/sdk/platforms.ts`:

```ts
{ platform: 'android', env: 'APP_ANDROID_ROOT', features: ['profile'] },
```

Open it by hand to learn its node names, state keys and actions:

```bash
bun run cli profile android
```

Type `reset sample`, then `ls`.

## 2. Fixtures

Create `src/profile/fixtures/` with the API responses as JSON, shaped like the feature's DTOs. Capture real ones from a staging API where you can.

In `src/profile/profile-fixtures.ts`:

- a `ProfileSetup extends BaseSetup` with the feature's own `reset` fields;
- one helper per API call that returns a `Fixture`, named after the call and documented with its endpoint;
- the error lines the server sends, as constants (`SERVER_ERROR = error500.error`).

## 3. Journeys

Copy `src/todo/test/todo-journey.test.ts` to `src/profile/test/profile-journey.test.ts`, and keep its shape:

- one `interface TestCase` with a `setup` and `steps`; one `testCases` table; one shared `it` body;
- a step without `action` waits for a state; a step with one acts, then waits;
- `wantState` and `wantWorld` match partially: listed keys must match, the rest is ignored, arrays need the same length;
- a check partial matching cannot express goes in the `Expectation`'s `check`;
- where platforms legitimately differ, say so in the step's `on`, with the reason.

Each row's `name` is one sentence saying what the person does and finds. A new row goes next to the rows it resembles.

## 4. Run

```bash
bun run test
```

```bash
bun run typecheck
```

```bash
bun run pretty
```

## Removing the example

Once your first feature runs, you can delete `src/todo/`, `harness/reference/todo.ts`, and `todo` from the `reference` target. Point `src/sdk/test/session.test.ts` at your own feature, or keep the reference harness only for the SDK's tests.

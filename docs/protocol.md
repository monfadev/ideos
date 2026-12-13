# The harness protocol

A harness is a process that holds one feature's real view models and data layer, with only the API replaced by scripted answers. It reads one command per line on stdin and writes one JSON answer per line on stdout. Anything else it prints goes to stderr.

`harness/reference/kit.ts` implements this in TypeScript; an Android (Kotlin) or iOS (Swift) harness does the same.

## Commands

Every command a journey sends is a JSON object with an `id`; the answer carries the same `id`.

### `reset`

```json
{
	"id": 1,
	"cmd": "reset",
	"entry": "TodoList",
	"userId": "u-1",
	"fixtures": [{ "call": "getTodos", "status": 200, "body": { "data": [] } }]
}
```

Throws the current world away and builds a fresh one: fresh view models, fresh storage, a fake API loaded with `fixtures`, the screen named by `entry` focused. Fields other than `entry` and `fixtures` are the feature's own (the signed-in user, stored flags, a clock…).

Answer: `{"id":1,"ok":true}`, or `{"id":1,"ok":false,"error":"…"}`.

### `ls`

```json
{ "id": 2, "cmd": "ls" }
```

Answer: the focused screen and the world, right now.

```json
{
	"id": 2,
	"ok": true,
	"node": {
		"name": "TodoList",
		"state": { "isLoading": false, "error": null, "items": [] },
		"actions": [
			{ "title": "Refresh" },
			{ "title": "OpenTodo", "input": "{id: String}" }
		]
	},
	"world": {
		"stack": ["TodoList"],
		"unscriptedCalls": [],
		"pendingFixtures": []
	}
}
```

- `node.name`: the focused screen.
- `node.state`: what the person sees, as plain JSON (the view model's UI state, flattened to what matters).
- `node.actions`: what the person can do here; `input` describes the action's JSON input, if any.
- `world`: facts outside the screen. Two are required:

    - `unscriptedCalls`: every API call no fixture answered. Any entry fails the journey step.
    - `pendingFixtures`: the `call` of every fixture not used yet. `pendingFixtures: []` proves a request really went out.

    Add the feature's own facts beside them (the navigation stack, a badge count, analytics events, stored values).

Before any `reset`: `{"id":2,"ok":false,"error":"No session yet, send reset first"}`.

### `do`

```json
{ "id": 3, "cmd": "do", "action": "OpenTodo", "input": { "id": "t-01" } }
```

Runs one action on the focused screen, like a tap, and answers with the same shape as `ls`. The work is usually asynchronous, so the answer may still show the old state; the journey polls `ls` until the expected state holds.

An action the screen does not have is refused with the ones it does:

```json
{
	"id": 3,
	"ok": false,
	"error": "'TodoList' has no action 'Fly'",
	"actions": [
		{ "title": "Refresh" },
		{ "title": "OpenTodo", "input": "{id: String}" }
	]
}
```

## Fixtures

```json
{
	"call": "getTodo/t-01",
	"status": 200,
	"body": { "data": { "id": "t-01" } },
	"delayMs": 300
}
```

- `call`: a key the harness derives from the request — the API method's name plus whatever argument tells two calls apart (`getTodos`, `getTodo/<id>`, `updateTodo/<id>?done=true`). Document the keys per feature.
- `status`: the HTTP status (default 200). `body`: the response body, shaped like the real DTO.
- `delayMs` (optional): how long the answer takes once the request is out, to hold it on the wire while the journey acts.
- Each fixture answers one call, in order: a failure then a retry is two fixtures for the same call.
- A call with no fixture is recorded in `unscriptedCalls` and fails like a dropped network.

## Hand use

For a person at a terminal the harness also accepts plain lines, answered without an `id`:

| Line | Meaning |
| --- | --- |
| `reset sample` | Loads the feature's bundled sample scenario |
| `reset <file>` | Loads a scenario from a JSON file (the `reset` fields without `cmd`) |
| `ls` | As above |
| `do <Action> {json}` | As above; the JSON input is optional |

## Building it into an app

- **Android:** put the harness in the feature module's test sources (e.g. `feature/<name>/src/test/.../behavior/`) with a `main`. A Gradle task `behaviorCliClasspath` compiles it, writes the test runtime classpath as a `java` argfile, and writes an executable `build/behavior/cli` that starts `java @cli.args <MainClass>`. Replace the API (Retrofit service, Ktor client…) with a fake that reads the fixtures; keep the real repository, view models and local storage (in a temp directory).
- **iOS:** build a command-line target that links the feature's module, for the simulator, from `scripts/behavior-cli.sh <name>`; write `build/behavior/<name>/cli` that runs it with `xcrun simctl spawn booted …`. Replace the API client the same way.

Keep node names, state keys, actions, fixture call keys and world facts identical across platforms, so one journey table drives both.

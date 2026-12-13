import { readFileSync } from 'node:fs'

/**
 * The CLI side of the protocol, in TypeScript: what a harness inside an app
 * (Kotlin on Android, Swift on iOS) does too. It reads one command per line on
 * stdin and writes one JSON answer per line on stdout. See docs/protocol.md.
 *
 * A feature hands `serve` a `createWorld` that builds a fresh world from a
 * `reset` setup; the kit owns parsing, the fake API and the answers.
 */

export interface Fixture {
	call: string
	status?: number
	body: unknown
	delayMs?: number
}

export interface Setup {
	entry?: string
	fixtures?: Fixture[]
	[field: string]: unknown
}

export interface ApiAnswer {
	/** 0 when no fixture answered: the call never reached a server. */
	status: number
	body: unknown
}

/** The only thing replaced: every API call is answered by the next fixture whose `call` matches. */
export class FakeApi {
	readonly unscriptedCalls: string[] = []

	constructor(private readonly fixtures: Fixture[]) {}

	async call(call: string): Promise<ApiAnswer> {
		const index = this.fixtures.findIndex((f) => f.call === call)
		if (index < 0) {
			this.unscriptedCalls.push(call)
			await wait(0)
			return { status: 0, body: null }
		}
		const [fixture] = this.fixtures.splice(index, 1)
		// Even an instant answer arrives later, as it would from a network.
		await wait(fixture.delayMs ?? 0)
		return { status: fixture.status ?? 200, body: fixture.body }
	}

	get pendingFixtures(): string[] {
		return this.fixtures.map((f) => f.call)
	}
}

export interface Action {
	/** How the input reads, for `ls` and refusals, e.g. `{id: String}`. */
	input?: string
	run(input: Record<string, unknown>): void
}

/** The focused screen. */
export interface Node {
	name: string
	state: Record<string, unknown>
	actions: Record<string, Action>
}

export interface World {
	focused(): Node
	/** Facts outside the screen a journey checks, besides the API's. */
	facts(): Record<string, unknown>
}

export interface Feature {
	/** What `reset sample` loads. */
	sample: Setup
	createWorld(setup: Setup, api: FakeApi): World
}

type Command =
	| ({ cmd: 'reset' } & Setup)
	| { cmd: 'ls' }
	| { cmd: 'do'; action: string; input?: Record<string, unknown> }

export async function serve(feature: Feature): Promise<void> {
	let current: { world: World; api: FakeApi } | undefined

	const snapshot = () => {
		const node = current!.world.focused()
		return {
			node: {
				name: node.name,
				state: node.state,
				actions: listActions(node),
			},
			world: {
				...current!.world.facts(),
				unscriptedCalls: [...current!.api.unscriptedCalls],
				pendingFixtures: current!.api.pendingFixtures,
			},
		}
	}

	const answer = (command: Command): Record<string, unknown> => {
		if (command.cmd === 'reset') {
			const { cmd: _, ...setup } = command
			const api = new FakeApi([...(setup.fixtures ?? [])])
			current = { world: feature.createWorld(setup, api), api }
			return { ok: true }
		}
		if (current === undefined) {
			return { ok: false, error: 'No session yet, send reset first' }
		}
		if (command.cmd === 'ls') {
			return { ok: true, ...snapshot() }
		}
		if (command.cmd === 'do') {
			const node = current.world.focused()
			const action = node.actions[command.action]
			if (action === undefined) {
				return {
					ok: false,
					error: `'${node.name}' has no action '${command.action}'`,
					actions: listActions(node),
				}
			}
			action.run(command.input ?? {})
			return { ok: true, ...snapshot() }
		}
		return {
			ok: false,
			error: `Unknown command ${JSON.stringify(command)}`,
		}
	}

	for await (const line of console) {
		const text = line.trim()
		if (text === '') continue
		let id: unknown
		let reply: Record<string, unknown>
		try {
			const command = parse(text, feature)
			id = (command as { id?: unknown }).id
			reply = answer(command)
		} catch (error) {
			reply = {
				ok: false,
				error: `Malformed command: ${(error as Error).message}`,
			}
		}
		process.stdout.write(
			`${JSON.stringify(id === undefined ? reply : { id, ...reply })}\n`
		)
	}
}

/** A JSON line, or the hand-typed forms `ls`, `reset sample|<file>`, `do <Action> {json}`. */
function parse(text: string, feature: Feature): Command {
	if (text.startsWith('{')) return JSON.parse(text) as Command
	const [word, ...rest] = text.split(' ')
	const argument = rest.join(' ').trim()
	switch (word) {
		case 'ls':
			return { cmd: 'ls' }
		case 'reset':
			if (argument === '') return { cmd: 'reset', fixtures: [] }
			if (argument === 'sample')
				return { cmd: 'reset', ...feature.sample }
			return {
				cmd: 'reset',
				...(JSON.parse(readFileSync(argument, 'utf8')) as Setup),
			}
		case 'do': {
			const [action, ...json] = argument.split(' ')
			const input = json.join(' ').trim()
			return {
				cmd: 'do',
				action,
				input: input === '' ? undefined : JSON.parse(input),
			}
		}
		default:
			throw new Error(`unknown command "${word}"`)
	}
}

function listActions(node: Node) {
	return Object.entries(node.actions).map(([title, action]) =>
		action.input === undefined ? { title } : { title, input: action.input }
	)
}

function wait(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

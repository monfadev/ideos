import { existsSync } from 'node:fs'

import { matches, mismatches } from './match'
import { Platform, launcher } from './platforms'

/** One thing the focused screen accepts, as the CLI lists it. */
export interface NodeAction {
	title: string
	input?: string
}

/** The focused screen: what the person sees and what they can do. */
export interface NodeSnapshot {
	name: string
	state: Record<string, unknown>
	actions: NodeAction[]
}

/** Facts outside the focused screen that a journey still has to check. */
export interface World {
	unscriptedCalls: string[]
	pendingFixtures: string[]
	[fact: string]: unknown
}

/** One `ls` answer. */
export interface Snapshot {
	node: NodeSnapshot
	world: World
}

/** One scripted API answer, consumed by the first call that matches it. */
export interface Fixture {
	call: string
	status?: number
	body: unknown
	/** How long the answer takes once the request is out, to hold it on the wire while the journey acts. */
	delayMs?: number
}

/** What every feature's `reset` takes: the screen to open and the scripted answers. */
export interface BaseSetup {
	entry?: string
	fixtures: Fixture[]
}

/** What a step expects to become true, matched partially. */
export interface Expectation {
	node?: string
	state?: Record<string, unknown>
	world?: Record<string, unknown>
	/** A check partial matching cannot express; it returns what is still wrong, or nothing. */
	check?: (snapshot: Snapshot) => string[]
}

interface Answer {
	ok: boolean
	id?: number
	error?: string
	actions?: NodeAction[]
	node?: NodeSnapshot
	world?: World
}

type Child = Bun.Subprocess<'pipe', 'pipe', 'inherit'>
/** The one thing the session needs from the process's stdout. */
interface StdoutReader {
	read(): Promise<{ value?: Uint8Array; done: boolean }>
}

const DEFAULT_TIMEOUT_MS = 2000

/**
 * A headless feature process and the journey vocabulary on top of it:
 * `reset` to start a scenario, `precondition` to wait for a state, `do` to act
 * and wait for the outcome. Polling lives here; the process only answers
 * `reset`, `ls` and `do` (see docs/protocol.md).
 */
export class BehaviorSession {
	private buffer = ''
	private nextId = 1
	private readonly decoder = new TextDecoder()

	private constructor(
		private readonly process: Child,
		private readonly reader: StdoutReader,
		private readonly timeoutMs: number
	) {}

	/** Starts the headless process of `feature` on `platform` through the launcher its build wrote. */
	static start(
		feature: string,
		platform: Platform = 'reference',
		timeoutMs: number = DEFAULT_TIMEOUT_MS
	): BehaviorSession {
		const command = launcher(feature, platform)
		const program = command[command.length - 1]
		if (!existsSync(program)) {
			throw new Error(
				`No ${program}. Run "bun run build" (or "bun run test") first.`
			)
		}

		const process = Bun.spawn(command, {
			stdin: 'pipe',
			stdout: 'pipe',
			stderr: 'inherit',
		})
		return new BehaviorSession(
			process,
			process.stdout.getReader(),
			timeoutMs
		)
	}

	/** Throws the current world away and builds a fresh one. */
	async reset<Setup extends BaseSetup>(setup: Setup): Promise<void> {
		const answer = await this.send({ cmd: 'reset', ...setup })
		if (!answer.ok) {
			throw new Error(`reset failed: ${answer.error}`)
		}
	}

	/** The focused screen and the world, right now. */
	async ls(): Promise<Snapshot> {
		return this.snapshot(await this.send({ cmd: 'ls' }), 'ls')
	}

	/** Waits until the focused screen matches `want`, without acting. */
	async precondition(want: Expectation): Promise<Snapshot> {
		return this.until('precondition', want)
	}

	/** Runs `action` on the focused screen, then waits until `want` holds. */
	async do(
		action: string,
		input: Record<string, unknown> | undefined,
		want: Expectation
	): Promise<Snapshot> {
		const answer = await this.send({ cmd: 'do', action, input })
		this.snapshot(answer, `do ${action}`)
		return this.until(`do ${action}`, want)
	}

	/** Ends the process. */
	async stop(): Promise<void> {
		this.process.stdin.end()
		await this.process.exited
	}

	private async until(step: string, want: Expectation): Promise<Snapshot> {
		const deadline = performance.now() + this.timeoutMs
		let last = await this.ls()
		while (!satisfies(last, want)) {
			if (performance.now() > deadline) {
				throw new Error(
					[
						`${step} did not reach the expected state in ${this.timeoutMs} ms`,
						...describeMiss(last, want),
						`last snapshot: ${JSON.stringify(last)}`,
					].join('\n')
				)
			}
			last = await this.ls()
		}
		return last
	}

	/** Unwraps an answer, failing on a refusal and on any call no fixture answered. */
	private snapshot(answer: Answer, step: string): Snapshot {
		if (!answer.ok || !answer.node || !answer.world) {
			const available = answer.actions
				? ` (available: ${answer.actions.map((action) => action.title).join(', ')})`
				: ''
			throw new Error(`${step} was refused: ${answer.error}${available}`)
		}
		if (answer.world.unscriptedCalls.length > 0) {
			throw new Error(
				`${step} reached the network without a fixture: ${answer.world.unscriptedCalls.join(', ')}`
			)
		}
		return { node: answer.node, world: answer.world }
	}

	private async send(command: object): Promise<Answer> {
		const id = this.nextId++
		this.process.stdin.write(`${JSON.stringify({ id, ...command })}\n`)
		await this.process.stdin.flush()

		const answer = JSON.parse(await this.readLine()) as Answer
		if (answer.id !== id) {
			throw new Error(
				`Answer ${answer.id} does not belong to command ${id}`
			)
		}
		return answer
	}

	private async readLine(): Promise<string> {
		while (true) {
			const end = this.buffer.indexOf('\n')
			if (end >= 0) {
				const line = this.buffer.slice(0, end)
				this.buffer = this.buffer.slice(end + 1)
				return line
			}

			const { value, done } = await this.reader.read()
			if (done) {
				throw new Error('The headless process exited before answering')
			}
			this.buffer += this.decoder.decode(value, { stream: true })
		}
	}
}

function satisfies(snapshot: Snapshot, want: Expectation): boolean {
	return (
		(want.node === undefined || snapshot.node.name === want.node) &&
		matches(snapshot.node.state, want.state ?? {}) &&
		matches(snapshot.world, want.world ?? {}) &&
		(want.check?.(snapshot) ?? []).length === 0
	)
}

function describeMiss(snapshot: Snapshot, want: Expectation): string[] {
	const node =
		want.node !== undefined && snapshot.node.name !== want.node
			? [`node: want "${want.node}", got "${snapshot.node.name}"`]
			: []
	return [
		...node,
		...mismatches(snapshot.node.state, want.state ?? {}, 'state'),
		...mismatches(snapshot.world, want.world ?? {}, 'world'),
		...(want.check?.(snapshot) ?? []),
	]
}

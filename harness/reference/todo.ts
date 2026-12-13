import { Action, ApiAnswer, FakeApi, Node, Setup, World, serve } from './kit'

/**
 * The example feature's reference harness: a to-do list and its detail page.
 * It stands in for the view models of a real app, so the example journeys and
 * the SDK's own tests run with no app at all. Replace it with your app's
 * harness (or keep it as a picture of the protocol).
 *
 * Calls: `getTodos`, `getTodo/<id>`, `updateTodo/<id>?done=<true|false>`.
 * Bodies: `{data: Todo[]}` / `{data: Todo}`, or `{error: string}` on failure.
 */

interface Todo {
	id: string
	title: string
	done: boolean
}

interface TodoSetup extends Setup {
	/** The signed-in user; `null` starts without a session. */
	userId?: string | null
}

const SIGNED_OUT = 'Please sign in again.'

class TodoWorld implements World {
	/** Screens from the bottom: `TodoList`, `TodoDetail:<id>`. */
	private readonly stack: string[]
	private list = {
		isLoading: false,
		error: null as string | null,
		items: [] as Todo[],
	}
	private detail = {
		isLoading: false,
		error: null as string | null,
		todo: null as Todo | null,
	}
	private readonly updatingIds = new Set<string>()

	constructor(
		private readonly setup: TodoSetup,
		private readonly api: FakeApi
	) {
		this.stack = [setup.entry ?? 'TodoList']
		this.load()
	}

	focused(): Node {
		const top = this.stack[this.stack.length - 1]
		const back: Record<string, Action> =
			this.stack.length > 1
				? { goBack: { run: () => this.goBack() } }
				: {}
		if (top.startsWith('TodoDetail:')) {
			return {
				name: 'TodoDetail',
				state: { ...this.detail },
				actions: {
					Refresh: { run: () => this.loadDetail() },
					...back,
				},
			}
		}
		const items = this.list.items.map((item) => ({
			...item,
			isUpdating: this.updatingIds.has(item.id),
		}))
		return {
			name: 'TodoList',
			state: {
				isLoading: this.list.isLoading,
				error: this.list.error,
				isEmpty:
					!this.list.isLoading &&
					this.list.error === null &&
					items.length === 0,
				doneCount: items.filter((item) => item.done).length,
				items,
			},
			actions: {
				Refresh: { run: () => this.loadList() },
				ToggleDone: {
					input: '{id: String}',
					run: (input) => this.toggle(String(input.id)),
				},
				OpenTodo: {
					input: '{id: String}',
					run: (input) => this.open(String(input.id)),
				},
				...back,
			},
		}
	}

	facts(): Record<string, unknown> {
		return { stack: this.stack.map((screen) => screen.split(':')[0]) }
	}

	private load() {
		const top = this.stack[this.stack.length - 1]
		if (top.startsWith('TodoDetail:')) this.loadDetail()
		else this.loadList()
	}

	private signedIn(): boolean {
		return this.setup.userId !== null
	}

	private async loadList() {
		if (!this.signedIn()) {
			this.list = { ...this.list, isLoading: false, error: SIGNED_OUT }
			return
		}
		this.list = { ...this.list, isLoading: true, error: null }
		const answer = await this.api.call('getTodos')
		this.list = ok(answer)
			? {
					isLoading: false,
					error: null,
					items: (answer.body as { data: Todo[] }).data,
				}
			: {
					...this.list,
					isLoading: false,
					error: errorLine(answer, 'Failed to load your to-dos'),
				}
	}

	private async loadDetail() {
		const id = this.stack[this.stack.length - 1].split(':')[1]
		if (!this.signedIn()) {
			this.detail = { isLoading: false, error: SIGNED_OUT, todo: null }
			return
		}
		this.detail = { ...this.detail, isLoading: true, error: null }
		const answer = await this.api.call(`getTodo/${id}`)
		this.detail = ok(answer)
			? {
					isLoading: false,
					error: null,
					todo: (answer.body as { data: Todo }).data,
				}
			: {
					...this.detail,
					isLoading: false,
					error: errorLine(answer, 'Failed to load the to-do'),
				}
	}

	private async toggle(id: string) {
		const item = this.list.items.find((candidate) => candidate.id === id)
		if (item === undefined || this.updatingIds.has(id)) return
		this.updatingIds.add(id)
		const answer = await this.api.call(
			`updateTodo/${id}?done=${!item.done}`
		)
		this.updatingIds.delete(id)
		if (ok(answer)) {
			const updated = (answer.body as { data: Todo }).data
			this.list = {
				...this.list,
				error: null,
				items: this.list.items.map((candidate) =>
					candidate.id === id ? updated : candidate
				),
			}
		} else {
			this.list = {
				...this.list,
				error: errorLine(answer, 'Failed to update the to-do'),
			}
		}
	}

	private open(id: string) {
		this.stack.push(`TodoDetail:${id}`)
		this.detail = { isLoading: false, error: null, todo: null }
		this.loadDetail()
	}

	private goBack() {
		this.stack.pop()
	}
}

function ok(answer: ApiAnswer): boolean {
	return answer.status >= 200 && answer.status < 300
}

/** The server's own line when its body carries one, else the feature's fallback. */
function errorLine(answer: ApiAnswer, fallback: string): string {
	const body = answer.body as { error?: unknown } | null
	return typeof body?.error === 'string' ? body.error : fallback
}

await serve({
	sample: {
		entry: 'TodoList',
		userId: 'u-1',
		fixtures: [
			{
				call: 'getTodos',
				body: {
					data: [
						{ id: 't-01', title: 'Buy milk', done: false },
						{ id: 't-02', title: 'Write the report', done: true },
					],
				},
			},
			{
				call: 'getTodo/t-01',
				body: { data: { id: 't-01', title: 'Buy milk', done: false } },
			},
		],
	},
	createWorld: (setup, api) => new TodoWorld(setup as TodoSetup, api),
})

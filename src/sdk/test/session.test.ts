import { describe, it } from 'bun:test'
import assert from 'node:assert'

import { TodoSetup, USER_ID, list, todos } from '../../todo/todo-fixtures'
import { BehaviorSession } from '../session'

const SHORT_TIMEOUT_MS = 1000

describe('BehaviorSession', () => {
	describe('a step that cannot hold fails with a readable reason', () => {
		interface TestCase {
			name: string
			/** Left out, the case runs before any reset. */
			setup?: TodoSetup
			run: (session: BehaviorSession) => Promise<unknown>
			wantError: RegExp
		}

		const loaded: TodoSetup = {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [todos(list)],
		}

		const testCases: TestCase[] = [
			{
				name: 'ls before any reset is refused',
				run: (session) => session.ls(),
				wantError: /ls was refused: No session yet, send reset first/,
			},
			{
				name: 'an action the screen does not have is refused with the ones it does',
				setup: loaded,
				run: (session) => session.do('Fly', undefined, {}),
				wantError:
					/'TodoList' has no action 'Fly' \(available: Refresh, ToggleDone, OpenTodo\)/,
			},
			{
				name: 'a call no fixture answers fails the step even though the screen recovers into an error',
				setup: { entry: 'TodoList', userId: USER_ID, fixtures: [] },
				run: (session) =>
					session.precondition({ state: { isLoading: false } }),
				wantError: /reached the network without a fixture: getTodos/,
			},
			{
				name: 'a state that never arrives names the field that missed',
				setup: loaded,
				run: (session) =>
					session.precondition({
						node: 'TodoList',
						state: { doneCount: 99 },
					}),
				wantError: /state\.doneCount: want 99, got \d/,
			},
		]

		testCases.forEach((tc) =>
			it(tc.name, async () => {
				const session = BehaviorSession.start(
					'todo',
					'reference',
					SHORT_TIMEOUT_MS
				)
				try {
					if (tc.setup) {
						await session.reset(tc.setup)
					}

					await assert.rejects(() => tc.run(session), tc.wantError)
				} finally {
					await session.stop()
				}
			})
		)
	})
})

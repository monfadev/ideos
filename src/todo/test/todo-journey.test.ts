import { afterAll, beforeAll, describe, it } from 'bun:test'
import assert from 'node:assert'

import { PLATFORMS, Platform, configuredPlatforms } from '../../sdk/platforms'
import { BehaviorSession, Expectation } from '../../sdk/session'
import {
	NOT_FOUND_ERROR,
	SERVER_ERROR,
	TodoSetup,
	USER_ID,
	detailT01,
	error404NotFound,
	error500,
	list,
	listEmpty,
	todo,
	todos,
	update,
	updatedT01Done,
} from '../todo-fixtures'

/**
 * The example feature's journeys, one table for every platform whose harness
 * exposes `todo` (`TARGETS` in src/sdk/platforms.ts). A platform without one is
 * skipped.
 *
 * Where two platforms legitimately differ, a step says so in `on`, with the
 * reason beside it — never by loosening the shared expectation.
 */

interface Step {
	name: string
	/** Left out, the step only waits for the state. */
	action?: string
	input?: Record<string, unknown>
	wantNode: string
	wantState?: Record<string, unknown>
	wantWorld?: Record<string, unknown>
	/** What one platform sees instead, field by field. Only where the apps legitimately differ; say why. */
	on?: Partial<Record<Platform, Partial<Expected>>>
}

type Expected = Pick<Step, 'wantNode' | 'wantState' | 'wantWorld'>

interface TestCase {
	name: string
	setup: TodoSetup
	steps: Step[]
}

const loadedList: Step = {
	name: 'the list shows',
	wantNode: 'TodoList',
	wantState: {
		isLoading: false,
		error: null,
		isEmpty: false,
		doneCount: 1,
		items: [
			{ id: 't-01', done: false },
			{ id: 't-02', done: true },
			{ id: 't-03', done: false },
		],
	},
}

const testCases: TestCase[] = [
	{
		name: 'the user ticks a to-do, opens it and comes back to find it still done',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [
				todos(list),
				update('t-01', true, updatedT01Done),
				todo('t-01', updatedT01Done),
			],
		},
		steps: [
			loadedList,
			{
				name: 'the tick is saved and counted',
				action: 'ToggleDone',
				input: { id: 't-01' },
				wantNode: 'TodoList',
				wantState: {
					doneCount: 2,
					items: [
						{ id: 't-01', done: true, isUpdating: false },
						{ id: 't-02' },
						{ id: 't-03' },
					],
				},
			},
			{
				name: 'its page opens as done',
				action: 'OpenTodo',
				input: { id: 't-01' },
				wantNode: 'TodoDetail',
				wantState: {
					isLoading: false,
					error: null,
					todo: { id: 't-01', title: 'Buy milk', done: true },
				},
				wantWorld: {
					stack: ['TodoList', 'TodoDetail'],
					pendingFixtures: [],
				},
			},
			{
				name: 'back on the list it is still done',
				action: 'goBack',
				wantNode: 'TodoList',
				wantState: { doneCount: 2 },
				wantWorld: { stack: ['TodoList'] },
			},
		],
	},
	{
		name: 'a user with no to-dos sees the empty state',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [todos(listEmpty)],
		},
		steps: [
			{
				name: 'the list is empty',
				wantNode: 'TodoList',
				wantState: {
					isLoading: false,
					error: null,
					isEmpty: true,
					items: [],
				},
			},
		],
	},
	{
		name: 'a failed first load shows the server line and a retry recovers',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [todos(error500, 500), todos(list)],
		},
		steps: [
			{
				name: 'the error takes the screen',
				wantNode: 'TodoList',
				wantState: {
					isLoading: false,
					error: SERVER_ERROR,
					isEmpty: false,
					items: [],
				},
			},
			{
				...loadedList,
				name: 'the retry loads the list',
				action: 'Refresh',
			},
		],
	},
	{
		name: 'an error with no JSON body falls back to the feature line',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [todos('<html>Bad Gateway</html>', 502)],
		},
		steps: [
			{
				name: 'the feature fallback shows',
				wantNode: 'TodoList',
				wantState: {
					isLoading: false,
					error: 'Failed to load your to-dos',
				},
			},
		],
	},
	{
		name: 'a failed tick keeps the to-do as it was and says why',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [todos(list), update('t-01', true, error500, 500)],
		},
		steps: [
			loadedList,
			{
				name: 'the item is unchanged and the error is set',
				action: 'ToggleDone',
				input: { id: 't-01' },
				wantNode: 'TodoList',
				wantState: {
					error: SERVER_ERROR,
					doneCount: 1,
					items: [
						{ id: 't-01', done: false, isUpdating: false },
						{ id: 't-02' },
						{ id: 't-03' },
					],
				},
				wantWorld: { pendingFixtures: [] },
			},
		],
	},
	{
		name: 'a tick still on the wire shows the item updating until the server answers',
		setup: {
			entry: 'TodoList',
			userId: USER_ID,
			fixtures: [
				todos(list),
				update('t-01', true, updatedT01Done, 200, 300),
			],
		},
		steps: [
			loadedList,
			{
				name: 'the item is updating',
				action: 'ToggleDone',
				input: { id: 't-01' },
				wantNode: 'TodoList',
				wantState: {
					items: [
						{ id: 't-01', done: false, isUpdating: true },
						{ id: 't-02' },
						{ id: 't-03' },
					],
				},
			},
			{
				name: 'the answer lands and the item is done',
				wantNode: 'TodoList',
				wantState: {
					doneCount: 2,
					items: [
						{ id: 't-01', done: true, isUpdating: false },
						{ id: 't-02' },
						{ id: 't-03' },
					],
				},
				wantWorld: { pendingFixtures: [] },
			},
		],
	},
	{
		name: 'without a session the list asks the user to sign in again and calls nothing',
		setup: { entry: 'TodoList', userId: null, fixtures: [] },
		steps: [
			{
				name: 'the session error shows',
				wantNode: 'TodoList',
				wantState: {
					isLoading: false,
					error: 'Please sign in again.',
					items: [],
				},
			},
		],
	},
	{
		name: 'a deep link opens the to-do on its own page',
		setup: {
			entry: 'TodoDetail:t-01',
			userId: USER_ID,
			fixtures: [todo('t-01', detailT01)],
		},
		steps: [
			{
				name: 'the page shows the to-do, with no way back',
				wantNode: 'TodoDetail',
				wantState: {
					isLoading: false,
					error: null,
					todo: { id: 't-01', title: 'Buy milk', done: false },
				},
				wantWorld: { stack: ['TodoDetail'], pendingFixtures: [] },
			},
		],
	},
	{
		name: 'a deep link to a to-do the server no longer has shows its not-found line',
		setup: {
			entry: 'TodoDetail:t-99',
			userId: USER_ID,
			fixtures: [todo('t-99', error404NotFound, 404)],
		},
		steps: [
			{
				name: 'the not-found line takes the page',
				wantNode: 'TodoDetail',
				wantState: {
					isLoading: false,
					error: NOT_FOUND_ERROR,
					todo: null,
				},
				wantWorld: { pendingFixtures: [] },
			},
		],
	},
]

const RUN_ON = configuredPlatforms('todo')

PLATFORMS.forEach((platform) =>
	describe.skipIf(!RUN_ON.includes(platform))(
		`Todo journeys (${platform})`,
		() => {
			let session: BehaviorSession

			beforeAll(() => {
				session = BehaviorSession.start('todo', platform)
			})

			afterAll(async () => {
				await session.stop()
			})

			testCases.forEach((tc) =>
				it(tc.name, async () => {
					await session.reset(tc.setup)

					for (const step of tc.steps) {
						const want = expectation(step, platform)
						try {
							if (step.action) {
								await session.do(step.action, step.input, want)
							} else {
								await session.precondition(want)
							}
						} catch (error) {
							assert.fail(
								`step "${step.name}"\n${(error as Error).message}`
							)
						}
					}
				})
			)
		}
	)
)

function expectation(step: Step, platform: Platform): Expectation {
	const want: Expected = { ...step, ...step.on?.[platform] }
	return {
		node: want.wantNode,
		state: want.wantState,
		world: want.wantWorld,
	}
}

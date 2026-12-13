import { describe, it } from 'bun:test'
import assert from 'node:assert'

import { Platform, configuredPlatforms, launcher } from '../platforms'

const ANDROID = '/src/app-android'
const IOS = '/src/app-ios'

describe('platforms', () => {
	describe('a feature runs on every configured platform whose harness has it', () => {
		interface TestCase {
			name: string
			feature: string
			env: Record<string, string | undefined>
			want: Platform[]
		}

		const testCases: TestCase[] = [
			{
				name: 'the example runs on the reference harness with no root set',
				feature: 'todo',
				env: {},
				want: ['reference'],
			},
			{
				name: 'and a root set does not add a platform whose harness lacks the feature',
				feature: 'todo',
				env: { APP_ANDROID_ROOT: ANDROID, APP_IOS_ROOT: IOS },
				want: ['reference'],
			},
			{
				name: 'BEHAVIOR_PLATFORM narrows the run to one platform',
				feature: 'todo',
				env: {
					BEHAVIOR_PLATFORM: 'android',
					APP_ANDROID_ROOT: ANDROID,
				},
				want: [],
			},
			{
				name: 'a feature no harness has runs nowhere',
				feature: 'unknown',
				env: { APP_ANDROID_ROOT: ANDROID },
				want: [],
			},
		]

		testCases.forEach((tc) =>
			it(tc.name, () => {
				assert.deepStrictEqual(
					configuredPlatforms(tc.feature, tc.env),
					tc.want
				)
			})
		)
	})

	it('a BEHAVIOR_PLATFORM that is not one is refused', () => {
		assert.throws(
			() => configuredPlatforms('todo', { BEHAVIOR_PLATFORM: 'web' }),
			/BEHAVIOR_PLATFORM is "web"/
		)
	})

	describe('launchers are where each build writes them', () => {
		interface TestCase {
			platform: Platform
			want: string
		}

		const env = { APP_ANDROID_ROOT: ANDROID, APP_IOS_ROOT: IOS }
		const testCases: TestCase[] = [
			{
				platform: 'android',
				want: `${ANDROID}/feature/todo/build/behavior/cli`,
			},
			{ platform: 'ios', want: `${IOS}/build/behavior/todo/cli` },
			{ platform: 'reference', want: '/harness/reference/todo.ts' },
		]

		testCases.forEach((tc) =>
			it(tc.platform, () => {
				const command = launcher('todo', tc.platform, env)
				assert.ok(
					command[command.length - 1].endsWith(tc.want),
					`${command.join(' ')} does not end with ${tc.want}`
				)
			})
		)
	})
})

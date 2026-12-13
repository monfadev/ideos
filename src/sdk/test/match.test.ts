import { describe, it } from 'bun:test'
import assert from 'node:assert'

import { matches, mismatches } from '../match'

describe('matches', () => {
	interface TestCase {
		name: string
		actual: unknown
		want: unknown
		wantMatch: boolean
		wantMismatches: string[]
	}

	const testCases: TestCase[] = [
		{
			name: 'extra keys in the actual object are ignored',
			actual: { isLoading: false, doneCount: 3 },
			want: { doneCount: 3 },
			wantMatch: true,
			wantMismatches: [],
		},
		{
			name: 'a different scalar is named by its path',
			actual: { todo: { id: 't-01', done: false } },
			want: { todo: { done: true } },
			wantMatch: false,
			wantMismatches: ['todo.done: want true, got false'],
		},
		{
			name: 'null is matched as a value, not as a missing key',
			actual: { error: null },
			want: { error: null },
			wantMatch: true,
			wantMismatches: [],
		},
		{
			name: 'an array must have the same length',
			actual: { doneIds: ['t-01', 't-02'] },
			want: { doneIds: ['t-01'] },
			wantMatch: false,
			wantMismatches: ['doneIds.length: want 1, got 2'],
		},
		{
			name: 'array elements are matched partially',
			actual: { rows: [{ id: 't-01', done: true }] },
			want: { rows: [{ id: 't-01' }] },
			wantMatch: true,
			wantMismatches: [],
		},
		{
			name: 'a missing key does not match',
			actual: {},
			want: { doneCount: 0 },
			wantMatch: false,
			wantMismatches: ['doneCount: want 0, got undefined'],
		},
	]

	testCases.forEach((tc) =>
		it(tc.name, () => {
			assert.strictEqual(matches(tc.actual, tc.want), tc.wantMatch)
			assert.deepStrictEqual(
				mismatches(tc.actual, tc.want),
				tc.wantMismatches
			)
		})
	)
})

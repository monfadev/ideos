/**
 * Partial deep match: every key in `want` must match `actual`, extra keys in
 * `actual` are ignored, and arrays must have the same length with each element
 * matching partially.
 */
export function matches(actual: unknown, want: unknown): boolean {
	if (Array.isArray(want)) {
		return (
			Array.isArray(actual) &&
			actual.length === want.length &&
			want.every((item, index) => matches(actual[index], item))
		)
	}

	if (want !== null && typeof want === 'object') {
		if (actual === null || typeof actual !== 'object') {
			return false
		}
		const record = actual as Record<string, unknown>
		return Object.entries(want).every(([key, value]) =>
			matches(record[key], value)
		)
	}

	return Object.is(actual, want)
}

/**
 * The first paths where `actual` does not satisfy `want`, written as
 * `path: want X, got Y`, so a failed step names the field instead of dumping
 * two objects to compare by eye.
 */
export function mismatches(
	actual: unknown,
	want: unknown,
	path = ''
): string[] {
	if (Array.isArray(want)) {
		if (!Array.isArray(actual)) {
			return [`${path}: want an array, got ${JSON.stringify(actual)}`]
		}
		if (actual.length !== want.length) {
			return [`${path}.length: want ${want.length}, got ${actual.length}`]
		}
		return want.flatMap((item, index) =>
			mismatches(actual[index], item, `${path}[${index}]`)
		)
	}

	if (want !== null && typeof want === 'object') {
		if (actual === null || typeof actual !== 'object') {
			return [`${path}: want an object, got ${JSON.stringify(actual)}`]
		}
		const record = actual as Record<string, unknown>
		return Object.entries(want).flatMap(([key, value]) =>
			mismatches(record[key], value, path ? `${path}.${key}` : key)
		)
	}

	return Object.is(actual, want)
		? []
		: [
				`${path}: want ${JSON.stringify(want)}, got ${JSON.stringify(actual)}`,
			]
}

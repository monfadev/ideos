import {
	TARGETS,
	configuredTargets,
	platformFilter,
} from '../src/sdk/platforms'
import { buildHarness } from './harness'

/**
 * Builds the headless CLI of every configured platform, so the journeys can
 * start it. A platform whose root is not set in `.env` is skipped with a note,
 * so a checkout of one platform (or none: `reference` always runs) still works.
 */
const only = platformFilter()

TARGETS.filter((t) => only === undefined || t.platform === only)
	.filter((t) => !configuredTargets().includes(t))
	.forEach((t) =>
		console.error(
			`${t.env} is not set: skipping the ${t.platform} harness.`
		)
	)

for (const t of configuredTargets()) {
	const exitCode = buildHarness(t)
	if (exitCode !== 0) process.exit(exitCode)
}

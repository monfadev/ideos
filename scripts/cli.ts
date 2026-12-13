import { PLATFORMS, Platform, launcher, target } from '../src/sdk/platforms'
import { buildHarness } from './harness'

/**
 * Builds a feature's headless process and opens it in this terminal, to type
 * `reset sample`, `ls` and `do <Action> {json}` by hand.
 *
 * Usage: `bun run cli [feature] [platform]`, by default `todo reference`.
 */
const feature = process.argv[2] ?? 'todo'
const platform = (process.argv[3] ?? 'reference') as Platform
if (!PLATFORMS.includes(platform)) {
	console.error(
		`Unknown platform "${platform}"; expected ${PLATFORMS.join(', ')}.`
	)
	process.exit(2)
}

const exitCode = buildHarness(target(platform), [feature])
if (exitCode !== 0) process.exit(exitCode)

console.error(
	`${feature} (${platform}): type "reset sample", then "ls" or "do <Action> {json}". Ctrl+D quits.`
)
const cli = Bun.spawn(launcher(feature, platform), {
	stdin: 'inherit',
	stdout: 'inherit',
	stderr: 'inherit',
})
process.exit(await cli.exited)

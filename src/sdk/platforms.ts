import path from 'node:path'

/**
 * Where a feature's harness runs:
 *
 * - `reference`: the TypeScript harness in `harness/reference/`, always
 *   available. It shows the protocol end to end and keeps the example journeys
 *   green before any app has a harness.
 * - `android`: a JVM process built by the Android checkout's Gradle.
 * - `ios`: a CLI built for the simulator by the iOS checkout's script.
 */
export type Platform = 'reference' | 'android' | 'ios'

export const PLATFORMS: readonly Platform[] = ['reference', 'android', 'ios']

/** One platform: the checkout its `.env` root points at, and the features its harness exposes. */
export interface Target {
	platform: Platform
	/** The `.env` variable holding the checkout's absolute path; none for `reference`. */
	env?: string
	/** The features whose headless CLI this platform builds. Add one here once its harness exists. */
	features: string[]
}

export const TARGETS: readonly Target[] = [
	{ platform: 'reference', features: ['todo'] },
	{ platform: 'android', env: 'APP_ANDROID_ROOT', features: [] },
	{ platform: 'ios', env: 'APP_IOS_ROOT', features: [] },
]

type Env = Record<string, string | undefined>

const REPO_ROOT = path.join(import.meta.dir, '..', '..')

/** `BEHAVIOR_PLATFORM` narrows a run to one platform; unset runs every configured one. */
export function platformFilter(env: Env = process.env): Platform | undefined {
	const value = env.BEHAVIOR_PLATFORM
	if (!value) return undefined
	if (!(PLATFORMS as readonly string[]).includes(value)) {
		throw new Error(
			`BEHAVIOR_PLATFORM is "${value}"; expected one of ${PLATFORMS.join(', ')}, or leave it unset for all.`
		)
	}
	return value as Platform
}

export function target(platform: Platform): Target {
	return TARGETS.find((t) => t.platform === platform)!
}

/**
 * The targets a run builds and drives: `reference` always, the others when
 * their root is set in `.env`; narrowed by `BEHAVIOR_PLATFORM` when it is set.
 */
export function configuredTargets(env: Env = process.env): Target[] {
	const only = platformFilter(env)
	return TARGETS.filter(
		(t) =>
			(t.env === undefined || Boolean(env[t.env])) &&
			(only === undefined || t.platform === only)
	)
}

/** The platforms `feature`'s journeys run on in this run. */
export function configuredPlatforms(
	feature: string,
	env: Env = process.env
): Platform[] {
	return configuredTargets(env)
		.filter((t) => t.features.includes(feature))
		.map((t) => t.platform)
}

/** The checkout of `platform`, from its `.env` root (this repo for `reference`). */
export function appRoot(platform: Platform, env: Env = process.env): string {
	const t = target(platform)
	if (t.env === undefined) return REPO_ROOT
	const root = env[t.env]
	if (!root) {
		throw new Error(
			`${t.env} is not set. Copy .env.example to .env and point it at the ${platform} checkout.`
		)
	}
	return root
}

/**
 * The command that starts a feature's headless process:
 *
 * - reference: `bun harness/reference/<name>.ts`;
 * - android: `feature/<name>/build/behavior/cli`, written by Gradle's
 *   `behaviorCliClasspath` next to the classpath argfile;
 * - ios: `build/behavior/<name>/cli`, written by `scripts/behavior-cli.sh`.
 */
export function launcher(
	feature: string,
	platform: Platform = 'reference',
	env: Env = process.env
): string[] {
	const root = appRoot(platform, env)
	switch (platform) {
		case 'reference':
			return [
				process.execPath,
				path.join(root, 'harness/reference', `${feature}.ts`),
			]
		case 'android':
			return [path.join(root, 'feature', feature, 'build/behavior/cli')]
		case 'ios':
			return [path.join(root, 'build/behavior', feature, 'cli')]
	}
}

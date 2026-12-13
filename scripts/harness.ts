import { Target, appRoot } from '../src/sdk/platforms'

/**
 * Builds the headless CLI of `features` on one platform, so its launcher is
 * ready for the journeys:
 *
 * - reference: nothing to build, Bun runs the TypeScript harness as is;
 * - android: Gradle's `:feature:<name>:behaviorCliClasspath` (compiles the
 *   Kotlin harness, writes the classpath argfile and the launcher);
 * - ios: the checkout's `scripts/behavior-cli.sh <name>` (builds the CLI for
 *   the simulator and writes the launcher).
 *
 * Returns the build's exit code; its output goes to this process's stderr.
 */
export function buildHarness(
	t: Target,
	features: string[] = t.features
): number {
	if (t.platform === 'reference' || features.length === 0) return 0
	const cwd = appRoot(t.platform)

	if (t.platform === 'ios') {
		for (const feature of features) {
			const build = Bun.spawnSync(
				['./scripts/behavior-cli.sh', feature],
				{ cwd, stdout: 'ignore', stderr: 'inherit' }
			)
			if (build.exitCode !== 0) return build.exitCode
		}
		return 0
	}

	const gradle = Bun.spawnSync(
		[
			'./gradlew',
			'-q',
			...features.map(
				(feature) => `:feature:${feature}:behaviorCliClasspath`
			),
		],
		{
			cwd,
			env: { ...process.env, JAVA_HOME: gradleJavaHome() },
			stdout: 'inherit',
			stderr: 'inherit',
		}
	)
	return gradle.exitCode
}

/** The JDK Gradle compiles with: `BEHAVIOR_GRADLE_JAVA_HOME`, else the JDK 17 `java_home` finds. */
function gradleJavaHome(): string {
	return (
		process.env.BEHAVIOR_GRADLE_JAVA_HOME ??
		Bun.spawnSync(['/usr/libexec/java_home', '-v', '17'])
			.stdout.toString()
			.trim()
	)
}

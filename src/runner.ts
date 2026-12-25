import { runCommand } from "./shell";
import type { RunnerAction, RunnerStatus } from "./protocol";

// Matches units created by the GitHub runner's own installer, e.g.
// actions.runner.<owner>.<machine>.service (for example actions.runner.my-org.my-server.service)
const UNIT_PATTERN = /^actions\.runner\..+\.service$/;
const ACTION_TIMEOUT_MS = 120_000;

export const RUNNER_ACTIONS: readonly RunnerAction[] = [
    "start",
    "stop",
    "restart",
];

export function isRunnerUnit(name: string): boolean {
    return UNIT_PATTERN.test(name);
}

/** Parses `systemctl show` output: one Key=Value per line. */
export function parseShowOutput(text: string): Record<string, string> {
    const props: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
        const eq = line.indexOf("=");
        if (eq > 0) {
            props[line.slice(0, eq)] = line.slice(eq + 1);
        }
    }
    return props;
}

/** Parses `systemctl list-units --plain --no-legend` and keeps runner units only. */
export function parseListUnits(text: string): string[] {
    return text
        .split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/)[0] ?? "")
        .filter((name) => isRunnerUnit(name));
}

/**
 * Returns the runner unit to manage. Uses the configured name if set,
 * otherwise the first runner unit found on this machine.
 */
export async function findRunnerUnit(
    configured: string,
): Promise<string | null> {
    if (configured) {
        if (!isRunnerUnit(configured)) {
            throw new Error(
                `homelab.runner.unitName must look like actions.runner.<owner>.<name>.service, got "${configured}"`,
            );
        }
        return configured;
    }
    const stdout = await runCommand("systemctl", [
        "list-units",
        "actions.runner.*",
        "--all",
        "--plain",
        "--no-legend",
    ]);
    return parseListUnits(stdout)[0] ?? null;
}

/** True when a Runner.Worker process exists, which means a job is running. */
export async function isRunnerBusy(): Promise<boolean> {
    try {
        // pgrep exits with status 1 when nothing matches, which runCommand reports as an error.
        await runCommand("pgrep", ["-f", "Runner.Worker"]);
        return true;
    } catch {
        return false;
    }
}

export async function getRunnerStatus(
    configured: string,
): Promise<RunnerStatus> {
    const unit = await findRunnerUnit(configured);
    const busy = await isRunnerBusy();
    if (!unit) {
        return {
            found: false,
            unit: null,
            activeState: "unknown",
            subState: "",
            since: "",
            busy,
        };
    }
    const stdout = await runCommand("systemctl", [
        "show",
        unit,
        "--property=ActiveState,SubState,ActiveEnterTimestamp",
        "--no-pager",
    ]);
    const props = parseShowOutput(stdout);
    return {
        found: true,
        unit,
        activeState: props.ActiveState || "unknown",
        subState: props.SubState ?? "",
        since: props.ActiveEnterTimestamp ?? "",
        busy,
    };
}

export async function getRunnerLogs(unit: string): Promise<string> {
    return runCommand("journalctl", ["-u", unit, "-n", "50", "--no-pager"]);
}

/** Runs start, stop or restart. Needs the polkit rule on the server for a system unit. */
export async function runRunnerAction(
    unit: string,
    action: RunnerAction,
): Promise<void> {
    await runCommand("systemctl", [action, unit], ACTION_TIMEOUT_MS);
}

// Types shared by the extension and the webview. Keep this file free of
// Node or DOM imports, because the webview build also reads it.

export type RunnerAction = "start" | "stop" | "restart";

export interface RunnerStatus {
    /** True when a runner service was found. */
    found: boolean;
    unit: string | null;
    activeState: string;
    subState: string;
    since: string;
    /** True when a Runner.Worker process is running, i.e. a job is in progress. */
    busy: boolean;
    /** Set when the runner could not be checked at all. */
    error?: string;
}

/** Messages sent from the webview to the extension. */
export type WebviewMessage =
    | { type: "refresh" }
    | { type: "runnerAction"; action: RunnerAction }
    | { type: "runnerLogs" };

import type { ProjectGroup, RunnerStatus, SortState } from "./types";

export interface AppState {
    /** Last container data, so switching sections redraws without waiting. Null until the first load. */
    containers: ProjectGroup[] | null;
    runner: RunnerStatus | null;
    runnerLogs: string;
    /** Survives redraws, so the log order stays the way the user chose. */
    logsNewestFirst: boolean;
    /** Result of the last runner action or log request. */
    runnerMessage: { text: string; isError: boolean } | null;
    currentView: string;
    /** Survives refreshes, so the table stays sorted the way the user chose. */
    sort: SortState;
}

export const state: AppState = {
    containers: null,
    runner: null,
    runnerLogs: "",
    logsNewestFirst: false,
    runnerMessage: null,
    currentView: "containers",
    sort: { key: "name", direction: 1 },
};

import { ProjectGroup, SortState } from "./types";

export interface AppState {
    /** Last data from the extension, so switching sections redraws without waiting. */
    lastGroups: ProjectGroup[] | null;
    currentView: string;
    /** Survives refreshes, so the table stays sorted the way the user chose. */
    sort: SortState;
}

export const state: AppState = {
    lastGroups: null,
    currentView: "containers",
    sort: { key: "name", direction: 1 },
};

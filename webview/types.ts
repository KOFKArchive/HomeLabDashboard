// Shapes of the data the extension sends to the webview.

export type Health = "healthy" | "unhealthy" | "starting" | "none";

export interface ContainerInfo {
    id: string;
    name: string;
    image: string;
    state: string;
    status: string;
    health: Health;
    uptime: string;
    ports: string;
    project: string | null;
}

export interface ProjectGroup {
    project: string | null;
    containers: ContainerInfo[];
}

/** Messages sent from the extension to the webview. */
export type HostMessage =
    | { type: "data"; groups: ProjectGroup[]; fetchedAt: string }
    | { type: "error"; message: string };

export type SortDirection = 1 | -1;

export interface SortState {
    key: string;
    direction: SortDirection;
}

/** One table column. `value` returns what the column sorts by. */
export interface Column<T> {
    key: string;
    label: string;
    value: (row: T) => string | number;
}

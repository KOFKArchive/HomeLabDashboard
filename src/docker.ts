import { runCommand } from "./shell";

export interface ContainerInfo {
    id: string;
    name: string;
    image: string;
    state: string;
    status: string;
    health: "healthy" | "unhealthy" | "starting" | "none";
    uptime: string;
    ports: string;
    project: string | null;
}

export interface ProjectGroup {
    /** Compose project name, or null for containers not started by compose. */
    project: string | null;
    containers: ContainerInfo[];
}

/** Raw fields from `docker ps --format json` (one JSON object per line). */
interface RawContainer {
    ID?: string;
    Image?: string;
    Names?: string;
    State?: string;
    Status?: string;
    Ports?: string;
    RunningFor?: string;
    Labels?: string;
}

export function parseLabels(
    labels: string | undefined,
): Record<string, string> {
    const result: Record<string, string> = {};
    if (!labels) {
        return result;
    }
    for (const pair of labels.split(",")) {
        const eq = pair.indexOf("=");
        if (eq > 0) {
            result[pair.slice(0, eq)] = pair.slice(eq + 1);
        }
    }
    return result;
}

export function parseHealth(status: string): ContainerInfo["health"] {
    if (/\(unhealthy\)/.test(status)) {
        return "unhealthy";
    }
    if (/\(health: starting\)/.test(status)) {
        return "starting";
    }
    if (/\(healthy\)/.test(status)) {
        return "healthy";
    }
    return "none";
}

/**
 * Parses the NDJSON output of `docker ps --format json`.
 * Blank lines are skipped. Malformed lines throw, so bad output is never shown as empty.
 */
export function parseDockerPsOutput(text: string): ContainerInfo[] {
    const containers: ContainerInfo[] = [];
    for (const line of text.split(/\r?\n/)) {
        if (line.trim() === "") {
            continue;
        }
        const raw = JSON.parse(line) as RawContainer;
        const labels = parseLabels(raw.Labels);
        const status = raw.Status ?? "";
        // Names can be comma-separated when a container has several names; take the first.
        const name = (raw.Names ?? "").split(",")[0].trim();
        containers.push({
            id: (raw.ID ?? "").slice(0, 12),
            name,
            image: raw.Image ?? "",
            state: raw.State ?? "",
            status,
            health: parseHealth(status),
            uptime: raw.RunningFor ?? "",
            ports: raw.Ports ?? "",
            project: labels["com.docker.compose.project"] || null,
        });
    }
    return containers;
}

/** Groups containers by compose project. Projects sort A–Z, standalone containers last. */
export function groupByProject(containers: ContainerInfo[]): ProjectGroup[] {
    const groups = new Map<string | null, ContainerInfo[]>();
    for (const c of containers) {
        const list = groups.get(c.project) ?? [];
        list.push(c);
        groups.set(c.project, list);
    }
    const result: ProjectGroup[] = [];
    for (const [project, list] of groups) {
        list.sort((a, b) => a.name.localeCompare(b.name));
        result.push({ project, containers: list });
    }
    result.sort((a, b) => {
        if (a.project === null) {
            return 1;
        }
        if (b.project === null) {
            return -1;
        }
        return a.project.localeCompare(b.project);
    });
    return result;
}

/** Lists all containers (including stopped ones) on this machine. */
export async function listContainers(): Promise<ProjectGroup[]> {
    const stdout = await runCommand("docker", ["ps", "-a", "--format", "json"]);
    return groupByProject(parseDockerPsOutput(stdout));
}

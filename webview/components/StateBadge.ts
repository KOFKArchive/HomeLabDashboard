import { el } from "./dom";

/** Coloured pill showing a container's state (running, exited, ...). */
export function StateBadge(state: string): HTMLElement {
    const label = state || "unknown";
    return el("span", `badge state-${label}`, label);
}

import { el } from "./dom";
import type { ContainerInfo } from "../types";

/** Health text, coloured when the container reports a health state. */
export function HealthCell(container: ContainerInfo): HTMLElement {
    if (container.health === "none") {
        return el("span", "", container.status);
    }
    return el(
        "span",
        `health-${container.health}`,
        `${container.health} (${container.status})`,
    );
}

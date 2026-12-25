import { el } from "../components/dom";
import { HealthCell } from "../components/HealthCell";
import { SortHeader } from "../components/SortHeader";
import { StateBadge } from "../components/StateBadge";
import { state } from "../state";
import type { View, ViewContext } from "../views";
import type { Column, ContainerInfo } from "../types";
import { parseAgeSeconds } from "../utils/age";
import { sortRows } from "../utils/sort";

const columns: Column<ContainerInfo>[] = [
    { key: "name", label: "Name", value: (c) => c.name },
    {
        key: "project",
        label: "Project",
        value: (c) => c.project ?? "standalone",
    },
    { key: "image", label: "Image", value: (c) => c.image },
    { key: "state", label: "State", value: (c) => c.state },
    { key: "health", label: "Health / status", value: (c) => c.status },
    { key: "uptime", label: "Uptime", value: (c) => parseAgeSeconds(c.uptime) },
    { key: "ports", label: "Ports", value: (c) => c.ports },
];

function renderRow(c: ContainerInfo): HTMLTableRowElement {
    const row = el("tr");
    row.appendChild(el("td", "mono", c.name));
    row.appendChild(el("td", "mono", c.project ?? "standalone"));
    row.appendChild(el("td", "mono", c.image));

    const stateTd = el("td");
    stateTd.appendChild(StateBadge(c.state));
    row.appendChild(stateTd);

    const healthTd = el("td");
    healthTd.appendChild(HealthCell(c));
    row.appendChild(healthTd);

    row.appendChild(el("td", "", c.uptime));
    row.appendChild(el("td", "mono", c.ports));
    return row;
}

function renderContainers(ctx: ViewContext): void {
    ctx.content.textContent = "";
    if (state.containers === null) {
        ctx.content.appendChild(el("div", "empty", "Loading containers..."));
        return;
    }
    const containers = state.containers.flatMap((group) => group.containers);
    if (containers.length === 0) {
        ctx.content.appendChild(el("div", "empty", "No containers found."));
        return;
    }

    const wrap = el("div", "table-wrap");
    const table = el("table");

    table.appendChild(
        SortHeader(columns, state.sort, (key) => {
            if (state.sort.key === key) {
                state.sort.direction = state.sort.direction === 1 ? -1 : 1;
            } else {
                state.sort = { key, direction: 1 };
            }
            ctx.redraw();
        }),
    );

    for (const c of sortRows(containers, columns, state.sort)) {
        table.appendChild(renderRow(c));
    }

    wrap.appendChild(table);
    ctx.content.appendChild(wrap);
}

export const ContainersView: View = {
    title: "Containers",
    render: renderContainers,
};

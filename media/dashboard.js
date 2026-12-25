"use strict";
(() => {
    // webview/components/dom.ts
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== void 0) {
            node.textContent = text;
        }
        return node;
    }
    function byId(id) {
        const node = document.getElementById(id);
        if (!node) {
            throw new Error(`Missing element #${id} in dashboard.html`);
        }
        return node;
    }

    // webview/state.ts
    var state = {
        lastGroups: null,
        currentView: "containers",
        sort: { key: "name", direction: 1 },
    };

    // webview/components/HealthCell.ts
    function HealthCell(container) {
        if (container.health === "none") {
            return el("span", "", container.status);
        }
        return el(
            "span",
            `health-${container.health}`,
            `${container.health} (${container.status})`,
        );
    }

    // webview/components/SortHeader.ts
    function SortHeader(columns2, sort, onSort) {
        const row = el("tr");
        for (const col of columns2) {
            const th = el("th");
            const isSorted = sort.key === col.key;
            th.setAttribute(
                "aria-sort",
                isSorted
                    ? sort.direction === 1
                        ? "ascending"
                        : "descending"
                    : "none",
            );
            const button = el("button", "sort-btn", col.label);
            button.type = "button";
            if (isSorted) {
                button.appendChild(
                    el(
                        "span",
                        "sort-arrow",
                        sort.direction === 1 ? "\u25B2" : "\u25BC",
                    ),
                );
            }
            button.addEventListener("click", () => onSort(col.key));
            th.appendChild(button);
            row.appendChild(th);
        }
        return row;
    }

    // webview/components/StateBadge.ts
    function StateBadge(state2) {
        const label = state2 || "unknown";
        return el("span", `badge state-${label}`, label);
    }

    // webview/utils/age.ts
    var UNIT_SECONDS = {
        second: 1,
        minute: 60,
        hour: 3600,
        day: 86400,
        week: 604800,
        month: 2592e3,
        year: 31536e3,
    };
    function parseAgeSeconds(text) {
        const t = (text ?? "").toLowerCase();
        if (t.includes("less than a second")) {
            return 0;
        }
        const counted = t.match(
            /(\d+)\s+(second|minute|hour|day|week|month|year)s?/,
        );
        if (counted) {
            return Number(counted[1]) * UNIT_SECONDS[counted[2]];
        }
        const single = t.match(
            /(?:about\s+)?an?\s+(second|minute|hour|day|week|month|year)/,
        );
        if (single) {
            return UNIT_SECONDS[single[1]];
        }
        return Number.MAX_SAFE_INTEGER;
    }

    // webview/utils/sort.ts
    function compareValues(a, b) {
        if (typeof a === "number" && typeof b === "number") {
            return a - b;
        }
        return String(a).localeCompare(String(b), void 0, { numeric: true });
    }
    function sortRows(rows, columns2, sort) {
        const column =
            columns2.find((col) => col.key === sort.key) ?? columns2[0];
        return rows
            .slice()
            .sort(
                (a, b) =>
                    sort.direction *
                    compareValues(column.value(a), column.value(b)),
            );
    }

    // webview/views/Containers.ts
    var columns = [
        { key: "name", label: "Name", value: (c) => c.name },
        {
            key: "project",
            label: "Project",
            value: (c) => c.project ?? "standalone",
        },
        { key: "image", label: "Image", value: (c) => c.image },
        { key: "state", label: "State", value: (c) => c.state },
        { key: "health", label: "Health / status", value: (c) => c.status },
        {
            key: "uptime",
            label: "Uptime",
            value: (c) => parseAgeSeconds(c.uptime),
        },
        { key: "ports", label: "Ports", value: (c) => c.ports },
    ];
    function renderRow(c) {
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
    function renderContainers(groups, ctx) {
        ctx.content.textContent = "";
        const containers = groups.flatMap((group) => group.containers);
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
    var ContainersView = {
        title: "Containers",
        render: renderContainers,
    };

    // webview/views.ts
    var views = {
        containers: ContainersView,
    };

    // webview/main.ts
    var vscode = acquireVsCodeApi();
    var content = byId("content");
    var errorBox = byId("error");
    var updated = byId("updated");
    var viewTitle = byId("view-title");
    var navButtons = Array.from(document.querySelectorAll(".nav-item"));
    function redraw() {
        if (state.lastGroups === null) {
            return;
        }
        views[state.currentView].render(state.lastGroups, { content, redraw });
    }
    function showView(name) {
        const view = views[name];
        if (!view) {
            return;
        }
        state.currentView = name;
        for (const button of navButtons) {
            button.classList.toggle("active", button.dataset.view === name);
        }
        viewTitle.textContent = view.title;
        redraw();
    }
    byId("refresh").addEventListener("click", () => {
        vscode.postMessage({ type: "refresh" });
    });
    for (const button of navButtons) {
        button.addEventListener("click", () =>
            showView(button.dataset.view ?? ""),
        );
    }
    window.addEventListener("message", (event) => {
        const msg = event.data;
        if (msg.type === "data") {
            errorBox.style.display = "none";
            errorBox.textContent = "";
            state.lastGroups = msg.groups;
            redraw();
            updated.textContent =
                "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
        } else {
            errorBox.textContent = "Could not read containers:\n" + msg.message;
            errorBox.style.display = "block";
        }
    });
})();

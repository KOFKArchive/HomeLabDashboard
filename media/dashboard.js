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
        containers: null,
        runner: null,
        runnerLogs: "",
        logsNewestFirst: false,
        runnerMessage: null,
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
    function renderContainers(ctx) {
        ctx.content.textContent = "";
        if (state.containers === null) {
            ctx.content.appendChild(
                el("div", "empty", "Loading containers..."),
            );
            return;
        }
        const containers = state.containers.flatMap(
            (group) => group.containers,
        );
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

    // webview/views/Runner.ts
    function actionButton(label, action, disabled, ctx) {
        const button = el("button", "", label);
        button.type = "button";
        button.disabled = disabled;
        button.addEventListener("click", () =>
            ctx.send({ type: "runnerAction", action }),
        );
        return button;
    }
    function renderStatus(status, ctx) {
        const card = el("div", "runner-card");
        const header = el("div", "runner-header");
        header.appendChild(el("span", "mono", status.unit ?? ""));
        const label = status.subState
            ? `${status.activeState} (${status.subState})`
            : status.activeState;
        header.appendChild(
            el("span", `badge runner-${status.activeState}`, label),
        );
        card.appendChild(header);
        card.appendChild(
            el("div", "", `Started: ${status.since || "unknown"}`),
        );
        card.appendChild(
            status.busy
                ? el("div", "warn", "A job is running on this runner.")
                : el("div", "", "No job is running."),
        );
        const isActive = status.activeState === "active";
        const actions = el("div", "actions");
        actions.appendChild(actionButton("Start", "start", isActive, ctx));
        actions.appendChild(actionButton("Stop", "stop", !isActive, ctx));
        actions.appendChild(actionButton("Restart", "restart", !isActive, ctx));
        card.appendChild(actions);
        ctx.content.appendChild(card);
    }
    function renderMessage(ctx) {
        const message = state.runnerMessage;
        if (!message) {
            return;
        }
        ctx.content.appendChild(
            el(
                "div",
                message.isError ? "runner-message error" : "runner-message",
                message.text,
            ),
        );
    }
    function renderLogs(ctx) {
        const section = el("div", "logs");
        const header = el("div", "logs-header");
        header.appendChild(el("h2", "", "Last 50 log lines"));
        const order = el(
            "button",
            "",
            state.logsNewestFirst ? "Sort: newest first" : "Sort: oldest first",
        );
        order.type = "button";
        order.addEventListener("click", () => {
            state.logsNewestFirst = !state.logsNewestFirst;
            ctx.redraw();
        });
        header.appendChild(order);
        const refresh = el("button", "", "Refresh logs");
        refresh.type = "button";
        refresh.addEventListener("click", () =>
            ctx.send({ type: "runnerLogs" }),
        );
        header.appendChild(refresh);
        section.appendChild(header);
        const ordered = state.logsNewestFirst
            ? state.runnerLogs.trimEnd().split("\n").reverse().join("\n")
            : state.runnerLogs;
        const logs = el("pre", "logs-text", ordered || "No logs loaded yet.");
        section.appendChild(logs);
        ctx.content.appendChild(section);
    }
    function render(ctx) {
        ctx.content.textContent = "";
        const status = state.runner;
        if (!status) {
            ctx.content.appendChild(
                el("div", "empty", "Checking the runner..."),
            );
            return;
        }
        if (!status.found) {
            const text =
                status.error ??
                "No GitHub Actions runner service found. Set homelab.runner.unitName in settings if it has a different name.";
            ctx.content.appendChild(el("div", "runner-message error", text));
            return;
        }
        renderStatus(status, ctx);
        renderMessage(ctx);
        renderLogs(ctx);
    }
    var RunnerView = {
        title: "Runner",
        render,
        onShow(ctx) {
            ctx.send({ type: "runnerLogs" });
        },
    };

    // webview/views.ts
    var views = {
        containers: ContainersView,
        runner: RunnerView,
    };

    // webview/main.ts
    var vscode = acquireVsCodeApi();
    var content = byId("content");
    var errorBox = byId("error");
    var updated = byId("updated");
    var viewTitle = byId("view-title");
    var navButtons = Array.from(document.querySelectorAll(".nav-item"));
    var send = (msg) => vscode.postMessage(msg);
    function redraw() {
        views[state.currentView].render({ content, redraw, send });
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
        view.onShow?.({ content, redraw, send });
    }
    byId("refresh").addEventListener("click", () => {
        send({ type: "refresh" });
    });
    for (const button of navButtons) {
        button.addEventListener("click", () =>
            showView(button.dataset.view ?? ""),
        );
    }
    window.addEventListener("message", (event) => {
        const msg = event.data;
        switch (msg.type) {
            case "containers":
                errorBox.style.display = "none";
                errorBox.textContent = "";
                state.containers = msg.groups;
                updated.textContent =
                    "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
                break;
            case "containersError":
                errorBox.textContent =
                    "Could not read containers:\n" + msg.message;
                errorBox.style.display = "block";
                break;
            case "runner":
                state.runner = msg.status;
                break;
            case "runnerLogs":
                state.runnerLogs = msg.text;
                break;
            case "runnerMessage":
                state.runnerMessage = { text: msg.text, isError: msg.isError };
                break;
        }
        redraw();
    });
})();

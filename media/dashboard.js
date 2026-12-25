// Runs inside the webview. Receives container data from the extension
// and renders it. It never talks to Docker itself.
(function () {
    const vscode = acquireVsCodeApi();
    const content = document.getElementById("content");
    const errorBox = document.getElementById("error");
    const updated = document.getElementById("updated");
    const viewTitle = document.getElementById("view-title");

    // Last data received, so switching sections redraws without waiting.
    let lastGroups = null;
    let currentView = "containers";

    // One entry per navigation button. Add new sections here.
    const views = {
        containers: {
            title: "Containers",
            render: renderContainers,
        },
    };

    // Table columns. `value` returns what the column sorts by.
    const columns = [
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

    // Survives refreshes, so the table stays sorted the way the user chose.
    let sort = { key: "name", direction: 1 };

    document.getElementById("refresh").addEventListener("click", function () {
        vscode.postMessage({ type: "refresh" });
    });

    document.querySelectorAll(".nav-item").forEach(function (button) {
        button.addEventListener("click", function () {
            showView(button.dataset.view);
        });
    });

    function showView(name) {
        if (!views[name]) {
            return;
        }
        currentView = name;
        document.querySelectorAll(".nav-item").forEach(function (button) {
            button.classList.toggle("active", button.dataset.view === name);
        });
        viewTitle.textContent = views[name].title;
        redraw();
    }

    function redraw() {
        if (lastGroups === null) {
            return;
        }
        views[currentView].render(lastGroups);
    }

    // Builds elements with textContent so container data is never parsed as HTML.
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function stateBadge(state) {
        return el(
            "span",
            "badge state-" + (state || "unknown"),
            state || "unknown",
        );
    }

    function healthCell(c) {
        if (c.health === "none") {
            return el("span", "", c.status);
        }
        return el(
            "span",
            "health-" + c.health,
            c.health + " (" + c.status + ")",
        );
    }

    // Converts Docker's "3 hours ago" style text to seconds so it can be sorted.
    // Unknown text sorts last.
    const UNIT_SECONDS = {
        second: 1,
        minute: 60,
        hour: 3600,
        day: 86400,
        week: 604800,
        month: 2592000,
        year: 31536000,
    };
    function parseAgeSeconds(text) {
        const t = (text || "").toLowerCase();
        if (t.includes("less than a second")) {
            return 0;
        }
        const counted = t.match(
            /(\d+)\s+(second|minute|hour|day|week|month|year)s?/,
        );
        if (counted) {
            return Number(counted[1]) * UNIT_SECONDS[counted[2]];
        }
        // "About an hour ago", "a minute ago"
        const single = t.match(
            /(?:about\s+)?an?\s+(second|minute|hour|day|week|month|year)/,
        );
        if (single) {
            return UNIT_SECONDS[single[1]];
        }
        return Number.MAX_SAFE_INTEGER;
    }

    function compareValues(a, b) {
        if (typeof a === "number" && typeof b === "number") {
            return a - b;
        }
        return String(a).localeCompare(String(b), undefined, { numeric: true });
    }

    function sortContainers(containers) {
        const column =
            columns.find((col) => col.key === sort.key) || columns[0];
        return containers.slice().sort(function (a, b) {
            return (
                sort.direction * compareValues(column.value(a), column.value(b))
            );
        });
    }

    function onHeaderClick(key) {
        if (sort.key === key) {
            sort.direction = -sort.direction;
        } else {
            sort = { key: key, direction: 1 };
        }
        redraw();
    }

    function buildHeader() {
        const head = el("tr");
        for (const col of columns) {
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
                    el("span", "sort-arrow", sort.direction === 1 ? "▲" : "▼"),
                );
            }
            button.addEventListener("click", function () {
                onHeaderClick(col.key);
            });
            th.appendChild(button);
            head.appendChild(th);
        }
        return head;
    }

    // One table with every container. Compose projects are shown as a column.
    function renderContainers(groups) {
        content.textContent = "";
        const containers = groups.flatMap(function (group) {
            return group.containers;
        });
        if (containers.length === 0) {
            content.appendChild(el("div", "empty", "No containers found."));
            return;
        }

        const wrap = el("div", "table-wrap");
        const table = el("table");
        table.appendChild(buildHeader());

        for (const c of sortContainers(containers)) {
            const row = el("tr");
            row.appendChild(el("td", "mono", c.name));
            row.appendChild(
                el("td", "mono", c.project === null ? "standalone" : c.project),
            );
            row.appendChild(el("td", "mono", c.image));
            const stateTd = el("td");
            stateTd.appendChild(stateBadge(c.state));
            row.appendChild(stateTd);
            const healthTd = el("td");
            healthTd.appendChild(healthCell(c));
            row.appendChild(healthTd);
            row.appendChild(el("td", "", c.uptime));
            row.appendChild(el("td", "mono", c.ports));
            table.appendChild(row);
        }
        wrap.appendChild(table);
        content.appendChild(wrap);
    }

    window.addEventListener("message", function (event) {
        const msg = event.data;
        if (msg.type === "data") {
            errorBox.style.display = "none";
            errorBox.textContent = "";
            lastGroups = msg.groups;
            redraw();
            updated.textContent =
                "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
        } else if (msg.type === "error") {
            errorBox.textContent = "Could not read containers:\n" + msg.message;
            errorBox.style.display = "block";
        }
    });
})();

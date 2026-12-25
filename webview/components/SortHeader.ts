import { el } from "./dom";
import type { Column, SortState } from "../types";

/** Table header row. Each label is a button that asks for a sort on that column. */
export function SortHeader<T>(
    columns: Column<T>[],
    sort: SortState,
    onSort: (key: string) => void,
): HTMLTableRowElement {
    const row = el("tr");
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
        button.addEventListener("click", () => onSort(col.key));

        th.appendChild(button);
        row.appendChild(th);
    }
    return row;
}

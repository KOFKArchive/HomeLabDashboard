import type { Column, SortState } from "../types";

/** Numbers compare as numbers; everything else compares as text, with "2" before "10". */
export function compareValues(a: string | number, b: string | number): number {
    if (typeof a === "number" && typeof b === "number") {
        return a - b;
    }
    return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/** Returns a sorted copy of the rows. The input array is not changed. */
export function sortRows<T>(
    rows: T[],
    columns: Column<T>[],
    sort: SortState,
): T[] {
    const column = columns.find((col) => col.key === sort.key) ?? columns[0];
    return rows
        .slice()
        .sort(
            (a, b) =>
                sort.direction *
                compareValues(column.value(a), column.value(b)),
        );
}

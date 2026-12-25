const UNIT_SECONDS: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    week: 604800,
    month: 2592000,
    year: 31536000,
};

/**
 * Converts Docker's "3 hours ago" style text to seconds so it can be sorted.
 * Unknown text returns a very large number, so it sorts last.
 */
export function parseAgeSeconds(text: string | undefined): number {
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

    // "About an hour ago", "a minute ago"
    const single = t.match(
        /(?:about\s+)?an?\s+(second|minute|hour|day|week|month|year)/,
    );
    if (single) {
        return UNIT_SECONDS[single[1]];
    }

    return Number.MAX_SAFE_INTEGER;
}

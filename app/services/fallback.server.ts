/**
 * Determines the current season based on the date.
 * Acts as a fallback mechanism if weather or IP data is unavailable.
 */

export type Season = "spring" | "summer" | "autumn" | "winter";

export function getCurrentSeason(hemisphere: "northern" | "southern" = "northern"): Season {
    const month = new Date().getMonth() + 1; // getMonth is 0-indexed (0 = Jan, 11 = Dec)

    if (hemisphere === "northern") {
        if (month >= 3 && month <= 5) return "spring";
        if (month >= 6 && month <= 8) return "summer";
        if (month >= 9 && month <= 11) return "autumn";
        return "winter"; // 12, 1, 2
    } else {
        // Southern hemisphere logic (flipped)
        if (month >= 3 && month <= 5) return "autumn";
        if (month >= 6 && month <= 8) return "winter";
        if (month >= 9 && month <= 11) return "spring";
        return "summer"; // 12, 1, 2
    }
}

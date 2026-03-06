import { getLocationFromIp } from "./geoip.server";
import { getWeatherCondition, WeatherCondition } from "./weather.server";
import { getCurrentSeason, Season } from "./fallback.server";
import prisma from "../db.server";

/**
 * The unified Recommendations result that tells the frontend what to render.
 */
export interface RecommendationResult {
    mode: "weather" | "season_fallback";
    filterValue: WeatherCondition | Season;
    meta: {
        location?: string;
        temperatureCelsius?: number;
        fallbackReason?: string;
    }
}

/**
 * The master service. It determines whether to show weather-based or season-based recommendations
 * based on the user's IP, the store settings, and the API availability.
 */
export async function getRecommendationsForIp(ip: string, shopDomain: string): Promise<RecommendationResult> {
    // 1. Get the store's settings
    const config = await prisma.appConfig.findUnique({
        where: { shop: shopDomain }
    });

    // If the app is inactive or no OpenWeather API key is set, we must use the fallback.
    if (!config || !config.isActive || !config.openWeatherApiKey) {
        const season = getCurrentSeason();
        return {
            mode: "season_fallback",
            filterValue: season,
            meta: { fallbackReason: "App Config missing or OpenWeather API Key not configured" }
        };
    }

    // 2. We have a key. Try to determine the user's location via IP.
    // For local development loopbacks, provide a dummy German IP
    const finalIp = (ip === "127.0.0.1" || ip === "::1") ? "8.8.8.8" : ip; // Fallback to Google DNS for testing if local

    const geoData = await getLocationFromIp(finalIp);

    if (!geoData) {
        // If IP lookup fails (e.g. adblocker, VPN blocking), use fallback
        return {
            mode: "season_fallback",
            filterValue: getCurrentSeason(),
            meta: { fallbackReason: "Geo-IP Lookup restricted" }
        };
    }

    // 3. We have the location. Now fetch the local weather.
    const weatherData = await getWeatherCondition(geoData.lat, geoData.lon, config.openWeatherApiKey);

    if (!weatherData) {
        // If Weather API fails (e.g. quota limit, API down), use fallback
        return {
            mode: "season_fallback",
            filterValue: getCurrentSeason(),
            meta: { fallbackReason: "OpenWeather API request failed" }
        };
    }

    // 4. Success! We have real-time weather data.
    return {
        mode: "weather",
        filterValue: weatherData.condition,
        meta: {
            location: `${geoData.city}, ${geoData.country}`,
            temperatureCelsius: weatherData.temperatureCelsius
        }
    };
}

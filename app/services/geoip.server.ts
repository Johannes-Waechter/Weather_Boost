/**
 * A simple Geo-IP service to look up a visitor's location (latitude and longitude) based on their IP address.
 * We use the free ip-api.com service for this example.
 */

export interface GeoLocation {
    lat: number;
    lon: number;
    country: string;
    city: string;
    status: "success" | "fail";
}

export async function getLocationFromIp(ip: string): Promise<GeoLocation | null> {
    // We use ip-api.com for this example (very generous free tier, 45 requests per min)
    // Warning: Do not use in heavy production without a paid plan or caching.
    try {
        const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,message,country,city,lat,lon`);
        const data = await response.json();

        if (data.status === "success") {
            return {
                lat: data.lat,
                lon: data.lon,
                country: data.country,
                city: data.city,
                status: "success"
            };
        }

        console.error("Geo-IP lookup failed:", data.message);
        return null;
    } catch (error) {
        console.error("Error communicating with Geo-IP service:", error);
        return null;
    }
}

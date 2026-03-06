/**
 * A service to communicate with the OpenWeather API.
 * It fetches the current weather for a specific latitude and longitude and maps it to our simplified internal tags.
 */

export type WeatherCondition = "sun" | "rain" | "snow" | "clouds";

export interface WeatherData {
    condition: WeatherCondition;
    temperatureKelvin: number;
    temperatureCelsius: number;
    rawOpenWeatherCode: number;
}

/**
 * Maps OpenWeatherMap condition codes to our simplified tags.
 * See: https://openweathermap.org/weather-conditions
 */
function mapOpenWeatherCodeToCondition(code: number): WeatherCondition {
    if (code >= 200 && code <= 531) {
        return "rain"; // Thunderstorm, Drizzle, Rain
    }
    if (code >= 600 && code <= 622) {
        return "snow"; // Snow
    }
    if (code === 800) {
        return "sun";  // Clear sky
    }
    // Codes 7xx (Atmosphere like fog/mist) and 801-804 (Clouds)
    return "clouds";
}

export async function getWeatherCondition(lat: number, lon: number, apiKey: string): Promise<WeatherData | null> {
    try {
        const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}`;
        const response = await fetch(url);

        if (!response.ok) {
            console.error(`OpenWeather API error: ${response.status} ${response.statusText}`);
            return null;
        }

        const data = await response.json();

        // OpenWeather API returns an array of weather elements, we take the primary one (index 0)
        const conditionCode = data.weather[0].id;
        const tempK = data.main.temp;

        return {
            condition: mapOpenWeatherCodeToCondition(conditionCode),
            temperatureKelvin: tempK,
            temperatureCelsius: Math.round(tempK - 273.15),
            rawOpenWeatherCode: conditionCode
        };
    } catch (error) {
        console.error("Error communicating with OpenWeather API:", error);
        return null;
    }
}

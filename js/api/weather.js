/**
 * Weather API client using Open-Meteo (free, no API key required)
 */

import { CONFIG } from '../utils/constants.js';

const OPEN_METEO_BASE = CONFIG.OPEN_METEO_BASE;

// localStorage key for persisted weather cache
const WEATHER_CACHE_KEY = 'birding_weather_cache';
// TTL for weather data: 1 hour (conditions change meaningfully over this window)
const WEATHER_CACHE_TTL_MS = 60 * 60 * 1000;
// Maximum number of entries to persist
const WEATHER_MAX_ENTRIES = 50;

/**
 * Build a weather cache key from coordinates (and, for a forecast, the date).
 * Freshness is already enforced by WEATHER_CACHE_TTL_MS on read, so the key
 * doesn't need an hour component — an hour bucketed off the browser's own
 * timezone would be wrong for a traveler looking at a hotspot in a
 * different one anyway. Forecasts add the date so a Saturday forecast is
 * never served for Sunday (or for "today's" current conditions).
 * @param {number} lat
 * @param {number} lng
 * @param {string|null} [dateISO] - YYYY-MM-DD for a forecast, null for current conditions
 * @returns {string}
 */
export function getWeatherCacheKey(lat, lng, dateISO = null) {
    const base = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    return dateISO ? `${base}@${dateISO}` : base;
}

/**
 * Read a weather entry from localStorage cache.
 * Returns null if not found, expired, or on any error.
 * @param {string} key
 * @returns {Object|null}
 */
function getWeatherFromCache(key) {
    try {
        const raw = localStorage.getItem(WEATHER_CACHE_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw);
        const entry = stored[key];
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) return null;
        // Re-hydrate Date objects that were stringified by JSON
        const data = entry.value;
        if (data) {
            if (data.sunriseDate) data.sunriseDate = new Date(data.sunriseDate);
            if (data.sunsetDate) data.sunsetDate = new Date(data.sunsetDate);
        }
        return data;
    } catch (_) {
        return null;
    }
}

/**
 * Write a weather result to localStorage cache.
 * @param {string} key
 * @param {Object|null} value
 */
function setWeatherInCache(key, value) {
    try {
        const raw = localStorage.getItem(WEATHER_CACHE_KEY);
        const stored = raw ? JSON.parse(raw) : {};
        const keys = Object.keys(stored);
        if (keys.length >= WEATHER_MAX_ENTRIES) {
            delete stored[keys[0]];
        }
        stored[key] = { value, expiresAt: Date.now() + WEATHER_CACHE_TTL_MS };
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(stored));
    } catch (_) {
        // Storage unavailable — in-session caching still helps
    }
}

/**
 * WMO Weather interpretation codes
 * https://open-meteo.com/en/docs#weathervariables
 */
const WEATHER_CODES = {
    0: { description: 'Clear sky', icon: 'sun', condition: 'clear' },
    1: { description: 'Mainly clear', icon: 'sun', condition: 'clear' },
    2: { description: 'Partly cloudy', icon: 'cloudSun', condition: 'cloudy' },
    3: { description: 'Overcast', icon: 'cloud', condition: 'cloudy' },
    45: { description: 'Fog', icon: 'fog', condition: 'fog' },
    48: { description: 'Depositing rime fog', icon: 'fog', condition: 'fog' },
    51: { description: 'Light drizzle', icon: 'drizzle', condition: 'rain' },
    53: { description: 'Moderate drizzle', icon: 'drizzle', condition: 'rain' },
    55: { description: 'Dense drizzle', icon: 'drizzle', condition: 'rain' },
    56: { description: 'Light freezing drizzle', icon: 'drizzle', condition: 'rain' },
    57: { description: 'Dense freezing drizzle', icon: 'drizzle', condition: 'rain' },
    61: { description: 'Slight rain', icon: 'rain', condition: 'rain' },
    63: { description: 'Moderate rain', icon: 'rain', condition: 'rain' },
    65: { description: 'Heavy rain', icon: 'rain', condition: 'rain' },
    66: { description: 'Light freezing rain', icon: 'rain', condition: 'rain' },
    67: { description: 'Heavy freezing rain', icon: 'rain', condition: 'rain' },
    71: { description: 'Slight snow', icon: 'snow', condition: 'snow' },
    73: { description: 'Moderate snow', icon: 'snow', condition: 'snow' },
    75: { description: 'Heavy snow', icon: 'snow', condition: 'snow' },
    77: { description: 'Snow grains', icon: 'snow', condition: 'snow' },
    80: { description: 'Slight rain showers', icon: 'rain', condition: 'rain' },
    81: { description: 'Moderate rain showers', icon: 'rain', condition: 'rain' },
    82: { description: 'Violent rain showers', icon: 'rain', condition: 'rain' },
    85: { description: 'Slight snow showers', icon: 'snow', condition: 'snow' },
    86: { description: 'Heavy snow showers', icon: 'snow', condition: 'snow' },
    95: { description: 'Thunderstorm', icon: 'thunderstorm', condition: 'storm' },
    96: { description: 'Thunderstorm with slight hail', icon: 'thunderstorm', condition: 'storm' },
    99: { description: 'Thunderstorm with heavy hail', icon: 'thunderstorm', condition: 'storm' }
};

/**
 * Get weather description from WMO code
 * @param {number} code - WMO weather code
 * @returns {Object} Weather info with description, icon, and condition
 */
export function getWeatherInfo(code) {
    return WEATHER_CODES[code] || { description: 'Unknown', icon: 'cloud', condition: 'unknown' };
}

/**
 * Convert wind direction in degrees to compass direction
 * @param {number} degrees - Wind direction in degrees
 * @returns {string} Compass direction (N, NE, E, etc.)
 */
export function getWindDirection(degrees) {
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round(degrees / 45) % 8;
    return directions[index];
}

/**
 * Convert Celsius to Fahrenheit
 * @param {number} celsius - Temperature in Celsius
 * @returns {number} Temperature in Fahrenheit
 */
export function celsiusToFahrenheit(celsius) {
    return Math.round((celsius * 9/5) + 32);
}

/**
 * Convert km/h to mph
 * @param {number} kmh - Speed in km/h
 * @returns {number} Speed in mph
 */
export function kmhToMph(kmh) {
    return Math.round(kmh * 0.621371);
}

/**
 * Calculate birding condition score based on weather
 * @param {Object} weather - Weather data object
 * @returns {Object} Score and rating
 */
export function getBirdingConditionScore(weather) {
    if (!weather) return { score: 0, rating: 'unknown' };

    let score = 100;

    // Temperature factor (50-70°F is optimal)
    const tempF = weather.temperatureF;
    if (tempF < 32) score -= 30;
    else if (tempF < 40) score -= 20;
    else if (tempF < 50) score -= 10;
    else if (tempF > 90) score -= 25;
    else if (tempF > 80) score -= 15;
    else if (tempF > 70) score -= 5;

    // Wind factor (calm is best)
    const windMph = weather.windSpeedMph;
    if (windMph > 25) score -= 30;
    else if (windMph > 15) score -= 20;
    else if (windMph > 10) score -= 10;
    else if (windMph > 5) score -= 5;

    // Precipitation factor
    if (weather.precipitationProbability > 70) score -= 30;
    else if (weather.precipitationProbability > 50) score -= 20;
    else if (weather.precipitationProbability > 30) score -= 10;

    // Weather condition factor
    const condition = weather.condition;
    if (condition === 'storm') score -= 40;
    else if (condition === 'rain') score -= 25;
    else if (condition === 'snow') score -= 30;
    else if (condition === 'fog') score -= 15;

    score = Math.max(0, Math.min(100, score));

    let rating;
    if (score >= 80) rating = 'excellent';
    else if (score >= 60) rating = 'good';
    else if (score >= 40) rating = 'fair';
    else rating = 'poor';

    return { score, rating };
}

/**
 * Format an "HH:MM" 24-hour time (as found directly in an Open-Meteo
 * ISO string, e.g. the "06:42" in "2026-08-20T06:42") to 12-hour display.
 * Reading the wall-clock digits straight out of the string — rather than
 * building a Date and calling .getHours() — keeps this the hotspot's
 * local time regardless of the traveler's own device timezone.
 * @param {string} hhmm - "HH:MM"
 * @returns {string}
 */
function formatTime12h(hhmm) {
    let [hours, minutes] = hhmm.split(':').map(Number);
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
}

/**
 * Parse sunrise/sunset from Open-Meteo daily data and compute golden hours.
 *
 * Open-Meteo's `timezone=auto` response gives sunrise/sunset as wall-clock
 * strings local to the *hotspot* with no UTC offset (e.g. "2026-08-20T06:15"),
 * alongside a top-level `utc_offset_seconds` for that location. Handing the
 * bare string to `new Date()` would silently reinterpret it in the browser's
 * own timezone — fine for a local user, wrong for a traveler in a different
 * one. So: display strings are read directly off the wall-clock digits
 * (always correct, since they're already the hotspot's local time), while
 * the Date objects used for "is it golden hour right now" comparisons are
 * built by treating the string as UTC and then subtracting the location's
 * real UTC offset, giving a true absolute instant comparable to `new Date()`.
 * @param {Object} daily - data.daily from Open-Meteo response
 * @param {number} utcOffsetSeconds - data.utc_offset_seconds from the same response
 * @returns {Object} Sun time fields
 */
function parseSunTimes(daily, utcOffsetSeconds) {
    if (!daily?.sunrise?.[0] || !daily?.sunset?.[0]) {
        return {};
    }

    const sunriseWallClock = daily.sunrise[0].slice(11, 16);
    const sunsetWallClock = daily.sunset[0].slice(11, 16);

    const sunriseDate = new Date(Date.parse(`${daily.sunrise[0]}Z`) - utcOffsetSeconds * 1000);
    const sunsetDate = new Date(Date.parse(`${daily.sunset[0]}Z`) - utcOffsetSeconds * 1000);

    const daylightMs = sunsetDate - sunriseDate;
    const daylightHours = Math.round((daylightMs / 3600000) * 10) / 10;

    // Golden hour: first hour after sunrise, last hour before sunset
    const goldenMorningEndWallClock = new Date(new Date(`1970-01-01T${sunriseWallClock}Z`).getTime() + 3600000);
    const goldenEveningStartWallClock = new Date(new Date(`1970-01-01T${sunsetWallClock}Z`).getTime() - 3600000);

    return {
        sunrise: formatTime12h(sunriseWallClock),
        sunset: formatTime12h(sunsetWallClock),
        sunriseDate,
        sunsetDate,
        daylightHours,
        goldenHourMorning: {
            start: formatTime12h(sunriseWallClock),
            end: formatTime12h(goldenMorningEndWallClock.toISOString().slice(11, 16))
        },
        goldenHourEvening: {
            start: formatTime12h(goldenEveningStartWallClock.toISOString().slice(11, 16)),
            end: formatTime12h(sunsetWallClock)
        }
    };
}

/**
 * Check if the current time falls within a golden hour window
 * @param {Object} weather - Weather data with sunriseDate/sunsetDate
 * @returns {string|null} 'morning' or 'evening' if in golden hour, null otherwise
 */
export function getGoldenHourStatus(weather) {
    if (!weather?.sunriseDate || !weather?.sunsetDate) return null;
    // A forecast for another day says nothing about the golden hour right now
    if (weather.forecastDate) return null;

    const now = new Date();
    const morningEnd = new Date(weather.sunriseDate.getTime() + 3600000);
    const eveningStart = new Date(weather.sunsetDate.getTime() - 3600000);

    if (now >= weather.sunriseDate && now <= morningEnd) return 'morning';
    if (now >= eveningStart && now <= weather.sunsetDate) return 'evening';
    return null;
}

/**
 * Fetch weather data for a single location
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @param {AbortSignal} [signal] - Optional external abort signal
 * @returns {Promise<Object>} Weather data
 */
export async function getWeatherForLocation(lat, lng, signal) {
    // Check localStorage cache first (persists across page reloads within the hour)
    const cacheKey = getWeatherCacheKey(lat, lng);
    const cached = getWeatherFromCache(cacheKey);
    if (cached !== null) return cached;

    const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lng.toFixed(4),
        current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
        daily: 'sunrise,sunset',
        hourly: 'precipitation_probability',
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
        timezone: 'auto',
        forecast_days: 1
    });

    try {
        const response = await fetch(
            `${OPEN_METEO_BASE}?${params}`,
            signal ? { signal } : undefined
        );

        if (!response.ok) {
            throw new Error(`Weather API error: ${response.status}`);
        }

        const data = await response.json();

        // Current hour at the hotspot's own local time — data.current.time is
        // Open-Meteo's wall-clock "now" for that location (timezone=auto), not
        // the browser's, so a traveler in a different timezone still gets the
        // right hour's precipitation probability instead of their home hour's.
        const currentHour = Number(data.current.time?.slice(11, 13)) || 0;
        const precipProb = data.hourly?.precipitation_probability?.[currentHour] || 0;

        const weatherInfo = getWeatherInfo(data.current.weather_code);

        // Parse sunrise/sunset from daily data
        const sunData = parseSunTimes(data.daily, data.utc_offset_seconds || 0);

        const result = {
            temperatureC: Math.round(data.current.temperature_2m),
            temperatureF: celsiusToFahrenheit(data.current.temperature_2m),
            humidity: Math.round(data.current.relative_humidity_2m),
            precipitation: data.current.precipitation,
            precipitationProbability: precipProb,
            weatherCode: data.current.weather_code,
            description: weatherInfo.description,
            icon: weatherInfo.icon,
            condition: weatherInfo.condition,
            windSpeedKmh: Math.round(data.current.wind_speed_10m),
            windSpeedMph: kmhToMph(data.current.wind_speed_10m),
            windDirection: getWindDirection(data.current.wind_direction_10m),
            windDirectionDegrees: data.current.wind_direction_10m,
            ...sunData
        };
        setWeatherInCache(cacheKey, result);
        return result;
    } catch (error) {
        if (error.name === 'AbortError') throw error; // propagate cancel
        console.warn(`Weather fetch failed for ${lat}, ${lng}:`, error);
        return null;
    }
}

/**
 * Average the non-null numbers in a list, or null if there are none.
 * @param {Array<number|null|undefined>} values
 * @returns {number|null}
 */
function averageOf(values) {
    const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v));
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

/**
 * Summarize a forecast's early-morning birding window (sunrise to sunrise + 4h)
 * into the same shape getWeatherForLocation returns for current conditions, so
 * getBirdingConditionScore and the weather UI work unchanged.
 *
 * Hourly timestamps and sunrise are both wall-clock strings local to the
 * hotspot (Open-Meteo timezone=auto), so they are compared as strings parsed
 * the same way and the browser's own timezone never enters into it.
 * Weather code is the most frequent code in the window (ties go to the more
 * severe, higher code); wind direction is a vector average.
 * @param {Object} hourly - Open-Meteo hourly block: time[], temperature_2m[],
 *   precipitation_probability[], weather_code[], wind_speed_10m[] and optionally
 *   relative_humidity_2m[], wind_direction_10m[], precipitation[]
 * @param {string} sunriseISO - Local sunrise, e.g. "2026-09-12T06:42"
 * @param {number} [windowHours=4] - Length of the window after sunrise
 * @returns {Object|null} Weather summary, or null if the window has no data
 */
export function summarizeBirdingWindow(hourly, sunriseISO, windowHours = 4) {
    if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return null;

    let startMs = sunriseISO ? Date.parse(`${sunriseISO}Z`) : NaN;
    if (!Number.isFinite(startMs)) {
        // No sunrise: assume 6 AM local on the first forecast day
        startMs = Date.parse(`${hourly.time[0].slice(0, 10)}T06:00Z`);
    }
    const endMs = startMs + windowHours * 3600000;

    const indices = [];
    hourly.time.forEach((t, i) => {
        const ms = Date.parse(`${t}Z`);
        if (ms >= startMs && ms <= endMs) indices.push(i);
    });
    if (indices.length === 0) return null;

    const pick = (key) => (hourly[key] ? indices.map(i => hourly[key][i]) : []);

    const temp = averageOf(pick('temperature_2m'));
    if (temp === null) return null;
    const wind = averageOf(pick('wind_speed_10m')) ?? 0;
    const precipProb = averageOf(pick('precipitation_probability')) ?? 0;
    const precipProbs = pick('precipitation_probability').filter(p => typeof p === 'number' && Number.isFinite(p));
    const precipProbMax = precipProbs.length ? Math.max(...precipProbs) : 0;
    const humidity = averageOf(pick('relative_humidity_2m')) ?? 0;
    const precip = averageOf(pick('precipitation')) ?? 0;

    // Most frequent weather code (ties to the higher, more severe code)
    const codeCounts = new Map();
    pick('weather_code').forEach(c => {
        if (typeof c === 'number') codeCounts.set(c, (codeCounts.get(c) || 0) + 1);
    });
    let weatherCode = 0;
    let best = -1;
    for (const [code, count] of codeCounts) {
        if (count > best || (count === best && code > weatherCode)) {
            weatherCode = code;
            best = count;
        }
    }

    // Vector-average wind direction so 350 and 10 degrees average to north
    const dirs = pick('wind_direction_10m').filter(d => typeof d === 'number');
    let windDirectionDegrees = 0;
    if (dirs.length) {
        const x = dirs.reduce((a, d) => a + Math.cos(d * Math.PI / 180), 0);
        const y = dirs.reduce((a, d) => a + Math.sin(d * Math.PI / 180), 0);
        windDirectionDegrees = Math.round(((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360);
    }

    const info = getWeatherInfo(weatherCode);
    return {
        temperatureC: Math.round(temp),
        temperatureF: celsiusToFahrenheit(temp),
        humidity: Math.round(humidity),
        precipitation: Math.round(precip * 10) / 10,
        precipitationProbability: Math.round(precipProb),
        precipProbabilityMax: Math.round(precipProbMax),
        weatherCode,
        description: info.description,
        icon: info.icon,
        condition: info.condition,
        windSpeedKmh: Math.round(wind),
        windSpeedMph: kmhToMph(wind),
        windDirection: getWindDirection(windDirectionDegrees),
        windDirectionDegrees
    };
}

/**
 * Label for a planned-date forecast, e.g. "Saturday morning forecast".
 * @param {string} dateISO - YYYY-MM-DD
 * @returns {string}
 */
export function formatForecastLabel(dateISO) {
    const [y, m, d] = String(dateISO).split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (Number.isNaN(date.getTime())) return 'Morning forecast';
    return `${date.toLocaleDateString('en-US', { weekday: 'long' })} morning forecast`;
}

/**
 * Fetch the early-morning forecast for one location on a future date.
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @param {string} dateISO - Target day, YYYY-MM-DD
 * @param {AbortSignal} [signal] - Optional external abort signal
 * @returns {Promise<Object|null>} Weather data (with forecastDate) or null
 */
export async function getForecastForLocation(lat, lng, dateISO, signal) {
    const cacheKey = getWeatherCacheKey(lat, lng, dateISO);
    const cached = getWeatherFromCache(cacheKey);
    if (cached !== null) return cached;

    const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lng.toFixed(4),
        hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m,relative_humidity_2m,wind_direction_10m,precipitation',
        daily: 'sunrise,sunset',
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
        timezone: 'auto',
        start_date: dateISO,
        end_date: dateISO
    });

    try {
        const response = await fetch(
            `${OPEN_METEO_BASE}?${params}`,
            signal ? { signal } : undefined
        );

        if (!response.ok) {
            throw new Error(`Weather API error: ${response.status}`);
        }

        const data = await response.json();
        const sunrise = data.daily?.sunrise?.[0];
        const summary = summarizeBirdingWindow(data.hourly, sunrise);
        if (!summary) return null;

        const result = {
            ...summary,
            ...parseSunTimes(data.daily, data.utc_offset_seconds || 0),
            forecastDate: dateISO
        };
        setWeatherInCache(cacheKey, result);
        return result;
    } catch (error) {
        if (error.name === 'AbortError') throw error; // propagate cancel
        console.warn(`Forecast fetch failed for ${lat}, ${lng}:`, error);
        return null;
    }
}

/**
 * Fetch weather data for multiple locations in parallel
 * @param {Array<{lat: number, lng: number}>} locations - Array of locations
 * @param {Function} onProgress - Progress callback (current, total)
 * @param {AbortSignal} [signal] - Optional external abort signal
 * @param {string|null} [dateISO] - YYYY-MM-DD to fetch that day's morning forecast
 *   instead of current conditions (null keeps the current-conditions behaviour)
 * @returns {Promise<Array>} Array of weather data (or null for failed requests)
 */
export async function getWeatherForLocations(locations, onProgress = null, signal = null, dateISO = null) {
    // Process in batches to avoid overwhelming the API
    const batchSize = 10;
    const results = [];

    for (let i = 0; i < locations.length; i += batchSize) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const batch = locations.slice(i, i + batchSize);
        const batchPromises = batch.map(loc => dateISO
            ? getForecastForLocation(loc.lat, loc.lng, dateISO, signal)
            : getWeatherForLocation(loc.lat, loc.lng, signal));
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        if (onProgress) {
            onProgress(Math.min(i + batchSize, locations.length), locations.length);
        }

        // Small delay between batches to be respectful to the API
        if (i + batchSize < locations.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }

    return results;
}

/**
 * Get overall birding conditions summary for a set of weather data
 * @param {Array} weatherDataArray - Array of weather data objects
 * @param {string} [periodPhrase] - Period the message refers to, e.g. 'today' or 'Saturday morning'
 * @returns {Object} Summary with average conditions and recommendation
 */
export function getOverallBirdingConditions(weatherDataArray, periodPhrase = 'today') {
    const validData = weatherDataArray.filter(w => w !== null);

    if (validData.length === 0) {
        return { rating: 'unknown', message: 'Weather data unavailable' };
    }

    // Calculate average score
    const scores = validData.map(w => getBirdingConditionScore(w).score);
    const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;

    let rating, message;
    if (avgScore >= 80) {
        rating = 'excellent';
        message = `Excellent birding conditions ${periodPhrase}`;
    } else if (avgScore >= 60) {
        rating = 'good';
        message = `Good birding conditions ${periodPhrase}`;
    } else if (avgScore >= 40) {
        rating = 'fair';
        message = 'Fair birding conditions - some weather factors to consider';
    } else {
        rating = 'poor';
        message = `Challenging birding conditions ${periodPhrase}`;
    }

    return { rating, message, score: Math.round(avgScore) };
}

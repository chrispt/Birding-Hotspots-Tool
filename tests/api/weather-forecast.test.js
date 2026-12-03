import { assert } from '../run-tests.js';

// weather.js persists a cache in localStorage; provide an in-memory one
const _store = {};
global.localStorage = {
    getItem: (k) => _store[k] ?? null,
    setItem: (k, v) => { _store[k] = v; },
    removeItem: (k) => { delete _store[k]; }
};

const {
    summarizeBirdingWindow,
    getWeatherCacheKey,
    getForecastForLocation,
    getBirdingConditionScore,
    getGoldenHourStatus,
    formatForecastLabel
} = await import('../../js/api/weather.js');
const { validatePlanDate } = await import('../../js/utils/validators.js');

function hourlyFor(date, valuesByHour) {
    const time = [];
    const temperature_2m = [];
    const precipitation_probability = [];
    const weather_code = [];
    const wind_speed_10m = [];
    for (let h = 0; h < 24; h++) {
        time.push(`${date}T${String(h).padStart(2, '0')}:00`);
        const v = valuesByHour[h] || { t: 0, p: 0, c: 3, w: 0 };
        temperature_2m.push(v.t);
        precipitation_probability.push(v.p);
        weather_code.push(v.c);
        wind_speed_10m.push(v.w);
    }
    return { time, temperature_2m, precipitation_probability, weather_code, wind_speed_10m };
}

export async function testSummarizeBirdingWindowAveragesSunriseToFourHoursAfter() {
    // Sunrise 06:42, so the window covers the 07:00, 08:00, 09:00 and 10:00 hours only
    const hourly = hourlyFor('2026-09-12', {
        6: { t: 100, p: 100, c: 95, w: 100 },   // before sunrise, must be excluded
        7: { t: 10, p: 0, c: 1, w: 10 },
        8: { t: 12, p: 20, c: 1, w: 10 },
        9: { t: 14, p: 40, c: 2, w: 20 },
        10: { t: 16, p: 60, c: 1, w: 20 },
        11: { t: 100, p: 100, c: 95, w: 100 }   // after window, must be excluded
    });
    const summary = summarizeBirdingWindow(hourly, '2026-09-12T06:42');

    assert(summary.temperatureC === 13, `Expected avg 13C, got ${summary.temperatureC}`);
    assert(summary.temperatureF === 55, `Expected 55F, got ${summary.temperatureF}`);
    assert(summary.precipitationProbability === 30, `Expected avg 30%, got ${summary.precipitationProbability}`);
    assert(summary.windSpeedKmh === 15, `Expected avg 15 km/h, got ${summary.windSpeedKmh}`);
    assert(summary.weatherCode === 1, `Expected most common code 1, got ${summary.weatherCode}`);
    assert(summary.condition === 'clear', `Expected clear, got ${summary.condition}`);
}

export async function testSummarizeBirdingWindowReturnsSameShapeAsCurrentWeather() {
    const summary = summarizeBirdingWindow(hourlyFor('2026-09-12', { 7: { t: 15, p: 10, c: 0, w: 8 } }), '2026-09-12T06:42');
    const keys = ['temperatureC', 'temperatureF', 'humidity', 'precipitation', 'precipitationProbability',
        'weatherCode', 'description', 'icon', 'condition', 'windSpeedKmh', 'windSpeedMph',
        'windDirection', 'windDirectionDegrees'];
    keys.forEach(k => assert(k in summary, `Missing field ${k}`));

    const score = getBirdingConditionScore(summary);
    assert(score.score > 0 && score.rating !== 'unknown', 'Score function must work unchanged on the summary');
}

export async function testSummarizeBirdingWindowHandlesMissingDataAndNulls() {
    assert(summarizeBirdingWindow(null, '2026-09-12T06:42') === null, 'null hourly yields null');
    assert(summarizeBirdingWindow({ time: [] }, '2026-09-12T06:42') === null, 'empty hourly yields null');
    // Window entirely outside the available hours
    assert(summarizeBirdingWindow({ time: ['2026-09-12T20:00'], temperature_2m: [5] }, '2026-09-12T06:42') === null,
        'No hours in window yields null');
    // Null values in the window are skipped, not treated as zero
    const nullHour = { t: null, p: null, c: null, w: null };
    const hourly = hourlyFor('2026-09-12', { 7: { t: 10, p: 0, c: 1, w: 5 }, 8: nullHour, 9: nullHour, 10: nullHour });
    const summary = summarizeBirdingWindow(hourly, '2026-09-12T06:42');
    assert(summary.temperatureC === 10, `Null temperatures must be skipped, got ${summary.temperatureC}`);
}

export async function testSummarizeBirdingWindowWithoutSunriseFallsBackToSixAm() {
    const warm = { t: 10, p: 0, c: 0, w: 0 };
    const hourly = hourlyFor('2026-09-12', { 5: { t: 99, p: 0, c: 0, w: 0 }, 6: warm, 7: warm, 8: warm, 9: warm, 10: warm });
    const summary = summarizeBirdingWindow(hourly, null);
    assert(summary.temperatureC === 10, `Expected fallback window to start at 06:00, got ${summary.temperatureC}`);
}

export async function testWeatherCacheKeyIncludesDate() {
    const now = getWeatherCacheKey(44.98, -93.26);
    const sat = getWeatherCacheKey(44.98, -93.26, '2026-09-12');
    const sun = getWeatherCacheKey(44.98, -93.26, '2026-09-13');

    assert(now === '44.98,-93.26', `Current-conditions key must be unchanged, got ${now}`);
    assert(sat !== now && sat !== sun, 'Each date needs its own cache key');
    assert(sat.includes('2026-09-12'), 'Key should contain the date');
}

export async function testGetForecastForLocationRequestsHourlyAndDailyForExactDate() {
    let requested = null;
    global.fetch = async (url) => {
        requested = new URL(String(url));
        return {
            ok: true,
            json: async () => ({
                utc_offset_seconds: -18000,
                hourly: hourlyFor('2026-09-12', { 7: { t: 12, p: 10, c: 1, w: 9 } }),
                daily: { sunrise: ['2026-09-12T06:42'], sunset: ['2026-09-12T19:20'] }
            })
        };
    };

    const result = await getForecastForLocation(44.9778, -93.2650, '2026-09-12');
    const p = requested.searchParams;

    assert(p.get('start_date') === '2026-09-12' && p.get('end_date') === '2026-09-12', 'Expected start/end date');
    assert(p.get('timezone') === 'auto', 'Expected timezone=auto');
    assert(p.get('daily') === 'sunrise,sunset', 'Expected daily sunrise,sunset');
    ['temperature_2m', 'precipitation_probability', 'weather_code', 'wind_speed_10m']
        .forEach(v => assert(p.get('hourly').split(',').includes(v), `Expected hourly ${v}`));
    assert(p.get('wind_speed_unit') === 'kmh' && p.get('temperature_unit') === 'celsius', 'Expected existing units');
    assert(result.forecastDate === '2026-09-12', 'Result should record the forecast date');
    assert(result.sunrise === '6:42 AM', `Expected sunrise 6:42 AM, got ${result.sunrise}`);
}

export async function testForecastIsCachedPerDate() {
    let calls = 0;
    global.fetch = async () => {
        calls++;
        return {
            ok: true,
            json: async () => ({
                utc_offset_seconds: 0,
                hourly: hourlyFor('2026-09-14', { 7: { t: 12, p: 10, c: 1, w: 9 } }),
                daily: { sunrise: ['2026-09-14T06:42'], sunset: ['2026-09-14T19:20'] }
            })
        };
    };
    await getForecastForLocation(10.5, 20.5, '2026-09-14');
    await getForecastForLocation(10.5, 20.5, '2026-09-14');
    assert(calls === 1, `Same date should hit the cache, fetch calls = ${calls}`);
    await getForecastForLocation(10.5, 20.5, '2026-09-15');
    assert(calls === 2, 'A different date must not reuse the cached forecast');
}

export async function testGoldenHourHiddenForForecasts() {
    const now = Date.now();
    const status = getGoldenHourStatus({
        sunriseDate: new Date(now - 30 * 60 * 1000),
        sunsetDate: new Date(now + 8 * 3600000),
        forecastDate: '2026-09-12'
    });
    assert(status === null, 'Golden hour "now" must not be reported for a forecast');
}

export async function testFormatForecastLabelNamesTheWeekday() {
    assert(formatForecastLabel('2026-09-12') === 'Saturday morning forecast',
        `Got ${formatForecastLabel('2026-09-12')}`);
}

export async function testPlanDateIsClampedToForecastHorizon() {
    const now = new Date(2026, 8, 10, 12);
    assert(validatePlanDate('2026-12-31', now).date === '2026-09-25', 'Dates past the horizon clamp to today + 15');
    assert(validatePlanDate('2026-09-01', now).valid === false, 'Past dates are rejected');
}

export async function testSummarizeBirdingWindowReportsMaxPrecipProbability() {
    const hourly = hourlyFor('2026-09-12', {
        6: { t: 10, p: 95, c: 1, w: 5 },   // before sunrise, must be excluded
        7: { t: 10, p: 10, c: 1, w: 5 },
        8: { t: 10, p: 45, c: 1, w: 5 },
        9: { t: 10, p: 20, c: 1, w: 5 },
        11: { t: 10, p: 99, c: 1, w: 5 }   // after window, must be excluded
    });
    const summary = summarizeBirdingWindow(hourly, '2026-09-12T06:42');
    assert(summary.precipProbabilityMax === 45, `Expected max 45%, got ${summary.precipProbabilityMax}`);
}

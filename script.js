
/* ============================================
   SKYCAST - WEATHER INTELLIGENCE DASHBOARD
   Open-Meteo + GeoNames APIs
============================================ */

// ============================================
// API CONFIGURATION
// ============================================

const GEONAMES_USERNAME = "dhilip";

const GEONAMES_URL =
    "https://secure.geonames.org/searchJSON";

const OPEN_METEO_URL =
    "https://geocoding-api.open-meteo.com/v1/search";

const WEATHER_URL =
    "https://api.open-meteo.com/v1/forecast";


// ============================================
// DOM ELEMENTS
// ============================================

const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const searchBtn = document.getElementById("searchBtn");
const locationBtn = document.getElementById("locationBtn");
const searchResults = document.getElementById("searchResults");
const statusMessage = document.getElementById("statusMessage");
const themeBtn = document.getElementById("themeBtn");
const clearRecentBtn = document.getElementById("clearRecentBtn");


// ============================================
// HELPER FUNCTIONS
// ============================================

function setStatus(message, type = "normal") {
    statusMessage.textContent = message;
    statusMessage.className = "status-message";

    if (type === "error") {
        statusMessage.classList.add("error");
    }
}

function getCountryFlag(code) {
    if (!code || code.length !== 2) {
        return "🌍";
    }

    return String.fromCodePoint(
        ...code.toUpperCase().split("").map(
            char => 127397 + char.charCodeAt(0)
        )
    );
}

function weatherDescription(code) {

    const descriptions = {
        0: "Clear sky",
        1: "Mainly clear",
        2: "Partly cloudy",
        3: "Overcast",
        45: "Fog",
        48: "Depositing rime fog",
        51: "Light drizzle",
        53: "Moderate drizzle",
        55: "Dense drizzle",
        56: "Freezing drizzle",
        57: "Heavy freezing drizzle",
        61: "Slight rain",
        63: "Moderate rain",
        65: "Heavy rain",
        66: "Freezing rain",
        67: "Heavy freezing rain",
        71: "Slight snowfall",
        73: "Moderate snowfall",
        75: "Heavy snowfall",
        77: "Snow grains",
        80: "Rain showers",
        81: "Moderate rain showers",
        82: "Violent rain showers",
        85: "Snow showers",
        86: "Heavy snow showers",
        95: "Thunderstorm",
        96: "Thunderstorm with hail",
        99: "Heavy thunderstorm"
    };

    return descriptions[code] || "Weather unavailable";
}

function weatherEmoji(code, isDay = 1) {

    if (code === 0) {
        return isDay ? "☀️" : "🌙";
    }

    if (code === 1 || code === 2) {
        return isDay ? "🌤️" : "☁️";
    }

    if (code === 3) return "☁️";

    if (code === 45 || code === 48) return "🌫️";

    if (code >= 51 && code <= 67) return "🌧️";

    if (code >= 71 && code <= 77) return "❄️";

    if (code >= 80 && code <= 82) return "🌦️";

    if (code >= 85 && code <= 86) return "🌨️";

    if (code >= 95) return "⛈️";

    return "🌤️";
}

function formatDate(dateString, options = {}) {
    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        return "--";
    }

    return date.toLocaleDateString("en-IN", {
        ...options
    });
}

function formatTime(dateString) {

    if (!dateString) return "--:--";

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        return "--:--";
    }

    return date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}


// ============================================
// 1. OPEN-METEO CITY SEARCH
// ============================================

async function searchOpenMeteo(city) {

    const url =
        `${OPEN_METEO_URL}?name=${encodeURIComponent(city)}` +
        `&count=100&language=en&format=json`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Open-Meteo location search failed.");
    }

    const data = await response.json();

    return (data.results || []).map(place => ({
        name: place.name,
        admin1: place.admin1 || "",
        country: place.country || "",
        country_code: place.country_code || "",
        latitude: Number(place.latitude),
        longitude: Number(place.longitude),
        timezone: place.timezone || "auto",
        source: "Open-Meteo"
    }));
}


// ============================================
// 2. GEONAMES CITY AND TOWN SEARCH
// ============================================

async function searchGeoNames(city) {

    const params = new URLSearchParams({
        q: city,
        maxRows: "100",
        featureClass: "P",
        style: "FULL",
        username: GEONAMES_USERNAME
    });

    const response = await fetch(
        `${GEONAMES_URL}?${params.toString()}`
    );

    if (!response.ok) {
        throw new Error("GeoNames service unavailable.");
    }

    const data = await response.json();

    if (data.status) {
        throw new Error(
            data.status.message || "GeoNames API error."
        );
    }

    return (data.geonames || [])
        .filter(place =>
            Number.isFinite(Number(place.lat)) &&
            Number.isFinite(Number(place.lng))
        )
        .map(place => ({
            name: place.name,
            admin1: place.adminName1 || "",
            admin2: place.adminName2 || "",
            country: place.countryName || "",
            country_code: place.countryCode || "",
            latitude: Number(place.lat),
            longitude: Number(place.lng),
            timezone:
                place.timezone?.timeZoneId || "auto",
            source: "GeoNames"
        }));
}


// ============================================
// 3. COMBINE BOTH LOCATION DATABASES
// ============================================

async function searchCities(city) {

    const [openResult, geoResult] =
        await Promise.allSettled([
            searchOpenMeteo(city),
            searchGeoNames(city)
        ]);

    const openLocations =
        openResult.status === "fulfilled"
            ? openResult.value
            : [];

    const geoLocations =
        geoResult.status === "fulfilled"
            ? geoResult.value
            : [];

    if (
        openResult.status === "rejected" &&
        geoResult.status === "rejected"
    ) {
        throw new Error(
            "Both location services are unavailable. Please try again."
        );
    }

    const combined = [
        ...openLocations,
        ...geoLocations
    ];

    const unique = new Map();

    combined.forEach(place => {

        const key = [
            place.name.toLowerCase().trim(),
            place.country_code.toLowerCase(),
            place.latitude.toFixed(3),
            place.longitude.toFixed(3)
        ].join("|");

        if (!unique.has(key)) {
            unique.set(key, place);
        }
    });

    const results = Array.from(unique.values());

    const query = city.toLowerCase().trim();

    // Prioritize exact and prefix matches
    results.sort((a, b) => {

        const aName = a.name.toLowerCase();
        const bName = b.name.toLowerCase();

        const aExact = aName === query;
        const bExact = bName === query;

        if (aExact !== bExact) {
            return aExact ? -1 : 1;
        }

        const aStart = aName.startsWith(query);
        const bStart = bName.startsWith(query);

        if (aStart !== bStart) {
            return aStart ? -1 : 1;
        }

        // Prefer Indian results when query mentions India
        const indiaQuery = /\bindia\b|\btamil nadu\b/i.test(city);

        if (indiaQuery) {
            const aIndia = a.country_code === "IN";
            const bIndia = b.country_code === "IN";

            if (aIndia !== bIndia) {
                return aIndia ? -1 : 1;
            }
        }

        return 0;
    });

    return results;
}


// ============================================
// 4. SEARCH RESULT DISPLAY
// ============================================

function createCityItem(city) {

    const button = document.createElement("button");

    button.type = "button";
    button.className = "result-item";

    const details = document.createElement("span");
    details.className = "result-details";

    const name = document.createElement("strong");

    name.textContent =
        `${getCountryFlag(city.country_code)} ${city.name}`;

    const location = document.createElement("small");

    location.textContent = [
        city.admin2,
        city.admin1,
        city.country
    ].filter(Boolean).join(", ");

    details.append(name, location);

    const arrow = document.createElement("span");
    arrow.className = "result-arrow";
    arrow.textContent = "→";

    button.append(details, arrow);

    button.addEventListener("click", () => {

        cityInput.value = city.name;
        searchResults.hidden = true;

        loadWeather(city);
    });

    return button;
}

function displaySearchResults(cities) {

    searchResults.replaceChildren();

    searchResults.hidden = false;

    const heading = document.createElement("p");

    heading.className = "search-dropdown-heading";
    heading.textContent =
        `MATCHING LOCATIONS (${cities.length})`;

    searchResults.appendChild(heading);

    if (!cities.length) {

        const empty = document.createElement("div");

        empty.className = "empty-search";
        empty.textContent = "No matching locations found.";

        searchResults.appendChild(empty);
        return;
    }

    cities.slice(0, 20).forEach(city => {

        searchResults.appendChild(
            createCityItem(city)
        );
    });
}


// ============================================
// 5. AUTOCOMPLETE SEARCH
// ============================================

let searchTimer;
let autocompleteRequest = 0;

cityInput.addEventListener("input", () => {

    clearTimeout(searchTimer);

    const query = cityInput.value.trim();

    if (query.length < 2) {

        searchResults.hidden = true;

        if (!query) {
            displayRecentSearches();
        }

        return;
    }

    searchResults.replaceChildren();

    const loading = document.createElement("div");

    loading.className = "search-loading";
    loading.textContent = "Searching worldwide locations...";

    searchResults.appendChild(loading);
    searchResults.hidden = false;

    searchTimer = setTimeout(async () => {

        const requestId = ++autocompleteRequest;

        try {

            const cities = await searchCities(query);

            if (requestId !== autocompleteRequest) {
                return;
            }

            displaySearchResults(cities);

        } catch (error) {

            if (requestId !== autocompleteRequest) {
                return;
            }

            searchResults.replaceChildren();

            const message = document.createElement("div");

            message.className = "empty-search";
            message.textContent = error.message;

            searchResults.appendChild(message);
        }

    }, 450);
});


// ============================================
// 6. FORM SUBMISSION
// ============================================

searchForm.addEventListener("submit", async event => {

    event.preventDefault();

    const query = cityInput.value.trim();

    if (!query) {
        setStatus("Please enter a city or town name.", "error");
        cityInput.focus();
        return;
    }

    if (query.length < 2) {
        setStatus("Enter at least two characters.", "error");
        return;
    }

    clearTimeout(searchTimer);

    autocompleteRequest++;

    searchBtn.disabled = true;
    searchBtn.textContent = "Searching...";

    searchResults.hidden = true;

    try {

        setStatus("Searching worldwide location databases...");

        const cities = await searchCities(query);

        if (!cities.length) {
            throw new Error(
                "Location not found. Try adding its state or country."
            );
        }

        const normalizedQuery = query.toLowerCase();

        const exactMatch = cities.find(city =>
            city.name.toLowerCase() === normalizedQuery
        );

        if (exactMatch) {

            await loadWeather(exactMatch);

        } else if (cities.length === 1) {

            await loadWeather(cities[0]);

        } else {

            displaySearchResults(cities);

            setStatus(
                "Select the correct location from the suggestions."
            );
        }

    } catch (error) {

        setStatus(error.message, "error");

    } finally {

        searchBtn.disabled = false;
        searchBtn.innerHTML = 'Search <span>→</span>';
    }
});


// ============================================
// 7. FETCH LIVE WEATHER
// ============================================

async function fetchWeather(latitude, longitude) {

    const params = new URLSearchParams({

        latitude: latitude,
        longitude: longitude,

        current: [
            "temperature_2m",
            "relative_humidity_2m",
            "apparent_temperature",
            "is_day",
            "precipitation",
            "weather_code",
            "pressure_msl",
            "wind_speed_10m",
            "wind_direction_10m",
            "uv_index",
            "visibility"
        ].join(","),

        hourly: [
            "temperature_2m",
            "precipitation_probability",
            "weather_code"
        ].join(","),

        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min",
            "precipitation_probability_max",
            "sunrise",
            "sunset",
            "uv_index_max"
        ].join(","),

        timezone: "auto",
        forecast_days: "5"
    });

    const response = await fetch(
        `${WEATHER_URL}?${params.toString()}`
    );

    if (!response.ok) {
        throw new Error("Unable to retrieve weather data.");
    }

    return await response.json();
}


// ============================================
// 8. LOAD WEATHER FOR SELECTED LOCATION
// ============================================

async function loadWeather(city) {

    if (
        !Number.isFinite(city.latitude) ||
        !Number.isFinite(city.longitude)
    ) {
        setStatus("Invalid location coordinates.", "error");
        return;
    }

    try {

        setStatus(
            `Loading live weather for ${city.name}...`
        );

        const data = await fetchWeather(
            city.latitude,
            city.longitude
        );

        updateCurrentWeather(city, data);
        updateHighlights(data);
        updateForecast(data);
        updateHourlyForecast(data);

        saveRecentCity(city);

        cityInput.value = city.name;

        setStatus(
            `Weather successfully updated for ${city.name}.`
        );

    } catch (error) {

        setStatus(error.message, "error");

    }
}


// ============================================
// 9. UPDATE CURRENT WEATHER CARD
// ============================================

function updateCurrentWeather(city, data) {

    const current = data.current;
    const daily = data.daily;

    document.getElementById("cityName").textContent =
        city.name;

    document.getElementById("locationName").textContent =
        [
            city.admin2,
            city.admin1,
            city.country
        ].filter(Boolean).join(", ");

    document.getElementById("temperature").textContent =
        Math.round(current.temperature_2m);

    document.getElementById("feelsLike").textContent =
        `${Math.round(current.apparent_temperature)}°C`;

    document.getElementById("description").textContent =
        weatherDescription(current.weather_code);

    document.getElementById("weatherIcon").textContent =
        weatherEmoji(
            current.weather_code,
            current.is_day
        );

    document.getElementById("currentDate").textContent =
        formatDate(current.time, {
            weekday: "long",
            month: "short",
            day: "numeric"
        });

    document.getElementById("highTemp").textContent =
        `${Math.round(daily.temperature_2m_max[0])}°`;

    document.getElementById("lowTemp").textContent =
        `${Math.round(daily.temperature_2m_min[0])}°`;

    document.getElementById("rainChance").textContent =
        `${daily.precipitation_probability_max[0] ?? 0}%`;

    document.getElementById("heroWind").textContent =
        `${Math.round(current.wind_speed_10m)} km/h`;
}


// ============================================
// 10. UPDATE WEATHER HIGHLIGHTS
// ============================================

function updateHighlights(data) {

    const current = data.current;

    document.getElementById("humidity").textContent =
        `${current.relative_humidity_2m}%`;

    document.getElementById("windSpeed").textContent =
        `${Math.round(current.wind_speed_10m)} km/h`;

    document.getElementById("visibility").textContent =
        `${(current.visibility / 1000).toFixed(1)} km`;

    document.getElementById("pressure").textContent =
        `${Math.round(current.pressure_msl)} hPa`;

    const uv = current.uv_index ?? 0;

    document.getElementById("uvIndex").textContent =
        uv.toFixed(1);

    let uvText = "Low";

    if (uv >= 3 && uv < 6) uvText = "Moderate";
    else if (uv >= 6 && uv < 8) uvText = "High";
    else if (uv >= 8 && uv < 11) uvText = "Very High";
    else if (uv >= 11) uvText = "Extreme";

    document.getElementById("uvLabel").textContent =
        uvText;

    document.getElementById("precipitation").textContent =
        `${current.precipitation} mm`;

    document.getElementById("sunrise").textContent =
        formatTime(data.daily.sunrise[0]);

    document.getElementById("sunset").textContent =
        formatTime(data.daily.sunset[0]);
}


// ============================================
// 11. FIVE-DAY FORECAST
// ============================================

function updateForecast(data) {

    const grid = document.getElementById("forecastGrid");

    grid.replaceChildren();

    const daily = data.daily;

    daily.time.forEach((date, index) => {

        const card = document.createElement("article");

        card.className = "forecast-card";

        const day = document.createElement("p");
        day.className = "forecast-day";

        day.textContent =
            index === 0
                ? "Today"
                : formatDate(date, { weekday: "short" });

        const icon = document.createElement("span");
        icon.className = "forecast-icon";

        icon.textContent = weatherEmoji(
            daily.weather_code[index]
        );

        const condition = document.createElement("p");
        condition.className = "forecast-condition";

        condition.textContent =
            weatherDescription(daily.weather_code[index]);

        const temperatures = document.createElement("div");
        temperatures.className = "forecast-temperatures";

        const high = document.createElement("strong");
        high.textContent =
            `${Math.round(daily.temperature_2m_max[index])}°`;

        const low = document.createElement("span");
        low.textContent =
            `${Math.round(daily.temperature_2m_min[index])}°`;

        temperatures.append(high, low);

        const rain = document.createElement("p");
        rain.className = "forecast-rain";

        rain.textContent =
            `☂ ${daily.precipitation_probability_max[index] ?? 0}%`;

        card.append(
            day,
            icon,
            condition,
            temperatures,
            rain
        );

        grid.appendChild(card);
    });
}


// ============================================
// 12. HOURLY FORECAST
// ============================================

function updateHourlyForecast(data) {

    const grid = document.getElementById("hourlyGrid");

    grid.replaceChildren();

    const hourly = data.hourly;
    const currentTime = new Date(data.current.time);

    let startIndex = hourly.time.findIndex(time =>
        new Date(time) >= currentTime
    );

    if (startIndex < 0) startIndex = 0;

    const endIndex = Math.min(
        startIndex + 6,
        hourly.time.length
    );

    for (let i = startIndex; i < endIndex; i++) {

        const card = document.createElement("article");
        card.className = "hourly-card";

        const time = document.createElement("p");
        time.className = "hourly-time";
        time.textContent = formatTime(hourly.time[i]);

        const icon = document.createElement("span");
        icon.className = "hourly-icon";
        icon.textContent = weatherEmoji(
            hourly.weather_code[i]
        );

        const temp = document.createElement("p");
        temp.className = "hourly-temp";
        temp.textContent =
            `${Math.round(hourly.temperature_2m[i])}°`;

        const rain = document.createElement("p");
        rain.className = "hourly-rain";
        rain.textContent =
            `☂ ${hourly.precipitation_probability[i] ?? 0}%`;

        card.append(time, icon, temp, rain);

        grid.appendChild(card);
    }
}


// ============================================
// 13. SAVE RECENT SEARCHES
// ============================================

function saveRecentCity(city) {

    try {

        let recent = JSON.parse(
            localStorage.getItem("skycastRecent") || "[]"
        );

        recent = recent.filter(item =>
            !(
                item.name.toLowerCase() === city.name.toLowerCase() &&
                item.country_code === city.country_code &&
                Math.abs(item.latitude - city.latitude) < 0.01 &&
                Math.abs(item.longitude - city.longitude) < 0.01
            )
        );

        recent.unshift({
            name: city.name,
            admin1: city.admin1 || "",
            admin2: city.admin2 || "",
            country: city.country || "",
            country_code: city.country_code || "",
            latitude: city.latitude,
            longitude: city.longitude,
            timezone: city.timezone || "auto"
        });

        localStorage.setItem(
            "skycastRecent",
            JSON.stringify(recent.slice(0, 6))
        );

        displayRecentSearches();

    } catch (error) {
        console.warn("Unable to save recent searches.", error);
    }
}


// ============================================
// 14. DISPLAY RECENT SEARCHES
// ============================================

function displayRecentSearches() {

    const list = document.getElementById("recentList");

    list.replaceChildren();

    let recent = [];

    try {
        recent = JSON.parse(
            localStorage.getItem("skycastRecent") || "[]"
        );
    } catch {
        recent = [];
    }

    if (!recent.length) {

        const empty = document.createElement("p");

        empty.className = "empty-recent";
        empty.textContent = "No recent searches yet.";

        list.appendChild(empty);
        return;
    }

    recent.forEach(city => {

        const button = document.createElement("button");

        button.className = "recent-item";
        button.type = "button";

        const flag = document.createElement("span");
        flag.className = "recent-flag";

        flag.textContent =
            getCountryFlag(city.country_code);

        const details = document.createElement("span");
        details.className = "recent-details";

        const name = document.createElement("strong");
        name.textContent = city.name;

        const country = document.createElement("small");

        country.textContent = [
            city.admin1,
            city.country
        ].filter(Boolean).join(", ");

        details.append(name, country);

        button.append(flag, details);

        button.addEventListener("click", () => {
            cityInput.value = city.name;
            loadWeather(city);
        });

        list.appendChild(button);
    });
}


// ============================================
// 15. CLEAR RECENT SEARCHES
// ============================================

clearRecentBtn.addEventListener("click", () => {

    localStorage.removeItem("skycastRecent");

    displayRecentSearches();

    setStatus("Recent searches cleared.");
});


// ============================================
// 16. MY CURRENT LOCATION
// ============================================

locationBtn.addEventListener("click", () => {

    if (!navigator.geolocation) {
        setStatus(
            "Geolocation is not supported by this browser.",
            "error"
        );
        return;
    }

    locationBtn.disabled = true;
    locationBtn.textContent = "Locating...";

    setStatus("Getting your current location...");

    navigator.geolocation.getCurrentPosition(

        async position => {

            try {

                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;

                // Reverse geocode through GeoNames
                const params = new URLSearchParams({
                    lat: latitude,
                    lng: longitude,
                    username: GEONAMES_USERNAME
                });

                const response = await fetch(
                    `https://secure.geonames.org/findNearbyPlaceNameJSON?${params}`
                );

                const data = await response.json();

                if (data.status) {
                    throw new Error(data.status.message);
                }

                const place = data.geonames?.[0];

                const city = {
                    name: place?.name || "My Location",
                    admin1: place?.adminName1 || "",
                    admin2: place?.adminName2 || "",
                    country: place?.countryName || "",
                    country_code: place?.countryCode || "",
                    latitude,
                    longitude,
                    timezone: "auto"
                };

                await loadWeather(city);

            } catch (error) {

                setStatus(
                    "Unable to identify your location. Please search manually.",
                    "error"
                );

            } finally {

                locationBtn.disabled = false;
                locationBtn.innerHTML = "◎ <span>My Location</span>";

            }
        },

        error => {

            let message = "Unable to get your location.";

            if (error.code === 1) {
                message = "Please allow location permission in your browser.";
            } else if (error.code === 2) {
                message = "Your current location is unavailable.";
            } else if (error.code === 3) {
                message = "Location request timed out.";
            }

            setStatus(message, "error");

            locationBtn.disabled = false;
            locationBtn.innerHTML = "◎ <span>My Location</span>";
        },

        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 300000
        }
    );
});


// ============================================
// 17. DARK MODE
// ============================================

themeBtn.addEventListener("click", () => {

    document.body.classList.toggle("dark");

    const darkMode =
        document.body.classList.contains("dark");

    localStorage.setItem(
        "skycastDarkMode",
        darkMode ? "true" : "false"
    );

    themeBtn.textContent = darkMode ? "☀" : "☾";
});

function loadTheme() {

    const darkMode =
        localStorage.getItem("skycastDarkMode") === "true";

    document.body.classList.toggle("dark", darkMode);

    themeBtn.textContent = darkMode ? "☀" : "☾";
}


// ============================================
// 18. SEARCH RECENT LOCATIONS ON INPUT FOCUS
// ============================================

cityInput.addEventListener("focus", () => {

    if (!cityInput.value.trim()) {
        displayRecentSearches();
    }
});

document.addEventListener("click", event => {

    if (
        !searchResults.contains(event.target) &&
        !cityInput.contains(event.target)
    ) {
        searchResults.hidden = true;
    }
});


// ============================================
// 19. INITIALIZE SKYCAST
// ============================================

async function initializeSkycast() {

    loadTheme();

    displayRecentSearches();

    // Default starting location
    const defaultCity = {
        name: "Coimbatore",
        admin1: "Tamil Nadu",
        country: "India",
        country_code: "IN",
        latitude: 11.0168,
        longitude: 76.9558,
        timezone: "Asia/Kolkata"
    };

    await loadWeather(defaultCity);
}

initializeSkycast();

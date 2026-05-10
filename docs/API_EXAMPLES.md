# API examples

## Get current weather + hourly + daily

```http
GET /v1/weather?lat=36.806&lon=10.181&lang=de&units.temperature=c
```

```json
{
  "units":  { "temperature": "c", "wind": "kmh", "precipitation": "mm", "pressure": "hpa", "distance": "km" },
  "locale": "de",
  "place": {
    "id": 2464470, "name": "Tunis", "country": "Tunisia", "countryCode": "TN",
    "admin1": "Tunis", "timezone": "Africa/Tunis", "lat": 36.8065, "lon": 10.1815
  },
  "current": {
    "observedAt": "2026-05-10T16:30:00Z",
    "temperature": 24.3, "feelsLike": 23.7, "humidity": 56,
    "windSpeed": 11.2, "windDirection": { "degrees": 25, "cardinal": "NNE" },
    "condition": "clear-day", "icon": "sun", "isDay": true
  },
  "hourly": [/* 48 entries */],
  "daily":  [/* 7 entries  */],
  "meta":   { "source": "open-meteo", "ageSeconds": 32, "stale": false, "fallbackChain": ["open-meteo"] }
}
```

## Search places

```http
GET /v1/places/search?q=Mün&lang=de&limit=5
```

```json
[
  {
    "id": 2867714, "name": "München", "asciiName": "Munich",
    "countryCode": "DE", "country": "Germany",
    "admin1": "Bavaria", "population": 1488202,
    "timezone": "Europe/Berlin", "lat": 48.137, "lon": 11.575,
    "popularity": 1488202
  },
  /* … */
]
```

## AI summary

```http
POST /v1/ai/summary
{ "placeId": 2464470, "locale": "de", "audience": "outdoor" }
```

```json
{
  "text": "Heute klar bei 24°C, leichte Brise aus Nordost — perfekt für Outdoor-Sport. Der UV-Index ist hoch, Sonnencreme nicht vergessen.",
  "ageSeconds": 0
}
```

## Alerts at a point

```http
GET /v1/alerts?lat=48.13&lon=11.57
```

```json
[
  {
    "id": "f4e1…", "source": "DWD", "severity": "moderate",
    "category": "thunderstorm", "certainty": "likely",
    "startsAt": "2026-05-10T17:00:00Z", "endsAt": "2026-05-10T22:00:00Z",
    "headline": "Gewitter mit Starkregen", "body": "…", "areas": ["München"]
  }
]
```

## Health

```http
GET /v1/health
```

```json
{
  "status": "ok",
  "info": {
    "redis":     { "status": "up" },
    "providers": { "status": "up", "detail": {
      "open-meteo":     { "ok": true,  "p95Ms": 180, "errorRate": 0.0 },
      "openweathermap": { "ok": false, "p95Ms": 0,   "errorRate": 0.0 },
      "weatherapi":     { "ok": false, "p95Ms": 0,   "errorRate": 0.0 }
    }}
  }
}
```

# Component tree

## Web (Next.js)

```
RootLayout (app/layout.tsx)
└─ LocaleLayout (app/[locale]/layout.tsx)
   └─ Providers (theme, intl, query, api)
      ├─ HomePage  (app/[locale]/page.tsx)
      │  └─ HomeDashboard (client)
      │     ├─ AnimatedBackground          ← @weatherlyx/ui
      │     ├─ AppHeader
      │     │  └─ CitySearchTrigger
      │     │     └─ CitySearchSheet
      │     │        └─ usePlaceSearch     ← @weatherlyx/api
      │     ├─ CurrentWeather              ← @weatherlyx/ui
      │     ├─ HourlyStrip                 ← @weatherlyx/ui
      │     ├─ DailyGrid                   ← @weatherlyx/ui
      │     └─ AiSummaryCard
      │        └─ useAiSummary             ← @weatherlyx/api
      │
      ├─ CityPage    (app/[locale]/[city]/page.tsx)
      │  └─ ForecastDetail
      │     ├─ CurrentWeather
      │     ├─ HourlyChart
      │     ├─ DailyGrid
      │     ├─ AirQualityCard
      │     ├─ UvCard
      │     ├─ SunMoonCard
      │     └─ AlertsList
      │
      ├─ RadarPage   (app/[locale]/radar/page.tsx)
      │  └─ RadarMap (MapLibre + layer toggles)
      │
      └─ ComparePage (app/[locale]/compare/page.tsx)
         └─ CompareGrid (n × ForecastSummary)
```

## Mobile (Flutter)

```
WeatherlyXApp (app/app.dart)
├─ HomeScreen
│  ├─ AnimatedWeatherBackground
│  ├─ AppBar (search, radar, settings)
│  ├─ GlassCard (current)
│  ├─ HourlyStrip
│  ├─ DailyGrid
│  └─ AiSummaryCard
├─ SearchScreen
│  └─ TextField + ListView (debounced)
├─ ForecastScreen   (per place)
├─ RadarScreen      (MapLibreMap)
└─ SettingsScreen   (units, language, theme)
```

## Backend (NestJS)

```
AppModule
├─ ConfigModule
├─ ThrottlerModule
├─ DbModule (PgService)
├─ CacheModule (RedisService)
├─ ProvidersModule
│  ├─ OpenMeteoProvider
│  ├─ OpenWeatherMapProvider
│  ├─ WeatherApiProvider
│  ├─ TomorrowIoProvider
│  ├─ MeteomaticsProvider
│  └─ ProviderRouterService
├─ LocationsModule
│  ├─ LocationsService (search/byId/nearest)
│  └─ LocationsController
├─ WeatherModule
│  ├─ WeatherService
│  └─ WeatherController
├─ AlertsModule
│  ├─ AlertsService
│  └─ AlertsController
├─ AiModule
│  ├─ AiSummaryService
│  └─ AiController
├─ AuthModule (JWT, scrypt)
└─ HealthModule
```

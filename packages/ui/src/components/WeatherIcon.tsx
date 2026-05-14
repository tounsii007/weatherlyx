import type { WeatherConditionCode } from '@weatherlyx/shared';
import {
  Sun, Moon, Cloud, CloudSun, CloudMoon, Cloudy, CloudFog, CloudDrizzle,
  CloudRain, CloudLightning, CloudSnow, CloudHail, Tornado, Wind,
  CircleHelp,
} from 'lucide-react';
import type { ComponentProps, ReactElement } from 'react';

// React 19 deprecated the global `JSX` namespace; use `ReactElement` instead.
const map: Record<WeatherConditionCode, (p: ComponentProps<typeof Sun>) => ReactElement> = {
  'clear-day':           (p) => <Sun {...p} />,
  'clear-night':         (p) => <Moon {...p} />,
  'partly-cloudy-day':   (p) => <CloudSun {...p} />,
  'partly-cloudy-night': (p) => <CloudMoon {...p} />,
  cloudy:                (p) => <Cloud {...p} />,
  overcast:              (p) => <Cloudy {...p} />,
  fog:                   (p) => <CloudFog {...p} />,
  drizzle:               (p) => <CloudDrizzle {...p} />,
  rain:                  (p) => <CloudRain {...p} />,
  'heavy-rain':          (p) => <CloudRain {...p} />,
  sleet:                 (p) => <CloudHail {...p} />,
  snow:                  (p) => <CloudSnow {...p} />,
  'heavy-snow':          (p) => <CloudSnow {...p} />,
  thunderstorm:          (p) => <CloudLightning {...p} />,
  'thunderstorm-rain':   (p) => <CloudLightning {...p} />,
  hail:                  (p) => <CloudHail {...p} />,
  tornado:               (p) => <Tornado {...p} />,
  hurricane:             (p) => <Tornado {...p} />,
  wind:                  (p) => <Wind {...p} />,
  dust:                  (p) => <CloudFog {...p} />,
  haze:                  (p) => <CloudFog {...p} />,
  unknown:               (p) => <CircleHelp {...p} />,
};

export interface WeatherIconProps extends ComponentProps<typeof Sun> {
  code: WeatherConditionCode;
}

export function WeatherIcon({ code, ...rest }: WeatherIconProps) {
  const C = map[code] ?? map.unknown;
  return <C {...rest} />;
}

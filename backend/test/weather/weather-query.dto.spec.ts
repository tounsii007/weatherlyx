import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { WeatherQueryDto } from '../../src/weather/dto/weather-query.dto.js';

function parse(query: Record<string, string>): WeatherQueryDto {
  const dto = plainToInstance(WeatherQueryDto, query, { enableImplicitConversion: true });
  const errs = validateSync(dto, { whitelist: true });
  if (errs.length) throw new Error(JSON.stringify(errs, null, 2));
  return dto;
}

describe('WeatherQueryDto.units shorthand', () => {
  it('expands `metric` preset', () => {
    const dto = parse({ lat: '36.8', lon: '10.18', units: 'metric' });
    expect(dto.units).toEqual({
      temperature: 'c', wind: 'kmh', precipitation: 'mm', pressure: 'hpa', distance: 'km',
    });
  });

  it('expands `imperial` preset', () => {
    const dto = parse({ lat: '36.8', lon: '10.18', units: 'imperial' });
    expect(dto.units).toEqual({
      temperature: 'f', wind: 'mph', precipitation: 'in', pressure: 'inhg', distance: 'mi',
    });
  });

  it('expands positional CSV', () => {
    const dto = parse({ lat: '36.8', lon: '10.18', units: 'c,kmh,in,hpa,mi' });
    expect(dto.units).toEqual({
      temperature: 'c', wind: 'kmh', precipitation: 'in', pressure: 'hpa', distance: 'mi',
    });
  });

  it('leaves units undefined when omitted', () => {
    const dto = parse({ lat: '36.8', lon: '10.18' });
    expect(dto.units).toBeUndefined();
  });
});

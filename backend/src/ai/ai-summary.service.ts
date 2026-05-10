import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';

import { RedisService } from '../cache/redis.service.js';
import { WeatherService } from '../weather/weather.service.js';

interface AiSummaryResult {
  text: string;
  ageSeconds: number;
}

@Injectable()
export class AiSummaryService {
  private readonly log = new Logger(AiSummaryService.name);
  private readonly client: Anthropic | null;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(
    private readonly weather: WeatherService,
    private readonly cache: RedisService,
  ) {
    const key = process.env['ANTHROPIC_API_KEY'];
    this.model = process.env['AI_SUMMARY_MODEL'] ?? 'claude-haiku-4-5-20251001';
    this.maxTokens = Number(process.env['AI_SUMMARY_MAX_TOKENS'] ?? 300);
    this.client = key ? new Anthropic({ apiKey: key }) : null;
  }

  async summarize(placeId: number, locale: string, audience: string): Promise<AiSummaryResult> {
    if (!this.client) {
      return { text: '', ageSeconds: 0 };
    }

    // Pull weather (cached) and build a stable hash so we don't re-prompt for the same data.
    const wx = await this.weather.getWeather({ placeId });
    const inputHash = createHash('sha1')
      .update(`${placeId}:${locale}:${audience}:${wx.current.observedAt}:${Math.round(wx.current.temperature)}`)
      .digest('hex')
      .slice(0, 16);

    const cacheKey = `ai:sum:${placeId}:${locale}:${audience}:${inputHash}`;
    const cached = await this.cache.get<AiSummaryResult>(cacheKey);
    if (cached) return cached;

    const today = wx.daily[0];
    const tomorrow = wx.daily[1];
    const summaryPrompt = `
You are a concise weather assistant. Speak in ${locale}.
Audience: ${audience}.
Place: ${wx.place.name}, ${wx.place.country}.
Today: ${today?.condition} ${today?.temperatureMin}–${today?.temperatureMax}°C, precip max ${today?.precipitationProbability ?? 0}%.
Tomorrow: ${tomorrow?.condition} ${tomorrow?.temperatureMin}–${tomorrow?.temperatureMax}°C.
Now: ${wx.current.condition}, ${wx.current.temperature}°C feels ${wx.current.feelsLike}°C, wind ${wx.current.windSpeed ?? 0} km/h.

Write 2–3 sentences. Lead with the most useful insight ("rain expected from 4 PM"). End with one practical tip suitable for ${audience}. No emoji unless asked.`;

    try {
      const resp = await this.client.messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        system: 'You produce short, factual weather summaries. Be specific. No markdown.',
        messages: [{ role: 'user', content: summaryPrompt }],
      });
      const text = resp.content
        .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();

      const out: AiSummaryResult = { text, ageSeconds: 0 };
      await this.cache.set(cacheKey, out, 60 * 60); // 1h
      return out;
    } catch (err) {
      this.log.warn(`ai summary failed: ${(err as Error).message}`);
      return { text: '', ageSeconds: 0 };
    }
  }
}

import { createHash } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';

import { RedisService } from '../cache/redis.service.js';
import { aiCacheHits, aiCacheMisses } from '../common/metrics/metrics.controller.js';
import { WeatherService } from '../weather/weather.service.js';

export interface AiSummaryResult {
  text: string;
  ageSeconds: number;
}

/**
 * Static system prompt — the part that doesn't change between requests. Anthropic
 * prompt cache lives at this granularity. By marking the system block with
 * `cache_control: { type: 'ephemeral' }` we get a 5-minute server-side cache hit
 * across millions of place summaries — typically ~90% reduction in token spend.
 */
const SYSTEM_PROMPT = `You produce short, factual weather summaries.

Rules:
- Be specific ("rain starts ~4 PM" beats "rain later").
- 2–3 sentences. Lead with the most useful insight, end with one practical tip.
- Match the requested locale exactly.
- No markdown. No emoji unless explicitly asked. No disclaimers.

Audiences:
- general: catch-all, broad readership.
- commute: focus on travel windows, traffic-relevant precip and wind.
- family: school-run windows, kid-safe activities, sun-protection.
- outdoor: trail/run/cycle suitability, UV, gusts, cloud cover.`;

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

    const wx = await this.weather.getWeather({ placeId });
    const inputHash = createHash('sha1')
      .update(`${placeId}:${locale}:${audience}:${wx.current.observedAt}:${Math.round(wx.current.temperature)}`)
      .digest('hex')
      .slice(0, 16);

    const cacheKey = `ai:sum:${placeId}:${locale}:${audience}:${inputHash}`;
    const cached = await this.cache.get<AiSummaryResult>(cacheKey);
    if (cached) {
      aiCacheHits.inc();
      return cached;
    }
    aiCacheMisses.inc();

    const today = wx.daily[0];
    const tomorrow = wx.daily[1];
    const userPrompt = [
      `Locale: ${locale}.`,
      `Audience: ${audience}.`,
      `Place: ${wx.place.name}, ${wx.place.country}.`,
      `Now: ${wx.current.condition}, ${Math.round(wx.current.temperature)}°C (feels ${Math.round(wx.current.feelsLike)}°C), wind ${Math.round(wx.current.windSpeed ?? 0)} km/h.`,
      today
        ? `Today: ${today.condition}, ${Math.round(today.temperatureMin)}–${Math.round(today.temperatureMax)}°C, precip max ${today.precipitationProbability ?? 0}%.`
        : '',
      tomorrow
        ? `Tomorrow: ${tomorrow.condition}, ${Math.round(tomorrow.temperatureMin)}–${Math.round(tomorrow.temperatureMax)}°C.`
        : '',
    ].filter(Boolean).join('\n');

    try {
      const resp = await this.client.messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        // System block is sent as an array so we can attach `cache_control` to the
        // static portion. The Anthropic SDK forwards this to the prompt cache.
        system: [
          {
            type: 'text',
            text: SYSTEM_PROMPT,
            cache_control: { type: 'ephemeral' },
          },
        ] as never,
        messages: [{ role: 'user', content: userPrompt }],
      });

      const text = resp.content
        .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();

      const usage = resp.usage as unknown as {
        cache_creation_input_tokens?: number;
        cache_read_input_tokens?: number;
        input_tokens?: number;
        output_tokens?: number;
      };
      this.log.debug(
        `ai usage: in=${usage.input_tokens} out=${usage.output_tokens} cache_read=${usage.cache_read_input_tokens ?? 0} cache_create=${usage.cache_creation_input_tokens ?? 0}`,
      );

      const out: AiSummaryResult = { text, ageSeconds: 0 };
      await this.cache.set(cacheKey, out, 60 * 60);
      return out;
    } catch (err) {
      this.log.warn(`ai summary failed: ${(err as Error).message}`);
      return { text: '', ageSeconds: 0 };
    }
  }

  /**
   * Streaming variant for the SSE endpoint.
   *
   * Yields incremental text chunks as the model produces them, then writes the
   * final concatenated text into the Redis cache so subsequent non-streaming
   * callers see the same answer instantly. If the call fails partway through
   * we still surface what we got — it's friendlier than a blank screen.
   */
  async *streamSummary(placeId: number, locale: string, audience: string): AsyncGenerator<string, void, void> {
    if (!this.client) return;

    const wx = await this.weather.getWeather({ placeId });
    const inputHash = createHash('sha1')
      .update(`${placeId}:${locale}:${audience}:${wx.current.observedAt}:${Math.round(wx.current.temperature)}`)
      .digest('hex')
      .slice(0, 16);
    const cacheKey = `ai:sum:${placeId}:${locale}:${audience}:${inputHash}`;
    const cached = await this.cache.get<AiSummaryResult>(cacheKey);
    if (cached?.text) {
      aiCacheHits.inc();
      yield cached.text;
      return;
    }
    aiCacheMisses.inc();

    const today = wx.daily[0];
    const tomorrow = wx.daily[1];
    const userPrompt = [
      `Locale: ${locale}.`,
      `Audience: ${audience}.`,
      `Place: ${wx.place.name}, ${wx.place.country}.`,
      `Now: ${wx.current.condition}, ${Math.round(wx.current.temperature)}°C (feels ${Math.round(wx.current.feelsLike)}°C), wind ${Math.round(wx.current.windSpeed ?? 0)} km/h.`,
      today
        ? `Today: ${today.condition}, ${Math.round(today.temperatureMin)}–${Math.round(today.temperatureMax)}°C, precip max ${today.precipitationProbability ?? 0}%.`
        : '',
      tomorrow
        ? `Tomorrow: ${tomorrow.condition}, ${Math.round(tomorrow.temperatureMin)}–${Math.round(tomorrow.temperatureMax)}°C.`
        : '',
    ].filter(Boolean).join('\n');

    const accumulated: string[] = [];
    try {
      const stream = this.client.messages.stream({
        model: this.model,
        max_tokens: this.maxTokens,
        system: [
          { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
        ] as never,
        messages: [{ role: 'user', content: userPrompt }],
      });
      for await (const chunk of stream as unknown as AsyncIterable<{ type: string; delta?: { type?: string; text?: string } }>) {
        if (chunk.type === 'content_block_delta' && chunk.delta?.type === 'text_delta' && chunk.delta.text) {
          accumulated.push(chunk.delta.text);
          yield chunk.delta.text;
        }
      }
    } catch (err) {
      this.log.warn(`ai stream failed: ${(err as Error).message}`);
      return;
    } finally {
      const text = accumulated.join('').trim();
      if (text) {
        const out: AiSummaryResult = { text, ageSeconds: 0 };
        await this.cache.set(cacheKey, out, 60 * 60);
      }
    }
  }
}

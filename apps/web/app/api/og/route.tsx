import { ImageResponse } from 'next/og';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Per-place OG card image. Linked from CityPage `generateMetadata`.
 *
 * Output: 1200×630, edge-rendered, cacheable for an hour.
 *
 * Querystring:
 *   ?id=2464470&locale=de       → fetches weather for placeId=2464470
 */
export const runtime = 'edge';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  const locale = searchParams.get('locale') ?? 'en';
  if (!id) return new NextResponse('missing id', { status: 400 });

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  let placeName = '';
  let country = '';
  let temperature = '—';
  let conditionLabel = '';
  let bg = ['#0ea5e9', '#0f172a'];
  try {
    const r = await fetch(`${apiBase}/v1/weather?placeId=${id}&lang=${locale}`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) {
      const wx = await r.json();
      placeName = wx.place.name;
      country = wx.place.country;
      temperature = `${Math.round(wx.current.temperature)}°`;
      conditionLabel = wx.current.condition;
      bg = pickBg(conditionLabel);
    }
  } catch {/* fall through */}

  return new ImageResponse(
    (
      <div
        style={{
          height: '100%', width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
          padding: 64, color: 'white', fontFamily: 'system-ui',
          background: `linear-gradient(140deg, ${bg[0]}, ${bg[1]})`,
        }}
      >
        <div style={{ fontSize: 36, opacity: 0.85, letterSpacing: 2, textTransform: 'uppercase' }}>WeatherlyX</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 200, lineHeight: 1, fontWeight: 200 }}>{temperature}</div>
          <div style={{ fontSize: 64, marginTop: 16 }}>{placeName}</div>
          <div style={{ fontSize: 32, opacity: 0.75 }}>{country}</div>
        </div>
        <div style={{ fontSize: 24, opacity: 0.7 }}>{conditionLabel}</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}

function pickBg(condition: string): [string, string] {
  if (condition.includes('clear-day'))   return ['#38bdf8', '#fde68a'];
  if (condition.includes('clear-night')) return ['#1e1b4b', '#0f172a'];
  if (condition.includes('rain'))        return ['#0369a1', '#1e293b'];
  if (condition.includes('snow'))        return ['#bae6fd', '#f8fafc'];
  if (condition.includes('thunder'))     return ['#4c1d95', '#0f172a'];
  return ['#0ea5e9', '#0f172a'];
}

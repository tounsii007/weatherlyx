import { createPrivateKey, createSign, randomUUID } from 'node:crypto';
import http2, { type ClientHttp2Session } from 'node:http2';

import { Injectable, Logger, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import webpush from 'web-push';

/**
 * Shared multi-platform push transport.
 *
 * Extracted from the push-fanout worker so every notification sender (alert
 * fanout, daily summary, rain-start, …) shares one battle-tested code path for
 * web-push / APNs / FCM instead of reimplementing JWT minting + HTTP/2 plumbing.
 *
 * Transport notes (unchanged from the original fanout implementation):
 * - FCM v1 via plain HTTPS with a service-account-signed JWT (RS256). No
 *   `firebase-admin` dep — saves ~20 MB and a native build step.
 * - APNs via HTTP/2 (`node:http2`) with token-based auth (ES256 JWT, rotated
 *   hourly per Apple's reuse guidance).
 *
 * Every method is best-effort: a missing credential set makes `send` a no-op
 * for that platform rather than throwing, so a partially-configured deployment
 * (e.g. web-push only) still delivers what it can.
 */

export type PushPlatform = 'web' | 'android' | 'ios';

export interface PushMessage {
  platform: PushPlatform;
  /** Platform token: a JSON PushSubscription string (web) or device token (mobile). */
  token: string;
  title: string;
  body: string;
  url?: string | undefined;
}

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  project_id: string;
  token_uri?: string;
}

@Injectable()
export class PushSenderService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(PushSenderService.name);

  private fcmToken: { value: string; expiresAt: number } | null = null;
  private fcmSa: ServiceAccountJson | null = null;

  private apnsSession: ClientHttp2Session | null = null;
  private apnsJwt: { value: string; mintedAt: number } | null = null;

  onModuleInit(): void {
    if (process.env['VAPID_PUBLIC_KEY'] && process.env['VAPID_PRIVATE_KEY']) {
      webpush.setVapidDetails(
        process.env['VAPID_CONTACT'] ?? 'mailto:dev@weatherlyx.app',
        process.env['VAPID_PUBLIC_KEY'],
        process.env['VAPID_PRIVATE_KEY'],
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.apnsSession && !this.apnsSession.closed) this.apnsSession.close();
  }

  /**
   * Deliver one notification. Throws on a hard transport failure so the caller
   * can decide whether to retry, frequency-cap, or deactivate a dead token.
   * No-ops (returns) when the target platform isn't configured.
   */
  async send(msg: PushMessage): Promise<void> {
    if (msg.platform === 'web') {
      await webpush.sendNotification(
        JSON.parse(msg.token),
        JSON.stringify({ title: msg.title, body: msg.body, url: msg.url }),
      );
      return;
    }
    if (msg.platform === 'android') {
      await this.sendFcm(msg.token, msg.title, msg.body, msg.url);
      return;
    }
    if (msg.platform === 'ios') {
      await this.sendApns(msg.token, msg.title, msg.body, msg.url);
      return;
    }
  }

  /**
   * Does this delivery error mean the device token is dead (uninstalled /
   * changed / 410 Gone)? Callers use this to prune the `push_subs` row so we
   * stop hammering the gateway with a token that will never succeed again.
   */
  static isFatalTokenError(err: Error): boolean {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('not registered') ||
      msg.includes('invalid registration') ||
      msg.includes('unregistered') ||
      msg.includes('badtoken') ||
      msg.includes('410')
    );
  }

  /* ---------- FCM HTTP v1 ---------- */

  private loadFcmServiceAccount(): ServiceAccountJson | null {
    if (this.fcmSa) return this.fcmSa;
    const raw = process.env['FCM_SERVICE_ACCOUNT_JSON'];
    if (!raw) return null;
    try {
      this.fcmSa = JSON.parse(raw) as ServiceAccountJson;
      return this.fcmSa;
    } catch {
      this.log.warn('FCM_SERVICE_ACCOUNT_JSON is not valid JSON — skipping FCM');
      return null;
    }
  }

  private async fcmAccessToken(): Promise<string | null> {
    const sa = this.loadFcmServiceAccount();
    if (!sa) return null;
    if (this.fcmToken && this.fcmToken.expiresAt - 60_000 > Date.now()) return this.fcmToken.value;
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
    const claims = base64url(Buffer.from(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })));
    const signingInput = `${header}.${claims}`;
    const sig = createSign('RSA-SHA256').update(signingInput).sign(sa.private_key);
    const jwt = `${signingInput}.${base64url(sig)}`;

    const tokenUri = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
    const res = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
    });
    if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.fcmToken = { value: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
    return this.fcmToken.value;
  }

  private async sendFcm(deviceToken: string, title: string, body: string, url?: string): Promise<void> {
    const sa = this.loadFcmServiceAccount();
    if (!sa) return;
    const token = await this.fcmAccessToken();
    if (!token) return;
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: deviceToken,
          notification: { title, body },
          data: url ? { url } : undefined,
          android: { priority: 'HIGH' },
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`fcm ${res.status} ${errText.slice(0, 200)}`);
    }
  }

  /* ---------- APNs HTTP/2 token auth ---------- */

  private apnsAuthority(): string {
    return process.env['APNS_ENV'] === 'production'
      ? 'https://api.push.apple.com'
      : 'https://api.sandbox.push.apple.com';
  }

  private apnsSessionFor(): ClientHttp2Session {
    if (this.apnsSession && !this.apnsSession.closed) return this.apnsSession;
    this.apnsSession = http2.connect(this.apnsAuthority());
    this.apnsSession.on('error', (err) => this.log.warn(`apns session error ${err.message}`));
    this.apnsSession.on('close', () => { this.apnsSession = null; });
    return this.apnsSession;
  }

  private apnsBearer(): string | null {
    const keyP8 = process.env['APNS_AUTH_KEY_P8'];
    const keyId = process.env['APNS_KEY_ID'];
    const teamId = process.env['APNS_TEAM_ID'];
    if (!keyP8 || !keyId || !teamId) return null;
    // Apple recommends reusing a token for up to 1 hour, refusing tokens older than 1h.
    if (this.apnsJwt && Date.now() - this.apnsJwt.mintedAt < 50 * 60 * 1000) return this.apnsJwt.value;

    const header = base64url(Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })));
    const claims = base64url(Buffer.from(JSON.stringify({
      iss: teamId,
      iat: Math.floor(Date.now() / 1000),
    })));
    const signingInput = `${header}.${claims}`;
    const pkcs8 = keyP8.includes('BEGIN PRIVATE KEY')
      ? keyP8
      : `-----BEGIN PRIVATE KEY-----\n${keyP8}\n-----END PRIVATE KEY-----`;
    const key = createPrivateKey({ key: pkcs8, format: 'pem' });
    const der = createSign('SHA256').update(signingInput).sign({ key, dsaEncoding: 'ieee-p1363' });
    const value = `${signingInput}.${base64url(der)}`;
    this.apnsJwt = { value, mintedAt: Date.now() };
    return value;
  }

  private async sendApns(deviceToken: string, title: string, body: string, url?: string): Promise<void> {
    const bearer = this.apnsBearer();
    const bundleId = process.env['APNS_BUNDLE_ID'];
    if (!bearer || !bundleId) return;
    const session = this.apnsSessionFor();
    const payload = Buffer.from(JSON.stringify({
      aps: { alert: { title, body }, sound: 'default' },
      ...(url ? { url } : {}),
    }));
    await new Promise<void>((resolve, reject) => {
      const req = session.request({
        ':method': 'POST',
        ':path': `/3/device/${deviceToken}`,
        authorization: `bearer ${bearer}`,
        'apns-topic': bundleId,
        'apns-push-type': 'alert',
        'apns-id': randomUUID(),
        'apns-priority': '10',
        'content-type': 'application/json',
        'content-length': payload.length.toString(),
      });
      let status = 0;
      let responseBody = '';
      req.on('response', (h) => { status = Number(h[':status'] ?? 0); });
      req.on('data', (chunk: Buffer) => { responseBody += chunk.toString('utf-8'); });
      req.on('end', () => {
        if (status >= 200 && status < 300) resolve();
        else reject(new Error(`apns ${status} ${responseBody.slice(0, 200)}`));
      });
      req.on('error', reject);
      req.setTimeout(5000, () => req.close());
      req.end(payload);
    });
  }
}

function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

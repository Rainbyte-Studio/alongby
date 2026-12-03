import { applicationDefault } from 'firebase-admin/app';
import { logger } from 'firebase-functions/v2';

/**
 * AI provider adapter.
 *
 * AI_PROVIDER (functions/.env):
 *   - "rules"  (default) — no model is called; callers use the rule-based fallbacks.
 *              This is the development adapter and what runs in the emulators.
 *   - "vertex" — Gemini on Vertex AI, called with the Cloud Functions service account
 *              (no API key). AI_LOCATION may be a region (europe-west1), a multi-region
 *              (eu, us — data stays in that geography) or global.
 *
 * Any provider error is logged and surfaced as `null`, so callers fall back to rules
 * and record why.
 */
export type AiProvider = 'rules' | 'vertex';

export function aiConfig() {
  const provider: AiProvider = process.env.AI_PROVIDER === 'vertex' ? 'vertex' : 'rules';
  return {
    provider,
    model: process.env.AI_MODEL || 'gemini-3.5-flash',
    location: process.env.AI_LOCATION || 'eu',
    project: process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || '',
  };
}

export function vertexHost(location: string): string {
  if (location === 'global') return 'aiplatform.googleapis.com';
  if (location === 'eu' || location === 'us') return `aiplatform.${location}.rep.googleapis.com`;
  return `${location}-aiplatform.googleapis.com`;
}

export interface AiJsonResult {
  data: unknown;
  model: string;
}

export async function generateJson(prompt: string, schema: object, timeoutMs = 25000): Promise<{ ok: true; result: AiJsonResult } | { ok: false; reason: string }> {
  const cfg = aiConfig();
  if (cfg.provider !== 'vertex') return { ok: false, reason: 'provider_disabled' };
  if (!cfg.project) return { ok: false, reason: 'missing_project' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = await applicationDefault().getAccessToken();
    const url = `https://${vertexHost(cfg.location)}/v1/projects/${cfg.project}/locations/${cfg.location}/publishers/google/models/${cfg.model}:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: schema },
      }),
    });
    if (!response.ok) {
      logger.warn('[ai] provider error', { status: response.status, body: (await response.text()).slice(0, 500) });
      return { ok: false, reason: `http_${response.status}` };
    }
    const payload = (await response.json()) as any;
    // Thinking models may return thought parts first; keep only the answer text.
    const parts: any[] = payload?.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((p) => !p?.thought && typeof p?.text === 'string').map((p) => p.text).join('');
    if (!text) return { ok: false, reason: 'empty_response' };
    return { ok: true, result: { data: JSON.parse(text), model: cfg.model } };
  } catch (err) {
    logger.warn('[ai] provider call failed', { error: String(err) });
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'call_failed' };
  } finally {
    clearTimeout(timer);
  }
}

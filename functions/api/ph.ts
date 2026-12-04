// Cloudflare Pages Function: proxy first-party para eventos anónimos hacia PostHog (región US).
// Cero cookies, cero perfiles personales, cero IPs enviadas a terceros.

interface Env {
  POSTHOG_PROJECT_KEY?: string;
  POSTHOG_HOST?: string;
}

interface CfRequest extends Request {
  cf?: {
    country?: string;
  };
}

interface PagesContext {
  request: CfRequest;
  env: Env;
  waitUntil(promise: Promise<unknown>): void;
}

const ALLOWED_EVENTS = new Set([
  "wrapped_view",
  "slide_view",
  "quiz_answer",
  "share_image",
  "cta_click",
  "roundtable_model",
]);

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";
const NO_CONTENT_HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 2048;

function reject(status: number): Response {
  return new Response(null, { status, headers: NO_CONTENT_HEADERS });
}

// Solo acepta el mismo origen (esquema + host). Algunos navegadores omiten Origin en sendBeacon same-origin, por eso su ausencia se permite.
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

// Lee el cuerpo por bloques y corta de inmediato si excede maxBytes (protege contra cuerpos sin Content-Length).
async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function sanitizeProps(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 12) break;
    if (!/^[a-z0-9_]{1,40}$/.test(key)) continue;
    if (typeof val === "string") {
      out[key] = val.slice(0, 80);
      count++;
    } else if (typeof val === "number" && Number.isFinite(val)) {
      out[key] = val;
      count++;
    } else if (typeof val === "boolean") {
      out[key] = val;
      count++;
    }
  }
  return out;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSameOrigin(context.request)) return reject(403);

  const declaredLength = Number(context.request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) return reject(413);

  const apiKey = context.env.POSTHOG_PROJECT_KEY?.trim();
  if (!apiKey) {
    return new Response(null, { status: 204, headers: NO_CONTENT_HEADERS });
  }

  let body: { event?: unknown; sid?: unknown; props?: unknown };
  try {
    const rawText = await readBoundedText(context.request, MAX_BODY_BYTES);
    if (rawText === null) return reject(413);
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reject(400);
    body = parsed as { event?: unknown; sid?: unknown; props?: unknown };
  } catch {
    return reject(400);
  }

  if (typeof body.event !== "string" || !ALLOWED_EVENTS.has(body.event)) {
    return reject(400);
  }

  const distinctId =
    typeof body.sid === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(body.sid)
      ? body.sid
      : "anon";

  const country = context.request.cf?.country ?? context.request.headers.get("CF-IPCountry") ?? undefined;
  const host = (context.env.POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST).replace(/\/+$/, "");

  const safeProps = sanitizeProps(body.props);
  const reqOrigin = new URL(context.request.url).origin;
  const deviceType = safeProps.viewport === "mobile" ? "Mobile" : safeProps.viewport === "desktop" ? "Desktop" : undefined;

  const baseProps = {
    $process_person_profile: false,
    $geoip_disable: true,
    $ip: null,
    $lib: "fair-wrapped",
    $current_url: `${reqOrigin}/`,
    ...(deviceType ? { $device_type: deviceType } : {}),
    app: "fair-wrapped-2026",
    ...(country && country !== "XX" ? { country, $geoip_country_code: country } : {}),
    ...safeProps,
  };

  const events = [
    { event: body.event, distinct_id: distinctId, properties: baseProps },
    ...(body.event === "wrapped_view"
      ? [{ event: "$pageview", distinct_id: distinctId, properties: baseProps }]
      : []),
  ];

  const forward = fetch(`${host}/batch/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: apiKey, batch: events }),
  }).catch(() => {
    // Nunca rompe la experiencia si PostHog tarda o falla.
  });

  context.waitUntil(forward);
  return new Response(null, { status: 204, headers: NO_CONTENT_HEADERS });
}

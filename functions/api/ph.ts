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
  "view_mode",
]);

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";
const NO_CONTENT_HEADERS = { "Cache-Control": "no-store" };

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
  const apiKey = context.env.POSTHOG_PROJECT_KEY?.trim();
  if (!apiKey) {
    return new Response(null, { status: 204, headers: NO_CONTENT_HEADERS });
  }

  let body: { event?: unknown; sid?: unknown; props?: unknown };
  try {
    body = (await context.request.json()) as { event?: unknown; sid?: unknown; props?: unknown };
  } catch {
    return new Response(null, { status: 400, headers: NO_CONTENT_HEADERS });
  }

  if (typeof body.event !== "string" || !ALLOWED_EVENTS.has(body.event)) {
    return new Response(null, { status: 400, headers: NO_CONTENT_HEADERS });
  }

  const distinctId =
    typeof body.sid === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(body.sid)
      ? body.sid
      : "anon";

  const country = context.request.cf?.country ?? context.request.headers.get("CF-IPCountry") ?? undefined;
  const host = (context.env.POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_HOST).replace(/\/+$/, "");

  const payload = {
    api_key: apiKey,
    event: body.event,
    distinct_id: distinctId,
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: null,
      app: "fair-wrapped-2026",
      ...(country && country !== "XX" ? { country } : {}),
      ...sanitizeProps(body.props),
    },
  };

  const forward = fetch(`${host}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {
    // Nunca rompe la experiencia si PostHog tarda o falla.
  });

  context.waitUntil(forward);
  return new Response(null, { status: 204, headers: NO_CONTENT_HEADERS });
}

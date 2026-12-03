// Analítica liviana first-party: sin cookies, sin almacenamiento local y sin SDK externo.
// Envía eventos agregados al proxy /api/ph (Cloudflare Pages Function → PostHog US).

export type TrackEventName =
  | "wrapped_view"
  | "slide_view"
  | "quiz_answer"
  | "share_image"
  | "cta_click"
  | "roundtable_model"
  | "view_mode";

export type TrackProps = Record<string, string | number | boolean>;

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `s_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `s_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

// ID efímero solo en memoria (se borra al cerrar la pestaña) para medir el embudo por pantalla.
const SESSION_ID = makeSessionId();
const SEEN_SLIDES = new Set<number>();

function isLocalhost(): boolean {
  const host = location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function track(event: TrackEventName, props?: TrackProps): void {
  if (isLocalhost()) return;
  const payload = JSON.stringify({ event, sid: SESSION_ID, props: props ?? {} });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const ok = navigator.sendBeacon("/api/ph", new Blob([payload], { type: "application/json" }));
      if (ok) return;
    }
    void fetch("/api/ph", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignora errores de red para no afectar la navegación.
  }
}

export function trackSlideOnce(slideIndex: number, slideName: string): void {
  if (SEEN_SLIDES.has(slideIndex)) return;
  SEEN_SLIDES.add(slideIndex);
  track("slide_view", { slide_index: slideIndex, slide_name: slideName });
}

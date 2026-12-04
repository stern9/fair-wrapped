// Utilidades de formato en español y construcción segura del DOM (sin innerHTML).

const MONTHS_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const MONTHS_SHORT = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

export const WEEKDAYS_SUN = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const WEEKDAY_ROWS: ReadonlyArray<readonly [number, string]> = [
  [1, "Lun"], [2, "Mar"], [3, "Mié"], [4, "Jue"], [5, "Vie"], [6, "Sáb"], [0, "Dom"],
];

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("es-CR").replace(/,/g, "\u202f");
}

export function fmtDec(n: number | null, digits = 1): string {
  if (n == null) return "—";
  return n.toLocaleString("es-CR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtPct(x: number | null): string {
  if (x == null) return "—";
  return `${(x * 100).toFixed(1).replace(".", ",")} %`;
}

export function monthShort(ym: string): string {
  const m = Number(ym.slice(5, 7)) - 1;
  return `${MONTHS_SHORT[m] ?? ym.slice(5, 7)}-${ym.slice(2, 4)}`;
}

export function monthFull(ym: string): string {
  const m = Number(ym.slice(5, 7)) - 1;
  const name = MONTHS_ES[m] ?? ym;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${ym.slice(0, 4)}`;
}

export function monthNameOnly(ym: string): string {
  const m = Number(ym.slice(5, 7)) - 1;
  const name = MONTHS_ES[m] ?? ym;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

export function fmtDayShort(iso: string): string {
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const m = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${MONTHS_SHORT[m] ?? parts[1]}`;
}

export function booksEquivalentPhrase(totalWords: number): string | null {
  if (totalWords < 52_500) return null;
  const books = totalWords / 70_000;
  const whole = Math.floor(books);
  const frac = books - whole;
  if (frac >= 0.75) {
    const target = whole + 1;
    return target === 1 ? "Con eso pudimos escribir casi 1 libro" : `Con eso pudimos escribir casi ${fmtInt(target)} libros`;
  }
  return whole === 1 ? "Con eso pudimos escribir más de 1 libro" : `Con eso pudimos escribir más de ${fmtInt(whole)} libros`;
}

// Convierte "2026-12-03 02:20 UTC" (o ISO) en "2 de diciembre de 2026" según la zona horaria del grupo.
export function fmtGeneratedDate(raw: string, timeZone = "America/Costa_Rica"): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(raw.trim());
  if (!m) return raw;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 12), Number(m[5] ?? 0)));
  if (Number.isNaN(date.getTime())) return raw;
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
  try {
    return new Intl.DateTimeFormat("es-CR", { ...opts, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-CR", { ...opts, timeZone: "UTC" }).format(date);
  }
}

export function safeHttpUrl(url: string): string | null {
  return url.startsWith("https://") || url.startsWith("http://") ? url : null;
}

export function safeColorHex(val: string, fallback = "#2d71b2"): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(val) ? val : fallback;
}

export function safeStickerSrc(src: string | null): string | null {
  if (!src) return null;
  return /^stickers\/[0-9a-f]{16}\.webp$/.test(src) ? src : null;
}

export function shortUrl(url: string, maxLen = 64): string {
  const clean = url.replace(/^https?:\/\//, "").replace(/^www\./, "");
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1)}…`;
}

export type Child = Node | string | number | false | null | undefined | Child[];

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Record<string, unknown> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") {
        el.className = String(v);
      } else if (k === "css" && typeof v === "object") {
        // Asigna propiedades CSS por DOM API (compatible con CSP style-src 'self' sin unsafe-inline).
        for (const [prop, val] of Object.entries(v as Record<string, string>)) {
          el.style.setProperty(prop, val);
        }
      } else if (k.startsWith("on") && typeof v === "function") {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      } else if (v === true) {
        el.setAttribute(k, "");
      } else {
        el.setAttribute(k, String(v));
      }
    }
  }
  const append = (item: Child): void => {
    if (item == null || item === false) return;
    if (Array.isArray(item)) {
      for (const sub of item) append(sub);
    } else if (item instanceof Node) {
      el.appendChild(item);
    } else {
      el.appendChild(document.createTextNode(String(item)));
    }
  };
  for (const child of children) append(child);
  return el;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number>,
  ...children: Array<SVGElement | string | null | undefined>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c == null) continue;
    el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

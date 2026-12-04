import "@fontsource-variable/hanken-grotesk/wght.css";
import "./styles.css";
import { track, trackSlideOnce } from "./analytics";
import { buildConcentrationChart, buildHeatmapChart, buildMonthlyChart } from "./charts";
import {
  booksEquivalentPhrase,
  fmtDayShort,
  fmtDec,
  fmtGeneratedDate,
  fmtInt,
  fmtPct,
  h,
  monthNameOnly,
  safeColorHex,
  safeHttpUrl,
  safeStickerSrc,
  shortUrl,
  svgEl,
} from "./format";
import { downloadSummaryPng } from "./shareCard";
import type { RoundtableData, WrappedChannel, WrappedData } from "./types";

type MediaScopeFilter = "all" | "cr" | "intl";

interface AppState {
  data: WrappedData;
  roundtable: RoundtableData | null;
  channelIndex: number;
  slideIndex: number;
  navDir: 1 | -1;
  animateSlide: boolean;
  revealed: { month: boolean; domain: boolean };
  quizPick: { month: string | null; domain: string | null };
  familyId: string;
  modelByFamily: Record<string, string>;
  openStickerPackId: string | null;
  showSpamStickers: boolean;
  mediaScope: MediaScopeFilter;
  rtShowAnalysis: boolean;
}

const SLIDE_LABELS = [
  "Inicio",
  "Actividad",
  "Horarios",
  "Enlaces",
  "Medios e IA",
  "Stickers",
  "Formatos",
  "Participación",
  "Puntos de vista",
  "Compartir",
] as const;

const SLIDE_ATMOSPHERES = [
  "atm-noche",
  "atm-celeste",
  "atm-azul",
  "atm-papel",
  "atm-indigo",
  "atm-terra",
  "atm-verde",
  "atm-noche",
  "atm-papel-azul",
  "atm-noche",
] as const;

const SLIDE_THEME_COLORS = [
  "#0b1229",
  "#69b9df",
  "#163763",
  "#f6ebe5",
  "#3d3d80",
  "#914730",
  "#1d6354",
  "#0b1229",
  "#f6ebe5",
  "#0b1229",
] as const;

const COMMUNITY_LENS_REPO = "https://github.com/stern9/community-lens";
const WRAPPED_SITE_REPO = "https://github.com/stern9/fair-wrapped";

function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel.replace(/^\/+/, "")}`;
}

function syncThemeColor(hex: string): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = hex;
  document.body.style.backgroundColor = hex;
}

function brandWordmark(community: string, cls = "brand-wordmark"): HTMLElement {
  const name = community.trim().toLowerCase();
  const dot = name.indexOf(".");
  return dot > 0
    ? h("span", { class: cls }, name.slice(0, dot), h("span", { class: "dot" }, name.slice(dot)))
    : h("span", { class: cls }, name);
}

function titleSuffix(data: WrappedData): string | null {
  const community = data.community.trim();
  if (!community || !data.title.toLowerCase().startsWith(community.toLowerCase())) return null;
  return data.title.slice(community.length).trim();
}

function heroRibbon(): SVGSVGElement {
  return svgEl("svg", { class: "ribbon", viewBox: "0 0 640 220", fill: "none", "aria-hidden": "true", focusable: "false" },
    svgEl("path", {
      d: "M-10 150 C 90 60, 190 210, 310 120 S 500 20, 660 96",
      stroke: "#69b9df", "stroke-opacity": "0.32", "stroke-width": 30, "stroke-linecap": "round",
    }),
    svgEl("path", {
      d: "M-10 178 C 110 96, 200 226, 330 146 S 520 60, 660 132",
      stroke: "#9bcefa", "stroke-opacity": "0.24", "stroke-width": 10, "stroke-linecap": "round",
    }),
  );
}

function whatsappIcon(): SVGSVGElement {
  return svgEl("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true", focusable: "false" },
    svgEl("path", {
      d: "M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z",
    }),
  );
}

// Íconos monocromáticos de 16×16 para las pills de familias. Heredan el color con currentColor.
const CLAUDE_RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = ((i * 30 - 90) * Math.PI) / 180;
  const r2 = i % 3 === 0 ? 7.1 : i % 2 === 0 ? 6 : 6.5;
  const pt = (r: number): string => `${(8 + r * Math.cos(a)).toFixed(2)} ${(8 + r * Math.sin(a)).toFixed(2)}`;
  return `M${pt(1.5)}L${pt(r2)}`;
}).join("");

function familyIcon(famId: string): SVGSVGElement | null {
  const shapes: SVGElement[] = [];
  if (famId === "claude") {
    // Destello de rayos finos
    shapes.push(svgEl("path", { d: CLAUDE_RAYS, fill: "none", stroke: "currentColor", "stroke-width": 1.15, "stroke-linecap": "round" }));
  } else if (famId === "gemini") {
    // Estrella cóncava de cuatro puntas
    shapes.push(svgEl("path", { d: "M8 .6C8 4.7 11.3 8 15.4 8 11.3 8 8 11.3 8 15.4 8 11.3 4.7 8 .6 8 4.7 8 8 4.7 8 .6Z" }));
  } else if (famId === "openai") {
    // Flor hexagonal de seis pétalos entrelazados
    for (let k = 0; k < 6; k += 1) {
      shapes.push(svgEl("ellipse", {
        cx: 8, cy: 4.7, rx: 2.3, ry: 3,
        fill: "none", stroke: "currentColor", "stroke-width": 1.15,
        transform: `rotate(${k * 60} 8 8)`,
      }));
    }
  } else if (famId === "deepseek") {
    // Ballena estilizada
    shapes.push(svgEl("path", {
      "fill-rule": "evenodd",
      d: "M1 9.4C1 6.3 3.7 4.6 6.9 4.6c2.4 0 4.3 1.1 5.2 2.8.5-.8.6-1.8.2-2.8-.9-.1-1.7-.7-2-1.6 1-.3 2-.1 2.7.6.5-.8 1.4-1.2 2.4-1-.1 1-.7 1.8-1.5 2.1.5 1.9.2 4.3-1.3 6.1-1.4 1.6-3.6 2.4-6 2.4C3.5 13.2 1 11.9 1 9.4ZM5 8.7a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z",
    }));
  } else if (famId === "local") {
    // Chip con pines
    shapes.push(svgEl("path", {
      "fill-rule": "evenodd",
      d: "M4.6 3h6.8A1.6 1.6 0 0 1 13 4.6v6.8a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 11.4V4.6A1.6 1.6 0 0 1 4.6 3Zm.3 1.4a.5.5 0 0 0-.5.5v6.2a.5.5 0 0 0 .5.5h6.2a.5.5 0 0 0 .5-.5V4.9a.5.5 0 0 0-.5-.5ZM6.2 6.2h3.6v3.6H6.2Z",
    }));
    for (const pos of [5.2, 9.6]) {
      for (const edge of [0.8, 13.5]) {
        shapes.push(svgEl("rect", { x: pos, y: edge, width: 1.2, height: 1.7, rx: 0.5 }));
        shapes.push(svgEl("rect", { x: edge, y: pos, width: 1.7, height: 1.2, rx: 0.5 }));
      }
    }
  } else {
    return null;
  }
  return svgEl("svg", { class: "fam-icon", width: 16, height: 16, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": "true", focusable: "false" }, ...shapes);
}

const WILDCARD_LABELS: Record<string, string> = {
  prediccion: "Predicción para 2027",
  critica: "Crítica incómoda",
  sorpresa: "Lo que me sorprendió",
  apodo: "Apodo para el grupo",
  duda: "Una duda",
};

let toastTimer: number | null = null;
function showToast(msg: string): void {
  document.querySelector(".toast")?.remove();
  const el = h("div", { class: "toast", role: "status", "aria-live": "polite" }, msg);
  document.body.appendChild(el);
  if (toastTimer != null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2800);
}

let pngBusy = false;
async function handleDownloadPng(
  data: WrappedData,
  ch: WrappedChannel,
  roundtable: RoundtableData | null,
  source: "outro",
  btn: HTMLButtonElement | null,
): Promise<void> {
  // Evita doble tap mientras se genera el PNG o está abierta la hoja de compartir.
  if (pngBusy) return;
  pngBusy = true;
  if (btn) {
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
  }
  try {
    const outcome = await downloadSummaryPng(data, ch, roundtable);
    if (outcome !== "cancelled") {
      track("share_image", { outcome, source });
      showToast(outcome === "shared" ? "Imagen lista para compartir." : "Imagen descargada.");
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : "No se pudo crear la imagen.");
  } finally {
    pngBusy = false;
    if (btn) {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
    }
  }
}

function slideClass(st: AppState, idx: number, extra = ""): string {
  const atm = SLIDE_ATMOSPHERES[idx] ?? "atm-noche";
  const anim = st.animateSlide ? " animate-in" : "";
  return `slide ${atm}${anim}${extra ? ` ${extra}` : ""}`;
}

function slideEnterStyle(st: AppState): Record<string, string> {
  return { "--enter-x": `${st.navDir * 18}px` };
}

function hasPendingMonthQuiz(st: AppState, ch: WrappedChannel): boolean {
  if (st.revealed.month || !ch.peak_month || ch.monthly.length < 4) return false;
  const others = ch.monthly.filter((m) => m.month !== ch.peak_month!.month && !m.partial);
  return others.length >= 3;
}

function hasPendingDomainQuiz(st: AppState, ch: WrappedChannel): boolean {
  return !st.revealed.domain && ch.top_domains.length >= 4 && Boolean(ch.top_domains[0]);
}

function formatDateRange(start: string, end: string): string {
  const a = fmtDayShort(start);
  const b = fmtDayShort(end);
  return a === b ? a : `${a} a ${b}`;
}

function formatHour12(hour: number): string {
  const period = hour < 12 ? "a. m." : "p. m.";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${period}`;
}

function formatHourRange12(hour: number): string {
  const period = hour < 12 ? "a. m." : "p. m.";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 a ${h12}:59 ${period}`;
}

function buildQuiz(
  tag: string,
  question: string,
  options: Array<{ id: string; label: string }>,
  onPick: (id: string) => void,
): HTMLElement {
  return h("div", { class: "quiz-stage" },
    h("div", { class: "quiz-pill" }, tag),
    h("h2", { class: "quiz-question", tabindex: "-1", "data-slide-heading": "true" }, question),
    h("div", { class: "quiz-options" },
      options.map((opt) =>
        h("button", { class: "quiz-opt", type: "button", onclick: () => onPick(opt.id) }, opt.label),
      ),
    ),
  );
}

function renderHero(
  st: AppState,
  ch: WrappedChannel,
  goSlide: (idx: number) => void,
  rerender: (focusKey?: string) => void,
): HTMLElement {
  const suffix = titleSuffix(st.data);
  const name = st.data.community.trim().toLowerCase();
  const dot = name.indexOf(".");

  // Adelantos sin cifras del año: cada píldora lleva directo a su sección en el orden del Wrapped.
  const modelCount = st.roundtable?.families.reduce((sum, f) => sum + f.models.length, 0) ?? 0;
  const teasers: Array<{ text: string; slide: number; highlight?: boolean }> = [
    { text: "¿Cuál fue el mes más activo?", slide: 1 },
    { text: "¿Cuál fue el enlace más compartido?", slide: 3 },
    { text: "Stickers más compartidos", slide: 5 },
    {
      text: modelCount > 0
        ? `Qué dijeron ${fmtInt(modelCount)} modelos de IA de nosotros →`
        : "Qué dijeron los modelos de IA de nosotros →",
      slide: 8,
      highlight: true,
    },
  ];

  return h("section", { class: slideClass(st, 0, "slide-cover"), css: slideEnterStyle(st) },
    heroRibbon(),
    h("div", { class: "hero-meta" },
      h("p", { class: "hero-eyebrow" }, `${ch.label} · ${ch.period_span}`),
      st.data.channels.length > 1
        ? h("div", { class: "hero-channels", role: "group", "aria-label": "Canal" },
            st.data.channels.map((c, idx) =>
              h("button", {
                type: "button",
                class: `filter-pill${idx === st.channelIndex ? " on" : ""}`,
                "aria-pressed": idx === st.channelIndex ? "true" : "false",
                "data-focus-key": `ch-${idx}`,
                onclick: () => {
                  st.channelIndex = idx;
                  st.revealed = { month: false, domain: false };
                  st.quizPick = { month: null, domain: null };
                  rerender(`ch-${idx}`);
                },
              }, c.label)))
        : null,
    ),
    suffix != null
      ? h("h1", { class: "hero-title", tabindex: "-1", "data-slide-heading": "true", "aria-label": st.data.title },
          dot > 0
            ? [name.slice(0, dot), h("span", { class: "dot" }, name.slice(dot))]
            : name,
          suffix ? h("span", { class: "sub-yr" }, suffix) : null)
      : h("h1", { class: "hero-title", tabindex: "-1", "data-slide-heading": "true" }, st.data.title),
    h("p", { class: "slide-lead" }, st.data.subtitle),
    h("div", { class: "hero-actions" },
      h("button", { class: "btn-primary", type: "button", onclick: () => goSlide(1) }, "Empezar →"),
    ),
    h("div", { class: "hero-teasers-wrap" },
      h("p", { class: "hero-teasers-label" }, "O saltá directo a"),
      h("ul", { class: "hero-teasers", "aria-label": "Atajos a secciones" },
        teasers.map((item) =>
          h("li", null,
            h("button", {
              type: "button",
              class: `pill pill-link${item.highlight ? " pill-ai" : ""}`,
              onclick: () => goSlide(item.slide),
            }, item.text)))),
    ),
  );
}

function renderPulse(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string, resetScroll?: boolean) => void): HTMLElement {
  const correct = ch.peak_month;
  if (hasPendingMonthQuiz(st, ch) && correct) {
    const others = [...ch.monthly]
      .filter((m) => m.month !== correct.month && !m.partial)
      .sort((a, b) => b.messages - a.messages)
      .slice(0, 3);
    const opts = [
      { id: correct.month, label: monthNameOnly(correct.month) },
      ...others.map((m) => ({ id: m.month, label: monthNameOnly(m.month) })),
    ].sort((a, b) => a.id.localeCompare(b.id));

    return h("section", { class: slideClass(st, 1), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "Actividad del año"),
      buildQuiz(
        "¡Adiviná!",
        `¿Cuál fue el mes con más actividad en ${ch.period_badge}?`,
        opts,
        (id) => {
          st.quizPick.month = id;
          st.revealed.month = true;
          track("quiz_answer", { quiz: "month", correct: id === correct.month, skipped: false });
          rerender("slide-heading", true);
        },
      ),
    );
  }

  const boxes: Array<[string, string, string]> = [];
  if (correct) {
    boxes.push(["Mes más activo", correct.label, `${fmtInt(correct.messages)} mensajes · ${fmtInt(correct.authors)} usuarios activos`]);
  }
  if (ch.peak_day) {
    boxes.push(["Día más activo", ch.peak_day.label, `${fmtInt(ch.peak_day.messages)} mensajes · ${fmtInt(ch.peak_day.authors)} usuarios activos`]);
  }
  if (ch.longest_streak) {
    boxes.push(["Racha más larga", `${fmtInt(ch.longest_streak.days)} días seguidos`, formatDateRange(ch.longest_streak.start, ch.longest_streak.end)]);
  }
  if (ch.averages.per_day != null) {
    boxes.push(["Promedio diario", `${fmtDec(ch.averages.per_day)} mensajes`, `${fmtInt(ch.totals.silent_days)} días sin mensajes`]);
  }

  const peakMonthName = correct ? monthNameOnly(correct.month) : null;
  const feedback = st.quizPick.month && correct
    ? h("div", { class: "quiz-feedback", role: "status", "aria-live": "polite" },
        st.quizPick.month === correct.month
          ? `¡Correcto! ${peakMonthName} fue el mes de más actividad, con ${fmtInt(correct.messages)} mensajes.`
          : `Elegiste ${monthNameOnly(st.quizPick.month).toLowerCase()}. La respuesta era ${peakMonthName?.toLowerCase()}, con ${fmtInt(correct.messages)} mensajes.`)
    : null;

  return h("section", { class: slideClass(st, 1), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Actividad del año"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      peakMonthName ? `${peakMonthName} fue el mes de más actividad` : "Actividad mes a mes"),
    h("p", { class: "slide-lead" },
      correct && ch.longest_streak
        ? `${fmtInt(correct.messages)} mensajes en un mes y una racha de ${fmtInt(ch.longest_streak.days)} días seguidos con actividad.`
        : "Mensajes por mes durante 2026."),
    feedback,
    h("div", { class: "highlights" },
      boxes.map(([tag, val, det]) =>
        h("div", { class: "hi-box" }, h("div", { class: "tag" }, tag), h("div", { class: "val num" }, val), h("div", { class: "det" }, det))),
    ),
    buildMonthlyChart(ch),
  );
}

function renderSchedule(st: AppState, ch: WrappedChannel): HTMLElement {
  const peakDp = [...ch.dayparts].sort((a, b) => b.messages - a.messages)[0];
  const boxes: Array<[string, string, string]> = [];
  if (ch.peak_weekday) {
    boxes.push(["Día de la semana más activo", ch.peak_weekday.label, `${fmtInt(ch.peak_weekday.messages)} mensajes (${fmtPct(ch.peak_weekday.share)})`]);
  }
  if (ch.averages.peak_hour != null) {
    boxes.push(["Hora más activa", formatHourRange12(ch.averages.peak_hour), `${fmtInt(ch.averages.peak_hour_messages)} mensajes · ${fmtDec(ch.averages.peak_hour_per_day)} por día`]);
  }
  if (peakDp && peakDp.messages > 0) {
    boxes.push(["Parte del día más activa", peakDp.label, `${peakDp.span} (${fmtPct(peakDp.share)})`]);
  }

  const peakTitle = ch.averages.peak_hour != null
    ? `La hora más activa: ${formatHour12(ch.averages.peak_hour)}`
    : "A qué hora se escribe más";

  return h("section", { class: slideClass(st, 2), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Horarios"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, peakTitle),
    h("p", { class: "slide-lead" }, "Mensajes por día y hora (Costa Rica). Cada celda tiene más info."),
    h("div", { class: "highlights" },
      boxes.map(([tag, val, det]) =>
        h("div", { class: "hi-box" }, h("div", { class: "tag" }, tag), h("div", { class: "val num" }, val), h("div", { class: "det" }, det))),
    ),
    buildHeatmapChart(ch),
    h("div", { class: "dayparts" },
      ch.dayparts.map((dp) =>
        h("div", { class: `dp${peakDp && dp.key === peakDp.key && dp.messages > 0 ? " top" : ""}` },
          h("div", { class: "name" }, dp.label),
          h("div", { class: "hrs" }, dp.span),
          h("div", { class: "pct num" }, fmtPct(dp.share)),
          h("div", { class: "cnt num" }, `${fmtInt(dp.messages)} mensajes`),
        )),
    ),
  );
}

function renderSources(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string, resetScroll?: boolean) => void): HTMLElement {
  const doms = ch.top_domains;
  const topDom = doms[0];
  if (hasPendingDomainQuiz(st, ch) && topDom) {
    const top4 = doms.slice(0, 4);
    const ordered = [top4[1], top4[0], top4[3], top4[2]].filter((x): x is NonNullable<typeof x> => x != null);
    return h("section", { class: slideClass(st, 3), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "Enlaces compartidos"),
      buildQuiz(
        "¡Adiviná!",
        `De ${fmtInt(ch.totals.total_links)} enlaces compartidos, ¿cuál fue el sitio más compartido?`,
        ordered.map((d) => ({ id: d.domain, label: d.domain })),
        (id) => {
          st.quizPick.domain = id;
          st.revealed.domain = true;
          track("quiz_answer", { quiz: "domain", correct: id === topDom.domain, skipped: false });
          rerender("slide-heading", true);
        },
      ),
    );
  }

  const mx = Math.max(...doms.map((d) => d.links), 1);
  const feedback = st.quizPick.domain && topDom
    ? h("div", { class: "quiz-feedback", role: "status", "aria-live": "polite" },
        st.quizPick.domain === topDom.domain
          ? `¡Correcto! ${topDom.domain} fue el sitio más compartido, con ${fmtInt(topDom.links)} enlaces.`
          : `Elegiste ${st.quizPick.domain}. La respuesta era ${topDom.domain}, con ${fmtInt(topDom.links)} enlaces.`)
    : null;

  return h("section", { class: slideClass(st, 3), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Enlaces compartidos"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      topDom ? `${topDom.domain} fue el sitio más compartido` : "Sitios más compartidos"),
    h("p", { class: "slide-lead" },
      topDom
        ? `${fmtInt(ch.totals.total_links)} enlaces de ${fmtInt(ch.totals.distinct_domains)} sitios distintos. El ${fmtPct(topDom.share)} fue de ${topDom.domain}.`
        : "No hay enlaces públicos en 2026."),
    feedback,
    doms.length
      ? h("div", { class: "bars" },
          doms.map((d, i) =>
            h("div", { class: "bar-row" },
              h("span", { class: "bar-rank" }, `#${i + 1}`),
              h("span", { class: "bar-name", title: d.domain }, d.domain),
              h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(3, Math.round((d.links / mx) * 100))}%` } })),
              h("span", { class: "bar-val num" }, h("b", null, fmtInt(d.links)), ` enlaces · ${fmtInt(d.messages)} mensajes`),
            )))
      : h("div", { class: "empty" }, "No hay enlaces en 2026."),
    ch.top_links.length
      ? [
          h("div", { class: "subhead" }, "Enlaces más compartidos"),
          h("ul", { class: "ref-list" },
            ch.top_links.map((lk) => {
              const href = safeHttpUrl(lk.url);
              return h("li", { class: "ref-item" },
                href
                  ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, shortUrl(lk.url))
                  : h("span", null, shortUrl(lk.url)),
                h("span", { class: "ref-meta" },
                  h("span", { class: "badge-count num" }, `${fmtInt(lk.shares)} veces`), ` · ${lk.domain}`),
              );
            })),
        ]
      : null,
    ch.include_authors && ch.top_link_sharers.length
      ? [
          h("div", { class: "subhead" }, "Quiénes compartieron más enlaces"),
          h("div", { class: "bars" }, (() => {
            const mxC = Math.max(...ch.top_link_sharers.map((c) => c.links), 1);
            return ch.top_link_sharers.map((c, i) =>
              h("div", { class: "bar-row" },
                h("span", { class: "bar-rank" }, `#${i + 1}`),
                h("span", { class: "bar-name" }, c.label),
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((c.links / mxC) * 100))}%` } })),
                h("span", { class: "bar-val num" }, h("b", null, fmtInt(c.links)), " enlaces"),
              ));
          })()),
        ]
      : null,
  );
}

function renderMediaAndEcosystem(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string) => void): HTMLElement {
  const eco = ch.link_ecosystem ?? [];
  const mo = ch.media_outlets;
  const aiDoms = ch.ai_tech_domains ?? [];
  const ecoLinks = eco.reduce((acc, item) => acc + item.links, 0);
  const totalEco = ecoLinks || 1;

  const list = !mo
    ? []
    : st.mediaScope === "cr"
      ? mo.cr_outlets
      : st.mediaScope === "intl"
        ? mo.intl_outlets
        : mo.all_outlets;
  const mxOut = Math.max(...list.map((o) => o.links), 1);
  const mxAi = Math.max(...aiDoms.map((d) => d.links), 1);
  const showScope = st.mediaScope === "all";

  return h("section", { class: slideClass(st, 4), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Medios e IA"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      mo && mo.total_links > 0
        ? `${fmtInt(mo.distinct_outlets)} medios de prensa distintos`
        : "Medios y sitios de IA"),
    h("p", { class: "slide-lead" },
      mo && mo.total_links > 0
        ? `${fmtInt(mo.total_links)} enlaces a noticias: ${fmtInt(mo.cr_links)} de Costa Rica y ${fmtInt(mo.intl_links)} internacionales, más sitios de IA, código y estudios.`
        : "Enlaces compartidos según el tipo de sitio."),
    eco.length
      ? [
          h("div", { class: "eco-bar", role: "img", "aria-label": "Enlaces por tipo de sitio" },
            eco.filter((e) => e.links > 0).map((e) =>
              h("div", {
                class: `eco-seg ${e.key}`,
                title: `${e.label}: ${fmtInt(e.links)} enlaces (${fmtPct(e.share)})`,
                css: { width: `${(e.links / totalEco) * 100}%` },
              }))),
          h("div", { class: "eco-legend" },
            eco.map((e) =>
              h("div", { class: "eco-item" },
                h("span", { class: `eco-dot ${e.key}`, "aria-hidden": "true" }),
                h("div", null, h("b", { class: "num" }, `${fmtInt(e.links)} · ${fmtPct(e.share)}`), h("span", null, e.label))))),
          ecoLinks > 0 && ecoLinks !== ch.totals.total_links
            ? h("p", { class: "eco-note" },
                `El gráfico y sus porcentajes cubren los ${fmtInt(ecoLinks)} enlaces con dominio clasificado, de los ${fmtInt(ch.totals.total_links)} enlaces compartidos en total.`)
            : null,
        ]
      : null,
    mo && mo.total_links > 0
      ? [
          h("div", { class: "subhead" }, "Medios más compartidos"),
          h("div", { class: "media-filters", role: "group", "aria-label": "Filtrar medios" },
            ([
              ["all", `Todos (${fmtInt(mo.total_links)})`],
              ["cr", `Costa Rica (${fmtInt(mo.cr_links)})`],
              ["intl", `Internacionales (${fmtInt(mo.intl_links)})`],
            ] as const).map(([key, label]) =>
              h("button", {
                type: "button",
                class: `filter-pill${st.mediaScope === key ? " on" : ""}`,
                "aria-pressed": st.mediaScope === key ? "true" : "false",
                "data-focus-key": `mscope-${key}`,
                onclick: () => { st.mediaScope = key; rerender(`mscope-${key}`); },
              }, label))),
          list.length
            ? h("div", { class: "bars" },
                list.map((o, i) =>
                  h("div", { class: "bar-row" },
                    h("span", { class: "bar-rank" }, `#${i + 1}`),
                    h("span", { class: "bar-name", title: `${o.name} (${o.domain})` }, o.name),
                    h("div", { class: "bar-track" },
                      h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((o.links / mxOut) * 100))}%` } })),
                    h("span", { class: "bar-val num" },
                      h("b", null, fmtInt(o.links)),
                      showScope ? ` enlaces · ${o.scope === "cr" ? "Costa Rica" : "Internacional"}` : " enlaces"),
                  )))
            : h("div", { class: "empty" }, "No hay medios en esta categoría."),
          mo.top_links.length
            ? [
                h("div", { class: "subhead" }, "Noticias más compartidas"),
                h("ul", { class: "ref-list" },
                  mo.top_links.map((lk) => {
                    const href = safeHttpUrl(lk.url);
                    const scopeTxt = lk.scope === "cr" ? "Costa Rica" : "Internacional";
                    return h("li", { class: "ref-item" },
                      href
                        ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, shortUrl(lk.url, 68))
                        : h("span", null, shortUrl(lk.url, 68)),
                      h("span", { class: "ref-meta" },
                        h("span", { class: "badge-count num" }, `${fmtInt(lk.shares)} veces`),
                        ` · ${lk.outlet} (${scopeTxt})`),
                    );
                  })),
              ]
            : null,
        ]
      : null,
    aiDoms.length
      ? [
          h("div", { class: "subhead" }, "Sitios de IA, código y estudios más compartidos"),
          h("div", { class: "bars" },
            aiDoms.map((d, i) =>
              h("div", { class: "bar-row" },
                h("span", { class: "bar-rank" }, `#${i + 1}`),
                h("span", { class: "bar-name", title: d.domain }, d.domain),
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((d.links / mxAi) * 100))}%` } })),
                h("span", { class: "bar-val num" }, h("b", null, fmtInt(d.links)), ` enlaces · ${fmtInt(d.messages)} mensajes`),
              ))),
        ]
      : null,
  );
}

function renderStickers(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string) => void): HTMLElement {
  const stk = ch.stickers;
  const items = stk.items;
  const podium = items.slice(0, 3);
  const rest = items.slice(3);
  const expandedPack = items.find((it) => it.id === st.openStickerPackId && it.pack && it.pack.length > 1) ?? null;

  const togglePack = (id: string): void => {
    st.openStickerPackId = st.openStickerPackId === id ? null : id;
    rerender(`pack-${id}`);
  };

  const spam = stk.filtered_spam ?? null;
  const toggleSpam = (): void => {
    st.showSpamStickers = !st.showSpamStickers;
    rerender("spam-toggle");
  };

  return h("section", { class: slideClass(st, 5), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Los más usados"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Stickers!"),
    h("p", { class: "slide-lead" },
      `${fmtInt(stk.sticker_messages)} stickers enviados · ${fmtInt(stk.distinct)} diferentes`),
    podium.length
      ? h("div", { class: "sticker-podium" },
          podium.map((it, idx) => {
            const safeSrc = safeStickerSrc(it.src);
            const hasPack = Boolean(it.pack && it.pack.length > 1);
            const isOpen = st.openStickerPackId === it.id;
            return h("article", { class: `sticker-card${idx === 0 ? " rank-1" : ""}` },
              h("span", { class: "pos" }, hasPack ? `#${idx + 1} · Pack` : `#${idx + 1}`),
              h("div", { class: "sticker-frame" },
                safeSrc ? h("img", { src: assetUrl(safeSrc), alt: `Sticker #${idx + 1}` }) : h("span", { class: "sticker-sub" }, "Sin imagen")),
              h("div", { class: "sticker-times num" }, `${fmtInt(it.times)} veces`),
              hasPack && it.pack
                ? h("button", {
                    type: "button",
                    class: "btn-mini",
                    "aria-expanded": isOpen ? "true" : "false",
                    "data-focus-key": `pack-${it.id}`,
                    onclick: () => togglePack(it.id),
                  }, isOpen ? "Ocultar ▴" : `Ver los ${it.pack.length} stickers ▾`)
                : null,
            );
          }))
      : h("div", { class: "empty" }, "No hay stickers con imagen en 2026."),
    expandedPack && expandedPack.pack
      ? h("div", { class: "pack-drawer", role: "region", "aria-label": expandedPack.pack_label ?? "Stickers del pack" },
          h("div", { class: "pack-drawer-head" },
            h("strong", null, `${expandedPack.pack_label ?? "Pack"} · ${expandedPack.pack.length} stickers (${fmtInt(expandedPack.times)} envíos)`),
            h("button", { type: "button", class: "btn-mini", onclick: () => togglePack(expandedPack.id) }, "Cerrar ✕"),
          ),
          h("div", { class: "pack-drawer-grid" },
            expandedPack.pack.map((sub, si) => {
              const subSrc = safeStickerSrc(sub.src);
              return h("div", { class: "sticker-mini" },
                subSrc ? h("img", { src: assetUrl(subSrc), alt: `Sticker del pack #${si + 1}`, loading: "lazy" }) : null,
                h("b", { class: "num" }, `${fmtInt(sub.times)} veces`),
              );
            })),
        )
      : null,
    rest.length
      ? h("div", { class: "sticker-grid" },
          rest.map((it, idx) => {
            const safeSrc = safeStickerSrc(it.src);
            return h("div", { class: "sticker-mini" },
              safeSrc ? h("img", { src: assetUrl(safeSrc), alt: `Sticker #${idx + 4}`, loading: "lazy" }) : null,
              h("b", { class: "num" }, `#${idx + 4} · ${fmtInt(it.times)} veces`),
            );
          }))
      : null,
    spam && spam.items.length > 0
      ? [
          h("p", { class: "spam-note" },
            `Nota: dejamos fuera del ranking una ráfaga de ${fmtInt(spam.total_times)} envíos en un solo día (${spam.count} stickers del mismo pack, desde una misma cuenta) para que el conteo refleje lo que usó todo el grupo. `,
            h("button", {
              type: "button",
              class: "spam-link",
              "aria-expanded": st.showSpamStickers ? "true" : "false",
              "data-focus-key": "spam-toggle",
              onclick: toggleSpam,
            }, st.showSpamStickers ? "Ocultar ▴" : "Ver cuáles ▾")),
          st.showSpamStickers
            ? h("div", { class: "pack-drawer", role: "region", "aria-label": "Stickers no contados" },
                h("div", { class: "pack-drawer-head" },
                  h("strong", null, `Stickers no contados · ${spam.count} stickers (${fmtInt(spam.total_times)} envíos)`),
                  h("button", { type: "button", class: "btn-mini", onclick: toggleSpam }, "Cerrar ✕"),
                ),
                h("div", { class: "pack-drawer-grid" },
                  spam.items.map((sub, si) => {
                    const subSrc = safeStickerSrc(sub.src);
                    return h("div", { class: "sticker-mini" },
                      subSrc ? h("img", { src: assetUrl(subSrc), alt: `Sticker no contado #${si + 1}`, loading: "lazy" }) : null,
                      h("b", { class: "num" }, `${fmtInt(sub.times)} veces`),
                    );
                  })),
              )
            : null,
        ]
      : null,
    ch.include_authors && stk.senders.length
      ? [
          h("div", { class: "subhead" }, "Quiénes mandaron más stickers"),
          h("div", { class: "bars" }, (() => {
            const mxS = Math.max(...stk.senders.map((x) => x.times), 1);
            return stk.senders.map((x, i) =>
              h("div", { class: "bar-row" },
                h("span", { class: "bar-rank" }, `#${i + 1}`),
                h("span", { class: "bar-name" }, x.label),
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((x.times / mxS) * 100))}%` } })),
                h("span", { class: "bar-val num" }, h("b", null, fmtInt(x.times)), " stickers"),
              ));
          })()),
        ]
      : null,
  );
}

function renderFormats(st: AppState, ch: WrappedChannel): HTMLElement {
  const booksNote = booksEquivalentPhrase(ch.words.total_words);
  const totalMsgs = Math.max(1, ch.totals.participant_messages);
  const textShare = ch.totals.messages_with_text / totalMsgs;
  const linkShare = ch.totals.messages_with_links / totalMsgs;
  const lead = textShare >= 0.85 && textShare <= 0.94 && linkShare >= 0.17 && linkShare <= 0.23
    ? "Casi 9 de cada 10 mensajes llevaron texto y 1 de cada 5 incluía un enlace."
    : `${fmtPct(textShare)} de los mensajes llevaron texto y ${fmtPct(linkShare)} incluían un enlace.`;

  return h("section", { class: slideClass(st, 6), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Formatos"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo nos comunicamos"),
    h("p", { class: "slide-lead" }, lead),
    h("div", { class: "highlights" },
      h("div", { class: "hi-box" },
        h("div", { class: "tag" }, "Palabras escritas"),
        h("div", { class: "val num" }, fmtInt(ch.words.total_words)),
        booksNote ? h("div", { class: "det" }, `${booksNote}.`) : null),
      h("div", { class: "hi-box" },
        h("div", { class: "tag" }, "Promedio por mensaje con texto"),
        h("div", { class: "val num" }, `${fmtDec(ch.words.avg_words)} palabras`)),
    ),
    h("div", { class: "format-grid" },
      ch.formats.filter((f) => f.count > 0).map((f) => {
        const share = Math.min(1, f.count / totalMsgs);
        const showPct = share >= 0.005;
        return h("div", { class: "fmt-chip" },
          h("div", { class: "fmt-top" },
            h("div", { class: "v num" }, fmtInt(f.count)),
            showPct ? h("span", { class: "fmt-pct num" }, fmtPct(share)) : null,
          ),
          h("div", { class: "l" }, f.label),
          h("div", { class: "fmt-bar", "aria-hidden": "true" },
            h("div", { class: "fmt-bar-fill", css: { width: `${Math.max(2, Math.round(share * 100))}%` } })),
        );
      })),
    h("p", { class: "fmt-note" }, "Un mismo mensaje puede contar en más de un formato, por ejemplo texto con enlace."),
  );
}

function renderVoices(st: AppState, ch: WrappedChannel): HTMLElement {
  if (ch.include_authors && ch.authors && ch.authors.length > 0) {
    const top3 = ch.authors.slice(0, 3);
    const rest = ch.authors.slice(3);
    const mx = ch.authors[0]?.messages ?? 1;

    const voiceBoxes: Array<[string, string, string]> = [];
    const singles = ch.totals.single_message_authors;
    voiceBoxes.push([
      "Escribieron en 2026",
      `${fmtInt(ch.totals.active_authors)} usuarios`,
      singles != null && singles > 0
        ? `${fmtInt(singles)} dejaron un solo mensaje, y con eso bastó para ser parte del año.`
        : "Cada mensaje, aunque fuera uno solo, fue parte del año.",
    ]);
    const conc = ch.concentration;
    const halfRank = conc.half_rank;
    const halfShare = halfRank == null
      ? null
      : halfRank === conc.top10.n
        ? conc.top10.share
        : conc.curve.find((pt) => pt.rank === halfRank)?.share ?? null;
    if (halfRank != null && halfShare != null) {
      voiceBoxes.push([
        "La mitad del chat",
        `${fmtInt(halfRank)} personas`,
        `Concentran el ${fmtPct(halfShare)} de los mensajes. Hay campo de sobra para sumarte.`,
      ]);
    }

    return h("section", { class: slideClass(st, 7), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "Participación"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Quiénes enviaron más mensajes"),
      h("p", { class: "slide-lead" }, "Usamos los nombres o apodos de WhatsApp y omitimos los teléfonos. El orden es solo por cantidad de mensajes, no por calidad del aporte."),
      h("div", { class: "podium" },
        top3.map((a, i) =>
          h("article", { class: `podium-card${i === 0 ? " p1" : ""}` },
            h("div", { class: "medal" }, `#${i + 1}`),
            h("div", { class: "who" }, a.label),
            h("div", { class: "cnt num" }, fmtInt(a.messages)),
            h("div", { class: "meta num" }, `${fmtPct(a.share)} · ${fmtInt(a.active_days)} días activos`),
          ))),
      voiceBoxes.length
        ? h("div", { class: "highlights" },
            voiceBoxes.map(([tag, val, det]) =>
              h("div", { class: "hi-box" }, h("div", { class: "tag" }, tag), h("div", { class: "val num" }, val), h("div", { class: "det" }, det))))
        : null,
      h("p", { class: "reader-note" },
        "Y si vos sos de quienes leen sin escribir, también sos parte de esto. Cuando querás, el chat está abierto."),
      rest.length
        ? [
            h("div", { class: "subhead" }, `Del puesto 4 al ${3 + rest.length}`),
            h("div", { class: "bars" },
              rest.map((a, i) =>
                h("div", { class: "bar-row" },
                  h("span", { class: "bar-rank" }, `#${i + 4}`),
                  h("span", { class: "bar-name" }, a.label),
                  h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((a.messages / mx) * 100))}%` } })),
                  h("span", { class: "bar-val num" }, h("b", null, fmtInt(a.messages)), ` mensajes · ${fmtPct(a.share)}`),
                ))),
          ]
        : null,
      ch.awards.length
        ? [
            h("div", { class: "subhead" }, "Destacados"),
            h("div", { class: "awards-grid" },
              ch.awards.map((aw) =>
                h("div", { class: "award" },
                  h("div", { class: "ak" }, aw.kicker),
                  h("div", { class: "awho" }, aw.label),
                  h("div", { class: "aval num" }, aw.value),
                  h("div", { class: "arule" }, aw.rule),
                ))),
          ]
        : null,
    );
  }

  return h("section", { class: slideClass(st, 7), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Participación"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo se repartieron los mensajes"),
    h("p", { class: "slide-lead" }, "Totales del grupo sin identificar a nadie."),
    buildConcentrationChart(ch),
  );
}

function renderRoundtable(st: AppState, rerender: (focusKey?: string) => void): HTMLElement {
  const rt = st.roundtable;
  const families = rt?.families.filter((f) => f.models.length > 0) ?? [];
  if (!rt || !families.length) {
    return h("section", { class: slideClass(st, 8), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "Puntos de vista"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Qué dicen los modelos sobre FAIR.CR"),
      h("div", { class: "empty" }, "Las respuestas de los modelos todavía no están disponibles."),
    );
  }

  const activeFam = families.find((f) => f.id === st.familyId) ?? families[0]!;
  const activeModelId = st.modelByFamily[activeFam.id] ?? activeFam.models[0]?.id ?? "";
  const activeModel = activeFam.models.find((m) => m.id === activeModelId) ?? activeFam.models[0];
  if (!activeModel) {
    return h("section", { class: slideClass(st, 8), css: slideEnterStyle(st) }, h("div", { class: "empty" }, "La respuesta de este modelo no está disponible."));
  }

  const flatModels: Array<{ famId: string; modelId: string }> = [];
  for (const fam of families) {
    for (const m of fam.models) {
      flatModels.push({ famId: fam.id, modelId: m.id });
    }
  }
  const currentFlatIdx = Math.max(
    0,
    flatModels.findIndex((x) => x.famId === activeFam.id && x.modelId === activeModel.id),
  );
  const advanceModel = (): void => {
    const next = flatModels[(currentFlatIdx + 1) % flatModels.length];
    if (!next) return;
    st.familyId = next.famId;
    st.modelByFamily[next.famId] = next.modelId;
    track("roundtable_model", { family: next.famId, model: next.modelId });
    rerender("next-model-btn");
  };

  const selectFamily = (famId: string): void => {
    st.familyId = famId;
    const famObj = families.find((f) => f.id === famId);
    const chosenModel = st.modelByFamily[famId] ?? famObj?.models[0]?.id ?? "";
    track("roundtable_model", { family: famId, model: chosenModel });
    rerender(`fam-${famId}`);
  };

  const totalModels = flatModels.length;
  const localModels = families.find((f) => f.id === "local")?.models.length ?? 0;
  const cloudModels = Math.max(0, totalModels - localModels);
  const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;

  const copyPrompt = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(rt.prompt);
      showToast("Pregunta copiada.");
    } catch {
      showToast("Seleccioná la pregunta y copiala.");
    }
  };

  const howItWorks = h("details", { class: "transparency" },
    h("summary", null, "¿Qué recibieron los modelos y cómo cuidamos la privacidad?"),
    h("div", { class: "how-body" },
      h("ol", { class: "how-steps" },
        h("li", null, "Reunimos los números del año y una muestra de mensajes de cada mes"),
        h("li", null, `Les hicimos la misma pregunta a ${totalModels} modelos`),
        h("li", null, `Agrupamos sus respuestas en ${families.length} familias`),
      ),
      h("div", { class: "how-grid" },
        h("div", { class: "how-card" },
          h("h4", null, "Qué recibieron"),
          h("p", null,
            `Los ${totalModels} modelos recibieron la misma pregunta y el mismo material: los números del año (${fmtInt(ch.totals.participant_messages)} mensajes, ${fmtInt(ch.totals.active_authors)} usuarios activos y ${fmtInt(ch.totals.active_days)} días con actividad), qué tan seguido apareció cada tema y una muestra de mensajes de cada mes en orden de fecha. Ninguno leyó el chat completo. ${localModels} modelos corrieron en una computadora local con Ollama y para los otros ${cloudModels} enviamos ese mismo material a servicios en la nube.`),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Cómo cuidamos la privacidad"),
          h("p", null,
            "Cambiamos los nombres por códigos como P01 y P02. Quitamos teléfonos, correos, @menciones, nombres completos de perfil y los enlaces que reconocimos como invitaciones o reuniones privadas. No es infalible: algún nombre suelto dentro de una frase o los detalles de una anécdota pudieron quedar en la muestra."),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Qué es conteo y qué es opinión"),
          h("p", null,
            h("strong", null, "Conteos: "),
            "todos los números de este Wrapped son conteos exactos hechos en una computadora local con Community Lens, usando consultas SQL y reglas fijas. Ninguna IA los calculó."),
          h("p", null,
            h("strong", null, "Opiniones: "),
            "lo que leés en esta sección sobre qué sabe la comunidad y qué podría mejorar es la opinión de cada modelo, no un dato medido."),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Qué se publica y qué no"),
          h("p", null,
            "Este sitio no guarda ni publica la muestra, los mensajes originales ni citas textuales de participantes. Tampoco teléfonos, enlaces privados de invitación o reunión, ni stickers con fotos privadas de miembros del grupo."),
          ch.include_authors
            ? h("p", null,
                "En otras secciones vas a ver algunos nombres o apodos de WhatsApp, por ejemplo quién compartió más enlaces o stickers. Esos datos salen de los conteos del grupo y solo muestran cantidad de mensajes, no calidad del aporte.")
            : null,
        ),
      ),
      h("details", { class: "prompt-box" },
        h("summary", null, `La pregunta que recibieron los ${totalModels} modelos`),
        h("blockquote", null, rt.prompt),
        h("p", { class: "prompt-note" },
          "Donde la pregunta dice «histórico seudonimizado», se refiere a los conteos y la muestra con códigos en lugar de nombres. Los modelos no recibieron el chat completo. También recibieron las mismas instrucciones de formato y extensión para responder."),
        h("button", { type: "button", class: "btn-mini", onclick: () => { void copyPrompt(); } }, "Copiar la pregunta"),
      ),
    ),
  );

  const cleanHeadline = activeModel.headline.replace(/\.$/, "");
  const wildcardText = activeModel.wildcard?.text?.trim() ?? "";

  return h("section", { class: slideClass(st, 8), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Puntos de vista · diferentes modelos"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "¿Cómo ven los modelos a FAIR.CR rumbo a un 2027 cargado de IA?"),
    h("p", { class: "slide-lead" },
      `Les hicimos exactamente la misma pregunta a ${totalModels} modelos de ${families.length} familias, incluidos modelos locales, usando los números del año y una muestra sin nombres reales. Es la lectura de cada modelo, no la postura de FAIR.`),
    howItWorks,
    rt.consensus.length
      ? h("div", { class: "consensus-box" },
          h("h3", null, "En qué coinciden las familias"),
          h("ul", null, rt.consensus.map((pt) => h("li", null, pt))),
        )
      : null,
    h("div", { class: "family-tabs", role: "tablist", "aria-label": "Familias de modelos" },
      families.map((fam, idx) => {
        const isOn = fam.id === activeFam.id;
        return h("button", {
          type: "button",
          id: `tab-${fam.id}`,
          role: "tab",
          tabindex: isOn ? "0" : "-1",
          "aria-selected": isOn ? "true" : "false",
          "aria-controls": "rt-panel",
          "data-focus-key": `fam-${fam.id}`,
          class: `fam-tab${isOn ? " on" : ""}`,
          css: { "--tab-accent": safeColorHex(fam.accent) },
          onclick: () => selectFamily(fam.id),
          onkeydown: (ev: KeyboardEvent) => {
            if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
              ev.preventDefault();
              ev.stopPropagation();
              const nextIdx = (idx + (ev.key === "ArrowRight" ? 1 : -1) + families.length) % families.length;
              const nextFam = families[nextIdx];
              if (nextFam) selectFamily(nextFam.id);
            }
          },
        }, familyIcon(fam.id), fam.name);
      })),
    activeFam.models.length > 1
      ? h("div", { class: "model-subtabs", role: "group", "aria-label": `Modelos de ${activeFam.name}` },
          activeFam.models.map((m) =>
            h("button", {
              type: "button",
              "aria-pressed": m.id === activeModel.id ? "true" : "false",
              "data-focus-key": `model-${activeFam.id}-${m.id}`,
              class: `model-pill${m.id === activeModel.id ? " on" : ""}`,
              onclick: () => {
                st.modelByFamily[activeFam.id] = m.id;
                track("roundtable_model", { family: activeFam.id, model: m.id });
                rerender(`model-${activeFam.id}-${m.id}`);
              },
            }, m.label)))
      : null,
    h("article", { class: "rt-card", id: "rt-panel", role: "tabpanel", "aria-labelledby": `tab-${activeFam.id}` },
      h("div", { class: "rt-head" },
        h("strong", null, activeModel.label),
        h("span", { class: "rt-badge" }, activeModel.badge),
      ),
      h("p", { class: "rt-quote" }, `«${cleanHeadline}»`),
      wildcardText
        ? h("div", { class: "rt-wildcard" },
            h("h4", null, WILDCARD_LABELS[activeModel.wildcard?.kind ?? ""] ?? "Mirada libre"),
            h("p", null, wildcardText))
        : null,
      h("button", {
        type: "button",
        class: "rt-toggle",
        "aria-expanded": st.rtShowAnalysis ? "true" : "false",
        "data-focus-key": "rt-analysis-toggle",
        onclick: () => {
          st.rtShowAnalysis = !st.rtShowAnalysis;
          rerender("rt-analysis-toggle");
        },
      }, st.rtShowAnalysis ? "Ocultar análisis completo ▴" : "Leer análisis completo (qué se ve y qué quedó abierto) ▾"),
      st.rtShowAnalysis
        ? h("div", { class: "rt-cols" },
            h("div", { class: "rt-block" }, h("h4", null, "Lo que se ve en el chat"), h("p", null, activeModel.strengths)),
            h("div", { class: "rt-block opp" }, h("h4", null, "Lo que quedó abierto"), h("p", null, activeModel.opportunities)),
          )
        : null,
      h("div", null,
        h("div", { class: "subhead", css: { "margin-top": "4px" } }, "Ideas para un 2027 cargado de IA"),
        h("ol", { class: "rt-tips" }, activeModel.agentic_tips.map((tip) =>
          typeof tip === "string"
            ? h("li", null, tip)
            : h("li", null,
                tip.title ? h("strong", { class: "rt-tip-title" }, `${tip.title}. `) : null,
                tip.text))),
      ),
      h("p", { class: "rt-closing" }, activeModel.closing),
      totalModels > 1
        ? h("div", { class: "rt-foot" },
            h("button", {
              type: "button",
              class: "btn-mini",
              "data-focus-key": "next-model-btn",
              onclick: advanceModel,
            }, `Modelo ${currentFlatIdx + 1} de ${totalModels} · Ver siguiente →`))
        : null,
    ),
  );
}

function renderOutro(st: AppState, ch: WrappedChannel): HTMLElement {
  const cta = st.data.cta;
  const waHref = safeHttpUrl(cta.whatsapp_url);
  const siteHref = safeHttpUrl(cta.site_url);
  // Si el sitio es fair.cr, el botón lleva directo a la página de cómo participar.
  const joinHref = siteHref && /^https?:\/\/(www\.)?fair\.cr\/?$/.test(siteHref) ? "https://fair.cr/actuar" : siteHref;

  return h("section", { class: slideClass(st, 9), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "Compartir"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Llevate el resumen del grupo"),
    h("p", { class: "slide-lead" }, "Compartí la imagen resumen en WhatsApp o con alguien interesado en inteligencia artificial en Costa Rica."),
    h("div", { class: "hero-actions" },
      h("button", { class: "btn-primary", type: "button", onclick: (ev: Event) => { void handleDownloadPng(st.data, ch, st.roundtable, "outro", ev.currentTarget as HTMLButtonElement); } }, "Compartir imagen"),
    ),
    h("div", { class: "cta-box" },
      h("h3", null, cta.headline),
      h("p", null, cta.body),
      h("div", { class: "cta-actions" },
        waHref
          ? h("a", {
              class: "btn-whatsapp",
              href: waHref,
              target: "_blank",
              rel: "noopener noreferrer",
              "aria-label": "Unirme a la comunidad de WhatsApp (abre en una pestaña nueva)",
              onclick: () => track("cta_click", { target: "whatsapp" }),
            }, whatsappIcon(), "Unirme a la comunidad")
          : null,
        joinHref
          ? h("a", {
              class: "btn-ghost",
              href: joinHref,
              target: "_blank",
              rel: "noopener noreferrer",
              onclick: () => track("cta_click", { target: "fair_cr" }),
            }, "Ver cómo participar en fair.cr ↗")
          : null,
      ),
    ),
    h("ul", { class: "limits" },
      h("li", null, "Todos los números se calcularon en local con Community Lens, sin IA. Este sitio no guarda mensajes del chat, teléfonos ni enlaces privados."),
      h("li", null, "En la sección de Puntos de vista podés ver qué recibieron los modelos y leer la pregunta exacta que les hicimos."),
    ),
    h("div", { class: "foot-meta" },
      h("span", null, `${st.data.community} · ${ch.label} · ${fmtGeneratedDate(st.data.generated_at, ch.timezone)}`),
      h("span", { class: "repo-links" },
        h("a", { href: COMMUNITY_LENS_REPO, target: "_blank", rel: "noopener noreferrer" }, "Repo Community Lens ↗"),
        h("a", { href: WRAPPED_SITE_REPO, target: "_blank", rel: "noopener noreferrer" }, "Repo de este sitio ↗"),
      ),
    ),
  );
}

function mountApp(root: HTMLElement, st: AppState): void {
  let activeTouchId: number | null = null;
  let touchStartX = 0;
  let touchStartY = 0;

  const rerender = (focusKey?: string, resetScroll = false): void => {
    const prevScrollY = window.scrollY;
    st.animateSlide = resetScroll;
    const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;
    const activeAtm = SLIDE_ATMOSPHERES[st.slideIndex] ?? "atm-noche";
    const themeColor = SLIDE_THEME_COLORS[st.slideIndex] ?? "#0b1229";
    syncThemeColor(themeColor);

    const go = (idx: number): void => {
      const clamped = Math.max(0, Math.min(SLIDE_LABELS.length - 1, idx));
      if (clamped === st.slideIndex) return;
      st.navDir = clamped > st.slideIndex ? 1 : -1;
      st.slideIndex = clamped;
      rerender("slide-heading", true);
    };

    const pendingQuizOnCurrent =
      (st.slideIndex === 1 && hasPendingMonthQuiz(st, ch)) ||
      (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch));

    const goForward = (): void => {
      if (st.slideIndex === 1 && hasPendingMonthQuiz(st, ch)) {
        st.revealed.month = true;
        track("quiz_answer", { quiz: "month", correct: false, skipped: true });
        rerender("slide-heading", true);
        return;
      }
      if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
        st.revealed.domain = true;
        track("quiz_answer", { quiz: "domain", correct: false, skipped: true });
        rerender("slide-heading", true);
        return;
      }
      go(st.slideIndex + 1);
    };

    const isCover = st.slideIndex === 0;
    const isLastSlide = st.slideIndex === SLIDE_LABELS.length - 1;
    // En el último paso no hay "siguiente": el CTA principal devuelve al inicio.
    const forwardLabel = pendingQuizOnCurrent ? "Ver respuesta" : isLastSlide ? "Volver al inicio" : "Sección siguiente";
    const onForward = isLastSlide && !pendingQuizOnCurrent ? () => go(0) : goForward;

    const brandSuffix = titleSuffix(st.data);
    const progressStrip = h("div", { class: "progress-strip", "aria-hidden": "true" },
      SLIDE_LABELS.map((_, idx) =>
        h("span", { class: idx < st.slideIndex ? "done" : idx === st.slideIndex ? "active" : "" })));

    const topbar = h("header", { class: "topbar" },
      h("div", { class: "topbar-inner" },
        h("button", {
          type: "button",
          class: "brand-group brand-home",
          "aria-label": "Volver al inicio",
          onclick: () => go(0),
        },
          brandSuffix != null
            ? [brandWordmark(st.data.community), brandSuffix ? h("span", { class: "brand-year" }, brandSuffix) : null]
            : h("span", { class: "brand-wordmark" }, st.data.title),
        ),
        h("div", { class: "topbar-controls" },
          h("span", { class: "top-step num", "aria-hidden": "true" }, `${st.slideIndex + 1}/${SLIDE_LABELS.length}`),
          // En la portada el único CTA es «Empezar»: sin flechas arriba ni barra inferior.
          isCover ? null : [
            h("button", {
              type: "button",
              class: "top-nav-btn",
              "aria-label": "Sección anterior",
              onclick: () => go(st.slideIndex - 1),
            }, "‹"),
            h("button", {
              type: "button",
              class: "top-nav-btn next",
              "aria-label": forwardLabel,
              onclick: onForward,
            }, isLastSlide && !pendingQuizOnCurrent ? "↺" : "›"),
          ],
        ),
      ),
      progressStrip,
    );

    const renderSlide = (idx: number): HTMLElement => {
      switch (idx) {
        case 0: return renderHero(st, ch, go, rerender);
        case 1: return renderPulse(st, ch, rerender);
        case 2: return renderSchedule(st, ch);
        case 3: return renderSources(st, ch, rerender);
        case 4: return renderMediaAndEcosystem(st, ch, rerender);
        case 5: return renderStickers(st, ch, rerender);
        case 6: return renderFormats(st, ch);
        case 7: return renderVoices(st, ch);
        case 8: return renderRoundtable(st, rerender);
        default: return renderOutro(st, ch);
      }
    };

    const stage = h("main", { class: isCover ? "stage stage-cover" : "stage" }, renderSlide(st.slideIndex));

    const storyNav = isCover ? null : h("nav", { class: "story-nav", "aria-label": "Navegación entre secciones" },
      h("div", { class: "story-nav-inner" },
        h("button", {
          type: "button",
          class: "nav-btn",
          "aria-label": "Sección anterior",
          onclick: () => go(st.slideIndex - 1),
        }, "‹ Anterior"),
        h("span", { class: "story-counter" }, `${SLIDE_LABELS[st.slideIndex]} · ${st.slideIndex + 1} de ${SLIDE_LABELS.length}`),
        h("button", {
          type: "button",
          class: "nav-btn next",
          "aria-label": forwardLabel,
          onclick: onForward,
        }, pendingQuizOnCurrent ? "Ver respuesta ›" : isLastSlide ? "↺ Volver al inicio" : "Siguiente ›"),
      ),
    );

    const shell = h("div", { class: `app-shell mode-story ${activeAtm}` },
      topbar,
      stage,
      storyNav,
    );

    root.replaceChildren(shell);
    // En móvil la pestaña de familia activa nunca debe quedar fuera de la fila deslizable.
    root.querySelector(".fam-tab.on")?.scrollIntoView({ inline: "nearest", block: "nearest" });
    trackSlideOnce(st.slideIndex, SLIDE_LABELS[st.slideIndex] ?? String(st.slideIndex));

    if (resetScroll) {
      window.scrollTo({ top: 0, behavior: "auto" });
    } else {
      window.scrollTo({ top: prevScrollY, behavior: "auto" });
    }

    if (focusKey === "slide-heading") {
      root.querySelector<HTMLElement>("[data-slide-heading='true']")?.focus({ preventScroll: true });
    } else if (focusKey) {
      root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
    }
    if (focusKey === "next-model-btn") {
      // El modelo siguiente se lee desde el inicio de su tarjeta.
      root.querySelector("#rt-panel")?.scrollIntoView({ block: "start", behavior: "auto" });
    }
  };

  window.addEventListener("keydown", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (target && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.closest("[role='tablist']"))) {
      return;
    }
    const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;
    if (ev.key === "ArrowRight") {
      if (st.slideIndex === 1 && hasPendingMonthQuiz(st, ch)) {
        st.revealed.month = true;
        track("quiz_answer", { quiz: "month", correct: false, skipped: true });
        rerender("slide-heading", true);
      } else if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
        st.revealed.domain = true;
        track("quiz_answer", { quiz: "domain", correct: false, skipped: true });
        rerender("slide-heading", true);
      } else if (st.slideIndex < SLIDE_LABELS.length - 1) {
        st.navDir = 1;
        st.slideIndex++;
        rerender("slide-heading", true);
      }
    } else if (ev.key === "ArrowLeft") {
      if (st.slideIndex > 0) {
        st.navDir = -1;
        st.slideIndex--;
        rerender("slide-heading", true);
      }
    }
  });

  root.addEventListener("touchstart", (ev) => {
    if (ev.touches.length !== 1) { activeTouchId = null; return; }
    const target = ev.target as HTMLElement | null;
    if (target?.closest("button, a, summary, input, [role='tablist'], .chart-shell, .family-tabs")) {
      activeTouchId = null;
      return;
    }
    const t = ev.changedTouches[0];
    if (!t) return;
    activeTouchId = t.identifier;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });

  root.addEventListener("touchend", (ev) => {
    if (activeTouchId == null) return;
    const t = Array.from(ev.changedTouches).find((item) => item.identifier === activeTouchId);
    activeTouchId = null;
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;
      if (dx < 0) {
        if (st.slideIndex === 1 && hasPendingMonthQuiz(st, ch)) {
          st.revealed.month = true;
          track("quiz_answer", { quiz: "month", correct: false, skipped: true });
          rerender("slide-heading", true);
        } else if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
          st.revealed.domain = true;
          track("quiz_answer", { quiz: "domain", correct: false, skipped: true });
          rerender("slide-heading", true);
        } else if (st.slideIndex < SLIDE_LABELS.length - 1) {
          st.navDir = 1;
          st.slideIndex++;
          rerender("slide-heading", true);
        }
      } else if (dx > 0 && st.slideIndex > 0) {
        st.navDir = -1;
        st.slideIndex--;
        rerender("slide-heading", true);
      }
    }
  }, { passive: true });

  track("wrapped_view", {
    viewport: window.innerWidth <= 720 ? "mobile" : "desktop",
  });
  rerender();
}

async function fetchJsonOptional<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ctype = res.headers.get("content-type") ?? "";
    if (!ctype.includes("json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (!root) return;
  try {
    const [wRes, roundtable] = await Promise.all([
      fetch(assetUrl("data/wrapped.json")),
      fetchJsonOptional<RoundtableData>(assetUrl("data/roundtable.json")),
    ]);
    if (!wRes.ok) throw new Error(`No se pudo cargar wrapped.json (${wRes.status})`);
    const data = (await wRes.json()) as WrappedData;
    if (!Array.isArray(data.channels) || !data.channels.length) {
      throw new Error("Todavía no hay datos de un grupo para mostrar.");
    }
    const validFamilies = roundtable?.families.filter((f) => Array.isArray(f.models) && f.models.length > 0) ?? [];
    const firstFamily = validFamilies[0]?.id ?? "";
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    const slideParam = Number(new URLSearchParams(window.location.search).get("slide"));
    let initialSlide = 0;
    if (hash === "puntos-de-vista" || hash === "ia" || hash === "modelos") {
      initialSlide = 8;
    } else if (Number.isInteger(slideParam) && slideParam >= 1 && slideParam <= SLIDE_LABELS.length) {
      initialSlide = slideParam - 1;
    }
    const state: AppState = {
      data,
      roundtable,
      channelIndex: 0,
      slideIndex: initialSlide,
      navDir: 1,
      animateSlide: true,
      revealed: { month: false, domain: false },
      quizPick: { month: null, domain: null },
      familyId: firstFamily,
      modelByFamily: {},
      openStickerPackId: null,
      showSpamStickers: false,
      mediaScope: "all",
      rtShowAnalysis: typeof window !== "undefined" ? window.innerWidth > 720 : true,
    };
    mountApp(root, state);
  } catch (err) {
    root.replaceChildren(
      h("div", { class: "app-shell mode-story atm-noche" },
        h("header", { class: "topbar" },
          h("div", { class: "topbar-inner" }, h("span", { class: "brand-wordmark" }, "fair", h("span", { class: "dot" }, ".cr")))),
        h("main", { class: "stage" },
          h("section", { class: "slide atm-noche" },
            h("h2", { class: "slide-title" }, "No se pudo abrir el resumen"),
            h("p", { class: "slide-lead" }, err instanceof Error ? err.message : "Volvé a cargar la página para intentarlo de nuevo."),
          )),
      ),
    );
  }
}

void boot();

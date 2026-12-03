import "@fontsource-variable/hanken-grotesk/wght.css";
import "./styles.css";
import { buildConcentrationChart, buildHeatmapChart, buildMonthlyChart } from "./charts";
import {
  animateCount,
  fmtDayShort,
  fmtDec,
  fmtInt,
  fmtPct,
  h,
  monthFull,
  monthNameOnly,
  safeColorHex,
  safeHttpUrl,
  safeStickerSrc,
  shortUrl,
  svgEl,
} from "./format";
import { downloadSummaryPng } from "./shareCard";
import type { RoundtableData, WrappedChannel, WrappedData } from "./types";

type ViewMode = "story" | "poster";
type MediaScopeFilter = "all" | "cr" | "intl";

interface AppState {
  data: WrappedData;
  roundtable: RoundtableData | null;
  channelIndex: number;
  mode: ViewMode;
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
}

const SLIDE_LABELS = [
  "Portada",
  "Pulso",
  "Horario",
  "Fuentes",
  "Prensa & IA",
  "Stickers",
  "Formatos",
  "Voces",
  "Mesa IA",
  "Compartir",
] as const;

// Afiches FAIR con ritmo (Opción A / Síntesis C): nunca la misma atmósfera dos veces seguidas.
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

function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel.replace(/^\/+/, "")}`;
}

function syncThemeColor(hex: string): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = hex;
  document.body.style.backgroundColor = hex;
}

// Wordmark tipográfico inspirado en el logotipo de fair.cr: "fair" + ".cr" con acento.
function brandWordmark(community: string, cls = "brand-wordmark"): HTMLElement {
  const name = community.trim().toLowerCase();
  const dot = name.indexOf(".");
  return dot > 0
    ? h("span", { class: cls }, name.slice(0, dot), h("span", { class: "dot" }, name.slice(dot)))
    : h("span", { class: cls }, name);
}

// Parte del título que sigue al nombre de la comunidad (p. ej. "Wrapped 2026").
function titleSuffix(data: WrappedData): string | null {
  const community = data.community.trim();
  if (!community || !data.title.toLowerCase().startsWith(community.toLowerCase())) return null;
  return data.title.slice(community.length).trim();
}

// Cinta azul decorativa: el motivo que recorre las ilustraciones de fair.cr.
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

let toastTimer: number | null = null;
function showToast(msg: string): void {
  document.querySelector(".toast")?.remove();
  const el = h("div", { class: "toast", role: "status", "aria-live": "polite" }, msg);
  document.body.appendChild(el);
  if (toastTimer != null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2800);
}

async function handleDownloadPng(data: WrappedData, ch: WrappedChannel): Promise<void> {
  try {
    const outcome = await downloadSummaryPng(data, ch);
    showToast(outcome === "shared" ? "Tarjeta PNG lista para compartir." : "Tarjeta PNG descargada.");
  } catch (err) {
    showToast(err instanceof Error ? err.message : "No se pudo generar la tarjeta PNG.");
  }
}

function slideClass(st: AppState, idx: number, extra = ""): string {
  const atm = SLIDE_ATMOSPHERES[idx] ?? "atm-noche";
  const anim = st.mode === "story" && st.animateSlide ? " animate-in" : "";
  return `slide ${atm}${anim}${extra ? ` ${extra}` : ""}`;
}

function slideEnterStyle(st: AppState): Record<string, string> | undefined {
  return st.mode === "story" ? { "--enter-x": `${st.navDir * 18}px` } : undefined;
}

function hasPendingMonthQuiz(st: AppState, ch: WrappedChannel): boolean {
  if (st.mode !== "story" || st.revealed.month || !ch.peak_month || ch.monthly.length < 4) return false;
  const others = ch.monthly.filter((m) => m.month !== ch.peak_month!.month && !m.partial);
  return others.length >= 3;
}

function hasPendingDomainQuiz(st: AppState, ch: WrappedChannel): boolean {
  return st.mode === "story" && !st.revealed.domain && ch.top_domains.length >= 4 && Boolean(ch.top_domains[0]);
}

function buildQuiz(
  tag: string,
  question: string,
  options: Array<{ id: string; label: string }>,
  onPick: (id: string) => void,
  onSkip: () => void,
): HTMLElement {
  return h("div", { class: "quiz-stage" },
    h("div", { class: "quiz-pill" }, tag),
    h("h2", { class: "quiz-question", tabindex: "-1", "data-slide-heading": "true" }, question),
    h("div", { class: "quiz-options" },
      options.map((opt) =>
        h("button", { class: "quiz-opt", type: "button", onclick: () => onPick(opt.id) }, opt.label),
      ),
    ),
    h("button", { class: "quiz-skip", type: "button", onclick: onSkip }, "Ver el dato de una vez →"),
  );
}

function renderHero(
  st: AppState,
  ch: WrappedChannel,
  goNext: () => void,
  rerender: (focusKey?: string) => void,
): HTMLElement {
  const t = ch.totals;
  const activePct = t.conversation_days ? fmtPct(t.active_days / t.conversation_days) : "—";
  const mBig = h("div", { class: "big num" }, fmtInt(t.participant_messages));
  const aBig = h("div", { class: "big num" }, fmtInt(t.active_authors));
  const dBig = h("div", { class: "big num" }, fmtInt(t.active_days));
  const lBig = h("div", { class: "big num" }, fmtInt(t.total_links));

  if (st.mode === "story") {
    requestAnimationFrame(() => {
      animateCount(mBig, t.participant_messages);
      animateCount(aBig, t.active_authors);
      animateCount(dBig, t.active_days);
      animateCount(lBig, t.total_links);
    });
  }

  const suffix = titleSuffix(st.data);
  const name = st.data.community.trim().toLowerCase();
  const dot = name.indexOf(".");

  return h("section", { class: slideClass(st, 0, "span-2"), css: slideEnterStyle(st) },
    heroRibbon(),
    h("div", { class: "hero-meta" },
      h("span", { class: "pill hi" }, ch.label),
      h("span", { class: "pill" }, ch.period_span),
      st.data.channels.length > 1
        ? st.data.channels.map((c, idx) =>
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
            }, c.label))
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
    h("div", { class: "hero-stats" },
      h("div", { class: "stat-tile" }, mBig, h("div", { class: "lbl" }, "Mensajes"), h("div", { class: "sub" }, `${fmtDec(ch.averages.per_day)} por día`)),
      h("div", { class: "stat-tile" }, aBig, h("div", { class: "lbl" }, "Voces activas"), h("div", { class: "sub" }, "Participantes")),
      h("div", { class: "stat-tile" }, dBig, h("div", { class: "lbl" }, "Días con chat"), h("div", { class: "sub" }, `${activePct} del año`)),
      h("div", { class: "stat-tile" }, lBig, h("div", { class: "lbl" }, "Enlaces"), h("div", { class: "sub" }, `${fmtInt(t.distinct_domains)} dominios`)),
    ),
    st.mode === "story"
      ? h("div", { class: "hero-actions" },
          h("button", { class: "btn-primary", type: "button", onclick: goNext }, "Empezar el recorrido →"),
          h("button", { class: "btn-ghost", type: "button", onclick: () => { void handleDownloadPng(st.data, ch); } }, "Compartir PNG"),
        )
      : null,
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

    return h("section", { class: slideClass(st, 1, "span-2"), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "01 · El pulso del año"),
      buildQuiz(
        "¡Adiviná!",
        `¿Cuál fue el mes más encendido de ${st.data.community} en ${ch.period_badge}?`,
        opts,
        (id) => { st.quizPick.month = id; st.revealed.month = true; rerender("slide-heading", true); },
        () => { st.revealed.month = true; rerender("slide-heading", true); },
      ),
    );
  }

  const boxes: Array<[string, string, string]> = [];
  if (correct) {
    boxes.push(["Mes récord", correct.label, `${fmtInt(correct.messages)} mensajes · ${fmtInt(correct.authors)} voces`]);
  }
  if (ch.peak_day) {
    boxes.push(["Día récord", ch.peak_day.label, `${fmtInt(ch.peak_day.messages)} mensajes · ${fmtInt(ch.peak_day.authors)} voces`]);
  }
  if (ch.longest_streak) {
    boxes.push(["Racha seguida", `${fmtInt(ch.longest_streak.days)} días`, `${fmtDayShort(ch.longest_streak.start)} → ${fmtDayShort(ch.longest_streak.end)}`]);
  }
  if (ch.averages.per_day != null) {
    boxes.push(["Ritmo diario", `${fmtDec(ch.averages.per_day)} msgs/día`, `${fmtInt(ch.totals.silent_days)} días en silencio`]);
  }

  const feedback = st.quizPick.month && correct
    ? h("div", { class: "quiz-feedback", role: "status", "aria-live": "polite" },
        st.quizPick.month === correct.month
          ? `¡Le pegaste! ${correct.label} lideró el año con ${fmtInt(correct.messages)} mensajes.`
          : `Elegiste ${monthFull(st.quizPick.month)}, pero el récord fue ${correct.label} (${fmtInt(correct.messages)} mensajes).`)
    : null;

  return h("section", { class: slideClass(st, 1, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "01 · El pulso del año"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      correct ? `${correct.label} rompió el chat` : "Cómo respiró la conversación mes a mes"),
    h("p", { class: "slide-lead" },
      correct && ch.longest_streak
        ? `${fmtInt(correct.messages)} mensajes en un solo mes y una racha de ${fmtInt(ch.longest_streak.days)} días consecutivos sin apagarse.`
        : "Actividad visible de participantes mes a mes durante todo el período."),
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
    boxes.push(["Día favorito", ch.peak_weekday.label, `${fmtInt(ch.peak_weekday.messages)} mensajes (${fmtPct(ch.peak_weekday.share)})`]);
  }
  if (ch.averages.peak_hour != null) {
    const hr = String(ch.averages.peak_hour).padStart(2, "0");
    boxes.push(["Hora pico", `${hr}:00 – ${hr}:59`, `${fmtInt(ch.averages.peak_hour_messages)} msgs · ${fmtDec(ch.averages.peak_hour_per_day)}/día`]);
  }
  if (peakDp && peakDp.messages > 0) {
    boxes.push(["Franja dominante", peakDp.label, `${peakDp.span} (${fmtPct(peakDp.share)})`]);
  }

  const peakTitle = ch.averages.peak_hour != null
    ? `El pico llega a las ${String(ch.averages.peak_hour).padStart(2, "0")}:00`
    : "Cuándo se prende el chat";

  return h("section", { class: slideClass(st, 2, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "02 · Reloj de la comunidad"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, peakTitle),
    h("p", { class: "slide-lead" }, `Mapa de calor por día y hora local (${ch.timezone}). Tocá cualquier celda para ver el detalle.`),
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
          h("div", { class: "cnt num" }, `${fmtInt(dp.messages)} msgs`),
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
    return h("section", { class: slideClass(st, 3, "span-2"), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "03 · Fuentes y referencias"),
      buildQuiz(
        "¡Adiviná!",
        `De ${fmtInt(ch.totals.total_links)} enlaces compartidos, ¿cuál fue la fuente #1 del grupo?`,
        ordered.map((d) => ({ id: d.domain, label: d.domain })),
        (id) => { st.quizPick.domain = id; st.revealed.domain = true; rerender("slide-heading", true); },
        () => { st.revealed.domain = true; rerender("slide-heading", true); },
      ),
    );
  }

  const mx = Math.max(...doms.map((d) => d.links), 1);
  const feedback = st.quizPick.domain && topDom
    ? h("div", { class: "quiz-feedback", role: "status", "aria-live": "polite" },
        st.quizPick.domain === topDom.domain
          ? `¡Exacto! ${topDom.domain} fue la fuente #1 con ${fmtInt(topDom.links)} enlaces.`
          : `Elegiste ${st.quizPick.domain}, pero la fuente #1 fue ${topDom.domain} (${fmtInt(topDom.links)} enlaces).`)
    : null;

  return h("section", { class: slideClass(st, 3, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "03 · Fuentes y referencias"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      topDom ? `${topDom.domain} lideró lo que leímos` : "De dónde salió lo que leyó la comunidad"),
    h("p", { class: "slide-lead" },
      topDom
        ? `${fmtInt(ch.totals.total_links)} enlaces hacia ${fmtInt(ch.totals.distinct_domains)} dominios; ${topDom.domain} concentró el ${fmtPct(topDom.share)}.`
        : "No se encontraron enlaces públicos en este período."),
    feedback,
    doms.length
      ? h("div", { class: "bars" },
          doms.map((d, i) =>
            h("div", { class: "bar-row" },
              h("span", { class: "bar-rank" }, `#${i + 1}`),
              h("span", { class: "bar-name", title: d.domain }, d.domain),
              h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(3, Math.round((d.links / mx) * 100))}%` } })),
              h("span", { class: "bar-val num" }, h("b", null, fmtInt(d.links)), ` · ${fmtInt(d.messages)} msgs`),
            )))
      : h("div", { class: "empty" }, "Sin enlaces en el período."),
    ch.top_links.length
      ? [
          h("div", { class: "subhead" }, "Enlaces más reenviados"),
          h("ul", { class: "ref-list" },
            ch.top_links.map((lk) => {
              const href = safeHttpUrl(lk.url);
              return h("li", { class: "ref-item" },
                href
                  ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, shortUrl(lk.url))
                  : h("span", null, shortUrl(lk.url)),
                h("span", { class: "ref-meta" },
                  h("span", { class: "badge-count num" }, `${fmtInt(lk.shares)}×`), ` · ${lk.domain}`),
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
  const totalEco = eco.reduce((acc, item) => acc + item.links, 0) || 1;

  const list = !mo
    ? []
    : st.mediaScope === "cr"
      ? mo.cr_outlets
      : st.mediaScope === "intl"
        ? mo.intl_outlets
        : mo.all_outlets;
  const mxOut = Math.max(...list.map((o) => o.links), 1);
  const mxAi = Math.max(...aiDoms.map((d) => d.links), 1);

  return h("section", { class: slideClass(st, 4, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "04 · Prensa y ecosistema IA"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" },
      mo && mo.total_links > 0
        ? `${fmtInt(mo.distinct_outlets)} medios citados y fuentes técnicas`
        : "Medios de comunicación y fuentes técnicas"),
    h("p", { class: "slide-lead" },
      mo && mo.total_links > 0
        ? `${fmtInt(mo.total_links)} enlaces de prensa (${fmtInt(mo.cr_links)} de Costa Rica y ${fmtInt(mo.intl_links)} internacionales), más repos, papers y labs de IA.`
        : "Desglose por tipo de fuente de todos los enlaces públicos compartidos en el período."),
    eco.length
      ? [
          h("div", { class: "eco-bar", role: "img", "aria-label": "Proporción de enlaces por tipo de fuente" },
            eco.filter((e) => e.links > 0).map((e) =>
              h("div", {
                class: `eco-seg ${e.key}`,
                title: `${e.label}: ${fmtInt(e.links)} (${fmtPct(e.share)})`,
                css: { width: `${(e.links / totalEco) * 100}%` },
              }))),
          h("div", { class: "eco-legend" },
            eco.map((e) =>
              h("div", { class: "eco-item" },
                h("span", { class: `eco-dot ${e.key}`, "aria-hidden": "true" }),
                h("div", null, h("b", { class: "num" }, `${fmtInt(e.links)} · ${fmtPct(e.share)}`), h("span", null, e.label))))),
        ]
      : null,
    mo && mo.total_links > 0
      ? [
          h("div", { class: "subhead" }, "Medios de comunicación más compartidos"),
          h("div", { class: "media-filters", role: "group", "aria-label": "Ámbito de medios" },
            ([
              ["all", `Todos (${fmtInt(mo.total_links)})`],
              ["cr", `Costa Rica (${fmtInt(mo.cr_links)})`],
              ["intl", `Internacional (${fmtInt(mo.intl_links)})`],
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
                    h("span", { class: "bar-name", title: `${o.name} (${o.domain})` },
                      o.name,
                      h("span", { class: "scope-tag" }, o.scope === "cr" ? "CR" : "INTL")),
                    h("div", { class: "bar-track" },
                      h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((o.links / mxOut) * 100))}%` } })),
                    h("span", { class: "bar-val num" }, h("b", null, fmtInt(o.links)), ` · ${fmtInt(o.distinct_links)} notas`),
                  )))
            : h("div", { class: "empty" }, "Sin medios en esta categoría para el período."),
          mo.top_links.length
            ? [
                h("div", { class: "subhead" }, "Noticias más compartidas"),
                h("ul", { class: "ref-list" },
                  mo.top_links.map((lk) => {
                    const href = safeHttpUrl(lk.url);
                    return h("li", { class: "ref-item" },
                      href
                        ? h("a", { href, target: "_blank", rel: "noopener noreferrer" }, shortUrl(lk.url, 68))
                        : h("span", null, shortUrl(lk.url, 68)),
                      h("span", { class: "ref-meta" },
                        h("span", { class: "badge-count num" }, `${fmtInt(lk.shares)}×`),
                        ` · ${lk.outlet}`,
                        h("span", { class: "scope-tag" }, lk.scope === "cr" ? "CR" : "INTL")),
                    );
                  })),
              ]
            : null,
        ]
      : null,
    aiDoms.length
      ? [
          h("div", { class: "subhead" }, "Labs de IA, código y papers más citados"),
          h("div", { class: "bars" },
            aiDoms.map((d, i) =>
              h("div", { class: "bar-row" },
                h("span", { class: "bar-rank" }, `#${i + 1}`),
                h("span", { class: "bar-name", title: d.domain }, d.domain),
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((d.links / mxAi) * 100))}%` } })),
                h("span", { class: "bar-val num" }, h("b", null, fmtInt(d.links)), ` · ${fmtInt(d.messages)} msgs`),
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

  return h("section", { class: slideClass(st, 5, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "05 · Salón de la fama"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Los stickers que definieron el chat"),
    h("p", { class: "slide-lead" },
      `${fmtInt(stk.sticker_messages)} stickers comunitarios · ${fmtInt(stk.distinct)} diseños distintos.`),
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
              h("div", { class: "sticker-times num" }, `${fmtInt(it.times)}×`),
              ch.include_authors && it.senders.length
                ? h("div", { class: "sticker-sub" }, it.senders.slice(0, 2).map((s) => `${s.label} (${fmtInt(s.times)})`).join(", "))
                : null,
              h("div", { class: "sticker-sub" }, `${it.first_day} → ${it.last_day}`),
              hasPack && it.pack
                ? h("button", {
                    type: "button",
                    class: "btn-mini",
                    "aria-expanded": isOpen ? "true" : "false",
                    "data-focus-key": `pack-${it.id}`,
                    onclick: () => togglePack(it.id),
                  }, isOpen ? `Ocultar ${it.pack.length} variantes ▴` : `Ver ${it.pack.length} variantes ▾`)
                : null,
            );
          }))
      : h("div", { class: "empty" }, "No hay stickers con imagen en este período."),
    expandedPack && expandedPack.pack
      ? h("div", { class: "pack-drawer", role: "region", "aria-label": expandedPack.pack_label ?? "Variantes del pack" },
          h("div", { class: "pack-drawer-head" },
            h("strong", null, `${expandedPack.pack_label ?? "Pack"} · ${expandedPack.pack.length} stickers agrupados (${fmtInt(expandedPack.times)}×)`),
            h("button", { type: "button", class: "btn-mini", onclick: () => togglePack(expandedPack.id) }, "Cerrar ✕"),
          ),
          h("div", { class: "pack-drawer-grid" },
            expandedPack.pack.map((sub, si) => {
              const subSrc = safeStickerSrc(sub.src);
              return h("div", { class: "sticker-mini" },
                subSrc ? h("img", { src: assetUrl(subSrc), alt: `Variante #${si + 1}`, loading: "lazy" }) : null,
                h("b", { class: "num" }, `${fmtInt(sub.times)}×`),
                h("small", null, `${sub.first_day} → ${sub.last_day}`),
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
              h("b", { class: "num" }, `#${idx + 4} · ${fmtInt(it.times)}×`),
              h("small", null, it.first_day),
            );
          }))
      : null,
    spam && spam.items.length > 0
      ? [
          h("p", { class: "spam-note" },
            `Nota: dejamos fuera del conteo y del podio ${fmtInt(spam.total_times)} envíos repetitivos del mismo pack (${spam.count} variantes de una sola cuenta) porque los interpretamos como `,
            h("button", {
              type: "button",
              class: "spam-link",
              "aria-expanded": st.showSpamStickers ? "true" : "false",
              "data-focus-key": "spam-toggle",
              onclick: toggleSpam,
            }, st.showSpamStickers ? "spam ▴" : "spam ▾"),
            "."),
          st.showSpamStickers
            ? h("div", { class: "pack-drawer", role: "region", "aria-label": "Stickers excluidos como spam" },
                h("div", { class: "pack-drawer-head" },
                  h("strong", null, `Stickers excluidos como spam · ${spam.count} variantes (${fmtInt(spam.total_times)}× fuera del podio)`),
                  h("button", { type: "button", class: "btn-mini", onclick: toggleSpam }, "Cerrar ✕"),
                ),
                h("div", { class: "pack-drawer-grid" },
                  spam.items.map((sub, si) => {
                    const subSrc = safeStickerSrc(sub.src);
                    return h("div", { class: "sticker-mini" },
                      subSrc ? h("img", { src: assetUrl(subSrc), alt: `Sticker excluido #${si + 1}`, loading: "lazy" }) : null,
                      h("b", { class: "num" }, `${fmtInt(sub.times)}×`),
                      h("small", null, `${sub.first_day} → ${sub.last_day}`),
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
  const approxNovels = ch.words.total_words >= 40_000
    ? ` · ≈ ${fmtDec(ch.words.total_words / 75_000, 1)} novelas`
    : "";

  return h("section", { class: slideClass(st, 6, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "06 · Anatomía del chat"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo nos comunicamos"),
    h("p", { class: "slide-lead" }, "Texto, enlaces, capturas, audios y stickers que dieron forma a la conversación."),
    h("div", { class: "highlights" },
      h("div", { class: "hi-box" },
        h("div", { class: "tag" }, "Palabras escritas"),
        h("div", { class: "val num" }, fmtInt(ch.words.total_words)),
        h("div", { class: "det" }, `En ${fmtInt(ch.words.text_messages)} mensajes${approxNovels}`)),
      h("div", { class: "hi-box" },
        h("div", { class: "tag" }, "Extensión promedio"),
        h("div", { class: "val num" }, `${fmtDec(ch.words.avg_words)} palabras`),
        h("div", { class: "det" }, "Por mensaje con texto")),
    ),
    h("div", { class: "format-grid" },
      ch.formats.filter((f) => f.count > 0).map((f) =>
        h("div", { class: "fmt-chip" }, h("div", { class: "v num" }, fmtInt(f.count)), h("div", { class: "l" }, f.label)))),
  );
}

function renderVoices(st: AppState, ch: WrappedChannel): HTMLElement {
  if (ch.include_authors && ch.authors && ch.authors.length > 0) {
    const top3 = ch.authors.slice(0, 3);
    const rest = ch.authors.slice(3);
    const mx = ch.authors[0]?.messages ?? 1;
    return h("section", { class: slideClass(st, 7, "span-2"), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "07 · Voces del grupo"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Quiénes movieron la conversación"),
      h("p", { class: "slide-lead" }, "Nombres o apodos de WhatsApp (sin teléfonos). El volumen refleja actividad visible, no calidad del aporte."),
      h("div", { class: "podium" },
        top3.map((a, i) =>
          h("article", { class: `podium-card${i === 0 ? " p1" : ""}` },
            h("div", { class: "medal" }, `#${i + 1}`),
            h("div", { class: "who" }, a.label),
            h("div", { class: "cnt num" }, fmtInt(a.messages)),
            h("div", { class: "meta num" }, `${fmtPct(a.share)} · ${fmtInt(a.active_days)} días`),
          ))),
      rest.length
        ? [
            h("div", { class: "subhead" }, "Top 10 por volumen de mensajes"),
            h("div", { class: "bars" },
              rest.map((a, i) =>
                h("div", { class: "bar-row" },
                  h("span", { class: "bar-rank" }, `#${i + 4}`),
                  h("span", { class: "bar-name" }, a.label),
                  h("div", { class: "bar-track" }, h("div", { class: "bar-fill", css: { width: `${Math.max(4, Math.round((a.messages / mx) * 100))}%` } })),
                  h("span", { class: "bar-val num" }, h("b", null, fmtInt(a.messages)), ` · ${fmtPct(a.share)}`),
                ))),
          ]
        : null,
      ch.awards.length
        ? [
            h("div", { class: "subhead" }, "Destacados deterministas"),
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

  return h("section", { class: slideClass(st, 7, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "07 · Participación"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo se repartió la conversación"),
    h("p", { class: "slide-lead" }, "Vista agregada sin identificadores personales."),
    buildConcentrationChart(ch),
  );
}

function renderRoundtable(st: AppState, rerender: (focusKey?: string) => void): HTMLElement {
  const rt = st.roundtable;
  const families = rt?.families.filter((f) => f.models.length > 0) ?? [];
  if (!rt || !families.length) {
    return h("section", { class: slideClass(st, 8, "span-2"), css: slideEnterStyle(st) },
      h("div", { class: "kicker" }, "08 · Mesa redonda IA"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "5 familias de modelos analizan FAIR.CR"),
      h("div", { class: "empty" }, "Todavía no se cargaron las reflexiones de los modelos en public/data/roundtable.json."),
    );
  }

  const activeFam = families.find((f) => f.id === st.familyId) ?? families[0]!;
  const activeModelId = st.modelByFamily[activeFam.id] ?? activeFam.models[0]?.id ?? "";
  const activeModel = activeFam.models.find((m) => m.id === activeModelId) ?? activeFam.models[0];
  if (!activeModel) {
    return h("section", { class: slideClass(st, 8, "span-2"), css: slideEnterStyle(st) }, h("div", { class: "empty" }, "Sin respuestas disponibles."));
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
    rerender("next-model-btn");
  };

  const selectFamily = (famId: string): void => {
    st.familyId = famId;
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
    h("summary", null, "¿Cómo funciona esto? Datos, privacidad y la pregunta"),
    h("div", { class: "how-body" },
      h("ol", { class: "how-steps" },
        h("li", null, "Conteos del año + una muestra de mensajes de los 12 meses"),
        h("li", null, `La misma pregunta a ${totalModels} modelos`),
        h("li", null, `Lecturas de ${families.length} familias`),
      ),
      h("div", { class: "how-grid" },
        h("div", { class: "how-card" },
          h("h4", null, "Qué entró"),
          h("p", null,
            `Los ${totalModels} modelos recibieron la misma pregunta y el mismo material: los conteos del año (${fmtInt(ch.totals.participant_messages)} mensajes, ${fmtInt(ch.totals.active_authors)} participantes y ${fmtInt(ch.totals.active_days)} días activos), qué tan seguido apareció cada tema y una muestra de mensajes de cada mes, en orden de fecha. No leyeron el chat completo. ${localModels} modelos corrieron en una compu local con Ollama; para los otros ${cloudModels}, ese mismo material se envió a servicios en la nube.`),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Qué se protegió antes de consultar"),
          h("p", null,
            "Cambiamos los nombres de quienes escribieron por códigos como P01 y P02. También quitamos teléfonos, correos, @menciones, nombres completos de perfil y los enlaces que reconocimos como invitaciones o reuniones privadas. No es infalible: un nombre de pila dentro de una frase, o los detalles de una anécdota, pudieron quedar en la muestra que leyeron los modelos."),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Qué es conteo y qué es opinión"),
          h("p", null,
            h("strong", null, "Conteos: "),
            "todas las cifras de este Wrapped son conteos exactos, hechos en una compu local con Community Lens (consultas SQL y reglas fijas). Ninguna IA los calculó."),
          h("p", null,
            h("strong", null, "Opiniones: "),
            "lo que leés en la mesa redonda —qué sabe la comunidad, qué le falta— es la interpretación de cada modelo, no una medición."),
        ),
        h("div", { class: "how-card" },
          h("h4", null, "Qué se publica y qué no"),
          h("p", null,
            "Este sitio no guarda ni publica la muestra, los mensajes originales ni citas textuales de participantes. Tampoco teléfonos, enlaces de invitaciones o reuniones privadas, ni stickers con fotos de personas reales."),
          ch.include_authors
            ? h("p", null,
                "Sí vas a ver algunos nombres o apodos de WhatsApp en otras diapositivas, como quién compartió más enlaces o quién mandó cada sticker. Salen de los conteos, no de los modelos, y reflejan actividad visible en el grupo, no la calidad del aporte.")
            : null,
        ),
      ),
      h("details", { class: "prompt-box" },
        h("summary", null, `La pregunta que recibieron los ${totalModels} modelos`),
        h("blockquote", null, rt.prompt),
        h("p", { class: "prompt-note" },
          "Donde la pregunta dice «histórico seudonimizado», se refiere al material descrito arriba: los conteos y la muestra, no el chat completo."),
        h("button", { type: "button", class: "btn-mini", onclick: () => { void copyPrompt(); } }, "Copiar la pregunta"),
      ),
    ),
  );

  return h("section", { class: slideClass(st, 8, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, `08 · Mesa redonda IA · ${families.length} familias`),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "¿Cómo ven las IAs a FAIR.CR rumbo a la era agéntica?"),
    h("p", { class: "slide-lead" },
      `Le hicimos exactamente la misma pregunta abierta a ${totalModels} modelos de ${families.length} familias —incluyendo modelos locales en silicio propio— con los conteos del año y una muestra seudonimizada.`),
    howItWorks,
    rt.consensus.length
      ? h("div", { class: "consensus-box" },
          h("h3", null, "En qué coinciden todas las familias"),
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
        }, fam.name);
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
                rerender(`model-${activeFam.id}-${m.id}`);
              },
            }, m.label)))
      : null,
    h("article", { class: "rt-card", id: "rt-panel", role: "tabpanel", "aria-labelledby": `tab-${activeFam.id}` },
      h("div", { class: "rt-head" },
        h("strong", null, `${activeFam.name} · ${activeModel.label}`),
        h("span", { class: "rt-badge" }, activeModel.badge),
      ),
      h("p", { class: "rt-quote" }, `«${activeModel.headline}»`),
      h("div", { class: "rt-cols" },
        h("div", { class: "rt-block" }, h("h4", null, "Lo que ya dominan"), h("p", null, activeModel.strengths)),
        h("div", { class: "rt-block opp" }, h("h4", null, "Oportunidades para crecer"), h("p", null, activeModel.opportunities)),
      ),
      h("div", null,
        h("div", { class: "subhead", css: { "margin-top": "4px" } }, "Rumbo 2027 · Era agéntica"),
        h("ol", { class: "rt-tips" }, activeModel.agentic_tips.map((tip) => h("li", null, tip))),
      ),
      h("p", { class: "rt-closing" }, activeModel.closing),
      totalModels > 1
        ? h("div", { class: "rt-foot" },
            h("button", {
              type: "button",
              class: "btn-mini",
              "data-focus-key": "next-model-btn",
              onclick: advanceModel,
            }, `Siguiente modelo (${currentFlatIdx + 1}/${totalModels}) →`))
        : null,
    ),
  );
}

function renderOutro(st: AppState, ch: WrappedChannel): HTMLElement {
  const cta = st.data.cta;
  const waHref = safeHttpUrl(cta.whatsapp_url);
  const siteHref = safeHttpUrl(cta.site_url);

  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Enlace copiado al portapapeles.");
    } catch {
      showToast("No se pudo copiar automáticamente; copiá la dirección del navegador.");
    }
  };

  return h("section", { class: slideClass(st, 9, "span-2"), css: slideEnterStyle(st) },
    h("div", { class: "kicker" }, "09 · Compartir y sumarse"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Llevate el resumen al grupo"),
    h("p", { class: "slide-lead" }, "Compartí la tarjeta resumen (1080×1350) lista para WhatsApp o mandale este Wrapped a alguien curioso por la IA en Costa Rica."),
    h("div", { class: "hero-actions" },
      h("button", { class: "btn-primary", type: "button", onclick: () => { void handleDownloadPng(st.data, ch); } }, "Compartir tarjeta PNG (WhatsApp)"),
      h("button", { class: "btn-ghost", type: "button", onclick: () => { void copyLink(); } }, "Copiar enlace del Wrapped"),
    ),
    h("div", { class: "cta-box" },
      h("h3", null, cta.headline),
      h("p", null, cta.body),
      h("div", { class: "cta-actions" },
        waHref ? h("a", { class: "btn-primary", href: waHref, target: "_blank", rel: "noopener noreferrer" }, "Unirme al WhatsApp de FAIR.CR →") : null,
        siteHref ? h("a", { class: "btn-ghost", href: siteHref, target: "_blank", rel: "noopener noreferrer" }, "Visitar fair.cr ↗") : null,
        !waHref && !siteHref
          ? h("span", { class: "pill hi" }, "Preguntale a quien te compartió este Wrapped por el enlace de invitación a FAIR.CR")
          : null,
      ),
    ),
    h("ul", { class: "limits" },
      h("li", null, "Cifras 100 % deterministas calculadas en local con Community Lens; el sitio no guarda mensajes textuales, teléfonos ni enlaces privados."),
      h("li", null, "La metodología completa de privacidad y la pregunta de la mesa redonda IA están en la sección 08."),
    ),
    h("div", { class: "foot-meta" },
      h("span", null, `${st.data.community} · ${ch.label} · ${ch.timezone}`),
      h("span", null, `Generado el ${st.data.generated_at} con Community Lens`),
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
    const themeColor = st.mode === "story" ? (SLIDE_THEME_COLORS[st.slideIndex] ?? "#0b1229") : "#f6ebe5";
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
        rerender("slide-heading", true);
        return;
      }
      if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
        st.revealed.domain = true;
        rerender("slide-heading", true);
        return;
      }
      go(st.slideIndex + 1);
    };

    const brandSuffix = titleSuffix(st.data);
    const progressStrip = st.mode === "story"
      ? h("div", { class: "progress-strip", "aria-hidden": "true" },
          SLIDE_LABELS.map((_, idx) =>
            h("span", { class: idx < st.slideIndex ? "done" : idx === st.slideIndex ? "active" : "" })))
      : null;

    const topbar = h("header", { class: "topbar" },
      h("div", { class: "topbar-inner" },
        h("div", { class: "brand-group" },
          brandSuffix != null
            ? [brandWordmark(st.data.community), brandSuffix ? h("span", { class: "brand-year" }, brandSuffix) : null]
            : h("span", { class: "brand-wordmark" }, st.data.title),
        ),
        h("div", { class: "topbar-controls" },
          st.mode === "story"
            ? [
                h("span", { class: "top-step num", "aria-hidden": "true" }, `${st.slideIndex + 1}/${SLIDE_LABELS.length}`),
                h("button", {
                  type: "button",
                  class: "top-nav-btn",
                  "aria-label": "Capítulo anterior",
                  disabled: st.slideIndex === 0,
                  onclick: () => go(st.slideIndex - 1),
                }, "‹"),
                h("button", {
                  type: "button",
                  class: "top-nav-btn next",
                  "aria-label": pendingQuizOnCurrent ? "Ver el dato" : "Siguiente capítulo",
                  disabled: !pendingQuizOnCurrent && st.slideIndex === SLIDE_LABELS.length - 1,
                  onclick: goForward,
                }, "›"),
              ]
            : null,
          h("button", {
            type: "button",
            class: "mode-toggle",
            "aria-pressed": st.mode === "poster" ? "true" : "false",
            "data-focus-key": "mode-toggle",
            onclick: () => {
              st.mode = st.mode === "story" ? "poster" : "story";
              rerender("mode-toggle", true);
            },
          }, st.mode === "story" ? "Póster" : "Historia"),
        ),
      ),
      progressStrip,
    );

    const renderSlide = (idx: number): HTMLElement => {
      switch (idx) {
        case 0: return renderHero(st, ch, () => go(1), rerender);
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

    const stage = h("main", { class: "stage" },
      st.mode === "story"
        ? renderSlide(st.slideIndex)
        : SLIDE_LABELS.map((_, idx) => renderSlide(idx)),
    );

    const storyNav = st.mode === "story"
      ? h("nav", { class: "story-nav", "aria-label": "Navegación entre capítulos" },
          h("div", { class: "story-nav-inner" },
            h("button", {
              type: "button",
              class: "nav-btn",
              "aria-label": "Capítulo anterior",
              disabled: st.slideIndex === 0,
              onclick: () => go(st.slideIndex - 1),
            }, "‹ Anterior"),
            h("span", { class: "story-counter" }, `${SLIDE_LABELS[st.slideIndex]} · ${st.slideIndex + 1}/${SLIDE_LABELS.length}`),
            h("button", {
              type: "button",
              class: "nav-btn next",
              "aria-label": pendingQuizOnCurrent ? "Ver el dato" : "Siguiente capítulo",
              disabled: !pendingQuizOnCurrent && st.slideIndex === SLIDE_LABELS.length - 1,
              onclick: goForward,
            }, pendingQuizOnCurrent ? "Ver dato ›" : "Siguiente ›"),
          ),
        )
      : null;

    const shell = h("div", {
      class: st.mode === "story" ? `app-shell mode-story ${activeAtm}` : "app-shell mode-poster",
    },
      topbar,
      stage,
      storyNav,
    );

    root.replaceChildren(shell);

    if (resetScroll) {
      window.scrollTo({ top: 0, behavior: "auto" });
    } else if (prevScrollY > 0) {
      window.scrollTo({ top: prevScrollY, behavior: "auto" });
    }

    if (focusKey === "slide-heading") {
      root.querySelector<HTMLElement>("[data-slide-heading='true']")?.focus({ preventScroll: true });
    } else if (focusKey) {
      root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
    }
  };

  window.addEventListener("keydown", (ev) => {
    if (st.mode !== "story") return;
    const target = ev.target as HTMLElement | null;
    if (target && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.closest("[role='tablist']"))) {
      return;
    }
    const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;
    if (ev.key === "ArrowRight") {
      if (st.slideIndex === 1 && hasPendingMonthQuiz(st, ch)) {
        st.revealed.month = true;
        rerender("slide-heading", true);
      } else if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
        st.revealed.domain = true;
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
    if (st.mode !== "story" || activeTouchId == null) return;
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
          rerender("slide-heading", true);
        } else if (st.slideIndex === 3 && hasPendingDomainQuiz(st, ch)) {
          st.revealed.domain = true;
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
      throw new Error("wrapped.json no contiene canales válidos.");
    }
    const validFamilies = roundtable?.families.filter((f) => Array.isArray(f.models) && f.models.length > 0) ?? [];
    const firstFamily = validFamilies[0]?.id ?? "";
    const state: AppState = {
      data,
      roundtable,
      channelIndex: 0,
      mode: "story",
      slideIndex: 0,
      navDir: 1,
      animateSlide: true,
      revealed: { month: false, domain: false },
      quizPick: { month: null, domain: null },
      familyId: firstFamily,
      modelByFamily: {},
      openStickerPackId: null,
      showSpamStickers: false,
      mediaScope: "all",
    };
    mountApp(root, state);
  } catch (err) {
    root.replaceChildren(
      h("div", { class: "app-shell mode-story atm-noche" },
        h("header", { class: "topbar" },
          h("div", { class: "topbar-inner" }, h("span", { class: "brand-wordmark" }, "fair", h("span", { class: "dot" }, ".cr")))),
        h("main", { class: "stage" },
          h("section", { class: "slide atm-noche" },
            h("h2", { class: "slide-title" }, "No se pudo abrir el Wrapped"),
            h("p", { class: "slide-lead" }, err instanceof Error ? err.message : String(err)),
          )),
      ),
    );
  }
}

void boot();

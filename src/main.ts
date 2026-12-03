import "@fontsource-variable/hanken-grotesk/wght.css";
import "./styles.css";
import { buildConcentrationChart, buildHeatmapChart, buildMonthlyChart } from "./charts";
import { animateCount, fmtDayShort, fmtDec, fmtInt, fmtPct, h, monthFull, safeColorHex, safeHttpUrl, safeStickerSrc, shortUrl, svgEl } from "./format";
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

function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel.replace(/^\/+/, "")}`;
}

// Wordmark tipográfico inspirado en el logotipo de fair.cr: "fair" en tinta + ".cr" en azul.
function brandWordmark(community: string): HTMLElement {
  const name = community.trim().toLowerCase();
  const dot = name.indexOf(".");
  return dot > 0
    ? h("span", { class: "wordmark" }, name.slice(0, dot), h("span", { class: "tld" }, name.slice(dot)))
    : h("span", { class: "wordmark" }, name);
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
      stroke: "#69b9df", "stroke-opacity": "0.26", "stroke-width": 30, "stroke-linecap": "round",
    }),
    svgEl("path", {
      d: "M-10 178 C 110 96, 200 226, 330 146 S 520 60, 660 132",
      stroke: "#9bcefa", "stroke-opacity": "0.2", "stroke-width": 10, "stroke-linecap": "round",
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
    await downloadSummaryPng(data, ch);
    showToast("Tarjeta PNG descargada.");
  } catch (err) {
    showToast(err instanceof Error ? err.message : "No se pudo generar la tarjeta PNG.");
  }
}

function buildQuiz(
  tag: string,
  question: string,
  options: Array<{ id: string; label: string }>,
  correctId: string,
  correctRevealText: string,
  pickedId: string | null,
  onPick: (id: string) => void,
  onSkip: () => void,
): HTMLElement {
  return h("div", { class: "quiz-box" },
    h("div", { class: "quiz-tag" }, tag),
    h("h3", { class: "quiz-q" }, question),
    h("div", { class: "quiz-options" },
      options.map((opt) =>
        h("button", { class: "quiz-opt", type: "button", onclick: () => onPick(opt.id) }, opt.label),
      ),
    ),
    pickedId != null
      ? h("div", { class: `quiz-feedback ${pickedId === correctId ? "right" : "wrong"}`, role: "status", "aria-live": "polite" },
          pickedId === correctId ? `¡Pura vida, le pegaste! ${correctRevealText}` : `Casi… ${correctRevealText}`)
      : null,
    h("button", { class: "quiz-skip", type: "button", onclick: onSkip }, "Ver el dato de una vez →"),
  );
}

function renderHero(st: AppState, ch: WrappedChannel, goNext: () => void): HTMLElement {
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

  return h("section", { class: "slide hero span-2" },
    heroRibbon(),
    h("div", { class: "pill-row" },
      h("span", { class: "pill hi" }, `${st.data.community} · Wrapped ${ch.period_badge}`),
      h("span", { class: "pill" }, ch.label),
      h("span", { class: "pill" }, ch.period_span),
    ),
    suffix != null
      ? h("h1", { tabindex: "-1", "data-slide-heading": "true", "aria-label": st.data.title },
          brandWordmark(st.data.community), suffix ? ` ${suffix}` : null)
      : h("h1", { tabindex: "-1", "data-slide-heading": "true" }, st.data.title),
    h("p", { class: "hero-sub" }, st.data.subtitle),
    h("div", { class: "hero-grid" },
      h("div", { class: "stat-tile em" }, mBig, h("div", { class: "lbl" }, "Mensajes enviados"), h("div", { class: "sub" }, `${fmtDec(ch.averages.per_day)} por día`)),
      h("div", { class: "stat-tile sk" }, aBig, h("div", { class: "lbl" }, "Voces activas"), h("div", { class: "sub" }, "Participantes distintos")),
      h("div", { class: "stat-tile co" }, dBig, h("div", { class: "lbl" }, "Días con chat"), h("div", { class: "sub" }, `${activePct} de ${fmtInt(t.conversation_days)} días`)),
      h("div", { class: "stat-tile go" }, lBig, h("div", { class: "lbl" }, "Enlaces compartidos"), h("div", { class: "sub" }, `${fmtInt(t.distinct_domains)} dominios · ${fmtInt(ch.stickers.sticker_messages)} stickers`)),
    ),
    st.mode === "story"
      ? h("div", { class: "hero-actions" },
          h("button", { class: "btn-primary", type: "button", onclick: goNext }, "Empezar el recorrido →"),
          h("button", { class: "btn-ghost", type: "button", onclick: () => { void handleDownloadPng(st.data, ch); } }, "Descargar tarjeta PNG"),
        )
      : null,
  );
}

function renderPulse(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string) => void): HTMLElement {
  const correct = ch.peak_month;
  if (st.mode === "story" && !st.revealed.month && correct && ch.monthly.length >= 4) {
    // Asegura que la respuesta correcta siempre aparezca entre las 4 opciones.
    const others = [...ch.monthly]
      .filter((m) => m.month !== correct.month && !m.partial)
      .sort((a, b) => b.messages - a.messages)
      .slice(0, 3);
    if (others.length === 3) {
      const opts = [
        { id: correct.month, label: monthFull(correct.month) },
        ...others.map((m) => ({ id: m.month, label: monthFull(m.month) })),
      ].sort((a, b) => a.id.localeCompare(b.id));
      return h("section", { class: "slide accent-coral span-2" },
        h("div", { class: "kicker" }, "01 · El pulso del año"),
        h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Antes de ver el gráfico…"),
        buildQuiz(
          "¡Adiviná!",
          `¿Cuál fue el mes más encendido de ${st.data.community} en ${ch.period_badge}?`,
          opts,
          correct.month,
          `Fue ${correct.label} con ${fmtInt(correct.messages)} mensajes.`,
          st.quizPick.month,
          (id) => { st.quizPick.month = id; st.revealed.month = true; rerender("slide-heading"); },
          () => { st.revealed.month = true; rerender("slide-heading"); },
        ),
      );
    }
  }

  const boxes: Array<[string, string, string]> = [];
  if (correct) {
    boxes.push(["Mes más encendido", correct.label, `${fmtInt(correct.messages)} mensajes · ${fmtInt(correct.authors)} voces`]);
  }
  if (ch.peak_day) {
    boxes.push(["Día récord", ch.peak_day.label, `${fmtInt(ch.peak_day.messages)} mensajes · ${fmtInt(ch.peak_day.authors)} participantes`]);
  }
  if (ch.longest_streak) {
    boxes.push(["Racha más larga", `${fmtInt(ch.longest_streak.days)} días seguidos`, `${fmtDayShort(ch.longest_streak.start)} → ${fmtDayShort(ch.longest_streak.end)}`]);
  }
  if (ch.averages.per_day != null) {
    boxes.push(["Ritmo diario", `${fmtDec(ch.averages.per_day)} msgs / día`, `${fmtInt(ch.totals.silent_days)} días en silencio de ${fmtInt(ch.totals.conversation_days)}`]);
  }

  const feedback = st.quizPick.month && correct
    ? h("div", { class: `quiz-feedback ${st.quizPick.month === correct.month ? "right" : "wrong"}`, role: "status", "aria-live": "polite" },
        st.quizPick.month === correct.month
          ? `¡Le pegaste! ${correct.label} rompió el récord con ${fmtInt(correct.messages)} mensajes.`
          : `Elegiste ${monthFull(st.quizPick.month)}, pero el mes récord fue ${correct.label} con ${fmtInt(correct.messages)} mensajes.`)
    : null;

  return h("section", { class: "slide accent-coral span-2" },
    h("div", { class: "kicker" }, "01 · El pulso del año"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo respiró la conversación mes a mes"),
    h("p", { class: "slide-lead" }, "Actividad visible de participantes durante todo el período, con picos y rachas calculados por día calendario."),
    feedback,
    h("div", { class: "highlights" },
      boxes.map(([tag, val, det]) =>
        h("div", { class: "hi-box" }, h("div", { class: "tag" }, tag), h("div", { class: "val num" }, val), h("div", { class: "det" }, det))),
    ),
    buildMonthlyChart(ch),
  );
}

function renderSchedule(ch: WrappedChannel): HTMLElement {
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

  return h("section", { class: "slide accent-sky span-2" },
    h("div", { class: "kicker" }, "02 · Reloj de la comunidad"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cuándo se prende el chat"),
    h("p", { class: "slide-lead" }, `Distribución por día de la semana y hora local (${ch.timezone}).`),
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

function renderSources(st: AppState, ch: WrappedChannel, rerender: (focusKey?: string) => void): HTMLElement {
  const doms = ch.top_domains;
  const topDom = doms[0];
  if (st.mode === "story" && !st.revealed.domain && doms.length >= 4 && topDom) {
    const top4 = doms.slice(0, 4);
    const ordered = [top4[1], top4[0], top4[3], top4[2]].filter((x): x is NonNullable<typeof x> => x != null);
    return h("section", { class: "slide span-2" },
      h("div", { class: "kicker" }, "03 · Fuentes y referencias"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "¿De dónde sacamos lo que leemos?"),
      buildQuiz(
        "¡Adiviná!",
        `De los ${fmtInt(ch.totals.total_links)} enlaces compartidos, ¿cuál fue la fuente #1 del grupo?`,
        ordered.map((d) => ({ id: d.domain, label: d.domain })),
        topDom.domain,
        `${topDom.domain} lideró con ${fmtInt(topDom.links)} enlaces (${fmtPct(topDom.share)}).`,
        st.quizPick.domain,
        (id) => { st.quizPick.domain = id; st.revealed.domain = true; rerender("slide-heading"); },
        () => { st.revealed.domain = true; rerender("slide-heading"); },
      ),
    );
  }

  const mx = Math.max(...doms.map((d) => d.links), 1);
  const feedback = st.quizPick.domain && topDom
    ? h("div", { class: `quiz-feedback ${st.quizPick.domain === topDom.domain ? "right" : "wrong"}`, role: "status", "aria-live": "polite" },
        st.quizPick.domain === topDom.domain
          ? `¡Exacto! ${topDom.domain} fue la fuente #1 con ${fmtInt(topDom.links)} enlaces.`
          : `Elegiste ${st.quizPick.domain}, pero la fuente #1 fue ${topDom.domain} con ${fmtInt(topDom.links)} enlaces.`)
    : null;

  return h("section", { class: "slide span-2" },
    h("div", { class: "kicker" }, "03 · Fuentes y referencias"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "De dónde salió lo que leyó la comunidad"),
    h("p", { class: "slide-lead" },
      topDom
        ? `Se compartieron ${fmtInt(ch.totals.total_links)} enlaces hacia ${fmtInt(ch.totals.distinct_domains)} dominios. ${topDom.domain} lideró con ${fmtInt(topDom.links)} enlaces (${fmtPct(topDom.share)}).`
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
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill coral", css: { width: `${Math.max(4, Math.round((c.links / mxC) * 100))}%` } })),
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

  return h("section", { class: "slide accent-coral span-2" },
    h("div", { class: "kicker" }, "04 · Prensa y ecosistema IA"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Medios de comunicación y fuentes técnicas"),
    h("p", { class: "slide-lead" },
      mo && mo.total_links > 0
        ? `Más allá de las redes sociales, la comunidad citó ${fmtInt(mo.total_links)} enlaces de ${fmtInt(mo.distinct_outlets)} medios de prensa (${fmtInt(mo.cr_links)} de Costa Rica y ${fmtInt(mo.intl_links)} internacionales).`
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
                class: `model-pill${st.mediaScope === key ? " on" : ""}`,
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
                      h("span", { class: `scope-tag ${o.scope}` }, o.scope === "cr" ? "CR" : "INTL")),
                    h("div", { class: "bar-track" },
                      h("div", { class: `bar-fill ${o.scope === "cr" ? "" : "coral"}`, css: { width: `${Math.max(4, Math.round((o.links / mxOut) * 100))}%` } })),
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
                        h("span", { class: `scope-tag ${lk.scope}` }, lk.scope === "cr" ? "CR" : "INTL")),
                    );
                  })),
              ]
            : null,
          h("p", { class: "chart-note" }, mo.note),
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
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill violet", css: { width: `${Math.max(4, Math.round((d.links / mxAi) * 100))}%` } })),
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

  return h("section", { class: "slide accent-gold span-2" },
    h("div", { class: "kicker" }, "05 · Salón de la fama"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Los stickers que definieron el chat"),
    h("p", { class: "slide-lead" },
      `${fmtInt(stk.sticker_messages)} stickers de la comunidad · ${fmtInt(stk.with_image)} con imagen · ${fmtInt(stk.distinct)} diseños distintos.`),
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
                      subSrc ? h("img", { src: assetUrl(subSrc), alt: `Sticker excluido #${si + 1}` }) : null,
                      h("b", { class: "num" }, `${fmtInt(sub.times)}×`),
                      h("small", null, `${sub.first_day} → ${sub.last_day}`),
                    );
                  })),
              )
            : null,
        ]
      : null,
    podium.length
      ? h("div", { class: "sticker-podium" },
          podium.map((it, idx) => {
            const safeSrc = safeStickerSrc(it.src);
            const hasPack = Boolean(it.pack && it.pack.length > 1);
            const isOpen = st.openStickerPackId === it.id;
            return h("article", { class: `sticker-card${idx === 0 ? " rank-1" : ""}${hasPack ? " is-pack" : ""}` },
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
                    class: "pack-toggle",
                    "aria-expanded": isOpen ? "true" : "false",
                    "data-focus-key": `pack-${it.id}`,
                    onclick: () => togglePack(it.id),
                  }, isOpen ? `Ocultar las ${it.pack.length} variantes ▴` : `Ver las ${it.pack.length} variantes ▾`)
                : null,
            );
          }))
      : h("div", { class: "empty" }, "No hay stickers con imagen en este período."),
    expandedPack && expandedPack.pack
      ? h("div", { class: "pack-drawer", role: "region", "aria-label": expandedPack.pack_label ?? "Variantes del pack" },
          h("div", { class: "pack-drawer-head" },
            h("strong", null, `${expandedPack.pack_label ?? "Pack"} · ${expandedPack.pack.length} stickers agrupados (${fmtInt(expandedPack.times)}× en total)`),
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
    ch.include_authors && stk.senders.length
      ? [
          h("div", { class: "subhead" }, "Quiénes mandaron más stickers"),
          h("div", { class: "bars" }, (() => {
            const mxS = Math.max(...stk.senders.map((x) => x.times), 1);
            return stk.senders.map((x, i) =>
              h("div", { class: "bar-row" },
                h("span", { class: "bar-rank" }, `#${i + 1}`),
                h("span", { class: "bar-name" }, x.label),
                h("div", { class: "bar-track" }, h("div", { class: "bar-fill violet", css: { width: `${Math.max(4, Math.round((x.times / mxS) * 100))}%` } })),
                h("span", { class: "bar-val num" }, h("b", null, fmtInt(x.times)), " stickers"),
              ));
          })()),
        ]
      : null,
  );
}

function renderFormats(ch: WrappedChannel): HTMLElement {
  return h("section", { class: "slide accent-violet" },
    h("div", { class: "kicker" }, "06 · Anatomía del chat"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Cómo nos comunicamos"),
    h("p", { class: "slide-lead" }, "Mezcla de formatos de los mensajes de participantes. Un mismo mensaje puede sumar en varias categorías (por ejemplo, texto con enlace)."),
    h("div", { class: "highlights" },
      h("div", { class: "hi-box" },
        h("div", { class: "tag" }, "Palabras escritas"),
        h("div", { class: "val num" }, fmtInt(ch.words.total_words)),
        h("div", { class: "det" }, `En ${fmtInt(ch.words.text_messages)} mensajes con texto`)),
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

function renderVoices(ch: WrappedChannel): HTMLElement {
  if (ch.include_authors && ch.authors && ch.authors.length > 0) {
    const top3 = ch.authors.slice(0, 3);
    const rest = ch.authors.slice(3);
    const mx = ch.authors[0]?.messages ?? 1;
    return h("section", { class: "slide span-2" },
      h("div", { class: "kicker" }, "07 · Voces del grupo"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Quiénes movieron la conversación"),
      h("p", { class: "slide-lead" }, "Solo nombres o apodos de WhatsApp (nunca teléfonos). El volumen refleja participación visible, no calidad ni valor del aporte."),
      h("div", { class: "podium" },
        top3.map((a, i) =>
          h("article", { class: `podium-card${i === 0 ? " p1" : ""}` },
            h("div", { class: "medal" }, `#${i + 1}`),
            h("div", { class: "who" }, a.label),
            h("div", { class: "cnt num" }, fmtInt(a.messages)),
            h("div", { class: "meta num" }, `${fmtPct(a.share)} · ${fmtInt(a.active_days)} días activos`),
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

  return h("section", { class: "slide" },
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
    return h("section", { class: "slide accent-sky span-2" },
      h("div", { class: "kicker" }, "07 · Mesa redonda IA"),
      h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "5 familias de modelos analizan FAIR.CR"),
      h("div", { class: "empty" }, "Todavía no se cargaron las reflexiones de los modelos en public/data/roundtable.json."),
    );
  }

  const activeFam = families.find((f) => f.id === st.familyId) ?? families[0]!;
  const activeModelId = st.modelByFamily[activeFam.id] ?? activeFam.models[0]?.id ?? "";
  const activeModel = activeFam.models.find((m) => m.id === activeModelId) ?? activeFam.models[0];
  if (!activeModel) {
    return h("section", { class: "slide accent-sky span-2" }, h("div", { class: "empty" }, "Sin respuestas disponibles."));
  }

  const selectFamily = (famId: string): void => {
    st.familyId = famId;
    rerender(`fam-${famId}`);
  };

  const totalModels = families.reduce((acc, f) => acc + f.models.length, 0);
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

  return h("section", { class: "slide accent-sky span-2" },
    h("div", { class: "kicker" }, `08 · Mesa redonda IA · ${families.length} familias`),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "¿Cómo ven las IAs a FAIR.CR y qué nos aconsejan para la era agéntica?"),
    h("p", { class: "slide-lead" },
      `Le hicimos exactamente la misma pregunta abierta a ${totalModels} modelos de ${families.length} familias —incluyendo modelos locales corriendo en silicio propio— con los conteos del año y una muestra seudonimizada de mensajes.`),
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

  return h("section", { class: "slide span-2" },
    h("div", { class: "kicker" }, "09 · Compartir y sumarse"),
    h("h2", { class: "slide-title", tabindex: "-1", "data-slide-heading": "true" }, "Llevate el resumen al grupo"),
    h("p", { class: "slide-lead" }, "Descargá la tarjeta resumen en alta resolución (1080×1350) lista para WhatsApp o compartí este Wrapped con alguien curioso por la IA en Costa Rica."),
    h("div", { class: "hero-actions" },
      h("button", { class: "btn-primary", type: "button", onclick: () => { void handleDownloadPng(st.data, ch); } }, "Descargar tarjeta PNG (WhatsApp)"),
      h("button", { class: "btn-ghost", type: "button", onclick: () => { void copyLink(); } }, "Copiar enlace del Wrapped"),
    ),
    h("div", { class: "cta-box" },
      h("h3", null, cta.headline),
      h("p", null, cta.body),
      h("div", { class: "cta-actions" },
        waHref ? h("a", { class: "btn-primary", href: waHref, target: "_blank", rel: "noopener noreferrer" }, "Unirme al WhatsApp de FAIR.CR →") : null,
        siteHref ? h("a", { class: "btn-ghost", href: siteHref, target: "_blank", rel: "noopener noreferrer" }, "Visitar sitio web ↗") : null,
        !waHref && !siteHref
          ? h("span", { class: "pill hi" }, "Preguntale a quien te compartió este Wrapped por el enlace de invitación a FAIR.CR")
          : null,
      ),
    ),
    h("ul", { class: "limits" },
      h("li", null, "Todas las cifras del Wrapped son conteos deterministas en SQL calculados en local con Community Lens."),
      h("li", null, "Este sitio no guarda ni publica mensajes textuales, números de teléfono, correos ni enlaces privados."),
      h("li", null, "La mesa redonda usó una muestra seudonimizada del año solo para esta reflexión comunitaria; esa muestra no queda guardada en esta página."),
      h("li", null, "Un nombre o apodo de WhatsApp refleja actividad visible en el grupo, nunca la calidad del aporte."),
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

  const rerender = (focusKey?: string): void => {
    const ch = st.data.channels[st.channelIndex] ?? st.data.channels[0]!;
    const go = (idx: number): void => {
      st.slideIndex = Math.max(0, Math.min(SLIDE_LABELS.length - 1, idx));
      rerender("slide-heading");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const brandSuffix = titleSuffix(st.data);
    const topbar = h("header", { class: "topbar" },
      h("div", { class: "topbar-inner" },
        h("div", { class: "brand-group" },
          brandSuffix != null
            ? [brandWordmark(st.data.community), brandSuffix ? h("span", { class: "brand-tag" }, brandSuffix) : null]
            : h("strong", null, st.data.title),
        ),
        h("div", { class: "topbar-controls" },
          st.data.channels.length > 1
            ? h("div", { class: "segmented", role: "group", "aria-label": "Canal" },
                st.data.channels.map((c, idx) =>
                  h("button", {
                    type: "button",
                    "aria-pressed": idx === st.channelIndex ? "true" : "false",
                    "data-focus-key": `ch-${idx}`,
                    class: idx === st.channelIndex ? "on" : "",
                    onclick: () => {
                      st.channelIndex = idx;
                      st.revealed = { month: false, domain: false };
                      st.quizPick = { month: null, domain: null };
                      rerender(`ch-${idx}`);
                    },
                  }, c.label)))
            : null,
          h("div", { class: "segmented", role: "group", "aria-label": "Modo de lectura" },
            h("button", {
              type: "button",
              "aria-pressed": st.mode === "story" ? "true" : "false",
              "data-focus-key": "mode-story",
              class: st.mode === "story" ? "on" : "",
              onclick: () => { st.mode = "story"; rerender("mode-story"); },
            }, "Historia"),
            h("button", {
              type: "button",
              "aria-pressed": st.mode === "poster" ? "true" : "false",
              "data-focus-key": "mode-poster",
              class: st.mode === "poster" ? "on" : "",
              onclick: () => { st.mode = "poster"; rerender("mode-poster"); },
            }, "Póster"),
          ),
          h("button", {
            type: "button",
            class: "btn-mini",
            onclick: () => { void handleDownloadPng(st.data, ch); },
          }, "PNG"),
        ),
      ),
    );

    const renderSlide = (idx: number): HTMLElement => {
      switch (idx) {
        case 0: return renderHero(st, ch, () => go(1));
        case 1: return renderPulse(st, ch, rerender);
        case 2: return renderSchedule(ch);
        case 3: return renderSources(st, ch, rerender);
        case 4: return renderMediaAndEcosystem(st, ch, rerender);
        case 5: return renderStickers(st, ch, rerender);
        case 6: return renderFormats(ch);
        case 7: return renderVoices(ch);
        case 8: return renderRoundtable(st, rerender);
        default: return renderOutro(st, ch);
      }
    };

    const progress = st.mode === "story"
      ? h("nav", { class: "story-progress", "aria-label": "Progreso del Wrapped" },
          SLIDE_LABELS.map((lbl, idx) =>
            h("button", {
              type: "button",
              class: `prog-seg${idx < st.slideIndex ? " done" : ""}${idx === st.slideIndex ? " active" : ""}`,
              title: lbl,
              "aria-label": `Ir a ${lbl}`,
              "aria-current": idx === st.slideIndex ? "step" : null,
              onclick: () => go(idx),
            }, h("span", null))))
      : null;

    const stage = h("main", { class: `stage${st.mode === "poster" ? " poster" : ""}` },
      st.mode === "story"
        ? renderSlide(st.slideIndex)
        : SLIDE_LABELS.map((_, idx) => renderSlide(idx)),
    );

    const storyNav = st.mode === "story"
      ? h("div", { class: "story-nav" },
          h("button", { type: "button", disabled: st.slideIndex === 0, onclick: () => go(st.slideIndex - 1) }, "← Anterior"),
          h("span", { class: "story-counter" }, `${st.slideIndex + 1} / ${SLIDE_LABELS.length} · ${SLIDE_LABELS[st.slideIndex]}`),
          h("button", {
            type: "button",
            class: "next",
            disabled: st.slideIndex === SLIDE_LABELS.length - 1,
            onclick: () => go(st.slideIndex + 1),
          }, "Siguiente →"),
        )
      : null;

    root.replaceChildren(topbar, ...(progress ? [progress] : []), stage, ...(storyNav ? [storyNav] : []));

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
    if (ev.key === "ArrowRight") {
      if (st.slideIndex < SLIDE_LABELS.length - 1) { st.slideIndex++; rerender("slide-heading"); window.scrollTo({ top: 0, behavior: "smooth" }); }
    } else if (ev.key === "ArrowLeft") {
      if (st.slideIndex > 0) { st.slideIndex--; rerender("slide-heading"); window.scrollTo({ top: 0, behavior: "smooth" }); }
    }
  });

  root.addEventListener("touchstart", (ev) => {
    if (ev.touches.length !== 1) { activeTouchId = null; return; }
    const target = ev.target as HTMLElement | null;
    if (target?.closest("button, a, summary, input, [role='tablist'], .chart-shell")) { activeTouchId = null; return; }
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
      if (dx < 0 && st.slideIndex < SLIDE_LABELS.length - 1) { st.slideIndex++; rerender("slide-heading"); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else if (dx > 0 && st.slideIndex > 0) { st.slideIndex--; rerender("slide-heading"); window.scrollTo({ top: 0, behavior: "smooth" }); }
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
      h("main", { class: "stage" },
        h("section", { class: "slide" },
          h("h2", { class: "slide-title" }, "No se pudo abrir el Wrapped"),
          h("p", { class: "slide-lead" }, err instanceof Error ? err.message : String(err)),
        )),
    );
  }
}

void boot();

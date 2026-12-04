// Gráficos SVG interactivos con tooltips nativos al pasar o tocar cada elemento.
import { fmtInt, fmtPct, h, monthFull, monthShort, svgEl, WEEKDAY_ROWS, WEEKDAYS_SUN } from "./format";
import type { WrappedChannel } from "./types";

// Paleta de fair.cr: rampa secuencial de mayor contraste sobre blanco (vacío → celeste claro → celeste medio → azul de acción → azul marino).
const HEAT_RAMP = ["#eef2f6", "#bedaf7", "#6fb0ea", "#2d71b2", "#12124e"] as const;
const AXIS_TEXT = "#5f6470";

// En pantallas angostas el SVG conserva un ancho mínimo legible y se desliza dentro de la hoja.
function scrollWrap(svg: SVGSVGElement): HTMLElement[] {
  return [
    h("div", { class: "chart-scroll" }, svg),
    h("p", { class: "chart-scroll-hint", "aria-hidden": "true" }, "Deslizá hacia los lados para ver todo el gráfico."),
  ];
}

export function buildMonthlyChart(ch: WrappedChannel): HTMLElement {
  const monthly = ch.monthly;
  if (!monthly.length) {
    return h("div", { class: "empty" }, "No hay datos por mes en 2026.");
  }
  const wrap = h("div", { class: "chart-shell" });
  const tip = h("div", { class: "chart-tip", role: "status", "aria-live": "polite" },
    "Tocá un mes para ver los datos.");
  const mx = Math.max(...monthly.map((m) => m.messages), 1);
  const w = 740;
  const height = 216;
  const padX = 14;
  const topPad = 30;
  const plotH = height - topPad;
  const bw = (w - padX * 2) / monthly.length;
  const barW = Math.max(Math.min(bw - 8, 46), 6);
  const peakKey = ch.peak_month?.month ?? null;

  const defs = svgEl("defs", {},
    svgEl("linearGradient", { id: "fw-bar", x1: 0, y1: 0, x2: 0, y2: 1 },
      svgEl("stop", { offset: "0%", "stop-color": "#69b9df" }),
      svgEl("stop", { offset: "100%", "stop-color": "#2d71b2" }),
    ),
    svgEl("linearGradient", { id: "fw-peak", x1: 0, y1: 0, x2: 0, y2: 1 },
      svgEl("stop", { offset: "0%", "stop-color": "#163763" }),
      svgEl("stop", { offset: "100%", "stop-color": "#12124e" }),
    ),
    svgEl("pattern", { id: "fw-partial", width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
      svgEl("rect", { width: 6, height: 6, fill: "#edf4fb" }),
      svgEl("rect", { width: 3, height: 6, fill: "#2d71b2", "fill-opacity": "0.5" }),
    ),
  );

  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${height + 34}`, role: "img", "aria-label": "Mensajes por mes" },
    defs,
    svgEl("line", { x1: padX, y1: height, x2: w - padX, y2: height, stroke: "rgba(18,18,78,0.16)" }),
  );

  monthly.forEach((m, i) => {
    const bh = Math.max(5, (m.messages / mx) * (plotH - 8));
    const cx = padX + i * bw + bw / 2;
    const x = cx - barW / 2;
    const y = height - bh;
    const isPeak = m.month === peakKey && !m.partial;
    const fill = m.partial ? "url(#fw-partial)" : isPeak ? "url(#fw-peak)" : "url(#fw-bar)";

    const rect = svgEl("rect", {
      x: x.toFixed(1),
      y: y.toFixed(1),
      width: barW.toFixed(1),
      height: bh.toFixed(1),
      rx: 6,
      fill,
      class: "svg-bar",
      tabindex: "0",
      role: "button",
      "aria-label": `${monthFull(m.month)}: ${fmtInt(m.messages)} mensajes`,
    });
    const detail = `${monthFull(m.month)}: ${fmtInt(m.messages)} mensajes · ${fmtInt(m.authors)} usuarios activos ese mes · ${m.active_days} de ${m.days_covered} días${m.partial ? " (mes incompleto)" : ""}`;
    const show = (): void => { tip.textContent = detail; };
    rect.addEventListener("mouseenter", show);
    rect.addEventListener("focus", show);
    rect.addEventListener("click", show);
    svg.appendChild(rect);

    if (monthly.length <= 16 || isPeak) {
      svg.appendChild(svgEl("text", {
        x: cx.toFixed(1),
        y: (y - 7).toFixed(1),
        "text-anchor": "middle",
        "font-size": 11,
        "font-weight": isPeak ? 700 : 500,
        fill: isPeak ? "#12124e" : "#46546a",
      }, fmtInt(m.messages)));
    }
    svg.appendChild(svgEl("text", {
      x: cx.toFixed(1),
      y: height + 20,
      "text-anchor": "middle",
      "font-size": 11,
      fill: AXIS_TEXT,
    }, `${monthShort(m.month)}${m.partial ? "*" : ""}`));
  });

  wrap.append(...scrollWrap(svg), tip);
  if (monthly.some((m) => m.partial)) {
    wrap.append(h("p", { class: "chart-note" },
      "* Las barras rayadas son meses incompletos, por eso no compiten por el máximo."));
  }
  return wrap;
}

export function buildHeatmapChart(ch: WrappedChannel): HTMLElement {
  const grid = new Map<string, number>();
  let mx = 0;
  for (const r of ch.weekday_hour) {
    grid.set(`${r.weekday}-${r.hour}`, r.messages);
    if (r.messages > mx) mx = r.messages;
  }
  if (mx === 0) {
    return h("div", { class: "empty" }, "No hay datos por hora en 2026.");
  }

  const wrap = h("div", { class: "chart-shell" });
  const tip = h("div", { class: "chart-tip", role: "status", "aria-live": "polite" },
    "Tocá cualquier celda para ver los datos.");

  const left = 42;
  const top = 22;
  const cw = 24;
  const chh = 20;
  const gap = 4;
  const w = left + 24 * (cw + gap) + 6;
  const height = top + 7 * (chh + gap) + 28;
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${height}`, role: "img", "aria-label": "Mapa de calor día por hora" });

  for (let hr = 0; hr < 24; hr += 3) {
    const x = left + hr * (cw + gap) + cw / 2;
    svg.appendChild(svgEl("text", { x: x.toFixed(1), y: 13, "text-anchor": "middle", "font-size": 10, fill: AXIS_TEXT },
      `${String(hr).padStart(2, "0")}h`));
  }

  WEEKDAY_ROWS.forEach(([wdIdx, wdLbl], ri) => {
    const y = top + ri * (chh + gap);
    svg.appendChild(svgEl("text", { x: left - 8, y: y + 14, "text-anchor": "end", "font-size": 11, fill: AXIS_TEXT }, wdLbl));
    for (let hr = 0; hr < 24; hr++) {
      const val = grid.get(`${wdIdx}-${hr}`) ?? 0;
      const ratio = val / mx;
      const fill = val === 0 ? HEAT_RAMP[0]
        : ratio < 0.25 ? HEAT_RAMP[1]
        : ratio < 0.50 ? HEAT_RAMP[2]
        : ratio < 0.78 ? HEAT_RAMP[3]
        : HEAT_RAMP[4];
      const cell = svgEl("rect", {
        x: left + hr * (cw + gap),
        y,
        width: cw,
        height: chh,
        rx: 4,
        fill,
        ...(val === 0 ? { stroke: "#dde6f0", "stroke-width": 0.75 } : {}),
        class: "svg-cell",
      });
      const label = `${WEEKDAYS_SUN[wdIdx]}, ${String(hr).padStart(2, "0")}:00 a ${String(hr).padStart(2, "0")}:59: ${fmtInt(val)} mensajes`;
      cell.appendChild(svgEl("title", {}, label));
      const show = (): void => { tip.textContent = label; };
      cell.addEventListener("mouseenter", show);
      cell.addEventListener("click", show);
      svg.appendChild(cell);
    }
  });

  const ly = top + 7 * (chh + gap) + 15;
  svg.appendChild(svgEl("text", { x: left, y: ly, "font-size": 10, fill: AXIS_TEXT }, "Menos"));
  const swatches = HEAT_RAMP;
  swatches.forEach((col, i) => {
    svg.appendChild(svgEl("rect", { x: left + 38 + i * 18, y: ly - 9, width: 14, height: 10, rx: 3, fill: col }));
  });
  svg.appendChild(svgEl("text", { x: left + 38 + swatches.length * 18 + 6, y: ly, "font-size": 10, fill: AXIS_TEXT }, "Más"));

  // Tabla por día de la semana para lectura rápida y móviles chicos.
  const dayTable = h("details", { class: "transparency", css: { "margin-top": "10px" } },
    h("summary", null, "Ver resumen por día"),
    h("table", { class: "mini-table" },
      h("thead", null, h("tr", null, h("th", null, "Día"), h("th", { class: "num" }, "Mensajes"), h("th", { class: "num" }, "Hora más activa"))),
      h("tbody", null,
        WEEKDAY_ROWS.map(([wdIdx]) => {
          const dayTotal = ch.weekday[wdIdx] ?? 0;
          let bestHr = 0;
          let bestVal = -1;
          for (let hr = 0; hr < 24; hr++) {
            const v = grid.get(`${wdIdx}-${hr}`) ?? 0;
            if (v > bestVal) { bestVal = v; bestHr = hr; }
          }
          return h("tr", null,
            h("td", null, WEEKDAYS_SUN[wdIdx] ?? ""),
            h("td", { class: "num" }, fmtInt(dayTotal)),
            h("td", { class: "num" }, bestVal > 0 ? `${String(bestHr).padStart(2, "0")}:00 (${fmtInt(bestVal)})` : "—"),
          );
        })),
    ),
  );

  wrap.append(...scrollWrap(svg), tip, dayTable);
  return wrap;
}

export function buildConcentrationChart(ch: WrappedChannel): HTMLElement | null {
  const curve = ch.concentration.curve;
  if (curve.length < 2) return null;
  const w = 720;
  const height = 180;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const pw = w - padL - padR;
  const ph = height - padT - padB;
  const nTot = curve.length;

  const pts = curve.map((pt) => [
    padL + (pt.rank / nTot) * pw,
    padT + (1 - (pt.share ?? 0)) * ph,
  ] as const);
  const poly = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${padL},${padT + ph} ${poly} ${(padL + pw).toFixed(1)},${padT + ph}`;
  const y50 = padT + 0.5 * ph;

  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${height}`, role: "img", "aria-label": "Curva de concentración" },
    svgEl("defs", {},
      svgEl("linearGradient", { id: "fw-area", x1: 0, y1: 0, x2: 0, y2: 1 },
        svgEl("stop", { offset: "0%", "stop-color": "#2d71b2", "stop-opacity": "0.32" }),
        svgEl("stop", { offset: "100%", "stop-color": "#2d71b2", "stop-opacity": "0.03" }),
      ),
    ),
    svgEl("line", { x1: padL, y1: y50.toFixed(1), x2: w - padR, y2: y50.toFixed(1), stroke: "rgba(18,18,78,0.18)", "stroke-dasharray": "4 4" }),
    svgEl("text", { x: padL - 6, y: (y50 + 4).toFixed(1), "text-anchor": "end", "font-size": 10, fill: AXIS_TEXT }, "50 %"),
    svgEl("text", { x: padL - 6, y: padT + 4, "text-anchor": "end", "font-size": 10, fill: AXIS_TEXT }, "100 %"),
    svgEl("polygon", { points: area, fill: "url(#fw-area)" }),
    svgEl("polyline", { points: poly, fill: "none", stroke: "#2d71b2", "stroke-width": 2.5, "stroke-linejoin": "round" }),
    svgEl("text", { x: padL, y: height - 6, "font-size": 10, fill: AXIS_TEXT }, "1"),
    svgEl("text", { x: w - padR, y: height - 6, "text-anchor": "end", "font-size": 10, fill: AXIS_TEXT }, `${fmtInt(nTot)} usuarios activos`),
  );

  const half = ch.concentration.half_rank;
  if (half != null && half >= 1 && half <= nTot) {
    const pt = pts[half - 1];
    if (pt) {
      svg.appendChild(svgEl("line", { x1: pt[0].toFixed(1), y1: pt[1].toFixed(1), x2: pt[0].toFixed(1), y2: padT + ph, stroke: "#12124e", "stroke-dasharray": "4 3" }));
      svg.appendChild(svgEl("circle", { cx: pt[0].toFixed(1), cy: pt[1].toFixed(1), r: 5.5, fill: "#12124e", stroke: "#ffffff", "stroke-width": 2 }));
    }
  }

  return h("div", { class: "chart-shell" },
    svg,
    h("p", { class: "chart-note" },
      `Los 5 usuarios más activos enviaron el ${fmtPct(ch.concentration.top5.share)} y los 10 más activos, el ${fmtPct(ch.concentration.top10.share)}${half != null ? `. Con ${fmtInt(half)} personas se llega al 50 %` : ""}.`),
  );
}

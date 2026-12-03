// Generador de tarjeta PNG 1080x1350 (4:5) con Canvas 2D, lista para compartir en WhatsApp o redes.
import { fmtDec, fmtInt, fmtPct, safeStickerSrc } from "./format";
import type { WrappedChannel, WrappedData } from "./types";

// Identidad visual de fair.cr (mismos tokens que src/styles.css).
const SANS = '"Hanken Grotesk Variable", "Hanken Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const C = {
  ink: "#12124e",
  nightTop: "#163763",
  nightMuted: "#c5d9ed",
  white: "#ffffff",
  tint: "#edf4fb",
  muted: "#5f6470",
  blue: "#2d71b2",
  blueInk: "#245b90",
  indigo: "#6565a6",
  indigoInk: "#55558e",
  green: "#247866",
  greenInk: "#1d6354",
  sky: "#69b9df",
  skyLight: "#9bcefa",
} as const;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  fontBuilder: (size: number) => string,
  startSize: number,
  minSize: number,
): string {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(text).width <= maxW) return text;
  }
  ctx.font = fontBuilder(minSize);
  return truncate(ctx, text, maxW);
}

export async function downloadSummaryPng(data: WrappedData, ch: WrappedChannel): Promise<"shared" | "downloaded"> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("El navegador no pudo inicializar el lienzo 2D para generar el PNG.");
  }

  // Hanken Grotesk se sirve desde el mismo origen; se espera a que cargue para que el lienzo no caiga al fallback.
  try {
    await document.fonts.load(`800 60px ${SANS}`, "FAIR.CR Wrapped 2026 DÍA RÉCORD ñ·×–…");
  } catch {
    // Sin la API de fuentes se dibuja con la pila de respaldo.
  }

  // Fondo "noche" del pie de fair.cr: degradado #163763 → #12124e con halos azules
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.nightTop);
  bg.addColorStop(1, C.ink);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(160, 0, 20, 160, 0, 760);
  g1.addColorStop(0, "rgba(58, 134, 208, 0.42)");
  g1.addColorStop(1, "rgba(58, 134, 208, 0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(940, H, 20, 940, H, 700);
  g2.addColorStop(0, "rgba(45, 113, 178, 0.34)");
  g2.addColorStop(1, "rgba(45, 113, 178, 0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Cinta azul decorativa (motivo de las ilustraciones de fair.cr)
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(105, 185, 223, 0.26)";
  ctx.lineWidth = 44;
  ctx.beginPath();
  ctx.moveTo(430, 232);
  ctx.bezierCurveTo(600, 80, 760, 300, 900, 150);
  ctx.bezierCurveTo(980, 64, 1060, 96, 1130, 150);
  ctx.stroke();
  ctx.strokeStyle = "rgba(155, 206, 250, 0.16)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(400, 286);
  ctx.bezierCurveTo(600, 140, 770, 350, 920, 204);
  ctx.bezierCurveTo(1000, 128, 1070, 150, 1130, 196);
  ctx.stroke();
  ctx.restore();

  // Filete superior, como el borde del pie de fair.cr
  ctx.fillStyle = "rgba(155, 206, 250, 0.5)";
  ctx.fillRect(0, 0, W, 6);

  // Wordmark "fair.cr" (serif, ".cr" en celeste) + etiqueta del Wrapped alineada a la derecha
  ctx.font = `400 62px ${SERIF}`;
  const brand = data.community.trim().toLowerCase();
  const dotAt = brand.indexOf(".");
  const brandBase = dotAt > 0 ? brand.slice(0, dotAt) : brand;
  const brandTld = dotAt > 0 ? brand.slice(dotAt) : "";
  const baseShown = truncate(ctx, brandBase, 420);
  ctx.fillStyle = C.white;
  ctx.fillText(baseShown, 96, 124);
  const baseW = ctx.measureText(baseShown).width;
  ctx.fillStyle = C.skyLight;
  ctx.fillText(brandTld, 96 + baseW, 124);
  const brandW = baseW + ctx.measureText(brandTld).width;

  const pillText = `COMMUNITY WRAPPED · ${ch.period_badge.toUpperCase()} · ${ch.label.toUpperCase()}`;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillStyle = C.skyLight;
  ctx.textAlign = "right";
  ctx.fillText(truncate(ctx, pillText, Math.max(160, W - 192 - brandW - 36)), W - 96, 120);
  ctx.textAlign = "left";

  // Título principal (ajusta el tamaño automáticamente para que nunca corte el año)
  const fittedTitle = fitText(
    ctx,
    data.title,
    W - 192,
    (sz) => `800 ${sz}px ${SANS}`,
    70,
    42,
  );
  ctx.fillStyle = C.white;
  ctx.fillText(fittedTitle, 96, 216);

  ctx.font = `400 28px ${SANS}`;
  ctx.fillStyle = C.nightMuted;
  ctx.fillText(truncate(ctx, `${ch.period_span} · Costa Rica`, W - 192), 96, 264);

  // 4 métricas principales (2x2): tarjetas blancas con filete superior del color de cada eje
  const tiles = [
    { val: fmtInt(ch.totals.participant_messages), lbl: "Mensajes enviados", sub: `${fmtDec(ch.averages.per_day)} msgs/día promedio`, axis: C.blue, color: C.blueInk },
    { val: fmtInt(ch.totals.active_authors), lbl: "Voces activas", sub: `${fmtInt(ch.totals.active_days)}/${fmtInt(ch.totals.conversation_days)} días con chat`, axis: C.indigo, color: C.indigoInk },
    { val: fmtInt(ch.totals.total_links), lbl: "Enlaces compartidos", sub: `${fmtInt(ch.totals.distinct_domains)} dominios distintos`, axis: C.green, color: C.greenInk },
    { val: fmtInt(ch.stickers.sticker_messages), lbl: "Stickers enviados", sub: `${fmtInt(ch.stickers.distinct)} diseños distintos`, axis: C.sky, color: C.ink },
  ];

  tiles.forEach((tile, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = 96 + col * 452;
    const ty = 308 + row * 196;
    ctx.save();
    roundRect(ctx, tx, ty, 432, 174, 24);
    ctx.clip();
    ctx.fillStyle = C.white;
    ctx.fillRect(tx, ty, 432, 174);
    ctx.fillStyle = tile.axis;
    ctx.fillRect(tx, ty, 432, 8);
    ctx.restore();

    ctx.font = `800 62px ${SANS}`;
    ctx.fillStyle = tile.color;
    ctx.fillText(truncate(ctx, tile.val, 376), tx + 28, ty + 86);

    ctx.font = `700 25px ${SANS}`;
    ctx.fillStyle = C.ink;
    ctx.fillText(truncate(ctx, tile.lbl, 376), tx + 28, ty + 124);

    ctx.font = `400 21px ${SANS}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(truncate(ctx, tile.sub, 376), tx + 28, ty + 154);
  });

  // Panel de destacados (izquierda) + Sticker #1 (derecha)
  const boxY = 720;
  const boxH = 440;
  roundRect(ctx, 96, boxY, 560, boxH, 26);
  ctx.fillStyle = C.white;
  ctx.fill();

  const highlights: Array<[string, string]> = [];
  if (ch.peak_month) highlights.push(["MES MÁS ENCENDIDO", `${ch.peak_month.label} · ${fmtInt(ch.peak_month.messages)} msgs`]);
  if (ch.peak_day) {
    const shortDayLabel = ch.peak_day.label.replace(` de ${ch.period_badge}`, "");
    highlights.push(["DÍA RÉCORD", `${shortDayLabel} · ${fmtInt(ch.peak_day.messages)} msgs`]);
  }
  if (ch.longest_streak) highlights.push(["RACHA MÁS LARGA", `${fmtInt(ch.longest_streak.days)} días seguidos sin pausa`]);
  if (ch.top_domains[0]) highlights.push(["FUENTE #1 DE ENLACES", `${ch.top_domains[0].domain} (${fmtInt(ch.top_domains[0].links)} enlaces · ${fmtPct(ch.top_domains[0].share)})`]);
  if (ch.averages.peak_hour != null) highlights.push(["HORA PICO (CR)", `${String(ch.averages.peak_hour).padStart(2, "0")}:00 – ${String(ch.averages.peak_hour).padStart(2, "0")}:59`]);

  highlights.slice(0, 5).forEach(([k, v], i) => {
    const yy = boxY + 52 + i * 80;
    if (i > 0) {
      ctx.fillStyle = "rgba(18, 18, 78, 0.09)";
      ctx.fillRect(128, yy - 30, 496, 1.5);
    }
    ctx.font = `700 17px ${SANS}`;
    ctx.fillStyle = C.blueInk;
    ctx.fillText(truncate(ctx, k, 496), 128, yy);
    const fittedVal = fitText(ctx, v, 496, (sz) => `700 ${sz}px ${SANS}`, 26, 19);
    ctx.fillStyle = i === 3 ? C.blue : C.ink;
    ctx.fillText(fittedVal, 128, yy + 32);
  });

  // Sticker #1 card
  const stX = 680;
  const stW = 304;
  roundRect(ctx, stX, boxY, stW, boxH, 26);
  ctx.fillStyle = C.tint;
  ctx.fill();
  ctx.strokeStyle = C.skyLight;
  ctx.lineWidth = 3;
  ctx.stroke();

  const topSticker = ch.stickers.items[0];
  const isPack = Boolean(topSticker?.pack && topSticker.pack.length > 1);
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = C.blueInk;
  ctx.textAlign = "center";
  ctx.fillText(isPack ? "PACK #1 DEL AÑO" : "STICKER #1 DEL AÑO", stX + stW / 2, boxY + 48);

  const validStickerSrc = safeStickerSrc(topSticker?.src ?? null);
  if (validStickerSrc) {
    const stickerUrl = `${import.meta.env.BASE_URL}${validStickerSrc}`;
    const img = await loadImage(stickerUrl);
    if (img) {
      const maxS = 220;
      const scale = Math.min(maxS / img.width, maxS / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, stX + (stW - dw) / 2, boxY + 78 + (maxS - dh) / 2, dw, dh);
    }
  }
  ctx.font = `800 56px ${SANS}`;
  ctx.fillStyle = C.ink;
  ctx.fillText(topSticker ? `${fmtInt(topSticker.times)}×` : "—", stX + stW / 2, boxY + 370);
  ctx.font = `400 20px ${SANS}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(isPack && topSticker?.pack ? `en ${topSticker.pack.length} variantes` : "veces enviado", stX + stW / 2, boxY + 404);
  ctx.textAlign = "left";

  // Pie de tarjeta
  ctx.font = `700 24px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(truncate(ctx, `${data.community} · Costa Rica AI Community`, W - 192), 96, 1236);
  ctx.font = `400 21px ${SANS}`;
  ctx.fillStyle = C.nightMuted;
  ctx.fillText(truncate(ctx, "Calculado 100 % en local con Community Lens · sin teléfonos ni citas privadas", W - 192), 96, 1272);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) {
    throw new Error("No se pudo codificar la imagen PNG.");
  }
  const filename = `${data.community.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-wrapped-${ch.period_badge}.png`;
  const file = new File([blob], filename, { type: "image/png" });
  if (typeof navigator !== "undefined" && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: data.title });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "shared";
      }
      // Si falla el share sheet nativo, cae al fallback de descarga directa.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}

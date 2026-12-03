// Generador de tarjeta PNG 1080x1350 (4:5) con Canvas 2D, lista para compartir en WhatsApp o redes.
import { fmtDec, fmtInt, fmtPct, monthNameOnly, safeStickerSrc } from "./format";
import type { RoundtableData, WrappedChannel, WrappedData } from "./types";

const SANS = '"Hanken Grotesk Variable", "Hanken Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const C = {
  night: "#0b1229",
  navy: "#12124e",
  blueDeep: "#163763",
  white: "#ffffff",
  muted: "#c5d9ed",
  paper: "#f6ebe5",
  inkMuted: "#524d66",
  sky: "#69b9df",
  skyLight: "#9bcefa",
  hairline: "rgba(255, 255, 255, 0.14)",
  panel: "rgba(255, 255, 255, 0.08)",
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

function wrapTwoLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): [string, string | null] {
  if (ctx.measureText(text).width <= maxW) return [text, null];
  const words = text.split(/\s+/);
  let line1 = "";
  let idx = 0;
  while (idx < words.length) {
    const next = line1 ? `${line1} ${words[idx]}` : words[idx]!;
    if (ctx.measureText(next).width > maxW && line1) break;
    line1 = next;
    idx++;
  }
  const rest = words.slice(idx).join(" ");
  return [line1, rest ? truncate(ctx, rest, maxW) : null];
}

export async function downloadSummaryPng(
  data: WrappedData,
  ch: WrappedChannel,
  roundtable: RoundtableData | null = null,
): Promise<"shared" | "downloaded"> {
  const W = 1080;
  const H = 1350;
  const PAD = 84;
  const CONTENT_W = W - PAD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("No se pudo inicializar el lienzo para crear la imagen.");
  }

  try {
    await document.fonts.load(`800 64px ${SANS}`, "FAIR.CR Wrapped 2026 ñ·%");
  } catch {
    // Fallback de fuentes del sistema.
  }

  // Fondo noche editorial FAIR.CR
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.night);
  bg.addColorStop(0.55, C.navy);
  bg.addColorStop(1, C.blueDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(180, 120, 20, 180, 120, 680);
  glow1.addColorStop(0, "rgba(105, 185, 223, 0.24)");
  glow1.addColorStop(1, "rgba(105, 185, 223, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  // Cinta azul decorativa de marca FAIR
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(105, 185, 223, 0.16)";
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.moveTo(460, 180);
  ctx.bezierCurveTo(640, 40, 810, 260, 960, 110);
  ctx.bezierCurveTo(1030, 40, 1080, 70, 1140, 115);
  ctx.stroke();
  ctx.restore();

  // Filete celeste superior
  ctx.fillStyle = C.sky;
  ctx.fillRect(0, 0, W, 8);

  // Encabezado: wordmark fair.cr + WRAPPED 2026
  ctx.font = `700 54px ${SERIF}`;
  const brand = data.community.trim().toLowerCase();
  const dotAt = brand.indexOf(".");
  const brandBase = dotAt > 0 ? brand.slice(0, dotAt) : brand;
  const brandTld = dotAt > 0 ? brand.slice(dotAt) : "";
  ctx.fillStyle = C.white;
  ctx.fillText(brandBase, PAD, 112);
  const baseW = ctx.measureText(brandBase).width;
  ctx.fillStyle = C.sky;
  ctx.fillText(brandTld, PAD + baseW, 112);

  ctx.font = `800 22px ${SANS}`;
  ctx.fillStyle = C.skyLight;
  ctx.textAlign = "right";
  ctx.fillText(`WRAPPED ${ch.period_badge.toUpperCase()}`, W - PAD, 106);
  ctx.textAlign = "left";

  // Número héroe: mensajes totales + usuarios activos + palabras
  ctx.font = `800 132px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(fmtInt(ch.totals.participant_messages), PAD, 270);

  ctx.font = `700 36px ${SANS}`;
  ctx.fillStyle = C.sky;
  ctx.fillText("mensajes sobre IA en 2026", PAD, 326);

  const novels = ch.words.total_words >= 40_000 ? ` (unas ${fmtDec(ch.words.total_words / 75_000, 1)} novelas)` : "";
  const heroSub = `${fmtInt(ch.totals.active_authors)} usuarios activos · ${fmtInt(ch.words.total_words)} palabras escritas${novels}`;
  const fittedSub = fitText(ctx, heroSub, CONTENT_W, (sz) => `500 ${sz}px ${SANS}`, 27, 20);
  ctx.fillStyle = C.muted;
  ctx.fillText(fittedSub, PAD, 372);

  // Tira visual de constancia: 306 puntitos (uno por día, solo 9 apagados)
  const stripY = 418;
  const totalDays = Math.max(1, ch.totals.conversation_days);
  const activeDays = Math.min(totalDays, ch.totals.active_days);
  const silentDays = Math.max(0, totalDays - activeDays);
  const activePct = fmtPct(activeDays / totalDays);

  roundRect(ctx, PAD, stripY, CONTENT_W, 178, 24);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `800 30px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${fmtInt(activeDays)} de ${fmtInt(totalDays)} días con actividad (${activePct})`, PAD + 28, stripY + 48);

  const streakTxt = ch.longest_streak
    ? `Solo ${fmtInt(silentDays)} días sin mensajes · racha de ${fmtInt(ch.longest_streak.days)} días seguidos`
    : `Solo ${fmtInt(silentDays)} días sin mensajes en todo el año`;
  ctx.font = `500 22px ${SANS}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(truncate(ctx, streakTxt, CONTENT_W - 56), PAD + 28, stripY + 80);

  // Grilla de puntitos (6 filas × hasta 52 columnas)
  const rows = 6;
  const cols = Math.ceil(totalDays / rows);
  const gridLeft = PAD + 28;
  const gridW = CONTENT_W - 56;
  const stepX = gridW / Math.max(1, cols - 1);
  const stepY = 13;
  const gridTop = stripY + 104;
  // Reparte visualmente los días sin mensajes de forma uniforme a lo largo de la tira
  const silentSet = new Set<number>();
  if (silentDays > 0) {
    const spacing = totalDays / (silentDays + 1);
    for (let k = 1; k <= silentDays; k++) {
      silentSet.add(Math.min(totalDays - 1, Math.round(k * spacing)));
    }
  }
  for (let d = 0; d < totalDays; d++) {
    const col = Math.floor(d / rows);
    const row = d % rows;
    const cx = gridLeft + col * stepX;
    const cy = gridTop + row * stepY;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
    ctx.fillStyle = silentSet.has(d) ? "rgba(255, 255, 255, 0.16)" : C.sky;
    ctx.fill();
  }

  // Bloque central dividido: 4 datos memorables (izquierda) + Sticker #1 gracioso (derecha)
  const midY = 626;
  const midH = 540;
  const leftW = 556;
  const rightX = PAD + leftW + 26;
  const rightW = CONTENT_W - leftW - 26;

  // Panel izquierdo: 4 datos de alto impacto sin ruido
  const aiEco = ch.link_ecosystem?.find((e) => e.key === "ai_tech")?.links ?? 0;
  const crNews = ch.media_outlets?.cr_links ?? 0;
  const halfRank = ch.concentration.half_rank;
  const famCount = roundtable?.families.filter((f) => f.models.length > 0).length ?? 0;

  const facts: Array<[string, string]> = [];
  if (ch.peak_month && ch.peak_day) {
    const peakMonth = monthNameOnly(ch.peak_month.month);
    const shortDay = ch.peak_day.label.replace(` de ${ch.period_badge}`, "").replace(/^[A-Za-zÁÉÍÓÚáéíóú]+\s+/, "");
    facts.push([
      "MES Y DÍA MÁS ACTIVOS",
      `${peakMonth} (${fmtInt(ch.peak_month.messages)} mensajes) · ${shortDay} (${fmtInt(ch.peak_day.messages)})`,
    ]);
  }
  if (aiEco > 0 || crNews > 0) {
    facts.push([
      "DE GITHUB A CR HOY",
      `${fmtInt(aiEco)} enlaces de IA y código · ${fmtInt(crNews)} noticias de Costa Rica`,
    ]);
  }
  if (halfRank != null) {
    facts.push([
      "PARTICIPACIÓN DEL GRUPO",
      `${fmtInt(halfRank)} personas escriben la mitad del chat entre ${fmtInt(ch.totals.active_authors)}`,
    ]);
  }
  if (famCount > 0) {
    facts.push([
      `MESA DE ${famCount} FAMILIAS DE IA`,
      "Coinciden en que toca pasar de comentar a construir juntos",
    ]);
  } else if (ch.top_domains[0]) {
    facts.push([
      "SITIO MÁS COMPARTIDO",
      `${ch.top_domains[0].domain} con ${fmtInt(ch.top_domains[0].links)} enlaces`,
    ]);
  }

  roundRect(ctx, PAD, midY, leftW, midH, 24);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const slotH = midH / Math.max(1, facts.length);
  facts.slice(0, 4).forEach(([k, v], i) => {
    const sy = midY + i * slotH;
    if (i > 0) {
      ctx.fillStyle = C.hairline;
      ctx.fillRect(PAD + 28, sy, leftW - 56, 1.5);
    }
    ctx.font = `800 17px ${SANS}`;
    ctx.fillStyle = C.sky;
    ctx.fillText(k, PAD + 28, sy + 42);

    ctx.font = `700 25px ${SANS}`;
    ctx.fillStyle = C.white;
    const [l1, l2] = wrapTwoLines(ctx, v, leftW - 56);
    ctx.fillText(l1, PAD + 28, sy + 78);
    if (l2) {
      ctx.fillText(l2, PAD + 28, sy + 110);
    }
  });

  // Panel derecho: Sticker #1 sobre papel crema (el toque gracioso del grupo)
  roundRect(ctx, rightX, midY, rightW, midH, 24);
  ctx.fillStyle = C.paper;
  ctx.fill();

  const topSticker = ch.stickers.items[0];
  ctx.font = `800 18px ${SANS}`;
  ctx.fillStyle = C.navy;
  ctx.textAlign = "center";
  ctx.fillText("STICKER #1 DEL AÑO", rightX + rightW / 2, midY + 52);

  const validStickerSrc = safeStickerSrc(topSticker?.src ?? null);
  if (validStickerSrc) {
    const stickerUrl = `${import.meta.env.BASE_URL}${validStickerSrc}`;
    const img = await loadImage(stickerUrl);
    if (img) {
      const maxS = 264;
      const scale = Math.min(maxS / img.width, maxS / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, rightX + (rightW - dw) / 2, midY + 90 + (maxS - dh) / 2, dw, dh);
    }
  }

  ctx.font = `800 54px ${SANS}`;
  ctx.fillStyle = C.navy;
  ctx.fillText(topSticker ? `${fmtInt(topSticker.times)} veces` : "—", rightX + rightW / 2, midY + 448);

  ctx.font = `600 21px ${SANS}`;
  ctx.fillStyle = C.inkMuted;
  ctx.fillText(`${fmtInt(ch.stickers.sticker_messages)} stickers en el grupo`, rightX + rightW / 2, midY + 486);
  ctx.textAlign = "left";

  // Pie limpio en español
  ctx.font = `700 24px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText("fair.cr · Comunidad de IA en Costa Rica", PAD, 1244);

  ctx.font = `500 20px ${SANS}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(truncate(ctx, `${ch.period_span} · sin teléfonos ni mensajes privados`, CONTENT_W), PAD, 1280);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) {
    throw new Error("No se pudo generar la imagen.");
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

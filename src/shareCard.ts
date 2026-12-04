// Generador de tarjeta PNG 1080x1350 (4:5) con Canvas 2D, lista para compartir en WhatsApp o redes.
import { booksEquivalentPhrase, fmtInt, fmtPct, monthNameOnly, safeStickerSrc } from "./format";
import type { RoundtableData, WrappedChannel, WrappedData } from "./types";

const SANS = '"Hanken Grotesk Variable", "Hanken Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const SITE_HOST = "fair-wrapped-2026.pages.dev";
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

interface ModelQuoteCard {
  label: string;
  provider: string;
  quote: string;
  accent: string;
}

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

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    const word = words[i]!;
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width <= maxW || !cur) {
      cur = next;
      i++;
    } else {
      lines.push(cur);
      cur = "";
    }
  }
  if (cur && lines.length < maxLines) {
    const remaining = i < words.length ? `${cur} ${words.slice(i).join(" ")}` : cur;
    lines.push(truncate(ctx, remaining, maxW));
  } else if (i < words.length && lines.length > 0) {
    const last = lines[lines.length - 1]!;
    lines[lines.length - 1] = truncate(ctx, `${last} ${words.slice(i).join(" ")}`, maxW);
  }
  return lines;
}

// Parte el texto en líneas sin límite; evita dejar una sola palabra huérfana en la última.
function wrapAll(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[][] = [];
  let cur: string[] = [];
  for (const word of words) {
    if (cur.length && ctx.measureText([...cur, word].join(" ")).width > maxW) {
      lines.push(cur);
      cur = [word];
    } else {
      cur.push(word);
    }
  }
  if (cur.length) lines.push(cur);
  const last = lines[lines.length - 1];
  const prev = lines[lines.length - 2];
  if (last && prev && last.length === 1 && prev.length >= 3) {
    const moved = prev[prev.length - 1]!;
    if (ctx.measureText(`${moved} ${last[0]!}`).width <= maxW) {
      prev.pop();
      last.unshift(moved);
    }
  }
  return lines.map((l) => l.join(" "));
}

// Recorta el margen transparente de un sticker (bounding box de píxeles con alpha > 8).
function cropTransparentBounds(img: HTMLImageElement): { sx: number; sy: number; sw: number; sh: number } {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const full = { sx: 0, sy: 0, sw: w, sh: h };
  if (!w || !h) return full;
  try {
    const aux = document.createElement("canvas");
    aux.width = w;
    aux.height = h;
    const actx = aux.getContext("2d", { willReadFrequently: true });
    if (!actx) return full;
    actx.drawImage(img, 0, 0, w, h);
    const px = actx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (px[row + x * 4 + 3]! > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return full;
    return { sx: minX, sy: minY, sw: maxX - minX + 1, sh: maxY - minY + 1 };
  } catch {
    // Lienzo no legible: se usa la imagen completa.
    return full;
  }
}

function pickThreeModelQuotes(roundtable: RoundtableData | null): ModelQuoteCard[] {
  if (!roundtable?.families?.length) return [];
  const preferred: Array<{ famId: string; modelId: string; accent: string }> = [
    { famId: "claude", modelId: "claude-opus-5-5", accent: "#e09474" },
    { famId: "gemini", modelId: "gemini-4-carbon", accent: "#69b9df" },
    { famId: "local", modelId: "ollama-gemma4-26b", accent: "#f7c948" },
  ];
  const providerOf = (famId: string, famName: string, badge: string): string =>
    famId === "local" ? badge.trim() || famName : badge.split("·")[0]?.trim() || famName;

  const out: ModelQuoteCard[] = [];
  const used = new Set<string>();

  for (const pref of preferred) {
    const fam = roundtable.families.find((f) => f.id === pref.famId);
    const model = fam?.models.find((m) => m.id === pref.modelId) ?? fam?.models[0];
    if (model && !used.has(model.id)) {
      used.add(model.id);
      out.push({
        label: model.label,
        provider: providerOf(pref.famId, fam?.name ?? "", model.badge),
        quote: model.headline.replace(/\.$/, ""),
        accent: pref.accent,
      });
    }
  }

  // Fallback si cambian los IDs en futuros JSON
  const fallbackAccents = ["#e09474", "#69b9df", "#f7c948"];
  for (const fam of roundtable.families) {
    if (out.length >= 3) break;
    const model = fam.models.find((m) => !used.has(m.id));
    if (model) {
      used.add(model.id);
      out.push({
        label: model.label,
        provider: providerOf(fam.id, fam.name, model.badge),
        quote: model.headline.replace(/\.$/, ""),
        accent: fallbackAccents[out.length] ?? C.sky,
      });
    }
  }
  return out.slice(0, 3);
}

export async function downloadSummaryPng(
  data: WrappedData,
  ch: WrappedChannel,
  roundtable: RoundtableData | null = null,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const W = 1080;
  const H = 1350;
  const PAD = 76;
  const CONTENT_W = W - PAD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("No se pudo inicializar el lienzo para crear la imagen.");
  }

  try {
    await document.fonts.load(`800 64px ${SANS}`, "FAIR.CR Wrapped 2026 ñ·%«»");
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

  const glow1 = ctx.createRadialGradient(180, 110, 20, 180, 110, 640);
  glow1.addColorStop(0, "rgba(105, 185, 223, 0.24)");
  glow1.addColorStop(1, "rgba(105, 185, 223, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  // Cinta azul decorativa de marca FAIR
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(105, 185, 223, 0.15)";
  ctx.lineWidth = 36;
  ctx.beginPath();
  ctx.moveTo(480, 172);
  ctx.bezierCurveTo(650, 40, 820, 240, 960, 102);
  ctx.bezierCurveTo(1030, 38, 1080, 66, 1140, 108);
  ctx.stroke();
  ctx.restore();

  // Filete celeste superior
  ctx.fillStyle = C.sky;
  ctx.fillRect(0, 0, W, 8);

  // Encabezado: wordmark fair.cr + WRAPPED 2026
  ctx.font = `700 50px ${SERIF}`;
  const brand = data.community.trim().toLowerCase();
  const dotAt = brand.indexOf(".");
  const brandBase = dotAt > 0 ? brand.slice(0, dotAt) : brand;
  const brandTld = dotAt > 0 ? brand.slice(dotAt) : "";
  ctx.fillStyle = C.white;
  ctx.fillText(brandBase, PAD, 104);
  const baseW = ctx.measureText(brandBase).width;
  ctx.fillStyle = C.sky;
  ctx.fillText(brandTld, PAD + baseW, 104);

  ctx.font = `800 22px ${SANS}`;
  ctx.fillStyle = C.skyLight;
  ctx.textAlign = "right";
  ctx.fillText(`WRAPPED ${ch.period_badge.toUpperCase()}`, W - PAD, 98);
  ctx.textAlign = "left";

  // Número héroe compacto: mensajes totales + usuarios activos + palabras + libros equivalentes
  ctx.font = `800 112px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(fmtInt(ch.totals.participant_messages), PAD, 222);

  ctx.font = `700 33px ${SANS}`;
  ctx.fillStyle = C.sky;
  ctx.fillText("mensajes sobre IA en 2026", PAD, 268);

  const heroSub = `${fmtInt(ch.totals.active_authors)} usuarios activos · ${fmtInt(ch.words.total_words)} palabras escritas`;
  const fittedSub = fitText(ctx, heroSub, CONTENT_W, (sz) => `500 ${sz}px ${SANS}`, 25, 20);
  ctx.fillStyle = C.muted;
  ctx.fillText(fittedSub, PAD, 306);

  const booksLine = booksEquivalentPhrase(ch.words.total_words);
  if (booksLine) {
    const fittedBooks = fitText(ctx, booksLine, CONTENT_W, (sz) => `700 ${sz}px ${SANS}`, 25, 20);
    ctx.fillStyle = C.skyLight;
    ctx.fillText(fittedBooks, PAD, 338);
  }

  // Tira visual de constancia: un puntito por día con registro (los días sin mensajes van apagados)
  const stripY = booksLine ? 362 : 344;
  const stripH = 172;
  const totalDays = Math.max(1, ch.totals.conversation_days);
  const activeDays = Math.min(totalDays, ch.totals.active_days);
  const silentDays = Math.max(0, totalDays - activeDays);
  const activePct = fmtPct(activeDays / totalDays);

  roundRect(ctx, PAD, stripY, CONTENT_W, stripH, 22);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `800 28px ${SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${fmtInt(activeDays)} de ${fmtInt(totalDays)} días con registro (${activePct})`, PAD + 26, stripY + 46);

  const streakTxt = ch.longest_streak
    ? `Solo ${fmtInt(silentDays)} días sin mensajes · racha de ${fmtInt(ch.longest_streak.days)} días seguidos`
    : `Solo ${fmtInt(silentDays)} días sin mensajes en todo el año`;
  ctx.font = `500 21px ${SANS}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(truncate(ctx, streakTxt, CONTENT_W - 52), PAD + 26, stripY + 76);

  // Rejilla de puntitos con el mismo aire arriba (texto) y abajo (borde): 24 px a cada lado.
  const rows = 6;
  const cols = Math.ceil(totalDays / rows);
  const dotR = 3.8;
  const stepY = 12;
  const gridLeft = PAD + 26 + dotR;
  const gridW = CONTENT_W - 52 - dotR * 2;
  const stepX = gridW / Math.max(1, cols - 1);
  const gridTop = stripY + stripH - 24 - dotR - (rows - 1) * stepY;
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
    ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
    ctx.fillStyle = silentSet.has(d) ? "rgba(255, 255, 255, 0.24)" : C.sky;
    ctx.fill();
  }

  // Bloque medio: 2 datos clave (izquierda) + Sticker #1 recortado y grande (derecha)
  const midY = stripY + stripH + 20;
  const midH = 305;
  const rightW = 292;
  const gapMid = 22;
  const leftW = CONTENT_W - rightW - gapMid;
  const rightX = PAD + leftW + gapMid;

  const aiEco = ch.link_ecosystem?.find((e) => e.key === "ai_tech")?.links ?? 0;
  const crNews = ch.media_outlets?.cr_links ?? 0;

  // Cada dato lleva segmentos: si no caben en una línea, cada segmento baja completo (sin palabras huérfanas).
  const facts: Array<[string, string[]]> = [];
  if (ch.peak_month && ch.peak_day) {
    const peakMonth = monthNameOnly(ch.peak_month.month);
    const shortDay = ch.peak_day.label.replace(` de ${ch.period_badge}`, "").replace(/^[A-Za-zÁÉÍÓÚáéíóú]+\s+/, "");
    facts.push([
      "MES Y DÍA MÁS ACTIVOS",
      [`${peakMonth} (${fmtInt(ch.peak_month.messages)} mensajes)`, `${shortDay} (${fmtInt(ch.peak_day.messages)})`],
    ]);
  }
  if (aiEco > 0 || crNews > 0) {
    facts.push([
      "DE GITHUB A CR HOY",
      [`${fmtInt(aiEco)} enlaces de IA y código`, `${fmtInt(crNews)} noticias ticas`],
    ]);
  } else if (ch.top_domains[0]) {
    facts.push([
      "SITIO MÁS COMPARTIDO",
      [`${ch.top_domains[0].domain} con ${fmtInt(ch.top_domains[0].links)} enlaces`],
    ]);
  }

  roundRect(ctx, PAD, midY, leftW, midH, 22);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.strokeStyle = C.hairline;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const shownFacts = facts.slice(0, 2);
  const slotH = midH / Math.max(1, shownFacts.length);
  const factW = leftW - 52;
  shownFacts.forEach(([k, segments], i) => {
    const sy = midY + i * slotH;
    if (i > 0) {
      ctx.fillStyle = C.hairline;
      ctx.fillRect(PAD + 26, sy, factW, 1.5);
    }
    ctx.font = `700 27px ${SANS}`;
    const joined = segments.join(" · ");
    const lines = ctx.measureText(joined).width <= factW
      ? [joined]
      : segments.slice(0, 2).map((seg) => truncate(ctx, seg, factW));
    const blockH = 28 + 14 + lines.length * 36;
    const top = sy + (slotH - blockH) / 2;

    ctx.font = `800 20px ${SANS}`;
    ctx.fillStyle = C.sky;
    ctx.fillText(k, PAD + 26, top + 22);

    ctx.font = `700 27px ${SANS}`;
    ctx.fillStyle = C.white;
    lines.forEach((line, li) => {
      ctx.fillText(line, PAD + 26, top + 28 + 14 + 26 + li * 36);
    });
  });

  // Sticker #1 en papel crema (el toque gracioso del grupo), sin su margen transparente
  roundRect(ctx, rightX, midY, rightW, midH, 22);
  ctx.fillStyle = C.paper;
  ctx.fill();

  const topSticker = ch.stickers.items[0];
  ctx.font = `800 20px ${SANS}`;
  ctx.fillStyle = C.navy;
  ctx.textAlign = "center";
  ctx.fillText("STICKER #1 DEL AÑO", rightX + rightW / 2, midY + 44);

  const validStickerSrc = safeStickerSrc(topSticker?.src ?? null);
  if (validStickerSrc) {
    const stickerUrl = `${import.meta.env.BASE_URL}${validStickerSrc}`;
    const img = await loadImage(stickerUrl);
    if (img) {
      const crop = cropTransparentBounds(img);
      const boxW = rightW - 28;
      const boxTop = midY + 62;
      const boxH = 154;
      const scale = Math.min(boxW / crop.sw, boxH / crop.sh);
      const dw = crop.sw * scale;
      const dh = crop.sh * scale;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        img,
        crop.sx, crop.sy, crop.sw, crop.sh,
        rightX + (rightW - dw) / 2, boxTop + (boxH - dh) / 2, dw, dh,
      );
      ctx.restore();
    }
  }

  ctx.font = `800 28px ${SANS}`;
  ctx.fillStyle = C.navy;
  ctx.fillText(
    topSticker ? `${fmtInt(topSticker.times)} veces` : "Sin datos",
    rightX + rightW / 2,
    midY + 252,
  );
  ctx.font = `600 20px ${SANS}`;
  ctx.fillStyle = C.inkMuted;
  ctx.fillText(`${fmtInt(ch.stickers.sticker_messages)} stickers enviados`, rightX + rightW / 2, midY + 282);
  ctx.textAlign = "left";

  // Bloque inferior: 3 columnas con extractos reales de 3 modelos de IA (2 de frontera y 1 local)
  const quotes = pickThreeModelQuotes(roundtable);
  const secY = midY + midH + 40;
  const cardY = secY + 18;
  const cardH = 282;
  if (quotes.length > 0) {
    ctx.font = `800 20px ${SANS}`;
    ctx.fillStyle = C.skyLight;
    ctx.fillText(
      quotes.length === 3 ? "LO QUE DIJERON 3 MODELOS DE IA SOBRE FAIR.CR" : "LO QUE DIJERON LOS MODELOS DE IA SOBRE FAIR.CR",
      PAD,
      secY,
    );

    const colGap = 18;
    const colW = (CONTENT_W - colGap * (quotes.length - 1)) / quotes.length;
    const innerW = colW - 36;
    const quoteTop = cardY + 92;
    const quoteRoom = cardH - 92 - 16;

    quotes.forEach((q, idx) => {
      const cx = PAD + idx * (colW + colGap);
      ctx.save();
      roundRect(ctx, cx, cardY, colW, cardH, 20);
      ctx.clip();
      ctx.fillStyle = C.panel;
      ctx.fillRect(cx, cardY, colW, cardH);
      ctx.fillStyle = q.accent;
      ctx.fillRect(cx, cardY, colW, 6);
      ctx.restore();

      roundRect(ctx, cx, cardY, colW, cardH, 20);
      ctx.strokeStyle = C.hairline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `800 22px ${SANS}`;
      ctx.fillStyle = C.white;
      ctx.fillText(truncate(ctx, q.label, innerW), cx + 18, cardY + 42);

      ctx.font = `700 20px ${SANS}`;
      ctx.fillStyle = q.accent;
      ctx.fillText(truncate(ctx, q.provider.toUpperCase(), innerW), cx + 18, cardY + 70);

      ctx.fillStyle = C.hairline;
      ctx.fillRect(cx + 18, cardY + 84, innerW, 1);

      // Cita a 26 px; solo si no cabe completa baja un poco (nunca menos de 20 px).
      const text = `«${q.quote}»`;
      let size = 26;
      let lineH = 35;
      let qLines: string[] = [];
      for (const [sz, lh] of [[26, 35], [24, 32], [22, 30], [20, 27]] as const) {
        size = sz;
        lineH = lh;
        ctx.font = `400 ${sz}px ${SERIF}`;
        qLines = wrapAll(ctx, text, innerW);
        if (qLines.length * lh <= quoteRoom) break;
      }
      const maxLines = Math.max(1, Math.floor(quoteRoom / lineH));
      if (qLines.length > maxLines) qLines = wrapLines(ctx, text, innerW, maxLines);
      ctx.font = `400 ${size}px ${SERIF}`;
      ctx.fillStyle = C.white;
      const blockTop = quoteTop + Math.max(0, (quoteRoom - qLines.length * lineH) / 2);
      qLines.forEach((line, li) => {
        ctx.fillText(line, cx + 18, blockTop + size * 0.82 + li * lineH);
      });
    });
  }

  // Pie limpio en español con la dirección del sitio
  const footY = cardY + cardH + 50;
  ctx.font = `700 24px ${SANS}`;
  ctx.fillStyle = C.white;
  const footBrand = "fair.cr · Comunidad de IA en Costa Rica";
  ctx.fillText(footBrand, PAD, footY);
  const brandW = ctx.measureText(footBrand).width;

  ctx.font = `800 24px ${SANS}`;
  ctx.fillStyle = C.sky;
  const urlW = ctx.measureText(SITE_HOST).width;
  const urlFitsFirstLine = brandW + urlW + 28 <= CONTENT_W;
  if (urlFitsFirstLine) {
    ctx.textAlign = "right";
    ctx.fillText(SITE_HOST, W - PAD, footY);
    ctx.textAlign = "left";
  }

  ctx.font = `500 20px ${SANS}`;
  ctx.fillStyle = C.muted;
  ctx.fillText(truncate(ctx, `${ch.period_span} · sin teléfonos ni mensajes privados`, CONTENT_W), PAD, footY + 34);

  if (!urlFitsFirstLine) {
    ctx.font = `800 22px ${SANS}`;
    ctx.fillStyle = C.sky;
    ctx.fillText(SITE_HOST, PAD, footY + 66);
  }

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
      // Cerrar la hoja de compartir no es un éxito ni un error: no se descarga nada.
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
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

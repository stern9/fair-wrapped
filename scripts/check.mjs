// Validación rápida de datos, privacidad, stickers y CSP antes de compilar o desplegar.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const errors = [];

function fail(msg) {
  errors.push(msg);
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function readJson(rel) {
  try {
    return JSON.parse(readText(rel));
  } catch (err) {
    fail(`${rel}: JSON inválido (${err.message})`);
    return null;
  }
}

function fmtSpaceInt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// 1. Esquema mínimo de wrapped.json y stickers (sin faltantes ni huérfanos).
const wrapped = readJson("public/data/wrapped.json");
if (wrapped) {
  if (!Array.isArray(wrapped.channels) || wrapped.channels.length === 0) {
    fail("wrapped.json: falta al menos un canal en channels[]");
  } else {
    const ch = wrapped.channels[0];
    if (typeof ch?.totals?.participant_messages !== "number" || typeof ch?.totals?.active_authors !== "number") {
      fail("wrapped.json: faltan totals.participant_messages o totals.active_authors");
    }

    // Stickers referenciados vs archivos en public/stickers/
    const referenced = new Set();
    const stk = ch?.stickers ?? {};
    for (const item of stk.items ?? []) {
      if (item.src) referenced.add(item.src.replace(/^stickers\//, ""));
      for (const sub of item.pack ?? []) {
        if (sub.src) referenced.add(sub.src.replace(/^stickers\//, ""));
      }
    }
    for (const item of stk.filtered_spam?.items ?? []) {
      if (item.src) referenced.add(item.src.replace(/^stickers\//, ""));
    }

    const stickersDir = path.join(ROOT, "public/stickers");
    const onDisk = fs.existsSync(stickersDir)
      ? fs.readdirSync(stickersDir).filter((f) => !f.startsWith("."))
      : [];
    for (const file of referenced) {
      if (!onDisk.includes(file)) fail(`public/stickers/${file}: referenciado en wrapped.json pero no existe`);
    }
    for (const file of onDisk) {
      if (!referenced.has(file)) fail(`public/stickers/${file}: archivo huérfano no referenciado en wrapped.json`);
    }

    // Sincronía de cifras principales en metadatos OG de index.html
    const indexHtml = readText("index.html");
    const expectedMsgs = `${fmtSpaceInt(ch.totals.participant_messages)} mensajes`;
    const expectedAuthors = `${fmtSpaceInt(ch.totals.active_authors)} personas`;
    if (!indexHtml.includes(expectedMsgs)) {
      fail(`index.html: las etiquetas OG no coinciden con wrapped.json (falta "${expectedMsgs}")`);
    }
    if (!indexHtml.includes(expectedAuthors)) {
      fail(`index.html: las etiquetas OG no coinciden con wrapped.json (falta "${expectedAuthors}")`);
    }
  }
}

// 2. Esquema mínimo de roundtable.json.
const roundtable = readJson("public/data/roundtable.json");
if (roundtable) {
  const validKinds = new Set(["prediccion", "critica", "sorpresa", "apodo", "duda"]);
  if (!Array.isArray(roundtable.families) || roundtable.families.length === 0) {
    fail("roundtable.json: falta families[]");
  } else {
    for (const fam of roundtable.families) {
      for (const m of fam.models ?? []) {
        for (const key of ["id", "label", "badge", "headline", "strengths", "opportunities", "closing"]) {
          if (typeof m[key] !== "string" || !m[key].trim()) {
            fail(`roundtable.json: campo vacío o faltante "${key}" en ${m.id ?? "modelo"}`);
          }
        }
        if (!Array.isArray(m.agentic_tips) || m.agentic_tips.length === 0) {
          fail(`roundtable.json: falta agentic_tips en ${m.id}`);
        } else {
          for (const tip of m.agentic_tips) {
            const ok = typeof tip === "string"
              ? tip.trim().length > 0
              : Boolean(tip && typeof tip.text === "string" && tip.text.trim().length > 0);
            if (!ok) fail(`roundtable.json: tip vacío en ${m.id}`);
          }
        }
        if (m.wildcard) {
          if (!validKinds.has(m.wildcard.kind) || typeof m.wildcard.text !== "string" || !m.wildcard.text.trim()) {
            fail(`roundtable.json: wildcard inválido en ${m.id}`);
          }
        }
      }
    }
  }
}

// 3. Privacidad y tono en JSON y HTML públicos.
for (const rel of ["public/data/wrapped.json", "public/data/roundtable.json", "index.html", "public/404.html"]) {
  const raw = readText(rel);
  if (/[—–]/.test(raw)) {
    fail(`${rel}: contiene guion largo (— o –)`);
  }
}

const allowedWaInvite = wrapped?.cta?.whatsapp_url ?? "";
for (const rel of ["public/data/wrapped.json", "public/data/roundtable.json"]) {
  const raw = readText(rel);
  const scrubbed = allowedWaInvite ? raw.split(allowedWaInvite).join("") : raw;
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(scrubbed)) {
    fail(`${rel}: parece contener un correo electrónico`);
  }
  if (/\+506[\s-]?\d{4}[\s-]?\d{4}/.test(scrubbed)) {
    fail(`${rel}: parece contener un número de teléfono (+506)`);
  }
  if (/https?:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|docs\.google\.com|drive\.google\.com|chat\.whatsapp\.com)\//i.test(scrubbed)) {
    fail(`${rel}: contiene un enlace privado (Meet, Zoom, Docs, Drive o invitación de WhatsApp)`);
  }
}

// 4. Guardrails de CSP en HTML, TS y public/_headers.
for (const rel of ["index.html", "public/404.html"]) {
  const html = readText(rel);
  if (/\sstyle\s*=/i.test(html) || /<style\b/i.test(html)) {
    fail(`${rel}: estilos en línea prohibidos por CSP`);
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    fail(`${rel}: manejador inline on*= prohibido por CSP`);
  }
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [, attrs, body] of scripts) {
    if (!/\bsrc\s*=/i.test(attrs) || body.trim().length > 0) {
      fail(`${rel}: script inline prohibido por CSP`);
    }
  }
}

function listTsFiles(dir) {
  const out = [];
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(rel));
    else if (entry.name.endsWith(".ts")) out.push(rel);
  }
  return out;
}

for (const rel of [...listTsFiles("src"), ...listTsFiles("functions")]) {
  // Quitamos comentarios de una línea para evitar falsos positivos en notas como "// sin innerHTML".
  const code = readText(rel).replace(/\/\/.*$/gm, "");
  if (/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(code)) {
    fail(`${rel}: sink HTML prohibido (innerHTML/outerHTML/insertAdjacentHTML)`);
  }
  if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(code)) {
    fail(`${rel}: evaluación dinámica prohibida por CSP`);
  }
  if (rel.startsWith("src/") && /fetch\s*\(\s*["'`]https?:\/\//i.test(code)) {
    fail(`${rel}: fetch externo desde el cliente (rompe connect-src 'self')`);
  }
}

const headers = readText("public/_headers");
if (!/script-src\s+'self'/.test(headers) || !/style-src\s+'self'/.test(headers)) {
  fail("public/_headers: debe mantener script-src 'self' y style-src 'self'");
}
if (/unsafe-inline|unsafe-eval/i.test(headers)) {
  fail("public/_headers: no debe incluir unsafe-inline ni unsafe-eval");
}

// 5. Archivos privados que nunca deben quedar versionados en Git.
try {
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
  for (const file of tracked) {
    if (/(?:^|\/)(?:\.env(?:\..+)?|\.dev\.vars(?:\..+)?|\.DS_Store)$|\.(?:db|sqlite3?|pem|key)$/i.test(file)) {
      fail(`git: archivo privado o de sistema versionado (${file})`);
    }
  }
} catch {
  // Fuera de un repositorio Git (por ejemplo un tarball) se omite este paso.
}

if (errors.length > 0) {
  console.error(`\ncheck.mjs encontró ${errors.length} problema(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log("check.mjs OK: datos, stickers, privacidad, OG y CSP en orden.");

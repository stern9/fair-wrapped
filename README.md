# FAIR.CR Wrapped 2026

Sitio en vivo: **[https://fair-wrapped-2026.pages.dev/](https://fair-wrapped-2026.pages.dev/)**

Resumen anual interactivo del chat general de **[FAIR.CR](https://fair.cr)**, iniciativa costarricense de inteligencia artificial responsable.

Todas las estadísticas se calculan localmente con **[Community Lens](https://github.com/stern9/community-lens)** (sin enviar chats desde el navegador) y se publican como una aplicación estática liviana en TypeScript + Vite.

## Qué muestra

- **Actividad y horarios del año**: adivinanza del mes más activo, evolución mensual, día récord, racha más larga y mapa de calor por día y hora (hora de Costa Rica).
- **Enlaces, prensa y ecosistema IA**: adivinanza del sitio más compartido, medios de Costa Rica e internacionales, noticias más reenviadas y sitios de IA y código.
- **Salón de la fama de stickers**: los stickers más usados del año (agrupando copias duplicadas y dejando aparte ráfagas repetitivas).
- **Formatos y participación**: palabras escritas, formatos usados, top de participación y reconocimientos del año.
- **Puntos de vista**: la misma pregunta abierta respondida por 10 modelos de 5 familias (incluyendo modelos locales con Ollama) + explicación clara de qué recibieron y qué no.
- **Tarjeta PNG (1080×1350)** lista para compartir en WhatsApp desde el cierre, con el sticker #1 y tres citas de modelos.

## Privacidad

- **Datos agregados**: este repositorio no contiene el historial del chat, mensajes textuales, citas, teléfonos, correos ni enlaces privados (reuniones o documentos). El único enlace de invitación es el enlace público oficial de la comunidad FAIR.CR.
- **Nombres del top**: las secciones de participación y reconocimientos muestran nombres o apodos públicos de WhatsApp (exportados con `--con-autores`), nunca teléfonos ni mensajes privados.
- **Conteos deterministas**: todas las cifras se calculan en local con SQL desde [Community Lens](https://github.com/stern9/community-lens); ningún modelo de IA calcula métricas.
- **Stickers revisados**: se excluyen fotos privadas de miembros del grupo; solo se muestran memes, ilustraciones y figuras públicas.

## Desarrollo local y verificaciones

Requiere Node 24 (definido en `.nvmrc`).

```bash
npm ci
npm run dev      # vista previa local en http://localhost:5173
npm run check    # TypeScript estricto (src + functions) y guardrails de datos/CSP
npm run build    # ejecuta npm run check y genera dist/
```

El script `scripts/check.mjs` corre automáticamente en cada `npm run build` (tanto en GitHub Actions como en Cloudflare Pages) y verifica:
- Esquema válido de `public/data/wrapped.json` y `public/data/roundtable.json`.
- Correspondencia exacta entre los stickers referenciados y los archivos en `public/stickers/` (sin faltantes ni huérfanos).
- Sincronía de las cifras principales en las etiquetas Open Graph de `index.html`.
- Guardrails de privacidad (sin correos, teléfonos, enlaces privados ni guiones largos) y de CSP estricta (`public/_headers`, sin `innerHTML` ni estilos/scripts inline).

## Actualizar datos

### 1. Métricas y stickers (`wrapped.json` + `public/stickers/`)
Con el historial importado en [Community Lens](https://github.com/stern9/community-lens):

```bash
.venv/bin/python -m community_lens wrapped \
  --grupo-id 5 \
  --canal-nombre "Comunidad General" \
  --titulo "FAIR.CR Wrapped 2026" \
  --comunidad "FAIR.CR" \
  --con-autores \
  --cta-sitio "https://fair.cr" \
  --web-dir /ruta/a/fair-wrapped/public
```

### 2. Puntos de vista (`public/data/roundtable.json`)
Se genera aparte enviando a los modelos únicamente las métricas agregadas y una muestra seudonimizada (códigos `P01..P372` sin nombres ni enlaces privados). Los resultados se validan contra los datos antes de guardarlos en `public/data/roundtable.json`.

## Despliegue en Cloudflare Pages

1. Conectá este repositorio en **Cloudflare Dashboard → Workers & Pages → Create → Pages**.
2. Configuración del build:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Los encabezados de seguridad (CSP estricta y caché) viven en `public/_headers`. La parte estática en `dist/` también puede servirse en cualquier otro host estático.

# FAIR.CR Wrapped 2026

Resumen anual interactivo de **[FAIR.CR](https://fair.cr)**, comunidad costarricense de entusiastas y builders de inteligencia artificial.

Todas las estadísticas se generan localmente con **[Community Lens](https://github.com/stern9/community-lens)** (sin enviar chats desde el navegador) y se publican como un sitio estático liviano en TypeScript + Vite.

## Qué muestra

- **Pulso y horario del año**: mensajes por mes, día récord, racha más larga y mapa de calor por día y hora.
- **Fuentes, prensa y ecosistema IA**: dominios más compartidos, medios de Costa Rica e internacionales, noticias más reenviadas y labs/repos de IA.
- **Salón de la fama de stickers**: los memes más usados de la comunidad (con filtro transparente de spam repetitivo).
- **Puntos de vista**: la misma pregunta abierta respondida por 10 modelos de 5 familias (incluyendo modelos locales con Ollama) + explicación clara de cómo se cuidaron los datos.
- **Tarjeta PNG (1080×1350)** lista para compartir en WhatsApp, con el sticker #1, tres citas de modelos y la dirección del sitio.

## Privacidad

- **Solo conteos y datos agregados**: este repositorio no contiene mensajes textuales, citas, números de teléfono, correos ni enlaces privados (reuniones, invitaciones o documentos).
- **Conteos locales**: todas las cifras las calcula [Community Lens](https://github.com/stern9/community-lens) en una compu local con SQL determinista; ninguna IA calcula estadísticas.
- **Stickers revisados**: se excluyen fotos de personas reales antes de publicar.

## Correr en local

```bash
npm install
npm run dev      # abre la vista previa en http://localhost:5173
npm run build    # verifica TypeScript y genera dist/
```

## Actualizar datos desde Community Lens

Con tu historial importado en [Community Lens](https://github.com/stern9/community-lens), regenerá `public/data/wrapped.json` y `public/stickers/` con un solo comando:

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

Si querés sumar más canales (por ejemplo *Tech & Builders*), repetí `--grupo-id` y `--canal-nombre`: el selector de canal aparece automáticamente en la barra superior. También podés excluir stickers con `--excluir-sticker <prefijo-sha256>` o apartar spam repetitivo con `--spam-stickers-autor "<nombre>"`.

## Desplegar en Cloudflare Pages

1. En **Cloudflare Dashboard → Workers & Pages → Create → Pages**, conectá este repositorio.
2. Usá esta configuración:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Los encabezados de seguridad (CSP estricta y caché) ya vienen en `public/_headers`. También funciona en Vercel, GitHub Pages o cualquier servidor estático sirviendo `dist/`.

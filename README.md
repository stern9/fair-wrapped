# FAIR.CR Wrapped 2026

Sitio estático en TypeScript + Vite para mostrar el **Wrapped anual de FAIR.CR** (comunidad costarricense de entusiastas y builders de IA), pensado para desplegarse en **Cloudflare Pages** (o Vercel / cualquier servidor estático).

## Arquitectura y privacidad

- **100 % estático**: sin servidor, sin base de datos pública y sin envío de chats a internet desde el navegador.
- **Datos locales**: todas las métricas deterministas se calculan localmente con [Community Lens](../community-lens) y se exportan a `public/data/wrapped.json` + `public/stickers/*.webp`.
- **Higiene de datos públicos**:
  - Nunca se exportan mensajes textuales ni citas.
  - Nunca se exportan números de teléfono (`kind == "phone"` o patrones telefónicos).
  - Dominios privados (`chat.whatsapp.com`, `zoom.us`, `meet.google.com`, `docs.google.com`, `drive.google.com`, etc.) quedan filtrados automáticamente.
  - Los stickers se pueden curar/excluir antes de desplegar con `--excluir-sticker <prefijo-sha256>`.
- **Multicanal listo**: el esquema `channels: [...]` soporta uno o varios grupos (cuando se agregue *Tech & Builders*, aparece automáticamente el selector de canal en la barra superior).

## Actualizar con nuevos datos desde Community Lens

```bash
cd ~/Documents/code/community-lens
.venv/bin/python -m community_lens wrapped \
  --grupo-id 5 \
  --canal-nombre "Comunidad General" \
  --titulo "FAIR.CR Wrapped 2026" \
  --comunidad "FAIR.CR" \
  --con-autores \
  --cta-whatsapp "https://TU-ENLACE-WHATSAPP" \
  --cta-sitio "https://fair.cr" \
  --web-dir ~/Documents/code/fair-wrapped/public
```

Para agregar un segundo canal (por ejemplo *Tech & Builders*, `--grupo-id 4`), repetí `--grupo-id` y `--canal-nombre`:

```bash
.venv/bin/python -m community_lens wrapped \
  --grupo-id 5 --canal-nombre "Comunidad General" \
  --grupo-id 4 --canal-nombre "Tech & Builders" \
  --titulo "FAIR.CR Wrapped 2026" \
  --con-autores \
  --web-dir ~/Documents/code/fair-wrapped/public
```

## Desarrollo local y build

```bash
npm install
npm run dev      # vista previa en vivo
npm run build    # verifica TypeScript y genera dist/
npm run preview  # prueba local del build de producción
```

## Despliegue en Cloudflare Pages

1. **Por Git (recomendado)**: conectá este repositorio en Cloudflare Dashboard → **Workers & Pages → Create → Pages** con:
   - Build command: `npm run build`
   - Output directory: `dist`
2. **Desde la terminal con Wrangler**:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name fair-wrapped
   ```
3. **También compatible con Vercel o servidor propio**: subí la carpeta `dist/` a cualquier servidor estático (Nginx, Caddy, Vercel, GitHub Pages). Los encabezados de seguridad están en `public/_headers`.

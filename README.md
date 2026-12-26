# Los Muñozes

Árbol genealógico familiar. Es una PWA: se puede abrir en el móvil e instalar en la pantalla de inicio.

## Arranque local

```bash
npm install
npm run dev
```

La app queda en `http://localhost:5173`.

- Ver el árbol: abierto
- Editar: botón **Editar** y la clave familiar
- Borrar: `/admin`

Mientras no haya Supabase, los datos se guardan en este dispositivo.

## Publicar y compartir el mismo árbol

La app usa el esquema `los_munozes`, separado de la otra aplicación del mismo proyecto.

1. En el SQL Editor, pegad `supabase/schema.sql` y ejecutadlo.
2. En Settings > API > Exposed schemas, añadid `los_munozes`.
3. En Realtime, activad la tabla `los_munozes.family_state`.
4. Copiad las claves a `.env.local`. El PIN y la contraseña de admin no llevan `VITE_`, para que no entren en el JavaScript del navegador:

```
FAMILY_PIN=cambia-este-pin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=cambia-esta-clave
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=xxxx
VITE_SUPABASE_SCHEMA=los_munozes
```

5. Volved a arrancar o publicad la app (`npm run build`). El resultado de `dist` se puede subir a Netlify, Vercel o similar.

Cuando las claves están puestas, todos los móviles ven el mismo árbol.

## Instalar en el teléfono

1. Abrid el enlace en Chrome (Android) o Safari (iPhone).
2. Android: menú → Instalar aplicación / Añadir a pantalla de inicio.
3. iPhone: Compartir → Añadir a pantalla de inicio.

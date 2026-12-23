# Cambios de esta revisión

## Corregido
- **Leads de Meta:** el aviso trae solo un ID. Ahora el servidor pide los datos a Meta y, si falla, deja el lead en cola y reintenta.
- **Cola de leads:** ya no vive en memoria. Usa Firestore en producción y un archivo en desarrollo. Si no puede guardar, no confirma, para que Meta reintente.
- **Permisos:** ver, importar o vaciar la cola exige ser miembro activo de esa organización. El rol Lector solo puede ver.
- **Montos:** "50.000" se guardaba como 50 en el formulario público, ofertas y topes de gasto. Ahora se interpretan formatos argentinos e internacionales.
- **Contacto repetido:** una consulta nueva podía devolver una venta cerrada a "nuevo" y borrar el monto. Ahora conserva etapa, venta, responsable y datos.
- **Presupuesto no informado:** pasa a "pendiente de validación" en lugar de "no calificado".
- **WhatsApp:** los avisos de entregado y leído ya no crean leads falsos.
- **Duplicados:** se reconocen teléfonos con distinto formato y repetidos dentro de una misma importación.
- **Formulario público:** si falla una importación, se avisa y se reintenta.
- **Modo Emprendedor/Empresa:** cambiarlo ya no recarga la organización ni revierte la elección.
- **`npm start`:** no arrancaba. `npm install` fallaba por un conflicto de versiones.
- **Excel:** `xlsx` tenía una vulnerabilidad alta. Se usa la 0.20.3 publicada en npm como `@e965/xlsx`, una republicación de terceros de SheetJS.
- **Límite de uso:** 30 consultas de IA por minuto por IP.
- **Tokens de Meta:** ya no viajan en la URL. Graph API pasa a v27.0, configurable.
- **Pantallas:** se quitaron rótulos internos ("Fase 7", "§18") y un desborde en el CRM móvil.

## Para activar en producción
1. Definir `META_PAGE_ACCESS_TOKEN`, con permiso `leads_retrieval`, además de `META_APP_SECRET` y `META_WEBHOOK_VERIFY_TOKEN`.
2. Dar el rol **Cloud Datastore User** a la cuenta de servicio de Cloud Run. Fuera de Google Cloud, usar `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. Correr `npm install`, `npm run lint`, `npm test`, `npm run build` y `npm start`.

## Sin probar contra servicios reales
Meta, WhatsApp, Gemini, el inicio de sesión y Firestore. No había credenciales. La cola de Firestore solo pasó el control de tipos.

## Pendiente
- Publicar campañas en Meta y Google Ads, y responder por WhatsApp.
- Paginado: la app carga los últimos 300 leads y recarga toda la organización en cada guardado.
- El token de webhooks para Zapier/Make es único para todas las organizaciones. Antes de sumar clientes, conviene uno por organización.

## Demo
`npm run build:demo` genera `dist-demo/index.html`. Usa el código real con datos ficticios, sesión simulada y respuestas de IA fijas.

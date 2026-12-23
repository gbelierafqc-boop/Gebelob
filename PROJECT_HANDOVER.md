# GELOB — Handover Técnico para Continuar el Desarrollo

> Última revisión: ver `CAMBIOS.md`.

## Resumen del proyecto
**GELOB** es una plataforma SaaS full-stack de marketing digital, inteligencia comercial, generación/calificación de leads y producción creativa asistida por IA.

- **Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Express (`server.ts`), Firebase Auth + Firestore, `@google/genai`, Vitest.
- **Idioma principal de UI:** Español (con soporte base multi-idioma en `src/config/navigation.ts`).
- **Identidad visual actual:** Sistema dual claro/oscuro con **Azul noche** como tema por defecto (`#070d1b` fondo base, `#0e1629` paneles/sidebar/topbar, `#131e36` superficies elevadas, `#1e2d4a` bordes sutiles, `#273859` bordes de inputs, `#2563eb`/`#3b82f6` acento azul eléctrico). Todos los 33 archivos de componentes están unificados en este sistema.

## Comandos principales
```bash
npm install      # Instalar dependencias
npm run dev      # Inicia server.ts (Express + Vite middleware en puerto 3000)
npm run lint     # Verificación de tipos TypeScript (tsc --noEmit)
npm test         # Pruebas unitarias (Vitest)
npm run build    # Compila frontend en dist/
npm start        # Inicia servidor en producción (tsx server.ts --production)
```

## Variables de entorno (sin secretos incluidos)
Ver `.env.example`. Configurar las claves en `.env` local (nunca subir `.env` a GitHub):
- `GEMINI_API_KEY` — Requerida para endpoints IA del servidor.
- `APP_URL` — URL pública del servicio para callbacks y enlaces.
- Opcionales (Webhooks / CAPI / GA4): `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `GELOB_WEBHOOK_TOKEN`, `META_CAPI_ACCESS_TOKEN`, `GA4_API_SECRET`.
- Opcionales (bancos de medios gratis adicionales; Wikimedia Commons funciona sin clave): `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`.

## Estructura principal
- `server.ts` — Servidor Express (API REST + Vite middleware en dev + estáticos en producción).
- `server/documentParser.ts` — Parser de PDF, Word, Excel, PowerPoint e imágenes.
- `firestore.rules` / `firebase-blueprint.json` / `security_spec.md` — Esquema, reglas de seguridad multi-organización y especificación de seguridad.
- `src/App.tsx` — Shell principal, autenticación Firebase, carga de bundle por organización, sincronización, atajo `Ctrl+K` / `⌘K`, notificaciones reales y enrutado de secciones.
- `src/index.css` — Tokens CSS light/dark (`--gelob-*`), `color-scheme: dark`, animaciones (`prefers-reduced-motion`), estilos de tablas y scrollbars.
- `src/services/gelobStore.ts` — Capa de persistencia Firestore multi-tenant.
- `src/lib/firebase.ts` — Inicialización de Firebase Auth y Firestore.
- `src/config/navigation.ts` — 13 secciones primarias, sub-módulos, rubros iniciales y traducciones.
- `src/config/agents.ts` — Definición de agentes y reglas de autonomía.
- `src/types/gelob.ts` — Tipos centrales de toda la plataforma.
- `src/types/creativeStudio.ts` — Tipos del estudio creativo.

### Layout y navegación (`src/components/layout/`)
- `Sidebar.tsx` — Barra lateral contraíble en escritorio (`264px` ↔ `72px` con tooltips), buscador interno, categorías, selector de modo (`Guiado` / `Avanzado`), selector de proyecto activo y tema.
- `TopBar.tsx` — Breadcrumb, disparador de buscador global (`⌘K`), popover de notificaciones reales (calculadas desde campañas, ventas perdidas y memoria operativa), estado de autoguardado, botón Asistente/Copiloto IA y acceso a cuenta.
- `GlobalSearchModal.tsx` — Buscador global con teclado (`Ctrl+K` / `⌘K` / `Esc`) sobre herramientas, productos, campañas, borradores, leads y formularios.
- `MobileBottomNav.tsx` — Barra inferior fija móvil de 5 ítems (`Inicio`, `Campañas`, botón central `Crear` con action sheet, `Leads`, `Más`).

### Inicio y componentes compartidos
- `src/components/dashboard/MainDashboardPanel.tsx` — Centro de comando (`"Hola, ¿qué vamos a hacer hoy?"`), barra de lenguaje natural con ruteo de intenciones, 6 tarjetas de acción rápida, KPIs reales (`tabular-nums`), progreso de campañas recientes, alertas priorizadas + selector de 4 perfiles (*Emprendedores*, *Empresas*, *Agencias*, *Inversor / Comprador*), explorador inversor, filtros transversales y brief comercial.
- `src/components/common/ContextualAssistantDrawer.tsx` — Cajón lateral de asistente contextual IA.
- `src/components/common/SectionSubTabs.tsx` — Pestañas secundarias integradas al header.
- `src/components/common/ErrorBoundary.tsx` — Manejo seguro de errores de render.
- `src/components/public/PublicFunnelView.tsx` — Embudo público accesible vía `?funnel=...`.

### Creative Studio (`src/components/studio/` + `src/components/views/CreativeStudioView.tsx`)
- `StudioCanvasEditor.tsx` — Editor gráfico por capas, texto, formas, imágenes y exportación PNG.
- `StudioPhotoVideoPanels.tsx` — Retoque fotográfico (comparador Antes/Después con `clipPath`) y editor de video WebM con escenas, transiciones, efecto Ken Burns y pista musical generada gratis vía Web Audio API.
- `StudioFreeContentPanel.tsx` — Pestaña **"Crear gratis"** (arte SVG vectorial, storyboard de video, búsqueda en Wikimedia Commons sin API key y soporte opcional de Pexels/Unsplash).
- `StudioAssistantPanel.tsx` — Asistente creativo y QA.
- `AdStudioView.tsx` — Estudio legado de landings, dossiers de franquicias y experimentos A/B (integrado dentro de Creative Studio).

### Vistas de negocio (`src/components/views/`)
`CampaignHubView`, `MetaAdsCentralView`, `MetaAdsWorkspaceView`, `GoogleAdsWorkspaceView`, `DirectorPublicitarioView`, `AudiencesHubView`, `SmartDatabaseView`, `LeadQualificationView`, `CaptureCenterView`, `SmartFormsView`, `CrmView`, `OpportunitiesView`, `DocumentIntelligenceView`, `SectorEngineView`, `MarketResearchView`, `ProfitabilityView`, `AutomationsView`, `IntegrationsView`, `OrganizationSecurityView`, `OrgAccessGuard`, `HaceloPorMiView`, `DynamicExperienceWizard`.

### Utilidades (`src/utils/`)
`campaignBlueprint.ts`, `leadScoring.ts`, `commercialHealth.ts`, `operationalMemorySync.ts`, `attributionAndConversions.ts`, `creativeStudioEngine.ts`, `freeMediaTools.ts`, `adVisualRenderer.ts`, `documentIntelligence.ts`, `googleWorkspace.ts`, `__tests__/gelobCore.test.ts`.

## Endpoints del backend (`server.ts`)
- Salud: `GET /api/health`
- Asistente: `POST /api/assistant/analyze`, `POST /api/assistant/chat`
- Mercado y rubros: `POST /api/research/market`, `POST /api/sectors/configure`
- Publicidad y landings: `POST /api/ads/generate`, `POST /api/ads/keywords`, `POST /api/ads/strategy`, `POST /api/ads/landing`
- Analítica y automatizaciones: `POST /api/analytics/insights`, `POST /api/analytics/learning`, `POST /api/automations/evaluate`
- Documentos y franquicias: `POST /api/franchises/analyze-dossier`, `POST /api/documents/analyze`
- Experiencia guiada: `POST /api/experience/interview-step`, `POST /api/experience/simulate`, `POST /api/experience/proactive`
- Director publicitario: `POST /api/director/architect`, `POST /api/director/competitors`, `POST /api/director/audit-and-tutor`, `POST /api/director/platform-updates`
- Captación y webhooks: `POST /api/capture/suggest-reply`, `GET/POST /api/webhooks/leads/:orgId`, `GET /api/webhooks/leads/:orgId/pending`, `POST /api/webhooks/leads/:orgId/ack`, `POST /api/webhooks/leads/:orgId/simulate`
- Conversiones: `POST /api/conversions/dispatch`
- Creative Studio: `POST /api/creative-studio/director`, `POST /api/creative-studio/copy-and-qa`, `POST /api/creative-studio/free-svg-art`, `POST /api/creative-studio/free-video-storyboard`, `POST /api/creative-studio/free-media-search`, `GET /api/creative-studio/proxy-media` (allowlist CORS, bloquea SVG, `X-Content-Type-Options: nosniff`, máx. 15 MB)

## Estado verificado al momento del traspaso
- **Pruebas:** 46/46 pasando (`npm test`).
- **Tipos:** `npm run lint` (`tsc --noEmit`) limpio, 0 errores.
- **Build:** `npm run build` exitoso.
- **Seguridad básica:** Sin `dangerouslySetInnerHTML`, sin `window.open`/`window.alert`, reporte HTML imprimible escapado con `escapeHtml`, `.gitignore` excluye `.env*` (conserva `.env.example`).
- **Responsive:** Todas las tablas están envueltas en `overflow-x-auto` con cifras `tabular-nums`.

## Reglas importantes al continuar en Claude
1. No eliminar ni reemplazar módulos existentes ni romper `firestore.rules`.
2. Mantener la paridad modo oscuro (**Azul noche**) y modo claro.
3. No incluir claves ni secretos en el cliente ni en el repositorio; usar `process.env` en `server.ts`.
4. Correr `npm run lint && npm test && npm run build` después de cada cambio importante.

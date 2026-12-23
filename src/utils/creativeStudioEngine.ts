import {
  CanvasFormatId,
  CanvasFormatSpec,
  DirectorOperation,
  LayerAnimationIn,
  PhotoAdjustments,
  StudioAsset,
  StudioBrandKit,
  StudioLayer,
  StudioProject,
  StudioQaIssue,
  StudioTemplate,
  VideoScene,
} from '../types/creativeStudio';
import { OpportunityRecord } from '../types/gelob';

export const CANVAS_FORMATS: Record<CanvasFormatId, CanvasFormatSpec> = {
  '1:1': {
    id: '1:1',
    label: 'Cuadrado (1:1)',
    platformHint: 'Instagram / Facebook Feed',
    width: 1080,
    height: 1080,
    safeTopPct: 6,
    safeBottomPct: 6,
    safeSidePct: 6,
  },
  '4:5': {
    id: '4:5',
    label: 'Vertical Feed (4:5)',
    platformHint: 'Instagram / Meta AdsFeed',
    width: 1080,
    height: 1350,
    safeTopPct: 6,
    safeBottomPct: 8,
    safeSidePct: 6,
  },
  '9:16': {
    id: '9:16',
    label: 'Stories / Reels (9:16)',
    platformHint: 'Instagram Reels, Stories, TikTok, Shorts',
    width: 1080,
    height: 1920,
    safeTopPct: 14,
    safeBottomPct: 20,
    safeSidePct: 7,
  },
  '16:9': {
    id: '16:9',
    label: 'Panorámico (16:9)',
    platformHint: 'YouTube, Web, Presentaciones',
    width: 1920,
    height: 1080,
    safeTopPct: 7,
    safeBottomPct: 10,
    safeSidePct: 7,
  },
  '1200x628': {
    id: '1200x628',
    label: 'Banner Ads (1.91:1)',
    platformHint: 'Google Display, Meta Enlace, LinkedIn',
    width: 1200,
    height: 628,
    safeTopPct: 8,
    safeBottomPct: 8,
    safeSidePct: 6,
  },
  '1280x720': {
    id: '1280x720',
    label: 'Miniatura YT (16:9)',
    platformHint: 'YouTube Thumbnail',
    width: 1280,
    height: 720,
    safeTopPct: 6,
    safeBottomPct: 10,
    safeSidePct: 6,
  },
};

export const FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Inter',
  'Georgia',
  'Playfair Display',
  'JetBrains Mono',
  'Arial',
];

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  exposure: 0,
  blur: 0,
  vignette: 0,
  grayscale: 0,
  sepia: 0,
};

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'tpl_franquicia_editorial',
    name: 'Franquicia Premium — Editorial',
    category: 'franquicias',
    formatId: '1:1',
    description: 'Estructura sobria de alto contraste pensada para filtrar inversores con capital real.',
    background: { type: 'gradient', color: '#0f172a', colorEnd: '#1e3a8a', gradientAngle: 135, overlayOpacity: 0 },
    layers: [
      { id: 'l_eyebrow', name: 'Etiqueta superior', type: 'text', role: 'eyebrow', x: 8, y: 8, width: 84, height: 6, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'OPORTUNIDAD DE EXPANSIÓN', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, lineHeight: 1.2, letterSpacing: 2, color: '#93c5fd', textAlign: 'left', animationIn: 'fade', animDelaySec: 0, animDurationSec: 0.6 },
      { id: 'l_accent', name: 'Línea acento', type: 'shape', role: 'background_deco', x: 8, y: 15, width: 18, height: 1, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'rect', fill: '#3b82f6', borderRadius: 4, animationIn: 'slide_left', animDelaySec: 0.1, animDurationSec: 0.5 },
      { id: 'l_head', name: 'Titular principal', type: 'text', role: 'headline', x: 8, y: 24, width: 84, height: 24, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Abrí tu próxima franquicia con modelo probado', fontFamily: 'Plus Jakarta Sans', fontSize: 68, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1, color: '#f8fafc', textAlign: 'left', textShadow: false, animationIn: 'slide_up', animDelaySec: 0.2, animDurationSec: 0.7 },
      { id: 'l_body', name: 'Subtítulo comercial', type: 'text', role: 'body', x: 8, y: 54, width: 78, height: 14, rotation: 0, opacity: 0.92, visible: true, locked: false, blendMode: 'source-over', text: 'Solicitá el dossier oficial y evaluá disponibilidad para tu zona.', fontFamily: 'DM Sans', fontSize: 36, fontWeight: 400, lineHeight: 1.35, letterSpacing: 0, color: '#cbd5e1', textAlign: 'left', animationIn: 'fade', animDelaySec: 0.4, animDurationSec: 0.6 },
      { id: 'l_cta_bg', name: 'Botón CTA (fondo)', type: 'shape', role: 'cta', x: 8, y: 78, width: 46, height: 9, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'pill', fill: '#2563eb', borderRadius: 14, animationIn: 'zoom', animDelaySec: 0.6, animDurationSec: 0.5 },
      { id: 'l_cta_txt', name: 'Botón CTA (texto)', type: 'text', role: 'cta', x: 8, y: 80.5, width: 46, height: 5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Solicitar dossier', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 700, lineHeight: 1.2, letterSpacing: 0, color: '#ffffff', textAlign: 'center', animationIn: 'zoom', animDelaySec: 0.6, animDurationSec: 0.5 },
    ],
  },
  {
    id: 'tpl_gastro_clean',
    name: 'Gastronomía — Producto Protagonista',
    category: 'gastronomia',
    formatId: '4:5',
    description: 'Ideal para cafeterías, restaurantes, hamburgueserías y comida artesanal.',
    background: { type: 'gradient', color: '#1c1917', colorEnd: '#44403c', gradientAngle: 160, overlayOpacity: 0 },
    layers: [
      { id: 'g_eyebrow', name: 'Categoría', type: 'text', role: 'eyebrow', x: 8, y: 8, width: 84, height: 5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'NUEVA CARTA · EDICIÓN LIMITADA', fontFamily: 'DM Sans', fontSize: 26, fontWeight: 700, lineHeight: 1.2, letterSpacing: 2, color: '#fbbf24', textAlign: 'center', animationIn: 'fade', animDelaySec: 0, animDurationSec: 0.5 },
      { id: 'g_head', name: 'Titular', type: 'text', role: 'headline', x: 8, y: 18, width: 84, height: 18, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Sabor artesanal hecho hoy', fontFamily: 'Georgia', fontSize: 74, fontWeight: 700, lineHeight: 1.12, letterSpacing: 0, color: '#fafaf9', textAlign: 'center', animationIn: 'slide_up', animDelaySec: 0.2, animDurationSec: 0.6 },
      { id: 'g_frame', name: 'Marco para fotografía', type: 'shape', role: 'product', x: 14, y: 38, width: 72, height: 34, rotation: 0, opacity: 0.25, visible: true, locked: false, blendMode: 'source-over', shapeType: 'rect', fill: '#fafaf9', borderRadius: 24, animationIn: 'zoom', animDelaySec: 0.3, animDurationSec: 0.6 },
      { id: 'g_cta_bg', name: 'Fondo CTA', type: 'shape', role: 'cta', x: 24, y: 80, width: 52, height: 8, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'pill', fill: '#f59e0b', borderRadius: 16, animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
      { id: 'g_cta_txt', name: 'Texto CTA', type: 'text', role: 'cta', x: 24, y: 82.2, width: 52, height: 4, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Hacé tu pedido', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.1, letterSpacing: 0, color: '#1c1917', textAlign: 'center', animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
    ],
  },
  {
    id: 'tpl_indumentaria_minimal',
    name: 'Indumentaria — Minimalista',
    category: 'indumentaria',
    formatId: '9:16',
    description: 'Diseño limpio para Stories y Reels de moda y lanzamientos de temporada.',
    background: { type: 'solid', color: '#f8fafc', colorEnd: '#e2e8f0', gradientAngle: 180, overlayOpacity: 0 },
    layers: [
      { id: 'i_eyebrow', name: 'Temporada', type: 'text', role: 'eyebrow', x: 10, y: 16, width: 80, height: 4, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'NUEVA COLECCIÓN', fontFamily: 'DM Sans', fontSize: 28, fontWeight: 700, lineHeight: 1.2, letterSpacing: 4, color: '#475569', textAlign: 'center', animationIn: 'fade', animDelaySec: 0, animDurationSec: 0.5 },
      { id: 'i_head', name: 'Titular colección', type: 'text', role: 'headline', x: 10, y: 24, width: 80, height: 14, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Esenciales para todo el año', fontFamily: 'Georgia', fontSize: 72, fontWeight: 700, lineHeight: 1.12, letterSpacing: -0.5, color: '#0f172a', textAlign: 'center', animationIn: 'slide_up', animDelaySec: 0.2, animDurationSec: 0.6 },
      { id: 'i_box', name: 'Área producto', type: 'shape', role: 'product', x: 14, y: 40, width: 72, height: 30, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'rect', fill: '#e2e8f0', borderRadius: 20, animationIn: 'zoom', animDelaySec: 0.3, animDurationSec: 0.6 },
      { id: 'i_cta_bg', name: 'Botón fondo', type: 'shape', role: 'cta', x: 20, y: 74, width: 60, height: 6.5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'pill', fill: '#0f172a', borderRadius: 12, animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
      { id: 'i_cta_txt', name: 'Botón texto', type: 'text', role: 'cta', x: 20, y: 75.8, width: 60, height: 3.5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Ver colección', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, lineHeight: 1.2, letterSpacing: 1, color: '#ffffff', textAlign: 'center', animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
    ],
  },
  {
    id: 'tpl_inmo_banner',
    name: 'Inmobiliaria — Banner Display',
    category: 'inmobiliaria',
    formatId: '1200x628',
    description: 'Formato horizontal optimizado para Google Display, LinkedIn y anuncios de enlace.',
    background: { type: 'gradient', color: '#0f172a', colorEnd: '#0f766e', gradientAngle: 120, overlayOpacity: 0 },
    layers: [
      { id: 'm_eye', name: 'Etiqueta', type: 'text', role: 'eyebrow', x: 7, y: 14, width: 58, height: 8, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'DESARROLLO INMOBILIARIO', fontFamily: 'Plus Jakarta Sans', fontSize: 22, fontWeight: 700, lineHeight: 1.2, letterSpacing: 2, color: '#5eead4', textAlign: 'left', animationIn: 'fade', animDelaySec: 0, animDurationSec: 0.5 },
      { id: 'm_head', name: 'Titular', type: 'text', role: 'headline', x: 7, y: 27, width: 62, height: 32, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Unidades listas para invertir con ubicación estratégica', fontFamily: 'Plus Jakarta Sans', fontSize: 48, fontWeight: 800, lineHeight: 1.15, letterSpacing: -0.5, color: '#ffffff', textAlign: 'left', animationIn: 'slide_up', animDelaySec: 0.2, animDurationSec: 0.6 },
      { id: 'm_cta_bg', name: 'Botón fondo', type: 'shape', role: 'cta', x: 7, y: 69, width: 32, height: 15, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'pill', fill: '#14b8a6', borderRadius: 12, animationIn: 'zoom', animDelaySec: 0.4, animDurationSec: 0.5 },
      { id: 'm_cta_txt', name: 'Botón texto', type: 'text', role: 'cta', x: 7, y: 73, width: 32, height: 8, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Consultar disponibilidad', fontFamily: 'Plus Jakarta Sans', fontSize: 24, fontWeight: 700, lineHeight: 1.1, letterSpacing: 0, color: '#042f2e', textAlign: 'center', animationIn: 'zoom', animDelaySec: 0.4, animDurationSec: 0.5 },
    ],
  },
  {
    id: 'tpl_servicios_pro',
    name: 'Servicios B2B — Claridad y Confianza',
    category: 'servicios',
    formatId: '1:1',
    description: 'Estructura corporativa limpia para consultoras, estudios y empresas de servicios.',
    background: { type: 'gradient', color: '#111827', colorEnd: '#1f2937', gradientAngle: 145, overlayOpacity: 0 },
    layers: [
      { id: 's_bar', name: 'Acento lateral', type: 'shape', role: 'background_deco', x: 8, y: 10, width: 12, height: 1, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'rect', fill: '#60a5fa', borderRadius: 2, animationIn: 'slide_left', animDelaySec: 0, animDurationSec: 0.5 },
      { id: 's_head', name: 'Propuesta de valor', type: 'text', role: 'headline', x: 8, y: 20, width: 84, height: 26, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Resolvemos tu operación con equipo especializado', fontFamily: 'Plus Jakarta Sans', fontSize: 64, fontWeight: 700, lineHeight: 1.16, letterSpacing: -0.8, color: '#f9fafb', textAlign: 'left', animationIn: 'slide_up', animDelaySec: 0.2, animDurationSec: 0.6 },
      { id: 's_body', name: 'Beneficio', type: 'text', role: 'body', x: 8, y: 53, width: 78, height: 15, rotation: 0, opacity: 0.88, visible: true, locked: false, blendMode: 'source-over', text: 'Diagnóstico claro, implementación ordenada y seguimiento comercial continuo.', fontFamily: 'DM Sans', fontSize: 36, fontWeight: 400, lineHeight: 1.38, letterSpacing: 0, color: '#d1d5db', textAlign: 'left', animationIn: 'fade', animDelaySec: 0.35, animDurationSec: 0.6 },
      { id: 's_cta_bg', name: 'CTA fondo', type: 'shape', role: 'cta', x: 8, y: 78, width: 42, height: 8.5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', shapeType: 'pill', fill: '#2563eb', borderRadius: 12, animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
      { id: 's_cta_txt', name: 'CTA texto', type: 'text', role: 'cta', x: 8, y: 80.5, width: 42, height: 4.5, rotation: 0, opacity: 1, visible: true, locked: false, blendMode: 'source-over', text: 'Agendar reunión', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.15, letterSpacing: 0, color: '#ffffff', textAlign: 'center', animationIn: 'fade', animDelaySec: 0.5, animDurationSec: 0.5 },
    ],
  },
];

export function createDefaultBrandKit(orgId: string, name = 'Marca principal'): StudioBrandKit {
  return {
    id: `bk_${orgId || 'local'}`,
    orgId: orgId || 'local',
    brandName: name,
    primaryColor: '#2563eb',
    secondaryColor: '#0f172a',
    accentColor: '#38bdf8',
    bgColor: '#0f172a',
    textColor: '#f8fafc',
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
    voiceTone: 'Profesional y claro',
    approvedNotes: '',
    updatedAt: new Date().toISOString(),
  };
}

export function createStudioProject(params: {
  orgId: string;
  title?: string;
  template?: StudioTemplate;
  opportunity?: OpportunityRecord | null;
  projectType?: StudioProject['projectType'];
  formatId?: CanvasFormatId;
  brandKit?: StudioBrandKit | null;
}): StudioProject {
  const now = new Date().toISOString();
  const template = params.template ?? STUDIO_TEMPLATES[0];
  const opp = params.opportunity ?? null;
  const formatId = params.formatId ?? template.formatId;

  const layers: StudioLayer[] = template.layers.map((l) => {
    const copy: StudioLayer = { ...l, id: `${l.id}_${Math.random().toString(36).slice(2, 6)}` };
    if (opp) {
      if (copy.role === 'headline') copy.text = opp.title;
      if (copy.role === 'eyebrow') copy.text = `${opp.opportunityType.toUpperCase()} · ${opp.locationScope || opp.sectorId.toUpperCase()}`.slice(0, 40);
      if (copy.role === 'body' && opp.documentationSummary) {
        copy.text = opp.documentationSummary.slice(0, 110);
      }
    }
    return copy;
  });

  const defaultScenes: VideoScene[] = [
    {
      id: `sc_${Date.now()}_1`,
      title: 'Escena 1 · Gancho visual',
      durationSec: 3,
      background: { ...template.background },
      onScreenText: opp?.title || layers.find((l) => l.role === 'headline')?.text || 'Tu propuesta principal',
      voiceoverText: opp ? `Conocé ${opp.title}, pensado para quienes buscan una oportunidad clara.` : 'Descubrí nuestra propuesta destacada.',
      visualDirection: 'Zoom suave de entrada con iluminación limpia y foco en el producto.',
      cameraMotion: 'zoom_in',
      transition: 'fade',
    },
    {
      id: `sc_${Date.now()}_2`,
      title: 'Escena 2 · Diferencial',
      durationSec: 3.5,
      background: { type: 'gradient', color: '#1e293b', colorEnd: '#0f172a', gradientAngle: 150, overlayOpacity: 0 },
      onScreenText: opp?.commercialConditions?.slice(0, 60) || 'Calidad, respaldo y acompañamiento real',
      voiceoverText: 'Todo el detalle comercial transparente desde el primer contacto.',
      visualDirection: 'Desplazamiento lateral suave destacando beneficios reales.',
      cameraMotion: 'pan_left',
      transition: 'slide',
    },
    {
      id: `sc_${Date.now()}_3`,
      title: 'Escena 3 · Llamado a la acción',
      durationSec: 3.5,
      background: { ...template.background },
      onScreenText: 'Solicitá información hoy',
      voiceoverText: 'Dejá tu consulta para recibir la ficha completa.',
      visualDirection: 'Cierre limpio con contraste alto y CTA centrado.',
      cameraMotion: 'zoom_out',
      transition: 'fade',
    },
  ];

  return {
    id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    orgId: params.orgId || 'local',
    title: params.title || (opp ? `Pieza — ${opp.title}` : template.name),
    projectType: params.projectType ?? 'publicidad',
    sectorName: opp?.sectorId || 'General',
    linkedOpportunityId: opp?.id,
    brandKitId: params.brandKit?.id,
    formatId,
    background: { ...template.background },
    layers,
    photoAdjustments: { ...DEFAULT_PHOTO_ADJUSTMENTS },
    scenes: defaultScenes,
    chatHistory: [],
    versions: [],
    comments: [],
    copyDrafts: [],
    favorite: false,
    approvalStatus: 'borrador',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Adapta inteligentemente una composición a un nuevo formato preservando jerarquía y zonas seguras
 * (sin recortar ni estirar a ciegas).
 */
export function adaptProjectToFormat(project: StudioProject, nextFormatId: CanvasFormatId): StudioProject {
  if (project.formatId === nextFormatId) return project;
  const spec = CANVAS_FORMATS[nextFormatId];
  const isWide = spec.width > spec.height;
  const isTall = spec.height > spec.width * 1.25;

  const adaptedLayers = project.layers.map((layer) => {
    const next = { ...layer };
    if (next.role === 'eyebrow') {
      next.x = isWide ? 7 : 8;
      next.y = isTall ? 16 : isWide ? 12 : 8;
      next.width = isWide ? 62 : 84;
      next.fontSize = Math.round((next.fontSize ?? 28) * (isWide ? 0.8 : 1));
    } else if (next.role === 'headline') {
      next.x = isWide ? 7 : 8;
      next.y = isTall ? 24 : isWide ? 24 : 22;
      next.width = isWide ? 66 : 84;
      next.fontSize = Math.round(isWide ? 48 : isTall ? 68 : 62);
    } else if (next.role === 'body') {
      next.x = isWide ? 7 : 8;
      next.y = isTall ? 52 : isWide ? 55 : 54;
      next.width = isWide ? 62 : 82;
      next.fontSize = Math.round(isWide ? 26 : 34);
    } else if (next.role === 'cta') {
      next.x = isWide ? 7 : Math.max(8, next.x);
      next.y = next.type === 'text' ? (isTall ? 75.5 : isWide ? 76.5 : 80.5) : (isTall ? 73.5 : isWide ? 72 : 78);
      next.width = isWide ? 36 : Math.min(84, Math.max(44, next.width));
      if (next.type === 'shape') next.height = isWide ? 13 : isTall ? 6.5 : 9;
      if (next.type === 'text') next.fontSize = Math.round(isWide ? 24 : 32);
    } else if (next.type === 'image' && next.role === 'product') {
      if (isWide) {
        next.x = 70;
        next.y = 14;
        next.width = 24;
        next.height = 72;
      } else {
        next.x = 14;
        next.y = isTall ? 38 : 42;
        next.width = 72;
        next.height = isTall ? 28 : 30;
      }
    }
    return next;
  });

  return {
    ...project,
    formatId: nextFormatId,
    layers: adaptedLayers,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Ejecuta comandos estructurados del Director Creativo IA directamente sobre el proyecto.
 * Guarda siempre una versión de respaldo antes de aplicar cambios.
 */
export function applyStudioOperations(
  project: StudioProject,
  operations: DirectorOperation[],
  snapshotLabel = 'Antes de cambios IA',
): { nextProject: StudioProject; summaryChanges: string[] } {
  const summaryChanges: string[] = [];
  if (!operations.length) return { nextProject: project, summaryChanges };

  const backupSnapshot = {
    id: `ver_${Date.now()}`,
    label: snapshotLabel,
    at: new Date().toISOString(),
    layers: project.layers.map((l) => ({ ...l })),
    background: { ...project.background },
    photoAdjustments: { ...project.photoAdjustments },
    formatId: project.formatId,
  };

  let working: StudioProject = {
    ...project,
    layers: project.layers.map((l) => ({ ...l })),
    background: { ...project.background },
    photoAdjustments: { ...project.photoAdjustments },
    versions: [backupSnapshot, ...project.versions.slice(0, 14)],
  };

  const clampNum = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

  const isHex = (c?: string) => Boolean(c && /^#[0-9a-fA-F]{3,8}$/.test(c.trim()));

  for (const op of operations) {
    if (op.op === 'set_background') {
      working.background = {
        ...working.background,
        type: op.bgType === 'solid' || op.bgType === 'gradient' ? op.bgType : working.background.type,
        color: isHex(op.bgColor) ? op.bgColor! : working.background.color,
        colorEnd: isHex(op.bgColorEnd) ? op.bgColorEnd! : working.background.colorEnd,
        gradientAngle: clampNum(op.gradientAngle, 0, 360, working.background.gradientAngle),
      };
      summaryChanges.push('Fondo actualizado');
    } else if (op.op === 'update_layer') {
      const idx = working.layers.findIndex((l) => {
        if (op.targetLayerId && l.id === op.targetLayerId) return true;
        if (op.targetRole === 'first_shape' && l.type === 'shape') return true;
        if (op.targetRole && l.role === op.targetRole && (op.targetRole !== 'cta' || l.type === 'text')) return true;
        return false;
      });
      if (idx >= 0) {
        const cur = working.layers[idx];
        if (!cur.locked) {
          working.layers[idx] = {
            ...cur,
            text: typeof op.text === 'string' && op.text.trim() ? op.text.trim() : cur.text,
            color: isHex(op.color) ? op.color! : cur.color,
            fill: isHex(op.fill) ? op.fill! : cur.fill,
            fontSize: typeof op.fontSize === 'number' ? clampNum(op.fontSize, 14, 140, cur.fontSize ?? 36) : cur.fontSize,
            fontFamily: op.fontFamily || cur.fontFamily,
            x: typeof op.xPct === 'number' ? clampNum(op.xPct, 0, 95, cur.x) : cur.x,
            y: typeof op.yPct === 'number' ? clampNum(op.yPct, 0, 95, cur.y) : cur.y,
            width: typeof op.widthPct === 'number' ? clampNum(op.widthPct, 5, 100, cur.width) : cur.width,
            opacity: typeof op.opacity === 'number' ? clampNum(op.opacity, 0.1, 1, cur.opacity) : cur.opacity,
            animationIn: (['none', 'fade', 'slide_up', 'slide_left', 'zoom'].includes(op.animationIn || '')
              ? op.animationIn
              : cur.animationIn) as LayerAnimationIn,
          };
          summaryChanges.push(`Capa "${cur.name}" actualizada`);
        }
      }
    } else if (op.op === 'add_text_layer' && typeof op.text === 'string' && op.text.trim()) {
      const newLayer: StudioLayer = {
        id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: op.layerName?.trim() || 'Texto IA',
        type: 'text',
        role: 'custom',
        x: clampNum(op.xPct, 2, 85, 8),
        y: clampNum(op.yPct, 2, 88, 66),
        width: clampNum(op.widthPct, 10, 95, 84),
        height: 12,
        rotation: 0,
        opacity: clampNum(op.opacity, 0.1, 1, 1),
        visible: true,
        locked: false,
        blendMode: 'source-over',
        text: op.text.trim(),
        fontFamily: op.fontFamily || 'Plus Jakarta Sans',
        fontSize: clampNum(op.fontSize, 16, 120, 36),
        fontWeight: clampNum(op.fontWeight, 300, 900, 600),
        lineHeight: 1.25,
        letterSpacing: 0,
        color: isHex(op.color) ? op.color! : '#ffffff',
        textAlign: 'left',
        animationIn: 'fade',
        animDelaySec: 0.2,
        animDurationSec: 0.6,
      };
      working.layers.push(newLayer);
      summaryChanges.push(`Texto agregado: "${newLayer.name}"`);
    } else if (op.op === 'add_shape_layer') {
      const newShape: StudioLayer = {
        id: `shp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: op.layerName?.trim() || 'Forma IA',
        type: 'shape',
        role: 'background_deco',
        x: clampNum(op.xPct, 0, 90, 10),
        y: clampNum(op.yPct, 0, 90, 10),
        width: clampNum(op.widthPct, 2, 100, 24),
        height: clampNum(op.heightPct, 1, 100, 8),
        rotation: 0,
        opacity: clampNum(op.opacity, 0.05, 1, 0.9),
        visible: true,
        locked: false,
        blendMode: 'source-over',
        shapeType: op.shapeType === 'circle' || op.shapeType === 'pill' ? op.shapeType : 'rect',
        fill: isHex(op.fill) ? op.fill! : '#2563eb',
        borderRadius: op.shapeType === 'pill' ? 24 : 10,
        animationIn: 'fade',
        animDelaySec: 0.1,
        animDurationSec: 0.5,
      };
      working.layers.unshift(newShape);
      summaryChanges.push(`Forma agregada: "${newShape.name}"`);
    } else if (op.op === 'remove_layer') {
      const before = working.layers.length;
      working.layers = working.layers.filter((l) => {
        if (l.locked) return true;
        if (op.targetLayerId && l.id === op.targetLayerId) return false;
        if (op.targetRole && l.role === op.targetRole) return false;
        return true;
      });
      if (working.layers.length < before) {
        summaryChanges.push('Elemento eliminado (respaldo guardado en Historial)');
      }
    } else if (op.op === 'apply_photo_adjustments') {
      working.photoAdjustments = {
        ...working.photoAdjustments,
        brightness: clampNum(op.brightness, 50, 150, working.photoAdjustments.brightness),
        contrast: clampNum(op.contrast, 50, 150, working.photoAdjustments.contrast),
        saturation: clampNum(op.saturation, 0, 200, working.photoAdjustments.saturation),
        temperature: clampNum(op.temperature, -40, 40, working.photoAdjustments.temperature),
        blur: clampNum(op.blur, 0, 12, working.photoAdjustments.blur),
        vignette: clampNum(op.vignette, 0, 60, working.photoAdjustments.vignette),
      };
      summaryChanges.push('Ajustes fotográficos aplicados');
    } else if (
      op.op === 'set_format' &&
      op.formatId &&
      Object.prototype.hasOwnProperty.call(CANVAS_FORMATS, op.formatId)
    ) {
      working = adaptProjectToFormat(working, op.formatId as CanvasFormatId);
      summaryChanges.push(`Adaptado a formato ${op.formatId}`);
    }
  }

  working.updatedAt = new Date().toISOString();
  return { nextProject: working, summaryChanges };
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Control automático de calidad visual y publicitaria antes de exportar.
 */
export function auditStudioProject(
  project: StudioProject,
  assets: StudioAsset[] = [],
): StudioQaIssue[] {
  const issues: StudioQaIssue[] = [];
  const spec = CANVAS_FORMATS[project.formatId];

  const textLayers = project.layers.filter((l) => l.type === 'text' && l.visible);
  if (textLayers.length === 0) {
    issues.push({
      id: 'qa_no_text',
      severity: 'advertencia',
      category: 'Mensaje',
      message: 'La pieza no tiene texto visible.',
      suggestion: 'Agregá al menos un titular claro o un llamado a la acción si es publicidad de conversión.',
    });
  }

  for (const l of textLayers) {
    if (l.y < spec.safeTopPct * 0.6 || l.y > 100 - spec.safeBottomPct * 0.6) {
      issues.push({
        id: `qa_safe_${l.id}`,
        severity: 'advertencia',
        category: 'Zona segura',
        message: `"${l.name}" está muy cerca del borde en ${spec.label}.`,
        suggestion: 'Movelo hacia adentro para evitar que la interfaz de Instagram/Reels lo tape.',
      });
    }
    if ((l.fontSize ?? 32) < 20) {
      issues.push({
        id: `qa_small_${l.id}`,
        severity: 'sugerencia',
        category: 'Legibilidad',
        message: `"${l.name}" usa un tamaño chico (${l.fontSize}px).`,
        suggestion: 'En teléfonos conviene mantener textos secundarios en 24px o más.',
      });
    }
    if (project.background.type !== 'image' && l.color && l.role !== 'cta') {
      const ratio = getContrastRatio(l.color, project.background.color);
      if (ratio < 3.0) {
        issues.push({
          id: `qa_contrast_${l.id}`,
          severity: 'error',
          category: 'Contraste',
          message: `Bajo contraste (${ratio.toFixed(1)}:1) en "${l.name}" sobre el fondo actual.`,
          suggestion: 'Usá texto blanco sobre fondos oscuros o texto oscuro sobre fondos claros.',
        });
      }
    }
  }

  const unverifiedAssets = assets.filter((a) => a.licenseStatus === 'por_verificar');
  if (unverifiedAssets.length > 0 && project.layers.some((l) => l.type === 'image' && unverifiedAssets.some((a) => a.src === l.src))) {
    issues.push({
      id: 'qa_license',
      severity: 'advertencia',
      category: 'Derechos',
      message: 'Una imagen usada tiene licencia marcada como "Por verificar".',
      suggestion: 'Confirmá el origen comercial antes de lanzar campañas pagas.',
    });
  }

  return issues;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

export function buildCssFilterFromAdjustments(adj: PhotoAdjustments): string {
  const bright = Math.max(0, adj.brightness + adj.exposure);
  return [
    `brightness(${bright}%)`,
    `contrast(${adj.contrast}%)`,
    `saturate(${adj.saturation}%)`,
    adj.blur > 0 ? `blur(${adj.blur}px)` : '',
    adj.grayscale > 0 ? `grayscale(${adj.grayscale}%)` : '',
    adj.sepia > 0 ? `sepia(${adj.sepia}%)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

/**
 * Renderiza el proyecto completo sobre un HTMLCanvasElement (compatible con vista previa,
 * exportación PNG/JPG y exportación real de video WebM con animaciones).
 */
export function renderProjectToCanvas(params: {
  canvas: HTMLCanvasElement;
  project: StudioProject;
  imageCache?: Map<string, HTMLImageElement>;
  showSafeZones?: boolean;
  showGrid?: boolean;
  selectedLayerId?: string | null;
  timeSec?: number;
  overrideAdjustments?: PhotoAdjustments;
}) {
  const {
    canvas,
    project,
    imageCache,
    showSafeZones = false,
    showGrid = false,
    selectedLayerId = null,
    timeSec,
    overrideAdjustments,
  } = params;
  const spec = CANVAS_FORMATS[project.formatId];
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const adj = overrideAdjustments ?? project.photoAdjustments;
  const W = spec.width;
  const H = spec.height;
  const scaleFactor = W / 1080;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.save();
  ctx.filter = buildCssFilterFromAdjustments(adj);
  if (project.background.type === 'gradient') {
    const rad = (project.background.gradientAngle * Math.PI) / 180;
    const x1 = W / 2 - Math.cos(rad) * W * 0.6;
    const y1 = H / 2 - Math.sin(rad) * H * 0.6;
    const x2 = W / 2 + Math.cos(rad) * W * 0.6;
    const y2 = H / 2 + Math.sin(rad) * H * 0.6;
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, project.background.color);
    grad.addColorStop(1, project.background.colorEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = project.background.color;
    ctx.fillRect(0, 0, W, H);
  }

  if (project.background.type === 'image' && project.background.imageSrc && imageCache) {
    const img = imageCache.get(project.background.imageSrc);
    if (img && img.complete && img.naturalWidth > 0) {
      const ratio = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
  }
  ctx.restore();

  // Temperature tint
  if (adj.temperature !== 0) {
    ctx.fillStyle =
      adj.temperature > 0
        ? `rgba(251, 146, 60, ${Math.min(0.28, adj.temperature / 160)})`
        : `rgba(56, 189, 248, ${Math.min(0.28, Math.abs(adj.temperature) / 160)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Background overlay opacity
  if (project.background.overlayOpacity > 0) {
    ctx.fillStyle = `rgba(15, 23, 42, ${project.background.overlayOpacity})`;
    ctx.fillRect(0, 0, W, H);
  }

  // Vignette
  if (adj.vignette > 0) {
    const vg = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${adj.vignette / 100})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  // Optional grid
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo((W / 6) * i, 0);
      ctx.lineTo((W / 6) * i, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (H / 6) * i);
      ctx.lineTo(W, (H / 6) * i);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Layers
  for (const layer of project.layers) {
    if (!layer.visible) continue;
    let animAlpha = 1;
    let animOffsetX = 0;
    let animOffsetY = 0;
    let animScale = 1;

    if (typeof timeSec === 'number' && layer.animationIn !== 'none') {
      const localT = (timeSec - layer.animDelaySec) / Math.max(0.1, layer.animDurationSec);
      const eased = easeOutCubic(localT);
      if (layer.animationIn === 'fade') animAlpha = eased;
      if (layer.animationIn === 'slide_up') {
        animAlpha = eased;
        animOffsetY = (1 - eased) * 56;
      }
      if (layer.animationIn === 'slide_left') {
        animAlpha = eased;
        animOffsetX = -(1 - eased) * 72;
      }
      if (layer.animationIn === 'zoom') {
        animAlpha = eased;
        animScale = 0.86 + 0.14 * eased;
      }
    }

    const lx = (layer.x / 100) * W + animOffsetX;
    const ly = (layer.y / 100) * H + animOffsetY;
    const lw = (layer.width / 100) * W;
    const lh = (layer.height / 100) * H;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * animAlpha));
    ctx.globalCompositeOperation = layer.blendMode || 'source-over';
    ctx.translate(lx + lw / 2, ly + lh / 2);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.scale(animScale, animScale);
    ctx.translate(-lw / 2, -lh / 2);

    if (layer.type === 'shape') {
      ctx.fillStyle = layer.fill || '#2563eb';
      const r = layer.shapeType === 'pill' ? lh / 2 : Math.min(layer.borderRadius ?? 0, lh / 2, lw / 2);
      ctx.beginPath();
      if (layer.shapeType === 'circle') {
        ctx.ellipse(lw / 2, lh / 2, lw / 2, lh / 2, 0, 0, Math.PI * 2);
      } else if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(0, 0, lw, lh, r);
      } else {
        ctx.rect(0, 0, lw, lh);
      }
      ctx.fill();
      if (layer.strokeWidth && layer.strokeColor) {
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = layer.strokeWidth;
        ctx.stroke();
      }
    } else if (layer.type === 'image' && layer.src && imageCache) {
      const img = imageCache.get(layer.src);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.filter = buildCssFilterFromAdjustments(adj);
        const fitRatio =
          layer.fit === 'contain'
            ? Math.min(lw / img.naturalWidth, lh / img.naturalHeight)
            : Math.max(lw / img.naturalWidth, lh / img.naturalHeight);
        const dw = img.naturalWidth * fitRatio;
        const dh = img.naturalHeight * fitRatio;
        ctx.beginPath();
        ctx.rect(0, 0, lw, lh);
        ctx.clip();
        ctx.drawImage(img, (lw - dw) / 2, (lh - dh) / 2, dw, dh);
      }
    } else if (layer.type === 'text' && layer.text) {
      const px = Math.max(12, (layer.fontSize ?? 36) * scaleFactor);
      const weight = layer.fontWeight ?? 600;
      ctx.font = `${weight} ${px}px "${layer.fontFamily || 'Plus Jakarta Sans'}", system-ui, sans-serif`;
      ctx.fillStyle = layer.color || '#ffffff';
      ctx.textBaseline = 'top';
      ctx.textAlign = layer.textAlign || 'left';
      if (layer.textShadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 4;
      }
      const lines = wrapText(ctx, layer.text, lw);
      const lineH = px * (layer.lineHeight ?? 1.2);
      const anchorX =
        layer.textAlign === 'center' ? lw / 2 : layer.textAlign === 'right' ? lw : 0;
      lines.forEach((line, i) => {
        if (layer.textStrokeWidth && layer.textStrokeColor) {
          ctx.strokeStyle = layer.textStrokeColor;
          ctx.lineWidth = layer.textStrokeWidth;
          ctx.strokeText(line, anchorX, i * lineH);
        }
        ctx.fillText(line, anchorX, i * lineH);
      });
    }

    // Selection bounding box (editor only)
    if (selectedLayerId === layer.id) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = Math.max(2, W * 0.0028);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-4, -4, lw + 8, lh + 8);
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  // Safe zones overlay
  if (showSafeZones) {
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(
      (spec.safeSidePct / 100) * W,
      (spec.safeTopPct / 100) * H,
      ((100 - spec.safeSidePct * 2) / 100) * W,
      ((100 - spec.safeTopPct - spec.safeBottomPct) / 100) * H,
    );
    ctx.restore();
  }

  ctx.restore();
}

/** Exportación real a SVG vectorial para formas y textos */
export function exportProjectToSvg(project: StudioProject): string {
  const spec = CANVAS_FORMATS[project.formatId];
  const W = spec.width;
  const H = spec.height;
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const defs =
    project.background.type === 'gradient'
      ? `<defs><linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${esc(project.background.color)}"/><stop offset="100%" stop-color="${esc(project.background.colorEnd)}"/></linearGradient></defs>`
      : '';
  const bgFill = project.background.type === 'gradient' ? 'url(#bgGrad)' : esc(project.background.color);

  const elements = project.layers
    .filter((l) => l.visible)
    .map((l) => {
      const x = (l.x / 100) * W;
      const y = (l.y / 100) * H;
      const w = (l.width / 100) * W;
      const h = (l.height / 100) * H;
      if (l.type === 'shape') {
        const rx = l.shapeType === 'pill' ? h / 2 : l.borderRadius ?? 0;
        if (l.shapeType === 'circle') {
          return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${esc(l.fill || '#2563eb')}" opacity="${l.opacity}"/>`;
        }
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${esc(l.fill || '#2563eb')}" opacity="${l.opacity}"/>`;
      }
      if (l.type === 'text' && l.text) {
        const anchor = l.textAlign === 'center' ? 'middle' : l.textAlign === 'right' ? 'end' : 'start';
        const tx = l.textAlign === 'center' ? x + w / 2 : l.textAlign === 'right' ? x + w : x;
        const size = Math.round((l.fontSize ?? 36) * (W / 1080));
        return `<text x="${tx}" y="${y + size}" fill="${esc(l.color || '#ffffff')}" font-family="${esc(l.fontFamily || 'sans-serif')}" font-size="${size}" font-weight="${l.fontWeight ?? 600}" text-anchor="${anchor}" opacity="${l.opacity}">${esc(l.text)}</text>`;
      }
      return '';
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">\n  ${defs}\n  <rect width="${W}" height="${H}" fill="${bgFill}"/>\n  ${elements}\n</svg>`;
}

export function getStudioStorageKey(orgId: string | null | undefined, kind: 'projects' | 'brandkit' | 'assets'): string {
  return `gelob_creative_studio_${kind}_v1_${orgId || 'local'}`;
}

export function loadStudioProjects(orgId: string | null | undefined): StudioProject[] {
  try {
    const raw = window.localStorage.getItem(getStudioStorageKey(orgId, 'projects'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudioProject[]) : [];
  } catch {
    return [];
  }
}

export function saveStudioProjects(orgId: string | null | undefined, projects: StudioProject[]): boolean {
  try {
    window.localStorage.setItem(getStudioStorageKey(orgId, 'projects'), JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function loadStudioBrandKit(orgId: string | null | undefined): StudioBrandKit | null {
  try {
    const raw = window.localStorage.getItem(getStudioStorageKey(orgId, 'brandkit'));
    return raw ? (JSON.parse(raw) as StudioBrandKit) : null;
  } catch {
    return null;
  }
}

export function saveStudioBrandKit(orgId: string | null | undefined, kit: StudioBrandKit): boolean {
  try {
    window.localStorage.setItem(getStudioStorageKey(orgId, 'brandkit'), JSON.stringify(kit));
    return true;
  } catch {
    return false;
  }
}

export function loadStudioAssets(orgId: string | null | undefined): StudioAsset[] {
  try {
    const raw = window.localStorage.getItem(getStudioStorageKey(orgId, 'assets'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudioAsset[]) : [];
  } catch {
    return [];
  }
}

export function saveStudioAssets(orgId: string | null | undefined, assets: StudioAsset[]): boolean {
  try {
    window.localStorage.setItem(getStudioStorageKey(orgId, 'assets'), JSON.stringify(assets));
    return true;
  } catch {
    return false;
  }
}

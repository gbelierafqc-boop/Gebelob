export type StudioMode = 'asistente' | 'diseno_asistido' | 'profesional';

export type StudioViewArea =
  | 'inicio'
  | 'crear_gratis'
  | 'editor'
  | 'fotografia'
  | 'video'
  | 'copy'
  | 'brand_kit'
  | 'biblioteca'
  | 'plantillas'
  | 'campanas_ab'
  | 'exportacion';

export type CanvasFormatId =
  | '1:1'
  | '4:5'
  | '9:16'
  | '16:9'
  | '1200x628'
  | '1280x720';

export interface CanvasFormatSpec {
  id: CanvasFormatId;
  label: string;
  platformHint: string;
  width: number;
  height: number;
  safeTopPct: number;
  safeBottomPct: number;
  safeSidePct: number;
}

export type LayerType = 'text' | 'shape' | 'image';

export type LayerRole = 'eyebrow' | 'headline' | 'body' | 'cta' | 'product' | 'background_deco' | 'custom';

export type LayerAnimationIn = 'none' | 'fade' | 'slide_up' | 'slide_left' | 'zoom';

export interface StudioLayer {
  id: string;
  name: string;
  type: LayerType;
  role: LayerRole;
  x: number; // % of canvas width (0-100)
  y: number; // % of canvas height (0-100)
  width: number; // % of canvas width
  height: number; // % of canvas height
  rotation: number; // degrees
  opacity: number; // 0-1
  visible: boolean;
  locked: boolean;
  blendMode: GlobalCompositeOperation;
  // Text props
  text?: string;
  fontFamily?: string;
  fontSize?: number; // px relative to 1080 base width
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  textAlign?: 'left' | 'center' | 'right';
  textShadow?: boolean;
  textStrokeColor?: string;
  textStrokeWidth?: number;
  // Shape props
  shapeType?: 'rect' | 'pill' | 'circle' | 'line';
  fill?: string;
  strokeColor?: string;
  strokeWidth?: number;
  borderRadius?: number;
  // Image props
  src?: string;
  fit?: 'cover' | 'contain';
  alt?: string;
  // Motion props
  animationIn: LayerAnimationIn;
  animDelaySec: number;
  animDurationSec: number;
}

export interface PhotoAdjustments {
  brightness: number; // 50-150 (100 default)
  contrast: number; // 50-150 (100 default)
  saturation: number; // 0-200 (100 default)
  temperature: number; // -40 to 40 (0 default)
  exposure: number; // -30 to 30 (0 default)
  blur: number; // 0-12 (0 default)
  vignette: number; // 0-60 (0 default)
  grayscale: number; // 0-100 (0 default)
  sepia: number; // 0-100 (0 default)
}

export interface CanvasBackground {
  type: 'solid' | 'gradient' | 'image';
  color: string;
  colorEnd: string;
  gradientAngle: number;
  imageSrc?: string;
  overlayOpacity: number;
}

export interface VideoScene {
  id: string;
  title: string;
  durationSec: number;
  background: CanvasBackground;
  onScreenText: string;
  voiceoverText: string;
  visualDirection: string;
  cameraMotion: 'static' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right';
  transition: 'cut' | 'fade' | 'slide';
  imageSrc?: string;
}

export interface StudioVersionSnapshot {
  id: string;
  label: string;
  at: string;
  layers: StudioLayer[];
  background: CanvasBackground;
  photoAdjustments: PhotoAdjustments;
  formatId: CanvasFormatId;
}

export interface StudioComment {
  id: string;
  author: string;
  text: string;
  at: string;
  resolved: boolean;
}

export interface StudioQaIssue {
  id: string;
  severity: 'error' | 'advertencia' | 'sugerencia';
  category: string;
  message: string;
  suggestion: string;
}

export interface StudioBrandKit {
  id: string;
  orgId: string;
  brandName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  displayFont: string;
  bodyFont: string;
  logoSrc?: string;
  voiceTone: string;
  approvedNotes: string;
  updatedAt: string;
}

export type AssetLicenseStatus = 'propio_usuario' | 'ia_generado' | 'por_verificar';

export interface StudioAsset {
  id: string;
  name: string;
  category: 'foto_producto' | 'logo' | 'fondo' | 'recurso' | 'audio' | 'video' | 'exportacion';
  src: string;
  mimeType: string;
  sizeBytes: number;
  origin: string;
  licenseStatus: AssetLicenseStatus;
  tags: string[];
  projectId?: string;
  createdAt: string;
}

export interface StudioChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  operationsApplied?: string[];
  warnings?: string[];
}

export interface StudioProject {
  id: string;
  orgId: string;
  title: string;
  projectType: 'publicidad' | 'redes' | 'foto_producto' | 'video' | 'identidad' | 'catalogo' | 'presentacion';
  sectorName: string;
  linkedOpportunityId?: string;
  linkedCampaignId?: string;
  brandKitId?: string;
  formatId: CanvasFormatId;
  background: CanvasBackground;
  layers: StudioLayer[];
  photoAdjustments: PhotoAdjustments;
  scenes: VideoScene[];
  chatHistory: StudioChatEntry[];
  versions: StudioVersionSnapshot[];
  comments: StudioComment[];
  copyDrafts: Array<{
    id: string;
    tone: string;
    headline: string;
    primaryCopy: string;
    ctaLabel: string;
    videoScript?: string;
  }>;
  favorite: boolean;
  approvalStatus: 'borrador' | 'en_revision' | 'aprobado';
  lastExportAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DirectorOperation {
  op: string;
  targetLayerId?: string;
  targetRole?: string;
  layerName?: string;
  text?: string;
  color?: string;
  fill?: string;
  bgType?: string;
  bgColor?: string;
  bgColorEnd?: string;
  gradientAngle?: number;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  shapeType?: string;
  xPct?: number;
  yPct?: number;
  widthPct?: number;
  heightPct?: number;
  opacity?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  blur?: number;
  vignette?: number;
  formatId?: string;
  animationIn?: string;
}

export interface StudioTemplate {
  id: string;
  name: string;
  category: 'publicidad' | 'franquicias' | 'gastronomia' | 'indumentaria' | 'inmobiliaria' | 'servicios' | 'stories' | 'display';
  formatId: CanvasFormatId;
  background: CanvasBackground;
  layers: StudioLayer[];
  description: string;
}

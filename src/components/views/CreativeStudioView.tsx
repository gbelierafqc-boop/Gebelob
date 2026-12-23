import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Palette,
  PenTool,
  Plus,
  Redo2,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AbExperimentRecord,
  AdCreativeFormat,
  AdCreativeRecord,
  AgentType,
  CommercialGoalDraft,
  FranchiseDossierRecord,
  LandingPageRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  AssetLicenseStatus,
  CanvasFormatId,
  StudioAsset,
  StudioBrandKit,
  StudioMode,
  StudioProject,
  StudioTemplate,
  StudioViewArea,
} from '../../types/creativeStudio';
import {
  auditStudioProject,
  CANVAS_FORMATS,
  createDefaultBrandKit,
  createStudioProject,
  exportProjectToSvg,
  FONT_OPTIONS,
  loadStudioAssets,
  loadStudioBrandKit,
  loadStudioProjects,
  renderProjectToCanvas,
  saveStudioAssets,
  saveStudioBrandKit,
  saveStudioProjects,
  STUDIO_TEMPLATES,
} from '../../utils/creativeStudioEngine';
import { StudioCanvasEditor } from '../studio/StudioCanvasEditor';
import { StudioPhotoPanel, StudioVideoPanel } from '../studio/StudioPhotoVideoPanels';
import { StudioAssistantPanel } from '../studio/StudioAssistantPanel';
import { StudioFreeContentPanel } from '../studio/StudioFreeContentPanel';
import { FreeAudioMood } from '../../utils/freeMediaTools';
import { AdStudioView } from './AdStudioView';

export interface CreativeStudioViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs?: SectorConfigRecord[];
  opportunities: OpportunityRecord[];
  smartForms: SmartFormRecord[];
  adCreatives: AdCreativeRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  landingPages: LandingPageRecord[];
  abExperiments?: AbExperimentRecord[];
  onSaveAbExperiment?: (params: {
    existingId?: string;
    experiment: Omit<
      AbExperimentRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onCreateCreative: (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
  onUpdateCreativeApproval: (
    creative: AdCreativeRecord,
    decision: 'aprobado' | 'rechazado',
  ) => Promise<void>;
  onCreateFranchiseDossier: (
    dossier: Omit<
      FranchiseDossierRecord,
      'id' | 'orgId' | 'createdByUid' | 'linkedCreativeId' | 'linkedCampaignId' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
  onDeployFranchiseCampaign: (dossier: FranchiseDossierRecord) => Promise<void>;
  onSaveSectorConfig?: (params: {
    existingId?: string;
    sector: Omit<SectorConfigRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onSaveLandingPage: (params: {
    existingId?: string;
    landingPage: Omit<
      LandingPageRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onAddQueueItems: (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
  activeProjectId?: string;
}

interface CopyVariantResponse {
  label: string;
  headline: string;
  primaryCopy: string;
  ctaLabel: string;
  videoScript: string;
}

interface AiQaResponse {
  summary: string;
  score: number;
  issues: Array<{
    severity: string;
    message: string;
    suggestion: string;
  }>;
}

const MODE_OPTIONS: Array<{ id: StudioMode; label: string; hint: string }> = [
  { id: 'asistente', label: 'Asistente creativo', hint: 'Guiado por conversación' },
  { id: 'diseno_asistido', label: 'Diseño asistido', hint: 'Plantillas e identidad rápida' },
  { id: 'profesional', label: 'Profesional', hint: 'Control total de capas' },
];

const AREA_TABS: Array<{ id: StudioViewArea; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'inicio', label: 'Inicio', icon: Sparkles },
  { id: 'crear_gratis', label: 'Crear gratis', icon: Wand2 },
  { id: 'editor', label: 'Editor gráfico', icon: Layers },
  { id: 'fotografia', label: 'Fotografía', icon: Camera },
  { id: 'video', label: 'Video y motion', icon: Film },
  { id: 'copy', label: 'Copy y QA', icon: PenTool },
  { id: 'brand_kit', label: 'Brand Kit', icon: Palette },
  { id: 'biblioteca', label: 'Biblioteca', icon: FolderOpen },
  { id: 'plantillas', label: 'Plantillas', icon: LayoutTemplate },
  { id: 'exportacion', label: 'Exportar y campañas', icon: Download },
];

const COPY_TONES = ['Profesional', 'Cercano', 'Comercial directo', 'Premium editorial', 'Informativo'];

const TEMPLATE_CATEGORIES: Array<{ id: 'todas' | StudioTemplate['category']; label: string }> = [
  { id: 'todas', label: 'Todas' },
  { id: 'franquicias', label: 'Franquicias' },
  { id: 'gastronomia', label: 'Gastronomía' },
  { id: 'indumentaria', label: 'Indumentaria' },
  { id: 'inmobiliaria', label: 'Inmobiliaria' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'publicidad', label: 'Publicidad' },
  { id: 'stories', label: 'Stories' },
  { id: 'display', label: 'Display' },
];

const LICENSE_LABELS: Record<AssetLicenseStatus, string> = {
  propio_usuario: 'Propio del usuario',
  ia_generado: 'Generado por IA',
  por_verificar: 'Por verificar',
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

function mapFormatToAdCreativeFormat(formatId: CanvasFormatId): AdCreativeFormat {
  if (formatId === '9:16') return 'reels';
  return 'feed';
}

function sanitizeFileSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'gelob-pieza';
}

export const CreativeStudioView: React.FC<CreativeStudioViewProps> = (props) => {
  const {
    user,
    onSignIn,
    activeOrg,
    opportunities,
    onCreateCreative,
    onNavigateSection,
  } = props;

  const orgId = activeOrg?.id || 'local';

  const [showClassicSuite, setShowClassicSuite] = useState(false);
  const [mode, setMode] = useState<StudioMode>('diseno_asistido');
  const [area, setArea] = useState<StudioViewArea>('inicio');
  const [assistantOpen, setAssistantOpen] = useState(true);

  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [brandKit, setBrandKit] = useState<StudioBrandKit>(() => createDefaultBrandKit(orgId, activeOrg?.name || 'Marca principal'));
  const [assets, setAssets] = useState<StudioAsset[]>([]);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [feedbackBanner, setFeedbackBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [undoStack, setUndoStack] = useState<StudioProject[]>([]);
  const [redoStack, setRedoStack] = useState<StudioProject[]>([]);

  // Copy & QA state
  const [copyTone, setCopyTone] = useState('Profesional');
  const [defaultAudioMood, setDefaultAudioMood] = useState<FreeAudioMood>('corporate');
  const [copyPlatform, setCopyPlatform] = useState('Instagram / Meta Ads');
  const [copyLoading, setCopyLoading] = useState(false);
  const [qaLoading, setQaLoading] = useState(false);
  const [aiQa, setAiQa] = useState<AiQaResponse | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  // Biblioteca & Plantillas filters
  const [assetSearch, setAssetSearch] = useState('');
  const [assetCategoryFilter, setAssetCategoryFilter] = useState<'todas' | StudioAsset['category']>('todas');
  const [uploadLicense, setUploadLicense] = useState<AssetLicenseStatus>('propio_usuario');
  const [templateCategory, setTemplateCategory] = useState<'todas' | StudioTemplate['category']>('todas');
  const [exporting, setExporting] = useState<string | null>(null);
  const [sendingCampaign, setSendingCampaign] = useState(false);

  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedOrgRef = useRef<string>('');

  // Load org-scoped studio workspace
  useEffect(() => {
    if (hydratedOrgRef.current === orgId) return;
    hydratedOrgRef.current = orgId;

    const loadedProjects = loadStudioProjects(orgId);
    const loadedKit = loadStudioBrandKit(orgId) || createDefaultBrandKit(orgId, activeOrg?.name || 'Marca principal');
    const loadedAssets = loadStudioAssets(orgId);

    if (loadedProjects.length > 0) {
      setProjects(loadedProjects);
      setSelectedProjectId(loadedProjects[0].id);
    } else {
      const initial = createStudioProject({
        orgId,
        opportunity: opportunities[0] || null,
        brandKit: loadedKit,
      });
      setProjects([initial]);
      setSelectedProjectId(initial.id);
      saveStudioProjects(orgId, [initial]);
    }
    setBrandKit(loadedKit);
    setAssets(loadedAssets);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedLayerId(null);
    setSaveState('saved');
  }, [orgId, activeOrg?.name, opportunities]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId],
  );

  const activeOpportunity = useMemo(
    () => opportunities.find((o) => o.id === activeProject?.linkedOpportunityId) || null,
    [opportunities, activeProject?.linkedOpportunityId],
  );

  const qaIssues = useMemo(
    () => (activeProject ? auditStudioProject(activeProject, assets) : []),
    [activeProject, assets],
  );

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setFeedbackBanner({ kind, text });
    window.setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const persistProjects = useCallback(
    (nextList: StudioProject[]) => {
      setSaveState('saving');
      const ok = saveStudioProjects(orgId, nextList);
      setSaveState(ok ? 'saved' : 'error');
    },
    [orgId],
  );

  const updateActiveProject = useCallback(
    (nextProject: StudioProject, _label?: string, skipUndo = false) => {
      const stamped: StudioProject = { ...nextProject, updatedAt: new Date().toISOString() };
      setProjects((prev) => {
        const current = prev.find((p) => p.id === stamped.id);
        if (current && !skipUndo) {
          setUndoStack((u) => [...u.slice(-19), current]);
          setRedoStack([]);
        }
        const nextList = prev.map((p) => (p.id === stamped.id ? stamped : p));
        persistProjects(nextList);
        return nextList;
      });
    },
    [persistProjects],
  );

  const handleUndo = () => {
    if (!activeProject || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r.slice(-19), activeProject]);
    setProjects((prev) => {
      const nextList = prev.map((p) => (p.id === previous.id ? previous : p));
      persistProjects(nextList);
      return nextList;
    });
  };

  const handleRedo = () => {
    if (!activeProject || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-19), activeProject]);
    setProjects((prev) => {
      const nextList = prev.map((p) => (p.id === next.id ? next : p));
      persistProjects(nextList);
      return nextList;
    });
  };

  const handleCreateProject = (params?: {
    template?: StudioTemplate;
    opportunity?: OpportunityRecord | null;
    projectType?: StudioProject['projectType'];
    formatId?: CanvasFormatId;
    title?: string;
    openArea?: StudioViewArea;
  }) => {
    const created = createStudioProject({
      orgId,
      template: params?.template,
      opportunity: params?.opportunity ?? opportunities[0] ?? null,
      projectType: params?.projectType,
      formatId: params?.formatId,
      title: params?.title,
      brandKit,
    });
    const nextList = [created, ...projects];
    setProjects(nextList);
    setSelectedProjectId(created.id);
    setSelectedLayerId(null);
    setUndoStack([]);
    setRedoStack([]);
    persistProjects(nextList);
    if (params?.openArea) setArea(params.openArea);
    showToast('ok', `Proyecto "${created.title}" creado.`);
  };

  const handleDuplicateProject = (proj: StudioProject) => {
    const now = new Date().toISOString();
    const copy: StudioProject = {
      ...JSON.parse(JSON.stringify(proj)),
      id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${proj.title} (copia)`,
      favorite: false,
      createdAt: now,
      updatedAt: now,
    };
    const nextList = [copy, ...projects];
    setProjects(nextList);
    setSelectedProjectId(copy.id);
    persistProjects(nextList);
    showToast('ok', 'Copia del proyecto creada.');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) {
      showToast('err', 'Conservá al menos un proyecto en el estudio.');
      return;
    }
    const nextList = projects.filter((p) => p.id !== id);
    setProjects(nextList);
    if (selectedProjectId === id) {
      setSelectedProjectId(nextList[0].id);
      setSelectedLayerId(null);
    }
    persistProjects(nextList);
    showToast('ok', 'Proyecto eliminado.');
  };

  const handleToggleFavorite = (id: string) => {
    const nextList = projects.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p));
    setProjects(nextList);
    persistProjects(nextList);
  };

  const addAssetRecord = useCallback(
    (asset: StudioAsset) => {
      setAssets((prev) => {
        const next = [asset, ...prev];
        const ok = saveStudioAssets(orgId, next);
        if (!ok) {
          setSaveState('error');
          setFeedbackBanner({
            kind: 'err',
            text: 'No se pudo guardar en la memoria del navegador (espacio lleno). Eliminá archivos viejos de la Biblioteca.',
          });
        }
        return next;
      });
    },
    [orgId],
  );

  const handleUploadImageToCanvas = async (file: File) => {
    if (!activeProject) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const asset: StudioAsset = {
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        category: 'foto_producto',
        src: dataUrl,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        origin: 'Subido por el usuario',
        licenseStatus: 'propio_usuario',
        tags: ['lienzo'],
        projectId: activeProject.id,
        createdAt: new Date().toISOString(),
      };
      addAssetRecord(asset);
      const newLayerId = `img_${Date.now()}`;
      updateActiveProject({
        ...activeProject,
        layers: [
          ...activeProject.layers,
          {
            id: newLayerId,
            name: file.name.slice(0, 28),
            type: 'image',
            role: 'product',
            x: 20,
            y: 30,
            width: 60,
            height: 36,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            blendMode: 'source-over',
            src: dataUrl,
            fit: 'contain',
            alt: file.name,
            animationIn: 'fade',
            animDelaySec: 0.2,
            animDurationSec: 0.6,
          },
        ],
      });
      setSelectedLayerId(newLayerId);
      setArea('editor');
      showToast('ok', `Imagen "${file.name}" insertada en el lienzo.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleUploadPhotoAsBackground = async (file: File) => {
    if (!activeProject) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      addAssetRecord({
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        category: 'fondo',
        src: dataUrl,
        mimeType: file.type || 'image/jpeg',
        sizeBytes: file.size,
        origin: 'Fotografía propia',
        licenseStatus: 'propio_usuario',
        tags: ['fotografia', 'fondo'],
        projectId: activeProject.id,
        createdAt: new Date().toISOString(),
      });
      updateActiveProject({
        ...activeProject,
        background: {
          ...activeProject.background,
          type: 'image',
          imageSrc: dataUrl,
          overlayOpacity: Math.max(activeProject.background.overlayOpacity, 0.28),
        },
      });
      showToast('ok', 'Fotografía cargada como fondo editable.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No se pudo leer la fotografía.');
    }
  };

  const handleLibraryUpload = async (file: File) => {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const isLogo = file.name.toLowerCase().includes('logo');
      addAssetRecord({
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        category: isLogo ? 'logo' : 'recurso',
        src: dataUrl,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        origin: uploadLicense === 'ia_generado' ? 'Generado por IA' : 'Subido manualmente',
        licenseStatus: uploadLicense,
        tags: [],
        projectId: activeProject?.id,
        createdAt: new Date().toISOString(),
      });
      showToast('ok', `Archivo "${file.name}" guardado en la Biblioteca.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No se pudo subir el recurso.');
    }
  };

  const handleInsertAssetIntoCanvas = (asset: StudioAsset) => {
    if (!activeProject) return;
    const newId = `img_${Date.now()}`;
    updateActiveProject({
      ...activeProject,
      layers: [
        ...activeProject.layers,
        {
          id: newId,
          name: asset.name.slice(0, 28),
          type: 'image',
          role: asset.category === 'logo' ? 'custom' : 'product',
          x: asset.category === 'logo' ? 8 : 20,
          y: asset.category === 'logo' ? 6 : 28,
          width: asset.category === 'logo' ? 22 : 58,
          height: asset.category === 'logo' ? 12 : 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          src: asset.src,
          fit: 'contain',
          alt: asset.name,
          animationIn: 'fade',
          animDelaySec: 0.2,
          animDurationSec: 0.5,
        },
      ],
    });
    setSelectedLayerId(newId);
    setArea('editor');
    showToast('ok', `"${asset.name}" insertado en el editor.`);
  };

  const handleDeleteAsset = (id: string) => {
    const next = assets.filter((a) => a.id !== id);
    setAssets(next);
    const ok = saveStudioAssets(orgId, next);
    setSaveState(ok ? 'saved' : 'error');
  };

  const handleSaveBrandKit = (nextKit: StudioBrandKit) => {
    const stamped = { ...nextKit, updatedAt: new Date().toISOString() };
    setBrandKit(stamped);
    const ok = saveStudioBrandKit(orgId, stamped);
    setSaveState(ok ? 'saved' : 'error');
    if (!ok) {
      showToast('err', 'No se pudo guardar el Brand Kit por falta de espacio en el navegador.');
    }
  };

  const handleApplyBrandKitToProject = () => {
    if (!activeProject) return;
    const updatedLayers = activeProject.layers.map((l) => {
      if (l.locked) return l;
      if (l.type === 'text') {
        if (l.role === 'headline') return { ...l, fontFamily: brandKit.displayFont, color: brandKit.textColor };
        if (l.role === 'eyebrow') return { ...l, fontFamily: brandKit.bodyFont, color: brandKit.accentColor };
        if (l.role === 'cta') return { ...l, fontFamily: brandKit.displayFont };
        return { ...l, fontFamily: brandKit.bodyFont, color: brandKit.textColor };
      }
      if (l.type === 'shape' && l.role === 'cta') {
        return { ...l, fill: brandKit.primaryColor };
      }
      return l;
    });

    updateActiveProject({
      ...activeProject,
      brandKitId: brandKit.id,
      background:
        activeProject.background.type === 'image'
          ? activeProject.background
          : { ...activeProject.background, color: brandKit.bgColor, colorEnd: brandKit.secondaryColor },
      layers: updatedLayers,
    });
    showToast('ok', `Identidad de "${brandKit.brandName}" aplicada al proyecto.`);
    setArea('editor');
  };

  const handleCopyOrQa = async (task: 'copy' | 'qa') => {
    if (!activeProject) return;
    if (!user) {
      await onSignIn();
      return;
    }
    setCopyError(null);
    if (task === 'copy') setCopyLoading(true);
    else setQaLoading(true);
    try {
      const token = await user.getIdToken();
      const briefText = activeOpportunity
        ? `${activeOpportunity.title} · Rubro: ${activeOpportunity.sectorId} · Condiciones: ${activeOpportunity.commercialConditions || ''} · Resumen: ${activeOpportunity.documentationSummary || ''}`
        : `${activeProject.title} · Sector: ${activeProject.sectorName}`;
      const currentTexts = activeProject.layers
        .filter((l) => l.type === 'text' && l.visible && l.text)
        .map((l) => `[${l.role}] ${l.text}`)
        .join('\n');

      const res = await fetch('/api/creative-studio/copy-and-qa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          task,
          tone: copyTone,
          platform: copyPlatform,
          briefText,
          currentTexts,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          throw new Error(`Respuesta inesperada del servidor (${res.status}).`);
        }
      }
      if (!res.ok) {
        throw new Error(String(data.error || 'No se pudo completar la consulta.'));
      }

      if (task === 'qa') {
        setAiQa({
          summary: String(data.summary || ''),
          score: Number(data.score) || 0,
          issues: Array.isArray(data.issues) ? (data.issues as AiQaResponse['issues']) : [],
        });
      } else {
        const variants = (data.variants || []) as CopyVariantResponse[];
        if (variants.length > 0) {
          const newDrafts = variants.map((v, idx) => ({
            id: `cp_${Date.now()}_${idx}`,
            tone: `${copyTone} · ${v.label}`,
            headline: v.headline,
            primaryCopy: v.primaryCopy,
            ctaLabel: v.ctaLabel,
            videoScript: v.videoScript,
          }));
          updateActiveProject({
            ...activeProject,
            copyDrafts: [...newDrafts, ...activeProject.copyDrafts],
          });
          showToast('ok', `${variants.length} variantes de copy generadas.`);
        }
      }
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Error al procesar con el motor de redacción.');
    } finally {
      setCopyLoading(false);
      setQaLoading(false);
    }
  };

  const handleApplyCopyToCanvas = (draft: StudioProject['copyDrafts'][number]) => {
    if (!activeProject) return;
    const nextLayers = activeProject.layers.map((l) => {
      if (l.locked) return l;
      if (l.type === 'text' && l.role === 'headline') return { ...l, text: draft.headline };
      if (l.type === 'text' && l.role === 'body') return { ...l, text: draft.primaryCopy.slice(0, 120) };
      if (l.type === 'text' && l.role === 'cta') return { ...l, text: draft.ctaLabel };
      return l;
    });
    updateActiveProject({ ...activeProject, layers: nextLayers });
    setArea('editor');
    showToast('ok', 'Textos aplicados directamente en el lienzo.');
  };

  const loadImageCacheForProject = async (proj: StudioProject): Promise<Map<string, HTMLImageElement>> => {
    const cache = new Map<string, HTMLImageElement>();
    const srcs = [proj.background.imageSrc, ...proj.layers.filter((l) => l.src).map((l) => l.src!)].filter(Boolean) as string[];
    await Promise.all(
      srcs.map(
        (src) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              cache.set(src, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = src;
          }),
      ),
    );
    return cache;
  };

  const handleExportRaster = async (format: 'png' | 'jpg', scale: 1 | 2 = 1) => {
    if (!activeProject) return;
    setExporting(`${format}_${scale}`);
    try {
      const cache = await loadImageCacheForProject(activeProject);
      const baseCanvas = document.createElement('canvas');
      renderProjectToCanvas({ canvas: baseCanvas, project: activeProject, imageCache: cache });

      let outCanvas = baseCanvas;
      if (scale === 2) {
        outCanvas = document.createElement('canvas');
        outCanvas.width = baseCanvas.width * 2;
        outCanvas.height = baseCanvas.height * 2;
        const ctx = outCanvas.getContext('2d');
        if (ctx) {
          ctx.scale(2, 2);
          ctx.drawImage(baseCanvas, 0, 0);
        }
      }

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), mime, format === 'jpg' ? 0.92 : undefined),
      );
      if (!blob) throw new Error('No se pudo generar la imagen.');
      const slug = sanitizeFileSlug(activeProject.title);
      downloadBlob(blob, `${slug}-${activeProject.formatId.replace(':', 'x')}${scale === 2 ? '-2x' : ''}.${format}`);
      updateActiveProject({ ...activeProject, lastExportAt: new Date().toISOString() }, undefined, true);
      showToast('ok', `Archivo ${format.toUpperCase()} (${scale}x) descargado.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error al exportar.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportSvg = () => {
    if (!activeProject) return;
    const svg = exportProjectToSvg(activeProject);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFileSlug(activeProject.title)}-${activeProject.formatId.replace(':', 'x')}.svg`);
    updateActiveProject({ ...activeProject, lastExportAt: new Date().toISOString() }, undefined, true);
    showToast('ok', 'Archivo SVG vectorial descargado.');
  };

  const handleExportJson = () => {
    if (!activeProject) return;
    const blob = new Blob([JSON.stringify(activeProject, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${sanitizeFileSlug(activeProject.title)}-proyecto.json`);
    showToast('ok', 'Respaldo editable JSON descargado.');
  };

  const handleSendToCampaigns = async () => {
    if (!activeProject) return;
    if (!user) {
      await onSignIn();
      return;
    }
    setSendingCampaign(true);
    try {
      const headlineLayer = activeProject.layers.find((l) => l.role === 'headline' && l.text)?.text;
      const bodyLayer = activeProject.layers.find((l) => l.role === 'body' && l.text)?.text;
      const firstDraft = activeProject.copyDrafts[0];
      const secondDraft = activeProject.copyDrafts[1];
      const script =
        firstDraft?.videoScript ||
        activeProject.scenes.map((s, i) => `${i + 1}. (${s.durationSec}s) ${s.onScreenText} — Locución: ${s.voiceoverText}`).join('\n');
      const hasErrors = qaIssues.some((i) => i.severity === 'error');

      const id = await onCreateCreative({
        title: activeProject.title,
        format: mapFormatToAdCreativeFormat(activeProject.formatId),
        sectorName: activeProject.sectorName || 'General',
        headline: firstDraft?.headline || headlineLayer || activeProject.title,
        primaryCopy: firstDraft?.primaryCopy || bodyLayer || activeProject.title,
        variantBCopy: secondDraft?.primaryCopy || '',
        videoScript: script,
        landingHeadline: firstDraft?.headline || headlineLayer || activeProject.title,
        policyCheckStatus: hasErrors ? 'observaciones' : 'conforme',
        policyNotes: hasErrors
          ? qaIssues.filter((i) => i.severity === 'error').map((i) => i.message).join(' | ')
          : 'Revisado por control de calidad automático de GELOB Creative Studio.',
      });
      if (id) {
        updateActiveProject({ ...activeProject, approvalStatus: 'en_revision' }, undefined, true);
        showToast('ok', 'Creatividad enviada al módulo de Campañas y Aprobaciones.');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'No se pudo enviar a campañas.');
    } finally {
      setSendingCampaign(false);
    }
  };

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return assets.filter((a) => {
      if (assetCategoryFilter !== 'todas' && a.category !== assetCategoryFilter) return false;
      if (q && !`${a.name} ${a.origin} ${a.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assets, assetSearch, assetCategoryFilter]);

  const filteredTemplates = useMemo(() => {
    if (templateCategory === 'todas') return STUDIO_TEMPLATES;
    return STUDIO_TEMPLATES.filter((t) => t.category === templateCategory);
  }, [templateCategory]);

  // Embedded classic AdStudioView (preserves 100% of existing landing pages, franchise dossiers & A/B experiments)
  if (showClassicSuite) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Suite Clásica: Landings, Dossiers de Franquicia y Laboratorio A/B
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Todas tus herramientas previas siguen intactas y conectadas a tus datos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowClassicSuite(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Volver a Creative Studio
          </button>
        </div>
        <AdStudioView
          user={props.user}
          authReady={props.authReady}
          onSignIn={props.onSignIn}
          profileMode={props.profileMode}
          activeOrg={props.activeOrg}
          canEdit={props.canEdit}
          goalDraft={props.goalDraft}
          sectorConfigs={props.sectorConfigs}
          opportunities={props.opportunities}
          smartForms={props.smartForms}
          adCreatives={props.adCreatives}
          franchiseDossiers={props.franchiseDossiers}
          landingPages={props.landingPages}
          abExperiments={props.abExperiments}
          onSaveAbExperiment={props.onSaveAbExperiment}
          onCreateCreative={props.onCreateCreative}
          onUpdateCreativeApproval={props.onUpdateCreativeApproval}
          onCreateFranchiseDossier={props.onCreateFranchiseDossier}
          onDeployFranchiseCampaign={props.onDeployFranchiseCampaign}
          onSaveSectorConfig={props.onSaveSectorConfig}
          onSaveLandingPage={props.onSaveLandingPage}
          onAddQueueItems={props.onAddQueueItems}
          onNavigateSection={props.onNavigateSection}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <header className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                GELOB Creative Studio
              </h1>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {saveState === 'saving'
                  ? 'Guardando…'
                  : saveState === 'error'
                  ? 'Error al guardar'
                  : 'Guardado automático'}
              </span>
            </div>
            {activeProject && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={activeProject.title}
                  onChange={(e) => updateActiveProject({ ...activeProject, title: e.target.value }, undefined, true)}
                  aria-label="Nombre del proyecto creativo"
                  className="min-w-[200px] max-w-sm rounded-lg border border-transparent bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:bg-[#131e36] dark:text-slate-100"
                />
                <select
                  value={activeProject.linkedOpportunityId || ''}
                  onChange={(e) =>
                    updateActiveProject({
                      ...activeProject,
                      linkedOpportunityId: e.target.value || undefined,
                      sectorName:
                        opportunities.find((o) => o.id === e.target.value)?.sectorId || activeProject.sectorName,
                    })
                  }
                  aria-label="Oportunidad vinculada"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-[#273859] dark:bg-[#0e1629] dark:text-slate-200"
                >
                  <option value="">Sin producto vinculado</option>
                  {opportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 3-mode switcher */}
            <div
              role="tablist"
              aria-label="Modalidad del estudio"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-[#273859] dark:bg-[#131e36]"
            >
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  onClick={() => {
                    setMode(m.id);
                    if (m.id === 'asistente' || m.id === 'diseno_asistido') setAssistantOpen(true);
                  }}
                  title={m.hint}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    mode === m.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#0e1629] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Deshacer"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35 dark:border-[#273859] dark:text-slate-300 dark:hover:bg-[#131e36]"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Rehacer"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35 dark:border-[#273859] dark:text-slate-300 dark:hover:bg-[#131e36]"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowClassicSuite(true)}
              className="whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
            >
              Landings / Dossiers / A/B
            </button>
          </div>
        </div>

        {/* Hairline Area Navigation */}
        <nav
          aria-label="Áreas de Creative Studio"
          className="mt-3 flex gap-1 overflow-x-auto border-t border-slate-100 pt-2.5 dark:border-[#1e2d4a]"
        >
          {AREA_TABS.map((t) => {
            const Icon = t.icon;
            const active = area === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setArea(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#131e36] dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium ${
            feedbackBanner.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {feedbackBanner.kind === 'ok' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {feedbackBanner.text}
          </span>
          <button type="button" onClick={() => setFeedbackBanner(null)} className="text-[11px] opacity-75 hover:opacity-100">
            Cerrar
          </button>
        </div>
      )}

      {/* AREA: INICIO */}
      {area === 'inicio' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: 'Crear pieza publicitaria',
                desc: 'Abrí el editor interactivo con capas, formatos y zonas seguras.',
                icon: Layers,
                action: () => handleCreateProject({ projectType: 'publicidad', formatId: '1:1', openArea: 'editor' }),
              },
              {
                title: 'Crear imágenes y video gratis',
                desc: 'Ilustraciones vectoriales IA, fondos instantáneos, banco libre y video animado sin pagar API.',
                icon: Wand2,
                action: () => setArea('crear_gratis'),
              },
              {
                title: 'Diseñar con Asistente IA',
                desc: 'Describí la idea y dejá que el director ejecute cambios en el lienzo.',
                icon: Sparkles,
                action: () => {
                  setMode('asistente');
                  setAssistantOpen(true);
                  setArea('editor');
                },
              },
              {
                title: 'Crear video y motion',
                desc: 'Armá escenas con transiciones, guion de locución y exportación WebM real.',
                icon: Film,
                action: () => setArea('video'),
              },
              {
                title: 'Editar fotografía',
                desc: 'Retoque no destructivo con presets y comparador Antes / Después.',
                icon: Camera,
                action: () => setArea('fotografia'),
              },
              {
                title: 'Usar una plantilla',
                desc: 'Elegí estructuras optimizadas para franquicias, gastronomía, moda o display.',
                icon: LayoutTemplate,
                action: () => setArea('plantillas'),
              },
              {
                title: 'Configurar Brand Kit',
                desc: 'Centralizá colores, tipografías, logo y tono de voz de tu marca.',
                icon: Palette,
                action: () => setArea('brand_kit'),
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.action}
                  className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-400 dark:border-[#1e2d4a] dark:bg-[#0e1629] dark:hover:border-blue-500"
                >
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-800 transition group-hover:bg-blue-600 group-hover:text-white dark:bg-[#131e36] dark:text-slate-100">
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{card.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{card.desc}</p>
                </button>
              );
            })}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Proyectos recientes ({projects.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Retomá cualquier pieza sin perder capas, versiones ni guiones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCreateProject({ openArea: 'editor' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo proyecto
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {projects
                .slice()
                .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt))
                .map((proj) => {
                  const isCurrent = proj.id === activeProject?.id;
                  const spec = CANVAS_FORMATS[proj.formatId];
                  return (
                    <div
                      key={proj.id}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                        isCurrent
                          ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
                          : 'border-slate-200 bg-slate-50/50 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(proj.id);
                              setSelectedLayerId(null);
                              setArea('editor');
                            }}
                            className="text-left text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                          >
                            {proj.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(proj.id)}
                            aria-label="Marcar favorito"
                            className="text-slate-400 transition hover:text-amber-500"
                          >
                            <Star className={`h-4 w-4 ${proj.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {spec.label} · {proj.layers.length} capas · {proj.scenes.length} escenas
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 dark:border-[#1e2d4a]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(proj.id);
                            setSelectedLayerId(null);
                            setArea('editor');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Abrir <ArrowRight className="h-3 w-3" />
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicateProject(proj)}
                            title="Duplicar"
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-[#131e36]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProject(proj.id)}
                            title="Eliminar"
                            className="rounded p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {/* AREA: EDITOR GRÁFICO */}
      {area === 'editor' && activeProject && (
        <div className="space-y-3">
          {mode === 'profesional' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAssistantOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:bg-[#0e1629] dark:text-slate-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                {assistantOpen ? 'Ocultar director IA' : 'Mostrar director IA'}
              </button>
            </div>
          )}
          <div className={`grid grid-cols-1 gap-4 ${assistantOpen ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
            <StudioCanvasEditor
              project={activeProject}
              mode={mode}
              selectedLayerId={selectedLayerId}
              onSelectLayer={setSelectedLayerId}
              onChangeProject={updateActiveProject}
              onUploadImageToCanvas={handleUploadImageToCanvas}
            />
            {assistantOpen && (
              <StudioAssistantPanel
                user={user}
                onSignIn={onSignIn}
                project={activeProject}
                mode={mode}
                brandKit={brandKit}
                activeOpportunity={activeOpportunity}
                onChangeProject={(next) => updateActiveProject(next)}
                onSwitchToVideo={() => setArea('video')}
              />
            )}
          </div>
        </div>
      )}

      {/* AREA: FOTOGRAFÍA */}
      {area === 'fotografia' && activeProject && (
        <StudioPhotoPanel
          project={activeProject}
          onChangeProject={updateActiveProject}
          onUploadPhotoAsBackground={handleUploadPhotoAsBackground}
        />
      )}

      {/* AREA: CREAR GRATIS (SVG IA, Procedural, Banco Libre, Video desde idea) */}
      {area === 'crear_gratis' && activeProject && (
        <StudioFreeContentPanel
          user={user}
          onSignIn={onSignIn}
          project={activeProject}
          brandKit={brandKit}
          activeOpportunity={activeOpportunity}
          onUseAsBackground={(dataUrl, label, origin) => {
            addAssetRecord({
              id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: label.slice(0, 60),
              category: 'fondo',
              src: dataUrl,
              mimeType: dataUrl.startsWith('data:image/svg+xml') ? 'image/svg+xml' : 'image/jpeg',
              sizeBytes: dataUrl.length,
              origin,
              licenseStatus: origin.toLowerCase().includes('ia') ? 'ia_generado' : 'propio_usuario',
              tags: ['gratis'],
              projectId: activeProject.id,
              createdAt: new Date().toISOString(),
            });
            updateActiveProject({
              ...activeProject,
              background: {
                ...activeProject.background,
                type: 'image',
                imageSrc: dataUrl,
                overlayOpacity: dataUrl.startsWith('data:image/svg+xml') ? 0.08 : 0.28,
              },
            });
            setArea('editor');
            showToast('ok', `"${label}" aplicado como fondo en el editor.`);
          }}
          onInsertAsLayer={(dataUrl, label, origin) => {
            addAssetRecord({
              id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: label.slice(0, 60),
              category: 'recurso',
              src: dataUrl,
              mimeType: dataUrl.startsWith('data:image/svg+xml') ? 'image/svg+xml' : 'image/jpeg',
              sizeBytes: dataUrl.length,
              origin,
              licenseStatus: origin.toLowerCase().includes('ia') ? 'ia_generado' : 'propio_usuario',
              tags: ['gratis'],
              projectId: activeProject.id,
              createdAt: new Date().toISOString(),
            });
            const newId = `img_${Date.now()}`;
            updateActiveProject({
              ...activeProject,
              layers: [
                ...activeProject.layers,
                {
                  id: newId,
                  name: label.slice(0, 28),
                  type: 'image',
                  role: 'product',
                  x: 18,
                  y: 26,
                  width: 64,
                  height: 40,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  blendMode: 'source-over',
                  src: dataUrl,
                  fit: 'contain',
                  alt: label,
                  animationIn: 'fade',
                  animDelaySec: 0.2,
                  animDurationSec: 0.5,
                },
              ],
            });
            setSelectedLayerId(newId);
            setArea('editor');
            showToast('ok', `"${label}" insertado como capa editable.`);
          }}
          onSaveToLibrary={(asset) => {
            addAssetRecord(asset);
            showToast('ok', `"${asset.name}" guardado en la Biblioteca.`);
          }}
          onApplyScenesToVideo={(scenes, audioMood) => {
            setDefaultAudioMood(audioMood);
            updateActiveProject({ ...activeProject, scenes });
            setArea('video');
            showToast('ok', `${scenes.length} escenas creadas gratis. Podés reproducir o exportar WebM.`);
          }}
          onAssignImageToScene={(sceneId, dataUrl) => {
            updateActiveProject({
              ...activeProject,
              scenes: activeProject.scenes.map((s) => (s.id === sceneId ? { ...s, imageSrc: dataUrl } : s)),
            });
            showToast('ok', 'Foto asignada a la escena de video.');
          }}
        />
      )}

      {/* AREA: VIDEO Y MOTION */}
      {area === 'video' && activeProject && (
        <StudioVideoPanel
          project={activeProject}
          onChangeProject={updateActiveProject}
          defaultAudioMood={defaultAudioMood}
          onOpenFreeVideoBuilder={() => setArea('crear_gratis')}
        />
      )}

      {/* AREA: COPY Y QA */}
      {area === 'copy' && activeProject && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Redacción creativa multi-tono
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generá titulares, copys principales, CTAs y guiones basados únicamente en tus datos reales.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Tono
                <select
                  value={copyTone}
                  onChange={(e) => setCopyTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#273859] dark:bg-[#070d1b] dark:text-slate-100"
                >
                  {COPY_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Canal / formato
                <select
                  value={copyPlatform}
                  onChange={(e) => setCopyPlatform(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#273859] dark:bg-[#070d1b] dark:text-slate-100"
                >
                  <option value="Instagram / Meta Ads">Instagram / Meta Ads</option>
                  <option value="Stories y Reels 9:16">Stories y Reels 9:16</option>
                  <option value="Google Search y Display">Google Search y Display</option>
                  <option value="YouTube / Video corto">YouTube / Video corto</option>
                  <option value="WhatsApp comercial">WhatsApp comercial</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={() => handleCopyOrQa('copy')}
              disabled={copyLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {copyLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Generar 3 variantes de copy
            </button>

            {copyError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                {copyError}
              </p>
            )}

            <div className="space-y-3">
              {activeProject.copyDrafts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1e2d4a] dark:text-slate-400">
                  Todavía no hay variantes guardadas para este proyecto.
                </p>
              ) : (
                activeProject.copyDrafts.map((d) => (
                  <div
                    key={d.id}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {d.tone}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApplyCopyToCanvas(d)}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                      >
                        Aplicar al lienzo
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{d.headline}</p>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{d.primaryCopy}</p>
                    <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">CTA: {d.ctaLabel}</p>
                    {d.videoScript && (
                      <p className="rounded-lg border border-slate-200 bg-white p-2 text-[11px] text-slate-600 dark:border-[#1e2d4a] dark:bg-[#0e1629] dark:text-slate-300">
                        Guion: {d.videoScript}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Control de calidad visual y editorial
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Auditoría local instantánea (contraste, zonas seguras, licencias) más revisión de redacción con IA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyOrQa('qa')}
                disabled={qaLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
              >
                {qaLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                Revisión IA de textos
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Auditoría técnica del lienzo ({qaIssues.length} observaciones)
              </p>
              {qaIssues.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <Check className="h-4 w-4 shrink-0" />
                  Sin alertas de contraste, zonas seguras ni derechos de uso en la composición actual.
                </div>
              ) : (
                qaIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`rounded-xl border p-3 text-xs ${
                      issue.severity === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                    }`}
                  >
                    <p className="font-semibold">
                      {issue.category}: {issue.message}
                    </p>
                    <p className="mt-1 opacity-90">{issue.suggestion}</p>
                  </div>
                ))
              )}
            </div>

            {aiQa && (
              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-[#1e2d4a]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Diagnóstico de redacción y políticas
                  </p>
                  <span className="text-xs font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    Puntaje: {Math.round(aiQa.score)}/100
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{aiQa.summary}</p>
                {aiQa.issues.map((it, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-[#1e2d4a] dark:bg-[#070d1b]/40">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{it.message}</p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">{it.suggestion}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* AREA: BRAND KIT */}
      {area === 'brand_kit' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Brand Kit — Identidad visual reutilizable
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Guardá paleta, tipografías, logo y tono editorial para aplicar en un clic a cualquier proyecto.
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyBrandKitToProject}
              disabled={!activeProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Palette className="h-3.5 w-3.5" />
              Aplicar identidad al proyecto
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Nombre de la marca
                <input
                  type="text"
                  value={brandKit.brandName}
                  onChange={(e) => handleSaveBrandKit({ ...brandKit, brandName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(
                  [
                    ['primaryColor', 'Primario'],
                    ['secondaryColor', 'Secundario'],
                    ['accentColor', 'Acento'],
                    ['bgColor', 'Fondo base'],
                    ['textColor', 'Texto principal'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {label}
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-[#273859] dark:bg-[#070d1b]">
                      <input
                        type="color"
                        value={brandKit[key]}
                        onChange={(e) => handleSaveBrandKit({ ...brandKit, [key]: e.target.value })}
                        className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
                      />
                      <span className="font-mono text-[11px] uppercase text-slate-600 dark:text-slate-300">
                        {brandKit[key]}
                      </span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tipografía de titulares
                  <select
                    value={brandKit.displayFont}
                    onChange={(e) => handleSaveBrandKit({ ...brandKit, displayFont: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tipografía de cuerpo
                  <select
                    value={brandKit.bodyFont}
                    onChange={(e) => handleSaveBrandKit({ ...brandKit, bodyFont: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Logotipo principal</p>
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-[#273859] dark:bg-[#070d1b]/50">
                  {brandKit.logoSrc ? (
                    <img src={brandKit.logoSrc} alt="Logotipo de marca" className="h-12 w-auto rounded object-contain" />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-200 text-slate-500 dark:bg-[#131e36]">
                      <ImageIcon className="h-5 w-5" />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await readFileAsDataUrl(file);
                          handleSaveBrandKit({ ...brandKit, logoSrc: dataUrl });
                          showToast('ok', 'Logotipo guardado en el Brand Kit.');
                        } catch (err) {
                          showToast('err', err instanceof Error ? err.message : 'No se pudo cargar el logo.');
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#273859] dark:bg-[#0e1629] dark:text-slate-200"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Subir logo
                    </button>
                    {brandKit.logoSrc && (
                      <button
                        type="button"
                        onClick={() => handleSaveBrandKit({ ...brandKit, logoSrc: undefined })}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:border-[#273859]"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Tono de comunicación
                <input
                  type="text"
                  value={brandKit.voiceTone}
                  onChange={(e) => handleSaveBrandKit({ ...brandKit, voiceTone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                Lineamientos aprobados / notas de marca
                <textarea
                  rows={3}
                  value={brandKit.approvedNotes}
                  onChange={(e) => handleSaveBrandKit({ ...brandKit, approvedNotes: e.target.value })}
                  placeholder="Ej: Evitar promesas de retorno garantizado, usar siempre fotografía real."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
                />
              </label>
            </div>
          </div>
        </section>
      )}

      {/* AREA: BIBLIOTECA */}
      {area === 'biblioteca' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Biblioteca de recursos ({assets.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Controlá origen y estado de licencia de cada imagen antes de publicitar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={uploadLicense}
                onChange={(e) => setUploadLicense(e.target.value as AssetLicenseStatus)}
                aria-label="Estado de licencia al subir"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                <option value="propio_usuario">Licencia: Propio del usuario</option>
                <option value="ia_generado">Licencia: Generado por IA</option>
                <option value="por_verificar">Licencia: Por verificar</option>
              </select>
              <input
                ref={assetInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleLibraryUpload(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => assetInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Subir archivo
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Buscar por nombre u origen..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500 dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              />
            </div>
            <select
              value={assetCategoryFilter}
              onChange={(e) => setAssetCategoryFilter(e.target.value as 'todas' | StudioAsset['category'])}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
            >
              <option value="todas">Todas las categorías</option>
              <option value="foto_producto">Foto de producto</option>
              <option value="logo">Logo</option>
              <option value="fondo">Fondo</option>
              <option value="recurso">Recurso</option>
            </select>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-[#1e2d4a] dark:text-slate-400">
              No hay recursos en esta vista. Subí tus fotografías de producto, fondos o logotipos reales.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {filteredAssets.map((a) => (
                <div
                  key={a.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40"
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-200 dark:bg-[#131e36]">
                    <img src={a.src} alt={a.name} className="h-full w-full object-contain" />
                  </div>
                  <div className="space-y-1.5 p-3">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{a.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {LICENSE_LABELS[a.licenseStatus]}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleInsertAssetIntoCanvas(a)}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                      >
                        Insertar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(a.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        aria-label={`Eliminar ${a.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* AREA: PLANTILLAS */}
      {area === 'plantillas' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Plantillas inteligentes por rubro y formato
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cada plantilla se adapta automáticamente al título y resumen de tu oportunidad activa.
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {TEMPLATE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setTemplateCategory(c.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  templateCategory === c.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#131e36] dark:text-slate-300'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((tpl) => {
              const spec = CANVAS_FORMATS[tpl.formatId];
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40"
                >
                  <div
                    className="flex h-36 flex-col justify-between p-4 text-white"
                    style={{
                      background:
                        tpl.background.type === 'gradient'
                          ? `linear-gradient(${tpl.background.gradientAngle}deg, ${tpl.background.color}, ${tpl.background.colorEnd})`
                          : tpl.background.color,
                    }}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                      {spec.label}
                    </span>
                    <p
                      className={`line-clamp-2 text-base font-bold ${
                        tpl.background.color === '#f8fafc' ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {tpl.layers.find((l) => l.role === 'headline')?.text || tpl.name}
                    </p>
                  </div>
                  <div className="space-y-2 p-3.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{tpl.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{tpl.description}</p>
                    <button
                      type="button"
                      onClick={() =>
                        handleCreateProject({
                          template: tpl,
                          opportunity: activeOpportunity || opportunities[0] || null,
                          openArea: 'editor',
                        })
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Crear proyecto desde plantilla
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* AREA: EXPORTAR Y CAMPAÑAS */}
      {area === 'exportacion' && activeProject && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Exportación profesional real
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Descargá la pieza actual en {CANVAS_FORMATS[activeProject.formatId].width}×
                {CANVAS_FORMATS[activeProject.formatId].height} px o en formato vectorial editable.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleExportRaster('png', 1)}
                disabled={Boolean(exporting)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-900 hover:border-blue-400 hover:bg-white disabled:opacity-50 dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                {exporting === 'png_1' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                PNG estándar (1x)
              </button>
              <button
                type="button"
                onClick={() => handleExportRaster('png', 2)}
                disabled={Boolean(exporting)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-900 hover:border-blue-400 hover:bg-white disabled:opacity-50 dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                {exporting === 'png_2' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                PNG alta resolución (2x)
              </button>
              <button
                type="button"
                onClick={() => handleExportRaster('jpg', 1)}
                disabled={Boolean(exporting)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-900 hover:border-blue-400 hover:bg-white disabled:opacity-50 dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                {exporting === 'jpg_1' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                JPG optimizado (92%)
              </button>
              <button
                type="button"
                onClick={handleExportSvg}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-900 hover:border-blue-400 hover:bg-white dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                <FileCode2 className="h-4 w-4" />
                SVG vectorial
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportJson}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
            >
              <FileJson className="h-4 w-4" />
              Descargar respaldo editable (JSON)
            </button>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40 dark:text-slate-300">
              Para exportar video animado en WebM con transiciones y escenas, abrí la pestaña{' '}
              <button
                type="button"
                onClick={() => setArea('video')}
                className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                Video y motion
              </button>
              .
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Publicar en Campañas de GELOB
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Envía esta pieza, sus copys y guion directamente al registro de creatividades para aprobación y uso en Meta/Google Ads.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSendToCampaigns}
              disabled={sendingCampaign}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {sendingCampaign ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar a Campañas / Creatividades
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('mis-campanas')}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
            >
              <Archive className="h-3.5 w-3.5" />
              Ir a Mis campañas
            </button>

            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-[#1e2d4a]">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Disponibilidad real de motores IA
              </p>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs dark:divide-[#1e2d4a] dark:border-[#1e2d4a]">
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-slate-700 dark:text-slate-300">Director Creativo, Copy y QA</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Activo (gratis)</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-slate-700 dark:text-slate-300">Ilustraciones vectoriales IA (SVG) y fondos</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Activo (gratis)</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-slate-700 dark:text-slate-300">Banco libre (Wikimedia · Pexels/Unsplash opcional)</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Activo (gratis)</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-slate-700 dark:text-slate-300">Video animado WebM con escenas y música</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Activo (gratis)</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-slate-700 dark:text-slate-300">Fotos/video neuronal fotorrealista de Google</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">Opcional (clave paga)</span>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Podés crear piezas, ilustraciones, fondos, fotos libres y videos WebM con audio 100% gratis. Solo el motor fotorrealista neuronal de Google requiere clave paga.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

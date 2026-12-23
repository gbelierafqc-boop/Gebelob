import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Download,
  ExternalLink,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  StudioAsset,
  StudioBrandKit,
  StudioProject,
  VideoScene,
} from '../../types/creativeStudio';
import { OpportunityRecord } from '../../types/gelob';
import { CANVAS_FORMATS } from '../../utils/creativeStudioEngine';
import {
  FREE_AUDIO_MOODS,
  FreeAudioMood,
  generateProceduralGraphicSvg,
  ProceduralStyle,
  renderSvgDataUrlToPngBlob,
  sanitizeSvgForClient,
  svgToDataUrl,
} from '../../utils/freeMediaTools';

type FreeToolTab = 'svg_ia' | 'procedural' | 'banco' | 'video_ia';

interface StockMediaItem {
  id: string;
  source: 'wikimedia' | 'pexels' | 'unsplash';
  type: 'image' | 'video';
  title: string;
  thumbUrl: string;
  fullUrl: string;
  author: string;
  license: string;
  pageUrl: string;
  width?: number;
  height?: number;
}

interface StudioFreeContentPanelProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  project: StudioProject;
  brandKit: StudioBrandKit;
  activeOpportunity: OpportunityRecord | null;
  onUseAsBackground: (dataUrl: string, label: string, origin: string) => void;
  onInsertAsLayer: (dataUrl: string, label: string, origin: string) => void;
  onSaveToLibrary: (asset: StudioAsset) => void;
  onApplyScenesToVideo: (scenes: VideoScene[], audioMood: FreeAudioMood) => void;
  onAssignImageToScene: (sceneId: string, dataUrl: string) => void;
}

const SVG_STYLES: Array<{ id: string; label: string }> = [
  { id: 'editorial', label: 'Editorial moderno' },
  { id: 'minimal', label: 'Minimalista limpio' },
  { id: 'geometric', label: 'Geométrico abstracto' },
  { id: 'degradado_organico', label: 'Ondas y luz orgánica' },
  { id: 'tecnologico', label: 'Tecnológico sutil' },
  { id: 'producto', label: 'Escenario para producto' },
];

const PROCEDURAL_STYLES: Array<{ id: ProceduralStyle; label: string; desc: string }> = [
  { id: 'mesh', label: 'Degradado Mesh', desc: 'Atmósfera suave multicolor' },
  { id: 'ondas', label: 'Ondas editoriales', desc: 'Capas fluidas modernas' },
  { id: 'grilla', label: 'Grilla arquitectónica', desc: 'Líneas y halo central' },
  { id: 'luz_focal', label: 'Luz focal', desc: 'Resalta un producto al centro' },
  { id: 'geometrico', label: 'Composición geométrica', desc: 'Formas limpias de alto contraste' },
];

const EXTERNAL_FREE_TOOLS = [
  { name: 'Pexels', desc: 'Fotos y videos HD libres de derechos', url: 'https://www.pexels.com/es-es/' },
  { name: 'Unsplash', desc: 'Fotografía editorial de alta calidad', url: 'https://unsplash.com/es' },
  { name: 'Pixabay', desc: 'Fotos, ilustraciones, música y videos', url: 'https://pixabay.com/es/' },
  { name: 'Wikimedia Commons', desc: 'Archivo abierto con licencias libres', url: 'https://commons.wikimedia.org/' },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo convertir la imagen.'));
    reader.readAsDataURL(blob);
  });
}

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { error: res.ok ? 'Respuesta inesperada del servidor.' : `Error del servidor (${res.status}).` };
  }
}

export const StudioFreeContentPanel: React.FC<StudioFreeContentPanelProps> = ({
  user,
  onSignIn,
  project,
  brandKit,
  activeOpportunity,
  onUseAsBackground,
  onInsertAsLayer,
  onSaveToLibrary,
  onApplyScenesToVideo,
  onAssignImageToScene,
}) => {
  const spec = CANVAS_FORMATS[project.formatId];
  const [subTab, setSubTab] = useState<FreeToolTab>('svg_ia');

  // SVG AI Generator state
  const [svgPrompt, setSvgPrompt] = useState(
    activeOpportunity
      ? `Fondo moderno y elegante para promocionar ${activeOpportunity.title}, con espacio libre en el centro para el titular.`
      : 'Fondo abstracto editorial moderno con formas suaves, iluminación sutil y espacio libre para titular.',
  );
  const [svgStyle, setSvgStyle] = useState('editorial');
  const [svgLoading, setSvgLoading] = useState(false);
  const [svgResult, setSvgResult] = useState<{ title: string; description: string; svg: string } | null>(null);
  const [svgError, setSvgError] = useState<string | null>(null);

  // Procedural state
  const [procStyle, setProcStyle] = useState<ProceduralStyle>('mesh');
  const [c1, setC1] = useState(brandKit.primaryColor);
  const [c2, setC2] = useState(brandKit.secondaryColor);
  const [c3, setC3] = useState(brandKit.accentColor);

  // Free Stock Media state
  const [stockQuery, setStockQuery] = useState(activeOpportunity?.subSector || 'modern coffee shop');
  const [stockType, setStockType] = useState<'image' | 'video'>('image');
  const [stockLoading, setStockLoading] = useState(false);
  const [stockItems, setStockItems] = useState<StockMediaItem[]>([]);
  const [stockSources, setStockSources] = useState<{ wikimedia: boolean; pexels: boolean; unsplash: boolean } | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [targetSceneId, setTargetSceneId] = useState<string>(project.scenes[0]?.id || '');

  useEffect(() => {
    setC1(brandKit.primaryColor);
    setC2(brandKit.secondaryColor);
    setC3(brandKit.accentColor);
  }, [brandKit.primaryColor, brandKit.secondaryColor, brandKit.accentColor, brandKit.updatedAt]);

  const effectiveTargetSceneId = project.scenes.some((s) => s.id === targetSceneId)
    ? targetSceneId
    : project.scenes[0]?.id || '';

  // Free Video Storyboard state
  const [videoPrompt, setVideoPrompt] = useState(
    activeOpportunity
      ? `Video corto para presentar ${activeOpportunity.title}, destacar su propuesta y cerrar invitando a consultar.`
      : 'Video corto dinámico de presentación comercial con gancho visual, beneficios y cierre con llamado a la acción.',
  );
  const [videoDuration, setVideoDuration] = useState(12);
  const [videoTone, setVideoTone] = useState(brandKit.voiceTone || 'Profesional y claro');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const svgDataUrl = useMemo(
    () => (svgResult ? svgToDataUrl(svgResult.svg) : ''),
    [svgResult],
  );

  const procSvg = useMemo(
    () =>
      generateProceduralGraphicSvg({
        style: procStyle,
        width: spec.width,
        height: spec.height,
        primaryColor: c1,
        secondaryColor: c2,
        accentColor: c3,
      }),
    [procStyle, spec.width, spec.height, c1, c2, c3],
  );
  const procDataUrl = useMemo(() => svgToDataUrl(procSvg), [procSvg]);

  const handleGenerateSvg = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
    setSvgLoading(true);
    setSvgError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/creative-studio/free-svg-art', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: svgPrompt,
          style: svgStyle,
          width: spec.width,
          height: spec.height,
          primaryColor: c1,
          secondaryColor: c2,
          accentColor: c3,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'No se pudo generar la ilustración.'));
      const clean = sanitizeSvgForClient(String(data.svg || ''));
      if (!clean) throw new Error('El SVG generado no superó la validación.');
      setSvgResult({ title: String(data.title || 'Ilustración IA'), description: String(data.description || ''), svg: clean });
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'Error al generar ilustración.');
    } finally {
      setSvgLoading(false);
    }
  };

  const handleDownloadSvgAndPng = async (svg: string, dataUrl: string, name: string, asPng: boolean) => {
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'gelob-arte';
      if (!asPng) {
        triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${slug}.svg`);
        return;
      }
      const blob = await renderSvgDataUrlToPngBlob(dataUrl, spec.width, spec.height);
      triggerDownload(blob, `${slug}.png`);
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'No se pudo descargar el archivo.');
    }
  };

  const handleStockSearch = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
    setStockLoading(true);
    setStockError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/creative-studio/free-media-search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ query: stockQuery, mediaType: stockType }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'No se pudo buscar en bancos gratuitos.'));
      setStockItems((data.items || []) as StockMediaItem[]);
      setStockSources((data.sourcesAvailable || null) as { wikimedia: boolean; pexels: boolean; unsplash: boolean } | null);
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'Error al buscar recursos.');
    } finally {
      setStockLoading(false);
    }
  };

  const fetchProxiedDataUrl = async (item: StockMediaItem): Promise<string> => {
    if (!user) throw new Error('Iniciá sesión para importar este recurso.');
    const token = await user.getIdToken();
    const res = await fetch(`/api/creative-studio/proxy-media?url=${encodeURIComponent(item.fullUrl)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errData = await readJsonSafe(res);
      throw new Error(String(errData.error || 'No se pudo descargar el archivo desde el servidor.'));
    }
    const blob = await res.blob();
    return blobToDataUrl(blob);
  };

  const handleImportStock = async (
    item: StockMediaItem,
    action: 'bg' | 'layer' | 'library' | 'scene',
  ) => {
    setImportingId(`${item.id}_${action}`);
    setStockError(null);
    try {
      const dataUrl = await fetchProxiedDataUrl(item);
      const originLabel = `${item.source.toUpperCase()} · ${item.author} (${item.license})`;
      if (action === 'bg') onUseAsBackground(dataUrl, item.title, originLabel);
      else if (action === 'layer') onInsertAsLayer(dataUrl, item.title, originLabel);
      else if (action === 'scene') {
        if (effectiveTargetSceneId) onAssignImageToScene(effectiveTargetSceneId, dataUrl);
      } else {
        onSaveToLibrary({
          id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: item.title.slice(0, 60) || 'Recurso gratuito',
          category: 'fondo',
          src: dataUrl,
          mimeType: item.type === 'video' ? 'video/mp4' : 'image/jpeg',
          sizeBytes: dataUrl.length,
          origin: originLabel,
          licenseStatus: 'propio_usuario',
          tags: [item.source, 'gratuito'],
          projectId: project.id,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'No se pudo importar el recurso.');
    } finally {
      setImportingId(null);
    }
  };

  const handleGenerateFreeVideo = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
    setVideoLoading(true);
    setVideoError(null);
    setVideoNotice(null);
    try {
      const token = await user.getIdToken();
      const briefContext = activeOpportunity
        ? `${activeOpportunity.title} · ${activeOpportunity.sectorId} · ${activeOpportunity.commercialConditions || ''} · ${activeOpportunity.documentationSummary || ''}`
        : `${project.title} · ${project.sectorName}`;
      const res = await fetch('/api/creative-studio/free-video-storyboard', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: videoPrompt,
          targetDurationSec: videoDuration,
          tone: videoTone,
          primaryColor: c1,
          secondaryColor: c2,
          briefContext,
        }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'No se pudo armar el guion de video.'));
      const rawScenes = (data.scenes || []) as Array<Record<string, unknown>>;
      if (rawScenes.length === 0) throw new Error('No se devolvieron escenas.');

      const scenes: VideoScene[] = rawScenes.map((s, idx) => ({
        id: `sc_ai_${Date.now()}_${idx}`,
        title: String(s.title || `Escena ${idx + 1}`),
        durationSec: Math.min(10, Math.max(2, Number(s.durationSec) || 3.5)),
        background: {
          type: 'gradient',
          color: /^#[0-9a-fA-F]{3,8}$/.test(String(s.bgColor || '')) ? String(s.bgColor) : c2,
          colorEnd: /^#[0-9a-fA-F]{3,8}$/.test(String(s.bgColorEnd || '')) ? String(s.bgColorEnd) : c1,
          gradientAngle: Number(s.gradientAngle) || 135,
          overlayOpacity: 0.25,
        },
        onScreenText: String(s.onScreenText || 'Mensaje principal'),
        voiceoverText: String(s.voiceoverText || ''),
        visualDirection: String(s.visualDirection || ''),
        cameraMotion: (['static', 'zoom_in', 'zoom_out', 'pan_left', 'pan_right'].includes(String(s.cameraMotion))
          ? s.cameraMotion
          : 'zoom_in') as VideoScene['cameraMotion'],
        transition: (['fade', 'slide', 'cut'].includes(String(s.transition))
          ? s.transition
          : 'fade') as VideoScene['transition'],
      }));

      const rawMood = String(data.audioMood || 'corporate');
      const mood: FreeAudioMood = FREE_AUDIO_MOODS.some((m) => m.id === rawMood)
        ? (rawMood as FreeAudioMood)
        : 'corporate';

      onApplyScenesToVideo(scenes, mood);
      setVideoNotice(`${scenes.length} escenas listas. Se abrió Video y motion para reproducir o exportar WebM.`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Error al generar el video.');
    } finally {
      setVideoLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Generación y recursos 100% gratuitos (sin API paga)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Creá ilustraciones vectoriales con IA, fondos procedurales, buscá fotos libres de derechos y armá videos animados listos para exportar en WebM.
            </p>
          </div>
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 dark:border-[#1e2d4a]">
          {[
            { id: 'svg_ia' as const, label: 'Ilustración IA (SVG)', icon: Sparkles },
            { id: 'procedural' as const, label: 'Fondos instantáneos', icon: Palette },
            { id: 'banco' as const, label: 'Banco gratis (Fotos/Videos)', icon: Search },
            { id: 'video_ia' as const, label: 'Video desde idea', icon: Film },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === t.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#131e36] dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Shared brand palette strip for SVG & Procedural */}
      {(subTab === 'svg_ia' || subTab === 'procedural' || subTab === 'video_ia') && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Paleta activa:</span>
          {(
            [
              ['Primario', c1, setC1],
              ['Secundario', c2, setC2],
              ['Acento', c3, setC3],
            ] as const
          ).map(([label, val, setter]) => (
            <label key={label} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <input
                type="color"
                value={val}
                onChange={(e) => setter(e.target.value)}
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent"
              />
              <span>{label}</span>
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              setC1(brandKit.primaryColor);
              setC2(brandKit.secondaryColor);
              setC3(brandKit.accentColor);
            }}
            className="ml-auto text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Usar colores del Brand Kit
          </button>
        </div>
      )}

      {/* SUBTAB 1: SVG AI GENERATOR */}
      {subTab === 'svg_ia' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Describí la ilustración o fondo vectorial
            </p>
            <textarea
              rows={4}
              value={svgPrompt}
              onChange={(e) => setSvgPrompt(e.target.value)}
              placeholder="Ej: Escenario editorial oscuro con ondas doradas suaves, foco de luz cálida y espacio central para foto de producto."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
            />
            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              Estilo gráfico
              <select
                value={svgStyle}
                onChange={(e) => setSvgStyle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                {SVG_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void handleGenerateSvg()}
              disabled={svgLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {svgLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              {svgLoading ? 'Diseñando ilustración…' : 'Generar ilustración SVG gratis'}
            </button>
            {svgError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                {svgError}
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Usa el modelo de IA ya activo en GELOB sin clave paga. Genera gráficos vectoriales limpios y escalables (SVG/PNG) listos para usar como fondo o capa publicitaria.
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div className="flex aspect-square max-h-[340px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-[#1e2d4a] dark:bg-[#070d1b]">
              {svgDataUrl ? (
                <img src={svgDataUrl} alt={svgResult?.title || 'Arte vectorial generado'} className="h-full w-full object-contain" />
              ) : (
                <p className="px-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  La vista previa de tu ilustración vectorial aparecerá aquí.
                </p>
              )}
            </div>
            {svgResult && (
              <>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{svgResult.title}</p>
                  {svgResult.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{svgResult.description}</p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUseAsBackground(svgDataUrl, svgResult.title, 'Ilustración vectorial IA gratis (GELOB)')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Usar de fondo
                  </button>
                  <button
                    type="button"
                    onClick={() => onInsertAsLayer(svgDataUrl, svgResult.title, 'Ilustración vectorial IA gratis (GELOB)')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Insertar capa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadSvgAndPng(svgResult.svg, svgDataUrl, svgResult.title, true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Bajar PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToLibrary({
                        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        name: svgResult.title,
                        category: 'fondo',
                        src: svgDataUrl,
                        mimeType: 'image/svg+xml',
                        sizeBytes: svgResult.svg.length,
                        origin: 'Ilustración vectorial IA gratis (GELOB)',
                        licenseStatus: 'ia_generado',
                        tags: ['svg', 'gratis', svgStyle],
                        projectId: project.id,
                        createdAt: new Date().toISOString(),
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200 dark:hover:bg-[#131e36]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Guardar
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB 2: PROCEDURAL INSTANT BACKGROUNDS */}
      {subTab === 'procedural' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Elegí un generador gráfico instantáneo (0 espera, sin internet)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PROCEDURAL_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setProcStyle(st.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    procStyle === st.id
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                      : 'border-slate-200 hover:border-slate-300 dark:border-[#1e2d4a]'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{st.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{st.desc}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
            <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-[#1e2d4a]">
              <img src={procDataUrl} alt={`Fondo ${procStyle}`} className="h-full w-full object-cover" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => onUseAsBackground(procDataUrl, `Fondo ${procStyle}`, 'Generador procedural GELOB (gratis)')}
                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Usar de fondo
              </button>
              <button
                type="button"
                onClick={() => onInsertAsLayer(procDataUrl, `Arte ${procStyle}`, 'Generador procedural GELOB (gratis)')}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200"
              >
                Capa
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSvgAndPng(procSvg, procDataUrl, `fondo-${procStyle}`, true)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200"
              >
                PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSvgAndPng(procSvg, procDataUrl, `fondo-${procStyle}`, false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#273859] dark:text-slate-200"
              >
                SVG
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: FREE STOCK MEDIA */}
      {subTab === 'banco' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={stockQuery}
                onChange={(e) => setStockQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleStockSearch();
                }}
                placeholder="Ej: coffee shop, restaurant, real estate, sneakers..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              />
            </div>
            <select
              value={stockType}
              onChange={(e) => setStockType(e.target.value as 'image' | 'video')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
            >
              <option value="image">Fotos</option>
              <option value="video">Videos (Pexels)</option>
            </select>
            <button
              type="button"
              onClick={() => void handleStockSearch()}
              disabled={stockLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {stockLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Buscar
            </button>
          </div>

          {stockSources && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Fuentes activas: Wikimedia Commons (activo, sin clave) · Pexels (
              {stockSources.pexels ? 'activo' : 'opcional con PEXELS_API_KEY gratuita'}) · Unsplash (
              {stockSources.unsplash ? 'activo' : 'opcional con UNSPLASH_ACCESS_KEY gratuita'}).
            </p>
          )}

          {project.scenes.length > 0 && stockItems.length > 0 && stockType === 'image' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Asignar directo a escena de video:</span>
              <select
                value={effectiveTargetSceneId}
                onChange={(e) => setTargetSceneId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-[#273859] dark:bg-[#070d1b]"
              >
                {project.scenes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {stockError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              {stockError}
            </p>
          )}

          {stockItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1e2d4a] dark:text-slate-400">
              {stockLoading
                ? 'Buscando fotografías libres de derechos…'
                : 'Probá buscar términos en inglés o español (ej: "espresso", "bakery", "office interior") para ver fotos reales libres de derechos.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stockItems.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-[#1e2d4a] dark:bg-[#070d1b]/40"
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-200 dark:bg-[#131e36]">
                    <img src={item.thumbUrl} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                  </div>
                  <div className="space-y-2 p-3">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.source.toUpperCase()} · {item.license}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.type === 'image' ? (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(importingId)}
                            onClick={() => void handleImportStock(item, 'bg')}
                            className="rounded-md bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {importingId === `${item.id}_bg` ? 'Cargando…' : 'Fondo'}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(importingId)}
                            onClick={() => void handleImportStock(item, 'layer')}
                            className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                          >
                            Capa
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(importingId)}
                            onClick={() => void handleImportStock(item, 'scene')}
                            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-50 dark:border-[#273859] dark:text-slate-200"
                          >
                            Escena
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(importingId)}
                            onClick={() => void handleImportStock(item, 'library')}
                            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-50 dark:border-[#273859] dark:text-slate-200"
                          >
                            Biblioteca
                          </button>
                        </>
                      ) : (
                        <a
                          href={item.fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                        >
                          Descargar video <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-100 pt-3 dark:border-[#1e2d4a]">
            <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              Portales gratuitos adicionales para bajar material y subirlo a tu Biblioteca
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {EXTERNAL_FREE_TOOLS.map((tool) => (
                <a
                  key={tool.name}
                  href={tool.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs transition hover:border-blue-400 dark:border-[#1e2d4a]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">{tool.name}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{tool.desc}</p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SUBTAB 4: FREE VIDEO FROM IDEA */}
      {subTab === 'video_ia' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d4a] dark:bg-[#0e1629]">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Crear video animado desde una idea (100% gratis)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              La IA arma las escenas, titulares, subtítulos, movimientos de cámara, transiciones y música sintetizada libre de derechos para exportar en WebM.
            </p>
          </div>
          <textarea
            rows={4}
            value={videoPrompt}
            onChange={(e) => setVideoPrompt(e.target.value)}
            placeholder="Describí tu producto, público y objetivo del video..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              Duración aproximada
              <select
                value={videoDuration}
                onChange={(e) => setVideoDuration(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              >
                <option value={9}>Corto (9 segundos · 3 escenas)</option>
                <option value={12}>Estándar Reels/Stories (12 segundos)</option>
                <option value={18}>Explicativo (18 segundos · 5 escenas)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              Tono del mensaje
              <input
                type="text"
                value={videoTone}
                onChange={(e) => setVideoTone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#273859] dark:bg-[#070d1b] dark:text-white"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateFreeVideo()}
            disabled={videoLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {videoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
            {videoLoading ? 'Armando escenas…' : 'Generar video animado y abrir editor'}
          </button>
          {videoError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              {videoError}
            </p>
          )}
          {videoNotice && (
            <p className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <Check className="h-3.5 w-3.5" />
              {videoNotice}
            </p>
          )}
        </section>
      )}
    </div>
  );
};

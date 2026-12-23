import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { PhotoAdjustments, StudioProject, VideoScene } from '../../types/creativeStudio';
import {
  CANVAS_FORMATS,
  DEFAULT_PHOTO_ADJUSTMENTS,
  renderProjectToCanvas,
} from '../../utils/creativeStudioEngine';
import { FREE_AUDIO_MOODS, FreeAudioMood, startFreeAudioBed } from '../../utils/freeMediaTools';

const PHOTO_PRESETS: Array<{ name: string; adj: Partial<PhotoAdjustments> }> = [
  { name: 'Original', adj: DEFAULT_PHOTO_ADJUSTMENTS },
  { name: 'Editorial', adj: { contrast: 115, saturation: 92, brightness: 102, vignette: 20, temperature: -4 } },
  { name: 'Comercial limpio', adj: { brightness: 108, contrast: 110, saturation: 108, exposure: 4, vignette: 0 } },
  { name: 'Cálido gastronómico', adj: { temperature: 18, saturation: 120, contrast: 108, brightness: 104, vignette: 12 } },
  { name: 'Dramático', adj: { contrast: 128, brightness: 92, saturation: 82, vignette: 38, temperature: -8 } },
  { name: 'Blanco y negro', adj: { grayscale: 100, contrast: 122, brightness: 102, vignette: 18 } },
];

export const StudioPhotoPanel: React.FC<{
  project: StudioProject;
  onChangeProject: (next: StudioProject, label?: string) => void;
  onUploadPhotoAsBackground: (file: File) => void;
}> = ({ project, onChangeProject, onUploadPhotoAsBackground }) => {
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [compareSplit, setCompareSplit] = useState(50);
  const [showCompare, setShowCompare] = useState(false);

  const adj = project.photoAdjustments;

  useEffect(() => {
    const cache = new Map<string, HTMLImageElement>();
    const redraw = () => {
      if (afterCanvasRef.current) {
        renderProjectToCanvas({ canvas: afterCanvasRef.current, project, imageCache: cache });
      }
      if (showCompare && beforeCanvasRef.current) {
        renderProjectToCanvas({
          canvas: beforeCanvasRef.current,
          project,
          imageCache: cache,
          overrideAdjustments: DEFAULT_PHOTO_ADJUSTMENTS,
        });
      }
    };
    const srcs = [project.background.imageSrc, ...project.layers.filter((l) => l.src).map((l) => l.src!)].filter(Boolean) as string[];
    if (srcs.length === 0) {
      redraw();
      return;
    }
    let loaded = 0;
    const onDone = () => {
      loaded++;
      if (loaded >= srcs.length) redraw();
    };
    for (const src of srcs) {
      const img = new Image();
      if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = onDone;
      img.onerror = onDone;
      img.src = src;
      cache.set(src, img);
    }
    redraw();
  }, [project, showCompare]);

  const setAdj = (patch: Partial<PhotoAdjustments>) => {
    onChangeProject({
      ...project,
      photoAdjustments: { ...project.photoAdjustments, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-100 dark:bg-[#070d1b] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Subir fotografía como base</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadPhotoAsBackground(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => setShowCompare((s) => !s)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-700 dark:text-slate-200"
          >
            {showCompare ? 'Ocultar Antes / Después' : 'Comparar Antes / Después'}
          </button>
        </div>

        <div className="relative w-full max-w-[520px] mx-auto overflow-hidden rounded-lg">
          <canvas ref={afterCanvasRef} className="w-full h-auto block" />
          {showCompare && (
            <>
              <canvas
                ref={beforeCanvasRef}
                className="w-full h-auto block absolute inset-0 pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-white/95 shadow-sm pointer-events-none"
                style={{ left: `${compareSplit}%` }}
              />
            </>
          )}
        </div>
        {showCompare && (
          <input
            type="range"
            min={5}
            max={95}
            value={compareSplit}
            onChange={(e) => setCompareSplit(Number(e.target.value))}
            aria-label="Comparador antes y después"
            className="w-full max-w-[520px] mx-auto block accent-blue-600"
          />
        )}
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
            Ajustes no destructivos
          </h3>
          <button
            type="button"
            onClick={() => setAdj(DEFAULT_PHOTO_ADJUSTMENTS)}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PHOTO_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setAdj({ ...DEFAULT_PHOTO_ADJUSTMENTS, ...p.adj })}
              className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-[#273859] hover:border-blue-500 text-slate-700 dark:text-slate-200"
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {([
            { key: 'brightness', label: 'Brillo', min: 50, max: 150, suffix: '%' },
            { key: 'exposure', label: 'Exposición', min: -30, max: 30, suffix: '' },
            { key: 'contrast', label: 'Contraste', min: 50, max: 150, suffix: '%' },
            { key: 'saturation', label: 'Saturación', min: 0, max: 200, suffix: '%' },
            { key: 'temperature', label: 'Temperatura (frío/cálido)', min: -40, max: 40, suffix: '' },
            { key: 'blur', label: 'Desenfoque', min: 0, max: 12, suffix: 'px' },
            { key: 'vignette', label: 'Viñeta editorial', min: 0, max: 60, suffix: '%' },
            { key: 'grayscale', label: 'Escala de grises', min: 0, max: 100, suffix: '%' },
            { key: 'sepia', label: 'Tono sepia', min: 0, max: 100, suffix: '%' },
          ] as const).map((ctrl) => (
            <label key={ctrl.key} className="block space-y-1">
              <span className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{ctrl.label}</span>
                <span className="font-mono-tabular">
                  {adj[ctrl.key]}
                  {ctrl.suffix}
                </span>
              </span>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                value={adj[ctrl.key]}
                onChange={(e) => setAdj({ [ctrl.key]: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};

function renderSceneFrame(params: {
  canvas: HTMLCanvasElement;
  project: StudioProject;
  scene: VideoScene | undefined;
  localT: number;
  imageCache: Map<string, HTMLImageElement>;
  snapCanvas?: HTMLCanvasElement | null;
}) {
  const { canvas, project, scene, localT, imageCache, snapCanvas } = params;
  const dur = Math.max(1, scene?.durationSec || 3);
  const progress = Math.min(1, Math.max(0, localT / dur));

  const bg = scene
    ? scene.imageSrc
      ? { ...scene.background, type: 'image' as const, imageSrc: scene.imageSrc, overlayOpacity: Math.max(0.32, scene.background.overlayOpacity) }
      : scene.background
    : project.background;

  renderProjectToCanvas({
    canvas,
    imageCache,
    project: {
      ...project,
      background: bg,
      layers: scene
        ? project.layers.map((l) =>
            l.role === 'headline'
              ? { ...l, text: scene.onScreenText, animationIn: 'slide_up', animDelaySec: 0, animDurationSec: 0.7 }
              : l.role === 'body'
                ? { ...l, text: scene.voiceoverText, animationIn: 'fade', animDelaySec: 0.25, animDurationSec: 0.6 }
                : l,
          )
        : project.layers,
    },
    timeSec: localT,
  });

  // Apply subtle camera motion & scene transitions on top of rendered frame
  if (!scene) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isFadeIn = scene.transition === 'fade' && localT < 0.4;
  const isSlideIn = scene.transition === 'slide' && localT < 0.45;
  const zoomScale =
    scene.cameraMotion === 'zoom_in'
      ? 1 + progress * 0.06
      : scene.cameraMotion === 'zoom_out'
        ? 1.06 - progress * 0.06
        : 1;
  const panX =
    scene.cameraMotion === 'pan_left'
      ? (0.5 - progress) * canvas.width * 0.03
      : scene.cameraMotion === 'pan_right'
        ? (progress - 0.5) * canvas.width * 0.03
        : 0;

  if (zoomScale !== 1 || panX !== 0 || isFadeIn || isSlideIn) {
    const snap = snapCanvas ?? document.createElement('canvas');
    if (snap.width !== canvas.width) snap.width = canvas.width;
    if (snap.height !== canvas.height) snap.height = canvas.height;
    snap.getContext('2d')?.drawImage(canvas, 0, 0);

    ctx.save();
    ctx.fillStyle = scene.background.color || '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (isFadeIn) ctx.globalAlpha = Math.max(0.15, localT / 0.4);
    const slideOffset = isSlideIn ? (1 - localT / 0.45) * canvas.width * 0.2 : 0;
    ctx.translate(canvas.width / 2 + panX + slideOffset, canvas.height / 2);
    ctx.scale(zoomScale, zoomScale);
    ctx.drawImage(snap, -canvas.width / 2, -canvas.height / 2);
    ctx.restore();
  }
}

export const StudioVideoPanel: React.FC<{
  project: StudioProject;
  onChangeProject: (next: StudioProject, label?: string) => void;
  defaultAudioMood?: FreeAudioMood;
  onOpenFreeVideoBuilder?: () => void;
}> = ({ project, onChangeProject, defaultAudioMood = 'corporate', onOpenFreeVideoBuilder }) => {
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [cacheVersion, setCacheVersion] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [audioMood, setAudioMood] = useState<FreeAudioMood>(defaultAudioMood);

  useEffect(() => {
    setAudioMood(defaultAudioMood);
  }, [defaultAudioMood]);

  // Preload project & scene images for crisp playback and WebM export
  useEffect(() => {
    const srcs = [
      project.background.imageSrc,
      ...project.layers.filter((l) => l.src).map((l) => l.src!),
      ...project.scenes.filter((s) => s.imageSrc).map((s) => s.imageSrc!),
    ].filter(Boolean) as string[];

    srcs.forEach((src) => {
      if (imageCacheRef.current.has(src)) return;
      const img = new Image();
      if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCacheRef.current.set(src, img);
        setCacheVersion((v) => v + 1);
      };
      img.onerror = () => {
        imageCacheRef.current.delete(src);
      };
      img.src = src;
    });
  }, [project.background.imageSrc, project.layers, project.scenes]);

  const totalDuration = Math.max(
    1,
    project.scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0),
  );

  // Playback loop
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const startWall = performance.now() - currentTime * 1000;
    const tick = (now: number) => {
      const next = (now - startWall) / 1000;
      if (next >= totalDuration) {
        setCurrentTime(0);
        setPlaying(false);
        return;
      }
      setCurrentTime(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, totalDuration]);

  // Draw current video frame
  useEffect(() => {
    const canvas = videoCanvasRef.current;
    if (!canvas) return;
    let elapsed = 0;
    let activeScene = project.scenes[0];
    let localT = 0;
    for (const s of project.scenes) {
      if (currentTime <= elapsed + s.durationSec) {
        activeScene = s;
        localT = currentTime - elapsed;
        break;
      }
      elapsed += s.durationSec;
    }

    renderSceneFrame({
      canvas,
      project,
      scene: activeScene,
      localT,
      imageCache: imageCacheRef.current,
    });
  }, [project, currentTime, cacheVersion]);

  const handleExportWebM = async () => {
    const canvas = videoCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setExportNotice('Tu navegador no admite exportación de video WebM directa.');
      return;
    }
    setExporting(true);
    setExportNotice(null);
    setPlaying(false);

    const audioBed = startFreeAudioBed(audioMood);
    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioBed.stream) {
        tracks.push(...audioBed.stream.getAudioTracks());
      }
      const stream = new MediaStream(tracks);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });

      recorder.start();
      const fps = 30;
      const frames = Math.min(540, Math.round(totalDuration * fps));
      const snapCanvas = document.createElement('canvas');
      for (let f = 0; f <= frames; f++) {
        const t = f / fps;
        let elapsed = 0;
        let activeScene = project.scenes[0];
        let localT = 0;
        for (const s of project.scenes) {
          if (t <= elapsed + s.durationSec) {
            activeScene = s;
            localT = t - elapsed;
            break;
          }
          elapsed += s.durationSec;
        }
        renderSceneFrame({
          canvas,
          project,
          scene: activeScene,
          localT,
          imageCache: imageCacheRef.current,
          snapCanvas,
        });
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }
      recorder.stop();
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportNotice(
        audioMood === 'none'
          ? 'Video animado exportado en formato WebM (gratis).'
          : 'Video animado con pista de audio exportado en WebM (gratis).',
      );
    } catch (err) {
      setExportNotice(err instanceof Error ? err.message : 'No se pudo exportar el video.');
    } finally {
      audioBed.stop();
      setExporting(false);
    }
  };

  const addScene = () => {
    const sc: VideoScene = {
      id: `sc_${Date.now()}`,
      title: `Escena ${project.scenes.length + 1}`,
      durationSec: 3,
      background: { ...project.background },
      onScreenText: 'Mensaje clave de la escena',
      voiceoverText: 'Texto sugerido de narración o subtítulo.',
      visualDirection: 'Movimiento suave de cámara.',
      cameraMotion: 'zoom_in',
      transition: 'fade',
    };
    onChangeProject({ ...project, scenes: [...project.scenes, sc], updatedAt: new Date().toISOString() });
  };

  const updateScene = (id: string, patch: Partial<VideoScene>) => {
    onChangeProject({
      ...project,
      scenes: project.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSceneImageUpload = (sceneId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      updateScene(sceneId, { imageSrc: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-100 dark:bg-[#070d1b] p-4 space-y-3">
          <canvas
            ref={videoCanvasRef}
            className="w-full max-w-[440px] mx-auto h-auto rounded-lg block shadow-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 max-w-[440px] mx-auto">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pausar' : 'Reproducir'}</span>
            </button>
            <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
              {currentTime.toFixed(1)}s / {totalDuration.toFixed(1)}s · {CANVAS_FORMATS[project.formatId].label}
            </span>
            <button
              type="button"
              disabled={exporting || project.scenes.length === 0}
              onClick={() => void handleExportWebM()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>{exporting ? 'Renderizando…' : 'Exportar WebM'}</span>
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              setPlaying(false);
              setCurrentTime(Number(e.target.value));
            }}
            className="w-full max-w-[440px] mx-auto block accent-blue-600"
          />
          <div className="max-w-[440px] mx-auto flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <Volume2 className="h-3.5 w-3.5 text-blue-600" />
              Audio gratis:
            </span>
            <select
              value={audioMood}
              onChange={(e) => setAudioMood(e.target.value as FreeAudioMood)}
              className="text-[11px] rounded border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#070d1b] px-2 py-1"
            >
              {FREE_AUDIO_MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          {exportNotice && (
            <p className="text-xs text-center text-blue-700 dark:text-blue-300">{exportNotice}</p>
          )}
        </div>

        {/* Storyboard & Timeline */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
              <Film className="h-4 w-4 text-blue-600" />
              <span>Línea de tiempo y escenas ({project.scenes.length})</span>
            </div>
            <div className="flex items-center gap-2">
              {onOpenFreeVideoBuilder && (
                <button
                  type="button"
                  onClick={onOpenFreeVideoBuilder}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Armar con IA gratis</span>
                </button>
              )}
              <button
                type="button"
                onClick={addScene}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar escena</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {project.scenes.map((scene) => (
              <div
                key={scene.id}
                className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={scene.title}
                    onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                    className="text-xs font-semibold text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-blue-500 outline-none flex-1"
                  />
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-slate-500 flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={15}
                        step={0.5}
                        value={scene.durationSec}
                        onChange={(e) => updateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })}
                        className="w-12 h-6 px-1 text-center font-mono-tabular rounded border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      />
                      s
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeProject({
                          ...project,
                          scenes: project.scenes.filter((s) => s.id !== scene.id),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={scene.onScreenText}
                  onChange={(e) => updateScene(scene.id, { onScreenText: e.target.value })}
                  placeholder="Texto en pantalla"
                  className="w-full h-8 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
                <input
                  type="text"
                  value={scene.voiceoverText}
                  onChange={(e) => updateScene(scene.id, { voiceoverText: e.target.value })}
                  placeholder="Narración / subtítulo"
                  className="w-full h-8 px-2.5 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={scene.cameraMotion}
                    onChange={(e) => updateScene(scene.id, { cameraMotion: e.target.value as VideoScene['cameraMotion'] })}
                    className="h-7 px-2 text-[11px] rounded border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36]"
                  >
                    <option value="static">Cámara fija</option>
                    <option value="zoom_in">Zoom in</option>
                    <option value="zoom_out">Zoom out</option>
                    <option value="pan_left">Paneo izq.</option>
                    <option value="pan_right">Paneo der.</option>
                  </select>
                  <select
                    value={scene.transition}
                    onChange={(e) => updateScene(scene.id, { transition: e.target.value as VideoScene['transition'] })}
                    className="h-7 px-2 text-[11px] rounded border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36]"
                  >
                    <option value="fade">Fundido</option>
                    <option value="slide">Deslizar</option>
                    <option value="cut">Corte directo</option>
                  </select>
                  <label className="h-7 inline-flex items-center justify-center gap-1 text-[11px] font-medium rounded border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] cursor-pointer hover:bg-slate-50">
                    <Upload className="h-3 w-3" />
                    <span>{scene.imageSrc ? 'Cambiar foto' : 'Subir foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleSceneImageUpload(scene.id, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {scene.imageSrc && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Foto asignada a esta escena</span>
                    <button
                      type="button"
                      onClick={() => updateScene(scene.id, { imageSrc: undefined })}
                      className="text-rose-600 hover:underline"
                    >
                      Quitar foto
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Renderiza tus escenas, fotos, movimientos de cámara, transiciones y música sintetizada gratis directo en WebM desde tu navegador.
          </p>
        </div>
      </div>
    </div>
  );
};


import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Grid,
  Image as ImageIcon,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  CanvasFormatId,
  LayerAnimationIn,
  StudioLayer,
  StudioMode,
  StudioProject,
} from '../../types/creativeStudio';
import {
  adaptProjectToFormat,
  CANVAS_FORMATS,
  FONT_OPTIONS,
  renderProjectToCanvas,
} from '../../utils/creativeStudioEngine';

interface StudioCanvasEditorProps {
  project: StudioProject;
  mode: StudioMode;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onChangeProject: (next: StudioProject, label?: string) => void;
  onUploadImageToCanvas: (file: File) => void;
}

export const StudioCanvasEditor: React.FC<StudioCanvasEditorProps> = ({
  project,
  mode,
  selectedLayerId,
  onSelectLayer,
  onChangeProject,
  onUploadImageToCanvas,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<{ layerId: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showGrid, setShowGrid] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [previewFrame, setPreviewFrame] = useState<'none' | 'instagram' | 'stories' | 'display'>('none');
  const [cacheVersion, setCacheVersion] = useState(0);

  // Preload images into cache for fast canvas redraw
  useEffect(() => {
    const srcs = new Set<string>();
    if (project.background.imageSrc) srcs.add(project.background.imageSrc);
    for (const l of project.layers) {
      if (l.type === 'image' && l.src) srcs.add(l.src);
    }
    for (const src of srcs) {
      if (!imageCacheRef.current.has(src)) {
        const img = new Image();
        if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
        img.onload = () => setCacheVersion((v) => v + 1);
        img.onerror = () => imageCacheRef.current.delete(src);
        img.src = src;
        imageCacheRef.current.set(src, img);
      }
    }
  }, [project.background.imageSrc, project.layers]);

  // Draw canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderProjectToCanvas({
      canvas,
      project,
      imageCache: imageCacheRef.current,
      showSafeZones,
      showGrid,
      selectedLayerId,
    });
  }, [project, showSafeZones, showGrid, selectedLayerId, cacheVersion]);

  const selectedLayer = project.layers.find((l) => l.id === selectedLayerId) ?? null;
  const spec = CANVAS_FORMATS[project.formatId];

  const updateLayer = (id: string, patch: Partial<StudioLayer>) => {
    const nextLayers = project.layers.map((l) => (l.id === id ? { ...l, ...patch } : l));
    onChangeProject({ ...project, layers: nextLayers, updatedAt: new Date().toISOString() });
  };

  const addTextLayer = () => {
    const newLayer: StudioLayer = {
      id: `txt_${Date.now()}`,
      name: 'Nuevo texto',
      type: 'text',
      role: 'custom',
      x: 12,
      y: 44,
      width: 76,
      height: 12,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      text: 'Editá este texto',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 42,
      fontWeight: 700,
      lineHeight: 1.2,
      letterSpacing: 0,
      color: project.background.color === '#f8fafc' ? '#0f172a' : '#ffffff',
      textAlign: 'center',
      animationIn: 'fade',
      animDelaySec: 0,
      animDurationSec: 0.6,
    };
    onChangeProject({ ...project, layers: [...project.layers, newLayer], updatedAt: new Date().toISOString() }, 'Capa de texto agregada');
    onSelectLayer(newLayer.id);
  };

  const addShapeLayer = () => {
    const newShape: StudioLayer = {
      id: `shp_${Date.now()}`,
      name: 'Nueva forma',
      type: 'shape',
      role: 'background_deco',
      x: 20,
      y: 66,
      width: 40,
      height: 8,
      rotation: 0,
      opacity: 0.9,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      shapeType: 'pill',
      fill: '#2563eb',
      borderRadius: 16,
      animationIn: 'zoom',
      animDelaySec: 0.1,
      animDurationSec: 0.5,
    };
    onChangeProject({ ...project, layers: [...project.layers, newShape], updatedAt: new Date().toISOString() }, 'Forma agregada');
    onSelectLayer(newShape.id);
  };

  const moveLayerOrder = (id: string, dir: 'up' | 'down') => {
    const idx = project.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= project.layers.length) return;
    const copy = [...project.layers];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChangeProject({ ...project, layers: copy, updatedAt: new Date().toISOString() });
  };

  const duplicateLayer = (layer: StudioLayer) => {
    const clone: StudioLayer = {
      ...layer,
      id: `${layer.type}_${Date.now()}`,
      name: `${layer.name} (copia)`,
      x: Math.min(85, layer.x + 3),
      y: Math.min(88, layer.y + 3),
      locked: false,
    };
    onChangeProject({ ...project, layers: [...project.layers, clone], updatedAt: new Date().toISOString() }, 'Capa duplicada');
    onSelectLayer(clone.id);
  };

  const deleteLayer = (id: string) => {
    onChangeProject(
      { ...project, layers: project.layers.filter((l) => l.id !== id), updatedAt: new Date().toISOString() },
      'Capa eliminada',
    );
    if (selectedLayerId === id) onSelectLayer(null);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;

    // Hit-test from topmost layer
    for (let i = project.layers.length - 1; i >= 0; i--) {
      const l = project.layers[i];
      if (!l.visible) continue;
      if (px >= l.x && px <= l.x + l.width && py >= l.y && py <= l.y + Math.max(l.height, 6)) {
        onSelectLayer(l.id);
        if (!l.locked) {
          dragRef.current = { layerId: l.id, startX: px, startY: py, origX: l.x, origY: l.y };
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }
    }
    onSelectLayer(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    const nx = Math.max(0, Math.min(95, Math.round((drag.origX + (px - drag.startX)) * 10) / 10));
    const ny = Math.max(0, Math.min(95, Math.round((drag.origY + (py - drag.startY)) * 10) / 10));
    updateLayer(drag.layerId, { x: nx, y: ny });
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* LEFT: Toolbar & Layers */}
      <div className="xl:col-span-3 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-4 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={addTextLayer}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200"
          >
            <Type className="h-3.5 w-3.5" />
            <span>Texto</span>
          </button>
          <button
            type="button"
            onClick={addShapeLayer}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Forma</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Imagen</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadImageToCanvas(file);
              e.target.value = '';
            }}
          />
        </div>

        {/* Layers panel */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Capas ({project.layers.length})</span>
            {mode !== 'profesional' && (
              <span className="normal-case font-normal text-[11px]">Clic o arrastrá</span>
            )}
          </div>
          <ul className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
            {[...project.layers].reverse().map((layer) => {
              const active = layer.id === selectedLayerId;
              return (
                <li
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                      : 'border-transparent hover:bg-slate-100 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {layer.type === 'text' ? (
                      <Type className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    ) : layer.type === 'image' ? (
                      <ImageIcon className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    ) : (
                      <Square className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                    <span className="truncate font-medium">{layer.name}</span>
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                      title={layer.visible ? 'Ocultar' : 'Mostrar'}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                      title={layer.locked ? 'Desbloquear' : 'Bloquear'}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {layer.locked ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* CENTER: Live Canvas Viewport */}
      <div className="xl:col-span-6 space-y-3">
        {/* Format & View toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] px-3 py-2">
          <select
            aria-label="Formato del lienzo"
            value={project.formatId}
            onChange={(e) =>
              onChangeProject(
                adaptProjectToFormat(project, e.target.value as CanvasFormatId),
                `Adaptado a ${e.target.value}`,
              )
            }
            className="h-8 px-2.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] text-slate-800 dark:text-slate-200"
          >
            {Object.values(CANVAS_FORMATS).map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} · {f.width}×{f.height}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Mostrar cuadrícula"
              className={`p-1.5 rounded-md border text-xs ${
                showGrid
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600'
                  : 'border-slate-200 dark:border-[#273859] text-slate-500'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSafeZones((s) => !s)}
              title="Mostrar zonas seguras de redes"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs ${
                showSafeZones
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-[#273859] text-slate-500'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Zonas</span>
            </button>
            <select
              aria-label="Previsualización realista"
              value={previewFrame}
              onChange={(e) => setPreviewFrame(e.target.value as typeof previewFrame)}
              className="h-8 px-2 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] text-slate-700 dark:text-slate-200"
            >
              <option value="none">Lienzo puro</option>
              <option value="instagram">Marco IG Feed</option>
              <option value="stories">Marco Stories / Reels</option>
              <option value="display">Marco Banner</option>
            </select>
          </div>
        </div>

        {/* Canvas surface */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-100 dark:bg-[#070d1b] p-4 sm:p-6 flex items-center justify-center min-h-[380px]">
          <div
            className={`w-full flex flex-col items-center ${
              previewFrame === 'stories'
                ? 'max-w-[290px] rounded-2xl border-2 border-slate-800 bg-slate-900 p-2'
                : previewFrame === 'instagram'
                  ? 'max-w-[420px] rounded-xl border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] overflow-hidden'
                  : 'max-w-[520px]'
            }`}
          >
            {previewFrame === 'instagram' && (
              <div className="w-full px-3 py-2 flex items-center gap-2 border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-800 dark:text-slate-200">
                <span className="h-6 w-6 rounded-full bg-blue-600/20 text-blue-600 flex items-center justify-center font-bold">G</span>
                <span>{project.sectorName || 'Tu marca'} · Publicidad</span>
              </div>
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="w-full h-auto rounded-md touch-none cursor-grab active:cursor-grabbing shadow-sm"
              style={{ maxHeight: '560px', objectFit: 'contain' }}
            />
            {previewFrame === 'instagram' && (
              <div className="w-full px-3 py-2.5 flex items-center justify-between text-xs text-slate-500 border-t border-slate-200 dark:border-[#1e2d4a]">
                <span>Me gusta · Comentar · Compartir</span>
                <span className="font-medium text-blue-600">Más información</span>
              </div>
            )}
            {previewFrame === 'stories' && (
              <div className="w-full text-center text-[10px] text-slate-400 pt-1.5">
                Simulación zona útil Stories / Reels (9:16)
              </div>
            )}
          </div>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
          <span>
            {spec.platformHint} · {spec.width}×{spec.height}px
          </span>
          <span>Arrastrá cualquier elemento sobre el lienzo para moverlo</span>
        </div>
      </div>

      {/* RIGHT: Contextual Inspector */}
      <div className="xl:col-span-3 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-4 space-y-4">
        {!selectedLayer ? (
          <div className="space-y-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Fondo del lienzo
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeProject({ ...project, background: { ...project.background, type: 'solid' } })}
                className={`py-1.5 text-xs rounded-lg border ${
                  project.background.type === 'solid' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300' : 'border-slate-200 dark:border-[#273859]'
                }`}
              >
                Sólido
              </button>
              <button
                type="button"
                onClick={() => onChangeProject({ ...project, background: { ...project.background, type: 'gradient' } })}
                className={`py-1.5 text-xs rounded-lg border ${
                  project.background.type === 'gradient' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300' : 'border-slate-200 dark:border-[#273859]'
                }`}
              >
                Degradado
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-slate-600 dark:text-slate-400">Color principal</span>
                <input
                  type="color"
                  value={project.background.color}
                  onChange={(e) => onChangeProject({ ...project, background: { ...project.background, color: e.target.value } })}
                  className="w-full h-9 rounded-md border border-slate-200 dark:border-[#273859] cursor-pointer"
                />
              </label>
              {project.background.type === 'gradient' && (
                <label className="space-y-1">
                  <span className="text-xs text-slate-600 dark:text-slate-400">Color secundario</span>
                  <input
                    type="color"
                    value={project.background.colorEnd}
                    onChange={(e) => onChangeProject({ ...project, background: { ...project.background, colorEnd: e.target.value } })}
                    className="w-full h-9 rounded-md border border-slate-200 dark:border-[#273859] cursor-pointer"
                  />
                </label>
              )}
            </div>
            {project.background.type === 'gradient' && mode === 'profesional' && (
              <label className="block space-y-1">
                <span className="text-xs text-slate-600 dark:text-slate-400 flex justify-between">
                  <span>Ángulo degradado</span>
                  <span className="font-mono-tabular">{project.background.gradientAngle}°</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={project.background.gradientAngle}
                  onChange={(e) => onChangeProject({ ...project, background: { ...project.background, gradientAngle: Number(e.target.value) } })}
                  className="w-full accent-blue-600"
                />
              </label>
            )}

            {/* Quick restore versions */}
            {project.versions.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#1e2d4a] space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Versiones ({project.versions.length})
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {project.versions.slice(0, 5).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        onChangeProject({
                          ...project,
                          layers: v.layers.map((l) => ({ ...l })),
                          background: { ...v.background },
                          photoAdjustments: { ...v.photoAdjustments },
                          formatId: v.formatId,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] hover:bg-slate-50 dark:hover:bg-[#131e36] text-xs"
                    >
                      <span className="truncate">{v.label}</span>
                      <RotateCcw className="h-3 w-3 text-blue-600 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {selectedLayer.name}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveLayerOrder(selectedLayer.id, 'up')}
                  title="Traer al frente"
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveLayerOrder(selectedLayer.id, 'down')}
                  title="Enviar atrás"
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateLayer(selectedLayer)}
                  title="Duplicar"
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteLayer(selectedLayer.id)}
                  title="Eliminar"
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {selectedLayer.type === 'text' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500">Texto</span>
                  <textarea
                    rows={3}
                    value={selectedLayer.text ?? ''}
                    onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                    className="w-full p-2 text-xs rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-500">Tipografía</span>
                    <select
                      value={selectedLayer.fontFamily ?? 'Plus Jakarta Sans'}
                      onChange={(e) => updateLayer(selectedLayer.id, { fontFamily: e.target.value })}
                      className="w-full h-8 px-1.5 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-500">Color</span>
                    <input
                      type="color"
                      value={selectedLayer.color ?? '#ffffff'}
                      onChange={(e) => updateLayer(selectedLayer.id, { color: e.target.value })}
                      className="w-full h-8 rounded-md border border-slate-200 dark:border-[#273859] cursor-pointer"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500 flex justify-between">
                    <span>Tamaño</span>
                    <span className="font-mono-tabular">{selectedLayer.fontSize ?? 36}px</span>
                  </span>
                  <input
                    type="range"
                    min={16}
                    max={120}
                    value={selectedLayer.fontSize ?? 36}
                    onChange={(e) => updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => updateLayer(selectedLayer.id, { textAlign: al })}
                      className={`py-1 text-xs rounded-md border ${
                        selectedLayer.textAlign === al
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-600'
                          : 'border-slate-200 dark:border-[#273859]'
                      }`}
                    >
                      {al === 'left' ? 'Izq' : al === 'center' ? 'Centro' : 'Der'}
                    </button>
                  ))}
                </div>
                {mode === 'profesional' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLayer.textShadow)}
                      onChange={(e) => updateLayer(selectedLayer.id, { textShadow: e.target.checked })}
                      className="accent-blue-600"
                    />
                    <span>Sombra de lectura</span>
                  </label>
                )}
              </div>
            )}

            {selectedLayer.type === 'shape' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-500">Forma</span>
                    <select
                      value={selectedLayer.shapeType ?? 'rect'}
                      onChange={(e) => updateLayer(selectedLayer.id, { shapeType: e.target.value as StudioLayer['shapeType'] })}
                      className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    >
                      <option value="rect">Rectángulo</option>
                      <option value="pill">Cápsula</option>
                      <option value="circle">Círculo / Óvalo</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-500">Relleno</span>
                    <input
                      type="color"
                      value={selectedLayer.fill ?? '#2563eb'}
                      onChange={(e) => updateLayer(selectedLayer.id, { fill: e.target.value })}
                      className="w-full h-8 rounded-md border border-slate-200 dark:border-[#273859] cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Common controls */}
            <label className="block space-y-1">
              <span className="text-xs text-slate-500 flex justify-between">
                <span>Opacidad</span>
                <span className="font-mono-tabular">{Math.round(selectedLayer.opacity * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={selectedLayer.opacity}
                onChange={(e) => updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </label>

            {mode === 'profesional' && (
              <div className="pt-3 border-t border-slate-100 dark:border-[#1e2d4a] space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-500">Ancho (%)</span>
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={Math.round(selectedLayer.width)}
                      onChange={(e) => updateLayer(selectedLayer.id, { width: Number(e.target.value) })}
                      className="w-full h-8 px-2 font-mono-tabular rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Rotación (°)</span>
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) => updateLayer(selectedLayer.id, { rotation: Number(e.target.value) })}
                      className="w-full h-8 px-2 font-mono-tabular rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500">Animación de entrada (Video / Motion)</span>
                  <select
                    value={selectedLayer.animationIn}
                    onChange={(e) => updateLayer(selectedLayer.id, { animationIn: e.target.value as LayerAnimationIn })}
                    className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  >
                    <option value="none">Sin animación</option>
                    <option value="fade">Fundido suave</option>
                    <option value="slide_up">Subir suavemente</option>
                    <option value="slide_left">Deslizar lateral</option>
                    <option value="zoom">Zoom editorial</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

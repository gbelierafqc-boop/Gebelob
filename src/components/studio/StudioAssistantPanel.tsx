import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DirectorOperation,
  StudioBrandKit,
  StudioMode,
  StudioProject,
  VideoScene,
} from '../../types/creativeStudio';
import { OpportunityRecord } from '../../types/gelob';
import { applyStudioOperations } from '../../utils/creativeStudioEngine';

interface StudioAssistantPanelProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  project: StudioProject;
  mode: StudioMode;
  brandKit: StudioBrandKit | null;
  activeOpportunity: OpportunityRecord | null;
  onChangeProject: (next: StudioProject) => void;
  onSwitchToVideo: () => void;
}

const QUICK_COMMANDS = [
  'Hacelo más elegante y minimalista',
  'Cambiá el fondo a azul marino profundo',
  'Agrandá el titular y mejorá el contraste',
  'Adaptalo a Stories 9:16',
  'Armá un guion de video de 10 segundos',
];

export const StudioAssistantPanel: React.FC<StudioAssistantPanelProps> = ({
  user,
  onSignIn,
  project,
  mode,
  brandKit,
  activeOpportunity,
  onChangeProject,
  onSwitchToVideo,
}) => {
  const [input, setInput] = useState('');
  const [refImage, setRefImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; start: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; start: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void } }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Tu navegador no admite dictado por voz directo.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'es-AR';
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const handlePickRef = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setRefImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const sendInstruction = async (raw?: string) => {
    const instruction = (raw ?? input).trim();
    if (!instruction || loading) return;
    setError(null);
    if (!user) {
      setError('Iniciá sesión para ejecutar instrucciones con el Director Creativo IA.');
      return;
    }

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user' as const,
      text: instruction,
      at: new Date().toISOString(),
    };

    const withUserMsg: StudioProject = {
      ...project,
      chatHistory: [...project.chatHistory, userMsg],
    };
    onChangeProject(withUserMsg);
    if (!raw) setInput('');
    setLoading(true);

    try {
      const token = await user.getIdToken();
      const projectSummary = JSON.stringify({
        title: project.title,
        formatId: project.formatId,
        background: { type: project.background.type, color: project.background.color, colorEnd: project.background.colorEnd },
        layers: project.layers.map((l) => ({
          id: l.id,
          name: l.name,
          type: l.type,
          role: l.role,
          text: l.text,
          fontSize: l.fontSize,
          color: l.color,
          fill: l.fill,
          locked: l.locked,
        })),
      });

      const resp = await fetch('/api/creative-studio/director', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          instruction,
          studioMode: mode,
          businessContext: activeOpportunity
            ? `${activeOpportunity.title} (${activeOpportunity.opportunityType}) — ${activeOpportunity.locationScope} — Inversión mín: ${activeOpportunity.currency} ${activeOpportunity.mandatoryMinimumCapital || 0}. ${activeOpportunity.documentationSummary || ''}`
            : `${project.title} (${project.sectorName})`,
          brandSummary: brandKit
            ? `Marca: ${brandKit.brandName}, primario ${brandKit.primaryColor}, secundario ${brandKit.secondaryColor}, acento ${brandKit.accentColor}, fuentes ${brandKit.displayFont}/${brandKit.bodyFont}, tono: ${brandKit.voiceTone}.`
            : '',
          projectSummary,
          referenceImageDataUrl: refImage || '',
        }),
      });

      const rawText = await resp.text();
      let data: {
        result?: {
          reply: string;
          operations: DirectorOperation[];
          copyVariants: Array<{ tone: string; headline: string; primaryCopy: string; ctaLabel: string }>;
          storyboardScenes: Array<{ title: string; durationSec: number; onScreenText: string; voiceoverText: string; visualDirection: string }>;
          warnings: string[];
        };
        error?: string;
      } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error(`El servidor devolvió una respuesta inesperada (${resp.status}).`);
        }
      }
      if (!resp.ok || !data.result) {
        throw new Error(data.error || 'No se pudo procesar la instrucción creativa.');
      }

      const { nextProject, summaryChanges } = applyStudioOperations(
        withUserMsg,
        data.result.operations || [],
        `IA: ${instruction.slice(0, 32)}`,
      );

      let nextScenes: VideoScene[] = nextProject.scenes;
      if (Array.isArray(data.result.storyboardScenes) && data.result.storyboardScenes.length > 0) {
        nextScenes = data.result.storyboardScenes.map((s, i) => ({
          id: `sc_ai_${Date.now()}_${i}`,
          title: s.title,
          durationSec: Math.max(1, Math.min(10, s.durationSec || 3)),
          background: { ...nextProject.background },
          onScreenText: s.onScreenText,
          voiceoverText: s.voiceoverText,
          visualDirection: s.visualDirection,
          cameraMotion: i % 2 === 0 ? 'zoom_in' : 'pan_left',
          transition: 'fade',
        }));
      }

      const nextCopyDrafts =
        Array.isArray(data.result.copyVariants) && data.result.copyVariants.length > 0
          ? [
              ...data.result.copyVariants.map((c, i) => ({
                id: `cp_ai_${Date.now()}_${i}`,
                tone: c.tone,
                headline: c.headline,
                primaryCopy: c.primaryCopy,
                ctaLabel: c.ctaLabel,
              })),
              ...nextProject.copyDrafts.slice(0, 6),
            ]
          : nextProject.copyDrafts;

      onChangeProject({
        ...nextProject,
        scenes: nextScenes,
        copyDrafts: nextCopyDrafts,
        chatHistory: [
          ...nextProject.chatHistory,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: data.result.reply,
            at: new Date().toISOString(),
            operationsApplied: summaryChanges,
            warnings: data.result.warnings,
          },
        ],
      });
      setRefImage(null);
      if (Array.isArray(data.result.storyboardScenes) && data.result.storyboardScenes.length > 0) {
        onSwitchToVideo();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al ejecutar instrucción.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] flex flex-col h-full min-h-[520px] max-h-[720px]">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center gap-2 shrink-0">
        <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        <div className="min-w-0">
          <div className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Director Creativo IA
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Ejecuta cambios reales en el lienzo · respalda cada versión
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {project.chatHistory.length === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Contame qué querés lograr o qué querés modificar en esta pieza. Podés escribir, dictar por voz o adjuntar una imagen de referencia.
            </p>
            <div className="space-y-1.5">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void sendInstruction(cmd)}
                  className="w-full text-left px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#273859] hover:border-blue-400 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        )}

        {project.chatHistory.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed space-y-1.5 ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-[#131e36] text-slate-800 dark:text-slate-100'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>
              {msg.operationsApplied && msg.operationsApplied.length > 0 && (
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-[#273859] space-y-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                  {msg.operationsApplied.map((op, i) => (
                    <div key={i} className="flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>{op}</span>
                    </div>
                  ))}
                </div>
              )}
              {msg.warnings && msg.warnings.length > 0 && (
                <div className="pt-1 text-[11px] text-amber-700 dark:text-amber-300">
                  {msg.warnings.join(' · ')}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Aplicando dirección creativa…</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
            <p>{error}</p>
            {!user && (
              <button type="button" onClick={() => void onSignIn()} className="underline font-medium">
                Iniciar sesión
              </button>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendInstruction();
        }}
        className="p-3 border-t border-slate-200 dark:border-[#1e2d4a] space-y-2 shrink-0"
      >
        {refImage && (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#131e36] px-2.5 py-1.5 rounded-lg">
            <img src={refImage} alt="Referencia" className="h-8 w-8 rounded object-cover" />
            <span className="truncate flex-1">Referencia visual adjunta</span>
            <button type="button" onClick={() => setRefImage(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Adjuntar imagen de referencia"
            className="h-9 w-9 rounded-lg border border-slate-200 dark:border-[#273859] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <ImagePlus className="h-4 w-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handlePickRef(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={handleVoiceInput}
            title="Dictar por voz"
            className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${
              listening
                ? 'border-rose-500 bg-rose-50 text-rose-600'
                : 'border-slate-200 dark:border-[#273859] text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ej: hacelo más elegante, cambiá el fondo…"
            className="flex-1 min-w-0 h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-9 w-9 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

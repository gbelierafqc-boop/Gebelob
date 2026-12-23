import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowUpRight, Loader2, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { NAVIGATION_ITEMS } from '../../config/navigation';
import {
  NavigationSectionId,
  OpportunityRecord,
  UserProfileMode,
  WorkspaceGuidanceMode,
} from '../../types/gelob';
import { CampaignBlueprint, evaluateBlueprintStages } from '../../utils/campaignBlueprint';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
}

interface ContextualAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  guidanceMode: WorkspaceGuidanceMode;
  activeSection: NavigationSectionId;
  activeOpportunity: OpportunityRecord | null;
  activeBlueprint: CampaignBlueprint | null;
  campaignsCount: number;
  leadsCount: number;
  qualifiedLeadsCount: number;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const SECTION_PROMPTS: Partial<Record<NavigationSectionId, string[]>> = {
  'panel-principal': [
    '¿Por dónde me conviene empezar hoy?',
    '¿Qué datos me faltan antes de invertir?',
    'Comparar Meta Ads vs Google Ads para mi negocio',
  ],
  'mis-campanas': [
    '¿Qué me falta completar en esta campaña?',
    'Explicame cómo se conectan las etapas',
    '¿Me conviene Meta, Google o ambas?',
  ],
  'meta-ads-central': [
    '¿Cuándo conviene CBO vs ABO?',
    'Explicame Advantage+ vs ubicaciones manuales',
    '¿Qué error común debo evitar en formularios de Meta?',
  ],
  'google-ads': [
    '¿Qué tipo de campaña me conviene según mi objetivo?',
    '¿Cuándo usar CPA objetivo vs Maximizar conversiones?',
    'Explicame palabras clave negativas sin tecnicismos',
  ],
  oportunidades: [
    '¿Qué archivos conviene subir primero?',
    '¿Qué campos económicos nunca deberían faltar?',
  ],
  audiencias: [
    '¿Cómo filtro curiosos sin capacidad económica?',
    '¿Qué exclusiones me ahorran presupuesto?',
  ],
  rentabilidad: [
    '¿Qué indicador mirar primero para decidir si pausar?',
    '¿Por qué no alcanza con mirar clics baratos?',
  ],
};

const STORAGE_PREFIX = 'gelob_contextual_assistant_msgs_v1';

export const ContextualAssistantDrawer: React.FC<ContextualAssistantDrawerProps> = ({
  open,
  onClose,
  user,
  onSignIn,
  profileMode,
  guidanceMode,
  activeSection,
  activeOpportunity,
  activeBlueprint,
  campaignsCount,
  leadsCount,
  qualifiedLeadsCount,
  onNavigateSection,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_PREFIX);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(-20) as ChatMessage[];
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PREFIX, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore storage error
    }
  }, [messages]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages]);

  const sectionLabel =
    NAVIGATION_ITEMS.find((i) => i.id === activeSection)?.label ?? activeSection;

  const quickPrompts = useMemo(
    () =>
      SECTION_PROMPTS[activeSection] ?? [
        'Explicame esta sección en lenguaje simple',
        '¿Qué decisión comercial me conviene revisar acá?',
        '¿Qué falta para tener todo listo sin errores?',
      ],
    [activeSection],
  );

  const contextSummary = useMemo(() => {
    const parts = [
      `Sección actual: ${sectionLabel}.`,
      `Modo de interfaz: ${guidanceMode === 'guiado' ? 'Modo Guiado (priorizar claridad y explicar cada concepto sin jerga)' : 'Modo Avanzado (puede incluir detalles técnicos precisos)'}.`,
      `Métricas reales de la organización: ${campaignsCount} campaña(s) guardadas, ${leadsCount} lead(s), ${qualifiedLeadsCount} calificado(s).`,
    ];
    if (activeOpportunity) {
      parts.push(
        `Proyecto activo: "${activeOpportunity.title}" (${activeOpportunity.opportunityType}, ubicación: ${activeOpportunity.locationScope || 'sin definir'}, inversión mínima: ${activeOpportunity.currency} ${activeOpportunity.mandatoryMinimumCapital || 0}).`,
      );
    }
    if (activeBlueprint) {
      const ev = evaluateBlueprintStages(activeBlueprint);
      const pending = ev.stages
        .filter((s) => s.missingItems.length > 0)
        .map((s) => `${s.shortLabel}: ${s.missingItems[0]}`)
        .slice(0, 3);
      parts.push(
        `Campaña en preparación: "${activeBlueprint.title}" (${ev.overallPct}% completo, canal: ${activeBlueprint.strategy.channelChoice}). Pendientes clave: ${pending.join(' | ') || 'ninguno crítico'}.`,
      );
    }
    parts.push('Regla absoluta: nunca modificar presupuestos ni publicar campañas automáticamente; toda acción crítica requiere aprobación del usuario.');
    return parts.join('\n');
  }, [
    sectionLabel,
    guidanceMode,
    campaignsCount,
    leadsCount,
    qualifiedLeadsCount,
    activeOpportunity,
    activeBlueprint,
  ]);

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || loading) return;
    setError(null);

    if (!user) {
      setError('Iniciá sesión con Google para consultar al asistente inteligente con IA.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      at: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!rawText) setInput('');
    setLoading(true);

    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          profileMode,
          message: text,
          contextSummary,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await resp.json()) as { reply?: string; error?: string };
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'No se pudo obtener respuesta en este momento.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error al consultar al asistente contextual.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Asistente contextual de GELOB">
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0e1629] border-l border-slate-200 dark:border-[#1e2d4a] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Asistente contextual GELOB</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {sectionLabel} · {guidanceMode === 'guiado' ? 'Modo guiado' : 'Modo avanzado'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Limpiar conversación"
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar asistente"
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Active Context Strip */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-[#131e36]/40 border-b border-slate-200 dark:border-[#1e2d4a] text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 shrink-0">
          <span className="truncate">
            {activeOpportunity
              ? `Proyecto: ${activeOpportunity.title}`
              : activeBlueprint
                ? `Campaña: ${activeBlueprint.title}`
                : 'Sin proyecto fijado — vista general'}
          </span>
          <button
            type="button"
            onClick={() => {
              onNavigateSection('hacelo-por-mi');
              onClose();
            }}
            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Plan completo</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Preguntame cualquier duda sobre esta pantalla. Leo tu contexto actual para darte
                recomendaciones claras sin ejecutar cambios ni gastos sin tu aprobación.
              </p>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Consultas rápidas para esta sección
                </div>
                <div className="flex flex-col gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left text-sm px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#273859] hover:border-blue-400 dark:hover:border-blue-500 bg-white dark:bg-[#131e36]/50 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-slate-100 text-slate-800 dark:bg-[#131e36] dark:text-slate-100'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Analizando tu contexto…</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <p>{error}</p>
              {!user && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="font-medium underline"
                >
                  Iniciar sesión ahora
                </button>
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="px-4 py-3 border-t border-slate-200 dark:border-[#1e2d4a] shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Preguntá sobre tu campaña o esta pantalla…"
              className="flex-1 h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar consulta"
              className="h-10 w-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
            Ninguna recomendación modifica presupuestos ni publica anuncios sin tu confirmación.
          </p>
        </form>
      </aside>
    </div>
  );
};

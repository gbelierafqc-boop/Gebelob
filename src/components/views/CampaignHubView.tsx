import React, { useMemo, useState } from 'react';
import { parseMoneyInput } from '../../utils/moneyParsing';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  Globe,
  History,
  Loader2,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  AdCampaignRecord,
  CurrencyCode,
  NavigationSectionId,
  OpportunityRecord,
  OpportunityType,
  WorkspaceGuidanceMode,
} from '../../types/gelob';
import {
  applyUpstreamProductChange,
  BlueprintChannelChoice,
  BlueprintStageId,
  CampaignBlueprint,
  createEmptyBlueprint,
  evaluateBlueprintStages,
  FieldVerificationTag,
  STAGE_STATUS_META,
} from '../../utils/campaignBlueprint';

interface CampaignHubViewProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  guidanceMode: WorkspaceGuidanceMode;
  orgId: string | null;
  opportunities: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  blueprints: CampaignBlueprint[];
  activeBlueprintId: string | null;
  activeProjectId: string;
  onSelectBlueprint: (id: string | null) => void;
  onUpsertBlueprint: (bp: CampaignBlueprint) => void;
  onDeleteBlueprint: (id: string) => void;
  onOpenAssistant: () => void;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const OPPORTUNITY_TYPES: Array<{ id: OpportunityType; label: string }> = [
  { id: 'producto', label: 'Producto' },
  { id: 'servicio', label: 'Servicio' },
  { id: 'franquicia', label: 'Franquicia' },
  { id: 'inmueble', label: 'Inmueble' },
  { id: 'negocio', label: 'Negocio en marcha' },
  { id: 'proyecto', label: 'Proyecto / desarrollo' },
  { id: 'otro', label: 'Otra oportunidad' },
];

const VERIFICATION_LABEL: Record<FieldVerificationTag, string> = {
  confirmado: 'Confirmado',
  inferido: 'Inferido IA',
  pendiente: 'Pendiente',
};

const OBJECTIVE_OPTIONS: Array<{
  id: CampaignBlueprint['strategy']['primaryObjective'];
  label: string;
  bestFor: string;
}> = [
  {
    id: 'leads_calificados',
    label: 'Captar prospectos calificados',
    bestFor: 'Ideal para ventas consultivas, franquicias, inmuebles o servicios de alto ticket.',
  },
  {
    id: 'consultas_whatsapp',
    label: 'Consultas por WhatsApp',
    bestFor: 'Conversación rápida cuando el cierre ocurre por chat o llamada.',
  },
  {
    id: 'ventas_directas',
    label: 'Ventas directas',
    bestFor: 'Productos con precio claro y compra rápida online.',
  },
  {
    id: 'trafico_calificado',
    label: 'Tráfico a landing o web',
    bestFor: 'Educar al comprador y medir comportamiento antes del contacto.',
  },
  {
    id: 'reconocimiento',
    label: 'Reconocimiento de marca',
    bestFor: 'Lanzamientos nuevos que todavía no tienen búsquedas en Google.',
  },
];

export const CampaignHubView: React.FC<CampaignHubViewProps> = ({
  user,
  onSignIn,
  guidanceMode,
  orgId,
  opportunities,
  campaigns,
  blueprints,
  activeBlueprintId,
  activeProjectId,
  onSelectBlueprint,
  onUpsertBlueprint,
  onDeleteBlueprint,
  onOpenAssistant,
  onNavigateSection,
}) => {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const visibleBlueprints = useMemo(() => {
    if (activeProjectId === 'all') return blueprints;
    return blueprints.filter((bp) => bp.product.linkedOpportunityId === activeProjectId);
  }, [blueprints, activeProjectId]);

  const activeBlueprint = useMemo(
    () => blueprints.find((b) => b.id === activeBlueprintId) ?? null,
    [blueprints, activeBlueprintId],
  );

  const activeEval = useMemo(
    () => (activeBlueprint ? evaluateBlueprintStages(activeBlueprint) : null),
    [activeBlueprint],
  );

  const handleCreateNew = (opp?: OpportunityRecord | null) => {
    const selectedOpp =
      opp ??
      (activeProjectId !== 'all'
        ? opportunities.find((o) => o.id === activeProjectId) ?? null
        : null);
    const created = createEmptyBlueprint({
      orgId: orgId || 'local',
      opportunity: selectedOpp,
    });
    onUpsertBlueprint(created);
    onSelectBlueprint(created.id);
  };

  const handleDuplicate = (bp: CampaignBlueprint) => {
    const now = new Date().toISOString();
    const copy: CampaignBlueprint = {
      ...bp,
      id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${bp.title} (copia)`,
      status: 'borrador',
      metaAds: { ...bp.metaAds, explicitPublishConfirmed: false, linkedCampaignId: undefined },
      googleAds: { ...bp.googleAds, explicitPublishConfirmed: false, linkedCampaignId: undefined },
      history: [{ id: `hist_${Date.now()}`, at: now, label: 'Campaña duplicada' }],
      createdAt: now,
      updatedAt: now,
    };
    onUpsertBlueprint(copy);
    onSelectBlueprint(copy.id);
  };

  const handleSelectOpportunityImport = (oppId: string) => {
    if (!activeBlueprint) return;
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    const nextProduct = {
      ...activeBlueprint.product,
      linkedOpportunityId: opp.id,
      offeringName: opp.title,
      opportunityType: opp.opportunityType,
      sectorId: opp.sectorId,
      subSector: opp.subSector || '',
      locationScope: opp.locationScope || '',
      currency: opp.currency,
      priceOrInvestment: opp.salePrice > 0 ? String(opp.salePrice) : '',
      minimumCapital: opp.mandatoryMinimumCapital > 0 ? String(opp.mandatoryMinimumCapital) : '',
      description: opp.documentationSummary || activeBlueprint.product.description,
      differentiator: opp.commercialConditions || activeBlueprint.product.differentiator,
      sourceLabel: `Ficha importada: ${opp.title}`,
      verification: {
        offeringName: 'confirmado' as FieldVerificationTag,
        priceOrInvestment: opp.salePrice > 0 ? ('confirmado' as FieldVerificationTag) : ('pendiente' as FieldVerificationTag),
        minimumCapital: opp.mandatoryMinimumCapital > 0 ? ('confirmado' as FieldVerificationTag) : ('pendiente' as FieldVerificationTag),
        locationScope: opp.locationScope ? ('confirmado' as FieldVerificationTag) : ('pendiente' as FieldVerificationTag),
      },
      franchiseFields: {
        ...activeBlueprint.product.franchiseFields,
        initialInvestment: opp.initialInvestment > 0 ? String(opp.initialInvestment) : activeBlueprint.product.franchiseFields.initialInvestment,
      },
    };
    onUpsertBlueprint(
      applyUpstreamProductChange(activeBlueprint, nextProduct, `Datos importados de "${opp.title}"`),
    );
  };

  const handleGenerateDiagnosticAi = async () => {
    if (!activeBlueprint) return;
    setAiError(null);
    if (!user) {
      setAiError('Iniciá sesión para generar el diagnóstico con IA.');
      return;
    }
    setAiLoading(true);
    try {
      const token = await user.getIdToken();
      const summary = [
        `Producto/Servicio: ${activeBlueprint.product.offeringName}`,
        `Tipo: ${activeBlueprint.product.opportunityType}`,
        `Rubro: ${activeBlueprint.product.sectorId}${activeBlueprint.product.subSector ? ` / ${activeBlueprint.product.subSector}` : ''}`,
        `Ubicación: ${activeBlueprint.product.locationScope}`,
        `Precio/Inversión: ${activeBlueprint.product.currency} ${activeBlueprint.product.priceOrInvestment || 'no definido'}`,
        `Capital mínimo: ${activeBlueprint.product.currency} ${activeBlueprint.product.minimumCapital || 'no definido'}`,
        `Descripción: ${activeBlueprint.product.description}`,
      ].join('\n');

      const resp = await fetch('/api/ads/strategy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          opportunitySummary: summary,
          sectorName: activeBlueprint.product.sectorId,
          locationScope: activeBlueprint.product.locationScope,
          currency: activeBlueprint.product.currency,
          budgetSummary: activeBlueprint.strategy.totalMonthlyBudget || 'A definir',
          profileMode: guidanceMode === 'avanzado' ? 'empresa' : 'emprendedor',
        }),
      });
      const data = (await resp.json()) as {
        strategy?: {
          executiveSummary: string;
          idealBuyerAngle: string;
          channelMix: Array<{ channel: string; role: string; budgetSharePct: number; rationale: string }>;
          antiCuriosoFilterStrategy: string;
          funnelSteps: string[];
          complianceCheck: string;
        };
        error?: string;
      };
      if (!resp.ok || !data.strategy) {
        throw new Error(data.error || 'No se pudo generar el diagnóstico.');
      }

      const s = data.strategy;
      const now = new Date().toISOString();
      const channelsText = s.channelMix
        .map((c) => `${c.channel} (${c.budgetSharePct}%): ${c.role}`)
        .join('\n');

      const nextItems = activeBlueprint.diagnostic.items.map((item) => {
        if (item.key === 'queSeVende') {
          return {
            ...item,
            value: activeBlueprint.product.description || `${activeBlueprint.product.offeringName} (${activeBlueprint.product.opportunityType}).`,
            basis: 'hecho_verificado' as const,
          };
        }
        if (item.key === 'aQuienDirigirse') {
          return { ...item, value: s.idealBuyerAngle, basis: 'hipotesis_ia' as const };
        }
        if (item.key === 'necesidadResuelta') {
          return { ...item, value: s.executiveSummary, basis: 'hipotesis_ia' as const };
        }
        if (item.key === 'argumentosComerciales') {
          return { ...item, value: activeBlueprint.product.differentiator || s.funnelSteps.join(' · '), basis: 'hipotesis_ia' as const };
        }
        if (item.key === 'objecionesProbables') {
          return { ...item, value: `${s.antiCuriosoFilterStrategy}\nValidación legal/políticas: ${s.complianceCheck}`, basis: 'hipotesis_ia' as const };
        }
        if (item.key === 'canalesRecomendados') {
          return { ...item, value: channelsText, basis: 'hipotesis_ia' as const };
        }
        if (item.key === 'estrategiaSugerida') {
          return { ...item, value: s.funnelSteps.map((step, i) => `${i + 1}. ${step}`).join('\n'), basis: 'hipotesis_ia' as const };
        }
        return item;
      });

      onUpsertBlueprint({
        ...activeBlueprint,
        diagnostic: {
          summaryNote: 'Diagnóstico actualizado con IA. Revisá cada punto y aprobá los que coincidan con tu negocio real.',
          items: nextItems,
          generatedByAi: true,
          needsReviewDueToProductChange: false,
        },
        history: [
          { id: `hist_${Date.now()}`, at: now, label: 'Diagnóstico de 7 puntos generado con IA' },
          ...activeBlueprint.history.slice(0, 19),
        ],
        updatedAt: now,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error al generar el diagnóstico.');
    } finally {
      setAiLoading(false);
    }
  };

  // --- LIST VIEW ---
  if (!activeBlueprint || !activeEval) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1e2d4a] pb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Mis campañas
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
              {guidanceMode === 'guiado'
                ? 'Prepará cada campaña paso a paso con etapas conectadas: producto, diagnóstico, estrategia, Meta Ads y Google Ads.'
                : 'Centro unificado de planos de campaña, dependencias entre etapas y estado de publicación en Meta Ads y Google Ads.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('hacelo-por-mi')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Hacélo por mí</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreateNew()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Crear nueva campaña</span>
            </button>
          </div>
        </div>

        {/* Blueprints in preparation */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Campañas guiadas en preparación ({visibleBlueprints.length})
            </h2>
            {blueprints.length !== visibleBlueprints.length && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Filtrado por el proyecto activo
              </span>
            )}
          </div>

          {visibleBlueprints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] p-8 sm:p-10 text-center space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Todavía no hay campañas guiadas para este espacio. Empezá desde cero o creá una directamente desde un producto existente.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCreateNew()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Crear nueva campaña</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('lector-documentos')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors"
                >
                  <FileSearch className="h-4 w-4" />
                  <span>Subir archivos e info</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleBlueprints.map((bp) => {
                const ev = evaluateBlueprintStages(bp);
                const needsReview = ev.stages.some((s) => s.status === 'requiere_revision');
                return (
                  <article
                    key={bp.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                            {bp.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {bp.product.locationScope || 'Sin ubicación'} ·{' '}
                            {bp.strategy.channelChoice === 'combinada'
                              ? 'Meta + Google'
                              : bp.strategy.channelChoice === 'meta'
                                ? 'Solo Meta Ads'
                                : 'Solo Google Ads'}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white shrink-0">
                          {ev.overallPct}%
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#131e36] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            needsReview ? 'bg-amber-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${ev.overallPct}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {ev.stages.slice(0, 5).map((s) => (
                          <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${STAGE_STATUS_META[s.status].dotClass}`}
                              aria-hidden="true"
                            />
                            <span>{s.shortLabel}</span>
                          </span>
                        ))}
                      </div>

                      {needsReview && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>Cambios previos requieren revisar etapas posteriores.</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#1e2d4a]">
                      <button
                        type="button"
                        onClick={() => onSelectBlueprint(bp.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <span>Continuar</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(bp)}
                          title="Duplicar campaña"
                          className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        {deleteConfirmId === bp.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteBlueprint(bp.id);
                              setDeleteConfirmId(null);
                            }}
                            className="px-2 py-1 text-xs font-medium rounded-md bg-rose-600 text-white"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(bp.id)}
                            title="Eliminar borrador"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Existing Firestore campaigns */}
        {campaigns.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Campañas guardadas en la organización ({campaigns.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateSection('meta-ads-central')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Abrir Meta Ads / Operación →
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Campaña</th>
                    <th className="py-3 px-4 font-medium">Canal</th>
                    <th className="py-3 px-4 font-medium">Presupuesto diario</th>
                    <th className="py-3 px-4 font-medium">Inversión registrada</th>
                    <th className="py-3 px-4 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1e2d4a]">
                  {campaigns.slice(0, 8).map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-[#131e36]/40">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{c.name}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{c.channel.replace('_', ' ')}</td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-700 dark:text-slate-200">
                        {c.currency} {c.dailyBudget.toLocaleString('es-AR')}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-700 dark:text-slate-200">
                        {c.currency} {c.recordedSpend.toLocaleString('es-AR')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {c.spendApproved ? 'Aprobada' : 'Pendiente de aprobación'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  // --- CONNECTED STAGE WIZARD ---
  const currentStageId: BlueprintStageId = activeBlueprint.currentStage;
  const currentStageEval = activeEval.stages.find((s) => s.id === currentStageId)!;
  const useMeta = activeBlueprint.strategy.channelChoice !== 'google';
  const useGoogle = activeBlueprint.strategy.channelChoice !== 'meta';

  const setStage = (stage: BlueprintStageId) => {
    onUpsertBlueprint({ ...activeBlueprint, currentStage: stage });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1e2d4a] pb-5">
        <div className="min-w-0 space-y-1">
          <button
            type="button"
            onClick={() => onSelectBlueprint(null)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a Mis campañas</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              {activeBlueprint.title}
            </h1>
            <span className="font-mono-tabular text-sm font-medium text-blue-600 dark:text-blue-400">
              {activeEval.overallPct}% completo
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Guardado automático local · {guidanceMode === 'guiado' ? 'Modo guiado activo' : 'Modo avanzado activo'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowHistory((h) => !h)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <History className="h-3.5 w-3.5" />
            <span>Historial ({activeBlueprint.history.length})</span>
          </button>
          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ayuda en esta etapa</span>
          </button>
        </div>
      </div>

      {/* Connected Stage Stepper */}
      <nav
        aria-label="Etapas conectadas de la campaña"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {activeEval.stages.map((stage, idx) => {
          const isCurrent = stage.id === currentStageId;
          const meta = STAGE_STATUS_META[stage.status];
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setStage(stage.id)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors shrink-0 ${
                isCurrent
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                  : 'border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] hover:bg-slate-50 dark:hover:bg-[#131e36]/60'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`}
                aria-hidden="true"
              />
              <div className="whitespace-nowrap">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {idx + 1}. {stage.shortLabel}
                </div>
                <div className={`text-[11px] ${meta.colorClass}`}>
                  {meta.label} · {stage.completionPct}%
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Dependency Warnings / Missing Items */}
      {(currentStageEval.warnings.length > 0 || (guidanceMode === 'avanzado' && currentStageEval.missingItems.length > 0)) && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
          {currentStageEval.warnings.map((w) => (
            <div key={w} className="flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
          {currentStageEval.missingItems.length > 0 && (
            <div className="text-amber-700 dark:text-amber-300 pt-1">
              Pendiente: {currentStageEval.missingItems.join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Optional History Drawer Inline */}
      {showHistory && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Historial de cambios recientes
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {activeBlueprint.history.slice(0, 8).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-4">
                <span>{h.label}</span>
                <span className="font-mono-tabular text-slate-400 shrink-0">
                  {new Date(h.at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* STAGE 1 — PRODUCTO */}
      {currentStageId === 'producto' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Etapa 1 · Producto, servicio o negocio
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {guidanceMode === 'guiado'
                  ? 'Si cambiás un dato clave como el capital mínimo o la ubicación, GELOB avisará qué etapas revisar sin borrar tu trabajo.'
                  : 'Los campos dinámicos se adaptan según el tipo de oferta y marcan origen confirmado, inferido por IA o pendiente.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {opportunities.length > 0 && (
                <select
                  aria-label="Importar desde ficha existente"
                  value={activeBlueprint.product.linkedOpportunityId}
                  onChange={(e) => handleSelectOpportunityImport(e.target.value)}
                  className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] text-slate-800 dark:text-slate-200"
                >
                  <option value="">Importar ficha existente…</option>
                  {opportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => onNavigateSection('lector-documentos')}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <FileSearch className="h-3.5 w-3.5" />
                <span>Subir PDF / dossier</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Nombre del producto, servicio o marca</span>
                <span className="text-[11px] font-normal text-slate-400">
                  {VERIFICATION_LABEL[activeBlueprint.product.verification.offeringName]}
                </span>
              </span>
              <input
                type="text"
                value={activeBlueprint.product.offeringName}
                onChange={(e) =>
                  onUpsertBlueprint(
                    applyUpstreamProductChange(
                      activeBlueprint,
                      {
                        ...activeBlueprint.product,
                        offeringName: e.target.value,
                        verification: { ...activeBlueprint.product.verification, offeringName: e.target.value.trim() ? 'confirmado' : 'pendiente' },
                      },
                      'Se actualizó el nombre de la oferta',
                    ),
                  )
                }
                placeholder="Ej: Franquicia Café de Especialidad"
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tipo de oferta
              </span>
              <select
                value={activeBlueprint.product.opportunityType}
                onChange={(e) =>
                  onUpsertBlueprint(
                    applyUpstreamProductChange(
                      activeBlueprint,
                      { ...activeBlueprint.product, opportunityType: e.target.value as OpportunityType },
                      'Se cambió el tipo de oferta',
                    ),
                  )
                }
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              >
                {OPPORTUNITY_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Rubro</span>
              <select
                value={activeBlueprint.product.sectorId}
                onChange={(e) =>
                  onUpsertBlueprint({
                    ...activeBlueprint,
                    product: { ...activeBlueprint.product, sectorId: e.target.value },
                  })
                }
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              >
                {INITIAL_INDUSTRY_SECTORS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
                <option value="comercial">Otro / Comercial</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Ubicación o cobertura geográfica
              </span>
              <input
                type="text"
                value={activeBlueprint.product.locationScope}
                onChange={(e) =>
                  onUpsertBlueprint(
                    applyUpstreamProductChange(
                      activeBlueprint,
                      {
                        ...activeBlueprint.product,
                        locationScope: e.target.value,
                        verification: { ...activeBlueprint.product.verification, locationScope: e.target.value.trim() ? 'confirmado' : 'pendiente' },
                      },
                      'Se modificó la ubicación geográfica',
                    ),
                  )
                }
                placeholder="Ej: Córdoba y Rosario / Todo el país"
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Moneda</span>
                <select
                  value={activeBlueprint.product.currency}
                  onChange={(e) =>
                    onUpsertBlueprint({
                      ...activeBlueprint,
                      product: { ...activeBlueprint.product, currency: e.target.value as CurrencyCode },
                    })
                  }
                  className="w-full h-10 px-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
                >
                  {(['USD', 'ARS', 'EUR', 'MXN', 'BRL'] as CurrencyCode[]).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Precio o ticket de venta
                </span>
                <input
                  type="text"
                  value={activeBlueprint.product.priceOrInvestment}
                  onChange={(e) =>
                    onUpsertBlueprint(
                      applyUpstreamProductChange(
                        activeBlueprint,
                        {
                          ...activeBlueprint.product,
                          priceOrInvestment: e.target.value,
                          verification: { ...activeBlueprint.product.verification, priceOrInvestment: e.target.value.trim() ? 'confirmado' : 'pendiente' },
                        },
                        'Se actualizó el precio',
                      ),
                    )
                  }
                  placeholder="Ej: 45000"
                  className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Capital mínimo obligatorio (filtro anti-curiosos)
              </span>
              <input
                type="text"
                value={activeBlueprint.product.minimumCapital}
                onChange={(e) =>
                  onUpsertBlueprint(
                    applyUpstreamProductChange(
                      activeBlueprint,
                      {
                        ...activeBlueprint.product,
                        minimumCapital: e.target.value,
                        verification: { ...activeBlueprint.product.verification, minimumCapital: e.target.value.trim() ? 'confirmado' : 'pendiente' },
                      },
                      'Se cambió el capital mínimo requerido',
                    ),
                  )
                }
                placeholder="Ej: 25000"
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          {/* Campos exclusivos de Franquicia */}
          {activeBlueprint.product.opportunityType === 'franquicia' && (
            <div className="pt-5 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Datos específicos de franquicia
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { key: 'entryCanon', label: 'Canon de ingreso', placeholder: 'Ej: 15000' },
                  { key: 'initialInvestment', label: 'Inversión inicial', placeholder: 'Ej: 55000' },
                  { key: 'workingCapital', label: 'Capital de trabajo', placeholder: 'Ej: 8000' },
                  { key: 'surfaceRequirement', label: 'Superficie del local', placeholder: 'Ej: 45 a 80 m²' },
                  { key: 'priorExperienceRequired', label: 'Experiencia previa', placeholder: 'Ej: No excluyente' },
                  { key: 'royalties', label: 'Regalías mensuales', placeholder: 'Ej: 5% sobre facturación' },
                ].map((f) => (
                  <label key={f.key} className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {f.label}
                    </span>
                    <input
                      type="text"
                      value={activeBlueprint.product.franchiseFields[f.key as keyof typeof activeBlueprint.product.franchiseFields]}
                      onChange={(e) =>
                        onUpsertBlueprint({
                          ...activeBlueprint,
                          product: {
                            ...activeBlueprint.product,
                            franchiseFields: {
                              ...activeBlueprint.product.franchiseFields,
                              [f.key]: e.target.value,
                            },
                          },
                        })
                      }
                      placeholder={f.placeholder}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Descripción comercial clara
              </span>
              <textarea
                rows={3}
                value={activeBlueprint.product.description}
                onChange={(e) =>
                  onUpsertBlueprint({
                    ...activeBlueprint,
                    product: { ...activeBlueprint.product, description: e.target.value },
                  })
                }
                placeholder="Explicá qué incluye, cómo funciona y qué problema concreto resuelve."
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Diferenciales y condiciones
              </span>
              <textarea
                rows={3}
                value={activeBlueprint.product.differentiator}
                onChange={(e) =>
                  onUpsertBlueprint({
                    ...activeBlueprint,
                    product: { ...activeBlueprint.product, differentiator: e.target.value },
                  })
                }
                placeholder="Garantías, soporte, financiación, plazos o ventajas frente a competidores."
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-[#1e2d4a]">
            <button
              type="button"
              onClick={() => setStage('diagnostico')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <span>Ir a Diagnóstico</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STAGE 2 — DIAGNÓSTICO 7 PUNTOS */}
      {currentStageId === 'diagnostico' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Etapa 2 · Diagnóstico e inteligencia de mercado
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Entregable editable en 7 puntos. Se diferencia claramente qué es hecho verificado y qué es hipótesis recomendada por IA.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateSection('investigacion-mercado')}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                Abrir investigación web
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateDiagnosticAi()}
                disabled={aiLoading}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{aiLoading ? 'Analizando…' : 'Generar diagnóstico con IA'}</span>
              </button>
            </div>
          </div>

          {aiError && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <span>{aiError}</span>
              {!user && (
                <button type="button" onClick={() => void onSignIn()} className="underline font-medium">
                  Iniciar sesión
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeBlueprint.diagnostic.items.map((item) => (
              <div
                key={item.key}
                className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {item.basis === 'hecho_verificado' ? 'Hecho verificado' : 'Hipótesis IA'}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={item.value}
                  onChange={(e) => {
                    const nextItems = activeBlueprint.diagnostic.items.map((it) =>
                      it.key === item.key ? { ...it, value: e.target.value } : it,
                    );
                    onUpsertBlueprint({
                      ...activeBlueprint,
                      diagnostic: {
                        ...activeBlueprint.diagnostic,
                        items: nextItems,
                        needsReviewDueToProductChange: false,
                      },
                    });
                  }}
                  placeholder="Escribí o editá este punto para validar tu diagnóstico…"
                  className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-slate-50/50 dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextItems = activeBlueprint.diagnostic.items.map((it) =>
                      it.key === item.key ? { ...it, approved: !it.approved } : it,
                    );
                    onUpsertBlueprint({
                      ...activeBlueprint,
                      diagnostic: {
                        ...activeBlueprint.diagnostic,
                        items: nextItems,
                        needsReviewDueToProductChange: false,
                      },
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    item.approved
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{item.approved ? 'Aprobado' : 'Marcar como revisado'}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1e2d4a]">
            <button
              type="button"
              onClick={() => setStage('producto')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Producto</span>
            </button>
            <button
              type="button"
              onClick={() => setStage('estrategia')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <span>Ir a Estrategia</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STAGE 3 — ESTRATEGIA PUBLICITARIA */}
      {currentStageId === 'estrategia' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Etapa 3 · Estrategia publicitaria y selección de canales
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Definí el objetivo comercial y elegí cómo repartir el esfuerzo entre Meta Ads y Google Ads.
            </p>
          </div>

          {/* Objetivo */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Objetivo principal
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {OBJECTIVE_OPTIONS.map((obj) => {
                const selected = activeBlueprint.strategy.primaryObjective === obj.id;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() =>
                      onUpsertBlueprint({
                        ...activeBlueprint,
                        strategy: {
                          ...activeBlueprint.strategy,
                          primaryObjective: obj.id,
                          needsReviewDueToUpstreamChange: false,
                        },
                      })
                    }
                    className={`text-left p-4 rounded-lg border transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-[#1e2d4a] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {obj.label}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {obj.bestFor}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Canal selector: Meta / Google / Combinada */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Plataformas publicitarias
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {([
                {
                  id: 'meta' as BlueprintChannelChoice,
                  title: 'Meta Ads',
                  subtitle: 'Instagram, Facebook y WhatsApp',
                  role: 'Genera demanda visual, filtra curiosos por inversión mínima y activa remarketing.',
                  icon: Megaphone,
                },
                {
                  id: 'google' as BlueprintChannelChoice,
                  title: 'Google Ads',
                  subtitle: 'Búsqueda, YouTube, Display y PMax',
                  role: 'Captura compradores con intención activa que ya están buscando tu oferta.',
                  icon: Globe,
                },
                {
                  id: 'combinada' as BlueprintChannelChoice,
                  title: 'Estrategia combinada',
                  subtitle: 'Meta Ads + Google Ads',
                  role: 'Equilibra volumen calificado (Meta) con captura de intención directa (Google).',
                  icon: Sparkles,
                },
              ]).map((ch) => {
                const Icon = ch.icon;
                const selected = activeBlueprint.strategy.channelChoice === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      onUpsertBlueprint({
                        ...activeBlueprint,
                        strategy: {
                          ...activeBlueprint.strategy,
                          channelChoice: ch.id,
                          metaSharePct: ch.id === 'meta' ? 100 : ch.id === 'google' ? 0 : 55,
                          googleSharePct: ch.id === 'google' ? 100 : ch.id === 'meta' ? 0 : 45,
                          needsReviewDueToUpstreamChange: false,
                        },
                      })
                    }
                    className={`text-left p-5 rounded-xl border transition-colors space-y-2 ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                        : 'border-slate-200 dark:border-[#1e2d4a] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`h-5 w-5 ${selected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                      {selected && <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {ch.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{ch.subtitle}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 leading-relaxed">
                      {ch.role}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Presupuesto mensual total estimado ({activeBlueprint.product.currency})
              </span>
              <input
                type="text"
                    inputMode="decimal"
                value={activeBlueprint.strategy.totalMonthlyBudget}
                onChange={(e) => {
                  const total = parseMoneyInput(e.target.value);
                  const metaDaily = total > 0 ? Math.round((total * (activeBlueprint.strategy.metaSharePct / 100)) / 30) : '';
                  const googleDaily = total > 0 ? Math.round((total * (activeBlueprint.strategy.googleSharePct / 100)) / 30) : '';
                  onUpsertBlueprint({
                    ...activeBlueprint,
                    strategy: { ...activeBlueprint.strategy, totalMonthlyBudget: e.target.value },
                    metaAds: metaDaily !== '' && !activeBlueprint.metaAds.dailyBudget ? { ...activeBlueprint.metaAds, dailyBudget: String(metaDaily) } : activeBlueprint.metaAds,
                    googleAds: googleDaily !== '' && !activeBlueprint.googleAds.dailyBudget ? { ...activeBlueprint.googleAds, dailyBudget: String(googleDaily) } : activeBlueprint.googleAds,
                  });
                }}
                placeholder="Ej: 1200"
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b] text-slate-900 dark:text-slate-100"
              />
            </label>

            {activeBlueprint.strategy.channelChoice === 'combinada' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Reparto sugerido</span>
                  <span className="font-mono-tabular">
                    Meta {activeBlueprint.strategy.metaSharePct}% · Google {activeBlueprint.strategy.googleSharePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={80}
                  step={5}
                  value={activeBlueprint.strategy.metaSharePct}
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    onUpsertBlueprint({
                      ...activeBlueprint,
                      strategy: {
                        ...activeBlueprint.strategy,
                        metaSharePct: m,
                        googleSharePct: 100 - m,
                      },
                    });
                  }}
                  className="w-full accent-blue-600 mt-2"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-[#1e2d4a]">
            <button
              type="button"
              onClick={() => setStage('diagnostico')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Diagnóstico</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onUpsertBlueprint({
                    ...activeBlueprint,
                    strategy: {
                      ...activeBlueprint.strategy,
                      approved: !activeBlueprint.strategy.approved,
                      needsReviewDueToUpstreamChange: false,
                    },
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors ${
                  activeBlueprint.strategy.approved
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{activeBlueprint.strategy.approved ? 'Estrategia aprobada' : 'Aprobar estrategia'}</span>
              </button>

              {useMeta && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('meta-ads-central')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <span>Configurar Meta Ads</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {useGoogle && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('google-ads')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-[#131e36]"
                >
                  <span>Configurar Google Ads</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* STAGE 4A / 4B / 5 SHORTCUTS */}
      {(currentStageId === 'meta_ads' || currentStageId === 'google_ads' || currentStageId === 'publicacion') && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {currentStageId === 'meta_ads'
              ? 'Etapa 4A · Espacio exclusivo de Meta Ads'
              : currentStageId === 'google_ads'
                ? 'Etapa 4B · Espacio exclusivo de Google Ads'
                : 'Etapa 5 · Revisión integral y lanzamiento'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {currentStageId === 'meta_ads'
              ? 'Configurá los 10 bloques reales de Meta Ads (Objetivo, Estructura, Audiencias, Presupuesto, Ubicaciones, Creatividades, Formularios, Medición, Revisión y Resultados) sin perder tu avance.'
              : currentStageId === 'google_ads'
                ? 'Configurá los 10 bloques de Google Ads (Objetivo, Tipo de campaña, Palabras clave, Audiencias, Pujas, Anuncios, Landing pages, Conversiones, Revisión y Resultados).'
                : 'Revisá el estado real de cada canal antes de confirmar y guardar los borradores en tu organización.'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">Meta Ads</span>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {activeEval.stages.find((s) => s.id === 'meta_ads')?.completionPct ?? 0}%
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {useMeta ? activeBlueprint.metaAds.campaignName : 'No incluido en la estrategia actual.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigateSection('meta-ads-central')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Abrir espacio Meta Ads (10 solapas)</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900 dark:text-white">Google Ads</span>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {activeEval.stages.find((s) => s.id === 'google_ads')?.completionPct ?? 0}%
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {useGoogle ? activeBlueprint.googleAds.campaignName : 'No incluido en la estrategia actual.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigateSection('google-ads')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Abrir espacio Google Ads (10 solapas)</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nota: ninguna campaña se publica externamente ni consume presupuesto sin tu aprobación explícita y sin credenciales API verificadas en Integraciones.
          </p>
        </section>
      )}
    </div>
  );
};

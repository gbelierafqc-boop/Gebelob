import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertTriangle, RefreshCw, SlidersHorizontal, UserCheck } from 'lucide-react';
import {
  CommercialGoalDraft,
  FranchiseDossierRecord,
  LeadCapitalState,
  LeadCategory,
  LeadPipelineStage,
  LeadPriorityLabel,
  LeadScoringWeights,
  LeadVerificationStatus,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  SectorConfigRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  CAPITAL_STATE_LABELS,
  DEFAULT_LEAD_SCORING_WEIGHTS,
  LEAD_CATEGORY_LABELS,
  parseNumericValue,
  scoreLeadCompatibility,
} from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface LeadQualificationViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs?: SectorConfigRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  opportunities?: OpportunityRecord[];
  leads: OrganizationLeadRecord[];
  onSaveLead: (params: {
    existingId?: string;
    lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const PRIORITY_TEXT: Record<LeadPriorityLabel, string> = {
  prioridad_alta: 'Prioridad alta',
  potencial: 'Potencial',
  requiere_seguimiento: 'Seguimiento',
  no_calificado: 'No calificado',
};

const STAGE_TEXT: Record<LeadPipelineStage, string> = {
  nuevo: 'Nuevo',
  pendiente_validacion: 'Pendiente validación',
  en_evaluacion: 'En evaluación',
  calificado: 'Calificado',
  premium: 'Lead PREMIUM',
  en_seguimiento: 'En seguimiento',
  reunion_coordinada: 'Reunión coordinada',
  propuesta_enviada: 'Propuesta enviada',
  negociacion: 'Negociación',
  venta_concretada: 'Venta concretada',
  no_calificado: 'No calificado',
  descartado: 'Descartado',
  sin_respuesta: 'Sin respuesta',
  contactado: 'Contactado',
  en_negociacion: 'En negociación',
  vendido: 'Vendido',
};

const CATEGORY_STYLE: Record<LeadCategory, string> = {
  premium: 'text-emerald-700 dark:text-emerald-400',
  calificado: 'text-blue-600 dark:text-blue-400',
  en_desarrollo: 'text-amber-700 dark:text-amber-400',
  pendiente_validacion: 'text-amber-700 dark:text-amber-400',
  no_calificado: 'text-slate-500 dark:text-slate-400',
  invalido: 'text-red-600 dark:text-red-400',
};

function inferLegacyCategory(lead: OrganizationLeadRecord): LeadCategory {
  if (lead.leadCategory) return lead.leadCategory;
  if (lead.score >= 82) return 'premium';
  if (lead.score >= 62) return 'calificado';
  if (lead.score >= 40) return 'en_desarrollo';
  return 'no_calificado';
}

export const LeadQualificationView: React.FC<LeadQualificationViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs = [],
  franchiseDossiers,
  opportunities = [],
  leads,
  onSaveLead,
  onNavigateSection,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('todos');
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState<string>('goal_draft');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [revenueDraft, setRevenueDraft] = useState<string>('');
  const [showWeightsEditor, setShowWeightsEditor] = useState(false);
  const [weights, setWeights] = useState<LeadScoringWeights>(DEFAULT_LEAD_SCORING_WEIGHTS);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedOpportunity = useMemo(
    () =>
      selectedBenchmarkId.startsWith('opp:')
        ? opportunities.find((o) => `opp:${o.id}` === selectedBenchmarkId) ?? null
        : null,
    [opportunities, selectedBenchmarkId],
  );

  const selectedDossier = useMemo(
    () => franchiseDossiers.find((d) => d.id === selectedBenchmarkId) ?? null,
    [franchiseDossiers, selectedBenchmarkId],
  );

  const selectedSectorConfig = useMemo(
    () =>
      selectedBenchmarkId.startsWith('sector:')
        ? sectorConfigs.find((s) => `sector:${s.id}` === selectedBenchmarkId) ?? null
        : null,
    [sectorConfigs, selectedBenchmarkId],
  );

  const filteredLeads = useMemo(() => {
    return leads
      .filter((l) =>
        categoryFilter === 'todos' ? true : inferLegacyCategory(l) === categoryFilter,
      )
      .sort((a, b) => b.score - a.score);
  }, [leads, categoryFilter]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Etapa 3 · Motor de Calificación de Leads"
        moduleTitle="Calificación de Leads"
        moduleDescription="Clasificá compradores de 0 a 100 según capacidad económica real, liquidez, cumplimiento obligatorio e interés genuino."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const activeLead =
    filteredLeads.find((l) => l.id === selectedLeadId) ?? filteredLeads[0] ?? null;

  const handleUpdateLeadFields = async (
    lead: OrganizationLeadRecord,
    updates: Partial<
      Pick<
        OrganizationLeadRecord,
        'verificationStatus' | 'pipelineStage' | 'closedRevenue' | 'capitalState' | 'linkedOpportunityId'
      >
    >,
  ) => {
    if (!canEdit) return;
    setSavingId(lead.id);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const nextVerification = updates.verificationStatus ?? lead.verificationStatus;
      const nextCapitalState: LeadCapitalState =
        updates.capitalState ?? lead.capitalState ?? 'no_informado';
      const leadOpportunity =
        selectedOpportunity ??
        opportunities.find((o) => o.id === (updates.linkedOpportunityId ?? lead.linkedOpportunityId)) ??
        null;

      const scoring = scoreLeadCompatibility({
        fullName: lead.fullName,
        email: lead.email,
        phone: lead.phone,
        declaredBudget: lead.declaredBudget,
        capitalState: nextCapitalState,
        urgency: lead.urgency,
        location: lead.location,
        originChannel: lead.originChannel,
        verificationStatus: nextVerification,
        consentRecorded: lead.consentRecorded,
        goalDraft,
        sectorId: selectedSectorConfig?.id ?? leadOpportunity?.sectorId ?? lead.sectorId,
        sectorConfigs,
        opportunity: leadOpportunity,
        weights,
        overrideMin: selectedDossier
          ? parseNumericValue(selectedDossier.investmentMin)
          : selectedSectorConfig?.useBudgetRange
            ? parseNumericValue(selectedSectorConfig.minBudget)
            : undefined,
        overrideMax: selectedDossier
          ? parseNumericValue(selectedDossier.investmentMax)
          : selectedSectorConfig?.useBudgetRange
            ? parseNumericValue(selectedSectorConfig.maxBudget)
            : undefined,
      });

      await onSaveLead({
        existingId: lead.id,
        lead: {
          fullName: lead.fullName,
          email: lead.email,
          phone: lead.phone,
          sectorId: lead.sectorId,
          location: lead.location,
          declaredBudget: lead.declaredBudget,
          currency: lead.currency,
          urgency: lead.urgency,
          originChannel: lead.originChannel,
          campaignId: lead.campaignId,
          consentRecorded: lead.consentRecorded,
          verificationStatus: nextVerification,
          pipelineStage: updates.pipelineStage ?? lead.pipelineStage,
          closedRevenue: updates.closedRevenue ?? lead.closedRevenue,
          score: scoring.score,
          priorityLabel: scoring.priorityLabel,
          scoreBreakdown: scoring.scoreBreakdown,
          notes: lead.notes,
          linkedOpportunityId: leadOpportunity?.id ?? lead.linkedOpportunityId ?? '',
          capitalState: nextCapitalState,
          leadCategory: scoring.leadCategory,
          meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
          disqualificationReason: scoring.disqualificationReason,
          missingData: scoring.missingData,
          confidenceLevel: scoring.confidenceLevel,
          evaluatedAt: scoring.evaluatedAt,
          interestNotes: lead.interestNotes,
          assignedToEmail: lead.assignedToEmail,
          nextAction: lead.nextAction,
          nextActionDate: lead.nextActionDate,
          tags: lead.tags,
          communications: lead.communications,
        },
      });
      setStatusMsg(
        `Lead "${lead.fullName}" recalificado: ${scoring.score}/100 (${LEAD_CATEGORY_LABELS[scoring.leadCategory]}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el lead.');
    } finally {
      setSavingId(null);
    }
  };

  const premiumCount = leads.filter((l) => inferLegacyCategory(l) === 'premium').length;
  const qualifiedCount = leads.filter((l) => inferLegacyCategory(l) === 'calificado').length;
  const closedSalesCount = leads.filter(
    (l) => l.pipelineStage === 'vendido' || l.pipelineStage === 'venta_concretada',
  ).length;
  const totalWeightsSum =
    weights.economicCapacity +
    weights.realInterest +
    weights.requirementsMatch +
    weights.purchaseUrgency +
    weights.dataCoherence +
    weights.locationAndConsent;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 3 · Calificación económica real de 0 a 100 (§5–§8)
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Compradores Calificados'
              : 'Motor de Calificación de Leads'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Evaluá liquidez real, cumplimiento de requisitos obligatorios y coherencia de datos frente a cada oportunidad, franquicia o rubro con pesos configurables.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2 shrink-0">
          <div>
            <label
              htmlFor="qualification-benchmark"
              className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
            >
              Parámetro de evaluación económica
            </label>
            <select
              id="qualification-benchmark"
              value={selectedBenchmarkId}
              onChange={(e) => setSelectedBenchmarkId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="goal_draft">Borrador comercial activo</option>
              {opportunities.map((o) => (
                <option key={o.id} value={`opp:${o.id}`}>
                  Oportunidad: {o.title} (Mín. {o.currency} {o.mandatoryMinimumCapital.toLocaleString('es-AR')})
                </option>
              ))}
              {franchiseDossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  Franquicia: {d.franchiseName} ({d.currency} {d.investmentMin}–{d.investmentMax})
                </option>
              ))}
              {sectorConfigs
                .filter((s) => s.useBudgetRange && (s.minBudget || s.maxBudget))
                .map((s) => (
                  <option key={s.id} value={`sector:${s.id}`}>
                    Rubro: {s.name} ({s.minBudget || '0'}–{s.maxBudget || '∞'})
                  </option>
                ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowWeightsEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Ponderación ({totalWeightsSum}%)</span>
          </button>
        </div>
      </section>

      {showWeightsEditor && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-50">
                Ponderación configurable del scoring (se normaliza a 100 pts)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                El incumplimiento del capital mínimo obligatorio aplica bloqueo automático sin importar el resto del puntaje.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWeights(DEFAULT_LEAD_SCORING_WEIGHTS)}
              className="text-xs font-medium text-blue-600 dark:text-blue-400"
            >
              Restaurar estándar (35/20/20/10/10/5)
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {(
              [
                ['economicCapacity', 'Capacidad económica'],
                ['realInterest', 'Interés real'],
                ['requirementsMatch', 'Requisitos obligatorios'],
                ['purchaseUrgency', 'Plazo / Urgencia'],
                ['dataCoherence', 'Coherencia / Respaldo'],
                ['locationAndConsent', 'Ubicación / Origen'],
              ] as Array<[keyof LeadScoringWeights, string]>
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[key]}
                  onChange={(e) =>
                    setWeights((prev) => ({
                      ...prev,
                      [key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total leads</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {leads.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Leads PREMIUM</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {premiumCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Calificados</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-blue-600 dark:text-blue-400">
            {qualifiedCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ventas concretadas</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {closedSalesCount}
          </div>
        </div>
      </section>

      {(errorMsg || statusMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm ${
            errorMsg
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {errorMsg ?? statusMsg}
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Ranking por clasificación comercial
            </h2>
            <select
              aria-label="Filtrar por categoría"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="todos">Todas las categorías</option>
              {(Object.keys(LEAD_CATEGORY_LABELS) as LeadCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {LEAD_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
              No hay leads registrados en esta categoría. Ingresá prospectos desde Base Inteligente, Formularios Inteligentes o Centro de Captación.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {filteredLeads.map((lead) => {
                const isSelected = activeLead?.id === lead.id;
                const cat = inferLegacyCategory(lead);
                return (
                  <li key={lead.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(lead.id);
                        setRevenueDraft(lead.closedRevenue ? String(lead.closedRevenue) : '');
                      }}
                      className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
                        isSelected
                          ? 'bg-slate-100 dark:bg-[#131e36]/70'
                          : 'hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {lead.fullName}
                          </span>
                          {lead.meetsMandatoryRequirements === false && (
                            <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                              Bloqueo mínimo
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {lead.currency} {lead.declaredBudget.toLocaleString('es-AR')} ·{' '}
                          {lead.capitalState
                            ? CAPITAL_STATE_LABELS[lead.capitalState]
                            : 'Liquidez no informada'}{' '}
                          · {STAGE_TEXT[lead.pipelineStage] ?? lead.pipelineStage}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-tabular text-base font-semibold text-slate-900 dark:text-slate-50">
                          {lead.score}/100
                        </div>
                        <div className={`text-[11px] font-medium ${CATEGORY_STYLE[cat]}`}>
                          {LEAD_CATEGORY_LABELS[cat] || PRIORITY_TEXT[lead.priorityLabel]}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          {!activeLead ? (
            <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-slate-400" />
              <span>Seleccioná un contacto para revisar su calificación económica, faltantes y estado comercial.</span>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-[#1e2d4a] pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {activeLead.fullName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeLead.email || 'Sin correo'} · {activeLead.phone || 'Sin teléfono'}
                  </p>
                  <div className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Categoría:{' '}
                    <span className={CATEGORY_STYLE[inferLegacyCategory(activeLead)]}>
                      {LEAD_CATEGORY_LABELS[inferLegacyCategory(activeLead)]}
                    </span>{' '}
                    · Confianza: {activeLead.confidenceLevel ?? 'medio'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-tabular text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {activeLead.score}
                  </div>
                  <div className="text-[11px] text-slate-500">sobre 100</div>
                </div>
              </div>

              {activeLead.meetsMandatoryRequirements === false && (
                <div className="rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Incumplimiento de requisito mínimo obligatorio</div>
                    <div>{activeLead.disqualificationReason || 'Capital o requisitos debajo del mínimo requerido.'}</div>
                  </div>
                </div>
              )}

              {activeLead.missingData && activeLead.missingData.length > 0 && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <div className="font-semibold">Datos faltantes para verificación completa:</div>
                  <div>{activeLead.missingData.join(' · ')}</div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Desglose objetivo del puntaje
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  {activeLead.scoreBreakdown.map((reason, idx) => (
                    <li key={idx}>• {reason}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Estado real del capital (8 niveles de liquidez)
                  </label>
                  <select
                    disabled={!canEdit || savingId === activeLead.id}
                    value={activeLead.capitalState ?? 'no_informado'}
                    onChange={(e) =>
                      handleUpdateLeadFields(activeLead, {
                        capitalState: e.target.value as LeadCapitalState,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(CAPITAL_STATE_LABELS) as LeadCapitalState[]).map((stateKey) => (
                      <option key={stateKey} value={stateKey}>
                        {CAPITAL_STATE_LABELS[stateKey]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nivel de verificación
                    </label>
                    <select
                      disabled={!canEdit || savingId === activeLead.id}
                      value={activeLead.verificationStatus}
                      onChange={(e) =>
                        handleUpdateLeadFields(activeLead, {
                          verificationStatus: e.target.value as LeadVerificationStatus,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="declarado">Declarado</option>
                      <option value="corroborado">Corroborado</option>
                      <option value="formalmente_verificado">Formalmente verificado</option>
                      <option value="inferido">Inferido</option>
                      <option value="verificado">Verificado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Etapa comercial
                    </label>
                    <select
                      disabled={!canEdit || savingId === activeLead.id}
                      value={activeLead.pipelineStage}
                      onChange={(e) =>
                        handleUpdateLeadFields(activeLead, {
                          pipelineStage: e.target.value as LeadPipelineStage,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="nuevo">Nuevo</option>
                      <option value="pendiente_validacion">Pendiente validación</option>
                      <option value="en_evaluacion">En evaluación</option>
                      <option value="calificado">Calificado</option>
                      <option value="premium">Lead PREMIUM</option>
                      <option value="en_seguimiento">En seguimiento</option>
                      <option value="reunion_coordinada">Reunión coordinada</option>
                      <option value="propuesta_enviada">Propuesta enviada</option>
                      <option value="negociacion">Negociación</option>
                      <option value="venta_concretada">Venta concretada</option>
                      <option value="no_calificado">No calificado</option>
                      <option value="sin_respuesta">Sin respuesta</option>
                      <option value="descartado">Descartado</option>
                      <option value="contactado">Contactado (legado)</option>
                      <option value="en_negociacion">En negociación (legado)</option>
                      <option value="vendido">Vendido (legado)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Facturación real cerrada ({activeLead.currency})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!canEdit}
                    value={revenueDraft}
                    onChange={(e) => setRevenueDraft(e.target.value)}
                    placeholder={String(activeLead.closedRevenue || 0)}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!canEdit || savingId === activeLead.id}
                    onClick={() =>
                      handleUpdateLeadFields(activeLead, {
                        closedRevenue: parseNumericValue(revenueDraft),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Recalcular y guardar</span>
                  </button>
                </div>
                {activeLead.evaluatedAt && (
                  <div className="text-[11px] text-slate-500">
                    Última evaluación: {new Date(activeLead.evaluatedAt).toLocaleString('es-AR')}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

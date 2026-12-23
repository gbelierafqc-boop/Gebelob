import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Briefcase,
  CheckCircle2,
  Edit3,
  FileText,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  AdCampaignRecord,
  CommercialGoalDraft,
  CurrencyCode,
  DirectorPlaybookRecord,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  FranchiseDossierRecord,
  NavigationSectionId,
  OpportunityRecord,
  OpportunityStatus,
  OpportunityType,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import { detectOutdatedConfigsForOpportunities } from '../../utils/operationalMemorySync';
import { OrgAccessGuard } from './OrgAccessGuard';

interface OpportunitiesViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  experienceProfile?: ExperienceProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  opportunities: OpportunityRecord[];
  smartForms?: SmartFormRecord[];
  campaigns?: AdCampaignRecord[];
  experienceSessions?: ExperienceSessionRecord[];
  directorPlaybooks?: DirectorPlaybookRecord[];
  onSaveSmartForm?: (params: {
    existingId?: string;
    form: Omit<
      SmartFormRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onSaveOpportunity: (params: {
    existingId?: string;
    opportunity: Omit<
      OpportunityRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const TYPE_LABELS: Record<OpportunityType, string> = {
  producto: 'Producto',
  servicio: 'Servicio',
  negocio: 'Negocio en marcha',
  franquicia: 'Franquicia',
  proyecto: 'Proyecto / Desarrollo',
  inmueble: 'Inmueble',
  otro: 'Otra oportunidad',
};

const STATUS_LABELS: Record<OpportunityStatus, string> = {
  borrador: 'Borrador',
  activa: 'Activa',
  pausada: 'Pausada',
  cerrada: 'Cerrada',
};

const STATUS_STYLE: Record<OpportunityStatus, string> = {
  borrador: 'text-slate-600 dark:text-slate-400',
  activa: 'text-emerald-700 dark:text-emerald-400',
  pausada: 'text-amber-700 dark:text-amber-400',
  cerrada: 'text-red-700 dark:text-red-400',
};

function parseLines(text: string): string[] {
  return text
    .split(/\n|,|;/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseNumericInput(val: string): number {
  const cleaned = val.replace(/[^0-9.]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export const OpportunitiesView: React.FC<OpportunitiesViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  experienceProfile = profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs,
  franchiseDossiers,
  opportunities,
  smartForms = [],
  campaigns = [],
  experienceSessions = [],
  directorPlaybooks = [],
  onSaveSmartForm,
  onSaveOpportunity,
  onNavigateSection,
}) => {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [filterStatus, setFilterStatus] = useState<'todas' | OpportunityStatus>('todas');
  const [filterType, setFilterType] = useState<'todos' | OpportunityType>('todos');
  const [buyerCapital, setBuyerCapital] = useState<string>('');
  const [buyerNeedsFinancing, setBuyerNeedsFinancing] = useState(false);

  const [title, setTitle] = useState('');
  const [opportunityType, setOpportunityType] = useState<OpportunityType>('franquicia');
  const [sectorId, setSectorId] = useState<string>(goalDraft.sectorId || 'franquicias');
  const [subSector, setSubSector] = useState('');
  const [locationScope, setLocationScope] = useState(goalDraft.locationScope || '');
  const [currency, setCurrency] = useState<CurrencyCode>(
    activeOrg?.defaultCurrency ?? goalDraft.currency ?? 'USD',
  );
  const [salePrice, setSalePrice] = useState('0');
  const [initialInvestment, setInitialInvestment] = useState('0');
  const [mandatoryMinimumCapital, setMandatoryMinimumCapital] = useState('0');
  const [maximumInvestment, setMaximumInvestment] = useState('0');
  const [additionalCosts, setAdditionalCosts] = useState('');
  const [setupCosts, setSetupCosts] = useState('');
  const [operatingExpensesEstimated, setOperatingExpensesEstimated] = useState('');
  const [financingAvailable, setFinancingAvailable] = useState(false);
  const [financingConditions, setFinancingConditions] = useState('');
  const [mandatoryReqText, setMandatoryReqText] = useState('');
  const [negotiableReqText, setNegotiableReqText] = useState('');
  const [desirableReqText, setDesirableReqText] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState('Disponible para evaluación');
  const [commercialConditions, setCommercialConditions] = useState('');
  const [documentationSummary, setDocumentationSummary] = useState('');
  const [mediaRefText, setMediaRefText] = useState('');
  const [linkedDossierId, setLinkedDossierId] = useState('');
  const [status, setStatus] = useState<OpportunityStatus>('activa');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sectorOptions = useMemo(() => {
    const base = INITIAL_INDUSTRY_SECTORS.map((s) => ({ id: s.id, name: s.name }));
    const custom = sectorConfigs
      .filter((sc) => !base.some((b) => b.id === sc.id))
      .map((sc) => ({ id: sc.id, name: `${sc.name} (Personalizado)` }));
    return [...base, ...custom];
  }, [sectorConfigs]);

  const [syncingFormId, setSyncingFormId] = useState<string | null>(null);

  const driftAlerts = useMemo(
    () =>
      detectOutdatedConfigsForOpportunities({
        opportunities,
        smartForms,
        campaigns,
        experienceSessions,
        directorPlaybooks,
      }),
    [campaigns, directorPlaybooks, experienceSessions, opportunities, smartForms],
  );

  const filteredOpportunities = useMemo(() => {
    return opportunities.filter((opp) => {
      if (filterStatus !== 'todas' && opp.status !== filterStatus) return false;
      if (filterType !== 'todos' && opp.opportunityType !== filterType) return false;
      return true;
    });
  }, [opportunities, filterStatus, filterType]);

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setOpportunityType('producto');
    setSectorId(goalDraft.sectorId || 'inmobiliario');
    setSubSector('');
    setLocationScope(goalDraft.locationScope || '');
    setCurrency(activeOrg?.defaultCurrency ?? goalDraft.currency ?? 'USD');
    setSalePrice('0');
    setInitialInvestment('0');
    setMandatoryMinimumCapital('0');
    setMaximumInvestment('0');
    setAdditionalCosts('');
    setSetupCosts('');
    setOperatingExpensesEstimated('');
    setFinancingAvailable(false);
    setFinancingConditions('');
    setMandatoryReqText('');
    setNegotiableReqText('');
    setDesirableReqText('');
    setAvailabilityStatus('Disponible');
    setCommercialConditions('');
    setDocumentationSummary('');
    setMediaRefText('');
    setLinkedDossierId('');
    setStatus('activa');
  };

  const loadForEdit = (opp: OpportunityRecord) => {
    setEditingId(opp.id);
    setTitle(opp.title);
    setOpportunityType(opp.opportunityType);
    setSectorId(opp.sectorId);
    setSubSector(opp.subSector);
    setLocationScope(opp.locationScope);
    setCurrency(opp.currency);
    setSalePrice(String(opp.salePrice));
    setInitialInvestment(String(opp.initialInvestment));
    setMandatoryMinimumCapital(String(opp.mandatoryMinimumCapital));
    setMaximumInvestment(String(opp.maximumInvestment));
    setAdditionalCosts(opp.additionalCosts);
    setSetupCosts(opp.setupCosts);
    setOperatingExpensesEstimated(opp.operatingExpensesEstimated);
    setFinancingAvailable(opp.financingAvailable);
    setFinancingConditions(opp.financingConditions);
    setMandatoryReqText(opp.mandatoryRequirements.join('\n'));
    setNegotiableReqText(opp.negotiableRequirements.join('\n'));
    setDesirableReqText(opp.desirableRequirements.join('\n'));
    setAvailabilityStatus(opp.availabilityStatus);
    setCommercialConditions(opp.commercialConditions);
    setDocumentationSummary(opp.documentationSummary);
    setMediaRefText(opp.mediaReferences.join('\n'));
    setLinkedDossierId(opp.linkedDossierId);
    setStatus(opp.status);
    setFeedback(null);
    setErrorMsg(null);
  };

  const handlePrefillFromDossier = (dossierId: string) => {
    const dossier = franchiseDossiers.find((d) => d.id === dossierId);
    if (!dossier) return;
    setEditingId(undefined);
    setTitle(dossier.franchiseName);
    setOpportunityType('franquicia');
    setSectorId(dossier.detectedSectorId || 'franquicias');
    setSubSector(dossier.detectedSubSector || '');
    setLocationScope(dossier.territoryScope || '');
    setCurrency(dossier.currency);
    const minCap = parseNumericInput(dossier.investmentMin);
    const maxCap = parseNumericInput(dossier.investmentMax);
    setInitialInvestment(String(minCap));
    setMandatoryMinimumCapital(String(minCap));
    setMaximumInvestment(String(maxCap > minCap ? maxCap : minCap));
    setMandatoryReqText(
      [
        `Capital líquido mínimo: ${dossier.currency} ${minCap.toLocaleString('es-AR')}`,
        ...dossier.disqualificationSignals.slice(0, 3),
      ].join('\n'),
    );
    setDocumentationSummary(
      `${dossier.valueProposition}\n\nPerfil de inversor ideal: ${dossier.idealInvestorProfile}`.trim(),
    );
    setLinkedDossierId(dossier.id);
    setStatus('activa');
    setFeedback(`Datos precargados desde el dossier "${dossier.franchiseName}". Revisá los requisitos y guardá para publicar.`);
  };

  const handlePrefillFromDraft = () => {
    setEditingId(undefined);
    setTitle(goalDraft.offeringName || 'Oportunidad principal');
    setOpportunityType(goalDraft.sectorId === 'franquicias' ? 'franquicia' : 'negocio');
    setSectorId(goalDraft.sectorId || 'personalizado');
    setSubSector(goalDraft.customSectorName || '');
    setLocationScope(goalDraft.locationScope || '');
    setCurrency(goalDraft.currency || activeOrg?.defaultCurrency || 'USD');
    const ticket = parseNumericInput(goalDraft.estimatedTicket);
    const minB = parseNumericInput(goalDraft.budgetMin);
    const maxB = parseNumericInput(goalDraft.budgetMax);
    setSalePrice(String(ticket));
    setInitialInvestment(String(minB || ticket));
    setMandatoryMinimumCapital(String(minB || ticket));
    setMaximumInvestment(String(maxB || minB || ticket));
    setDocumentationSummary(goalDraft.commercialObjective || '');
    setFeedback('Datos precargados desde tu objetivo comercial inicial.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || title.trim().length < 2) return;
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const savedId = await onSaveOpportunity({
        existingId: editingId,
        opportunity: {
          title: title.trim(),
          opportunityType,
          sectorId,
          subSector: subSector.trim(),
          locationScope: locationScope.trim(),
          currency,
          salePrice: Number(salePrice) || 0,
          initialInvestment: Number(initialInvestment) || 0,
          mandatoryMinimumCapital: Number(mandatoryMinimumCapital) || 0,
          maximumInvestment: Number(maximumInvestment) || 0,
          additionalCosts: additionalCosts.trim(),
          setupCosts: setupCosts.trim(),
          operatingExpensesEstimated: operatingExpensesEstimated.trim(),
          financingAvailable,
          financingConditions: financingAvailable ? financingConditions.trim() : '',
          mandatoryRequirements: parseLines(mandatoryReqText),
          negotiableRequirements: parseLines(negotiableReqText),
          desirableRequirements: parseLines(desirableReqText),
          availabilityStatus: availabilityStatus.trim(),
          commercialConditions: commercialConditions.trim(),
          documentationSummary: documentationSummary.trim(),
          mediaReferences: parseLines(mediaRefText),
          linkedDossierId,
          status,
        },
      });
      if (savedId) {
        setFeedback(
          editingId
            ? `Oportunidad "${title.trim()}" actualizada en el catálogo comercial.`
            : `Oportunidad "${title.trim()}" publicada y vinculada al motor de calificación.`,
        );
        resetForm();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la oportunidad.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Etapa 2 · Motor Comercial de Oportunidades"
        moduleTitle="Oportunidades y Ofertas"
        moduleDescription="Publicá productos, servicios, negocios y franquicias con su inversión inicial, capital mínimo obligatorio, financiación y requisitos."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 2 · Motor comercial multirrubro y catálogo de oportunidades
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Publicaciones, precios y requisitos de compra'
              : 'Motor comercial de oportunidades, franquicias y ofertas'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Definí cada producto, servicio, negocio o franquicia con su inversión inicial, capital mínimo obligatorio, gastos de puesta en marcha, financiación y requisitos para filtrar compradores reales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('lector-documentos')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Subir archivos y analizar con IA</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('calificacion-leads')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Ir a calificación</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('estudio-publicitario')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Dossiers y anuncios</span>
          </button>
        </div>
      </section>

        {(feedback || errorMsg) && (
          <div
            role={errorMsg ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 text-sm ${
              errorMsg
                ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {errorMsg ?? feedback}
          </div>
        )}

        {driftAlerts.length > 0 && (
          <section className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Memoria operativa reactiva · Impacto detectado ({driftAlerts.length})
                </div>
                <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                  Cambios recientes en oportunidades dejaron formularios, campañas o planes vinculados con valores desactualizados.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {driftAlerts.map((alert) => {
                const targetForm =
                  alert.targetType === 'formulario'
                    ? smartForms.find((f) => f.id === alert.targetId)
                    : undefined;
                return (
                  <div
                    key={alert.id}
                    className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#0e1629] p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {alert.targetName}
                      </span>
                      <span className="font-mono-tabular text-[11px] font-semibold text-amber-700 dark:text-amber-300 uppercase">
                        {alert.targetType} · {alert.severity}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {alert.driftReason}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">{alert.recommendedFix}</span>
                      {targetForm && onSaveSmartForm && canEdit ? (
                        <button
                          type="button"
                          disabled={syncingFormId === targetForm.id}
                          onClick={async () => {
                            setSyncingFormId(targetForm.id);
                            setErrorMsg(null);
                            try {
                              await onSaveSmartForm({
                                existingId: targetForm.id,
                                form: {
                                  title: targetForm.title,
                                  linkedOpportunityId: targetForm.linkedOpportunityId,
                                  sectorId: targetForm.sectorId,
                                  showMinimumInvestment: targetForm.showMinimumInvestment,
                                  minimumInvestmentDisplay: alert.expectedMinDisplay,
                                  introMessage: targetForm.introMessage,
                                  questions: targetForm.questions,
                                  conditionalRules: targetForm.conditionalRules,
                                  requireEmailValidation: targetForm.requireEmailValidation,
                                  requirePhoneValidation: targetForm.requirePhoneValidation,
                                  active: targetForm.active,
                                  submissionsCount: targetForm.submissionsCount,
                                },
                              });
                              setFeedback(
                                `Formulario "${targetForm.title}" sincronizado a ${alert.expectedMinDisplay}.`,
                              );
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error
                                  ? err.message
                                  : 'No se pudo sincronizar el formulario.',
                              );
                            } finally {
                              setSyncingFormId(null);
                            }
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium rounded bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
                        >
                          {syncingFormId === targetForm.id
                            ? 'Sincronizando...'
                            : 'Sincronizar formulario'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateSection(
                              alert.targetType === 'campana'
                                ? 'meta-ads-central'
                                : alert.targetType === 'director'
                                  ? 'director-publicitario'
                                  : 'hacelo-por-mi',
                            )
                          }
                          className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Revisar módulo →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {experienceProfile === 'inversor' ? (
          <section className="space-y-6">
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    Explorador de oportunidades y compatibilidad financiera
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Filtrá por tu capital disponible y condiciones de pago. Solo se muestran oportunidades activas con permisos de publicación vigentes.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={buyerCapital}
                    onChange={(e) => setBuyerCapital(e.target.value)}
                    placeholder="Capital disponible (ej. 50000)"
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={buyerNeedsFinancing}
                      onChange={(e) => setBuyerNeedsFinancing(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Requiero financiación</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {opportunities
                  .filter((o) => o.status === 'activa')
                  .filter((o) => (buyerNeedsFinancing ? o.financingAvailable : true))
                  .map((opp) => {
                    const capVal = parseNumericInput(buyerCapital);
                    const compatible =
                      !buyerCapital.trim() || capVal >= opp.mandatoryMinimumCapital;
                    return (
                      <div
                        key={opp.id}
                        className="p-5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/50 dark:bg-[#070d1b]/40 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {opp.title}
                            </h3>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {TYPE_LABELS[opp.opportunityType]} · {opp.locationScope || 'Regional'}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold ${
                              compatible
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {!buyerCapital.trim()
                              ? 'Ingresá tu capital'
                              : compatible
                                ? 'Compatible'
                                : 'Capital insuficiente'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="text-slate-500">Capital mín. obligatorio</div>
                            <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                              {opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Financiación</div>
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {opp.financingAvailable
                                ? opp.financingConditions || 'Disponible'
                                : 'No disponible'}
                            </div>
                          </div>
                        </div>

                        {opp.mandatoryRequirements.length > 0 && (
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            <strong>Requisitos obligatorios:</strong>{' '}
                            {opp.mandatoryRequirements.join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </section>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Multi-Opportunity Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  {editingId ? 'Editar oportunidad comercial' : 'Nueva publicación / oportunidad'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  El capital mínimo obligatorio bloquea automáticamente la calificación positiva de prospectos sin respaldo.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {goalDraft.offeringName && (
                  <button
                    type="button"
                    onClick={handlePrefillFromDraft}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131e36]"
                  >
                    Traer objetivo inicial
                  </button>
                )}
                {franchiseDossiers.length > 0 && (
                  <select
                    aria-label="Importar desde dossier de franquicia"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handlePrefillFromDossier(e.target.value);
                    }}
                    className="rounded-md border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value="">Importar desde dossier...</option>
                    {franchiseDossiers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.franchiseName} ({d.detectedSectorName})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre de la oportunidad / oferta
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  disabled={!canEdit}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej.: Franquicia Café Urbano Zona Norte / Maquinaria CNC"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tipo de publicación
                </label>
                <select
                  disabled={!canEdit}
                  value={opportunityType}
                  onChange={(e) => setOpportunityType(e.target.value as OpportunityType)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {Object.entries(TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rubro principal
                </label>
                <select
                  disabled={!canEdit}
                  value={sectorId}
                  onChange={(e) => setSectorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {sectorOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subrubro o especialidad
                </label>
                <input
                  type="text"
                  maxLength={120}
                  disabled={!canEdit}
                  value={subSector}
                  onChange={(e) => setSubSector(e.target.value)}
                  placeholder="Ej.: Cafetería de especialidad"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ubicación / Cobertura
                </label>
                <input
                  type="text"
                  maxLength={160}
                  disabled={!canEdit}
                  value={locationScope}
                  onChange={(e) => setLocationScope(e.target.value)}
                  placeholder="Ej.: CABA, GBA y Córdoba"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Economic Thresholds */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/60 dark:bg-[#070d1b]/40 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Estructura económica y capital mínimo obligatorio
                </div>
                <select
                  aria-label="Moneda de la oportunidad"
                  disabled={!canEdit}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="rounded-md border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                >
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                  <option value="EUR">EUR</option>
                  <option value="MXN">MXN</option>
                  <option value="BRL">BRL</option>
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Precio de venta
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Inversión inicial
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={initialInvestment}
                    onChange={(e) => setInitialInvestment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 dark:text-blue-400 mb-1">
                    Capital mín. obligatorio
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={mandatoryMinimumCapital}
                    onChange={(e) => setMandatoryMinimumCapital(e.target.value)}
                    className="w-full rounded-lg border border-blue-400 dark:border-blue-600 bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Inversión máxima / techo
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={maximumInvestment}
                    onChange={(e) => setMaximumInvestment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Costos adicionales
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    disabled={!canEdit}
                    value={additionalCosts}
                    onChange={(e) => setAdditionalCosts(e.target.value)}
                    placeholder="Ej.: Canon ingreso / escribanía"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Gastos instalación / puesta en marcha
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    disabled={!canEdit}
                    value={setupCosts}
                    onChange={(e) => setSetupCosts(e.target.value)}
                    placeholder="Ej.: Obra civil + stock inicial"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Gastos operativos estimados
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    disabled={!canEdit}
                    value={operatingExpensesEstimated}
                    onChange={(e) => setOperatingExpensesEstimated(e.target.value)}
                    placeholder="Ej.: USD 3.200 / mes"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-[#1e2d4a] space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={financingAvailable}
                    onChange={(e) => setFinancingAvailable(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Acepta financiación o pago en cuotas</span>
                </label>
                {financingAvailable && (
                  <input
                    type="text"
                    maxLength={500}
                    disabled={!canEdit}
                    value={financingConditions}
                    onChange={(e) => setFinancingConditions(e.target.value)}
                    placeholder="Ej.: 50% contado + 12 cuotas fijas con garantía real"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            {/* Structured Requirements */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Requisitos obligatorios (uno por línea)
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={mandatoryReqText}
                  onChange={(e) => setMandatoryReqText(e.target.value)}
                  placeholder="Capital disponible comprobable&#10;Dedicación o socio operador"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Requisitos negociables
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={negotiableReqText}
                  onChange={(e) => setNegotiableReqText(e.target.value)}
                  placeholder="Plazo de apertura&#10;Mix de stock inicial"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Requisitos deseables
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={desirableReqText}
                  onChange={(e) => setDesirableReqText(e.target.value)}
                  placeholder="Experiencia comercial previa&#10;Local propio en zona céntrica"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Disponibilidad / Cupos
                </label>
                <input
                  type="text"
                  maxLength={120}
                  disabled={!canEdit}
                  value={availabilityStatus}
                  onChange={(e) => setAvailabilityStatus(e.target.value)}
                  placeholder="Ej.: 4 plazas exclusivas disponibles"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estado de publicación
                </label>
                <select
                  disabled={!canEdit}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OpportunityStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="activa">Activa</option>
                  <option value="borrador">Borrador</option>
                  <option value="pausada">Pausada</option>
                  <option value="cerrada">Cerrada</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Condiciones comerciales y alcance
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                disabled={!canEdit}
                value={commercialConditions}
                onChange={(e) => setCommercialConditions(e.target.value)}
                placeholder="Exclusividad territorial, contrato, plazos de entrega o garantías..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Documentación y descripción integral
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  disabled={!canEdit}
                  value={documentationSummary}
                  onChange={(e) => setDocumentationSummary(e.target.value)}
                  placeholder="Propuesta de valor, ficha técnica o resumen ejecutivo..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Referencias de fotos, videos o PDFs (una por línea)
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={mediaRefText}
                  onChange={(e) => setMediaRefText(e.target.value)}
                  placeholder="https://... (catálogo, video o dossier)"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={!canEdit || saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {saving
                    ? 'Guardando...'
                    : editingId
                      ? 'Actualizar oportunidad'
                      : 'Publicar oportunidad'}
                </span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131e36]"
                >
                  Cancelar edición
                </button>
              )}
            </div>
          </form>

          {/* Right: Multi-Opportunity Catalog */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    Oportunidades publicadas ({filteredOpportunities.length})
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filtrar por tipo"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as 'todos' | OpportunityType)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="todos">Todos los tipos</option>
                  {Object.entries(TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filtrar por estado"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'todas' | OpportunityStatus)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="todas">Todos los estados</option>
                  {Object.entries(STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredOpportunities.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-[#1e2d4a]">
                  Todavía no hay oportunidades cargadas con ese filtro. Creá tu primera oferta o importala desde un dossier.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a] border-t border-slate-200 dark:border-[#1e2d4a]">
                  {filteredOpportunities.map((opp) => (
                    <li key={opp.id} className="py-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {opp.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                            <span>{TYPE_LABELS[opp.opportunityType]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{opp.sectorId}</span>
                            {opp.locationScope && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{opp.locationScope}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <span className={`text-xs font-medium shrink-0 ${STATUS_STYLE[opp.status]}`}>
                          {STATUS_LABELS[opp.status]}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] rounded-lg p-2.5">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Capital mín. obligatorio
                          </div>
                          <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                            {opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {opp.salePrice > 0 ? 'Precio / Inversión' : 'Rango máximo'}
                          </div>
                          <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                            {opp.currency}{' '}
                            {(opp.salePrice > 0
                              ? opp.salePrice
                              : opp.maximumInvestment || opp.initialInvestment
                            ).toLocaleString('es-AR')}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            {opp.mandatoryRequirements.length} obligatorios
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3 w-3" />
                            {opp.financingAvailable ? 'Con financiación' : 'Solo contado'}
                          </span>
                          {opp.linkedDossierId && (
                            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                              <FileText className="h-3 w-3" />
                              Dossier vinculado
                            </span>
                          )}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => loadForEdit(opp)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
        )}
    </div>
  );
};

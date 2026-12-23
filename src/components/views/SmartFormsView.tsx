import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Eye,
  FileSearch,
  Globe,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  getPublicFunnelId,
  publishPublicFunnelRecord,
} from '../../services/gelobStore';
import {
  CommercialGoalDraft,
  LeadCapitalState,
  LeadOriginChannel,
  LeadUrgency,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormConditionalRule,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import { buildTrackedDestinationUrl } from '../../utils/attributionAndConversions';
import {
  CAPITAL_STATE_LABELS,
  findDuplicateLead,
  LEAD_CATEGORY_LABELS,
  parseNumericValue,
  scoreLeadCompatibility,
  validateContactData,
} from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface SmartFormsViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  opportunities: OpportunityRecord[];
  leads: OrganizationLeadRecord[];
  smartForms: SmartFormRecord[];
  onSaveSmartForm: (params: {
    existingId?: string;
    form: Omit<
      SmartFormRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onCreateCaptureWithLead: (params: {
    capture: {
      channel: LeadOriginChannel;
      senderName: string;
      contactInfo: string;
      messageSummary: string;
      assignedBranch: string;
    };
    leadData: Omit<
      OrganizationLeadRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    existingLeadId?: string;
  }) => Promise<{ captureId: string; leadId: string } | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

export const SmartFormsView: React.FC<SmartFormsViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs,
  opportunities,
  leads,
  smartForms,
  onSaveSmartForm,
  onCreateCaptureWithLead,
  onNavigateSection,
}) => {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [linkedOpportunityId, setLinkedOpportunityId] = useState('');
  const [sectorId, setSectorId] = useState(goalDraft.sectorId || 'franquicias');
  const [showMinimumInvestment, setShowMinimumInvestment] = useState(true);
  const [minimumInvestmentDisplay, setMinimumInvestmentDisplay] = useState('');
  const [introMessage, setIntroMessage] = useState(
    'Completá estos datos para confirmar disponibilidad en tu zona y coordinar una evaluación comercial.',
  );
  const [questionsText, setQuestionsText] = useState(
    '¿Contás con el capital líquido disponible o financiación aprobada?\n¿En qué ciudad o zona deseás operar?\n¿Qué experiencia tenés en el rubro?',
  );
  const [requireEmailValidation, setRequireEmailValidation] = useState(true);
  const [requirePhoneValidation, setRequirePhoneValidation] = useState(true);
  const [active, setActive] = useState(true);
  const [rules, setRules] = useState<SmartFormConditionalRule[]>([
    {
      triggerQuestion: 'Capital declarado',
      triggerOperator: 'below_minimum',
      triggerValue: 'Mínimo obligatorio',
      actionLabel: 'Solicitar aclaración de financiación o marcar como No Calificado',
    },
  ]);

  // Interactive Live Tester State
  const [previewFormId, setPreviewFormId] = useState<string>('draft');
  const [testFullName, setTestFullName] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testLocation, setTestLocation] = useState('');
  const [testBudget, setTestBudget] = useState('');
  const [testCapitalState, setTestCapitalState] = useState<LeadCapitalState>('liquido_disponible_hoy');
  const [testUrgency, setTestUrgency] = useState<LeadUrgency>('30_dias');
  const [testAnswers, setTestAnswers] = useState<Record<number, string>>({});
  const [testConsent, setTestConsent] = useState(true);

  const [saving, setSaving] = useState(false);
  const [submittingTest, setSubmittingTest] = useState(false);
  const [utmChannel, setUtmChannel] = useState('meta_instagram');
  const [utmCampaignSlug, setUtmCampaignSlug] = useState('');
  const [publishingFunnelId, setPublishingFunnelId] = useState<string | null>(null);
  const [copiedFunnelId, setCopiedFunnelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const linkedOpp = useMemo(
    () => opportunities.find((o) => o.id === linkedOpportunityId) ?? null,
    [opportunities, linkedOpportunityId],
  );

  const activePreviewForm = useMemo(() => {
    if (previewFormId !== 'draft') {
      const found = smartForms.find((f) => f.id === previewFormId);
      if (found) return found;
    }
    return {
      id: 'draft',
      title: title || 'Vista previa del formulario actual',
      linkedOpportunityId,
      sectorId,
      showMinimumInvestment,
      minimumInvestmentDisplay:
        minimumInvestmentDisplay ||
        (linkedOpp
          ? `${linkedOpp.currency} ${linkedOpp.mandatoryMinimumCapital.toLocaleString('es-AR')}`
          : ''),
      introMessage,
      questions: questionsText
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean),
      conditionalRules: rules,
      requireEmailValidation,
      requirePhoneValidation,
      active,
      submissionsCount: 0,
    };
  }, [
    previewFormId,
    smartForms,
    title,
    linkedOpportunityId,
    sectorId,
    showMinimumInvestment,
    minimumInvestmentDisplay,
    linkedOpp,
    introMessage,
    questionsText,
    rules,
    requireEmailValidation,
    requirePhoneValidation,
    active,
  ]);

  const previewOpp = useMemo(
    () =>
      opportunities.find((o) => o.id === activePreviewForm.linkedOpportunityId) ??
      linkedOpp ??
      null,
    [opportunities, activePreviewForm.linkedOpportunityId, linkedOpp],
  );

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Etapa 3 · Formularios Inteligentes"
        moduleTitle="Formularios Inteligentes"
        moduleDescription="Diseñá formularios condicionales que validan datos de contacto, detectan spam o inconsistencias y filtran compradores según el capital mínimo obligatorio."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || title.trim().length < 2) return;
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const parsedQuestions = questionsText
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean);
      const minDisplay =
        minimumInvestmentDisplay.trim() ||
        (linkedOpp
          ? `${linkedOpp.currency} ${linkedOpp.mandatoryMinimumCapital.toLocaleString('es-AR')}`
          : '');
      const existing = editingId ? smartForms.find((f) => f.id === editingId) : undefined;
      const savedId = await onSaveSmartForm({
        existingId: editingId,
        form: {
          title: title.trim(),
          linkedOpportunityId,
          sectorId,
          showMinimumInvestment,
          minimumInvestmentDisplay: minDisplay,
          introMessage: introMessage.trim(),
          questions: parsedQuestions,
          conditionalRules: rules,
          requireEmailValidation,
          requirePhoneValidation,
          active,
          submissionsCount: existing?.submissionsCount ?? 0,
        },
      });
      if (savedId) {
        setFeedback(`Formulario inteligente "${title.trim()}" guardado y listo para captación.`);
        setPreviewFormId(savedId);
        setEditingId(undefined);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el formulario.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSubmittingTest(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const declaredBudget = parseNumericValue(testBudget);
      const validation = validateContactData({
        fullName: testFullName,
        email: testEmail,
        phone: testPhone,
        declaredBudget,
        capitalState: testCapitalState,
      });
      const duplicate = findDuplicateLead(leads, testEmail, testPhone);

      const scoring = scoreLeadCompatibility({
        fullName: testFullName,
        email: testEmail,
        phone: testPhone,
        declaredBudget,
        capitalState: testCapitalState,
        urgency: testUrgency,
        location: testLocation,
        originChannel: 'formulario',
        verificationStatus: 'declarado',
        consentRecorded: testConsent,
        goalDraft,
        sectorId: activePreviewForm.sectorId,
        sectorConfigs,
        opportunity: previewOpp,
      });

      const answersSummary = activePreviewForm.questions
        .map((q, idx) => `${q}: ${(testAnswers[idx] || 'Sin respuesta').trim()}`)
        .join(' | ');

      await onCreateCaptureWithLead({
        existingLeadId: duplicate?.id,
        capture: {
          channel: 'formulario',
          senderName: testFullName.trim() || 'Contacto formulario',
          contactInfo: [testEmail.trim(), testPhone.trim()].filter(Boolean).join(' · ') || 'Incompleto',
          messageSummary: `[${activePreviewForm.title}] ${answersSummary}`,
          assignedBranch: 'Formulario Inteligente',
        },
        leadData: {
          fullName: testFullName.trim() || 'Contacto sin nombre',
          email: testEmail.trim().toLowerCase(),
          phone: testPhone.trim(),
          sectorId: activePreviewForm.sectorId,
          location: testLocation.trim(),
          declaredBudget,
          currency: previewOpp?.currency ?? activeOrg.defaultCurrency,
          urgency: testUrgency,
          originChannel: 'formulario',
          campaignId: '',
          consentRecorded: testConsent,
          verificationStatus: 'declarado',
          pipelineStage:
            scoring.leadCategory === 'invalido'
              ? 'descartado'
              : scoring.leadCategory === 'pendiente_validacion'
                ? 'pendiente_validacion'
                : scoring.leadCategory === 'no_calificado'
                  ? 'no_calificado'
                  : 'nuevo',
          closedRevenue: duplicate?.closedRevenue ?? 0,
          score: scoring.score,
          priorityLabel: scoring.priorityLabel,
          scoreBreakdown: scoring.scoreBreakdown,
          notes: answersSummary,
          linkedOpportunityId: previewOpp?.id ?? activePreviewForm.linkedOpportunityId,
          capitalState: testCapitalState,
          leadCategory: scoring.leadCategory,
          meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
          disqualificationReason: scoring.disqualificationReason || validation.issues.join(' · '),
          missingData: scoring.missingData,
          confidenceLevel: scoring.confidenceLevel,
          evaluatedAt: scoring.evaluatedAt,
        },
      });

      setFeedback(
        `Envío procesado: ${LEAD_CATEGORY_LABELS[scoring.leadCategory]} (${scoring.score}/100)${duplicate ? ' · Duplicado detectado y unificado' : ''}${scoring.disqualificationReason ? ` · Bloqueo: ${scoring.disqualificationReason}` : ''}.`,
      );
      setTestFullName('');
      setTestEmail('');
      setTestPhone('');
      setTestLocation('');
      setTestBudget('');
      setTestAnswers({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el envío de prueba.');
    } finally {
      setSubmittingTest(false);
    }
  };

  const liveValidationPreview = validateContactData({
    fullName: testFullName || 'Prospecto',
    email: testEmail,
    phone: testPhone,
    declaredBudget: parseNumericValue(testBudget),
    capitalState: testCapitalState,
  });

  const minRequired = previewOpp?.mandatoryMinimumCapital ?? 0;
  const belowMinConditionalTriggered =
    minRequired > 0 &&
    parseNumericValue(testBudget) > 0 &&
    parseNumericValue(testBudget) < minRequired;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 3 · Formularios condicionales y validación anti-curiosos (§9)
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Formularios de filtro inteligente'
              : 'Constructor de formularios condicionales y pre-calificación'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Mostrá u ocultá la inversión mínima según tu estrategia, aplicá ramificación condicional ante capital insuficiente y detectá duplicados, datos incoherentes o spam antes de pasar al equipo comercial.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('lector-documentos')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <FileSearch className="h-3.5 w-3.5" />
            <span>Generar desde archivos con IA</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('calificacion-leads')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Ver ranking calificado</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Form Builder */}
        <div className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleSaveForm}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#1e2d4a]">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  {editingId ? 'Editar formulario inteligente' : 'Configurar nuevo formulario'}
                </h2>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(undefined);
                    setTitle('');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Crear nuevo
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nombre del formulario
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                disabled={!canEdit}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej.: Postulación Franquicia 2026 — Filtro Capital"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oportunidad vinculada
                </label>
                <select
                  disabled={!canEdit}
                  value={linkedOpportunityId}
                  onChange={(e) => {
                    const oppId = e.target.value;
                    setLinkedOpportunityId(oppId);
                    const opp = opportunities.find((o) => o.id === oppId);
                    if (opp) {
                      setSectorId(opp.sectorId);
                      setMinimumInvestmentDisplay(
                        `${opp.currency} ${opp.mandatoryMinimumCapital.toLocaleString('es-AR')}`,
                      );
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Sin oportunidad específica</option>
                  {opportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title} (Mín. {o.currency} {o.mandatoryMinimumCapital.toLocaleString('es-AR')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rubro
                </label>
                <select
                  disabled={!canEdit}
                  value={sectorId}
                  onChange={(e) => setSectorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {INITIAL_INDUSTRY_SECTORS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 dark:bg-[#070d1b]/50 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={showMinimumInvestment}
                  onChange={(e) => setShowMinimumInvestment(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Mostrar inversión mínima requerida en el encabezado público</span>
              </label>
              {showMinimumInvestment && (
                <input
                  type="text"
                  maxLength={120}
                  disabled={!canEdit}
                  value={minimumInvestmentDisplay}
                  onChange={(e) => setMinimumInvestmentDisplay(e.target.value)}
                  placeholder="Ej.: Inversión mínima requerida: USD 45.000"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mensaje introductorio
              </label>
              <textarea
                rows={2}
                maxLength={500}
                disabled={!canEdit}
                value={introMessage}
                onChange={(e) => setIntroMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preguntas progresivas del formulario (una por línea)
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={questionsText}
                onChange={(e) => setQuestionsText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reglas condicionales de filtro ({rules.length})
                </span>
                {canEdit && rules.length < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setRules((prev) => [
                        ...prev,
                        {
                          triggerQuestion: 'Plazo de compra',
                          triggerOperator: 'equals',
                          triggerValue: 'Explorando',
                          actionLabel: 'Clasificar como En Desarrollo y enviar material informativo',
                        },
                      ])
                    }
                    className="text-xs font-medium text-blue-600 dark:text-blue-400"
                  >
                    + Agregar regla
                  </button>
                )}
              </div>
              {rules.map((r, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] text-xs"
                >
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={r.triggerQuestion}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, triggerQuestion: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Campo / Pregunta"
                    className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={r.triggerValue}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, triggerValue: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Condición"
                    className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={r.actionLabel}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, actionLabel: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Acción automática"
                    className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={requireEmailValidation}
                  onChange={(e) => setRequireEmailValidation(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                <span>Validar email y anti-desechables</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={requirePhoneValidation}
                  onChange={(e) => setRequirePhoneValidation(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                <span>Validar teléfono</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                <span>Activo</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={!canEdit || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Guardando...' : 'Guardar formulario inteligente'}</span>
            </button>
          </form>

          {smartForms.length > 0 && (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Formularios guardados y enlaces públicos ({smartForms.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    aria-label="Canal UTM para enlace público"
                    value={utmChannel}
                    onChange={(e) => setUtmChannel(e.target.value)}
                    className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 text-slate-800 dark:text-slate-200"
                  >
                    <option value="meta_instagram">UTM: Instagram Ads</option>
                    <option value="meta_facebook">UTM: Facebook Ads</option>
                    <option value="google_search">UTM: Google Search</option>
                    <option value="google_pmax">UTM: Google PMax</option>
                    <option value="meta_whatsapp">UTM: WhatsApp</option>
                    <option value="linkedin_ads">UTM: LinkedIn Ads</option>
                    <option value="tiktok_ads">UTM: TikTok Ads</option>
                  </select>
                  <input
                    type="text"
                    value={utmCampaignSlug}
                    onChange={(e) => setUtmCampaignSlug(e.target.value)}
                    placeholder="Nombre de campaña (UTM)"
                    className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 text-slate-800 dark:text-slate-200 w-40"
                  />
                </div>
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {smartForms.map((frm) => {
                  const funnelId = getPublicFunnelId(frm.id);
                  const publicUrl = buildTrackedDestinationUrl({
                    baseOrigin: typeof window !== 'undefined' ? window.location.origin : '',
                    funnelId,
                    channel: utmChannel,
                    campaignName: utmCampaignSlug || frm.title,
                  });
                  const frmOpp = opportunities.find((o) => o.id === frm.linkedOpportunityId);
                  return (
                    <li key={frm.id} className="py-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {frm.title}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {frm.questions.length} preguntas ·{' '}
                            {frm.showMinimumInvestment ? 'Muestra mínimo' : 'Oculta mínimo'} ·{' '}
                            {frm.active ? 'Activo' : 'Pausado'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewFormId(frm.id)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36]"
                          >
                            Probar
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(frm.id);
                                setTitle(frm.title);
                                setLinkedOpportunityId(frm.linkedOpportunityId);
                                setSectorId(frm.sectorId);
                                setShowMinimumInvestment(frm.showMinimumInvestment);
                                setMinimumInvestmentDisplay(frm.minimumInvestmentDisplay);
                                setIntroMessage(frm.introMessage);
                                setQuestionsText(frm.questions.join('\n'));
                                setRules(frm.conditionalRules);
                                setRequireEmailValidation(frm.requireEmailValidation);
                                setRequirePhoneValidation(frm.requirePhoneValidation);
                                setActive(frm.active);
                              }}
                              className="text-blue-600 dark:text-blue-400 font-medium"
                            >
                              Editar
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 dark:bg-[#070d1b]/70 border border-slate-200 dark:border-[#1e2d4a] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[300px]">
                          {publicUrl}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              disabled={publishingFunnelId === frm.id}
                              onClick={async () => {
                                setPublishingFunnelId(frm.id);
                                setErrorMsg(null);
                                try {
                                  await publishPublicFunnelRecord({
                                    orgId: activeOrg.id,
                                    orgDisplayName: activeOrg.name,
                                    sourceId: frm.id,
                                    funnelType: 'form',
                                    title: frm.title,
                                    opportunityTitle: frmOpp?.title || frm.title,
                                    currency: frmOpp?.currency || activeOrg.defaultCurrency,
                                    minimumCapital: frmOpp?.mandatoryMinimumCapital || 0,
                                    showMinimumInvestment: frm.showMinimumInvestment,
                                    minimumInvestmentDisplay: frm.minimumInvestmentDisplay,
                                    introMessage: frm.introMessage,
                                    headline: frm.title,
                                    variantBHeadline: '',
                                    subheadline: frm.introMessage,
                                    heroCtaText: 'Enviar evaluación comercial',
                                    valueBullets: [],
                                    requirementsSummary: frmOpp?.commercialConditions || '',
                                    faqItems: [],
                                    questions: frm.questions,
                                    conditionalRules: frm.conditionalRules,
                                    requireEmailValidation: frm.requireEmailValidation,
                                    requirePhoneValidation: frm.requirePhoneValidation,
                                    ga4MeasurementId: '',
                                    metaPixelId: '',
                                    linkedOpportunityId: frm.linkedOpportunityId,
                                    linkedFormId: frm.id,
                                    sectorId: frm.sectorId,
                                    financingAvailable: Boolean(frmOpp?.financingAvailable),
                                    active: frm.active,
                                  });
                                  setFeedback(`Enlace público de "${frm.title}" publicado y sincronizado.`);
                                } catch (err) {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? err.message
                                      : 'No se pudo publicar el enlace del formulario.',
                                  );
                                } finally {
                                  setPublishingFunnelId(null);
                                }
                              }}
                              className="px-2 py-1 rounded border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              {publishingFunnelId === frm.id ? 'Publicando...' : 'Publicar URL'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(publicUrl);
                                setCopiedFunnelId(frm.id);
                                setTimeout(() => setCopiedFunnelId(null), 2000);
                              } catch {
                                setFeedback(`URL de destino: ${publicUrl}`);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedFunnelId === frm.id ? 'Copiada' : 'Copiar URL'}</span>
                          </button>
                          <a
                            href={publicUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white dark:bg-blue-600 hover:opacity-90"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Abrir</span>
                          </a>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Interactive Live Tester & Anti-Spam Validator */}
        <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Simulador / Captura real en vivo
              </h2>
            </div>
            <select
              aria-label="Seleccionar formulario para probar"
              value={previewFormId}
              onChange={(e) => setPreviewFormId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="draft">Borrador en edición</option>
              {smartForms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {activePreviewForm.title}
            </div>
            {activePreviewForm.showMinimumInvestment &&
              activePreviewForm.minimumInvestmentDisplay && (
                <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Inversión mínima requerida: {activePreviewForm.minimumInvestmentDisplay}
                </div>
              )}
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {activePreviewForm.introMessage}
            </p>
          </div>

          <form onSubmit={handleSubmitLiveTest} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={testFullName}
                  onChange={(e) => setTestFullName(e.target.value)}
                  placeholder="Nombre del interesado"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="correo@empresa.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="+54 9 11..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ciudad / Zona
                </label>
                <input
                  type="text"
                  value={testLocation}
                  onChange={(e) => setTestLocation(e.target.value)}
                  placeholder="Ej.: Rosario, Santa Fe"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Capital declarado ({previewOpp?.currency ?? activeOrg.defaultCurrency})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={testBudget}
                  onChange={(e) => setTestBudget(e.target.value)}
                  placeholder="50000"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estado real del capital
                </label>
                <select
                  value={testCapitalState}
                  onChange={(e) => setTestCapitalState(e.target.value as LeadCapitalState)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {Object.entries(CAPITAL_STATE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Plazo de compra
                </label>
                <select
                  value={testUrgency}
                  onChange={(e) => setTestUrgency(e.target.value as LeadUrgency)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="inmediata">Inmediata</option>
                  <option value="30_dias">30 días</option>
                  <option value="90_dias">90 días</option>
                  <option value="explorando">Explorando</option>
                </select>
              </div>
            </div>

            {belowMinConditionalTriggered && (
              <div className="rounded-lg border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Ramificación condicional activada:</span> El capital ingresado está por debajo del mínimo obligatorio ({previewOpp?.currency} {minRequired.toLocaleString('es-AR')}). Al enviarse, se aplicará bloqueo automático salvo financiación compatible aprobada.
                </div>
              </div>
            )}

            {activePreviewForm.questions.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                {activePreviewForm.questions.slice(0, 5).map((q, idx) => (
                  <div key={idx}>
                    <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                      {q}
                    </label>
                    <input
                      type="text"
                      value={testAnswers[idx] || ''}
                      onChange={(e) =>
                        setTestAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>
            )}

            {testFullName.trim().length > 0 && liveValidationPreview.issues.length > 0 && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                Validación preventiva: {liveValidationPreview.issues.join(' · ')}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={testConsent}
                  onChange={(e) => setTestConsent(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Acepto ser contactado con verificación comercial</span>
              </label>
              <button
                type="submit"
                disabled={!canEdit || submittingTest}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{submittingTest ? 'Evaluando...' : 'Enviar y calificar lead'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

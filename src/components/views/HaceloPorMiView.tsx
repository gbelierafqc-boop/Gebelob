import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Lock,
  MessageSquare,
  PenTool,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  AdCampaignRecord,
  AdCreativeRecord,
  AgentType,
  AssistantAdDraft,
  AssistantApprovalItem,
  AssistantChatMessage,
  AssistantFollowUpAnswer,
  AssistantPlanPayload,
  AssistantPlanRecord,
  CaptureEntryRecord,
  CommercialGoalDraft,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import { DynamicExperienceWizard } from './DynamicExperienceWizard';

interface HaceloPorMiViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  experienceProfile?: ExperienceProfileMode;
  goalDraft: CommercialGoalDraft;
  onUpdateGoalDraft: (draft: CommercialGoalDraft) => void;
  onPersistGoalDraft: (draft: CommercialGoalDraft) => Promise<void>;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEditBrief: boolean;
  sectorConfigs?: SectorConfigRecord[];
  persistedPlan: AssistantPlanRecord | null;
  onSaveAssistantPlan: (params: {
    planPayload: AssistantPlanPayload;
    modelUsed: string;
    followUpAnswers: AssistantFollowUpAnswer[];
    approvedIds: string[];
    rejectedIds: string[];
    auditAction: string;
    auditSummary: string;
  }) => Promise<void>;
  onCreateCreative?: (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
  opportunities?: OpportunityRecord[];
  campaigns?: AdCampaignRecord[];
  leads?: OrganizationLeadRecord[];
  captures?: CaptureEntryRecord[];
  smartForms?: SmartFormRecord[];
  experienceSessions?: ExperienceSessionRecord[];
  onSaveExperienceSession?: (params: {
    existingId?: string;
    session: Omit<
      ExperienceSessionRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }) => Promise<string | null>;
  onSaveOpportunity?: (params: {
    existingId?: string;
    opportunity: Omit<
      OpportunityRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onSaveSmartForm?: (params: {
    existingId?: string;
    form: Omit<
      SmartFormRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onAddQueueItems?: (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const parseNumericInput = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? parsed : null;
};

export const HaceloPorMiView: React.FC<HaceloPorMiViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  experienceProfile = profileMode,
  goalDraft,
  onUpdateGoalDraft,
  onPersistGoalDraft,
  activeOrg,
  currentMember,
  canEditBrief,
  sectorConfigs = [],
  persistedPlan,
  onSaveAssistantPlan,
  onCreateCreative,
  opportunities = [],
  campaigns = [],
  leads = [],
  captures = [],
  smartForms = [],
  experienceSessions = [],
  onSaveExperienceSession,
  onSaveOpportunity,
  onSaveSmartForm,
  onAddQueueItems,
  onNavigateSection,
}) => {
  const [assistantTab, setAssistantTab] = useState<'interactivo' | 'plan_completo'>('interactivo');
  const [localPlanPayload, setLocalPlanPayload] = useState<AssistantPlanPayload | null>(
    persistedPlan?.planPayload ?? null,
  );
  const [localModelUsed, setLocalModelUsed] = useState<string>(
    persistedPlan?.modelUsed ?? 'gemini-4-hydrogen',
  );
  const [approvedIds, setApprovedIds] = useState<string[]>(persistedPlan?.approvedIds ?? []);
  const [rejectedIds, setRejectedIds] = useState<string[]>(persistedPlan?.rejectedIds ?? []);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});

  const [generating, setGenerating] = useState(false);
  const [savingApprovalId, setSavingApprovalId] = useState<string | null>(null);
  const [sendingDraftIdx, setSendingDraftIdx] = useState<number | null>(null);
  const [sentDraftIndices, setSentDraftIndices] = useState<number[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [chatHistory, setChatHistory] = useState<AssistantChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    setLocalPlanPayload(persistedPlan?.planPayload ?? null);
    setLocalModelUsed(persistedPlan?.modelUsed ?? 'gemini-4-hydrogen');
    setApprovedIds(persistedPlan?.approvedIds ?? []);
    setRejectedIds(persistedPlan?.rejectedIds ?? []);
    setSentDraftIndices([]);
    if (persistedPlan?.followUpAnswers) {
      const nextMap: Record<string, string> = {};
      for (const item of persistedPlan.followUpAnswers) {
        nextMap[item.questionId] = item.answer;
      }
      setAnswersMap(nextMap);
    }
  }, [persistedPlan]);

  const customSector = useMemo(
    () => sectorConfigs.find((s) => s.id === goalDraft.sectorId) ?? null,
    [goalDraft.sectorId, sectorConfigs],
  );

  const isEntrepreneur = profileMode === 'emprendedor';
  const isFranchise =
    goalDraft.sectorId === 'franquicias' ||
    Boolean(customSector?.category.toLowerCase().includes('franquicia'));
  const isRangeMode =
    isFranchise || Boolean(customSector?.useBudgetRange) || goalDraft.useBudgetRange;

  const selectedSector = useMemo(
    () =>
      INITIAL_INDUSTRY_SECTORS.find((s) => s.id === goalDraft.sectorId) ??
      INITIAL_INDUSTRY_SECTORS[0],
    [goalDraft.sectorId],
  );

  const sectorName = customSector
    ? customSector.name
    : goalDraft.sectorId === 'personalizado' && goalDraft.customSectorName.trim()
      ? goalDraft.customSectorName.trim()
      : selectedSector.name;

  const budgetSummary = useMemo(() => {
    if (isRangeMode) {
      const min = goalDraft.budgetMin.trim();
      const max = goalDraft.budgetMax.trim();
      if (min && max) return `${min} a ${max} (mínimo y máximo)`;
      if (min) return `Desde ${min}`;
      if (max) return `Hasta ${max}`;
      return '';
    }
    return goalDraft.estimatedTicket.trim();
  }, [goalDraft.budgetMax, goalDraft.budgetMin, goalDraft.estimatedTicket, isRangeMode]);

  const validateRange = (): string | null => {
    if (!isRangeMode) return null;
    const minVal = parseNumericInput(goalDraft.budgetMin);
    const maxVal = parseNumericInput(goalDraft.budgetMax);
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      return 'El valor mínimo no puede superar al valor máximo.';
    }
    return null;
  };

  const buildFollowUpAnswersArray = (
    payload: AssistantPlanPayload | null,
  ): AssistantFollowUpAnswer[] => {
    if (!payload) return [];
    return payload.smartQuestions
      .map((q) => ({
        questionId: q.id,
        question: q.question,
        answer: (answersMap[q.id] ?? '').trim(),
      }))
      .filter((item) => item.answer.length > 0);
  };

  const runAssistantAnalysis = async (includeFollowUpAnswers: boolean) => {
    if (!user) return;
    const rangeErr = validateRange();
    if (rangeErr) {
      setErrorMessage(rangeErr);
      return;
    }
    if (!goalDraft.offeringName.trim() && !goalDraft.commercialObjective.trim()) {
      setErrorMessage(
        'Contanos qué producto o servicio ofrecés o qué resultado buscás antes de iniciar el asistente.',
      );
      return;
    }

    setGenerating(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      if (activeOrg && canEditBrief) {
        await onPersistGoalDraft({
          ...goalDraft,
          updatedAt: new Date().toISOString(),
        });
      }

      const idToken = await user.getIdToken();
      const followUpAnswers = includeFollowUpAnswers
        ? buildFollowUpAnswersArray(localPlanPayload)
        : [];

      const resp = await fetch('/api/assistant/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          profileMode,
          offeringName: goalDraft.offeringName,
          sectorName,
          locationScope: goalDraft.locationScope,
          currency: goalDraft.currency,
          budgetSummary,
          commercialObjective: goalDraft.commercialObjective,
          orgName: activeOrg?.name ?? '',
          followUpAnswers,
        }),
      });

      const data = (await resp.json()) as {
        plan?: AssistantPlanPayload;
        modelUsed?: string;
        error?: string;
      };

      if (!resp.ok || !data.plan) {
        throw new Error(
          data.error || 'No se pudo generar la propuesta comercial en este momento.',
        );
      }

      const nextModel = data.modelUsed || 'gemini-4-hydrogen';
      setLocalPlanPayload(data.plan);
      setLocalModelUsed(nextModel);
      setApprovedIds([]);
      setRejectedIds([]);

      if (activeOrg && canEditBrief) {
        await onSaveAssistantPlan({
          planPayload: data.plan,
          modelUsed: nextModel,
          followUpAnswers,
          approvedIds: [],
          rejectedIds: [],
          auditAction: includeFollowUpAnswers
            ? 'assistant.plan_refined'
            : 'assistant.plan_generated',
          auditSummary: includeFollowUpAnswers
            ? `Plan comercial actualizado con ${followUpAnswers.length} respuestas del usuario.`
            : `Plan comercial generado por Hacélo por mí (${sectorName}).`,
        });
        setStatusMessage(
          `Plan preparado y guardado en "${activeOrg.name}". Revisá cada aprobación sensible antes de avanzar.`,
        );
      } else if (activeOrg && !canEditBrief) {
        setStatusMessage(
          'Propuesta generada en pantalla. Tu rol Lector no permite guardar cambios en la organización.',
        );
      } else {
        setStatusMessage(
          'Propuesta generada en pantalla. Creá una organización en Cuenta y Plan para guardarla y registrar aprobaciones.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al consultar Hacélo por mí.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleApprovalDecision = async (
    item: AssistantApprovalItem,
    decision: 'approve' | 'reject',
  ) => {
    if (!localPlanPayload || !user || !activeOrg) return;
    if (!canEditBrief) {
      setErrorMessage('Tu rol Lector es de solo lectura en esta organización.');
      return;
    }
    if (decision === 'approve' && item.requiresSpendPermission && !currentMember?.canApproveSpend) {
      setErrorMessage(
        'Esta decisión involucra presupuesto o pauta paga y requiere el permiso "Aprobar gastos" en tu rol.',
      );
      return;
    }

    const nextApproved =
      decision === 'approve'
        ? Array.from(new Set([...approvedIds, item.id]))
        : approvedIds.filter((id) => id !== item.id);
    const nextRejected =
      decision === 'reject'
        ? Array.from(new Set([...rejectedIds, item.id]))
        : rejectedIds.filter((id) => id !== item.id);

    setSavingApprovalId(item.id);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      await onSaveAssistantPlan({
        planPayload: localPlanPayload,
        modelUsed: localModelUsed,
        followUpAnswers: buildFollowUpAnswersArray(localPlanPayload),
        approvedIds: nextApproved,
        rejectedIds: nextRejected,
        auditAction:
          decision === 'approve' ? 'assistant.item_approved' : 'assistant.item_rejected',
        auditSummary: `${decision === 'approve' ? 'Aprobado' : 'Rechazado'}: ${item.title} (${item.id}).`,
      });
      setApprovedIds(nextApproved);
      setRejectedIds(nextRejected);
      setStatusMessage(
        decision === 'approve'
          ? `Aprobación registrada: ${item.title}.`
          : `Decisión rechazada y registrada: ${item.title}.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo registrar la decisión.',
      );
    } finally {
      setSavingApprovalId(null);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !chatInput.trim() || chatBusy) return;

    const cleanMessage = chatInput.trim();
    const userMsg: AssistantChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: cleanMessage,
      createdAt: new Date().toISOString(),
    };

    const updatedHistory = [...chatHistory, userMsg];
    setChatHistory(updatedHistory);
    setChatInput('');
    setChatBusy(true);
    setErrorMessage(null);

    try {
      const idToken = await user.getIdToken();
      const contextParts = [
        activeOrg ? `Organización: ${activeOrg.name}` : '',
        `Rubro: ${sectorName}`,
        goalDraft.offeringName ? `Oferta: ${goalDraft.offeringName}` : '',
        goalDraft.locationScope ? `Ubicación: ${goalDraft.locationScope}` : '',
        budgetSummary ? `Valor/Capital (${goalDraft.currency}): ${budgetSummary}` : '',
        goalDraft.commercialObjective ? `Objetivo: ${goalDraft.commercialObjective}` : '',
        localPlanPayload
          ? `Resumen de plan actual: ${localPlanPayload.businessUnderstanding} | Estrategia: ${localPlanPayload.recommendedStrategy.coreApproach}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const resp = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          profileMode,
          message: cleanMessage,
          contextSummary: contextParts,
          history: chatHistory.slice(-10).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const data = (await resp.json()) as {
        reply?: string;
        createdAt?: string;
        error?: string;
      };

      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'No se pudo obtener respuesta del asistente.');
      }

      setChatHistory([
        ...updatedHistory,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          createdAt: data.createdAt || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error en el chat de Hacélo por mí.',
      );
    } finally {
      setChatBusy(false);
    }
  };

  const handleSendAdDraftToStudio = async (ad: AssistantAdDraft, idx: number) => {
    if (!user || !activeOrg || !canEditBrief || !onCreateCreative) return;
    setSendingDraftIdx(idx);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const offeringLabel = goalDraft.offeringName.trim() || sectorName;
      await onCreateCreative({
        title: `${ad.variantName} · ${offeringLabel}`.slice(0, 110),
        format: 'feed',
        sectorName,
        headline: ad.headline,
        primaryCopy: ad.primaryText,
        variantBCopy: `CTA sugerido: ${ad.callToAction}. ${ad.visualIdea}`,
        videoScript: `Adaptación sugerida para video vertical: ${ad.visualIdea}`,
        landingHeadline: ad.headline,
        policyCheckStatus: 'conforme',
        policyNotes:
          'Borrador enviado desde Hacélo por mí; sujeto a revisión final antes de publicar.',
      });
      setSentDraftIndices((prev) => Array.from(new Set([...prev, idx])));
      setStatusMessage(
        `Borrador "${ad.variantName}" guardado en Estudio Publicitario (pendiente de revisión).`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el borrador al Estudio Publicitario.',
      );
    } finally {
      setSendingDraftIdx(null);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-600 dark:text-slate-400">
          Verificando sesión de usuario GELOB...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 space-y-5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Asistente permanente · Fases 1–10
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Ingresá para activar Hacélo por mí
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            El asistente utiliza inteligencia artificial en el servidor seguro de GELOB exclusivamente para cuentas verificadas, guardando el plan comercial y las aprobaciones de gasto aisladas dentro de tu organización.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Sparkles className="h-4 w-4" />
              <span>Ingresar con Google</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('panel-principal')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors"
            >
              <span>Volver al inicio</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pendingCount = localPlanPayload
    ? localPlanPayload.pendingApprovals.filter(
        (item) => !approvedIds.includes(item.id) && !rejectedIds.includes(item.id),
      ).length
    : 0;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Asistente inteligente permanente · Fases 1–10 activas
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            HACÉLO POR MÍ
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEntrepreneur
              ? 'Contanos en palabras cotidianas qué vendés y qué resultado buscás. GELOB prepara la estrategia, preguntas filtro, borradores de anuncios y te pide autorización antes de cualquier decisión sensible.'
              : 'Orquestación comercial asistida para equipos: diagnóstico de faltantes, calificación económica del comprador, propuesta de pauta y matriz de aprobaciones auditables.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {activeOrg ? (
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Organización activa
              </div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {activeOrg.name}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateSection('organizacion-saas')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Crear organización para guardar</span>
            </button>
          )}
        </div>
      </section>

      {/* Honest status / error feedback */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-800 dark:text-emerald-300">
          <Check className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Experience Switcher: Interactive Guided Wizard (§31-40) vs Full Commercial Plan (§3) */}
      <div
        role="tablist"
        aria-label="Modo del asistente Hacélo por mí"
        className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={assistantTab === 'interactivo'}
          onClick={() => setAssistantTab('interactivo')}
          className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${
            assistantTab === 'interactivo'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Asistente Interactivo Guiado (Paso a paso)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={assistantTab === 'plan_completo'}
          onClick={() => setAssistantTab('plan_completo')}
          className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${
            assistantTab === 'plan_completo'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Plan Estratégico Completo y Aprobaciones
        </button>
      </div>

      {assistantTab === 'interactivo' ? (
        <DynamicExperienceWizard
          user={user}
          onSignIn={onSignIn}
          experienceProfile={experienceProfile}
          activeOrg={activeOrg}
          currentMember={currentMember}
          canEdit={canEditBrief}
          initialGoalText={goalDraft.commercialObjective || goalDraft.offeringName}
          opportunities={opportunities}
          campaigns={campaigns}
          leads={leads}
          captures={captures}
          smartForms={smartForms}
          experienceSessions={experienceSessions}
          onSaveExperienceSession={
            onSaveExperienceSession ?? (async () => null)
          }
          onSaveOpportunity={onSaveOpportunity}
          onSaveSmartForm={onSaveSmartForm}
          onCreateCreative={onCreateCreative}
          onAddQueueItems={onAddQueueItems}
          onNavigateSection={onNavigateSection}
        />
      ) : (
        <>
          {/* Commercial Brief + Primary HACÉLO POR MÍ Trigger */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              1. Explicá tu oferta y objetivo comercial
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sincronizado con tu borrador del Panel Principal
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            Modo: {isEntrepreneur ? 'Emprendedores' : 'Empresas'}
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="hpm-sector"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Rubro
              </label>
              <select
                id="hpm-sector"
                value={goalDraft.sectorId}
                onChange={(e) => {
                  const nextSectorId = e.target.value;
                  const matchedCustom = sectorConfigs.find((s) => s.id === nextSectorId);
                  onUpdateGoalDraft({
                    ...goalDraft,
                    sectorId: nextSectorId,
                    useBudgetRange:
                      nextSectorId === 'franquicias' || Boolean(matchedCustom?.useBudgetRange)
                        ? true
                        : goalDraft.useBudgetRange,
                    budgetMin:
                      matchedCustom?.useBudgetRange &&
                      matchedCustom.minBudget &&
                      !goalDraft.budgetMin.trim()
                        ? matchedCustom.minBudget
                        : goalDraft.budgetMin,
                    budgetMax:
                      matchedCustom?.useBudgetRange &&
                      matchedCustom.maxBudget &&
                      !goalDraft.budgetMax.trim()
                        ? matchedCustom.maxBudget
                        : goalDraft.budgetMax,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <optgroup label="Rubros base">
                  {INITIAL_INDUSTRY_SECTORS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
                {sectorConfigs.length > 0 && (
                  <optgroup label="Rubros configurados">
                    {sectorConfigs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="hpm-offering"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Producto o servicio
              </label>
              <input
                id="hpm-offering"
                type="text"
                value={goalDraft.offeringName}
                onChange={(e) =>
                  onUpdateGoalDraft({ ...goalDraft, offeringName: e.target.value })
                }
                placeholder="Ej.: Franquicia de cafetería o departamento"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="hpm-location"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Ubicación objetivo
              </label>
              <input
                id="hpm-location"
                type="text"
                value={goalDraft.locationScope}
                onChange={(e) =>
                  onUpdateGoalDraft({ ...goalDraft, locationScope: e.target.value })
                }
                placeholder="Ej.: Argentina, CDMX, Madrid"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {goalDraft.sectorId === 'personalizado' && (
            <div>
              <label
                htmlFor="hpm-custom-sector"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nombre del rubro personalizado
              </label>
              <input
                id="hpm-custom-sector"
                type="text"
                value={goalDraft.customSectorName}
                onChange={(e) =>
                  onUpdateGoalDraft({ ...goalDraft, customSectorName: e.target.value })
                }
                placeholder="Ej.: Energía solar para industrias"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor={isRangeMode ? 'hpm-min' : 'hpm-ticket'}
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {isFranchise
                  ? 'Valor de franquicia · Capital que tiene la persona (mínimo y máximo)'
                  : isRangeMode
                    ? 'Rango de valor o presupuesto (mínimo y máximo)'
                    : 'Valor / Inversión'}
              </label>
              {!isFranchise && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateGoalDraft({
                      ...goalDraft,
                      useBudgetRange: !goalDraft.useBudgetRange,
                    })
                  }
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  {isRangeMode ? 'Usar valor único' : 'Definir mínimo y máximo'}
                </button>
              )}
            </div>

            {isRangeMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 max-w-2xl">
                <div className="sm:col-span-3">
                  <select
                    aria-label="Moneda"
                    value={goalDraft.currency}
                    onChange={(e) =>
                      onUpdateGoalDraft({
                        ...goalDraft,
                        currency: e.target.value as CommercialGoalDraft['currency'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] px-3 py-2 text-sm font-mono-tabular text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="USD">USD</option>
                    <option value="ARS">ARS</option>
                    <option value="EUR">EUR</option>
                    <option value="MXN">MXN</option>
                    <option value="BRL">BRL</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <input
                    id="hpm-min"
                    type="text"
                    inputMode="numeric"
                    value={goalDraft.budgetMin}
                    onChange={(e) =>
                      onUpdateGoalDraft({ ...goalDraft, budgetMin: e.target.value })
                    }
                    placeholder="Mínimo (ej. 50.000)"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-5">
                  <input
                    id="hpm-max"
                    type="text"
                    inputMode="numeric"
                    value={goalDraft.budgetMax}
                    onChange={(e) =>
                      onUpdateGoalDraft({ ...goalDraft, budgetMax: e.target.value })
                    }
                    placeholder="Máximo (ej. 120.000)"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            ) : (
              <div className="flex max-w-xs">
                <select
                  aria-label="Moneda"
                  value={goalDraft.currency}
                  onChange={(e) =>
                    onUpdateGoalDraft({
                      ...goalDraft,
                      currency: e.target.value as CommercialGoalDraft['currency'],
                    })
                  }
                  className="rounded-l-lg border border-r-0 border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] px-2.5 py-2 text-xs font-mono-tabular text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                  <option value="EUR">EUR</option>
                  <option value="MXN">MXN</option>
                  <option value="BRL">BRL</option>
                </select>
                <input
                  id="hpm-ticket"
                  type="text"
                  value={goalDraft.estimatedTicket}
                  onChange={(e) =>
                    onUpdateGoalDraft({ ...goalDraft, estimatedTicket: e.target.value })
                  }
                  placeholder="80.000"
                  className="w-full min-w-0 rounded-r-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="hpm-objective"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Explicación en lenguaje cotidiano
            </label>
            <textarea
              id="hpm-objective"
              rows={3}
              value={goalDraft.commercialObjective}
              onChange={(e) =>
                onUpdateGoalDraft({ ...goalDraft, commercialObjective: e.target.value })
              }
              placeholder="Ej.: Quiero conseguir interesados con capital real disponible para abrir nuevas franquicias en ciudades medianas, sin recibir consultas de personas que solo preguntan el precio."
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <button
              type="button"
              disabled={generating}
              onClick={() => void runAssistantAnalysis(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60"
            >
              {generating ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {generating ? 'Analizando y preparando propuesta...' : 'HACÉLO POR MÍ'}
              </span>
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              Ninguna campaña ni presupuesto se activa sin tu aprobación explícita.
            </span>
          </div>
        </div>
      </section>

      {/* Generated Plan Workspace */}
      {localPlanPayload && (
        <div className="space-y-8">
          {/* Understanding + Missing Info + Smart Questions */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  2. Diagnóstico del asistente
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Comprensión del negocio y datos faltantes
                </h2>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {localPlanPayload.businessUnderstanding}
              </p>

              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Información faltante o por precisar
                </div>
                <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                  {localPlanPayload.missingInformation.map((item, idx) => (
                    <li key={`${item.field}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.field}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {item.whyItMatters}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Interactive Smart Questions */}
            <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Afinación guiada
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Preguntas inteligentes para mejorar tu plan
                </h2>
              </div>

              <div className="space-y-4">
                {localPlanPayload.smartQuestions.map((q, idx) => (
                  <div key={q.id || idx} className="space-y-1.5">
                    <label
                      htmlFor={`smart-q-${q.id || idx}`}
                      className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      {idx + 1}. {q.question}
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{q.reason}</p>
                    <input
                      id={`smart-q-${q.id || idx}`}
                      type="text"
                      value={answersMap[q.id] ?? ''}
                      onChange={(e) =>
                        setAnswersMap((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Escribí tu respuesta en palabras simples..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={() => void runAssistantAnalysis(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                <span>Actualizar plan con mis respuestas</span>
              </button>
            </div>
          </section>

          {/* Buyer Profile & Strategy */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  3. Filtro de calidad y solvencia
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Perfil del comprador ideal
                </h2>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {localPlanPayload.idealBuyerProfile.summary}
              </p>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Criterios de capacidad económica compatible
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {localPlanPayload.idealBuyerProfile.economicCapacityCriteria.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  Señales de baja compatibilidad o descarte
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {localPlanPayload.idealBuyerProfile.disqualificationSignals.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <X className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Strategy + Campaign + Budget Recommendation */}
            <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  4. Propuesta estratégica (estimación inicial de IA)
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Estrategia, campaña y presupuesto sugerido
                </h2>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {localPlanPayload.recommendedStrategy.coreApproach}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {localPlanPayload.recommendedStrategy.plainLanguageExplanation}
                </p>
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Canales recomendados:{' '}
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {localPlanPayload.recommendedStrategy.recommendedChannels.join(' · ')}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1e2d4a] space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Estructura de campaña propuesta
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {localPlanPayload.campaignDesign.campaignName}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Objetivo: {localPlanPayload.campaignDesign.objective}
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1 pt-1">
                  {localPlanPayload.campaignDesign.segmentationAngles.map((angle, idx) => (
                    <li key={idx}>• {angle}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Presupuesto inicial recomendado (sujeto a aprobación)
                </div>
                <div className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {localPlanPayload.budgetRecommendation.suggestedRange}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {localPlanPayload.budgetRecommendation.rationale}
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Nota de transparencia: {localPlanPayload.budgetRecommendation.caveatNote}
                </p>
              </div>
            </div>
          </section>

          {/* Ad Drafts + Qualification Form & Capture */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a]">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  5. Borradores de anuncios listos para revisar
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  No se publican automáticamente; podés enviarlos al Estudio Publicitario para aprobarlos y prepararlos en Meta Ads Central.
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {localPlanPayload.adDrafts.map((ad, idx) => {
                  const alreadySent = sentDraftIndices.includes(idx);
                  const sending = sendingDraftIdx === idx;
                  return (
                    <div key={idx} className="p-6 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                          {ad.variantName}
                        </span>
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          CTA: {ad.callToAction}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {ad.headline}
                      </h3>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {ad.primaryText}
                      </p>
                      <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                        Idea visual sugerida: {ad.visualIdea}
                      </div>
                      {onCreateCreative && (
                        <div className="pt-2 flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={!activeOrg || !canEditBrief || sending || alreadySent}
                            onClick={() => void handleSendAdDraftToStudio(ad, idx)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors disabled:opacity-50"
                          >
                            {alreadySent ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <PenTool className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            )}
                            <span>
                              {sending
                                ? 'Enviando...'
                                : alreadySent
                                  ? 'Enviado a Estudio Publicitario'
                                  : 'Enviar a Estudio Publicitario'}
                            </span>
                          </button>
                          {alreadySent && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection('estudio-publicitario')}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                            >
                              <span>Abrir Estudio Publicitario</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  6. Formulario y flujo de captación
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Preguntas progresivas para filtrar consultas sin fricción
                </p>
              </div>

              <ol className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {localPlanPayload.qualificationForm.map((item, idx) => (
                  <li key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      0{idx + 1}. {item.question}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.purpose}
                    </div>
                  </li>
                ))}
              </ol>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1e2d4a] space-y-3">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Canal sugerido de captación: {localPlanPayload.captureSetup.primaryChannel}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {localPlanPayload.captureSetup.routingSummary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('centro-captacion')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <span>Ir a Centro de Captación</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Explicit Sensitive Approvals */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    7. Decisiones sensibles pendientes de tu aprobación
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cada aprobación o rechazo queda registrado en la auditoría de la organización.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {pendingCount} pendientes · {approvedIds.length} aprobadas
              </span>
            </div>

            {!activeOrg && (
              <div className="px-6 py-4 bg-slate-50 dark:bg-[#131e36]/40 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Para guardar tus aprobaciones con trazabilidad y control de gastos, primero creá tu organización en Cuenta y Plan.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateSection('organizacion-saas')}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <span>Ir a Cuenta y Plan</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {localPlanPayload.pendingApprovals.map((item) => {
                const isApproved = approvedIds.includes(item.id);
                const isRejected = rejectedIds.includes(item.id);
                const blockedBySpendPermission =
                  item.requiresSpendPermission &&
                  Boolean(activeOrg) &&
                  !currentMember?.canApproveSpend;
                const isBusy = savingApprovalId === item.id;

                return (
                  <div
                    key={item.id}
                    className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {item.category}
                        </span>
                        {item.requiresSpendPermission && (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                            <Lock className="h-3 w-3" />
                            <span>Requiere permiso para aprobar gastos</span>
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {isApproved ? (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mr-2">
                          Aprobada
                        </span>
                      ) : isRejected ? (
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400 mr-2">
                          Rechazada
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400 mr-2">
                          Pendiente
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={
                          !activeOrg || !canEditBrief || blockedBySpendPermission || isBusy
                        }
                        onClick={() => void handleApprovalDecision(item, 'approve')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors disabled:opacity-45 ${
                          isApproved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isApproved ? 'Aprobada' : 'Aprobar'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!activeOrg || !canEditBrief || isBusy}
                        onClick={() => void handleApprovalDecision(item, 'reject')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors disabled:opacity-45"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Rechazar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Permanent Conversational Follow-up */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center gap-2.5">
          <MessageSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Conversación permanente con Hacélo por mí
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hacé dudas en lenguaje cotidiano sobre estrategia, precios, preguntas filtro o textos de anuncios.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {chatHistory.length > 0 && (
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-lg text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-slate-100 dark:bg-[#131e36] text-slate-900 dark:text-slate-100 ml-6 sm:ml-16'
                      : 'bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 text-slate-800 dark:text-slate-200 mr-6 sm:mr-16'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {msg.role === 'user' ? 'Vos' : 'Hacélo por mí'}
                  </div>
                  {msg.text}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSendChat} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="hpm-chat-input" className="sr-only">
              Escribí tu consulta al asistente
            </label>
            <input
              id="hpm-chat-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ej.: ¿Cómo filtro mejor a personas que realmente tengan el capital mínimo?"
              className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{chatBusy ? 'Respondiendo...' : 'Consultar'}</span>
            </button>
          </form>
        </div>
      </section>
        </>
      )}
    </div>
  );
};

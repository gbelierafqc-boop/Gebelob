import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit3,
  HelpCircle,
  History,
  Layers,
  Mic,
  MicOff,
  PenTool,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdCampaignRecord,
  AdCreativeRecord,
  AgentType,
  CaptureEntryRecord,
  CurrencyCode,
  DynamicFilterRule,
  DynamicFilterTier,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  InconsistencyAlert,
  InterviewStepQuestion,
  MemoryFieldStatus,
  NavigationSectionId,
  OperationalMemoryEntry,
  OpportunityRecord,
  OpportunityType,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  PrePublishSimulation,
  ProactiveRecommendation,
  SmartFormRecord,
} from '../../types/gelob';

interface DynamicExperienceWizardProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  experienceProfile: ExperienceProfileMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEdit: boolean;
  initialGoalText: string;
  opportunities: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  captures: CaptureEntryRecord[];
  smartForms: SmartFormRecord[];
  experienceSessions: ExperienceSessionRecord[];
  onSaveExperienceSession: (params: {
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
  onCreateCreative?: (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const LOCAL_SESSION_STORAGE_KEY = 'gelob_dynamic_experience_local_v1';

const STEP_LABELS = [
  { step: 1, title: 'Objetivo' },
  { step: 2, title: 'Entrevista' },
  { step: 3, title: 'Filtros y consistencia' },
  { step: 4, title: 'Simulador previo' },
  { step: 5, title: 'Memoria y despliegue' },
];

const TIER_META: Record<
  DynamicFilterTier,
  { title: string; subtitle: string; textClass: string }
> = {
  excluyente: {
    title: 'Filtros excluyentes',
    subtitle: 'Descalifican automáticamente si el prospecto no cumple.',
    textClass: 'text-red-700 dark:text-red-400',
  },
  importante: {
    title: 'Filtros importantes',
    subtitle: 'Ajustan el puntaje 0–100 según afinidad económica y operativa.',
    textClass: 'text-blue-700 dark:text-blue-400',
  },
  preferencia: {
    title: 'Preferencias ideales',
    subtitle: 'Suman bonificación cuando coinciden sin excluir a buenos candidatos.',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
};

const MEMORY_STATUS_LABEL: Record<MemoryFieldStatus, { label: string; cls: string }> = {
  confirmada: { label: 'Confirmada', cls: 'text-emerald-700 dark:text-emerald-400' },
  pendiente: { label: 'Pendiente', cls: 'text-amber-700 dark:text-amber-400' },
  estimada: { label: 'Estimada', cls: 'text-blue-700 dark:text-blue-400' },
  desactualizada: { label: 'Desactualizada', cls: 'text-red-700 dark:text-red-400' },
  requiere_verificacion: {
    label: 'Requiere verificación',
    cls: 'text-amber-700 dark:text-amber-400',
  },
};

function parseFirstNumber(text: string): number {
  const match = text.replace(/\./g, '').match(/\d+/);
  if (!match) return 0;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : 0;
}

export const DynamicExperienceWizard: React.FC<DynamicExperienceWizardProps> = ({
  user,
  onSignIn,
  experienceProfile,
  activeOrg,
  canEdit,
  initialGoalText,
  opportunities,
  campaigns,
  leads,
  captures,
  smartForms,
  experienceSessions,
  onSaveExperienceSession,
  onSaveOpportunity,
  onSaveSmartForm,
  onCreateCreative,
  onAddQueueItems,
  onNavigateSection,
}) => {
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [goalInput, setGoalInput] = useState<string>(initialGoalText || '');
  const [currency, setCurrency] = useState<CurrencyCode>(
    activeOrg?.defaultCurrency ?? 'USD',
  );
  const [detectedType, setDetectedType] = useState<OpportunityType>('otro');
  const [detectedSectorId, setDetectedSectorId] = useState<string>('personalizado');
  const [detectedSectorName, setDetectedSectorName] = useState<string>('Rubro a detectar');
  const [assistantSummary, setAssistantSummary] = useState<string>('');

  const [interviewQuestions, setInterviewQuestions] = useState<InterviewStepQuestion[]>([]);
  const [dynamicFilters, setDynamicFilters] = useState<DynamicFilterRule[]>([]);
  const [inconsistencies, setInconsistencies] = useState<InconsistencyAlert[]>([]);
  const [memoryEntries, setMemoryEntries] = useState<OperationalMemoryEntry[]>([]);
  const [simulation, setSimulation] = useState<PrePublishSimulation | null>(null);
  const [proactiveRecommendations, setProactiveRecommendations] = useState<
    ProactiveRecommendation[]
  >([]);

  const [linkedOpportunityId, setLinkedOpportunityId] = useState<string>('');
  const [linkedFormId, setLinkedFormId] = useState<string>('');
  const [linkedCampaignId, setLinkedCampaignId] = useState<string>('');

  const [openHelpIds, setOpenHelpIds] = useState<Record<string, boolean>>({});
  const [editingFilterId, setEditingFilterId] = useState<string | null>(null);
  const [newFilterLabel, setNewFilterLabel] = useState('');
  const [newFilterTier, setNewFilterTier] = useState<DynamicFilterTier>('importante');
  const [newFilterRule, setNewFilterRule] = useState('');

  const [editingMemoryKey, setEditingMemoryKey] = useState<string | null>(null);
  const [editingMemoryValue, setEditingMemoryValue] = useState<string>('');
  const [cascadeConfirmText, setCascadeConfirmText] = useState<string | null>(null);

  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Browser Web Speech Recognition (optional, feature-detected)
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const [listeningVoice, setListeningVoice] = useState(false);

  const isSpeechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as Record<string, unknown>;
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  // Load latest saved session on org load if wizard hasn't started yet
  useEffect(() => {
    if (!sessionId && experienceSessions.length > 0 && !goalInput.trim()) {
      const latest = experienceSessions[0];
      if (latest.status !== 'archivado') {
        loadSessionIntoState(latest);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experienceSessions]);

  const loadSessionIntoState = (rec: ExperienceSessionRecord) => {
    setSessionId(rec.id);
    setCurrentStep(rec.currentStep || 1);
    setGoalInput(rec.goalInput || '');
    setCurrency(rec.currency || activeOrg?.defaultCurrency || 'USD');
    setDetectedType(rec.detectedType || 'otro');
    setDetectedSectorId(rec.detectedSectorId || 'personalizado');
    setDetectedSectorName(rec.detectedSectorName || 'Rubro comercial');
    setInterviewQuestions(rec.interviewQuestions || []);
    setDynamicFilters(rec.dynamicFilters || []);
    setInconsistencies(rec.inconsistencies || []);
    setMemoryEntries(rec.memoryEntries || []);
    setSimulation(rec.simulation || null);
    setProactiveRecommendations(rec.proactiveRecommendations || []);
    setLinkedOpportunityId(rec.linkedOpportunityId || '');
    setLinkedFormId(rec.linkedFormId || '');
    setLinkedCampaignId(rec.linkedCampaignId || '');
    setLastSavedAt(rec.updatedAt || new Date().toISOString());
    setStatusMsg('Sesión recuperada desde donde la dejaste.');
  };

  const persistSessionSnapshot = async (overrides?: {
    nextStep?: number;
    nextQuestions?: InterviewStepQuestion[];
    nextFilters?: DynamicFilterRule[];
    nextInconsistencies?: InconsistencyAlert[];
    nextMemory?: OperationalMemoryEntry[];
    nextSimulation?: PrePublishSimulation | null;
    nextProactive?: ProactiveRecommendation[];
    nextStatus?: ExperienceSessionRecord['status'];
    nextType?: OpportunityType;
    nextSectorId?: string;
    nextSectorName?: string;
    nextOppId?: string;
    nextFormId?: string;
    nextCampaignId?: string;
    auditAction?: string;
    auditSummary?: string;
  }) => {
    const payload: Omit<
      ExperienceSessionRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    > = {
      experienceProfile,
      currentStep: overrides?.nextStep ?? currentStep,
      goalInput: goalInput.trim(),
      detectedType: overrides?.nextType ?? detectedType,
      detectedSectorId: overrides?.nextSectorId ?? detectedSectorId,
      detectedSectorName: overrides?.nextSectorName ?? detectedSectorName,
      currency,
      interviewQuestions: overrides?.nextQuestions ?? interviewQuestions,
      dynamicFilters: overrides?.nextFilters ?? dynamicFilters,
      inconsistencies: overrides?.nextInconsistencies ?? inconsistencies,
      memoryEntries: overrides?.nextMemory ?? memoryEntries,
      simulation:
        overrides && 'nextSimulation' in overrides
          ? (overrides.nextSimulation ?? null)
          : simulation,
      proactiveRecommendations: overrides?.nextProactive ?? proactiveRecommendations,
      linkedOpportunityId: overrides?.nextOppId ?? linkedOpportunityId,
      linkedFormId: overrides?.nextFormId ?? linkedFormId,
      linkedCampaignId: overrides?.nextCampaignId ?? linkedCampaignId,
      status:
        overrides?.nextStatus ??
        (simulation?.approvedByUser ? 'confirmado' : simulation ? 'simulado' : 'en_progreso'),
    };

    try {
      window.localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }

    if (user && activeOrg && canEdit) {
      const savedId = await onSaveExperienceSession({
        existingId: sessionId,
        session: payload,
        auditAction: overrides?.auditAction,
        auditSummary: overrides?.auditSummary,
      });
      if (savedId) {
        setSessionId(savedId);
      }
    }
    setLastSavedAt(new Date().toISOString());
  };

  const handleToggleVoice = () => {
    if (!isSpeechSupported) return;
    if (listeningVoice && recognitionRef.current) {
      recognitionRef.current.stop();
      setListeningVoice(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = 'es-AR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (text) {
        setGoalInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    recognitionRef.current = rec;
    setListeningVoice(true);
    rec.start();
  };

  const mergeQuestionsIntoMemory = (
    questions: InterviewStepQuestion[],
    baseMemory: OperationalMemoryEntry[],
  ): OperationalMemoryEntry[] => {
    const nowIso = new Date().toISOString();
    const map = new Map<string, OperationalMemoryEntry>();
    for (const entry of baseMemory) {
      map.set(entry.fieldKey, entry);
    }
    for (const q of questions) {
      if (q.answer.trim()) {
        map.set(q.fieldKey, {
          fieldKey: q.fieldKey,
          label: q.prompt.slice(0, 120),
          value: q.answer.trim().slice(0, 300),
          status: 'confirmada',
          updatedAt: nowIso,
          impactOnConfigs: ['Filtros de calificación', 'Formulario inteligente', 'Anuncios'],
          requiresRecalculation: false,
        });
      }
    }
    return Array.from(map.values());
  };

  const handleRunInterviewStep = async (targetStepAfter = 2) => {
    if (!user) {
      await onSignIn();
      return;
    }
    if (!goalInput.trim()) {
      setErrorMsg('Contanos en tus palabras qué querés vender, promocionar o analizar.');
      return;
    }

    setBusyStep('interview');
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const updatedMemory = mergeQuestionsIntoMemory(interviewQuestions, memoryEntries);
      const confirmedMemory = updatedMemory.filter(
        (m) => m.status === 'confirmada' || m.value.trim().length > 0,
      );

      const idToken = await user.getIdToken();
      const resp = await fetch('/api/experience/interview-step', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          goalInput: goalInput.trim(),
          experienceProfile,
          currency,
          confirmedMemory,
        }),
      });

      const data = (await resp.json()) as {
        interview?: {
          detectedType: OpportunityType;
          detectedSectorId: string;
          detectedSectorName: string;
          assistantSummary: string;
          readyForSimulation: boolean;
          nextQuestions: InterviewStepQuestion[];
          proposedFilters: DynamicFilterRule[];
          inconsistencies: InconsistencyAlert[];
          extractedMemory: OperationalMemoryEntry[];
        };
        error?: string;
      };

      if (!resp.ok || !data.interview) {
        throw new Error(data.error || 'No se pudo procesar el paso adaptativo.');
      }

      const res = data.interview;
      // Merge newly extracted memory without overwriting user-confirmed values
      const memMap = new Map<string, OperationalMemoryEntry>();
      for (const m of updatedMemory) {
        memMap.set(m.fieldKey, m);
      }
      for (const m of res.extractedMemory) {
        const existing = memMap.get(m.fieldKey);
        if (!existing || existing.status !== 'confirmada') {
          memMap.set(m.fieldKey, m);
        }
      }
      const nextMemory = Array.from(memMap.values());

      // Keep existing accepted/edited filters and append new non-duplicate fieldKeys
      const existingFilterKeys = new Set(dynamicFilters.map((f) => f.fieldKey));
      const mergedFilters = [
        ...dynamicFilters,
        ...res.proposedFilters.filter((pf) => !existingFilterKeys.has(pf.fieldKey)),
      ].slice(0, 20);

      // Keep previous questions answered + new unanswered ones
      const answeredPrev = interviewQuestions.filter((q) => q.answer.trim().length > 0);
      const existingQKeys = new Set(answeredPrev.map((q) => q.fieldKey));
      const freshQuestions = res.nextQuestions.filter((nq) => !existingQKeys.has(nq.fieldKey));
      const nextQuestions = [...answeredPrev, ...freshQuestions].slice(0, 20);

      setDetectedType(res.detectedType);
      setDetectedSectorId(res.detectedSectorId);
      setDetectedSectorName(res.detectedSectorName);
      setAssistantSummary(res.assistantSummary);
      setInterviewQuestions(nextQuestions);
      setDynamicFilters(mergedFilters);
      setInconsistencies(res.inconsistencies);
      setMemoryEntries(nextMemory);
      setCurrentStep(targetStepAfter);

      await persistSessionSnapshot({
        nextStep: targetStepAfter,
        nextType: res.detectedType,
        nextSectorId: res.detectedSectorId,
        nextSectorName: res.detectedSectorName,
        nextQuestions,
        nextFilters: mergedFilters,
        nextInconsistencies: res.inconsistencies,
        nextMemory,
        auditAction: 'experience.interview_updated',
        auditSummary: `Entrevista adaptativa actualizada (${res.detectedType} · ${res.detectedSectorName}).`,
      });
      setStatusMsg(
        res.readyForSimulation
          ? 'Información principal lista. Podés revisar filtros o avanzar al simulador.'
          : 'Nuevas preguntas adaptadas cargadas según tus respuestas.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al ejecutar la entrevista adaptativa.',
      );
    } finally {
      setBusyStep(null);
    }
  };

  const handleAnswerQuestion = (questionId: string, value: string, markConfirmed = true) => {
    setInterviewQuestions((prev) =>
      prev.map((q) =>
        q.id === questionId
          ? {
              ...q,
              answer: value,
              status: markConfirmed && value.trim() ? 'confirmada' : 'pendiente',
            }
          : q,
      ),
    );
  };

  const unresolvedBlockingCount = useMemo(
    () => inconsistencies.filter((i) => i.severity === 'bloqueante' && !i.resolved).length,
    [inconsistencies],
  );

  const handleRunSimulator = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
    if (unresolvedBlockingCount > 0) {
      setErrorMsg(
        'Resolvé primero las inconsistencias bloqueantes antes de generar la vista previa de publicación.',
      );
      setCurrentStep(3);
      return;
    }

    setBusyStep('simulate');
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const nextMemory = mergeQuestionsIntoMemory(interviewQuestions, memoryEntries);
      setMemoryEntries(nextMemory);

      const memorySummary = nextMemory
        .map((m) => `- ${m.label} (${m.status}): ${m.value || 'Sin confirmar'}`)
        .join('\n');

      const filtersSummary = dynamicFilters
        .filter((f) => f.accepted)
        .map((f) => `- [${f.tier.toUpperCase()}] ${f.label}: ${f.expectedRule} (${f.rationale})`)
        .join('\n');

      const idToken = await user.getIdToken();
      const resp = await fetch('/api/experience/simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          goalInput: goalInput.trim(),
          experienceProfile,
          detectedType,
          detectedSectorName,
          currency,
          memorySummary,
          filtersSummary,
        }),
      });

      const data = (await resp.json()) as {
        simulation?: PrePublishSimulation;
        error?: string;
      };

      if (!resp.ok || !data.simulation) {
        throw new Error(data.error || 'No se pudo generar la simulación pre-publicación.');
      }

      setSimulation(data.simulation);
      setCurrentStep(4);
      await persistSessionSnapshot({
        nextStep: 4,
        nextMemory,
        nextSimulation: data.simulation,
        nextStatus: 'simulado',
        auditAction: 'experience.simulation_generated',
        auditSummary: `Simulador pre-publicación generado para ${detectedSectorName}.`,
      });
      setStatusMsg('Simulación previa generada. Revisala completa antes de confirmar.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error en el simulador.');
    } finally {
      setBusyStep(null);
    }
  };

  const handleRunProactiveCheck = async () => {
    if (!user) return;
    setBusyStep('proactive');
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const activeCampaignCount = campaigns.filter(
        (c) => c.status === 'lista_para_meta' || (c.spendApproved && c.status !== 'pausada'),
      ).length;
      const noCapLeads = leads.filter((l) => l.capitalState === 'sin_capital_suficiente').length;
      const qualifiedLeads = leads.filter((l) => l.score >= 55).length;

      const orgContext = [
        `Organización: ${activeOrg?.name || 'Local'} · Moneda: ${currency} · Perfil: ${experienceProfile}`,
        `Oportunidades registradas (${opportunities.length}): ${opportunities
          .slice(0, 6)
          .map(
            (o) =>
              `${o.title} (${o.opportunityType}, estado=${o.status}, capitalMin=${o.currency} ${o.mandatoryMinimumCapital})`,
          )
          .join('; ') || 'Ninguna'}`,
        `Campañas (${campaigns.length}, activas=${activeCampaignCount}): ${campaigns
          .slice(0, 6)
          .map(
            (c) =>
              `${c.name} (${c.channel}, estado=${c.status}, gasto=${c.recordedSpend}, clics=${c.recordedClicks})`,
          )
          .join('; ') || 'Ninguna'}`,
        `Leads (${leads.length}, calificados=${qualifiedLeads}, sinCapital=${noCapLeads}), Capturas=${captures.length}, Formularios=${smartForms.length}`,
        `Memoria operativa actual: ${memoryEntries
          .slice(0, 8)
          .map((m) => `${m.label}=${m.value}[${m.status}${m.requiresRecalculation ? ',RECALCULAR' : ''}]`)
          .join(' | ') || 'Sin memoria'}`,
      ].join('\n');

      const idToken = await user.getIdToken();
      const resp = await fetch('/api/experience/proactive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ orgContext, experienceProfile }),
      });

      const data = (await resp.json()) as {
        recommendations?: ProactiveRecommendation[];
        error?: string;
      };
      if (!resp.ok || !data.recommendations) {
        throw new Error(data.error || 'No se pudo ejecutar la inteligencia proactiva.');
      }

      setProactiveRecommendations(data.recommendations);
      await persistSessionSnapshot({
        nextProactive: data.recommendations,
      });
      setStatusMsg(
        `${data.recommendations.length} recomendaciones proactivas generadas (ninguna se ejecuta sin aprobación).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al evaluar inteligencia proactiva.',
      );
    } finally {
      setBusyStep(null);
    }
  };

  const handleSendProactiveToQueue = async (rec: ProactiveRecommendation) => {
    if (!onAddQueueItems || !canEdit || !activeOrg) return;
    setBusyStep(`queue-${rec.id}`);
    setErrorMsg(null);
    try {
      await onAddQueueItems([
        {
          agentType: rec.agentType,
          title: rec.title,
          rationale: `Motivo: ${rec.reason} | Beneficio: ${rec.expectedBenefit} | Riesgos: ${rec.risks}`.slice(
            0,
            750,
          ),
          requiresSpendPermission: rec.requiresSpendPermission,
        },
      ]);
      const updated = proactiveRecommendations.map((r) =>
        r.id === rec.id ? { ...r, status: 'aprobada' as const } : r,
      );
      setProactiveRecommendations(updated);
      await persistSessionSnapshot({ nextProactive: updated });
      setStatusMsg(`"${rec.title}" enviada a Cola de Aprobación.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al enviar a Cola de Aprobación.');
    } finally {
      setBusyStep(null);
    }
  };

  const handleMemoryEditCommit = (fieldKey: string) => {
    const activeCampaignsCount = campaigns.filter(
      (c) => c.status === 'lista_para_meta' || (c.spendApproved && c.status !== 'pausada'),
    ).length;
    const isCritical =
      fieldKey.toLowerCase().includes('precio') ||
      fieldKey.toLowerCase().includes('capital') ||
      fieldKey.toLowerCase().includes('presupuesto') ||
      fieldKey.toLowerCase().includes('inversion');

    if (activeCampaignsCount > 0 && isCritical && !cascadeConfirmText) {
      setCascadeConfirmText(
        `Atención: tenés ${activeCampaignsCount} campaña(s) activa(s). Cambiar este parámetro económico afectará filtros excluyentes, formularios y anuncios vigentes. Hacé clic nuevamente en "Confirmar cambio en memoria" para marcar qué configuraciones deben recalcularse.`,
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const updated = memoryEntries.map((m) =>
      m.fieldKey === fieldKey
        ? {
            ...m,
            value: editingMemoryValue.trim(),
            status: 'confirmada' as const,
            updatedAt: nowIso,
            requiresRecalculation: true,
          }
        : m,
    );
    setMemoryEntries(updated);
    setEditingMemoryKey(null);
    setCascadeConfirmText(null);
    setStatusMsg(
      'Memoria operativa actualizada. Se marcaron los filtros y formularios dependientes para revisión antes de aplicar.',
    );
    void persistSessionSnapshot({
      nextMemory: updated,
      auditAction: 'experience.memory_updated',
      auditSummary: `Memoria operativa actualizada para "${fieldKey}" con alerta de recálculo.`,
    });
  };

  const handleMaterializeAssets = async (target: 'opportunity' | 'form' | 'creative') => {
    if (!activeOrg || !canEdit) return;
    if (unresolvedBlockingCount > 0) {
      setErrorMsg('No podés desplegar activos mientras existan inconsistencias bloqueantes.');
      return;
    }

    setBusyStep(`deploy-${target}`);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const acceptedExcl = dynamicFilters
        .filter((f) => f.accepted && f.tier === 'excluyente')
        .map((f) => `${f.label}: ${f.expectedRule}`);
      const acceptedImp = dynamicFilters
        .filter((f) => f.accepted && f.tier === 'importante')
        .map((f) => `${f.label}: ${f.expectedRule}`);
      const acceptedPref = dynamicFilters
        .filter((f) => f.accepted && f.tier === 'preferencia')
        .map((f) => `${f.label}: ${f.expectedRule}`);

      const capitalEntry = memoryEntries.find(
        (m) =>
          m.fieldKey.toLowerCase().includes('capital') ||
          m.fieldKey.toLowerCase().includes('precio') ||
          m.fieldKey.toLowerCase().includes('inversion'),
      );
      const parsedCap = capitalEntry ? parseFirstNumber(capitalEntry.value) : 0;

      if (target === 'opportunity' && onSaveOpportunity) {
        const oppId = await onSaveOpportunity({
          existingId: linkedOpportunityId || undefined,
          opportunity: {
            title:
              simulation?.offeringSummary.slice(0, 120) ||
              goalInput.slice(0, 120) ||
              'Oportunidad guiada',
            opportunityType: detectedType,
            sectorId: detectedSectorId,
            subSector: detectedSectorName,
            locationScope: simulation?.zones || 'A definir según confirmación',
            currency,
            salePrice: parsedCap,
            initialInvestment: parsedCap,
            mandatoryMinimumCapital: parsedCap,
            maximumInvestment: parsedCap,
            additionalCosts: '',
            setupCosts: '',
            operatingExpensesEstimated: '',
            financingAvailable: false,
            financingConditions: '',
            mandatoryRequirements: acceptedExcl,
            negotiableRequirements: acceptedImp,
            desirableRequirements: acceptedPref,
            availabilityStatus: 'Activa desde asistente guiado',
            commercialConditions: simulation?.qualificationCriteria || '',
            documentationSummary: goalInput.slice(0, 1400),
            mediaReferences: [],
            linkedDossierId: '',
            status: 'borrador',
          },
        });
        if (oppId) {
          setLinkedOpportunityId(oppId);
          await persistSessionSnapshot({
            nextOppId: oppId,
            auditAction: 'experience.opportunity_created',
            auditSummary: `Oportunidad borrador creada desde asistente guiado (${detectedSectorName}).`,
          });
          setStatusMsg('Oportunidad guardada como borrador en Catálogo Comercial.');
        }
      }

      if (target === 'form' && onSaveSmartForm) {
        const questions =
          simulation?.buyerQuestions.length
            ? simulation.buyerQuestions
            : interviewQuestions.map((q) => q.prompt).slice(0, 6);
        const formId = await onSaveSmartForm({
          existingId: linkedFormId || undefined,
          form: {
            title: `Filtro · ${detectedSectorName}`.slice(0, 140),
            linkedOpportunityId: linkedOpportunityId || '',
            sectorId: detectedSectorId,
            showMinimumInvestment: parsedCap > 0,
            minimumInvestmentDisplay: parsedCap > 0 ? `${currency} ${parsedCap.toLocaleString('es-AR')}` : '',
            introMessage:
              simulation?.qualificationCriteria.slice(0, 480) ||
              'Respondé estas preguntas breves para verificar compatibilidad.',
            questions: questions.slice(0, 10),
            conditionalRules: [],
            requireEmailValidation: true,
            requirePhoneValidation: true,
            active: true,
            submissionsCount: 0,
          },
        });
        if (formId) {
          setLinkedFormId(formId);
          await persistSessionSnapshot({
            nextFormId: formId,
            auditAction: 'experience.form_created',
            auditSummary: `Formulario inteligente generado desde simulador (${detectedSectorName}).`,
          });
          setStatusMsg('Formulario Inteligente guardado con filtros de pre-calificación.');
        }
      }

      if (target === 'creative' && onCreateCreative) {
        const preview = simulation?.adPreviews[0];
        const creId = await onCreateCreative({
          title: `Anuncio guiado · ${detectedSectorName}`.slice(0, 140),
          format: 'feed',
          sectorName: detectedSectorName,
          headline: preview?.headline || `Propuesta ${detectedSectorName}`,
          primaryCopy: preview?.body || simulation?.offeringSummary || goalInput.slice(0, 1000),
          variantBCopy:
            simulation?.adPreviews[1]?.body ||
            'Consultá requisitos completos y disponibilidad actualizada.',
          videoScript:
            'Presentación clara de propuesta, requisitos mínimos y llamado a evaluación comercial.',
          landingHeadline: preview?.headline || detectedSectorName,
          policyCheckStatus: 'conforme',
          policyNotes: 'Generado desde Simulador Pre-Publicación sujeto a revisión humana.',
        });
        if (creId) {
          await persistSessionSnapshot({
            auditAction: 'experience.creative_created',
            auditSummary: `Pieza publicitaria enviada a Estudio Publicitario (${detectedSectorName}).`,
          });
          setStatusMsg('Anuncio enviado a Estudio Publicitario como borrador para aprobación.');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo materializar el activo en GELOB.',
      );
    } finally {
      setBusyStep(null);
    }
  };

  const handleAddManualFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilterLabel.trim() || !newFilterRule.trim()) return;
    const added: DynamicFilterRule = {
      id: `flt_usr_${Date.now()}`,
      label: newFilterLabel.trim().slice(0, 140),
      tier: newFilterTier,
      rationale: 'Agregado manualmente por el usuario.',
      fieldKey: `usr_${Date.now()}`,
      expectedRule: newFilterRule.trim().slice(0, 200),
      accepted: true,
      source: 'usuario_manual',
    };
    const nextFilters = [...dynamicFilters, added];
    setDynamicFilters(nextFilters);
    setNewFilterLabel('');
    setNewFilterRule('');
    void persistSessionSnapshot({ nextFilters });
  };

  return (
    <div className="space-y-6">
      {/* Progress Bar & Auto-Save / Resume Strip */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Motor de Experiencia Dinámica · Perfil activo: {experienceProfile}
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              Asistente guiado paso a paso (sin conocimientos técnicos)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {lastSavedAt && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Autoguardado</span>
              </span>
            )}
            {experienceSessions.length > 0 && (
              <select
                aria-label="Retomar sesión guardada"
                value={sessionId || ''}
                onChange={(e) => {
                  const found = experienceSessions.find((s) => s.id === e.target.value);
                  if (found) loadSessionIntoState(found);
                }}
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="">Retomar sesión anterior...</option>
                {experienceSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.detectedSectorName || 'Sesión'} · Paso {s.currentStep}/5
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <nav aria-label="Progreso del asistente" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEP_LABELS.map((item) => {
            const isActive = currentStep === item.step;
            const isCompleted = currentStep > item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setCurrentStep(item.step)}
                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold'
                    : isCompleted
                      ? 'border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-[#1e2d4a] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#131e36]/50'
                }`}
              >
                <span className="font-mono-tabular mr-1.5">0{item.step}.</span>
                <span>{item.title}</span>
              </button>
            );
          })}
        </nav>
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

      {/* STEP 1: PLAIN-LANGUAGE UNIFIED ENTRY */}
      {currentStep === 1 && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              1. Contanos qué querés vender, promocionar o analizar
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Escribilo o dictalo con tus palabras. GELOB detecta el rubro, prepara preguntas breves adaptadas y arma los filtros sin pedirte conocimientos de marketing.
            </p>
          </div>

          <textarea
            rows={4}
            maxLength={2000}
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            placeholder="Ej.: Quiero vender una franquicia de cafetería de especialidad en Córdoba y Rosario. Inversión total USD 65.000, necesito gente con al menos USD 45.000 líquidos y experiencia manejando personal."
            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="sr-only" htmlFor="wizard-currency">
                  Moneda base
                </label>
                <select
                  id="wizard-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] px-3 py-2 text-xs font-mono-tabular text-slate-800 dark:text-slate-100"
                >
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                  <option value="EUR">EUR</option>
                  <option value="MXN">MXN</option>
                  <option value="BRL">BRL</option>
                </select>
              </div>

              {isSpeechSupported && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    listeningVoice
                      ? 'border-red-400 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]'
                  }`}
                >
                  {listeningVoice ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  )}
                  <span>{listeningVoice ? 'Detener voz' : 'Dictar por voz'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={busyStep === 'interview'}
              onClick={() => void handleRunInterviewStep(2)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {busyStep === 'interview' ? 'Analizando propuesta...' : 'Iniciar entrevista inteligente'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: ADAPTIVE INTERVIEW */}
      {currentStep === 2 && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
            <div>
              <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Detectado: {detectedType} · {detectedSectorName} ({currency})
              </div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                2. Entrevista adaptativa (preguntas progresivas y concretas)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver al objetivo</span>
            </button>
          </div>

          {assistantSummary && (
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#070d1b]/50 border border-slate-200 dark:border-[#1e2d4a] rounded-lg p-3.5">
              {assistantSummary}
            </p>
          )}

          {interviewQuestions.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Todavía no hay preguntas generadas. Volvé al paso 1 o presioná recalcular entrevista.
            </div>
          ) : (
            <div className="space-y-4">
              {interviewQuestions.map((q, idx) => {
                const helpOpen = Boolean(openHelpIds[q.id]);
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Pregunta 0{idx + 1} · {q.indispensable ? 'Indispensable' : 'Opcional'}
                        </div>
                        <label
                          htmlFor={`exp-q-${q.id}`}
                          className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
                        >
                          {q.prompt}
                        </label>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenHelpIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 shrink-0"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>No estoy seguro / Ver ejemplos</span>
                      </button>
                    </div>

                    {q.quickOptions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {q.quickOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => handleAnswerQuestion(q.id, opt, true)}
                            className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                              q.answer === opt
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    <input
                      id={`exp-q-${q.id}`}
                      type="text"
                      value={q.answer}
                      onChange={(e) => handleAnswerQuestion(q.id, e.target.value, true)}
                      placeholder="Escribí tu respuesta o elegí una opción rápida..."
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />

                    {helpOpen && (
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] text-xs space-y-2">
                        {q.helpText && (
                          <p className="text-slate-700 dark:text-slate-300">{q.helpText}</p>
                        )}
                        {q.examples.length > 0 && (
                          <div className="text-slate-600 dark:text-slate-400">
                            Ejemplos: {q.examples.join(' · ')}
                          </div>
                        )}
                        {q.recommendedFallback && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-blue-700 dark:text-blue-400">
                              Alternativa recomendada: {q.recommendedFallback}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleAnswerQuestion(q.id, q.recommendedFallback, false)
                              }
                              className="px-2.5 py-1 rounded-md border border-blue-400 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              Usar alternativa recomendada
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={busyStep === 'interview'}
              onClick={() => void handleRunInterviewStep(2)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {busyStep === 'interview'
                  ? 'Adaptando preguntas...'
                  : 'Profundizar entrevista con respuestas'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextMem = mergeQuestionsIntoMemory(interviewQuestions, memoryEntries);
                setMemoryEntries(nextMem);
                setCurrentStep(3);
                void persistSessionSnapshot({ nextStep: 3, nextMemory: nextMem });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <span>Revisar filtros y consistencia</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: 3-TIER DYNAMIC FILTERS & INCONSISTENCY DETECTOR */}
      {currentStep === 3 && (
        <section className="space-y-6">
          {/* Missing Info & Inconsistency Blocker */}
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Detector de inconsistencias y faltantes críticos
                </h3>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {unresolvedBlockingCount} bloqueantes · {inconsistencies.length} detectados
              </span>
            </div>

            {inconsistencies.length === 0 ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  No se detectaron contradicciones entre precios, capital mínimo, presupuesto y requisitos.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {inconsistencies.map((inc) => (
                  <div
                    key={inc.id}
                    className={`p-4 rounded-xl border space-y-2 ${
                      inc.resolved
                        ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                        : inc.severity === 'bloqueante'
                          ? 'border-red-300 bg-red-50/60 dark:border-red-800/60 dark:bg-red-950/30'
                          : 'border-amber-300 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {inc.severity === 'bloqueante' ? 'Bloqueante' : 'Advertencia'} · {inc.title}
                      </span>
                      <span className="font-mono-tabular text-slate-500">{inc.category}</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {inc.explanation}
                    </p>
                    {inc.blockingQuestion && !inc.resolved && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={inc.resolutionNote}
                          onChange={(e) =>
                            setInconsistencies((prev) =>
                              prev.map((x) =>
                                x.id === inc.id ? { ...x, resolutionNote: e.target.value } : x,
                              ),
                            )
                          }
                          placeholder={inc.blockingQuestion}
                          className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextInc = inconsistencies.map((x) =>
                              x.id === inc.id ? { ...x, resolved: true } : x,
                            );
                            setInconsistencies(nextInc);
                            void persistSessionSnapshot({ nextInconsistencies: nextInc });
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600"
                        >
                          Marcar resuelto
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3-Tier Dynamic Filters */}
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  3. Motor de Filtros en 3 Niveles (aceptá, editá o eliminá cada criterio)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  GELOB nunca impone requisitos comerciales sin tu confirmación explícita.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver a entrevista</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(['excluyente', 'importante', 'preferencia'] as DynamicFilterTier[]).map(
                (tierKey) => {
                  const meta = TIER_META[tierKey];
                  const tierFilters = dynamicFilters.filter((f) => f.tier === tierKey);
                  return (
                    <div
                      key={tierKey}
                      className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/50 dark:bg-[#070d1b]/40 space-y-3"
                    >
                      <div>
                        <div className={`text-xs font-semibold ${meta.textClass}`}>
                          {meta.title} ({tierFilters.length})
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {meta.subtitle}
                        </p>
                      </div>

                      {tierFilters.length === 0 ? (
                        <div className="text-xs text-slate-400 py-3">
                          Sin filtros en este nivel.
                        </div>
                      ) : (
                        <ul className="space-y-2.5">
                          {tierFilters.map((f) => {
                            const isEditing = editingFilterId === f.id;
                            return (
                              <li
                                key={f.id}
                                className="p-3 rounded-lg bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] space-y-2 text-xs"
                              >
                                {isEditing ? (
                                  <div className="space-y-2">
                                    <input
                                      type="text"
                                      value={f.label}
                                      onChange={(e) =>
                                        setDynamicFilters((prev) =>
                                          prev.map((x) =>
                                            x.id === f.id ? { ...x, label: e.target.value } : x,
                                          ),
                                        )
                                      }
                                      className="w-full rounded border border-slate-300 dark:border-[#273859] px-2 py-1 text-xs bg-white dark:bg-[#070d1b]"
                                    />
                                    <input
                                      type="text"
                                      value={f.expectedRule}
                                      onChange={(e) =>
                                        setDynamicFilters((prev) =>
                                          prev.map((x) =>
                                            x.id === f.id
                                              ? { ...x, expectedRule: e.target.value }
                                              : x,
                                          ),
                                        )
                                      }
                                      className="w-full rounded border border-slate-300 dark:border-[#273859] px-2 py-1 text-xs bg-white dark:bg-[#070d1b]"
                                    />
                                    <select
                                      value={f.tier}
                                      onChange={(e) =>
                                        setDynamicFilters((prev) =>
                                          prev.map((x) =>
                                            x.id === f.id
                                              ? {
                                                  ...x,
                                                  tier: e.target.value as DynamicFilterTier,
                                                }
                                              : x,
                                          ),
                                        )
                                      }
                                      className="w-full rounded border border-slate-300 dark:border-[#273859] px-2 py-1 text-xs bg-white dark:bg-[#070d1b]"
                                    >
                                      <option value="excluyente">Excluyente</option>
                                      <option value="importante">Importante</option>
                                      <option value="preferencia">Preferencia</option>
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingFilterId(null);
                                        void persistSessionSnapshot();
                                      }}
                                      className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px]"
                                    >
                                      Guardar filtro
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                                      {f.label}
                                    </div>
                                    <div className="text-slate-700 dark:text-slate-300">
                                      Regla: {f.expectedRule}
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {f.rationale}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextF = dynamicFilters.map((x) =>
                                            x.id === f.id ? { ...x, accepted: !x.accepted } : x,
                                          );
                                          setDynamicFilters(nextF);
                                          void persistSessionSnapshot({ nextFilters: nextF });
                                        }}
                                        className={`px-2 py-0.5 rounded border text-[11px] ${
                                          f.accepted
                                            ? 'border-emerald-400 text-emerald-700 dark:text-emerald-400'
                                            : 'border-slate-300 text-slate-500'
                                        }`}
                                      >
                                        {f.accepted ? 'Activo' : 'Pausado'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingFilterId(f.id)}
                                        className="text-blue-600 dark:text-blue-400 inline-flex items-center gap-0.5"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                        <span>Editar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextF = dynamicFilters.filter((x) => x.id !== f.id);
                                          setDynamicFilters(nextF);
                                          void persistSessionSnapshot({ nextFilters: nextF });
                                        }}
                                        className="text-red-600 dark:text-red-400 inline-flex items-center gap-0.5"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        <span>Eliminar</span>
                                      </button>
                                    </div>
                                  </>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                },
              )}
            </div>

            <form
              onSubmit={handleAddManualFilter}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-slate-200 dark:border-[#1e2d4a]"
            >
              <input
                type="text"
                value={newFilterLabel}
                onChange={(e) => setNewFilterLabel(e.target.value)}
                placeholder="Nuevo criterio (ej.: Experiencia operativa)"
                className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newFilterRule}
                onChange={(e) => setNewFilterRule(e.target.value)}
                placeholder="Regla esperada (ej.: Al menos 2 años en gastronomía)"
                className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs"
              />
              <select
                value={newFilterTier}
                onChange={(e) => setNewFilterTier(e.target.value as DynamicFilterTier)}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
              >
                <option value="excluyente">Excluyente</option>
                <option value="importante">Importante</option>
                <option value="preferencia">Preferencia</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </form>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={busyStep === 'simulate' || unresolvedBlockingCount > 0}
                onClick={() => void handleRunSimulator()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {busyStep === 'simulate'
                    ? 'Generando vista previa...'
                    : 'Generar Simulador Pre-Publicación'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STEP 4: PRE-PUBLISH STRATEGY SIMULATOR */}
      {currentStep === 4 && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                4. Simulador Pre-Publicación (vista previa antes de aprobar o invertir)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revisá cada detalle antes de crear la publicación, formularios o campañas reales.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Volver a filtros</span>
            </button>
          </div>

          {!simulation ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Todavía no generaste la simulación previa de esta sesión.
              </p>
              <button
                type="button"
                disabled={busyStep === 'simulate'}
                onClick={() => void handleRunSimulator()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white"
              >
                <Sparkles className="h-4 w-4" />
                <span>{busyStep === 'simulate' ? 'Simulando...' : 'Generar simulación ahora'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200">
                <strong>Aviso metodológico:</strong> {simulation.isEstimationDisclaimer}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Qué se promocionará y a quién
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{simulation.offeringSummary}</p>
                  <div className="text-slate-600 dark:text-slate-400">
                    <strong>Comprador objetivo:</strong> {simulation.targetAudience}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    <strong>Zonas:</strong> {simulation.zones}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Presupuesto sugerido y canales (estimación)
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-blue-600 dark:text-blue-400">
                    {simulation.proposedBudget}
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">
                    <strong>Canales:</strong> {simulation.channels.join(', ')}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    <strong>Criterio de calificación:</strong> {simulation.qualificationCriteria}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {simulation.adPreviews.map((ad, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-1.5 text-xs"
                  >
                    <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      Vista previa anuncio · {ad.channel}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {ad.headline}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                      {ad.body}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Preguntas y filtros aplicados
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {simulation.buyerQuestions.map((q, i) => (
                      <li key={i}>• {q}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Métricas a medir
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {simulation.metricsToTrack.map((m, i) => (
                      <li key={i}>• {m}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                  <div className="font-semibold text-amber-700 dark:text-amber-400">
                    Riesgos, limitaciones y recomendaciones
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {[...simulation.risks, ...simulation.recommendations].slice(0, 5).map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={simulation.approvedByUser}
                    onChange={(e) => {
                      const nextSim = { ...simulation, approvedByUser: e.target.checked };
                      setSimulation(nextSim);
                      void persistSessionSnapshot({
                        nextSimulation: nextSim,
                        nextStatus: e.target.checked ? 'confirmado' : 'simulado',
                      });
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Confirmo que revisé la simulación previa y deseo continuar al despliegue</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentStep(5);
                    void persistSessionSnapshot({ nextStep: 5 });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <span>Confirmar y preparar activos</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STEP 5: CONFIRMATION, MATERIALIZATION, OPERATIONAL MEMORY & PROACTIVE INTELLIGENCE */}
      {currentStep === 5 && (
        <section className="space-y-6">
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  5. Confirmación final y sincronización con módulos GELOB
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Creá la oportunidad, el formulario de calificación y los anuncios en borrador sin activar gasto hasta tu aprobación final.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver al simulador</span>
              </button>
            </div>

            {!activeOrg ? (
              <div className="text-xs text-amber-700 dark:text-amber-400">
                Creá o seleccioná tu organización en Cuenta y Plan para guardar oportunidades, formularios y anuncios en Firestore.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  disabled={!canEdit || busyStep === 'deploy-opportunity'}
                  onClick={() => void handleMaterializeAssets('opportunity')}
                  className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] hover:border-blue-500 text-left space-y-1.5 transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    <Layers className="h-4 w-4" />
                    <span>{linkedOpportunityId ? 'Actualizar Oportunidad' : 'Crear Oportunidad'}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Guarda condiciones, capital mínimo y filtros en 3 niveles como borrador en Catálogo Comercial.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!canEdit || busyStep === 'deploy-form'}
                  onClick={() => void handleMaterializeAssets('form')}
                  className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] hover:border-blue-500 text-left space-y-1.5 transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    <ClipboardList className="h-4 w-4" />
                    <span>{linkedFormId ? 'Actualizar Formulario' : 'Crear Formulario'}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Publica preguntas adaptadas y filtro económico en Formularios Inteligentes.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!canEdit || busyStep === 'deploy-creative'}
                  onClick={() => void handleMaterializeAssets('creative')}
                  className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] hover:border-blue-500 text-left space-y-1.5 transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                    <PenTool className="h-4 w-4" />
                    <span>Crear Anuncio en Estudio</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Envía las creatividades y guiones del simulador a Estudio Publicitario para revisión.
                  </p>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ALWAYS ACCESSIBLE: OPERATIONAL MEMORY & CASCADE CONTINUITY (§39) + PROACTIVE INTELLIGENCE (§37) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Memoria Operativa y Continuidad
              </h3>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500">
              {memoryEntries.length} registros
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            GELOB conserva tus datos confirmados para no re-preguntar y detecta qué configuraciones requieren recálculo si cambiás precios, presupuestos o condiciones.
          </p>

          {cascadeConfirmText && (
            <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Impacto en campañas activas detectado</span>
              </div>
              <p>{cascadeConfirmText}</p>
            </div>
          )}

          {memoryEntries.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              A medida que respondas la entrevista, la memoria operativa registrará aquí el estado de cada dato.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {memoryEntries.map((mem) => {
                const st = MEMORY_STATUS_LABEL[mem.status] ?? MEMORY_STATUS_LABEL.pendiente;
                const isEditing = editingMemoryKey === mem.fieldKey;
                return (
                  <li key={mem.fieldKey} className="py-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {mem.label}
                      </span>
                      <span className={`font-medium ${st.cls}`}>{st.label}</span>
                    </div>

                    {isEditing ? (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={editingMemoryValue}
                          onChange={(e) => setEditingMemoryValue(e.target.value)}
                          className="flex-1 rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleMemoryEditCommit(mem.fieldKey)}
                          className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px]"
                        >
                          Confirmar cambio en memoria
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                        <span>{mem.value || 'Sin definir'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoryKey(mem.fieldKey);
                            setEditingMemoryValue(mem.value);
                            setCascadeConfirmText(null);
                          }}
                          className="text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                        >
                          Editar
                        </button>
                      </div>
                    )}

                    {mem.requiresRecalculation && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400">
                        Modificado: requiere recalcular {mem.impactOnConfigs.join(', ') || 'filtros y simulador'}.
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Inteligencia Comercial Proactiva
              </h3>
            </div>
            <button
              type="button"
              disabled={busyStep === 'proactive' || !user}
              onClick={() => void handleRunProactiveCheck()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{busyStep === 'proactive' ? 'Analizando...' : 'Evaluar mejoras'}</span>
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Detecta oportunidades de mejora en tus campañas, formularios y filtros basándose en tus datos reales. Requiere tu autorización antes de aplicarse.
          </p>

          {proactiveRecommendations.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              Presioná &quot;Evaluar mejoras&quot; para que GELOB revise oportunidades, leads y campañas actuales.
            </div>
          ) : (
            <div className="space-y-3">
              {proactiveRecommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/50 dark:bg-[#070d1b]/40 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {rec.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-blue-600 dark:text-blue-400">
                      {rec.agentType}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">
                    <strong>Motivo:</strong> {rec.reason}
                  </p>
                  <div className="text-emerald-700 dark:text-emerald-400">
                    <strong>Beneficio esperado:</strong> {rec.expectedBenefit}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    <strong>Riesgos:</strong> {rec.risks} · Impacto en: {rec.affectedTarget}
                  </div>

                  {rec.status === 'pendiente' ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onAddQueueItems && activeOrg && (
                        <button
                          type="button"
                          disabled={!canEdit || busyStep === `queue-${rec.id}`}
                          onClick={() => void handleSendProactiveToQueue(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-medium disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>Enviar a Cola de Aprobación</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const updated = proactiveRecommendations.map((r) =>
                            r.id === rec.id ? { ...r, status: 'descartada' as const } : r,
                          );
                          setProactiveRecommendations(updated);
                          void persistSessionSnapshot({ nextProactive: updated });
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-[#273859] text-[11px]"
                      >
                        Descartar
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3 w-3" />
                      <span>
                        {rec.status === 'aprobada'
                          ? 'Enviada a Cola de Aprobación'
                          : 'Descartada'}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {activeOrg && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('automatizaciones')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>Revisar Cola de Aprobación</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

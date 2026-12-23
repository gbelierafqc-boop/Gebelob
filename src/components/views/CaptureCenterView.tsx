import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inferCapitalState, LeadWriteData, mergeIncomingLead } from '../../utils/leadMerge';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  Inbox,
  Mail,
  Plus,
  RefreshCw,
  Sparkles,
  Webhook,
} from 'lucide-react';
import {
  AdCampaignRecord,
  CaptureEntryRecord,
  CaptureStatus,
  CommercialGoalDraft,
  FranchiseDossierRecord,
  LeadCapitalState,
  LeadCommunicationEntry,
  LeadOriginChannel,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  PublicSubmissionRecord,
  SectorConfigRecord,
  UserProfileMode,
  WebhookQueuedLead,
} from '../../types/gelob';
import {
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
} from '../../lib/firebase';
import { isHighPrioritySpeedToLead } from '../../utils/attributionAndConversions';
import { sendGmailMessage } from '../../utils/googleWorkspace';
import {
  CAPITAL_STATE_LABELS,
  findDuplicateLead,
  LEAD_CATEGORY_LABELS,
  parseNumericValue,
  scoreLeadCompatibility,
  validateContactData,
} from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface CaptureCenterViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  opportunities?: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  captures: CaptureEntryRecord[];
  publicSubmissions?: PublicSubmissionRecord[];
  onSyncPublicSubmissions?: () => Promise<number>;
  onRefreshOrg?: () => Promise<void>;
  onCreateCaptureWithLead: (params: {
    capture: {
      channel: CaptureEntryRecord['channel'];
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
  onUpdateCaptureStatus: (params: {
    captureId: string;
    status: CaptureStatus;
    assignedBranch: string;
  }) => Promise<void>;
  onSaveLead?: (params: {
    existingId?: string;
    lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

interface AiReplySuggestionDraft {
  suggestedReply: string;
  qualificationFollowUpQuestion: string;
  urgencyAssessment: string;
  requiresHumanReviewNote: string;
}

const CHANNEL_LABELS: Record<LeadOriginChannel, string> = {
  whatsapp: 'WhatsApp Business',
  instagram: 'Instagram DM / Lead',
  facebook: 'Facebook Lead Ads',
  formulario: 'Formulario progresivo',
  manual: 'Ingreso manual',
};

function normalizeCaptureKey(cap: CaptureEntryRecord): string {
  const contact = cap.contactInfo.trim().toLowerCase();
  if (contact && contact !== 'sin contacto') {
    return contact.replace(/\s+/g, '');
  }
  return cap.senderName.trim().toLowerCase();
}

export const CaptureCenterView: React.FC<CaptureCenterViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs,
  franchiseDossiers,
  opportunities = [],
  campaigns,
  leads,
  captures,
  publicSubmissions = [],
  onSyncPublicSubmissions,
  onRefreshOrg,
  onCreateCaptureWithLead,
  onUpdateCaptureStatus,
  onSaveLead,
  onNavigateSection,
}) => {
  const [channelFilter, setChannelFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | CaptureStatus>('todos');
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [showWebhookPanel, setShowWebhookPanel] = useState(false);

  const [pendingWebhookLeads, setPendingWebhookLeads] = useState<WebhookQueuedLead[]>([]);
  const [webhookConfigStatus, setWebhookConfigStatus] = useState<{
    metaWebhookTokenConfigured: boolean;
    metaAppSecretConfigured: boolean;
    metaPageTokenConfigured: boolean;
    gelobWebhookTokenConfigured: boolean;
    metaCapiConfigured: boolean;
    ga4MpConfigured: boolean;
  } | null>(null);
  const [loadingWebhooks, setLoadingWebhooks] = useState(false);
  const [importingWebhooks, setImportingWebhooks] = useState(false);
  const [syncingPublicSubs, setSyncingPublicSubs] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);

  const [channel, setChannel] = useState<LeadOriginChannel>('whatsapp');
  const [senderName, setSenderName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [capitalState, setCapitalState] = useState<LeadCapitalState>('liquido_disponible_hoy');
  const [urgency, setUrgency] = useState<OrganizationLeadRecord['urgency']>('30_dias');
  const [campaignId, setCampaignId] = useState('');
  const [assignedBranch, setAssignedBranch] = useState('Casa Central');
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string>('');
  const [selectedDossierId, setSelectedDossierId] = useState<string>('');
  const [progressiveAnswers, setProgressiveAnswers] = useState<Record<number, string>>({});
  const [messageSummary, setMessageSummary] = useState('');
  const [consentRecorded, setConsentRecorded] = useState(true);

  const [draftsByCapture, setDraftsByCapture] = useState<Record<string, AiReplySuggestionDraft>>({});
  const [suggestingCaptureId, setSuggestingCaptureId] = useState<string | null>(null);
  const [approvingCaptureId, setApprovingCaptureId] = useState<string | null>(null);
  const [gmailConfirmCaptureId, setGmailConfirmCaptureId] = useState<string | null>(null);
  const [gmailToEmail, setGmailToEmail] = useState('');
  const [gmailSubject, setGmailSubject] = useState('');
  const [sendingGmailId, setSendingGmailId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Descarta respuestas viejas: una consulta iniciada antes de importar no debe reponer la cola.
  const pendingRequestRef = useRef(0);
  const activeOrgId = activeOrg?.id;
  const fetchPendingWebhooks = useCallback(async () => {
    if (!user || !activeOrgId) return;
    const requestId = ++pendingRequestRef.current;
    setLoadingWebhooks(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(`/api/webhooks/leads/${encodeURIComponent(activeOrgId)}/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        pendingLeads?: WebhookQueuedLead[];
        configStatus?: typeof webhookConfigStatus;
      };
      if (requestId !== pendingRequestRef.current) return;
      if (Array.isArray(data.pendingLeads)) {
        setPendingWebhookLeads(data.pendingLeads);
      }
      if (data.configStatus) {
        setWebhookConfigStatus(data.configStatus);
      }
    } catch {
      // Ignore background poll error
    } finally {
      setLoadingWebhooks(false);
    }
  }, [user, activeOrgId]);

  useEffect(() => {
    if (user && activeOrgId) {
      void fetchPendingWebhooks();
    }
  }, [user, activeOrgId, fetchPendingWebhooks]);

  const activeOpportunity = useMemo(
    () => opportunities.find((o) => o.id === selectedOpportunityId) ?? null,
    [opportunities, selectedOpportunityId],
  );

  const activeDossier = useMemo(
    () => franchiseDossiers.find((d) => d.id === selectedDossierId) ?? null,
    [franchiseDossiers, selectedDossierId],
  );

  const activeQuestions = useMemo(() => {
    if (activeDossier && activeDossier.qualificationQuestions.length > 0) {
      return activeDossier.qualificationQuestions;
    }
    const matchingSector = sectorConfigs.find((s) => s.id === goalDraft.sectorId);
    if (matchingSector && matchingSector.progressiveQuestions.length > 0) {
      return matchingSector.progressiveQuestions;
    }
    return [
      '¿Con qué presupuesto o capital líquido disponible contás?',
      '¿En qué ciudad o zona proyectás concretar la operación?',
    ];
  }, [activeDossier, goalDraft.sectorId, sectorConfigs]);

  const repeatCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    captures.forEach((cap) => {
      const key = normalizeCaptureKey(cap);
      if (key) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    });
    return counts;
  }, [captures]);

  const matchedLeadByCaptureId = useMemo(() => {
    const map = new Map<string, OrganizationLeadRecord>();
    captures.forEach((cap) => {
      let match: OrganizationLeadRecord | null = cap.linkedLeadId
        ? (leads.find((l) => l.id === cap.linkedLeadId) ?? null)
        : null;
      if (!match) {
        const contactLower = cap.contactInfo.toLowerCase();
        const parts = cap.contactInfo.split('·').map((p) => p.trim());
        const emailPart = parts.find((p) => p.includes('@')) || '';
        const phonePart =
          parts.find((p) => !p.includes('@') && /\d{5,}/.test(p.replace(/\D/g, ''))) || '';
        match = findDuplicateLead(leads, emailPart, phonePart);
        if (!match) {
          const senderLower = cap.senderName.trim().toLowerCase();
          match =
            leads.find(
              (l) =>
                (l.email && contactLower.includes(l.email.toLowerCase())) ||
                l.fullName.trim().toLowerCase() === senderLower,
            ) ?? null;
        }
      }
      if (match) {
        map.set(cap.id, match);
      }
    });
    return map;
  }, [captures, leads]);

  const inboxSummary = useMemo(() => {
    const pendingCount = captures.filter((c) => c.status === 'nuevo').length;
    const inAttentionCount = captures.filter((c) => c.status === 'en_atencion').length;
    const repeatedCount = captures.filter((c) => (repeatCountMap.get(normalizeCaptureKey(c)) ?? 0) > 1).length;
    return {
      total: captures.length,
      pendingCount,
      inAttentionCount,
      repeatedCount,
    };
  }, [captures, repeatCountMap]);

  const speedToLeadAlerts = useMemo(
    () =>
      leads
        .filter((l) => isHighPrioritySpeedToLead(l, captures))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [leads, captures],
  );

  const pendingPublicSubmissionsCount = useMemo(
    () => publicSubmissions.filter((s) => s.status === 'pendiente_sync').length,
    [publicSubmissions],
  );

  const filteredCaptures = useMemo(() => {
    return captures.filter((c) => {
      if (channelFilter !== 'todos' && c.channel !== channelFilter) return false;
      if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
      return true;
    });
  }, [captures, channelFilter, statusFilter]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Centro de Captación Multicanal"
        moduleTitle="Centro de Captación"
        moduleDescription="Unificá consultas desde WhatsApp, Instagram, Facebook y formularios progresivos con deduplicación, calificación automática y asignación por sucursal."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const handleSubmitCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite registrar consultas.');
      return;
    }
    if (!senderName.trim()) {
      setErrorMsg('Ingresá el nombre del interesado.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const duplicate = findDuplicateLead(leads, email, phone);
      const declaredBudget = parseNumericValue(budgetInput);
      const validation = validateContactData({
        fullName: senderName,
        email,
        phone,
        declaredBudget,
        capitalState,
      });
      const scoring = scoreLeadCompatibility({
        fullName: senderName,
        email,
        phone,
        declaredBudget,
        capitalState,
        urgency,
        location,
        originChannel: channel,
        verificationStatus: 'declarado',
        consentRecorded,
        goalDraft,
        sectorId: activeOpportunity?.sectorId || activeDossier?.detectedSectorId || goalDraft.sectorId,
        sectorConfigs,
        opportunity: activeOpportunity,
        overrideMin: activeDossier ? parseNumericValue(activeDossier.investmentMin) : undefined,
        overrideMax: activeDossier ? parseNumericValue(activeDossier.investmentMax) : undefined,
      });

      const progressiveNotes = activeQuestions
        .map((q, idx) => {
          const ans = (progressiveAnswers[idx] || '').trim();
          return ans ? `${q} -> ${ans}` : '';
        })
        .filter(Boolean)
        .join(' | ');

      const fullSummary = [messageSummary.trim(), progressiveNotes]
        .filter(Boolean)
        .join(' · ');

      await onCreateCaptureWithLead({
        existingLeadId: duplicate?.id,
        capture: {
          channel,
          senderName: senderName.trim(),
          contactInfo: [email.trim(), phone.trim()].filter(Boolean).join(' · ') || 'Sin contacto',
          messageSummary: fullSummary || 'Consulta sin detalle adicional',
          assignedBranch: assignedBranch.trim() || 'Casa Central',
        },
        leadData: {
          fullName: senderName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          sectorId:
            activeOpportunity?.sectorId ||
            activeDossier?.detectedSectorId ||
            goalDraft.sectorId ||
            'inmobiliario',
          location: location.trim(),
          declaredBudget,
          currency: activeOpportunity?.currency || activeDossier?.currency || activeOrg.defaultCurrency,
          urgency,
          originChannel: channel,
          campaignId: campaignId || activeDossier?.linkedCampaignId || '',
          consentRecorded,
          verificationStatus: 'declarado',
          pipelineStage:
            duplicate?.pipelineStage ||
            (scoring.leadCategory === 'invalido'
              ? 'descartado'
              : scoring.leadCategory === 'pendiente_validacion'
                ? 'pendiente_validacion'
                : scoring.leadCategory === 'no_calificado'
                  ? 'no_calificado'
                  : 'nuevo'),
          closedRevenue: duplicate?.closedRevenue || 0,
          score: scoring.score,
          priorityLabel: scoring.priorityLabel,
          scoreBreakdown: scoring.scoreBreakdown,
          notes: fullSummary,
          linkedOpportunityId: activeOpportunity?.id || '',
          capitalState,
          leadCategory: scoring.leadCategory,
          meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
          disqualificationReason: scoring.disqualificationReason || validation.issues.join(' · '),
          missingData: scoring.missingData,
          confidenceLevel: scoring.confidenceLevel,
          evaluatedAt: scoring.evaluatedAt,
        },
      });

      setStatusMsg(
        `Consulta registrada vía ${CHANNEL_LABELS[channel]} · ${LEAD_CATEGORY_LABELS[scoring.leadCategory]} (${scoring.score}/100)${duplicate ? ' (vinculada a contacto existente)' : ''}.`,
      );
      setSenderName('');
      setEmail('');
      setPhone('');
      setLocation('');
      setBudgetInput('');
      setMessageSummary('');
      setProgressiveAnswers({});
      setShowIntakeForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la consulta.');
    } finally {
      setSaving(false);
    }
  };

  const handleSuggestReply = async (cap: CaptureEntryRecord) => {
    if (!user) return;
    setSuggestingCaptureId(cap.id);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const matchedLead = matchedLeadByCaptureId.get(cap.id) ?? null;
      const linkedOpp = matchedLead?.linkedOpportunityId
        ? opportunities.find((o) => o.id === matchedLead.linkedOpportunityId)
        : opportunities[0];
      const oppSummary = linkedOpp
        ? `${linkedOpp.title} (${linkedOpp.currency} ${linkedOpp.mandatoryMinimumCapital || linkedOpp.salePrice})`
        : goalDraft.offeringName || activeOrg.name;

      const token = await user.getIdToken();
      const resp = await fetch('/api/capture/suggest-reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          senderName: cap.senderName,
          channel: CHANNEL_LABELS[cap.channel],
          messageSummary: cap.messageSummary,
          leadScore: matchedLead?.score ?? cap.leadScore,
          leadCategory: matchedLead?.leadCategory ?? 'requiere_revision',
          declaredBudget: matchedLead?.declaredBudget ?? 0,
          currency: matchedLead?.currency ?? activeOrg.defaultCurrency,
          opportunitySummary: oppSummary,
        }),
      });
      const data = (await resp.json()) as {
        suggestion?: AiReplySuggestionDraft;
        error?: string;
      };
      if (!resp.ok || !data.suggestion) {
        throw new Error(data.error || 'No se pudo generar la sugerencia de respuesta.');
      }
      setDraftsByCapture((prev) => ({
        ...prev,
        [cap.id]: data.suggestion!,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo redactar el borrador de respuesta.',
      );
    } finally {
      setSuggestingCaptureId(null);
    }
  };

  const handleApproveAndLogReply = async (cap: CaptureEntryRecord) => {
    if (!canEdit || !user) return;
    const draft = draftsByCapture[cap.id];
    if (!draft) return;

    setApprovingCaptureId(cap.id);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      await onUpdateCaptureStatus({
        captureId: cap.id,
        status: 'en_atencion',
        assignedBranch: cap.assignedBranch,
      });

      const matchedLead = matchedLeadByCaptureId.get(cap.id) ?? null;
      if (matchedLead && onSaveLead) {
        const entry: LeadCommunicationEntry = {
          id: `comm_${Date.now()}`,
          channel: CHANNEL_LABELS[cap.channel],
          note: `[Borrador aprobado manualmente] ${draft.suggestedReply} · Próxima pregunta: ${draft.qualificationFollowUpQuestion}`,
          createdAt: new Date().toISOString(),
          authorEmail: user.email || '',
        };
        const { id: _id, orgId: _orgId, createdByUid: _uid, createdAt: _ca, updatedAt: _ua, ...rest } =
          matchedLead;
        await onSaveLead({
          existingId: matchedLead.id,
          lead: {
            ...rest,
            communications: [entry, ...(matchedLead.communications ?? [])].slice(0, 20),
            nextAction: draft.qualificationFollowUpQuestion,
            pipelineStage:
              matchedLead.pipelineStage === 'nuevo' ? 'en_seguimiento' : matchedLead.pipelineStage,
          },
        });
      }

      setStatusMsg(
        `Respuesta aprobada para ${cap.senderName} y registrada en el historial${matchedLead && onSaveLead ? ' del CRM' : ''}. GELOB no envía mensajes automáticos sin tu confirmación directa en el canal.`,
      );
      setDraftsByCapture((prev) => {
        const next = { ...prev };
        delete next[cap.id];
        return next;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo aprobar y registrar la respuesta.',
      );
    } finally {
      setApprovingCaptureId(null);
    }
  };

  const handleOpenGmailConfirm = (cap: CaptureEntryRecord) => {
    const matchedLead = matchedLeadByCaptureId.get(cap.id) ?? null;
    const contactParts = cap.contactInfo.split('·').map((p) => p.trim());
    const emailFromContact = contactParts.find((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p)) || '';
    setGmailToEmail(matchedLead?.email || emailFromContact);
    setGmailSubject(`Seguimiento de tu consulta — ${activeOrg.name}`);
    setGmailConfirmCaptureId(cap.id);
    setErrorMsg(null);
  };

  const handleConfirmAndSendGmail = async (cap: CaptureEntryRecord) => {
    if (!canEdit || !user) return;
    const draft = draftsByCapture[cap.id];
    if (!draft) return;
    const to = gmailToEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setErrorMsg('Ingresá un correo electrónico válido para enviar por Gmail.');
      return;
    }

    setSendingGmailId(cap.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let token = getWorkspaceAccessToken();
      if (!token) {
        const connected = await connectGoogleWorkspace(user.email || 'gbeliera.fqc@gmail.com');
        token = connected.accessToken;
      }
      const fullBody = `${draft.suggestedReply.trim()}\n\n${draft.qualificationFollowUpQuestion.trim()}`;
      await sendGmailMessage(token, {
        to,
        subject: gmailSubject.trim() || `Consulta en ${activeOrg.name}`,
        bodyText: fullBody,
      });

      await onUpdateCaptureStatus({
        captureId: cap.id,
        status: 'en_atencion',
        assignedBranch: cap.assignedBranch,
      });

      const matchedLead = matchedLeadByCaptureId.get(cap.id) ?? null;
      if (matchedLead && onSaveLead) {
        const entry: LeadCommunicationEntry = {
          id: `comm_${Date.now()}`,
          channel: 'Gmail (confirmado)',
          note: `[Enviado a ${to}] ${draft.suggestedReply} · Pregunta: ${draft.qualificationFollowUpQuestion}`,
          createdAt: new Date().toISOString(),
          authorEmail: user.email || '',
        };
        const { id: _id, orgId: _orgId, createdByUid: _uid, createdAt: _ca, updatedAt: _ua, ...rest } =
          matchedLead;
        await onSaveLead({
          existingId: matchedLead.id,
          lead: {
            ...rest,
            communications: [entry, ...(matchedLead.communications ?? [])].slice(0, 20),
            nextAction: draft.qualificationFollowUpQuestion,
            pipelineStage:
              matchedLead.pipelineStage === 'nuevo' ? 'en_seguimiento' : matchedLead.pipelineStage,
          },
        });
      }

      setStatusMsg(`Correo enviado vía Gmail a ${to} y registrado en el historial de atención.`);
      setGmailConfirmCaptureId(null);
      setDraftsByCapture((prev) => {
        const next = { ...prev };
        delete next[cap.id];
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo enviar el correo vía Gmail.');
    } finally {
      setSendingGmailId(null);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Bandeja unificada multicanal con asistencia IA
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Consultas y Mensajes'
              : 'Centro de Captación Multicanal'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Centralizá consultas entrantes, detectá contactos repetidos, redactá borradores sugeridos de calificación y aprobá manualmente el seguimiento hacia el CRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowWebhookPanel((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <Webhook className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              Webhooks y enlaces ({pendingWebhookLeads.length + pendingPublicSubmissionsCount})
            </span>
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setShowIntakeForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Ingresar consulta / Probar formulario</span>
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Consultas totales
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-50">
            {inboxSummary.total}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Sin atender (Nuevas)
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-400">
            {inboxSummary.pendingCount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            En atención activa
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-50">
            {inboxSummary.inAttentionCount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Contactos repetidos detectados
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-50">
            {inboxSummary.repeatedCount}
          </div>
        </div>
      </section>

      {speedToLeadAlerts.length > 0 && (
        <section
          role="region"
          aria-label="Alertas Speed-to-Lead"
          className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Alerta Speed-to-Lead: {speedToLeadAlerts.length} comprador(es) calificado(s) o PREMIUM esperando primer contacto rápido
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('crm')}
              className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium"
            >
              Atender en CRM
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {speedToLeadAlerts.map((lead) => (
              <div
                key={lead.id}
                className="rounded-lg bg-white/90 dark:bg-[#0e1629] border border-amber-200 dark:border-amber-800/50 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {lead.fullName} · {lead.currency} {lead.declaredBudget.toLocaleString('es-AR')}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {lead.email || lead.phone || 'Sin contacto'}
                    {lead.utmSource ? ` · UTM: ${lead.utmSource}` : ''}
                    {lead.utmCampaign ? ` / ${lead.utmCampaign}` : ''}
                  </div>
                </div>
                <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                  {lead.score}/100
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {(showWebhookPanel || pendingWebhookLeads.length > 0 || pendingPublicSubmissionsCount > 0) && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Webhook className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Recepción automática: Formularios públicos y Webhooks (Meta Lead Ads / WhatsApp / Zapier)</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Endpoint receptor exclusivo de {activeOrg.name} para recibir leads instantáneos de Meta, mensajes de WhatsApp Cloud API o automatizaciones externas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingWebhooks}
                onClick={() => void fetchPendingWebhooks()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingWebhooks ? 'animate-spin' : ''}`} />
                <span>Actualizar cola</span>
              </button>
              {onSyncPublicSubmissions && (
                <button
                  type="button"
                  disabled={!canEdit || syncingPublicSubs}
                  onClick={async () => {
                    setSyncingPublicSubs(true);
                    setErrorMsg(null);
                    try {
                      const imported = await onSyncPublicSubmissions();
                      if (onRefreshOrg) await onRefreshOrg();
                      setStatusMsg(
                        imported > 0
                          ? `Se importaron ${imported} consulta(s) de formularios/landings públicas.`
                          : 'No hay consultas públicas pendientes de sincronizar.',
                      );
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Error al sincronizar consultas públicas.',
                      );
                    } finally {
                      setSyncingPublicSubs(false);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-50"
                >
                  {syncingPublicSubs
                    ? 'Sincronizando...'
                    : `Sincronizar formularios públicos (${pendingPublicSubmissionsCount})`}
                </button>
              )}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-[#070d1b]/70 border border-slate-200 dark:border-[#1e2d4a] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">
                URL Webhook POST / GET (Meta Lead Ads, WhatsApp Cloud API, Make/Zapier)
              </div>
              <div className="font-mono-tabular text-slate-800 dark:text-slate-200 truncate">
                {typeof window !== 'undefined'
                  ? `${window.location.origin}/api/webhooks/leads/${activeOrg.id}`
                  : `/api/webhooks/leads/${activeOrg.id}`}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}/api/webhooks/leads/${activeOrg.id}`;
                try {
                  await navigator.clipboard.writeText(url);
                  setCopiedWebhookUrl(true);
                  setTimeout(() => setCopiedWebhookUrl(false), 2000);
                } catch {
                  setStatusMsg(`Endpoint Webhook: ${url}`);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36]"
            >
              <Copy className="h-3 w-3" />
              <span>{copiedWebhookUrl ? 'Copiada' : 'Copiar Webhook'}</span>
            </button>
          </div>

          {webhookConfigStatus && (
            <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Verify Token Meta:{' '}
                <strong className={webhookConfigStatus.metaWebhookTokenConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {webhookConfigStatus.metaWebhookTokenConfigured ? 'Configurado' : 'Pendiente (META_WEBHOOK_VERIFY_TOKEN)'}
                </strong>
              </span>
              <span>
                Firma HMAC Meta:{' '}
                <strong className={webhookConfigStatus.metaAppSecretConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {webhookConfigStatus.metaAppSecretConfigured ? 'Configurada' : 'Pendiente (META_APP_SECRET)'}
                </strong>
              </span>
              <span>
                Token de página Meta:{' '}
                <strong className={webhookConfigStatus.metaPageTokenConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {webhookConfigStatus.metaPageTokenConfigured ? 'Configurado' : 'Pendiente (META_PAGE_ACCESS_TOKEN)'}
                </strong>
              </span>
              <span>
                Token Zapier/Make:{' '}
                <strong className={webhookConfigStatus.gelobWebhookTokenConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {webhookConfigStatus.gelobWebhookTokenConfigured ? 'Configurado' : 'Pendiente (GELOB_WEBHOOK_TOKEN)'}
                </strong>
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
            <div className="text-slate-600 dark:text-slate-300">
              Cola entrante en servidor: <span className="font-mono-tabular font-semibold">{pendingWebhookLeads.length}</span> prospecto(s) pendiente(s) de importar.
              {pendingWebhookLeads.some((l) => l.pendingMetaLeadId) && (
                <span className="block text-amber-700 dark:text-amber-400">
                  {pendingWebhookLeads.filter((l) => l.pendingMetaLeadId).length} esperan que Meta entregue sus datos. Revisá META_PAGE_ACCESS_TOKEN.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <>
                  <button
                    type="button"
                    disabled={importingWebhooks}
                    onClick={async () => {
                      setErrorMsg(null);
                      try {
                        const token = await user.getIdToken();
                        const resp = await fetch(
                          `/api/webhooks/leads/${encodeURIComponent(activeOrg.id)}/simulate`,
                          {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                              object: 'page',
                              entry: [
                                {
                                  changes: [
                                    {
                                      value: {
                                        leadgen_id: `demo_${Date.now()}`,
                                        form_id: 'meta_instant_form_demo',
                                        ad_id: 'ad_franquicia_01',
                                        field_data: [
                                          { name: 'full_name', values: ['Martín Echeverría (Demo Meta)'] },
                                          { name: 'email', values: ['martin.echeverria@ejemplo.com'] },
                                          { name: 'phone_number', values: ['+5491155550199'] },
                                          { name: 'city', values: ['Buenos Aires'] },
                                          { name: 'budget', values: ['65000'] },
                                          { name: 'platform', values: ['ig'] },
                                        ],
                                      },
                                    },
                                  ],
                                },
                              ],
                            }),
                          },
                        );
                        const data = (await resp.json()) as {
                          pendingLeads?: WebhookQueuedLead[];
                          error?: string;
                        };
                        if (!resp.ok) throw new Error(data.error || 'No se pudo probar el webhook.');
                        setPendingWebhookLeads(data.pendingLeads || []);
                        setStatusMsg(
                          'Prueba de Webhook Meta Lead Ads recibida en cola. Presioná "Importar cola Webhook" para procesarla y puntuarla.',
                        );
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'No se pudo probar el webhook.',
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
                  >
                    Simular entrada Meta Lead Ads
                  </button>
                  <button
                    type="button"
                    disabled={importingWebhooks || pendingWebhookLeads.length === 0}
                    onClick={async () => {
                      setImportingWebhooks(true);
                      setErrorMsg(null);
                      const importedIds: string[] = [];
                      const knownLeads = [...leads];
                      try {
                        for (const item of pendingWebhookLeads) {
                          // Meta todavía no entregó los datos: queda en cola.
                          if (item.pendingMetaLeadId) continue;
                          const capitalState = inferCapitalState(item.declaredBudget);
                          const duplicate = findDuplicateLead(knownLeads, item.email, item.phone);
                          const scoring = scoreLeadCompatibility({
                            fullName: item.fullName,
                            email: item.email,
                            phone: item.phone,
                            declaredBudget: item.declaredBudget,
                            capitalState,
                            urgency: '30_dias',
                            location: item.location,
                            originChannel: item.channel,
                            verificationStatus: 'declarado',
                            consentRecorded: true,
                            goalDraft,
                            sectorId: goalDraft.sectorId || 'personalizado',
                            sectorConfigs,
                            opportunity: opportunities[0] || null,
                          });
                          const incoming: LeadWriteData = {
                              fullName: item.fullName,
                              email: item.email,
                              phone: item.phone,
                              sectorId: goalDraft.sectorId || 'personalizado',
                              location: item.location,
                              declaredBudget: item.declaredBudget,
                              currency: activeOrg.defaultCurrency,
                              urgency: '30_dias',
                              originChannel: item.channel,
                              campaignId: item.campaignId || '',
                              consentRecorded: true,
                              verificationStatus: 'declarado',
                              pipelineStage:
                                scoring.leadCategory === 'premium'
                                  ? 'premium'
                                  : scoring.leadCategory === 'calificado'
                                    ? 'calificado'
                                    : 'nuevo',
                              closedRevenue: duplicate?.closedRevenue || 0,
                              score: scoring.score,
                              priorityLabel: scoring.priorityLabel,
                              scoreBreakdown: scoring.scoreBreakdown,
                              notes: item.messageSummary,
                              linkedOpportunityId: opportunities[0]?.id || '',
                              capitalState,
                              leadCategory: scoring.leadCategory,
                              meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
                              disqualificationReason: scoring.disqualificationReason,
                              missingData: scoring.missingData,
                              confidenceLevel: scoring.confidenceLevel,
                              evaluatedAt: scoring.evaluatedAt,
                              utmSource: item.utmSource,
                              utmMedium: item.utmMedium,
                              utmCampaign: item.utmCampaign,
                              utmContent: item.utmContent,
                              fbclid: item.fbclid,
                              gclid: item.gclid,
                            };
                          const leadData = duplicate ? mergeIncomingLead(duplicate, incoming) : incoming;
                          const saved = await onCreateCaptureWithLead({
                            existingLeadId: duplicate?.id,
                            capture: {
                              channel: item.channel,
                              senderName: item.fullName,
                              contactInfo:
                                [item.email, item.phone].filter(Boolean).join(' · ') || 'Webhook',
                              messageSummary: item.messageSummary,
                              assignedBranch: 'Webhook Automático',
                            },
                            leadData,
                          });
                          importedIds.push(item.id);
                          if (saved) {
                            const known = {
                              ...leadData,
                              id: saved.leadId,
                              orgId: activeOrg.id,
                              createdByUid: user.uid,
                            };
                            const index = knownLeads.findIndex((l) => l.id === saved.leadId);
                            if (index >= 0) knownLeads[index] = known;
                            else knownLeads.push(known);
                          }
                        }
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Error al importar la cola de webhooks.',
                        );
                      } finally {
                        // Confirma siempre lo ya importado, aunque un lead posterior haya fallado.
                        if (importedIds.length > 0) {
                          try {
                            const token = await user.getIdToken();
                            const ack = await fetch(
                              `/api/webhooks/leads/${encodeURIComponent(activeOrg.id)}/ack`,
                              {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${token}`,
                                },
                                body: JSON.stringify({ ids: importedIds }),
                              },
                            );
                            if (!ack.ok) throw new Error('ack');
                            pendingRequestRef.current += 1;
                            setPendingWebhookLeads((prev) =>
                              prev.filter((l) => !importedIds.includes(l.id)),
                            );
                            setStatusMsg(
                              `Se importaron ${importedIds.length} prospecto(s) desde Webhooks al Centro de Captación y CRM.`,
                            );
                          } catch {
                            setErrorMsg(
                              'Los leads se importaron, pero no se pudo vaciar la cola. Recargá antes de importar otra vez.',
                            );
                          }
                        }
                        setImportingWebhooks(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50"
                  >
                    {importingWebhooks
                      ? 'Importando...'
                      : `Importar cola Webhook (${pendingWebhookLeads.length})`}
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      )}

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

      {showIntakeForm && (
        <form
          onSubmit={handleSubmitCapture}
          className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Formulario progresivo de captación y calificación inmediata
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {opportunities.length > 0 && (
                <select
                  aria-label="Vincular oportunidad"
                  value={selectedOpportunityId}
                  onChange={(e) => setSelectedOpportunityId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Sin oportunidad vinculada</option>
                  {opportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      Oportunidad: {o.title}
                    </option>
                  ))}
                </select>
              )}
              {franchiseDossiers.length > 0 && (
                <select
                  aria-label="Vincular preguntas de dossier"
                  value={selectedDossierId}
                  onChange={(e) => setSelectedDossierId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Usar preguntas del rubro activo</option>
                  {franchiseDossiers.map((d) => (
                    <option key={d.id} value={d.id}>
                      Franquicia: {d.franchiseName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Canal de entrada
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as LeadOriginChannel)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="whatsapp">WhatsApp Business</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="formulario">Formulario Web</option>
                <option value="manual">Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nombre del interesado
              </label>
              <input
                type="text"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Ej.: Valeria Gómez"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Correo
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="valeria@ejemplo.com"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Teléfono
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+54 9 351..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Capital / presupuesto ({activeDossier?.currency || activeOrg.defaultCurrency})
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="70000"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Plaza / Ubicación
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej.: Córdoba Capital"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Estado del capital y plazo
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                <select
                  aria-label="Estado real del capital"
                  value={capitalState}
                  onChange={(e) => setCapitalState(e.target.value as LeadCapitalState)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(CAPITAL_STATE_LABELS) as LeadCapitalState[]).map((k) => (
                    <option key={k} value={k}>
                      {CAPITAL_STATE_LABELS[k]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Plazo estimado"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as OrganizationLeadRecord['urgency'])}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="inmediata">Inmediata</option>
                  <option value="30_dias">Dentro de 30 días</option>
                  <option value="90_dias">Dentro de 90 días</option>
                  <option value="explorando">Explorando</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Sucursal asignada / campaña
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Sucursal asignada"
                  value={assignedBranch}
                  onChange={(e) => setAssignedBranch(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  aria-label="Campaña de origen"
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Directo</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Preguntas progresivas adaptadas
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeQuestions.slice(0, 4).map((q, idx) => (
                <div key={idx}>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    {q}
                  </label>
                  <input
                    type="text"
                    value={progressiveAnswers[idx] || ''}
                    onChange={(e) =>
                      setProgressiveAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    placeholder="Respuesta del interesado..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mensaje o consulta recibida
            </label>
            <textarea
              rows={2}
              value={messageSummary}
              onChange={(e) => setMessageSummary(e.target.value)}
              placeholder="Resumen del mensaje del interesado..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={consentRecorded}
                onChange={(e) => setConsentRecorded(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>Consentimiento y trazabilidad de origen verificados</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Registrar consulta y calificar'}
            </button>
          </div>
        </form>
      )}

      {/* Captures Inbox */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
          <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
            Consultas ingresadas ({filteredCaptures.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar bandeja por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todos' | CaptureStatus)}
              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="todos">Todos los estados</option>
              <option value="nuevo">Nuevo (sin atender)</option>
              <option value="en_atencion">En atención</option>
              <option value="resuelto">Resuelto</option>
            </select>
            <select
              aria-label="Filtrar bandeja por canal"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="todos">Todos los canales</option>
              <option value="whatsapp">WhatsApp Business</option>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="formulario">Formulario</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>

        {filteredCaptures.length === 0 ? (
          <div className="p-8 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
            <Inbox className="h-4 w-4 text-slate-400" />
            <span>
              No hay consultas registradas con el filtro seleccionado. Ingresá una consulta arriba para probar el flujo completo de captación y scoring automático.
            </span>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
            {filteredCaptures.map((cap) => {
              const repeatCount = repeatCountMap.get(normalizeCaptureKey(cap)) ?? 1;
              const matchedLead = matchedLeadByCaptureId.get(cap.id) ?? null;
              const draft = draftsByCapture[cap.id];
              const isSuggesting = suggestingCaptureId === cap.id;
              const isApproving = approvingCaptureId === cap.id;

              return (
                <div key={cap.id} className="p-5 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-blue-600 dark:text-blue-400">
                          {CHANNEL_LABELS[cap.channel]}
                        </span>
                        <span>·</span>
                        <span>Sucursal: {cap.assignedBranch}</span>
                        <span>·</span>
                        <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                          Score: {matchedLead?.score ?? cap.leadScore}/100
                        </span>
                        {matchedLead?.leadCategory && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              {LEAD_CATEGORY_LABELS[matchedLead.leadCategory]}
                            </span>
                          </>
                        )}
                        {repeatCount > 1 && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Contacto repetido ({repeatCount} ingresos)
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {cap.senderName}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({cap.contactInfo})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {cap.messageSummary}
                      </p>
                      {(cap.utmSource ||
                        cap.utmCampaign ||
                        cap.fbclid ||
                        cap.gclid ||
                        matchedLead?.utmSource ||
                        matchedLead?.utmCampaign ||
                        matchedLead?.fbclid ||
                        matchedLead?.gclid) && (
                        <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          Origen UTM:{' '}
                          {cap.utmSource || matchedLead?.utmSource || 'directo'}
                          {(cap.utmCampaign || matchedLead?.utmCampaign)
                            ? ` / ${cap.utmCampaign || matchedLead?.utmCampaign}`
                            : ''}
                          {(cap.fbclid || matchedLead?.fbclid) ? ' · Meta fbclid' : ''}
                          {(cap.gclid || matchedLead?.gclid) ? ' · Google gclid' : ''}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!canEdit || isSuggesting}
                        onClick={() => handleSuggestReply(cap)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/30 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{isSuggesting ? 'Redactando...' : 'Sugerir respuesta IA'}</span>
                      </button>

                      <select
                        aria-label={`Estado de consulta de ${cap.senderName}`}
                        disabled={!canEdit}
                        value={cap.status}
                        onChange={(e) =>
                          onUpdateCaptureStatus({
                            captureId: cap.id,
                            status: e.target.value as CaptureStatus,
                            assignedBranch: cap.assignedBranch,
                          })
                        }
                        className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="nuevo">Nuevo</option>
                        <option value="en_atencion">En atención</option>
                        <option value="resuelto">Resuelto</option>
                      </select>
                    </div>
                  </div>

                  {draft && (
                    <div className="rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Borrador sugerido para revisión humana · {draft.urgencyAssessment}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftsByCapture((prev) => {
                              const next = { ...prev };
                              delete next[cap.id];
                              return next;
                            })
                          }
                          className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        >
                          Descartar borrador
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Mensaje sugerido (editable antes de aprobar)
                        </label>
                        <textarea
                          rows={3}
                          value={draft.suggestedReply}
                          onChange={(e) =>
                            setDraftsByCapture((prev) => ({
                              ...prev,
                              [cap.id]: { ...prev[cap.id], suggestedReply: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Pregunta clave de calificación comercial
                        </label>
                        <input
                          type="text"
                          value={draft.qualificationFollowUpQuestion}
                          onChange={(e) =>
                            setDraftsByCapture((prev) => ({
                              ...prev,
                              [cap.id]: {
                                ...prev[cap.id],
                                qualificationFollowUpQuestion: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          Control previo: {draft.requiresHumanReviewNote}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={!canEdit || isApproving || sendingGmailId === cap.id}
                            onClick={() => handleOpenGmailConfirm(cap)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 dark:border-blue-800 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-50"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Preparar envío por Gmail</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canEdit || isApproving || sendingGmailId === cap.id}
                            onClick={() => handleApproveAndLogReply(cap)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>
                              {isApproving
                                ? 'Guardando...'
                                : 'Guardar respuesta aprobada y marcar atendido'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {gmailConfirmCaptureId === cap.id && (
                        <div className="mt-2 rounded-lg border border-blue-300 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-3 space-y-2 text-xs">
                          <div className="font-semibold text-blue-900 dark:text-blue-200">
                            Confirmar envío real vía Gmail (requiere autorización explícita)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="email"
                              value={gmailToEmail}
                              onChange={(e) => setGmailToEmail(e.target.value)}
                              placeholder="Email destinatario"
                              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={gmailSubject}
                              onChange={(e) => setGmailSubject(e.target.value)}
                              placeholder="Asunto del correo"
                              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setGmailConfirmCaptureId(null)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-[#273859] text-slate-600 dark:text-slate-300"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={sendingGmailId === cap.id}
                              onClick={() => void handleConfirmAndSendGmail(cap)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium disabled:opacity-50"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>
                                {sendingGmailId === cap.id
                                  ? 'Enviando por Gmail...'
                                  : 'Confirmar y enviar por Gmail'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Columns3,
  Download,
  List,
  Mail,
  MessageSquarePlus,
  Search,
  Send,
  Tag,
  Users,
} from 'lucide-react';
import { connectGoogleWorkspace, getWorkspaceAccessToken } from '../../lib/firebase';
import {
  AdCampaignRecord,
  LandingPageRecord,
  LeadCommunicationEntry,
  LeadPipelineStage,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  UserProfileMode,
} from '../../types/gelob';
import { generateGoogleOfflineConversionsCsv } from '../../utils/attributionAndConversions';
import { createCalendarEvent, sendGmailMessage } from '../../utils/googleWorkspace';
import { CAPITAL_STATE_LABELS, parseNumericValue } from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface CrmViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  members: OrganizationMemberRecord[];
  opportunities: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  landingPages?: LandingPageRecord[];
  leads: OrganizationLeadRecord[];
  onSaveLead: (params: {
    existingId?: string;
    lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const CRM_STAGES: Array<{ id: LeadPipelineStage; label: string; group: 'calificacion' | 'seguimiento' | 'cierre' }> = [
  { id: 'nuevo', label: 'Nuevo', group: 'calificacion' },
  { id: 'pendiente_validacion', label: 'Pendiente validación', group: 'calificacion' },
  { id: 'en_evaluacion', label: 'En evaluación', group: 'calificacion' },
  { id: 'calificado', label: 'Calificado', group: 'calificacion' },
  { id: 'premium', label: 'Lead PREMIUM', group: 'calificacion' },
  { id: 'en_seguimiento', label: 'En seguimiento', group: 'seguimiento' },
  { id: 'reunion_coordinada', label: 'Reunión coordinada', group: 'seguimiento' },
  { id: 'propuesta_enviada', label: 'Propuesta enviada', group: 'seguimiento' },
  { id: 'negociacion', label: 'Negociación', group: 'seguimiento' },
  { id: 'venta_concretada', label: 'Venta concretada', group: 'cierre' },
  { id: 'no_calificado', label: 'No calificado', group: 'cierre' },
  { id: 'sin_respuesta', label: 'Sin respuesta', group: 'cierre' },
  { id: 'descartado', label: 'Descartado', group: 'cierre' },
];

function normalizeStageForBoard(stage: LeadPipelineStage): LeadPipelineStage {
  if (stage === 'contactado') return 'en_seguimiento';
  if (stage === 'en_negociacion') return 'negociacion';
  if (stage === 'vendido') return 'venta_concretada';
  return stage;
}

function getStageLabel(stage: LeadPipelineStage): string {
  const normalized = normalizeStageForBoard(stage);
  return CRM_STAGES.find((s) => s.id === normalized)?.label ?? stage;
}

const CLOSED_TERMINAL_STAGES: LeadPipelineStage[] = [
  'venta_concretada',
  'vendido',
  'no_calificado',
  'descartado',
];

export const CrmView: React.FC<CrmViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  members,
  opportunities,
  campaigns,
  landingPages = [],
  leads,
  onSaveLead,
  onNavigateSection,
}) => {
  const [viewMode, setViewMode] = useState<'pipeline' | 'lista'>('pipeline');
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('todas');
  const [ownerFilter, setOwnerFilter] = useState<string>('todos');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const [newTagInput, setNewTagInput] = useState('');
  const [commChannel, setCommChannel] = useState('WhatsApp');
  const [commNote, setCommNote] = useState('');
  const [nextActionDraft, setNextActionDraft] = useState('');
  const [nextActionDateDraft, setNextActionDateDraft] = useState('');
  const [revenueDraft, setRevenueDraft] = useState('');

  const [convPlatform, setConvPlatform] = useState<'meta_capi' | 'ga4'>('meta_capi');
  const [convEventName, setConvEventName] = useState('QualifiedLead');
  const [convDestinationId, setConvDestinationId] = useState('');
  const [convTestCode, setConvTestCode] = useState('');
  const [dispatchingConv, setDispatchingConv] = useState(false);
  const [convPreviewNote, setConvPreviewNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingWorkspaceLeadAction, setPendingWorkspaceLeadAction] = useState<
    | {
        type: 'gmail';
        leadId: string;
        to: string;
        subject: string;
        bodyText: string;
      }
    | {
        type: 'calendar';
        leadId: string;
        summary: string;
        dateStr: string;
        timeStr: string;
        attendeeEmail: string;
      }
    | null
  >(null);
  const [executingWsLead, setExecutingWsLead] = useState(false);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const isLeadOverdue = (lead: OrganizationLeadRecord) => {
    if (!lead.nextActionDate) return false;
    if (CLOSED_TERMINAL_STAGES.includes(lead.pipelineStage)) return false;
    return lead.nextActionDate <= todayIso;
  };

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== 'todas' && normalizeStageForBoard(l.pipelineStage) !== stageFilter) {
        return false;
      }
      if (ownerFilter === 'sin_asignar' && (l.assignedToEmail || '').trim() !== '') {
        return false;
      }
      if (
        ownerFilter !== 'todos' &&
        ownerFilter !== 'sin_asignar' &&
        (l.assignedToEmail || '') !== ownerFilter
      ) {
        return false;
      }
      if (onlyOverdue && !isLeadOverdue(l)) return false;
      if (q) {
        const hay = [
          l.fullName,
          l.email,
          l.phone,
          l.location,
          ...(l.tags ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, searchQuery, stageFilter, ownerFilter, onlyOverdue, todayIso]);

  const activeLead = useMemo(() => {
    const found =
      filteredLeads.find((l) => l.id === selectedLeadId) ??
      leads.find((l) => l.id === selectedLeadId) ??
      filteredLeads[0] ??
      null;
    return found;
  }, [filteredLeads, leads, selectedLeadId]);

  const selectLead = (lead: OrganizationLeadRecord) => {
    setSelectedLeadId(lead.id);
    setNextActionDraft(lead.nextAction ?? '');
    setNextActionDateDraft(lead.nextActionDate ?? '');
    setRevenueDraft(lead.closedRevenue ? String(lead.closedRevenue) : '');
  };

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Etapa 4 · CRM Comercial de 13 Etapas (§18)"
        moduleTitle="CRM Comercial"
        moduleDescription="Gestioná el ciclo completo de tus compradores potenciales: asignación por responsable, próximas acciones con alertas, etiquetas e historial de comunicaciones."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const persistLeadUpdate = async (
    lead: OrganizationLeadRecord,
    patch: Partial<
      Pick<
        OrganizationLeadRecord,
        | 'pipelineStage'
        | 'assignedToEmail'
        | 'nextAction'
        | 'nextActionDate'
        | 'tags'
        | 'communications'
        | 'closedRevenue'
        | 'conversionSyncStatus'
        | 'conversionSyncedAt'
      >
    >,
    successMsg: string,
  ) => {
    if (!canEdit) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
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
          verificationStatus: lead.verificationStatus,
          pipelineStage: patch.pipelineStage ?? lead.pipelineStage,
          closedRevenue: patch.closedRevenue ?? lead.closedRevenue,
          score: lead.score,
          priorityLabel: lead.priorityLabel,
          scoreBreakdown: lead.scoreBreakdown,
          notes: lead.notes,
          linkedOpportunityId: lead.linkedOpportunityId,
          capitalState: lead.capitalState,
          leadCategory: lead.leadCategory,
          meetsMandatoryRequirements: lead.meetsMandatoryRequirements,
          disqualificationReason: lead.disqualificationReason,
          missingData: lead.missingData,
          confidenceLevel: lead.confidenceLevel,
          evaluatedAt: lead.evaluatedAt,
          interestNotes: lead.interestNotes,
          assignedToEmail: patch.assignedToEmail ?? lead.assignedToEmail ?? '',
          nextAction: patch.nextAction ?? lead.nextAction ?? '',
          nextActionDate: patch.nextActionDate ?? lead.nextActionDate ?? '',
          tags: patch.tags ?? lead.tags ?? [],
          communications: patch.communications ?? lead.communications ?? [],
          utmSource: lead.utmSource,
          utmMedium: lead.utmMedium,
          utmCampaign: lead.utmCampaign,
          utmContent: lead.utmContent,
          fbclid: lead.fbclid,
          gclid: lead.gclid,
          funnelId: lead.funnelId,
          conversionSyncStatus: patch.conversionSyncStatus ?? lead.conversionSyncStatus,
          conversionSyncedAt: patch.conversionSyncedAt ?? lead.conversionSyncedAt,
        },
      });
      setFeedback(successMsg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el CRM.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !commNote.trim()) return;
    const entry: LeadCommunicationEntry = {
      id: `comm_${Date.now()}`,
      channel: commChannel,
      note: commNote.trim(),
      createdAt: new Date().toISOString(),
      authorEmail: user.email || '',
    };
    const nextList = [entry, ...(activeLead.communications ?? [])].slice(0, 20);
    await persistLeadUpdate(
      activeLead,
      { communications: nextList },
      `Interacción vía ${commChannel} registrada en ${activeLead.fullName}.`,
    );
    setCommNote('');
  };

  const handleConfirmLeadWorkspaceAction = async () => {
    if (!pendingWorkspaceLeadAction || !activeLead) return;
    setExecutingWsLead(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      let token = getWorkspaceAccessToken();
      if (!token) {
        const res = await connectGoogleWorkspace(user.email || 'gbeliera.fqc@gmail.com');
        token = res.accessToken;
      }

      if (pendingWorkspaceLeadAction.type === 'gmail') {
        await sendGmailMessage(token, {
          to: pendingWorkspaceLeadAction.to,
          subject: pendingWorkspaceLeadAction.subject,
          bodyText: pendingWorkspaceLeadAction.bodyText,
        });
        const entry: LeadCommunicationEntry = {
          id: `comm_${Date.now()}`,
          channel: 'Gmail',
          note: `[Correo enviado] Asunto: ${pendingWorkspaceLeadAction.subject} · ${pendingWorkspaceLeadAction.bodyText.slice(0, 140)}`,
          createdAt: new Date().toISOString(),
          authorEmail: user.email || '',
        };
        await persistLeadUpdate(
          activeLead,
          {
            communications: [entry, ...(activeLead.communications ?? [])].slice(0, 20),
            pipelineStage:
              activeLead.pipelineStage === 'nuevo'
                ? 'en_seguimiento'
                : activeLead.pipelineStage,
          },
          `Correo enviado vía Gmail a ${pendingWorkspaceLeadAction.to} y registrado en el historial.`,
        );
      } else {
        const start = new Date(
          `${pendingWorkspaceLeadAction.dateStr}T${pendingWorkspaceLeadAction.timeStr || '11:00'}:00`,
        );
        const end = new Date(start.getTime() + 45 * 60 * 1000);
        const ev = await createCalendarEvent(token, {
          summary: pendingWorkspaceLeadAction.summary,
          description: `Reunión comercial con ${activeLead.fullName} (${activeLead.email || activeLead.phone || 'sin contacto'}).`,
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          attendeeEmail: pendingWorkspaceLeadAction.attendeeEmail,
        });
        const entry: LeadCommunicationEntry = {
          id: `comm_${Date.now()}`,
          channel: 'Google Calendar',
          note: `[Reunión agendada] ${ev.summary} (${pendingWorkspaceLeadAction.dateStr} ${pendingWorkspaceLeadAction.timeStr})`,
          createdAt: new Date().toISOString(),
          authorEmail: user.email || '',
        };
        await persistLeadUpdate(
          activeLead,
          {
            communications: [entry, ...(activeLead.communications ?? [])].slice(0, 20),
            nextAction: `Reunión: ${ev.summary}`,
            nextActionDate: pendingWorkspaceLeadAction.dateStr,
            pipelineStage: 'reunion_coordinada',
          },
          `Reunión agendada en Google Calendar para ${activeLead.fullName}.`,
        );
      }

      setPendingWorkspaceLeadAction(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo completar la acción en Google Workspace.',
      );
    } finally {
      setExecutingWsLead(false);
    }
  };

  const handleAddTag = async (tagValue: string) => {
    if (!activeLead) return;
    const clean = tagValue.trim();
    if (!clean) return;
    const currentTags = activeLead.tags ?? [];
    if (currentTags.includes(clean)) {
      setNewTagInput('');
      return;
    }
    const nextTags = [...currentTags, clean].slice(0, 15);
    await persistLeadUpdate(
      activeLead,
      { tags: nextTags },
      `Etiqueta "${clean}" agregada.`,
    );
    setNewTagInput('');
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!activeLead) return;
    const nextTags = (activeLead.tags ?? []).filter((t) => t !== tagToRemove);
    await persistLeadUpdate(
      activeLead,
      { tags: nextTags },
      `Etiqueta "${tagToRemove}" quitada.`,
    );
  };

  const overdueCount = leads.filter(isLeadOverdue).length;
  const activeNegotiationsCount = leads.filter((l) => {
    const norm = normalizeStageForBoard(l.pipelineStage);
    return (
      norm === 'en_seguimiento' ||
      norm === 'reunion_coordinada' ||
      norm === 'propuesta_enviada' ||
      norm === 'negociacion'
    );
  }).length;
  const closedSalesCount = leads.filter(
    (l) => normalizeStageForBoard(l.pipelineStage) === 'venta_concretada',
  ).length;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Etapa 4 · CRM Comercial Completo (§18)
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Seguimiento de Compradores y Ventas'
              : 'CRM Comercial Multi-Etapa (13 Estados)'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Coordiná responsables comerciales, próximas acciones con alertas, etiquetas e historial de contactos sin perder trazabilidad de campaña u oportunidad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const gclidEligible = leads.filter((l) => Boolean(l.gclid && l.gclid.trim()));
              if (gclidEligible.length === 0) {
                setErrorMsg(
                  'Todavía no hay leads calificados con identificador gclid de Google Ads para exportar.',
                );
                return;
              }
              const csv = generateGoogleOfflineConversionsCsv(leads);
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `gelob-google-ads-offline-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              setFeedback('Archivo CSV de conversiones offline para Google Ads descargado.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Exportar Google Ads CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pipeline')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
              viewMode === 'pipeline'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>Pipeline (13 etapas)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('lista')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
              viewMode === 'lista'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Lista operativa</span>
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Oportunidades en CRM</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {leads.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Gestión activa (seguim. / negoc.)</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-blue-600 dark:text-blue-400">
            {activeNegotiationsCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Seguimientos hoy / vencidos</div>
          <div
            className={`mt-1 font-mono-tabular text-2xl font-semibold ${
              overdueCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {overdueCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ventas concretadas</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {closedSalesCount}
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar nombre, correo, zona o etiqueta..."
            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <select
          aria-label="Filtrar por etapa CRM"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="todas">Todas las etapas (13)</option>
          {CRM_STAGES.map((st) => (
            <option key={st.id} value={st.id}>
              {st.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por responsable comercial"
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="todos">Todos los responsables</option>
          <option value="sin_asignar">Sin responsable asignado</option>
          {members.map((m) => (
            <option key={m.uid} value={m.email}>
              {m.displayName || m.email}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 px-1">
          <input
            type="checkbox"
            checked={onlyOverdue}
            onChange={(e) => setOnlyOverdue(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Solo con acción vencida o para hoy</span>
        </label>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pipeline Columns or Operational List */}
        <div className="lg:col-span-7 space-y-4">
          {filteredLeads.length === 0 ? (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
              <Users className="h-4 w-4 text-slate-400" />
              <span>No hay prospectos que coincidan con el filtro actual en el CRM.</span>
            </div>
          ) : viewMode === 'pipeline' ? (
            <div className="overflow-x-auto pb-2">
              <div className="flex gap-3 min-w-max">
                {CRM_STAGES.map((stage) => {
                  const stageLeads = filteredLeads.filter(
                    (l) => normalizeStageForBoard(l.pipelineStage) === stage.id,
                  );
                  return (
                    <div
                      key={stage.id}
                      className="w-[240px] bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl flex flex-col max-h-[540px]"
                    >
                      <div className="px-3.5 py-3 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {stage.label}
                        </span>
                        <span className="font-mono-tabular text-xs text-slate-500">
                          {stageLeads.length}
                        </span>
                      </div>
                      <div className="p-2.5 space-y-2 overflow-y-auto flex-1">
                        {stageLeads.length === 0 ? (
                          <div className="text-[11px] text-slate-400 px-1 py-3">Sin contactos</div>
                        ) : (
                          stageLeads.map((lead) => {
                            const selected = activeLead?.id === lead.id;
                            const overdue = isLeadOverdue(lead);
                            return (
                              <button
                                key={lead.id}
                                type="button"
                                onClick={() => selectLead(lead)}
                                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                                    : 'border-slate-200 dark:border-[#1e2d4a] hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {lead.fullName}
                                  </span>
                                  <span className="font-mono-tabular text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                    {lead.score}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {lead.currency} {lead.declaredBudget.toLocaleString('es-AR')} · {lead.location || 'Sin plaza'}
                                </div>
                                {overdue && (
                                  <div className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                    Acción pendiente: {lead.nextActionDate}
                                  </div>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {filteredLeads.map((lead) => {
                  const selected = activeLead?.id === lead.id;
                  const overdue = isLeadOverdue(lead);
                  return (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => selectLead(lead)}
                        className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 ${
                          selected
                            ? 'bg-slate-100 dark:bg-[#131e36]/70'
                            : 'hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {lead.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {getStageLabel(lead.pipelineStage)} · {lead.assignedToEmail || 'Sin responsable'} ·{' '}
                            {lead.currency} {lead.declaredBudget.toLocaleString('es-AR')}
                          </div>
                          {overdue && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                              Vencido / Hoy ({lead.nextActionDate}): {lead.nextAction || 'Seguimiento'}
                            </div>
                          )}
                        </div>
                        <div className="font-mono-tabular text-sm font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          {lead.score}/100
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Active Lead CRM Workspace */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          {!activeLead ? (
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Seleccioná un contacto del pipeline para gestionar etapa, responsable, etiquetas, próxima acción e historial.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-[#1e2d4a] pb-4">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {activeLead.fullName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeLead.email || 'Sin correo'} · {activeLead.phone || 'Sin teléfono'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {activeLead.currency} {activeLead.declaredBudget.toLocaleString('es-AR')} ·{' '}
                    {activeLead.capitalState
                      ? CAPITAL_STATE_LABELS[activeLead.capitalState]
                      : 'Liquidez no informada'}
                  </p>
                  {(activeLead.linkedOpportunityId || activeLead.campaignId) && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      {activeLead.linkedOpportunityId &&
                        `Oportunidad: ${opportunities.find((o) => o.id === activeLead.linkedOpportunityId)?.title ?? activeLead.linkedOpportunityId}`}
                      {activeLead.linkedOpportunityId && activeLead.campaignId ? ' · ' : ''}
                      {activeLead.campaignId &&
                        `Campaña: ${campaigns.find((c) => c.id === activeLead.campaignId)?.name ?? activeLead.campaignId}`}
                    </p>
                  )}
                  {(activeLead.utmSource ||
                    activeLead.utmCampaign ||
                    activeLead.fbclid ||
                    activeLead.gclid ||
                    activeLead.funnelId) && (
                    <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-1">
                      Atribución: {activeLead.utmSource || 'directo'}
                      {activeLead.utmCampaign ? ` / ${activeLead.utmCampaign}` : ''}
                      {activeLead.fbclid ? ' · fbclid' : ''}
                      {activeLead.gclid ? ' · gclid' : ''}
                      {activeLead.conversionSyncStatus
                        ? ` · Señal: ${activeLead.conversionSyncStatus}`
                        : ''}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-tabular text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {activeLead.score}
                  </div>
                  <div className="text-[11px] text-slate-500">sobre 100</div>
                </div>
              </div>

              {/* Stage & Owner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Etapa comercial (13 estados)
                  </label>
                  <select
                    disabled={!canEdit || saving}
                    value={normalizeStageForBoard(activeLead.pipelineStage)}
                    onChange={(e) =>
                      persistLeadUpdate(
                        activeLead,
                        { pipelineStage: e.target.value as LeadPipelineStage },
                        `Etapa actualizada a ${getStageLabel(e.target.value as LeadPipelineStage)}.`,
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {CRM_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Responsable asignado
                  </label>
                  <select
                    disabled={!canEdit || saving}
                    value={activeLead.assignedToEmail ?? ''}
                    onChange={(e) =>
                      persistLeadUpdate(
                        activeLead,
                        { assignedToEmail: e.target.value },
                        e.target.value
                          ? `Lead asignado a ${e.target.value}.`
                          : 'Responsable removido.',
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Sin asignar</option>
                    {members.map((m) => (
                      <option key={m.uid} value={m.email}>
                        {m.displayName || m.email} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Next Action & Follow-up Date + Closed Revenue */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <CalendarClock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Próxima acción y cierre comercial</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={nextActionDraft}
                    onChange={(e) => setNextActionDraft(e.target.value)}
                    placeholder="Ej.: Enviar dossier y coordinar Zoom"
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={nextActionDateDraft}
                    onChange={(e) => setNextActionDateDraft(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!canEdit}
                    value={revenueDraft}
                    onChange={(e) => setRevenueDraft(e.target.value)}
                    placeholder={`Facturación cerrada (${activeLead.currency})`}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={!canEdit || saving}
                    onClick={() =>
                      persistLeadUpdate(
                        activeLead,
                        {
                          nextAction: nextActionDraft.trim(),
                          nextActionDate: nextActionDateDraft,
                          closedRevenue: parseNumericValue(revenueDraft),
                        },
                        'Seguimiento y facturación guardados.',
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Guardar</span>
                  </button>
                </div>

                {/* Google Workspace Quick Actions (with Mandatory Confirmation) */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                  <button
                    type="button"
                    disabled={!canEdit || !activeLead.email}
                    onClick={() =>
                      setPendingWorkspaceLeadAction({
                        type: 'gmail',
                        leadId: activeLead.id,
                        to: activeLead.email,
                        subject: `Seguimiento comercial · ${activeOrg.name}`,
                        bodyText: `Hola ${activeLead.fullName}, te escribimos desde ${activeOrg.name} para avanzar con tu consulta y validar próximos pasos.`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                  >
                    <Mail className="h-3 w-3 text-blue-600" />
                    <span>Preparar Gmail</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      setPendingWorkspaceLeadAction({
                        type: 'calendar',
                        leadId: activeLead.id,
                        summary: `Reunión comercial · ${activeLead.fullName}`,
                        dateStr:
                          nextActionDateDraft ||
                          new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
                        timeStr: '11:00',
                        attendeeEmail: activeLead.email || '',
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                  >
                    <Calendar className="h-3 w-3 text-emerald-600" />
                    <span>Agendar en Google Calendar</span>
                  </button>
                </div>

                {pendingWorkspaceLeadAction &&
                  pendingWorkspaceLeadAction.leadId === activeLead.id && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2 text-xs">
                      <div className="font-semibold text-amber-900 dark:text-amber-200">
                        Confirmar acción en Google Workspace
                      </div>
                      {pendingWorkspaceLeadAction.type === 'gmail' ? (
                        <div className="space-y-2">
                          <div className="text-amber-800 dark:text-amber-300">
                            Se enviará correo real a <span className="font-medium">{pendingWorkspaceLeadAction.to}</span>:
                          </div>
                          <input
                            type="text"
                            value={pendingWorkspaceLeadAction.subject}
                            onChange={(e) =>
                              setPendingWorkspaceLeadAction((prev) =>
                                prev?.type === 'gmail' ? { ...prev, subject: e.target.value } : prev,
                              )
                            }
                            className="w-full rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0e1629] px-2 py-1 text-xs"
                          />
                          <textarea
                            rows={2}
                            value={pendingWorkspaceLeadAction.bodyText}
                            onChange={(e) =>
                              setPendingWorkspaceLeadAction((prev) =>
                                prev?.type === 'gmail' ? { ...prev, bodyText: e.target.value } : prev,
                              )
                            }
                            className="w-full rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0e1629] px-2 py-1 text-xs"
                          />
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="text-amber-800 dark:text-amber-300">
                            Se creará evento en Google Calendar{pendingWorkspaceLeadAction.attendeeEmail ? ` invitando a ${pendingWorkspaceLeadAction.attendeeEmail}` : ''}:
                          </div>
                          <input
                            type="text"
                            value={pendingWorkspaceLeadAction.summary}
                            onChange={(e) =>
                              setPendingWorkspaceLeadAction((prev) =>
                                prev?.type === 'calendar' ? { ...prev, summary: e.target.value } : prev,
                              )
                            }
                            className="w-full rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0e1629] px-2 py-1 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="date"
                              value={pendingWorkspaceLeadAction.dateStr}
                              onChange={(e) =>
                                setPendingWorkspaceLeadAction((prev) =>
                                  prev?.type === 'calendar' ? { ...prev, dateStr: e.target.value } : prev,
                                )
                              }
                              className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0e1629] px-2 py-1 text-xs"
                            />
                            <input
                              type="time"
                              value={pendingWorkspaceLeadAction.timeStr}
                              onChange={(e) =>
                                setPendingWorkspaceLeadAction((prev) =>
                                  prev?.type === 'calendar' ? { ...prev, timeStr: e.target.value } : prev,
                                )
                              }
                              className="rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0e1629] px-2 py-1 text-xs"
                            />
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={executingWsLead}
                          onClick={handleConfirmLeadWorkspaceAction}
                          className="px-3 py-1 rounded bg-slate-900 text-white dark:bg-blue-600 text-[11px] font-medium disabled:opacity-50"
                        >
                          {executingWsLead ? 'Ejecutando...' : 'Confirmar y ejecutar'}
                        </button>
                        <button
                          type="button"
                          disabled={executingWsLead}
                          onClick={() => setPendingWorkspaceLeadAction(null)}
                          className="px-3 py-1 rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-[11px]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
              </div>

              {/* Tags */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Tag className="h-3.5 w-3.5 text-slate-400" />
                  <span>Etiquetas comerciales</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(activeLead.tags ?? []).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={!canEdit || saving}
                      onClick={() => handleRemoveTag(t)}
                      className="text-[11px] px-2 py-0.5 rounded border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      {t} ×
                    </button>
                  ))}
                  {['Capital verificado', 'Requiere reunión', 'Financiación'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!canEdit || saving}
                      onClick={() => handleAddTag(preset)}
                      className="text-[11px] px-2 py-0.5 rounded border border-dashed border-slate-300 dark:border-[#273859] text-slate-500 hover:text-blue-600"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    placeholder="Nueva etiqueta..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!canEdit || saving || !newTagInput.trim()}
                    onClick={() => handleAddTag(newTagInput)}
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859]"
                  >
                    Agregar
                  </button>
                </div>
              </div>

              {/* Conversion Feedback Loop (Meta CAPI / GA4) */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Retroalimentar algoritmo (Meta CAPI / GA4)</span>
                  </div>
                  {activeLead.conversionSyncStatus && (
                    <span className="font-mono-tabular text-[11px] text-slate-500">
                      Estado: {activeLead.conversionSyncStatus}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enviá la señal de comprador calificado o venta concretada para que Meta Ads y Google optimicen hacia compradores reales con capital.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    aria-label="Plataforma de conversión"
                    value={convPlatform}
                    onChange={(e) => {
                      const next = e.target.value as 'meta_capi' | 'ga4';
                      setConvPlatform(next);
                      const fallbackId =
                        next === 'meta_capi'
                          ? landingPages.find((lp) => lp.metaPixelId)?.metaPixelId ||
                            campaigns.find((c) => /^\d{8,24}$/.test(c.pixelOrConversionId || ''))
                              ?.pixelOrConversionId ||
                            ''
                          : landingPages.find((lp) => lp.ga4MeasurementId)?.ga4MeasurementId ||
                            campaigns.find((c) => /^G-[A-Z0-9]{6,20}$/.test(c.pixelOrConversionId || ''))
                              ?.pixelOrConversionId ||
                            '';
                      if (fallbackId && !convDestinationId) setConvDestinationId(fallbackId);
                    }}
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                  >
                    <option value="meta_capi">Meta Conversions API</option>
                    <option value="ga4">Google Analytics 4 (MP)</option>
                  </select>
                  <select
                    aria-label="Evento de conversión"
                    value={convEventName}
                    onChange={(e) => setConvEventName(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                  >
                    <option value="QualifiedLead">QualifiedLead</option>
                    <option value="Lead">Lead</option>
                    <option value="Purchase">Purchase (Venta)</option>
                  </select>
                  <input
                    type="text"
                    value={
                      convDestinationId ||
                      (convPlatform === 'meta_capi'
                        ? landingPages.find((lp) => lp.metaPixelId)?.metaPixelId || ''
                        : landingPages.find((lp) => lp.ga4MeasurementId)?.ga4MeasurementId || '')
                    }
                    onChange={(e) => setConvDestinationId(e.target.value)}
                    placeholder={convPlatform === 'meta_capi' ? 'Meta Pixel ID' : 'G-XXXXXXXXXX'}
                    className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {convPlatform === 'meta_capi' && (
                    <input
                      type="text"
                      value={convTestCode}
                      onChange={(e) => setConvTestCode(e.target.value)}
                      placeholder="Test Event Code (opcional)"
                      className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!canEdit || dispatchingConv || !activeLead.consentRecorded}
                    onClick={async () => {
                      const targetId = (
                        convDestinationId ||
                        (convPlatform === 'meta_capi'
                          ? landingPages.find((lp) => lp.metaPixelId)?.metaPixelId || ''
                          : landingPages.find((lp) => lp.ga4MeasurementId)?.ga4MeasurementId || '')
                      ).trim();
                      if (!targetId) {
                        setErrorMsg(
                          convPlatform === 'meta_capi'
                            ? 'Ingresá tu Meta Pixel ID numérico (8 a 24 dígitos) antes de enviar.'
                            : 'Ingresá tu GA4 Measurement ID (ej. G-XXXXXXXXXX) antes de enviar.',
                        );
                        return;
                      }
                      setDispatchingConv(true);
                      setErrorMsg(null);
                      setConvPreviewNote(null);
                      try {
                        const token = await user.getIdToken();
                        const resp = await fetch('/api/conversions/dispatch', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`,
                          },
                          body: JSON.stringify({
                            platform: convPlatform,
                            eventName: convEventName,
                            pixelOrMeasurementId: targetId,
                            testEventCode: convTestCode.trim() || undefined,
                            lead: {
                              id: activeLead.id,
                              email: activeLead.email,
                              phone: activeLead.phone,
                              currency: activeLead.currency,
                              closedRevenue: activeLead.closedRevenue,
                              declaredBudget: activeLead.declaredBudget,
                              fbclid: activeLead.fbclid,
                              gclid: activeLead.gclid,
                            },
                          }),
                        });
                        const data = (await resp.json()) as {
                          sent?: boolean;
                          missingEnvVar?: string;
                          payloadPreview?: unknown;
                          error?: string;
                        };
                        if (!resp.ok) {
                          throw new Error(data.error || 'No se pudo procesar la señal.');
                        }
                        if (data.sent) {
                          await persistLeadUpdate(
                            activeLead,
                            {
                              conversionSyncStatus:
                                convPlatform === 'meta_capi' ? 'meta_capi_enviada' : 'ga4_enviada',
                              conversionSyncedAt: new Date().toISOString(),
                            },
                            `Señal "${convEventName}" enviada en vivo a ${convPlatform === 'meta_capi' ? 'Meta CAPI' : 'GA4'}.`,
                          );
                        } else {
                          await persistLeadUpdate(
                            activeLead,
                            { conversionSyncStatus: 'lista_para_envio' },
                            `Evento preparado con hash SHA-256 (falta configurar ${data.missingEnvVar} en el servidor para envío en vivo).`,
                          );
                          setConvPreviewNote(
                            `Falta variable ${data.missingEnvVar}. Payload cifrado listo: ${JSON.stringify(data.payloadPreview).slice(0, 260)}...`,
                          );
                        }
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error
                            ? err.message
                            : 'No se pudo enviar la señal de conversión.',
                        );
                      } finally {
                        setDispatchingConv(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 font-medium disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    <span>
                      {dispatchingConv
                        ? 'Enviando...'
                        : activeLead.consentRecorded
                          ? 'Enviar conversión'
                          : 'Sin consentimiento'}
                    </span>
                  </button>
                </div>
                {convPreviewNote && (
                  <div className="text-[11px] font-mono-tabular text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded p-2 break-all">
                    {convPreviewNote}
                  </div>
                )}
              </div>

              {/* Communication Timeline */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Historial de comunicaciones</span>
                </div>
                <form onSubmit={handleAddCommunication} className="space-y-2">
                  <div className="flex gap-2">
                    <select
                      disabled={!canEdit}
                      value={commChannel}
                      onChange={(e) => setCommChannel(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                    >
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Llamada">Llamada</option>
                      <option value="Reunión">Reunión</option>
                      <option value="Email">Email</option>
                      <option value="Nota interna">Nota interna</option>
                    </select>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={commNote}
                      onChange={(e) => setCommNote(e.target.value)}
                      placeholder="Resumen de lo conversado..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!canEdit || saving || !commNote.trim()}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                    >
                      Anotar
                    </button>
                  </div>
                </form>

                {(activeLead.communications ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Sin interacciones registradas todavía.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {(activeLead.communications ?? []).map((entry) => (
                      <li
                        key={entry.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {entry.channel}
                          </span>
                          <span>{new Date(entry.createdAt).toLocaleString('es-AR')}</span>
                        </div>
                        <div className="text-slate-800 dark:text-slate-200">{entry.note}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

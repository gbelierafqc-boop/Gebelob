import React, { useEffect, useState } from 'react';
import { parseMoneyInput } from '../../utils/moneyParsing';
import { User } from 'firebase/auth';
import {
  Check,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { AGENT_AREA_LABELS, GELOB_23_AGENTS } from '../../config/agents';
import {
  AdCampaignRecord,
  AgentType,
  ApprovalQueueItemRecord,
  AutomationRuleRecord,
  AutonomyMode,
  CurrencyCode,
  GovernanceSettingsRecord,
  NavigationSectionId,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  UserProfileMode,
} from '../../types/gelob';
import { OrgAccessGuard } from './OrgAccessGuard';

interface AutomationsViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEdit: boolean;
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  automationRules: AutomationRuleRecord[];
  approvalQueue: ApprovalQueueItemRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  onSaveGovernanceSettings: (settings: {
    autonomyMode: AutonomyMode;
    globalEmergencyPause: boolean;
    dailySpendLimit: number;
    weeklySpendLimit: number;
    monthlySpendLimit: number;
    currency: CurrencyCode;
  }) => Promise<void>;
  onSaveRule: (params: {
    existingId?: string;
    rule: {
      agentType: AgentType;
      title: string;
      triggerCondition: string;
      involvesSpend: boolean;
      requiresHumanApproval: boolean;
      enabled: boolean;
    };
  }) => Promise<string | null>;
  onAddQueueItems: (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => Promise<void>;
  onDecideQueueItem: (
    item: ApprovalQueueItemRecord,
    status: 'aprobada' | 'rechazada',
  ) => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const AGENT_LABEL_MAP: Record<string, string> = {
  ...Object.fromEntries(GELOB_23_AGENTS.map((a) => [a.id, `${a.number}. ${a.name}`])),
  creatividad: 'Agente de Creatividad (legado)',
  rentabilidad: 'Agente de Rentabilidad (legado)',
};

const AUTONOMY_MODE_INFO: Record<
  AutonomyMode,
  { title: string; summary: string; guardNote: string }
> = {
  consultor: {
    title: 'Modo Consultor',
    summary: 'La IA investiga, analiza y recomienda. Nunca ejecuta acciones externas.',
    guardNote: 'Solo lectura y análisis.',
  },
  supervisado: {
    title: 'Modo Supervisado',
    summary:
      'La IA prepara campañas, anuncios, formularios, presupuestos y automatizaciones. Todo requiere aprobación humana previa.',
    guardNote: 'Recomendado para control total.',
  },
  autonomo_controlado: {
    title: 'Modo Autónomo Controlado',
    summary:
      'La IA ejecuta únicamente tareas preautorizadas dentro de topes diarios/semanales/mensuales, manteniendo bloqueo obligatorio para gasto nuevo o cambios críticos.',
    guardNote: 'Nunca excede topes ni reglas obligatorias.',
  },
};

export const AutomationsView: React.FC<AutomationsViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  currentMember,
  canEdit,
  campaigns,
  leads,
  automationRules,
  approvalQueue,
  governanceSettings,
  onSaveGovernanceSettings,
  onSaveRule,
  onAddQueueItems,
  onDecideQueueItem,
  onNavigateSection,
}) => {
  const [agentType, setAgentType] = useState<AgentType>('director_general');
  const [title, setTitle] = useState('');
  const [triggerCondition, setTriggerCondition] = useState('');
  const [involvesSpend, setInvolvesSpend] = useState(true);
  const [requiresHumanApproval, setRequiresHumanApproval] = useState(true);

  const [autonomyMode, setAutonomyMode] = useState<AutonomyMode>(
    governanceSettings?.autonomyMode ?? 'supervisado',
  );
  const [emergencyPause, setEmergencyPause] = useState<boolean>(
    governanceSettings?.globalEmergencyPause ?? false,
  );
  const [dailyLimit, setDailyLimit] = useState<string>(
    String(governanceSettings?.dailySpendLimit ?? 50),
  );
  const [weeklyLimit, setWeeklyLimit] = useState<string>(
    String(governanceSettings?.weeklySpendLimit ?? 300),
  );
  const [monthlyLimit, setMonthlyLimit] = useState<string>(
    String(governanceSettings?.monthlySpendLimit ?? 1200),
  );
  const [showRoster, setShowRoster] = useState(false);

  const [directorValidation, setDirectorValidation] = useState<{
    directorSummary: string;
    contradictionsChecked: string[];
  } | null>(null);

  const [evaluating, setEvaluating] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [savingGov, setSavingGov] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (governanceSettings) {
      setAutonomyMode(governanceSettings.autonomyMode);
      setEmergencyPause(governanceSettings.globalEmergencyPause);
      setDailyLimit(String(governanceSettings.dailySpendLimit));
      setWeeklyLimit(String(governanceSettings.weeklySpendLimit));
      setMonthlyLimit(String(governanceSettings.monthlySpendLimit));
    }
  }, [governanceSettings]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Equipo de 23 Agentes y Modos de Autonomía"
        moduleTitle="Agentes y Automatización"
        moduleDescription="Coordiná el equipo completo de 23 agentes bajo el Director General de Marketing, definí el modo de autonomía y configurá límites estrictos de inversión."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const canApproveSpend = Boolean(currentMember?.canApproveSpend);
  const isOrgAdmin =
    currentMember?.role === 'owner' ||
    currentMember?.role === 'admin' ||
    (user.email || '').toLowerCase() === 'gbeliera.fqc@gmail.com';

  const handleSaveGovernance = async (overridePause?: boolean) => {
    if (!isOrgAdmin) return;
    const nextPause = typeof overridePause === 'boolean' ? overridePause : emergencyPause;
    setSavingGov(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveGovernanceSettings({
        autonomyMode,
        globalEmergencyPause: nextPause,
        dailySpendLimit: parseMoneyInput(dailyLimit),
        weeklySpendLimit: parseMoneyInput(weeklyLimit),
        monthlySpendLimit: parseMoneyInput(monthlyLimit),
        currency: activeOrg.defaultCurrency,
      });
      setEmergencyPause(nextPause);
      setStatusMsg(
        nextPause
          ? 'Pausa global de emergencia ACTIVADA: ninguna campaña o automatización se ejecutará.'
          : 'Modo de autonomía y topes de inversión guardados con auditoría.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la configuración de autonomía.',
      );
    } finally {
      setSavingGov(false);
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOrgAdmin) return;
    if (!title.trim() || !triggerCondition.trim()) {
      setErrorMsg('Completá el título y la condición de disparo.');
      return;
    }

    setSavingRule(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveRule({
        rule: {
          agentType,
          title: title.trim(),
          triggerCondition: triggerCondition.trim(),
          involvesSpend,
          requiresHumanApproval: involvesSpend ? true : requiresHumanApproval,
          enabled: true,
        },
      });
      setTitle('');
      setTriggerCondition('');
      setStatusMsg('Regla de agente guardada en la organización.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la regla.');
    } finally {
      setSavingRule(false);
    }
  };

  const handleEvaluateCommittee = async () => {
    if (!canEdit) return;
    setEvaluating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const orgContext = [
        `Organización: ${activeOrg.name} (${activeOrg.mode}, moneda ${activeOrg.defaultCurrency})`,
        `Campañas: ${campaigns.length}, Leads: ${leads.length}, Calificados >= 55: ${leads.filter((l) => l.score >= 55).length}`,
        `Reglas activas: ${automationRules.filter((r) => r.enabled).length}`,
        `Topes declarados: diario ${dailyLimit}, semanal ${weeklyLimit}, mensual ${monthlyLimit} ${activeOrg.defaultCurrency}`,
      ].join('\n');

      const resp = await fetch('/api/automations/evaluate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orgContext,
          autonomyMode,
          globalEmergencyPause: emergencyPause,
        }),
      });

      const data = (await resp.json()) as {
        directorSummary?: string;
        contradictionsChecked?: string[];
        proposals?: Array<{
          agentType: AgentType;
          title: string;
          rationale: string;
          requiresSpendPermission: boolean;
        }>;
        error?: string;
      };

      if (!resp.ok || !data.proposals) {
        throw new Error(data.error || 'No se pudieron evaluar propuestas.');
      }

      setDirectorValidation({
        directorSummary: data.directorSummary || 'Validación del Director General completada.',
        contradictionsChecked: data.contradictionsChecked || [],
      });

      await onAddQueueItems(data.proposals);
      setStatusMsg(
        `El Director General y los 22 especialistas generaron ${data.proposals.length} propuestas auditadas pendientes de aprobación.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al evaluar con el comité de 23 agentes.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleDecide = async (
    item: ApprovalQueueItemRecord,
    decision: 'aprobada' | 'rechazada',
  ) => {
    if (!canEdit) return;
    if (decision === 'aprobada' && item.requiresSpendPermission && !canApproveSpend) {
      setErrorMsg('Esta acción involucra presupuesto y requiere permiso "Aprobar gastos".');
      return;
    }
    setDecidingId(item.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDecideQueueItem(item, decision);
      setStatusMsg(`Propuesta "${item.title}" marcada como ${decision}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la decisión.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            23 Agentes Especializados y Gobernanza
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Equipo IA y Automatizaciones'
              : 'Comité de 23 Agentes y Modos de Autonomía'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Coordinado por el Director General de Marketing. Configurá el modo de autonomía, límites de inversión publicitaria y reglas de aprobación humana obligatoria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!isOrgAdmin || savingGov}
            onClick={() => handleSaveGovernance(!emergencyPause)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
              emergencyPause
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            } disabled:opacity-50`}
          >
            {emergencyPause ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
            <span>
              {emergencyPause ? 'Reanudar operaciones' : 'Pausar campañas y automatizaciones'}
            </span>
          </button>

          <button
            type="button"
            disabled={!canEdit || evaluating}
            onClick={handleEvaluateCommittee}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {evaluating ? 'Coordinando 23 agentes...' : 'Evaluar con los 23 agentes'}
            </span>
          </button>
        </div>
      </section>

      {emergencyPause && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-5 py-4 flex items-center justify-between gap-4 text-sm text-red-900 dark:text-red-200"
        >
          <div>
            <strong>Pausa global de emergencia activa:</strong> Las ejecuciones de automatizaciones y activación de campañas quedan bloqueadas hasta que un administrador reanude el sistema.
          </div>
        </div>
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

      {/* 3 Autonomy Modes + Spend Limits (Section 24) */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Modo de autonomía y topes de inversión ({activeOrg.defaultCurrency})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Activar campañas nuevas, gastar presupuesto, modificar condiciones comerciales o reglas de calificación exige siempre autorización humana explícita.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRoster((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <Users className="h-3.5 w-3.5" />
            <span>{showRoster ? 'Ocultar equipo de 23 agentes' : 'Ver equipo completo (23 agentes)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['consultor', 'supervisado', 'autonomo_controlado'] as AutonomyMode[]).map((modeKey) => {
            const info = AUTONOMY_MODE_INFO[modeKey];
            const selected = autonomyMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                disabled={!isOrgAdmin}
                onClick={() => setAutonomyMode(modeKey)}
                className={`text-left rounded-xl border p-4 space-y-1.5 transition-colors ${
                  selected
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-[#1e2d4a] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {info.title}
                  </span>
                  {selected && (
                    <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      Activo
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {info.summary}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {info.guardNote}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tope diario ({activeOrg.defaultCurrency})
            </label>
            <input
              type="text"
                    inputMode="decimal"
              disabled={!isOrgAdmin}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tope semanal ({activeOrg.defaultCurrency})
            </label>
            <input
              type="text"
                    inputMode="decimal"
              disabled={!isOrgAdmin}
              value={weeklyLimit}
              onChange={(e) => setWeeklyLimit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tope mensual ({activeOrg.defaultCurrency})
            </label>
            <input
              type="text"
                    inputMode="decimal"
              disabled={!isOrgAdmin}
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            disabled={!isOrgAdmin || savingGov}
            onClick={() => handleSaveGovernance()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{savingGov ? 'Guardando...' : 'Guardar gobernanza'}</span>
          </button>
        </div>

        {/* 23-Agent Directory */}
        {showRoster && (
          <div className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-3">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Estructura completa de los 23 agentes especializados de GELOB
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {GELOB_23_AGENTS.map((agent) => (
                <div
                  key={agent.id}
                  className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-3.5 space-y-1 text-xs"
                >
                  <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    #{agent.number} · {AGENT_AREA_LABELS[agent.area]}
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {agent.name}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {agent.roleSummary}
                  </p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-500 pt-1">
                    Control cruzado: {agent.contradictionCheckWith}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Director General Validation Output */}
      {directorValidation && (
        <section className="bg-white dark:bg-[#0e1629] border border-blue-200 dark:border-blue-900/60 rounded-xl p-5 space-y-2">
          <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            Validación del Director General de Marketing (coherencia entre los 23 agentes)
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {directorValidation.directorSummary}
          </p>
          {directorValidation.contradictionsChecked.length > 0 && (
            <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-1">
              {directorValidation.contradictionsChecked.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Rules & Approval Queue */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleSaveRule}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Nueva regla de agente (23 especialistas)
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Agente especializado
              </label>
              <select
                value={agentType}
                onChange={(e) => setAgentType(e.target.value as AgentType)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {GELOB_23_AGENTS.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.number}. {agent.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Acción propuesta
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej.: Pausar conjunto con CPL calificado elevado"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Condición de disparo
              </label>
              <textarea
                rows={2}
                required
                value={triggerCondition}
                onChange={(e) => setTriggerCondition(e.target.value)}
                placeholder="Ej.: Si el costo por comprador calificado supera 2x el objetivo en 72h..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={involvesSpend}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setInvolvesSpend(checked);
                    if (checked) setRequiresHumanApproval(true);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Involucra presupuesto, pauta o publicación</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={involvesSpend}
                  checked={involvesSpend ? true : requiresHumanApproval}
                  onChange={(e) => setRequiresHumanApproval(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>
                  Exigir aprobación humana previa{' '}
                  {involvesSpend ? '(bloqueado por seguridad en reglas de gasto)' : ''}
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={!isOrgAdmin || savingRule}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{savingRule ? 'Guardando...' : 'Guardar regla'}</span>
            </button>
          </form>

          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-50">
                Reglas configuradas ({automationRules.length})
              </h2>
              <Workflow className="h-4 w-4 text-slate-400" />
            </div>
            {automationRules.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Sin reglas configuradas aún.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {automationRules.map((rule) => (
                  <li key={rule.id} className="p-4 space-y-1 text-xs">
                    <div className="font-medium text-blue-600 dark:text-blue-400">
                      {AGENT_LABEL_MAP[rule.agentType] || rule.agentType}
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {rule.title}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      {rule.triggerCondition}
                    </div>
                    <div className="text-slate-500 pt-1">
                      {rule.requiresHumanApproval
                        ? 'Aprobación humana obligatoria'
                        : 'Notificación informativa'}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Cola de aprobaciones de agentes ({approvalQueue.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Toda sugerencia ejecutada por el comité queda registrada con fecha, autor y auditoría
              </p>
            </div>
          </div>

          {approvalQueue.length === 0 ? (
            <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
              No hay propuestas en la cola. Presioná "Evaluar con los 23 agentes" para recibir recomendaciones coordinadas por el Director General.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {approvalQueue.map((item) => {
                const blockedBySpend = item.requiresSpendPermission && !canApproveSpend;
                return (
                  <li key={item.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                          {AGENT_LABEL_MAP[item.agentType] || item.agentType}
                          {item.requiresSpendPermission ? ' · Requiere permiso de gasto' : ''}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {item.title}
                        </div>
                      </div>

                      <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        {item.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.rationale}
                    </p>

                    {item.status === 'pendiente' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!canEdit || blockedBySpend || decidingId === item.id || emergencyPause}
                          onClick={() => handleDecide(item, 'aprobada')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                        >
                          {blockedBySpend ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit || decidingId === item.id}
                          onClick={() => handleDecide(item, 'rechazada')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Decidido por {item.decidedByEmail || 'equipo'}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};

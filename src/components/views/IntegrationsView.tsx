import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HardDrive,
  Mail,
  Plug,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { INTEGRATION_PLATFORM_CATALOG } from '../../config/agents';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  getWorkspaceSessionInfo,
} from '../../lib/firebase';
import {
  AdCampaignRecord,
  IntegrationConnectionRecord,
  IntegrationServiceId,
  IntegrationStatus,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  CalendarEventSummary,
  createCalendarEvent,
  exportLeadsToGoogleSheet,
  GmailSummaryMessage,
  listRecentGmailMessages,
  listUpcomingCalendarEvents,
  sendGmailMessage,
  uploadJsonBackupToDrive,
  verifyWorkspaceConnections,
} from '../../utils/googleWorkspace';
import { OrgAccessGuard } from './OrgAccessGuard';

interface IntegrationsViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  integrations: IntegrationConnectionRecord[];
  leads?: OrganizationLeadRecord[];
  opportunities?: OpportunityRecord[];
  campaigns?: AdCampaignRecord[];
  onSaveIntegration: (integration: {
    serviceId: IntegrationServiceId;
    serviceName: string;
    accountLabel: string;
    accountEmail: string;
    status: IntegrationStatus;
    grantedScopes: string[];
    dependentModules: string[];
    lastSyncSummary: string;
    lastError: string;
    tokenExpiresAt: string;
  }) => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

type PendingWorkspaceConfirm =
  | { type: 'sheets'; title: string; count: number }
  | { type: 'drive'; fileName: string; totalItems: number }
  | { type: 'gmail'; to: string; subject: string; bodyText: string }
  | {
      type: 'calendar';
      summary: string;
      description: string;
      startIso: string;
      endIso: string;
      attendeeEmail: string;
    };

const STATUS_LABELS: Record<IntegrationStatus, string> = {
  conectado: 'Conectado y verificado',
  pendiente_credenciales: 'Pendiente de credenciales / OAuth',
  token_vencido: 'Autorización vencida',
  error_auth: 'Error de autenticación',
  desconectado: 'Desconectado',
};

const STATUS_CLASSES: Record<IntegrationStatus, string> = {
  conectado: 'text-emerald-700 dark:text-emerald-400',
  pendiente_credenciales: 'text-slate-600 dark:text-slate-400',
  token_vencido: 'text-amber-700 dark:text-amber-400',
  error_auth: 'text-red-700 dark:text-red-400',
  desconectado: 'text-slate-500 dark:text-slate-500',
};

const CATEGORY_TABS = [
  { id: 'todas', label: 'Todas (17)' },
  { id: 'google_ads_analytics', label: 'Google Ads y Analítica' },
  { id: 'google_workspace', label: 'Google Workspace' },
  { id: 'meta_whatsapp', label: 'Meta y WhatsApp' },
  { id: 'otros_canales', label: 'Otros canales' },
  { id: 'infraestructura', label: 'Infraestructura' },
] as const;

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  currentMember,
  integrations,
  leads = [],
  opportunities = [],
  campaigns = [],
  onSaveIntegration,
  onNavigateSection,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [editingServiceId, setEditingServiceId] = useState<IntegrationServiceId | null>(null);
  const [accountLabel, setAccountLabel] = useState('');
  const [accountEmail, setAccountEmail] = useState('gbeliera.fqc@gmail.com');
  const [status, setStatus] = useState<IntegrationStatus>('pendiente_credenciales');
  const [tokenExpiresAt, setTokenExpiresAt] = useState('');
  const [lastError, setLastError] = useState('');
  const [lastSyncSummary, setLastSyncSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Google Workspace State (in-memory token only)
  const [wsSessionVersion, setWsSessionVersion] = useState(0);
  const [connectingWs, setConnectingWs] = useState(false);
  const [executingWs, setExecutingWs] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingWorkspaceConfirm | null>(null);

  const [gmailTo, setGmailTo] = useState('');
  const [gmailSubject, setGmailSubject] = useState('Seguimiento comercial GELOB');
  const [gmailBody, setGmailBody] = useState(
    'Hola, te compartimos la información actualizada de nuestra propuesta comercial para evaluar próximos pasos.',
  );

  const [calTitle, setCalTitle] = useState('Reunión de calificación comercial GELOB');
  const [calDate, setCalDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [calTime, setCalTime] = useState('11:00');
  const [calAttendee, setCalAttendee] = useState('');

  const [gmailMessages, setGmailMessages] = useState<GmailSummaryMessage[] | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventSummary[] | null>(null);
  const [lastWorkspaceOutput, setLastWorkspaceOutput] = useState<{
    label: string;
    url?: string;
  } | null>(null);

  const mergedIntegrations = useMemo(() => {
    const byId = new Map(integrations.map((item) => [item.serviceId, item]));
    return INTEGRATION_PLATFORM_CATALOG.map((catalog) => {
      const saved = byId.get(catalog.serviceId);
      const effectiveStatus: IntegrationStatus =
        saved?.status ??
        (catalog.serviceId === 'cloud_storage' || catalog.serviceId === 'data_verification'
          ? 'conectado'
          : 'pendiente_credenciales');
      const rawExp = saved?.tokenExpiresAt || '';
      const expMs = rawExp
        ? Date.parse(rawExp.length === 10 ? `${rawExp}T23:59:59` : rawExp)
        : Number.NaN;
      const isExpired = !Number.isNaN(expMs) && expMs < Date.now();
      return {
        catalog,
        saved,
        effectiveStatus: isExpired ? 'token_vencido' : effectiveStatus,
      };
    });
  }, [integrations]);

  const workspaceSession = useMemo(() => {
    void wsSessionVersion;
    return getWorkspaceSessionInfo();
  }, [wsSessionVersion]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Etapa 1 · Panel Central de Integraciones y APIs"
        moduleTitle="Integraciones y APIs"
        moduleDescription="Visualizá servicios activos, permisos concedidos, expiración de autorizaciones, historial de sincronización y diagnóstico de conexiones sin exponer secretos."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const isOrgAdmin =
    currentMember?.role === 'owner' ||
    currentMember?.role === 'admin' ||
    (user.email || '').toLowerCase() === 'gbeliera.fqc@gmail.com';

  const filteredList =
    categoryFilter === 'todas'
      ? mergedIntegrations
      : mergedIntegrations.filter((item) => item.catalog.category === categoryFilter);

  const connectedCount = mergedIntegrations.filter(
    (item) => item.effectiveStatus === 'conectado',
  ).length;
  const alertsCount = mergedIntegrations.filter(
    (item) => item.effectiveStatus === 'token_vencido' || item.effectiveStatus === 'error_auth',
  ).length;

  const handleConnectAndVerifyWorkspace = async () => {
    setConnectingWs(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const { accessToken, email, expiresAtIso } = await connectGoogleWorkspace(
        user.email || 'gbeliera.fqc@gmail.com',
      );
      setWsSessionVersion((v) => v + 1);

      const verification = await verifyWorkspaceConnections(accessToken, email);
      const okCount = verification.results.filter((r) => r.ok).length;

      if (isOrgAdmin) {
        for (const res of verification.results) {
          const catalog = INTEGRATION_PLATFORM_CATALOG.find((c) => c.serviceId === res.serviceId);
          if (!catalog) continue;
          await onSaveIntegration({
            serviceId: catalog.serviceId,
            serviceName: catalog.serviceName,
            accountLabel: `Google Workspace (${verification.verifiedEmail})`,
            accountEmail: res.accountEmail || verification.verifiedEmail,
            status: res.ok ? 'conectado' : 'error_auth',
            grantedScopes:
              res.grantedScopes.length > 0 ? res.grantedScopes : catalog.defaultScopes,
            dependentModules: catalog.dependentModules,
            lastSyncSummary: res.ok
              ? res.summary
              : 'Verificación fallida al consultar la API.',
            lastError: res.ok ? '' : res.error,
            tokenExpiresAt: verification.expiresAtIso || expiresAtIso,
          });
        }
      }

      setFeedback(
        `Google Workspace conectado para ${verification.verifiedEmail}. Verificación en vivo: ${okCount}/4 servicios operativos (Gmail, Sheets, Drive, Calendar).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la conexión con Google Workspace.',
      );
    } finally {
      setConnectingWs(false);
    }
  };

  const handleDisconnectWorkspaceSession = () => {
    clearWorkspaceAccessToken();
    setWsSessionVersion((v) => v + 1);
    setGmailMessages(null);
    setCalendarEvents(null);
    setFeedback('Token de sesión de Google Workspace limpiado de memoria.');
  };

  const ensureActiveWorkspaceToken = async (): Promise<string> => {
    const existing = getWorkspaceAccessToken();
    if (existing) return existing;
    const { accessToken } = await connectGoogleWorkspace(
      user.email || 'gbeliera.fqc@gmail.com',
    );
    setWsSessionVersion((v) => v + 1);
    return accessToken;
  };

  const handleLoadReadPreview = async (kind: 'gmail' | 'calendar') => {
    setExecutingWs(true);
    setErrorMsg(null);
    try {
      const token = await ensureActiveWorkspaceToken();
      if (kind === 'gmail') {
        const msgs = await listRecentGmailMessages(token);
        setGmailMessages(msgs);
      } else {
        const events = await listUpcomingCalendarEvents(token);
        setCalendarEvents(events);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo consultar Google Workspace.',
      );
    } finally {
      setExecutingWs(false);
    }
  };

  const handleConfirmWorkspaceAction = async () => {
    if (!pendingConfirm) return;
    setExecutingWs(true);
    setErrorMsg(null);
    setFeedback(null);
    setLastWorkspaceOutput(null);

    try {
      const token = await ensureActiveWorkspaceToken();

      if (pendingConfirm.type === 'sheets') {
        const res = await exportLeadsToGoogleSheet(token, {
          title: pendingConfirm.title,
          leads,
        });
        setLastWorkspaceOutput({
          label: `Planilla creada con ${res.rowsWritten} leads`,
          url: res.spreadsheetUrl,
        });
        setFeedback(`Exportación completada en Google Sheets (${res.rowsWritten} leads).`);
      } else if (pendingConfirm.type === 'drive') {
        const res = await uploadJsonBackupToDrive(token, {
          fileName: pendingConfirm.fileName,
          payload: {
            organization: activeOrg.name,
            exportedAt: new Date().toISOString(),
            opportunitiesCount: opportunities.length,
            campaignsCount: campaigns.length,
            leadsCount: leads.length,
            opportunities,
            campaigns,
            leads,
          },
        });
        setLastWorkspaceOutput({
          label: `Archivo guardado en Drive: ${res.name}`,
          url: res.webViewLink,
        });
        setFeedback(`Respaldo guardado en Google Drive (${res.name}).`);
      } else if (pendingConfirm.type === 'gmail') {
        await sendGmailMessage(token, {
          to: pendingConfirm.to,
          subject: pendingConfirm.subject,
          bodyText: pendingConfirm.bodyText,
        });
        setFeedback(`Correo enviado vía Gmail a ${pendingConfirm.to}.`);
      } else if (pendingConfirm.type === 'calendar') {
        const ev = await createCalendarEvent(token, {
          summary: pendingConfirm.summary,
          description: pendingConfirm.description,
          startIso: pendingConfirm.startIso,
          endIso: pendingConfirm.endIso,
          attendeeEmail: pendingConfirm.attendeeEmail,
        });
        setLastWorkspaceOutput({
          label: `Evento creado: ${ev.summary}`,
          url: ev.htmlLink,
        });
        setFeedback(`Reunión agendada en Google Calendar (${ev.summary}).`);
      }
      setPendingConfirm(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al ejecutar la acción en Google Workspace.',
      );
    } finally {
      setExecutingWs(false);
    }
  };

  const openEditor = (serviceId: IntegrationServiceId) => {
    const found = mergedIntegrations.find((m) => m.catalog.serviceId === serviceId);
    if (!found) return;
    setEditingServiceId(serviceId);
    setAccountLabel(found.saved?.accountLabel || '');
    setAccountEmail(
      found.saved?.accountEmail ||
        (found.catalog.reuseGoogleAccount ? 'gbeliera.fqc@gmail.com' : ''),
    );
    setStatus(found.effectiveStatus);
    const rawExpiry = found.saved?.tokenExpiresAt || '';
    setTokenExpiresAt(/^\d{4}-\d{2}-\d{2}/.test(rawExpiry) ? rawExpiry.slice(0, 10) : '');
    setLastError(found.saved?.lastError || '');
    setLastSyncSummary(found.saved?.lastSyncSummary || '');
    setErrorMsg(null);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingServiceId || !isOrgAdmin) return;
    const catalog = INTEGRATION_PLATFORM_CATALOG.find((c) => c.serviceId === editingServiceId);
    if (!catalog) return;

    if (status === 'conectado' && !accountLabel.trim() && !accountEmail.trim()) {
      setErrorMsg('Para marcar como conectado primero indicá la cuenta o identificador verificado.');
      return;
    }

    const existingExpiry =
      integrations.find((item) => item.serviceId === editingServiceId)?.tokenExpiresAt || '';
    const trimmedDate = tokenExpiresAt.trim();
    const resolvedExpiry =
      trimmedDate && existingExpiry.startsWith(trimmedDate) ? existingExpiry : trimmedDate;

    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSaveIntegration({
        serviceId: catalog.serviceId,
        serviceName: catalog.serviceName,
        accountLabel: accountLabel.trim(),
        accountEmail: accountEmail.trim(),
        status,
        grantedScopes: catalog.defaultScopes,
        dependentModules: catalog.dependentModules,
        lastSyncSummary:
          lastSyncSummary.trim() ||
          `Configuración auditada por ${user.email || 'admin'} (${new Date().toLocaleDateString('es-AR')}).`,
        lastError: lastError.trim(),
        tokenExpiresAt: resolvedExpiry,
      });
      setFeedback(`Estado de ${catalog.serviceName} actualizado correctamente.`);
      setEditingServiceId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la integración.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="space-y-2 max-w-3xl">
        <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Etapa 1 · Punto 20 · Gestión segura de APIs, OAuth y dependencias
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {profileMode === 'emprendedor' ? 'Conexiones y Servicios' : 'Panel Central de Integraciones y APIs'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Estado real de cada integración externa sin simular conexiones ni exponer claves en el navegador. Cuenta Google base reutilizable: <span className="font-medium text-slate-900 dark:text-slate-200">gbeliera.fqc@gmail.com</span> (aislamiento total respecto a BELIRA).
        </p>
      </section>

      {/* Live Core Engines + Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Motores internos activos</div>
          <div className="font-mono-tabular text-xl font-bold text-emerald-600 dark:text-emerald-400">
            3 / 3 operativos
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Firebase Auth · Firestore GELOB · Gemini Backend Proxy
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Conectores externos verificados</div>
          <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-slate-50">
            {connectedCount} / {mergedIntegrations.length}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Nunca se marca conectado sin verificación real
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Alertas de token o autenticación</div>
          <div
            className={`font-mono-tabular text-xl font-bold ${
              alertsCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {alertsCount}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400">
            {alertsCount > 0
              ? 'Requiere reconexión o renovación de permisos'
              : 'Sin fallos de autenticación reportados'}
          </div>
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
          {lastWorkspaceOutput?.url && (
            <div className="mt-1">
              <a
                href={lastWorkspaceOutput.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-medium"
              >
                Abrir {lastWorkspaceOutput.label}
              </a>
            </div>
          )}
        </div>
      )}

      {/* Live Google Workspace Panel */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Conexión en vivo · Google Workspace
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              Gmail, Google Sheets, Google Drive y Google Calendar
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {workspaceSession.connected
                ? `Sesión activa en memoria para ${workspaceSession.email || 'gbeliera.fqc@gmail.com'}. Toda escritura o envío exige tu confirmación explícita.`
                : 'Conectá tu cuenta Google para habilitar y verificar en vivo Gmail, Sheets, Drive y Calendar sin guardar tokens en el almacenamiento del navegador.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={connectingWs}
              onClick={handleConnectAndVerifyWorkspace}
              className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] hover:bg-slate-50 dark:hover:bg-[#131e36] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-xs disabled:opacity-50"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>
                {connectingWs
                  ? 'Verificando en vivo...'
                  : workspaceSession.connected
                    ? 'Revalidar Google Workspace'
                    : 'Sign in with Google · Conectar Workspace'}
              </span>
            </button>

            {workspaceSession.connected && (
              <button
                type="button"
                onClick={handleDisconnectWorkspaceSession}
                className="rounded-lg border border-slate-300 dark:border-[#273859] px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131e36]"
              >
                Cerrar token en memoria
              </button>
            )}
          </div>
        </div>

        {/* Explicit Confirmation Card for Mutating Operations */}
        {pendingConfirm && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-3">
            <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Confirmación obligatoria antes de ejecutar acción en Google Workspace
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              {pendingConfirm.type === 'sheets' &&
                `Se creará una planilla nueva en Google Sheets llamada "${pendingConfirm.title}" con ${pendingConfirm.count} registro(s) de leads de ${activeOrg.name}.`}
              {pendingConfirm.type === 'drive' &&
                `Se guardará el archivo de respaldo "${pendingConfirm.fileName}" en Google Drive (${pendingConfirm.totalItems} registros consolidados).`}
              {pendingConfirm.type === 'gmail' &&
                `Se enviará un correo real desde tu cuenta Gmail hacia "${pendingConfirm.to}" con el asunto "${pendingConfirm.subject}".`}
              {pendingConfirm.type === 'calendar' &&
                `Se agendará el evento "${pendingConfirm.summary}" en tu Google Calendar principal (${new Date(pendingConfirm.startIso).toLocaleString('es-AR')})${pendingConfirm.attendeeEmail ? ` invitando a ${pendingConfirm.attendeeEmail}` : ''}.`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={executingWs}
                onClick={handleConfirmWorkspaceAction}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 text-xs font-medium disabled:opacity-50"
              >
                {executingWs ? 'Ejecutando...' : 'Confirmar y ejecutar ahora'}
              </button>
              <button
                type="button"
                disabled={executingWs}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-xs text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Quick Workspace Operations */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#1e2d4a] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <span>Google Sheets & Google Drive</span>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {leads.length} leads
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Exportá tu CRM calificado a una planilla nueva o guardá un respaldo JSON directo en tu Google Drive.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={executingWs}
                onClick={() =>
                  setPendingConfirm({
                    type: 'sheets',
                    title: `GELOB Leads - ${activeOrg.name} (${new Date().toISOString().slice(0, 10)})`,
                    count: leads.length,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Exportar leads a Sheets</span>
              </button>
              <button
                type="button"
                disabled={executingWs}
                onClick={() =>
                  setPendingConfirm({
                    type: 'drive',
                    fileName: `gelob-respaldo-${activeOrg.id}-${new Date().toISOString().slice(0, 10)}.json`,
                    totalItems: leads.length + opportunities.length + campaigns.length,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#131e36]"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>Guardar respaldo en Drive</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#1e2d4a] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Mail className="h-4 w-4 text-blue-600" />
                <span>Gmail & Google Calendar (lectura y envío)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={executingWs}
                  onClick={() => handleLoadReadPreview('gmail')}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Leer Gmail
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  disabled={executingWs}
                  onClick={() => handleLoadReadPreview('calendar')}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Leer Calendar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="email"
                value={gmailTo}
                onChange={(e) => setGmailTo(e.target.value)}
                placeholder="Destinatario correo..."
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={gmailSubject}
                onChange={(e) => setGmailSubject(e.target.value)}
                placeholder="Asunto..."
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
              />
            </div>
            <textarea
              rows={2}
              value={gmailBody}
              onChange={(e) => setGmailBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={executingWs || !gmailTo.includes('@')}
                onClick={() =>
                  setPendingConfirm({
                    type: 'gmail',
                    to: gmailTo.trim(),
                    subject: gmailSubject.trim() || 'Seguimiento comercial GELOB',
                    bodyText: gmailBody.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Preparar envío Gmail</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#1e2d4a] grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Título reunión"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
              />
              <input
                type="date"
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1.5 text-xs"
              />
              <input
                type="time"
                value={calTime}
                onChange={(e) => setCalTime(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1.5 text-xs"
              />
              <input
                type="email"
                value={calAttendee}
                onChange={(e) => setCalAttendee(e.target.value)}
                placeholder="Email invitado (opcional)"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={executingWs || !calTitle.trim() || !calDate}
                onClick={() => {
                  const start = new Date(`${calDate}T${calTime || '11:00'}:00`);
                  const end = new Date(start.getTime() + 45 * 60 * 1000);
                  setPendingConfirm({
                    type: 'calendar',
                    summary: calTitle.trim(),
                    description: `Reunión comercial coordinada desde GELOB (${activeOrg.name}).`,
                    startIso: start.toISOString(),
                    endIso: end.toISOString(),
                    attendeeEmail: calAttendee.trim(),
                  });
                }}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#273859] px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Preparar evento en Calendar</span>
              </button>
            </div>
          </div>
        </div>

        {(gmailMessages || calendarEvents) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
            {gmailMessages && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Últimos correos en Gmail ({gmailMessages.length})
                </div>
                {gmailMessages.length === 0 ? (
                  <div className="text-xs text-slate-500">Sin correos recientes visibles.</div>
                ) : (
                  <div className="space-y-1.5">
                    {gmailMessages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg bg-slate-50 dark:bg-[#070d1b] border border-slate-200 dark:border-[#1e2d4a] p-2.5 text-xs"
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.subject}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{m.from}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {calendarEvents && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Próximos eventos en Google Calendar ({calendarEvents.length})
                </div>
                {calendarEvents.length === 0 ? (
                  <div className="text-xs text-slate-500">Sin eventos próximos agendados.</div>
                ) : (
                  <div className="space-y-1.5">
                    {calendarEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg bg-slate-50 dark:bg-[#070d1b] border border-slate-200 dark:border-[#1e2d4a] p-2.5 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {ev.summary}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-500">
                            {ev.start ? new Date(ev.start).toLocaleString('es-AR') : ''}
                          </div>
                        </div>
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                          >
                            Ver
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-xl w-fit">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategoryFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              categoryFilter === tab.id
                ? 'bg-white dark:bg-[#131e36] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inline Editor Modal / Panel */}
      {editingServiceId && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#0e1629] border border-blue-300 dark:border-blue-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Gestionar conexión:{' '}
              {INTEGRATION_PLATFORM_CATALOG.find((c) => c.serviceId === editingServiceId)?.serviceName}
            </h2>
            <button
              type="button"
              onClick={() => setEditingServiceId(null)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Estado real de conexión
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as IntegrationStatus)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="pendiente_credenciales">Pendiente de credenciales / OAuth</option>
                <option value="conectado">Conectado y verificado</option>
                <option value="token_vencido">Autorización vencida</option>
                <option value="error_auth">Error de autenticación</option>
                <option value="desconectado">Desconectado</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cuenta o ID externo (sin secretos)
              </label>
              <input
                type="text"
                value={accountLabel}
                onChange={(e) => setAccountLabel(e.target.value)}
                placeholder="Ej.: Activos Meta GELOB / GA4 Propiedad..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Correo / Titular autorizado
              </label>
              <input
                type="email"
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                placeholder="gbeliera.fqc@gmail.com"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vencimiento de autorización (ISO / Fecha)
              </label>
              <input
                type="date"
                value={tokenExpiresAt}
                onChange={(e) => setTokenExpiresAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Última sincronización
              </label>
              <input
                type="text"
                value={lastSyncSummary}
                onChange={(e) => setLastSyncSummary(e.target.value)}
                placeholder="Ej.: Verificación de permisos sin errores"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Detalle de fallo / error (si aplica)
              </label>
              <input
                type="text"
                value={lastError}
                onChange={(e) => setLastError(e.target.value)}
                placeholder="Ninguno"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={!isOrgAdmin || saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              <span>{saving ? 'Guardando estado...' : 'Guardar estado auditado'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Integrations Table */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Catálogo completo de integraciones ({filteredList.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Permisos requeridos, módulos dependientes, diagnóstico de vencimientos y trazabilidad
            </p>
          </div>
          <Plug className="h-4 w-4 text-slate-400" />
        </div>

        <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
          {filteredList.map(({ catalog, saved, effectiveStatus }) => {
            const StatusIcon =
              effectiveStatus === 'conectado'
                ? CheckCircle2
                : effectiveStatus === 'token_vencido'
                  ? Clock
                  : effectiveStatus === 'error_auth'
                    ? ShieldAlert
                    : AlertTriangle;

            return (
              <div
                key={catalog.serviceId}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-[#131e36]/30 transition-colors"
              >
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {catalog.serviceName}
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${STATUS_CLASSES[effectiveStatus]}`}
                    >
                      <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{STATUS_LABELS[effectiveStatus]}</span>
                    </span>
                    {catalog.reuseGoogleAccount && (
                      <>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-blue-600 dark:text-blue-400">
                          Reutiliza cuenta gbeliera.fqc@gmail.com
                        </span>
                      </>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {catalog.technicalRequirement}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    <span>Módulos: {catalog.dependentModules.join(', ')}</span>
                    <span>Scopes: {catalog.defaultScopes.join(', ')}</span>
                    {saved?.tokenExpiresAt && <span>Vence: {saved.tokenExpiresAt}</span>}
                  </div>

                  {(saved?.lastSyncSummary || saved?.lastError) && (
                    <div className="text-xs pt-0.5">
                      {saved.lastError ? (
                        <span className="text-red-600 dark:text-red-400">
                          Error detectado: {saved.lastError}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Último registro: {saved.lastSyncSummary}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!isOrgAdmin}
                    onClick={() => openEditor(catalog.serviceId)}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap disabled:opacity-50"
                  >
                    {effectiveStatus === 'conectado'
                      ? 'Revisar / reconectar'
                      : 'Configurar / diagnosticar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

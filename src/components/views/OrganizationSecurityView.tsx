import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Building2,
  Check,
  Copy,
  Download,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Shield,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  API_INTEGRATION_INVENTORY,
  CURRENCY_USD_RATES,
  SAAS_PLAN_TIERS,
} from '../../config/navigation';
import {
  GELOB_FIREBASE_PROJECT_ID,
  GELOB_FIRESTORE_DATABASE_ID,
} from '../../lib/firebase';
import {
  AuditLogRecord,
  CurrencyCode,
  LanguageCode,
  OpportunityRecord,
  OrgMemberStatus,
  OrgRole,
  OrgSubscriptionRecord,
  OrganizationInvitationRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  PlanTierId,
  SectorConfigRecord,
  SmartFormRecord,
  UserOrgMembershipRecord,
  UserProfileMode,
} from '../../types/gelob';

interface OrganizationSecurityViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  memberships: UserOrgMembershipRecord[];
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  members: OrganizationMemberRecord[];
  invitations: OrganizationInvitationRecord[];
  auditLogs: AuditLogRecord[];
  subscription: OrgSubscriptionRecord | null;
  usageCounts: {
    leads: number;
    reports: number;
    creatives: number;
    dossiers: number;
  };
  onSaveSubscription: (params: {
    planTier: PlanTierId;
    billingCurrency: CurrencyCode;
    billingCycle: 'mensual' | 'anual';
  }) => Promise<void>;
  busyAction: string | null;
  statusMessage: string | null;
  errorMessage: string | null;
  onSelectOrganization: (orgId: string) => Promise<void>;
  onCreateOrganization: (input: {
    name: string;
    mode: UserProfileMode;
    defaultCurrency: CurrencyCode;
    defaultLanguage: LanguageCode;
    brandsCount: number;
    branchesCount: number;
  }) => Promise<void>;
  onUpdateOrganization: (input: {
    name: string;
    mode: UserProfileMode;
    defaultCurrency: CurrencyCode;
    defaultLanguage: LanguageCode;
    brandsCount: number;
    branchesCount: number;
  }) => Promise<void>;
  onCreateInvitation: (input: {
    email: string;
    role: Exclude<OrgRole, 'owner'>;
    canApproveSpend: boolean;
  }) => Promise<string | null>;
  onRevokeInvitation: (inviteId: string, email: string) => Promise<void>;
  onAcceptInvitationCode: (orgId: string, inviteId: string) => Promise<void>;
  onUpdateMember: (
    member: OrganizationMemberRecord,
    updates: {
      role: Exclude<OrgRole, 'owner'>;
      status: OrgMemberStatus;
      canApproveSpend: boolean;
    },
  ) => Promise<void>;
  pendingInviteFromUrl: { orgId: string; inviteId: string } | null;
  backupSummary?: {
    campaigns: number;
    captures: number;
    rules: number;
    integrations: number;
  };
  onExportBackup: () => Promise<{ fileName: string; totalRecords: number } | null>;
  onRestoreBackup?: (snapshotData: {
    sectorConfigs?: SectorConfigRecord[];
    opportunities?: OpportunityRecord[];
    smartForms?: SmartFormRecord[];
    leads?: OrganizationLeadRecord[];
  }) => Promise<{ restoredCount: number; skippedCount: number } | null>;
}

const ROLE_LABELS: Record<OrgRole, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  editor: 'Editor comercial',
  viewer: 'Lector',
};

const STRATEGY_LABELS: Record<string, string> = {
  configuracion_nueva: 'Configuración nueva GELOB',
  reutilizacion_condicional: 'Reutilización aislada en backend',
  pendiente_verificacion: 'Verificación previa requerida',
};

export const OrganizationSecurityView: React.FC<OrganizationSecurityViewProps> = ({
  user,
  authReady,
  onSignIn,
  onSignOut,
  memberships,
  activeOrg,
  currentMember,
  members,
  invitations,
  auditLogs,
  subscription,
  usageCounts,
  onSaveSubscription,
  busyAction,
  statusMessage,
  errorMessage,
  onSelectOrganization,
  onCreateOrganization,
  onUpdateOrganization,
  onCreateInvitation,
  onRevokeInvitation,
  onAcceptInvitationCode,
  onUpdateMember,
  pendingInviteFromUrl,
  backupSummary,
  onExportBackup,
  onRestoreBackup,
}) => {
  const [billingCycle, setBillingCycle] = useState<'mensual' | 'anual'>(
    subscription?.billingCycle ?? 'mensual',
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgMode, setNewOrgMode] = useState<UserProfileMode>('emprendedor');
  const [newOrgCurrency, setNewOrgCurrency] = useState<CurrencyCode>('USD');
  const [newOrgLanguage, setNewOrgLanguage] = useState<LanguageCode>('es');
  const [newOrgBrands, setNewOrgBrands] = useState(1);
  const [newOrgBranches, setNewOrgBranches] = useState(1);

  const [editOrgName, setEditOrgName] = useState(activeOrg?.name ?? '');
  const [editOrgMode, setEditOrgMode] = useState<UserProfileMode>(
    activeOrg?.mode ?? 'emprendedor',
  );
  const [editOrgCurrency, setEditOrgCurrency] = useState<CurrencyCode>(
    activeOrg?.defaultCurrency ?? 'USD',
  );
  const [editOrgLanguage, setEditOrgLanguage] = useState<LanguageCode>(
    activeOrg?.defaultLanguage ?? 'es',
  );
  const [editOrgBrands, setEditOrgBrands] = useState(activeOrg?.brandsCount ?? 1);
  const [editOrgBranches, setEditOrgBranches] = useState(activeOrg?.branchesCount ?? 1);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<OrgRole, 'owner'>>('editor');
  const [inviteCanApprove, setInviteCanApprove] = useState(false);

  const [joinOrgId, setJoinOrgId] = useState(pendingInviteFromUrl?.orgId ?? '');
  const [joinInviteId, setJoinInviteId] = useState(pendingInviteFromUrl?.inviteId ?? '');
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [backupResult, setBackupResult] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [backupVerification, setBackupVerification] = useState<{
    valid: boolean;
    fileName: string;
    orgName: string;
    exportedAt: string;
    countsText: string;
    error?: string;
    snapshotData?: {
      sectorConfigs?: SectorConfigRecord[];
      opportunities?: OpportunityRecord[];
      smartForms?: SmartFormRecord[];
      leads?: OrganizationLeadRecord[];
    };
  } | null>(null);

  React.useEffect(() => {
    if (activeOrg) {
      setEditOrgName(activeOrg.name);
      setEditOrgMode(activeOrg.mode);
      setEditOrgCurrency(activeOrg.defaultCurrency);
      setEditOrgLanguage(activeOrg.defaultLanguage);
      setEditOrgBrands(activeOrg.brandsCount);
      setEditOrgBranches(activeOrg.branchesCount);
    }
  }, [activeOrg]);

  React.useEffect(() => {
    if (pendingInviteFromUrl) {
      setJoinOrgId(pendingInviteFromUrl.orgId);
      setJoinInviteId(pendingInviteFromUrl.inviteId);
    }
  }, [pendingInviteFromUrl]);

  const isOrgAdmin =
    currentMember?.role === 'owner' || currentMember?.role === 'admin';
  const isSuperAdmin =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === 'gbeliera.fqc@gmail.com';

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newOrgName.trim().length < 2) return;
    await onCreateOrganization({
      name: newOrgName.trim(),
      mode: newOrgMode,
      defaultCurrency: newOrgCurrency,
      defaultLanguage: newOrgLanguage,
      brandsCount: newOrgBrands,
      branchesCount: newOrgBranches,
    });
    setNewOrgName('');
    setShowCreateForm(false);
  };

  const handleUpdateOrgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || editOrgName.trim().length < 2) return;
    await onUpdateOrganization({
      name: editOrgName.trim(),
      mode: editOrgMode,
      defaultCurrency: editOrgCurrency,
      defaultLanguage: editOrgLanguage,
      brandsCount: editOrgBrands,
      branchesCount: editOrgBranches,
    });
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const createdId = await onCreateInvitation({
      email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
      canApproveSpend: inviteCanApprove,
    });
    if (createdId) {
      setInviteEmail('');
      setInviteCanApprove(false);
    }
  };

  const handleCopyInviteLink = async (orgId: string, inviteId: string) => {
    const url = `${window.location.origin}/?org=${encodeURIComponent(orgId)}&invite=${encodeURIComponent(inviteId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInviteId(inviteId);
      window.setTimeout(() => setCopiedInviteId(null), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleRunBackupExport = async () => {
    setBackupResult(null);
    const res = await onExportBackup();
    if (res) {
      setBackupResult(
        `Respaldo descargado (${res.fileName}) con ${res.totalRecords} registros protegidos.`,
      );
    }
  };

  const handleVerifyBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        schema?: string;
        exportedAt?: string;
        organization?: { id?: string; name?: string };
        data?: {
          leads?: OrganizationLeadRecord[];
          campaigns?: unknown[];
          adCreatives?: unknown[];
          franchiseDossiers?: unknown[];
          marketReports?: unknown[];
          sectorConfigs?: SectorConfigRecord[];
          opportunities?: OpportunityRecord[];
          smartForms?: SmartFormRecord[];
          captures?: unknown[];
          automationRules?: unknown[];
          integrations?: unknown[];
        };
      };
      if (parsed.schema !== 'gelob-org-backup-v1' || !parsed.organization?.id || !parsed.data) {
        setBackupVerification({
          valid: false,
          fileName: file.name,
          orgName: '-',
          exportedAt: '-',
          countsText: '',
          error: 'El archivo no coincide con el formato oficial gelob-org-backup-v1.',
        });
        return;
      }
      const d = parsed.data;
      setConfirmRestore(false);
      setBackupVerification({
        valid: true,
        fileName: file.name,
        orgName: parsed.organization.name || parsed.organization.id,
        exportedAt: parsed.exportedAt
          ? new Date(parsed.exportedAt).toLocaleString('es-AR')
          : 'Desconocida',
        countsText: `${d.leads?.length ?? 0} leads · ${d.opportunities?.length ?? 0} oportunidades · ${d.smartForms?.length ?? 0} formularios · ${d.sectorConfigs?.length ?? 0} rubros${d.campaigns?.length ? ` (+${d.campaigns.length} campañas solo referencia)` : ''}`,
        snapshotData: {
          sectorConfigs: Array.isArray(d.sectorConfigs) ? d.sectorConfigs : [],
          opportunities: Array.isArray(d.opportunities) ? d.opportunities : [],
          smartForms: Array.isArray(d.smartForms) ? d.smartForms : [],
          leads: Array.isArray(d.leads) ? d.leads : [],
        },
      });
    } catch {
      setBackupVerification({
        valid: false,
        fileName: file.name,
        orgName: '-',
        exportedAt: '-',
        countsText: '',
        error: 'Archivo JSON inválido o dañado.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fases 2 y 10 activas · Identidad, organizaciones y expansión SaaS
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Organizaciones aisladas, suscripciones SaaS e inventario de APIs
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Autenticación independiente de GELOB, separación estricta entre organizaciones cliente, control de roles y auditoría inmutable.
          </p>
        </div>

        <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 text-left sm:text-right">
          <div>Proyecto: {GELOB_FIREBASE_PROJECT_ID}</div>
          <div>Base: {GELOB_FIRESTORE_DATABASE_ID}</div>
        </div>
      </section>

      {/* Feedback Banner */}
      {(statusMessage || errorMessage) && (
        <div
          role={errorMessage ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm ${
            errorMessage
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {errorMessage ?? statusMessage}
        </div>
      )}

      {/* 1. Authentication & Identity Panel */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Autenticación verificada de GELOB</span>
            </div>

            {!authReady ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Verificando estado de sesión...
              </p>
            ) : user ? (
              <div className="space-y-1">
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {user.displayName || user.email}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span>{user.email}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {user.emailVerified ? 'Correo verificado' : 'Correo sin verificar'}
                  </span>
                  {isSuperAdmin && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-blue-600 dark:text-blue-400">
                        Administrador general GELOB
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
                  UID: {user.uid}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Sesión no iniciada
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
                  Iniciá sesión con Google para crear tu organización aislada, guardar borradores en la nube y gestionar permisos de equipo sin compartir datos con otros clientes ni con BELIRA.
                </p>
              </div>
            )}
          </div>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span>Cerrar sesión</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady || busyAction === 'auth'}
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                <span>
                  {busyAction === 'auth' ? 'Conectando...' : 'Ingresar con Google'}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Organizations & Join Invitation */}
      {user && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Organization Switcher & Creation */}
          <div className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Tus organizaciones
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cada organización mantiene aislamiento estricto de datos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva</span>
              </button>
            </div>

            {memberships.length === 0 ? (
              <div className="py-4 text-sm text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-[#1e2d4a]">
                Todavía no pertenecés a ninguna organización en GELOB. Creá la primera o aceptá una invitación por código.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a] border-t border-slate-200 dark:border-[#1e2d4a]">
                {memberships.map((m) => {
                  const isActive = activeOrg?.id === m.orgId;
                  return (
                    <li key={m.orgId} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectOrganization(m.orgId)}
                        className="text-left min-w-0 flex-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        <div className="flex items-center gap-2">
                          <Building2
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-400'
                            }`}
                          />
                          <span
                            className={`text-sm font-medium truncate ${
                              isActive
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-900 dark:text-slate-100 group-hover:text-blue-600'
                            }`}
                          >
                            {m.orgName}
                          </span>
                        </div>
                        <div className="mt-0.5 pl-6 text-xs text-slate-500 dark:text-slate-400">
                          {ROLE_LABELS[m.role]} ·{' '}
                          {m.mode === 'emprendedor' ? 'Emprendedor' : 'Empresa'}
                        </div>
                      </button>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {isActive ? 'Activa' : 'Cambiar'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {(showCreateForm || memberships.length === 0) && (
              <form
                onSubmit={handleCreateSubmit}
                className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4"
              >
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Crear organización independiente
                </div>
                <div>
                  <label
                    htmlFor="new-org-name"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Nombre del emprendimiento o empresa
                  </label>
                  <input
                    id="new-org-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    placeholder="Ej.: Estudio Norte / Franquicias Sur"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="new-org-mode"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Perfil
                    </label>
                    <select
                      id="new-org-mode"
                      value={newOrgMode}
                      onChange={(e) =>
                        setNewOrgMode(e.target.value as UserProfileMode)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="emprendedor">Emprendedor</option>
                      <option value="empresa">Empresa</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="new-org-currency"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Moneda base
                    </label>
                    <select
                      id="new-org-currency"
                      value={newOrgCurrency}
                      onChange={(e) =>
                        setNewOrgCurrency(e.target.value as CurrencyCode)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                    >
                      <option value="USD">USD</option>
                      <option value="ARS">ARS</option>
                      <option value="EUR">EUR</option>
                      <option value="MXN">MXN</option>
                      <option value="BRL">BRL</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="new-org-lang"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Idioma
                    </label>
                    <select
                      id="new-org-lang"
                      value={newOrgLanguage}
                      onChange={(e) =>
                        setNewOrgLanguage(e.target.value as LanguageCode)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="es">Español</option>
                      <option value="en">Inglés</option>
                      <option value="pt">Portugués</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="new-org-brands"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Marcas
                    </label>
                    <input
                      id="new-org-brands"
                      type="number"
                      min={1}
                      max={500}
                      value={newOrgBrands}
                      onChange={(e) => setNewOrgBrands(Number(e.target.value) || 1)}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-org-branches"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Sucursales
                    </label>
                    <input
                      id="new-org-branches"
                      type="number"
                      min={1}
                      max={2000}
                      value={newOrgBranches}
                      onChange={(e) => setNewOrgBranches(Number(e.target.value) || 1)}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyAction === 'create-org'}
                  className="w-full px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
                >
                  {busyAction === 'create-org'
                    ? 'Creando organización...'
                    : 'Crear organización aislada'}
                </button>
              </form>
            )}

            {/* Join via Invite Code */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-3">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Unirse con código de invitación
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="ID de organización"
                  value={joinOrgId}
                  onChange={(e) => setJoinOrgId(e.target.value)}
                  placeholder="ID organización"
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  aria-label="ID de invitación"
                  value={joinInviteId}
                  onChange={(e) => setJoinInviteId(e.target.value)}
                  placeholder="ID invitación"
                  className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                disabled={
                  !joinOrgId.trim() ||
                  !joinInviteId.trim() ||
                  busyAction === 'accept-invite'
                }
                onClick={() =>
                  onAcceptInvitationCode(joinOrgId.trim(), joinInviteId.trim())
                }
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] transition-colors disabled:opacity-50"
              >
                {busyAction === 'accept-invite'
                  ? 'Validando invitación...'
                  : 'Aceptar invitación'}
              </button>
            </div>
          </div>

          {/* Right: Active Organization Settings & Isolation */}
          <div className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
            {activeOrg ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Organización activa · Aislamiento: {activeOrg.isolationStatus}
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                      {activeOrg.name}
                    </h2>
                    <div className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500 mt-0.5">
                      ID: {activeOrg.id}
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Tu rol:{' '}
                    <span className="font-semibold">
                      {currentMember ? ROLE_LABELS[currentMember.role] : 'Miembro'}
                    </span>
                  </div>
                </div>

                <form
                  onSubmit={handleUpdateOrgSubmit}
                  className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="edit-org-name"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Nombre de la organización
                      </label>
                      <input
                        id="edit-org-name"
                        type="text"
                        disabled={!isOrgAdmin}
                        value={editOrgName}
                        onChange={(e) => setEditOrgName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-org-mode"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Modo operativo
                      </label>
                      <select
                        id="edit-org-mode"
                        disabled={!isOrgAdmin}
                        value={editOrgMode}
                        onChange={(e) =>
                          setEditOrgMode(e.target.value as UserProfileMode)
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="emprendedor">Emprendedores</option>
                        <option value="empresa">Empresas</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label
                        htmlFor="edit-org-currency"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Moneda
                      </label>
                      <select
                        id="edit-org-currency"
                        disabled={!isOrgAdmin}
                        value={editOrgCurrency}
                        onChange={(e) =>
                          setEditOrgCurrency(e.target.value as CurrencyCode)
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="USD">USD</option>
                        <option value="ARS">ARS</option>
                        <option value="EUR">EUR</option>
                        <option value="MXN">MXN</option>
                        <option value="BRL">BRL</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-org-lang"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Idioma
                      </label>
                      <select
                        id="edit-org-lang"
                        disabled={!isOrgAdmin}
                        value={editOrgLanguage}
                        onChange={(e) =>
                          setEditOrgLanguage(e.target.value as LanguageCode)
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="es">Español</option>
                        <option value="en">English</option>
                        <option value="pt">Português</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="edit-org-brands"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Marcas
                      </label>
                      <input
                        id="edit-org-brands"
                        type="number"
                        min={1}
                        max={500}
                        disabled={!isOrgAdmin}
                        value={editOrgBrands}
                        onChange={(e) =>
                          setEditOrgBrands(Number(e.target.value) || 1)
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-org-branches"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Sucursales
                      </label>
                      <input
                        id="edit-org-branches"
                        type="number"
                        min={1}
                        max={2000}
                        disabled={!isOrgAdmin}
                        value={editOrgBranches}
                        onChange={(e) =>
                          setEditOrgBranches(Number(e.target.value) || 1)
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {isOrgAdmin ? (
                    <button
                      type="submit"
                      disabled={busyAction === 'update-org'}
                      className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                      {busyAction === 'update-org'
                        ? 'Guardando...'
                        : 'Guardar configuración'}
                    </button>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Solo propietarios o administradores pueden modificar la configuración general de la organización.
                    </p>
                  )}
                </form>
              </>
            ) : (
              <div className="py-8 text-sm text-slate-500 dark:text-slate-400">
                Seleccioná o creá una organización para administrar sus datos, equipo y auditoría.
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. Team Members, RBAC & Invitations */}
      {user && activeOrg && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Equipo, roles y autorización de gastos
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Control granular por organización · Ningún miembro sin permiso puede publicar o aprobar presupuestos
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {members.length} miembro{members.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Usuario</th>
                  <th className="py-2.5 px-4">Rol</th>
                  <th className="py-2.5 px-4">Aprobar gasto</th>
                  <th className="py-2.5 px-6 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-sm">
                {members.map((member) => {
                  const canEditTarget = isOrgAdmin && member.role !== 'owner';
                  return (
                    <tr key={member.uid}>
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {member.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {member.email}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {canEditTarget ? (
                          <select
                            aria-label={`Rol de ${member.email}`}
                            value={member.role}
                            disabled={busyAction === `member-${member.uid}`}
                            onChange={(e) =>
                              onUpdateMember(member, {
                                role: e.target.value as Exclude<OrgRole, 'owner'>,
                                status: member.status,
                                canApproveSpend: member.canApproveSpend,
                              })
                            }
                            className="rounded-md border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                          >
                            <option value="admin">Administrador</option>
                            <option value="editor">Editor comercial</option>
                            <option value="viewer">Lector</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {ROLE_LABELS[member.role]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {canEditTarget ? (
                          <button
                            type="button"
                            disabled={busyAction === `member-${member.uid}`}
                            onClick={() =>
                              onUpdateMember(member, {
                                role: member.role as Exclude<OrgRole, 'owner'>,
                                status: member.status,
                                canApproveSpend: !member.canApproveSpend,
                              })
                            }
                            className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                          >
                            {member.canApproveSpend ? 'Autorizado (cambiar)' : 'No autorizado (activar)'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600 dark:text-slate-400">
                            {member.canApproveSpend ? 'Autorizado' : 'No autorizado'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        {canEditTarget ? (
                          <button
                            type="button"
                            disabled={busyAction === `member-${member.uid}`}
                            onClick={() =>
                              onUpdateMember(member, {
                                role: member.role as Exclude<OrgRole, 'owner'>,
                                status:
                                  member.status === 'active' ? 'suspended' : 'active',
                                canApproveSpend: member.canApproveSpend,
                              })
                            }
                            className={`text-xs font-medium ${
                              member.status === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {member.status === 'active' ? 'Activo' : 'Suspendido'}
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            {member.status === 'active' ? 'Activo' : 'Suspendido'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {isOrgAdmin && (
            <div className="p-6 border-t border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 dark:bg-[#0e1629]/50 space-y-5">
              <form
                onSubmit={handleInviteSubmit}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-5">
                  <label
                    htmlFor="invite-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Invitar integrante por correo de Google
                  </label>
                  <input
                    id="invite-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="usuario@empresa.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="md:col-span-3">
                  <label
                    htmlFor="invite-role"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Rol asignado
                  </label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as Exclude<OrgRole, 'owner'>)
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="admin">Administrador</option>
                    <option value="editor">Editor comercial</option>
                    <option value="viewer">Lector</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-2 py-2">
                  <input
                    id="invite-spend"
                    type="checkbox"
                    checked={inviteCanApprove}
                    onChange={(e) => setInviteCanApprove(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <label
                    htmlFor="invite-spend"
                    className="text-xs text-slate-700 dark:text-slate-300"
                  >
                    Aprobar gasto
                  </label>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={busyAction === 'create-invite'}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Invitar</span>
                  </button>
                </div>
              </form>

              {invitations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Invitaciones registradas
                  </div>
                  <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a] border-y border-slate-200 dark:border-[#1e2d4a]">
                    {invitations.map((inv) => (
                      <li
                        key={inv.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {inv.email}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {' '}
                            · {ROLE_LABELS[inv.role]} ·{' '}
                            {inv.status === 'pending'
                              ? 'Pendiente'
                              : inv.status === 'accepted'
                                ? 'Aceptada'
                                : 'Revocada'}
                          </span>
                          <div className="font-mono-tabular text-[11px] text-slate-400 dark:text-slate-500">
                            Org: {inv.orgId} · Invitación: {inv.id}
                          </div>
                        </div>

                        {inv.status === 'pending' && (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyInviteLink(inv.orgId, inv.id)}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium"
                            >
                              {copiedInviteId === inv.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Enlace copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copiar enlace</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRevokeInvitation(inv.id, inv.email)}
                              className="text-red-600 hover:text-red-700 dark:text-red-400 font-medium"
                            >
                              Revocar
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. Immutable Audit Trail */}
      {user && activeOrg && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Auditoría de seguridad y gobernanza
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Registro inmutable (solo lectura) de creación de organizaciones, permisos, invitaciones y borradores
              </p>
            </div>
            <Shield className="h-4 w-4 text-slate-400 shrink-0" />
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No hay eventos registrados aún en esta organización.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-6">Acción</th>
                    <th className="py-2.5 px-4">Actor</th>
                    <th className="py-2.5 px-4">Detalle</th>
                    <th className="py-2.5 px-6 text-right">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-xs">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-6 font-mono-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {log.actorEmail}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {log.summary}
                      </td>
                      <td className="py-2.5 px-6 text-right font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {log.createdAt
                          ? new Date(log.createdAt).toLocaleString('es-AR')
                          : 'Reciente'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Phase 10: SaaS Plans, Usage Metering & Multi-Currency */}
      {user && activeOrg && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Suscripción SaaS, consumo y multi-moneda (Fase 10)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Moneda activa: {activeOrg.defaultCurrency} · Idioma: {activeOrg.defaultLanguage.toUpperCase()} · Descuento 15% en facturación anual
              </p>
            </div>

            <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]">
              <button
                type="button"
                onClick={() => setBillingCycle('mensual')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  billingCycle === 'mensual'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('anual')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  billingCycle === 'anual'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Anual (-15%)
              </button>
            </div>
          </div>

          {(() => {
            const activePlanId =
              subscription?.planTier ??
              (activeOrg.mode === 'empresa' ? 'pyme_crecimiento' : 'emprendedor_inicial');
            const activeTier =
              SAAS_PLAN_TIERS.find((p) => p.id === activePlanId) ?? SAAS_PLAN_TIERS[0];
            const rate = CURRENCY_USD_RATES[activeOrg.defaultCurrency] ?? 1;

            return (
              <div className="p-6 space-y-6">
                {/* Real Usage Metering */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-6 border-b border-slate-200 dark:border-[#1e2d4a]">
                  <div>
                    <div className="text-xs text-slate-500">Leads privados</div>
                    <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {usageCounts.leads} / {activeTier.limits.privateLeads.toLocaleString('es-AR')}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Informes de mercado</div>
                    <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {usageCounts.reports} / {activeTier.limits.researchReports}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Análisis IA (piezas + dossiers)</div>
                    <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {usageCounts.creatives + usageCounts.dossiers} /{' '}
                      {activeTier.limits.aiAnalysesPerMonth}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Miembros de equipo</div>
                    <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {members.length} / {activeTier.limits.members}
                    </div>
                  </div>
                </div>

                {/* Tier Selection Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {SAAS_PLAN_TIERS.map((tier) => {
                    const isCurrent = activePlanId === tier.id;
                    const monthlyConverted = Math.round(
                      tier.monthlyUsd * rate * (billingCycle === 'anual' ? 0.85 : 1),
                    );
                    return (
                      <div
                        key={tier.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                          isCurrent
                            ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                            : 'border-slate-200 dark:border-[#1e2d4a]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tier.name}
                          </div>
                          <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-slate-50">
                            {activeOrg.defaultCurrency}{' '}
                            {monthlyConverted.toLocaleString('es-AR')}
                            <span className="text-xs font-normal text-slate-500"> / mes</span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {tier.targetAudience}
                          </p>
                          <ul className="pt-2 space-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            <li>• Hasta {tier.limits.privateLeads.toLocaleString('es-AR')} leads</li>
                            <li>• {tier.limits.aiAnalysesPerMonth} análisis IA / mes</li>
                            <li>
                              • {tier.limits.brands} marcas · {tier.limits.branches} sucursales
                            </li>
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={!isOrgAdmin || isCurrent || busyAction === 'subscription'}
                          onClick={() =>
                            onSaveSubscription({
                              planTier: tier.id,
                              billingCurrency: activeOrg.defaultCurrency,
                              billingCycle,
                            })
                          }
                          className={`w-full py-1.5 px-3 rounded-lg text-xs font-medium transition-colors ${
                            isCurrent
                              ? 'bg-emerald-600 text-white cursor-default'
                              : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50'
                          }`}
                        >
                          {isCurrent ? 'Plan activo' : 'Seleccionar plan'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* 4B. Copia de Seguridad y Recuperación (§1 y §25) */}
      {user && activeOrg && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Copia de seguridad y recuperación de datos
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Exportá una instantánea JSON íntegra de la organización antes de cambios críticos y verificá la integridad de respaldos previos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction === 'export-backup'}
                onClick={handleRunBackupExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'export-backup' ? 'Generando...' : 'Exportar respaldo JSON'}
                </span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] transition-colors cursor-pointer whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>Verificar archivo respaldo</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleVerifyBackupFile}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Leads + Dossiers</div>
              <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {usageCounts.leads} / {usageCounts.dossiers}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Campañas + Piezas</div>
              <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {backupSummary?.campaigns ?? 0} / {usageCounts.creatives}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Captaciones + Reglas</div>
              <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {backupSummary?.captures ?? 0} / {backupSummary?.rules ?? 0}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Integraciones + Auditoría</div>
              <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {backupSummary?.integrations ?? 0} / {auditLogs.length}
              </div>
            </div>
          </div>

          {backupResult && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
              {backupResult}
            </div>
          )}

          {backupVerification && (
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs space-y-1 ${
                backupVerification.valid
                  ? 'border-blue-200 dark:border-blue-800/60 bg-blue-50/60 dark:bg-blue-950/30 text-slate-800 dark:text-slate-200'
                  : 'border-red-300 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              <div className="font-semibold">
                {backupVerification.valid
                  ? `Respaldo íntegro verificado: ${backupVerification.fileName}`
                  : `Error de verificación: ${backupVerification.fileName}`}
              </div>
              {backupVerification.valid ? (
                <>
                  <div>
                    Organización: {backupVerification.orgName} · Exportado: {backupVerification.exportedAt}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                    Contenido: {backupVerification.countsText}
                  </div>
                  {onRestoreBackup && isOrgAdmin && backupVerification.snapshotData && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      {!confirmRestore ? (
                        <button
                          type="button"
                          onClick={() => setConfirmRestore(true)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#0e1629] text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                        >
                          Restaurar registros faltantes sin sobrescribir
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyAction === 'restore-backup'}
                            onClick={async () => {
                              if (!backupVerification.snapshotData) return;
                              const res = await onRestoreBackup(backupVerification.snapshotData);
                              if (res) {
                                setBackupResult(
                                  `Restauración controlada completada: ${res.restoredCount} registro(s) recuperado(s), ${res.skippedCount} existente(s) preservado(s).`,
                                );
                                setConfirmRestore(false);
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                          >
                            {busyAction === 'restore-backup'
                              ? 'Restaurando...'
                              : 'Confirmar restauración controlada'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestore(false)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900"
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div>{backupVerification.error}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. API Inventory & BELIRA Isolation */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a]">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
            Inventario oficial de APIs e independencia de BELIRA
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Administración principal: gbeliera.fqc@gmail.com · Ninguna integración de GELOB comparte base de datos, tokens ni permisos con BELIRA
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Servicio</th>
                <th className="py-2.5 px-4">Estrategia</th>
                <th className="py-2.5 px-4">Aislamiento BELIRA</th>
                <th className="py-2.5 px-6">Cuotas, permisos y estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-xs">
              {API_INTEGRATION_INVENTORY.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-6 align-top">
                    <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                      {item.service}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.category}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                    {STRATEGY_LABELS[item.strategy]}
                  </td>
                  <td className="py-3 px-4 align-top text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.beliraIsolationRule}
                  </td>
                  <td className="py-3 px-6 align-top text-slate-600 dark:text-slate-400 space-y-1 leading-relaxed">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {item.currentPhaseState}
                    </div>
                    <div>{item.quotaAndCostNote}</div>
                    <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                      Alcance: {item.requiredScopesOrAuth}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

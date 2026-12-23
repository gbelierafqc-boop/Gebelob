import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertTriangle, Database, Download, Lock, Plus, Search } from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  CommercialGoalDraft,
  LeadCapitalState,
  LeadOriginChannel,
  MarketReportRecord,
  NavigationSectionId,
  OrganizationLeadRecord,
  OrganizationRecord,
  SectorConfigRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  CAPITAL_STATE_LABELS,
  findDuplicateLead,
  LEAD_CATEGORY_LABELS,
  parseNumericValue,
  sanitizeCsvCell,
  scoreLeadCompatibility,
} from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface SmartDatabaseViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  marketReports: MarketReportRecord[];
  leads: OrganizationLeadRecord[];
  onSaveLead: (params: {
    existingId?: string;
    lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

const CHANNEL_LABELS: Record<LeadOriginChannel, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
  formulario: 'Formulario',
  manual: 'Ingreso manual',
};

const PRIORITY_LABELS: Record<OrganizationLeadRecord['priorityLabel'], string> = {
  prioridad_alta: 'Prioridad alta',
  potencial: 'Potencial',
  requiere_seguimiento: 'Seguimiento',
  no_calificado: 'No calificado',
};

export const SmartDatabaseView: React.FC<SmartDatabaseViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs,
  marketReports,
  leads,
  onSaveLead,
  onNavigateSection,
}) => {
  const [layerTab, setLayerTab] = useState<'capa_b' | 'capa_a'>('capa_b');
  const [searchText, setSearchText] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('todos');
  const [showAddForm, setShowAddForm] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [sectorId, setSectorId] = useState(goalDraft.sectorId || 'inmobiliario');
  const [budgetInput, setBudgetInput] = useState('');
  const [capitalState, setCapitalState] = useState<LeadCapitalState>('liquido_disponible_hoy');
  const [urgency, setUrgency] = useState<OrganizationLeadRecord['urgency']>('30_dias');
  const [originChannel, setOriginChannel] = useState<LeadOriginChannel>('manual');
  const [consentRecorded, setConsentRecorded] = useState(true);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const duplicateMatch = useMemo(() => {
    if (!email.trim() && !phone.trim()) return null;
    return findDuplicateLead(leads, email, phone);
  }, [email, leads, phone]);

  const filteredLeads = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return leads.filter((lead) => {
      if (channelFilter !== 'todos' && lead.originChannel !== channelFilter) return false;
      if (!q) return true;
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.location.toLowerCase().includes(q)
      );
    });
  }, [channelFilter, leads, searchText]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fase 5 · Base de Datos Inteligente"
        moduleTitle="Base Inteligente"
        moduleDescription="Separá la inteligencia general de mercado (Capa A) de la base privada aislada de tu organización (Capa B) con deduplicación, consentimiento y exportación segura."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const handleExportCsv = () => {
    const headers = [
      'Nombre',
      'Correo',
      'Teléfono',
      'Ubicación',
      'Rubro',
      'Presupuesto declarado',
      'Moneda',
      'Puntaje',
      'Prioridad',
      'Etapa',
      'Canal',
      'Consentimiento',
      'Facturación cerrada',
    ];
    const rows = filteredLeads.map((lead) =>
      [
        lead.fullName,
        lead.email,
        lead.phone,
        lead.location,
        lead.sectorId,
        lead.declaredBudget,
        lead.currency,
        lead.score,
        PRIORITY_LABELS[lead.priorityLabel],
        lead.pipelineStage,
        CHANNEL_LABELS[lead.originChannel],
        lead.consentRecorded ? 'Sí' : 'No',
        lead.closedRevenue,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );
    const csvContent = `\uFEFF${headers.map(sanitizeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gelob-leads-${activeOrg.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateOrUpdateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite modificar la base privada.');
      return;
    }
    if (!fullName.trim()) {
      setErrorMsg('Ingresá el nombre completo del contacto.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const declaredBudget = parseNumericValue(budgetInput);
      const scoring = scoreLeadCompatibility({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        declaredBudget,
        capitalState,
        urgency,
        location,
        originChannel,
        verificationStatus: 'declarado',
        consentRecorded,
        goalDraft,
        sectorId,
        sectorConfigs,
      });

      const resolvedStage: OrganizationLeadRecord['pipelineStage'] =
        duplicateMatch?.pipelineStage ||
        (scoring.leadCategory === 'invalido'
          ? 'descartado'
          : scoring.leadCategory === 'pendiente_validacion'
            ? 'pendiente_validacion'
            : scoring.leadCategory === 'no_calificado'
              ? 'no_calificado'
              : 'nuevo');

      await onSaveLead({
        existingId: duplicateMatch?.id,
        lead: {
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          sectorId,
          location: location.trim(),
          declaredBudget,
          currency: activeOrg.defaultCurrency,
          urgency,
          originChannel,
          campaignId: duplicateMatch?.campaignId || '',
          consentRecorded,
          verificationStatus: 'declarado',
          pipelineStage: resolvedStage,
          closedRevenue: duplicateMatch?.closedRevenue || 0,
          score: scoring.score,
          priorityLabel: scoring.priorityLabel,
          scoreBreakdown: scoring.scoreBreakdown,
          notes: notes.trim(),
          linkedOpportunityId: duplicateMatch?.linkedOpportunityId || '',
          capitalState,
          leadCategory: scoring.leadCategory,
          meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
          disqualificationReason: scoring.disqualificationReason,
          missingData: scoring.missingData,
          confidenceLevel: scoring.confidenceLevel,
          evaluatedAt: scoring.evaluatedAt,
          ...(duplicateMatch?.interestNotes ? { interestNotes: duplicateMatch.interestNotes } : {}),
          ...(duplicateMatch?.assignedToEmail
            ? { assignedToEmail: duplicateMatch.assignedToEmail }
            : {}),
          ...(duplicateMatch?.nextAction ? { nextAction: duplicateMatch.nextAction } : {}),
          ...(duplicateMatch?.nextActionDate
            ? { nextActionDate: duplicateMatch.nextActionDate }
            : {}),
          ...(duplicateMatch?.tags ? { tags: duplicateMatch.tags } : {}),
          ...(duplicateMatch?.communications
            ? { communications: duplicateMatch.communications }
            : {}),
        },
      });

      setStatusMsg(
        duplicateMatch
          ? `Registro existente actualizado sin duplicar (${fullName.trim()} · ${LEAD_CATEGORY_LABELS[scoring.leadCategory]} · ${scoring.score}/100).`
          : `Lead guardado en Capa B aislada (${fullName.trim()} · ${LEAD_CATEGORY_LABELS[scoring.leadCategory]} · ${scoring.score}/100).`,
      );
      setFullName('');
      setEmail('');
      setPhone('');
      setLocation('');
      setBudgetInput('');
      setNotes('');
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const staleCount = leads.filter((l) => {
    const raw = l.updatedAt || l.createdAt;
    if (!raw) return false;
    const ageMs = Date.now() - new Date(raw).getTime();
    return ageMs > 90 * 24 * 60 * 60 * 1000;
  }).length;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fase 5 · Arquitectura dual Capa A / Capa B
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor' ? 'Mis Contactos e Inteligencia' : 'Base de Datos Inteligente'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Aislamiento estricto: la base privada de {activeOrg.name} (Capa B) jamás se mezcla con otras empresas ni con la inteligencia general de mercado (Capa A).
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Seleccionar capa de datos"
          className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={layerTab === 'capa_b'}
            onClick={() => setLayerTab('capa_b')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              layerTab === 'capa_b'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Capa B · Base privada ({leads.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layerTab === 'capa_a'}
            onClick={() => setLayerTab('capa_a')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              layerTab === 'capa_a'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Capa A · Mercado ({marketReports.length})
          </button>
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

      {layerTab === 'capa_a' ? (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Capa A · Inteligencia general de mercado (fuentes públicas autorizadas)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Referencias comerciales sin datos personales privados
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('investigacion-mercado')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              Nueva investigación
            </button>
          </div>

          {marketReports.length === 0 ? (
            <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
              No hay informes de mercado registrados todavía. Ejecutá una consulta en Investigación de Mercado para nutrir Capa A.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {marketReports.map((rep) => (
                <div key={rep.id} className="p-6 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {rep.sectorName} · {rep.locationScope}
                    </div>
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {rep.sources.length} fuentes · Ref. {rep.priceReference}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{rep.summary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-6">
          {/* Controls */}
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar por nombre, correo, teléfono o zona..."
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                aria-label="Filtrar por canal"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="todos">Todos los canales</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="formulario">Formulario</option>
                <option value="manual">Ingreso manual</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {staleCount > 0 && (
                <span className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{staleCount} registros &gt; 90 días</span>
                </span>
              )}

              <button
                type="button"
                disabled={filteredLeads.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar CSV</span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Registrar contacto</span>
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreateOrUpdateLead}
              className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Alta en base privada (con deduplicación y puntaje automático 0–100)
                </h2>
                {duplicateMatch && (
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    Coincidencia detectada con "{duplicateMatch.fullName}": se actualizará sin duplicar
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej.: Martín Pereyra"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contacto@ejemplo.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+54 9 11..."
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ubicación
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ej.: Rosario, Santa Fe"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Presupuesto / capital ({activeOrg.defaultCurrency})
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="85000"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Plazo de compra
                  </label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as OrganizationLeadRecord['urgency'])}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="inmediata">Inmediata</option>
                    <option value="30_dias">Dentro de 30 días</option>
                    <option value="90_dias">Dentro de 90 días</option>
                    <option value="explorando">Solo explorando</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rubro / origen
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Rubro del contacto"
                      value={sectorId}
                      onChange={(e) => setSectorId(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {sectorConfigs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                      {INITIAL_INDUSTRY_SECTORS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Canal de origen"
                      value={originChannel}
                      onChange={(e) => setOriginChannel(e.target.value as LeadOriginChannel)}
                      className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="manual">Manual</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="instagram">Instagram</option>
                      <option value="facebook">Facebook</option>
                      <option value="formulario">Formulario</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="smartdb-capital-state"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Estado del capital:
                    </label>
                    <select
                      id="smartdb-capital-state"
                      value={capitalState}
                      onChange={(e) => setCapitalState(e.target.value as LeadCapitalState)}
                      className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(CAPITAL_STATE_LABELS) as LeadCapitalState[]).map((k) => (
                        <option key={k} value={k}>
                          {CAPITAL_STATE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={consentRecorded}
                      onChange={(e) => setConsentRecorded(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Consentimiento de contacto registrado</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : duplicateMatch ? 'Actualizar sin duplicar' : 'Guardar en Capa B'}
                </button>
              </div>
            </form>
          )}

          {/* Private Database Table */}
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Base privada aislada de {activeOrg.name}</span>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {filteredLeads.length} registro{filteredLeads.length === 1 ? '' : 's'}
              </span>
            </div>

            {filteredLeads.length === 0 ? (
              <div className="p-8 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
                <Database className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  No hay leads cargados que coincidan con el filtro. Registrá contactos manualmente o captalos desde Centro de Captación.
                </span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-6">Contacto</th>
                      <th className="py-2.5 px-4">Ubicación / Origen</th>
                      <th className="py-2.5 px-4">Presupuesto</th>
                      <th className="py-2.5 px-4">Puntaje</th>
                      <th className="py-2.5 px-6 text-right">Consentimiento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-sm">
                    {filteredLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-[#131e36]/40">
                        <td className="py-3 px-6">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {lead.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {lead.email || 'Sin correo'} · {lead.phone || 'Sin teléfono'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          <div>{lead.location || 'Sin plaza'}</div>
                          <div className="text-slate-400">{CHANNEL_LABELS[lead.originChannel]}</div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-800 dark:text-slate-200">
                          {lead.currency} {lead.declaredBudget.toLocaleString('es-AR')}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {lead.score}/100
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {PRIORITY_LABELS[lead.priorityLabel]}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-right text-xs">
                          {lead.consentRecorded ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Verificado
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">Pendiente</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

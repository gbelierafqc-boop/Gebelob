import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { ExternalLink, Globe, Search, Sparkles } from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  CommercialGoalDraft,
  MarketReportRecord,
  NavigationSectionId,
  OrganizationRecord,
  SectorConfigRecord,
  UserProfileMode,
} from '../../types/gelob';
import { OrgAccessGuard } from './OrgAccessGuard';

interface MarketResearchViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  marketReports: MarketReportRecord[];
  onSaveReport: (
    report: Omit<MarketReportRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const MarketResearchView: React.FC<MarketResearchViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs,
  marketReports,
  onSaveReport,
  onNavigateSection,
}) => {
  const sectorOptions = useMemo(() => {
    const base = INITIAL_INDUSTRY_SECTORS.map((s) => ({ id: s.id, name: s.name }));
    const custom = sectorConfigs.map((c) => ({ id: c.id, name: `${c.name} (Personalizado)` }));
    return [...custom, ...base];
  }, [sectorConfigs]);

  const initialSectorName = useMemo(() => {
    const found = sectorOptions.find((s) => s.id === goalDraft.sectorId);
    if (goalDraft.sectorId === 'personalizado' && goalDraft.customSectorName.trim()) {
      return goalDraft.customSectorName.trim();
    }
    return found?.name ?? 'Inmobiliario';
  }, [goalDraft.customSectorName, goalDraft.sectorId, sectorOptions]);

  const [sectorName, setSectorName] = useState(initialSectorName);
  const [offeringName, setOfferingName] = useState(goalDraft.offeringName);
  const [locationScope, setLocationScope] = useState(goalDraft.locationScope || 'Argentina');
  const [priceReference, setPriceReference] = useState(
    goalDraft.useBudgetRange && goalDraft.budgetMin
      ? `${goalDraft.currency} ${goalDraft.budgetMin}–${goalDraft.budgetMax || goalDraft.budgetMin}`
      : goalDraft.estimatedTicket
        ? `${goalDraft.currency} ${goalDraft.estimatedTicket}`
        : '',
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fase 4 · Investigación de Mercado"
        moduleTitle="Investigación de Mercado"
        moduleDescription="Relevá competidores, precios reales, demanda y oportunidades con búsqueda web verificable, separando datos comprobados de estimaciones analíticas."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const activeReport =
    marketReports.find((r) => r.id === selectedReportId) ?? marketReports[0] ?? null;

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector es de solo lectura en esta organización.');
      return;
    }
    if (!sectorName.trim()) {
      setErrorMsg('Indicá el rubro que querés investigar.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/research/market', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sectorName: sectorName.trim(),
          offeringName: offeringName.trim(),
          locationScope: locationScope.trim(),
          priceReference: priceReference.trim(),
          profileMode,
        }),
      });

      const data = (await resp.json()) as {
        report?: Omit<
          MarketReportRecord,
          'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
        >;
        error?: string;
      };

      if (!resp.ok || !data.report) {
        throw new Error(data.error || 'No se pudo completar la investigación de mercado.');
      }

      const savedId = await onSaveReport(data.report);
      if (savedId) {
        setSelectedReportId(savedId);
      }
      setStatusMsg(
        `Informe de mercado guardado en "${activeOrg.name}" con ${data.report.sources.length} fuentes web verificadas.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al ejecutar la investigación de mercado.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fase 4 · Inteligencia competitiva con fuentes verificables
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Mercado, Precios y Oportunidades'
              : 'Investigación e Inteligencia de Mercado'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Relevamiento en fuentes web reales para analizar demanda, competencia, rangos de precio y necesidades insatisfechas, distinguiendo con rigor datos comprobados de estimaciones de IA.
          </p>
        </div>

        <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
          {marketReports.length} informe{marketReports.length === 1 ? '' : 's'} guardado
          {marketReports.length === 1 ? '' : 's'}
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

      {/* Search Form */}
      <form
        onSubmit={handleRunResearch}
        className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="research-sector"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Rubro o sector
            </label>
            <input
              id="research-sector"
              list="gelob-research-sectors"
              value={sectorName}
              onChange={(e) => setSectorName(e.target.value)}
              placeholder="Ej.: Franquicias gastronómicas"
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <datalist id="gelob-research-sectors">
              {sectorOptions.map((opt) => (
                <option key={opt.id} value={opt.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="research-offering"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Producto, servicio o franquicia
            </label>
            <input
              id="research-offering"
              type="text"
              value={offeringName}
              onChange={(e) => setOfferingName(e.target.value)}
              placeholder="Ej.: Cafetería de especialidad"
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="research-location"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Ubicación o plaza
            </label>
            <input
              id="research-location"
              type="text"
              value={locationScope}
              onChange={(e) => setLocationScope(e.target.value)}
              placeholder="Ej.: Córdoba, Buenos Aires, México"
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="research-price"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Precio / rango de referencia
            </label>
            <input
              id="research-price"
              type="text"
              value={priceReference}
              onChange={(e) => setPriceReference(e.target.value)}
              placeholder="Ej.: USD 50.000 - 120.000"
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consultará fuentes web en vivo mediante búsqueda verificada y guardará el resultado en {activeOrg.name}.
          </p>
          <button
            type="submit"
            disabled={!canEdit || loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span>{loading ? 'Investigando mercado...' : 'Investigar con fuentes reales'}</span>
          </button>
        </div>
      </form>

      {/* Main Report + History Layout */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a]">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Historial de informes
            </h2>
          </div>
          {marketReports.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              Todavía no ejecutaste investigaciones en esta organización. Completá el formulario superior para generar el primer informe.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {marketReports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                return (
                  <li key={rep.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedReportId(rep.id)}
                      className={`w-full text-left px-5 py-3.5 transition-colors ${
                        isSelected
                          ? 'bg-slate-100 dark:bg-[#131e36]/70'
                          : 'hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                      }`}
                    >
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {rep.sectorName}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {rep.locationScope} · {rep.sources.length} fuentes web
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {!activeReport ? (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
              Seleccioná o generá una investigación de mercado para visualizar datos comprobados, competidores, oportunidades y fuentes web.
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-[#1e2d4a] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {activeReport.locationScope} · Ref.: {activeReport.priceReference}
                  </span>
                  <span className="font-mono-tabular">
                    {activeReport.createdAt
                      ? new Date(activeReport.createdAt).toLocaleDateString('es-AR')
                      : 'Reciente'}
                  </span>
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  {activeReport.sectorName}
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeReport.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
                <div className="p-6 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <Globe className="h-4 w-4 shrink-0" />
                    <span>Datos comprobados (fuentes web)</span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                    {activeReport.confirmedFacts.map((fact, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {fact}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-6 space-y-3 bg-slate-50/60 dark:bg-[#070d1b]/30">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>Estimaciones analíticas de IA (no son hechos medidos)</span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                    {activeReport.aiEstimates.map((est, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {est}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 border-t border-slate-200 dark:border-[#1e2d4a] divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
                <div className="p-6 space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Competencia detectada y rangos observados
                  </h3>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {activeReport.competitors.map((comp, idx) => (
                      <li key={idx}>• {comp}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-6 space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Oportunidades y necesidades insatisfechas
                  </h3>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {activeReport.opportunities.map((opp, idx) => (
                      <li key={idx}>• {opp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-6 border-t border-slate-200 dark:border-[#1e2d4a] space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Fuentes web verificadas ({activeReport.sources.length})
                </h3>
                {activeReport.sources.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No se adjuntaron enlaces directos en esta consulta.
                  </p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeReport.sources
                      .filter((src) => isSafeHttpUrl(src.uri))
                      .map((src, idx) => (
                        <li key={idx}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e2d4a] text-xs text-blue-600 hover:bg-slate-50 dark:text-blue-400 dark:hover:bg-[#131e36]/50 transition-colors"
                          >
                            <span className="truncate font-medium">{src.title || src.uri}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

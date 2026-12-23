import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowRight, Check, FileText, Layers, Sparkles } from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  NavigationSectionId,
  OrganizationRecord,
  SectorConfigRecord,
  UserProfileMode,
} from '../../types/gelob';
import { OrgAccessGuard } from './OrgAccessGuard';

interface SectorEngineViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  sectorConfigs: SectorConfigRecord[];
  onSaveSectorConfig: (params: {
    existingId?: string;
    sector: Omit<SectorConfigRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

function linesToArray(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export const SectorEngineView: React.FC<SectorEngineViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  sectorConfigs,
  onSaveSectorConfig,
  onNavigateSection,
}) => {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [businessContext, setBusinessContext] = useState('');
  const [useBudgetRange, setUseBudgetRange] = useState(true);
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [axesText, setAxesText] = useState('');
  const [questionsText, setQuestionsText] = useState('');
  const [disqualifiersText, setDisqualifiersText] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fase 4 · Motor Universal de Rubros"
        moduleTitle="Motor de Rubros"
        moduleDescription="Adaptá campos, preguntas progresivas de captación y reglas económicas mínimas/máximas a cualquier actividad comercial."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const handleLoadPreset = (sector: (typeof INITIAL_INDUSTRY_SECTORS)[number]) => {
    setEditingId(undefined);
    setName(sector.name);
    setCategory(sector.category);
    setUseBudgetRange(sector.id === 'franquicias' || sector.id === 'inmobiliario');
    setAxesText(sector.suggestedQualificationAxes.join('\n'));
    setQuestionsText('');
    setDisqualifiersText('');
    setStatusMsg(`Plantilla base "${sector.name}" cargada para personalizar.`);
    setErrorMsg(null);
  };

  const handleEditConfigured = (cfg: SectorConfigRecord) => {
    setEditingId(cfg.id);
    setName(cfg.name);
    setCategory(cfg.category);
    setUseBudgetRange(cfg.useBudgetRange);
    setMinBudget(cfg.minBudget);
    setMaxBudget(cfg.maxBudget);
    setAxesText(cfg.qualificationAxes.join('\n'));
    setQuestionsText(cfg.progressiveQuestions.join('\n'));
    setDisqualifiersText(cfg.disqualifiers.join('\n'));
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const handleResetForm = () => {
    setEditingId(undefined);
    setName('');
    setCategory('');
    setBusinessContext('');
    setUseBudgetRange(true);
    setMinBudget('');
    setMaxBudget('');
    setAxesText('');
    setQuestionsText('');
    setDisqualifiersText('');
  };

  const handleSuggestWithAi = async () => {
    if (!name.trim()) {
      setErrorMsg('Escribí primero el nombre del rubro para generar criterios con IA.');
      return;
    }
    setSuggesting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/sectors/configure', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sectorName: name.trim(),
          businessContext: businessContext.trim(),
        }),
      });
      const data = (await resp.json()) as {
        config?: {
          category: string;
          qualificationAxes: string[];
          progressiveQuestions: string[];
          disqualifiers: string[];
        };
        error?: string;
      };
      if (!resp.ok || !data.config) {
        throw new Error(data.error || 'No se pudieron sugerir criterios para el rubro.');
      }
      setCategory(data.config.category || category);
      setAxesText(data.config.qualificationAxes.join('\n'));
      setQuestionsText(data.config.progressiveQuestions.join('\n'));
      setDisqualifiersText(data.config.disqualifiers.join('\n'));
      setStatusMsg('Criterios y preguntas sugeridos por IA. Revisalos antes de guardar.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al configurar rubro con IA.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite guardar configuraciones de rubros.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Indicá el nombre del rubro.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveSectorConfig({
        existingId: editingId,
        sector: {
          name: name.trim(),
          category: category.trim() || 'Rubro personalizado',
          qualificationAxes: linesToArray(axesText),
          progressiveQuestions: linesToArray(questionsText),
          useBudgetRange,
          minBudget: minBudget.trim(),
          maxBudget: maxBudget.trim(),
          disqualifiers: linesToArray(disqualifiersText),
        },
      });
      setStatusMsg(`Rubro "${name.trim()}" guardado en ${activeOrg.name}.`);
      handleResetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el rubro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fase 4 · Motor Universal de Rubros
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor' ? 'Configuración de Mi Rubro' : 'Motor Universal de Rubros'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Definí rangos económicos mínimos/máximos, preguntas progresivas y señales de descarte específicas para cada actividad comercial.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection('estudio-publicitario')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>Cargar dossier de franquicia</span>
          <ArrowRight className="h-4 w-4" />
        </button>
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

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              {editingId ? 'Editar rubro configurado' : 'Crear o adaptar rubro comercial'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={handleResetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Nuevo rubro
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sector-name-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Nombre del rubro
              </label>
              <input
                id="sector-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej.: Franquicia Café de Especialidad"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="sector-category-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Categoría operativa
              </label>
              <input
                id="sector-category-input"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ej.: Gastronomía y licencias"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sector-context-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Contexto del modelo de venta (opcional, ayuda a sugerir preguntas filtro)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="sector-context-input"
                type="text"
                value={businessContext}
                onChange={(e) => setBusinessContext(e.target.value)}
                placeholder="Ej.: Venta de lotes con financiación en cuotas o apertura de locales"
                className="flex-1 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={suggesting || !canEdit}
                onClick={handleSuggestWithAi}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-600/30 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50 whitespace-nowrap disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{suggesting ? 'Generando...' : 'Sugerir criterios con IA'}</span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={useBudgetRange}
                onChange={(e) => setUseBudgetRange(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>Evaluar capacidad económica con rango mínimo y máximo</span>
            </label>

            {useBudgetRange && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sector-min-budget"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Valor mínimo ({activeOrg.defaultCurrency})
                  </label>
                  <input
                    id="sector-min-budget"
                    type="text"
                    value={minBudget}
                    onChange={(e) => setMinBudget(e.target.value)}
                    placeholder="40000"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sector-max-budget"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Valor máximo ({activeOrg.defaultCurrency})
                  </label>
                  <input
                    id="sector-max-budget"
                    type="text"
                    value={maxBudget}
                    onChange={(e) => setMaxBudget(e.target.value)}
                    placeholder="110000"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sector-axes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Ejes de calificación (uno por línea)
              </label>
              <textarea
                id="sector-axes"
                rows={4}
                value={axesText}
                onChange={(e) => setAxesText(e.target.value)}
                placeholder={'Capital líquido disponible\nPlaza o localidad\nPlazo de apertura'}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="sector-disqualifiers"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Señales de descarte (una por línea)
              </label>
              <textarea
                id="sector-disqualifiers"
                rows={4}
                value={disqualifiersText}
                onChange={(e) => setDisqualifiersText(e.target.value)}
                placeholder={'Sin capital mínimo ni aval\nSolo busca empleo en relación de dependencia'}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sector-questions"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Preguntas progresivas para formularios y captación (una por línea)
            </label>
            <textarea
              id="sector-questions"
              rows={3}
              value={questionsText}
              onChange={(e) => setQuestionsText(e.target.value)}
              placeholder={'¿Con qué rango de capital líquido contás?\n¿En qué ciudad proyectás operar?'}
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={!canEdit || saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{saving ? 'Guardando...' : 'Guardar rubro en organización'}</span>
          </button>
        </form>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Rubros configurados en {activeOrg.name}
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                {sectorConfigs.length}
              </span>
            </div>
            {sectorConfigs.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Aún no guardaste rubros personalizados. Usá la IA o elegí un rubro base para adaptarlo.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                {sectorConfigs.map((cfg) => (
                  <li
                    key={cfg.id}
                    className="p-4 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#131e36]/40"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {cfg.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {cfg.category} · {cfg.progressiveQuestions.length} preguntas
                      </div>
                      {cfg.useBudgetRange && (cfg.minBudget || cfg.maxBudget) && (
                        <div className="text-xs font-mono-tabular text-blue-600 dark:text-blue-400">
                          Rango: {cfg.minBudget || '0'} – {cfg.maxBudget || 'Sin límite'}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEditConfigured(cfg)}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 shrink-0"
                    >
                      Editar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-50">
                Catálogo inicial de 18 rubros
              </h2>
              <Layers className="h-4 w-4 text-slate-400" />
            </div>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {INITIAL_INDUSTRY_SECTORS.map((sec) => (
                <div
                  key={sec.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {sec.name}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 truncate">
                      {sec.category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadPreset(sec)}
                    className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium whitespace-nowrap shrink-0"
                  >
                    Personalizar
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

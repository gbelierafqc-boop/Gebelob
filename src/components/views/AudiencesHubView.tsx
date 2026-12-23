import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowRight, Database, Layers, UserCheck } from 'lucide-react';
import {
  CommercialGoalDraft,
  FranchiseDossierRecord,
  MarketReportRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  SectorConfigRecord,
  UserProfileMode,
} from '../../types/gelob';
import { CampaignBlueprint } from '../../utils/campaignBlueprint';
import { LeadQualificationView } from './LeadQualificationView';
import { SmartDatabaseView } from './SmartDatabaseView';

type AudienceTabId = 'segmentos' | 'calificacion' | 'base';

interface AudiencesHubViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  marketReports: MarketReportRecord[];
  opportunities: OpportunityRecord[];
  leads: OrganizationLeadRecord[];
  blueprints: CampaignBlueprint[];
  onSaveLead: (params: {
    existingId?: string;
    lead: Omit<
      OrganizationLeadRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

export const AudiencesHubView: React.FC<AudiencesHubViewProps> = ({
  blueprints,
  ...props
}) => {
  const [tab, setTab] = useState<AudienceTabId>('segmentos');

  return (
    <div className="space-y-0">
      <div className="bg-white dark:bg-[#0e1629] border-b border-slate-200 dark:border-[#1e2d4a]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-0 space-y-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Audiencias
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Segmentos de Meta y Google, calificación económica 0 a 100 y base inteligente sin duplicados.
            </p>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Solapas de audiencias">
            {([
              { id: 'segmentos' as const, label: 'Segmentos de campañas', icon: Layers },
              { id: 'calificacion' as const, label: 'Calificación de leads', icon: UserCheck },
              { id: 'base' as const, label: 'Base inteligente', icon: Database },
            ]).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {tab === 'calificacion' ? (
        <LeadQualificationView
          user={props.user}
          authReady={props.authReady}
          onSignIn={props.onSignIn}
          profileMode={props.profileMode}
          activeOrg={props.activeOrg}
          canEdit={props.canEdit}
          goalDraft={props.goalDraft}
          sectorConfigs={props.sectorConfigs}
          franchiseDossiers={props.franchiseDossiers}
          opportunities={props.opportunities}
          leads={props.leads}
          onSaveLead={props.onSaveLead}
          onNavigateSection={props.onNavigateSection}
        />
      ) : tab === 'base' ? (
        <SmartDatabaseView
          user={props.user}
          authReady={props.authReady}
          onSignIn={props.onSignIn}
          profileMode={props.profileMode}
          activeOrg={props.activeOrg}
          canEdit={props.canEdit}
          goalDraft={props.goalDraft}
          sectorConfigs={props.sectorConfigs}
          marketReports={props.marketReports}
          leads={props.leads}
          onSaveLead={props.onSaveLead}
          onNavigateSection={props.onNavigateSection}
        />
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">Calificados en tu base</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {props.leads.filter((l) => l.score >= 55).length}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                De {props.leads.length} lead(s) registrados · base para públicos similares.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">Leads PREMIUM (≥ 85 pts)</div>
              <div className="font-mono-tabular text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                {props.leads.filter((l) => l.score >= 85).length}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Prioridad comercial inmediata y señal de alta calidad.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">Segmentos en campañas guiadas</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                {blueprints.length}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sincronizados entre Mis campañas, Meta Ads y Google Ads.
              </p>
            </div>
          </div>

          <section className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Audiencias y exclusiones por campaña
            </h2>
            {blueprints.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] p-8 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Creá una campaña en Mis campañas para definir audiencias, exclusiones y señales compartidas.
                </p>
                <button
                  type="button"
                  onClick={() => props.onNavigateSection('mis-campanas')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Ir a Mis campañas</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {blueprints.map((bp) => (
                  <div
                    key={bp.id}
                    className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-3"
                  >
                    <div className="font-display font-semibold text-slate-900 dark:text-white">
                      {bp.title}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">Meta Ads:</span>{' '}
                        {bp.metaAds.locations || 'Sin ubicación'} · {bp.metaAds.ageRange} ·{' '}
                        {bp.metaAds.interestsOrLookalike || 'Pendiente de intereses/similares'}
                      </div>
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">Exclusiones:</span>{' '}
                        {bp.metaAds.exclusions || 'Sin exclusiones'}
                      </div>
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">Google Ads:</span>{' '}
                        {bp.googleAds.locations || 'Sin ubicación'} ·{' '}
                        {bp.googleAds.audienceSignals || 'Pendiente de señales'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

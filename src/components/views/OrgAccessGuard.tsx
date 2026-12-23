import React from 'react';
import { User } from 'firebase/auth';
import { Building2, LogIn, Sparkles } from 'lucide-react';
import { NavigationSectionId, OrganizationRecord } from '../../types/gelob';

interface OrgAccessGuardProps {
  user: User | null;
  authReady: boolean;
  activeOrg: OrganizationRecord | null;
  modulePhaseLabel: string;
  moduleTitle: string;
  moduleDescription: string;
  onSignIn: () => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

export const OrgAccessGuard: React.FC<OrgAccessGuardProps> = ({
  user,
  authReady,
  activeOrg,
  modulePhaseLabel,
  moduleTitle,
  moduleDescription,
  onSignIn,
  onNavigateSection,
}) => {
  if (!authReady) {
    return (
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-600 dark:text-slate-400">
          Verificando sesión de usuario GELOB...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 space-y-5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            {modulePhaseLabel}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Ingresá para usar {moduleTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            {moduleDescription}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <LogIn className="h-4 w-4" />
              <span>Ingresar con Google</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('panel-principal')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors"
            >
              <span>Volver al inicio</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeOrg) {
    return (
      <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 space-y-5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            {modulePhaseLabel} · Aislamiento multi-empresa
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Creá o seleccioná tu organización para continuar
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            GELOB almacena todos los informes, leads, campañas y dossiers de forma aislada por organización en Firestore. Creá tu empresa o emprendimiento en Cuenta y Plan antes de operar en {moduleTitle}.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateSection('organizacion-saas')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Building2 className="h-4 w-4" />
              <span>Ir a Organización y SaaS</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('hacelo-por-mi')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              <span>Abrir Hacélo por mí</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

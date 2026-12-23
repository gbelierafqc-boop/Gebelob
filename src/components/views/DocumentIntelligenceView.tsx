import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileSearch,
  FileText,
  History,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  AdCampaignRecord,
  CurrencyCode,
  DocumentAnalysisRecord,
  DocumentContradictionItem,
  DocumentReviewStatus,
  LeadScoringWeights,
  NavigationSectionId,
  OpportunityRecord,
  OpportunityStatus,
  OpportunityType,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  buildOpportunityDraftFromAnalysis,
  buildSmartFormDraftFromAnalysis,
  computeOpportunityVersionDiff,
  formatAdaptiveScoringSummary,
  mergeHierarchicalTaxonomy,
  normalizeScoringWeights,
} from '../../utils/documentIntelligence';
import { OrgAccessGuard } from './OrgAccessGuard';

interface DocumentIntelligenceViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  sectorConfigs: SectorConfigRecord[];
  opportunities: OpportunityRecord[];
  smartForms: SmartFormRecord[];
  campaigns: AdCampaignRecord[];
  documentAnalyses: DocumentAnalysisRecord[];
  onSaveDocumentAnalysis: (params: {
    existingId?: string;
    analysis: Omit<
      DocumentAnalysisRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }) => Promise<string | null>;
  onSaveOpportunity: (params: {
    existingId?: string;
    opportunity: Omit<
      OpportunityRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onSaveSmartForm: (params: {
    existingId?: string;
    form: Omit<
      SmartFormRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onSaveSectorConfig: (params: {
    existingId?: string;
    sector: Omit<
      SectorConfigRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

interface QueuedLocalFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  textPreview: string;
}

type ReviewTabId = 'taxonomia' | 'economia' | 'ficha' | 'formulario';

const REVIEW_STATUS_LABELS: Record<DocumentReviewStatus, string> = {
  pendiente_revision: 'Pendiente de revisión humana',
  aprobado: 'Revisado y aprobado',
  aplicado: 'Aplicado al catálogo',
};

const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  producto: 'Producto',
  servicio: 'Servicio',
  negocio: 'Negocio / Comercio',
  franquicia: 'Franquicia',
  proyecto: 'Proyecto / Desarrollo',
  inmueble: 'Inmueble / Propiedad',
  otro: 'Otra oportunidad',
};

const MAX_FILES_PER_BATCH = 6;
const MAX_TOTAL_RAW_BYTES = 14 * 1024 * 1024; // keeps base64 safely <= 20MB

function readFileAsBase64AndPreview(file: File): Promise<{ base64Data: string; textPreview: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer el archivo "${file.name}".`));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      const lower = file.name.toLowerCase();
      let textPreview = '';
      if (
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.html')
      ) {
        try {
          textPreview = decodeURIComponent(escape(atob(base64Data))).slice(0, 6000);
        } catch {
          textPreview = '';
        }
      }
      resolve({ base64Data, textPreview });
    };
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseNumberSafe(value: string): number {
  const normalized = value.replace(/[^0-9.]/g, '');
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export const DocumentIntelligenceView: React.FC<DocumentIntelligenceViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  sectorConfigs,
  opportunities,
  smartForms,
  campaigns,
  documentAnalyses,
  onSaveDocumentAnalysis,
  onSaveOpportunity,
  onSaveSmartForm,
  onSaveSectorConfig,
  onNavigateSection,
}) => {
  const [queuedFiles, setQueuedFiles] = useState<QueuedLocalFile[]>([]);
  const [userNotes, setUserNotes] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    activeOrg?.defaultCurrency ?? 'USD',
  );
  const [compareOpportunityId, setCompareOpportunityId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>('');
  const [draft, setDraft] = useState<DocumentAnalysisRecord | null>(null);
  const [activeTab, setActiveTab] = useState<ReviewTabId>('taxonomia');
  const [taxonomyConfirmed, setTaxonomyConfirmed] = useState(false);
  const [allowUnresolvedCritical, setAllowUnresolvedCritical] = useState(false);
  const [publishStatus, setPublishStatus] = useState<OpportunityStatus>('borrador');

  const [savingReview, setSavingReview] = useState(false);
  const [applyingAssets, setApplyingAssets] = useState(false);
  const [savingTaxonomy, setSavingTaxonomy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const taxonomyCatalog = useMemo(
    () => mergeHierarchicalTaxonomy(sectorConfigs),
    [sectorConfigs],
  );

  const activeRecord = useMemo(() => {
    if (draft) return draft;
    if (selectedAnalysisId) {
      return documentAnalyses.find((d) => d.id === selectedAnalysisId) ?? null;
    }
    return documentAnalyses[0] ?? null;
  }, [draft, documentAnalyses, selectedAnalysisId]);

  const activeSectorSubSectors = useMemo(() => {
    if (!activeRecord) return [];
    const found = taxonomyCatalog.find(
      (item) => item.id === activeRecord.taxonomyClassification.sectorId,
    );
    return found?.subSectors ?? [];
  }, [activeRecord, taxonomyCatalog]);

  const unresolvedContradictionsCount = useMemo(() => {
    if (!activeRecord) return 0;
    return activeRecord.contradictionsAndErrors.filter((c) => !c.resolved).length;
  }, [activeRecord]);

  const unresolvedCriticalCount = useMemo(() => {
    if (!activeRecord) return 0;
    return activeRecord.contradictionsAndErrors.filter(
      (c) => !c.resolved && c.severity === 'critica',
    ).length;
  }, [activeRecord]);

  const openAnalysisRecord = (record: DocumentAnalysisRecord) => {
    setSelectedAnalysisId(record.id);
    setDraft(JSON.parse(JSON.stringify(record)) as DocumentAnalysisRecord);
    setTaxonomyConfirmed(!record.taxonomyClassification.requiresConfirmation || record.reviewStatus !== 'pendiente_revision');
    setAllowUnresolvedCritical(false);
    setPublishStatus(record.reviewStatus === 'aplicado' ? 'activa' : 'borrador');
    setFeedback(null);
    setErrorMsg(null);
  };

  const ensureDraftClone = (): DocumentAnalysisRecord | null => {
    if (draft) return draft;
    if (!activeRecord) return null;
    const cloned = JSON.parse(JSON.stringify(activeRecord)) as DocumentAnalysisRecord;
    setDraft(cloned);
    setSelectedAnalysisId(cloned.id);
    return cloned;
  };

  const updateDraft = (updater: (prev: DocumentAnalysisRecord) => DocumentAnalysisRecord) => {
    const base = ensureDraftClone();
    if (!base) return;
    setDraft(updater(base));
  };

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setFeedback(null);
    const incoming = Array.from(fileList);
    if (queuedFiles.length + incoming.length > MAX_FILES_PER_BATCH) {
      setErrorMsg(`Podés analizar hasta ${MAX_FILES_PER_BATCH} archivos por lote.`);
      return;
    }
    const existingBytes = queuedFiles.reduce((acc, f) => acc + f.sizeBytes, 0);
    const incomingBytes = incoming.reduce((acc, f) => acc + f.size, 0);
    if (existingBytes + incomingBytes > MAX_TOTAL_RAW_BYTES) {
      setErrorMsg('El tamaño conjunto supera los 14 MB permitidos por lote.');
      return;
    }

    try {
      const processed: QueuedLocalFile[] = [];
      for (const f of incoming) {
        const { base64Data, textPreview } = await readFileAsBase64AndPreview(f);
        processed.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          fileName: f.name,
          mimeType: f.type || 'application/octet-stream',
          sizeBytes: f.size,
          base64Data,
          textPreview,
        });
      }
      setQueuedFiles((prev) => [...prev, ...processed]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron cargar los archivos.');
    }
  };

  const handleAnalyzeBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeOrg || !canEdit) return;
    if (queuedFiles.length === 0 && !userNotes.trim()) {
      setErrorMsg('Subí al menos un archivo o ingresá notas comerciales para analizar.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const token = await user.getIdToken();
      const matchedOpp = compareOpportunityId
        ? opportunities.find((o) => o.id === compareOpportunityId) ?? null
        : null;

      const resp = await fetch('/api/documents/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          files: queuedFiles.map((f) => ({
            fileName: f.fileName,
            mimeType: f.mimeType,
            base64Data: f.base64Data,
            textPreview: f.textPreview,
          })),
          userNotes: userNotes.trim(),
          defaultCurrency,
          existingTaxonomy: taxonomyCatalog.map((t) => ({
            id: t.id,
            name: t.name,
            subSectors: t.subSectors,
          })),
          existingOpportunity: matchedOpp,
        }),
      });

      const data = (await resp.json()) as {
        analysis?: Omit<
          DocumentAnalysisRecord,
          'id' | 'orgId' | 'createdByUid' | 'versionNumber' | 'parentAnalysisId' | 'linkedOpportunityId' | 'linkedFormId' | 'versionDiff' | 'reviewStatus' | 'createdAt' | 'updatedAt'
        >;
        error?: string;
      };

      if (!resp.ok || !data.analysis) {
        throw new Error(data.error || 'No se pudo completar la lectura inteligente de documentos.');
      }

      const analyzed = data.analysis;

      // Compute version chain preserving historical records
      const normalizedNewTitle = analyzed.title.trim().toLowerCase();
      const relatedVersions = documentAnalyses.filter((prev) => {
        if (matchedOpp && prev.linkedOpportunityId === matchedOpp.id) return true;
        return prev.title.trim().toLowerCase() === normalizedNewTitle;
      });
      const latestPrev = relatedVersions[0] ?? null;
      const nextVersionNumber = relatedVersions.reduce(
        (maxV, item) => Math.max(maxV, item.versionNumber || 1),
        0,
      ) + 1;

      const computedDiff = matchedOpp
        ? computeOpportunityVersionDiff({
            existingOpportunity: matchedOpp,
            economic: analyzed.economicExtraction,
            card: analyzed.commercialCard,
            hasLinkedForms: smartForms.some((sf) => sf.linkedOpportunityId === matchedOpp.id),
            hasLinkedCampaigns: campaigns.some((c) => c.linkedOpportunityId === matchedOpp.id),
          })
        : null;

      const recordToSave: Omit<
        DocumentAnalysisRecord,
        'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
      > = {
        title: analyzed.title,
        versionNumber: nextVersionNumber,
        parentAnalysisId: latestPrev?.id ?? '',
        linkedOpportunityId: matchedOpp?.id ?? '',
        linkedFormId: '',
        analyzedFiles: analyzed.analyzedFiles,
        taxonomyClassification: analyzed.taxonomyClassification,
        economicExtraction: analyzed.economicExtraction,
        commercialCard: analyzed.commercialCard,
        provenance: analyzed.provenance,
        contradictionsAndErrors: analyzed.contradictionsAndErrors,
        smartFormBlueprint: analyzed.smartFormBlueprint,
        adaptiveScoringBlueprint: analyzed.adaptiveScoringBlueprint,
        versionDiff: computedDiff,
        reviewStatus: 'pendiente_revision',
      };

      const savedId = await onSaveDocumentAnalysis({
        analysis: recordToSave,
        auditAction: 'document.analysis_created',
        auditSummary: `Lectura IA v${nextVersionNumber} de "${analyzed.title}" (${analyzed.analyzedFiles.length} archivo(s)) lista para revisión humana.`,
      });

      if (savedId) {
        const localRecord: DocumentAnalysisRecord = {
          ...recordToSave,
          id: savedId,
          orgId: activeOrg.id,
          createdByUid: user.uid,
        };
        openAnalysisRecord(localRecord);
        setQueuedFiles([]);
        setUserNotes('');
        setFeedback(
          `Lectura completa finalizada (v${nextVersionNumber}). Revisá el rubro, las alertas económicas y aprobá antes de publicar.`,
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al analizar la documentación.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveReviewDraft = async () => {
    if (!activeRecord || !canEdit) return;
    setSavingReview(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const nextStatus: DocumentReviewStatus =
        activeRecord.reviewStatus === 'aplicado'
          ? 'aplicado'
          : taxonomyConfirmed && unresolvedCriticalCount === 0
            ? 'aprobado'
            : 'pendiente_revision';

      const payload: Omit<
        DocumentAnalysisRecord,
        'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
      > = {
        title: activeRecord.title,
        versionNumber: activeRecord.versionNumber,
        parentAnalysisId: activeRecord.parentAnalysisId,
        linkedOpportunityId: activeRecord.linkedOpportunityId,
        linkedFormId: activeRecord.linkedFormId,
        analyzedFiles: activeRecord.analyzedFiles,
        taxonomyClassification: activeRecord.taxonomyClassification,
        economicExtraction: activeRecord.economicExtraction,
        commercialCard: activeRecord.commercialCard,
        provenance: activeRecord.provenance,
        contradictionsAndErrors: activeRecord.contradictionsAndErrors,
        smartFormBlueprint: activeRecord.smartFormBlueprint,
        adaptiveScoringBlueprint: {
          ...activeRecord.adaptiveScoringBlueprint,
          weights: normalizeScoringWeights(activeRecord.adaptiveScoringBlueprint.weights),
        },
        versionDiff: activeRecord.versionDiff,
        reviewStatus: nextStatus,
      };

      const savedId = await onSaveDocumentAnalysis({
        existingId: activeRecord.id,
        analysis: payload,
        auditAction: 'document.review_saved',
        auditSummary: `Revisión guardada para "${activeRecord.title}" v${activeRecord.versionNumber}.`,
      });
      if (savedId) {
        setDraft({ ...activeRecord, reviewStatus: nextStatus });
        setFeedback('Revisión guardada en el historial de análisis sin modificar oportunidades activas.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la revisión.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleExtendTaxonomyCatalog = async () => {
    if (!activeRecord || !canEdit) return;
    setSavingTaxonomy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const tax = activeRecord.taxonomyClassification;
      const existingCfg = sectorConfigs.find((sc) => sc.id === tax.sectorId);
      const baseCatalogItem = taxonomyCatalog.find((tc) => tc.id === tax.sectorId);
      const mergedSubs = Array.from(
        new Set([
          ...(baseCatalogItem?.subSectors ?? []),
          ...(existingCfg?.subSectors ?? []),
          tax.subSector.trim(),
        ].filter(Boolean)),
      );

      await onSaveSectorConfig({
        existingId: tax.sectorId || undefined,
        sector: {
          name: existingCfg?.name || baseCatalogItem?.name || tax.sectorName,
          category: existingCfg?.category || baseCatalogItem?.category || 'Clasificación ampliada desde documentos',
          qualificationAxes:
            existingCfg?.qualificationAxes ?? [
              'Capacidad económica compatible',
              'Cumplimiento de requisitos obligatorios',
              'Zona o alcance territorial',
              'Plazo de decisión',
            ],
          progressiveQuestions:
            existingCfg?.progressiveQuestions ?? activeRecord.smartFormBlueprint.questions.slice(0, 6),
          useBudgetRange:
            existingCfg?.useBudgetRange ??
            activeRecord.economicExtraction.totalInvestmentMax >
              activeRecord.economicExtraction.totalInvestmentMin,
          minBudget: String(
            activeRecord.economicExtraction.ownCapitalRequired ||
              activeRecord.economicExtraction.initialInvestment ||
              0,
          ),
          maxBudget: String(activeRecord.economicExtraction.totalInvestmentMax || 0),
          disqualifiers:
            existingCfg?.disqualifiers ??
            activeRecord.commercialCard.mandatoryRequirements.slice(0, 6),
          subSectors: mergedSubs,
        },
      });
      setTaxonomyConfirmed(true);
      setFeedback(
        `Catálogo jerárquico actualizado: "${tax.sectorName}" ahora incluye el subrubro "${tax.subSector || tax.sectorName}".`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo ampliar el catálogo de rubros.',
      );
    } finally {
      setSavingTaxonomy(false);
    }
  };

  const handleApplyAndCreateAssets = async () => {
    if (!activeRecord || !canEdit) return;
    setErrorMsg(null);
    setFeedback(null);

    if (activeRecord.taxonomyClassification.requiresConfirmation && !taxonomyConfirmed) {
      setActiveTab('taxonomia');
      setErrorMsg(
        'Confirmá el rubro y subrubro detectados antes de crear la ficha comercial y el formulario.',
      );
      return;
    }

    if (
      publishStatus === 'activa' &&
      unresolvedCriticalCount > 0 &&
      !allowUnresolvedCritical
    ) {
      setActiveTab('taxonomia');
      setErrorMsg(
        `Hay ${unresolvedCriticalCount} alerta(s) económica(s) crítica(s) sin aclarar. Resolvelas, marcá la casilla de autorización explícita o guardá como Borrador.`,
      );
      return;
    }

    if (
      activeRecord.versionDiff?.requiresApprovalBeforeSync &&
      !activeRecord.versionDiff.approvedForSync
    ) {
      setActiveTab('taxonomia');
      setErrorMsg(
        'Detectamos diferencias respecto a una oportunidad existente. Marcá la casilla de autorización de sincronización antes de sobrescribir activos.',
      );
      return;
    }

    setApplyingAssets(true);
    try {
      const matchedOpp = activeRecord.linkedOpportunityId
        ? opportunities.find((o) => o.id === activeRecord.linkedOpportunityId) ?? null
        : null;

      const normalizedBlueprint = {
        ...activeRecord.adaptiveScoringBlueprint,
        weights: normalizeScoringWeights(activeRecord.adaptiveScoringBlueprint.weights),
      };

      const workingRecord: DocumentAnalysisRecord = {
        ...activeRecord,
        adaptiveScoringBlueprint: normalizedBlueprint,
      };

      const oppPayload = buildOpportunityDraftFromAnalysis({
        analysis: workingRecord,
        status: publishStatus,
        existingOpportunity: matchedOpp,
      });

      const savedOppId = await onSaveOpportunity({
        existingId: matchedOpp?.id,
        opportunity: oppPayload,
      });

      if (!savedOppId) {
        throw new Error('No se pudo guardar la ficha comercial de la oportunidad.');
      }

      const existingLinkedForm = activeRecord.linkedFormId
        ? smartForms.find((f) => f.id === activeRecord.linkedFormId)
        : matchedOpp
          ? smartForms.find((f) => f.linkedOpportunityId === matchedOpp.id)
          : undefined;

      const formPayload = buildSmartFormDraftFromAnalysis({
        analysis: workingRecord,
        linkedOpportunityId: savedOppId,
        active: publishStatus === 'activa',
      });

      const savedFormId = await onSaveSmartForm({
        existingId: existingLinkedForm?.id,
        form: {
          ...formPayload,
          submissionsCount: existingLinkedForm?.submissionsCount ?? 0,
        },
      });

      await onSaveDocumentAnalysis({
        existingId: workingRecord.id,
        analysis: {
          title: workingRecord.title,
          versionNumber: workingRecord.versionNumber,
          parentAnalysisId: workingRecord.parentAnalysisId,
          linkedOpportunityId: savedOppId,
          linkedFormId: savedFormId || '',
          analyzedFiles: workingRecord.analyzedFiles,
          taxonomyClassification: {
            ...workingRecord.taxonomyClassification,
            requiresConfirmation: false,
          },
          economicExtraction: workingRecord.economicExtraction,
          commercialCard: workingRecord.commercialCard,
          provenance: workingRecord.provenance,
          contradictionsAndErrors: workingRecord.contradictionsAndErrors,
          smartFormBlueprint: workingRecord.smartFormBlueprint,
          adaptiveScoringBlueprint: normalizedBlueprint,
          versionDiff: workingRecord.versionDiff,
          reviewStatus: 'aplicado',
        },
        auditAction: 'document.assets_generated',
        auditSummary: `Ficha (${publishStatus}) y formulario inteligente generados desde "${workingRecord.title}" v${workingRecord.versionNumber}.`,
      });

      setDraft({
        ...workingRecord,
        linkedOpportunityId: savedOppId,
        linkedFormId: savedFormId || '',
        reviewStatus: 'aplicado',
      });

      setFeedback(
        publishStatus === 'activa'
          ? 'Oportunidad publicada como ACTIVA junto con su Formulario Inteligente y ponderación de scoring adaptativo.'
          : 'Oportunidad y Formulario Inteligente guardados como BORRADOR listos para su revisión final.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron crear la ficha comercial y el formulario.',
      );
    } finally {
      setApplyingAssets(false);
    }
  };

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Sección 32 · Motor Inteligente de Lectura Documental"
        moduleTitle="Lector Inteligente IA de Archivos y Dossiers"
        moduleDescription="Subí PDFs, Word, Excel, PowerPoint, catálogos o fotografías de documentos. GELOB lee el contenido completo con OCR, detecta rubro y economía con trazabilidad por página, alerta contradicciones y arma tu ficha + formulario inteligente."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Sección 32 · Lectura documental integral, economía y formularios adaptativos
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Subí tus archivos y armá tu publicación sin cargar todo a mano'
              : 'Motor inteligente de lectura documental y extracción comercial'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Analizá múltiples archivos (PDF, Word, Excel, PowerPoint, imágenes con OCR y texto) para extraer precios, inversión, requisitos y contradicciones con validación humana antes de publicar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('oportunidades')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <span>Ver Oportunidades</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('formularios')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] whitespace-nowrap"
          >
            <ClipboardList className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Ver Formularios</span>
          </button>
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
        </div>
      )}

      {/* Top Row: Upload Form + Version History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAnalyzeBatch}
          className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
            <div className="flex items-center gap-2">
              <FileSearch className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                1. Cargar documentación comercial o técnica
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              Máx. {MAX_FILES_PER_BATCH} archivos · 14 MB
            </span>
          </div>

          <label
            htmlFor="gelob-doc-upload"
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors cursor-pointer ${
              canEdit
                ? 'border-slate-300 dark:border-[#273859] hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-[#070d1b]/40'
                : 'border-slate-200 dark:border-[#1e2d4a] opacity-60 cursor-not-allowed'
            }`}
          >
            <UploadCloud className="h-7 w-7 text-blue-600 dark:text-blue-400 mb-2" />
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Seleccioná PDF, Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx) o fotos/imágenes
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Lectura integral de todas las páginas, hojas, diapositivas y OCR en documentos escaneados.
            </span>
            <input
              id="gelob-doc-upload"
              type="file"
              multiple
              disabled={!canEdit || analyzing}
              accept=".pdf,.docx,.xlsx,.xls,.csv,.ods,.pptx,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.html"
              onChange={(e) => {
                void handleFilesAdded(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>

          {queuedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Archivos listos para leer ({queuedFiles.length})
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a] rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/50 dark:bg-[#070d1b]/40">
                {queuedFiles.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {file.fileName}
                      </span>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                        {formatBytes(file.sizeBytes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setQueuedFiles((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      aria-label={`Quitar ${file.fileName}`}
                      className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Moneda de referencia si falta en el archivo
              </label>
              <select
                value={defaultCurrency}
                disabled={!canEdit || analyzing}
                onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="USD">USD — Dólar estadounidense</option>
                <option value="ARS">ARS — Peso argentino</option>
                <option value="EUR">EUR — Euro</option>
                <option value="MXN">MXN — Peso mexicano</option>
                <option value="BRL">BRL — Real brasileño</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Comparar / actualizar oportunidad existente (opcional)
              </label>
              <select
                value={compareOpportunityId}
                disabled={!canEdit || analyzing}
                onChange={(e) => setCompareOpportunityId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="">Nueva oportunidad (análisis inicial)</option>
                {opportunities.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.title} ({opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notas o aclaraciones comerciales adicionales (opcional)
            </label>
            <textarea
              rows={2}
              disabled={!canEdit || analyzing}
              value={userNotes}
              onChange={(e) => setUserNotes(e.target.value)}
              placeholder="Ej.: Lista de precios vigente 2026; el equipamiento de cocina ya está incluido en la inversión inicial..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nada se publica ni sobrescribe automáticamente sin tu revisión previa.
            </p>
            <button
              type="submit"
              disabled={!canEdit || analyzing || (queuedFiles.length === 0 && !userNotes.trim())}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analizando documentación...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Analizar documentación completa</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Version History Panel (§32.10) */}
        <section className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#1e2d4a]">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Historial versionado ({documentAnalyses.length})
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Las versiones previas se conservan
            </span>
          </div>

          {documentAnalyses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Todavía no analizaste archivos en esta organización. Subí un dossier, lista de precios o ficha técnica para comenzar.
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {documentAnalyses.map((item) => {
                const isSelected = activeRecord?.id === item.id;
                const unresolvedCount = item.contradictionsAndErrors.filter((c) => !c.resolved).length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openAnalysisRecord(item)}
                    className={`w-full text-left rounded-lg border p-3.5 transition-colors space-y-1.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/25'
                        : 'border-slate-200 dark:border-[#1e2d4a] hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </span>
                      <span className="text-xs font-mono-tabular font-semibold text-blue-700 dark:text-blue-300 shrink-0">
                        v{item.versionNumber}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span>
                        {item.taxonomyClassification.sectorName}
                        {item.taxonomyClassification.subSector
                          ? ` · ${item.taxonomyClassification.subSector}`
                          : ''}
                      </span>
                      <span
                        className={`font-medium ${
                          item.reviewStatus === 'aplicado'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.reviewStatus === 'aprobado'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {REVIEW_STATUS_LABELS[item.reviewStatus]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {item.analyzedFiles.length} archivo(s) ·{' '}
                        {item.economicExtraction.currency}{' '}
                        {(
                          item.economicExtraction.ownCapitalRequired ||
                          item.economicExtraction.initialInvestment ||
                          item.economicExtraction.acquisitionPrice
                        ).toLocaleString('es-AR')}
                      </span>
                      {unresolvedCount > 0 && (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {unresolvedCount} alerta(s)
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Active Review & Validation Workspace (§32.2 - §32.12) */}
      {activeRecord && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          {/* Review Top Summary Bar */}
          <div className="p-6 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/70 dark:bg-[#070d1b]/40">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-tabular font-semibold text-blue-700 dark:text-blue-300">
                  Versión v{activeRecord.versionNumber}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {REVIEW_STATUS_LABELS[activeRecord.reviewStatus]}
                </span>
                {unresolvedContradictionsCount > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      {unresolvedContradictionsCount} observación(es) por aclarar
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
                {activeRecord.commercialCard.title || activeRecord.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Validá cada dato extraído, resolvé las dudas económicas y confirmá cómo querés generar la oportunidad y su formulario inteligente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={!canEdit || savingReview}
                onClick={handleSaveReviewDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] disabled:opacity-50"
              >
                {savingReview ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                )}
                <span>Guardar revisión</span>
              </button>

              <select
                aria-label="Estado al aplicar"
                disabled={!canEdit || applyingAssets}
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as OpportunityStatus)}
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="borrador">Crear como Borrador</option>
                <option value="activa">Publicar como Activa</option>
              </select>

              <button
                type="button"
                disabled={!canEdit || applyingAssets}
                onClick={handleApplyAndCreateAssets}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white"
              >
                {applyingAssets ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Generando activos...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Aprobar y crear Ficha + Formulario</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="border-b border-slate-200 dark:border-[#1e2d4a] px-6 flex flex-wrap gap-1 bg-white dark:bg-[#0e1629]">
            {[
              {
                id: 'taxonomia' as ReviewTabId,
                label: `1. Rubro, Alertas y Versiones${
                  unresolvedContradictionsCount > 0 ? ` (${unresolvedContradictionsCount})` : ''
                }`,
              },
              {
                id: 'economia' as ReviewTabId,
                label: `2. Economía y Fuentes (${activeRecord.provenance.length})`,
              },
              {
                id: 'ficha' as ReviewTabId,
                label: '3. Ficha Comercial Editable',
              },
              {
                id: 'formulario' as ReviewTabId,
                label: `4. Formulario, Filtros y Scoring (${activeRecord.smartFormBlueprint.questions.length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-6 space-y-8">
            {/* TAB 1: Taxonomy, Contradictions & Version Diff */}
            {activeTab === 'taxonomia' && (
              <div className="space-y-8">
                {/* 32.2 Hierarchical Taxonomy Confirmation */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        Clasificación jerárquica de Rubro y Subrubro (§32.2)
                      </h3>
                    </div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Confianza IA:{' '}
                      <span className="uppercase font-semibold">
                        {activeRecord.taxonomyClassification.confidence}
                      </span>
                    </span>
                  </div>

                  {activeRecord.taxonomyClassification.requiresConfirmation && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                      {activeRecord.taxonomyClassification.confirmationPrompt}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Tipo de oportunidad
                      </label>
                      <select
                        disabled={!canEdit}
                        value={activeRecord.taxonomyClassification.opportunityType}
                        onChange={(e) => {
                          const nextType = e.target.value as OpportunityType;
                          updateDraft((prev) => ({
                            ...prev,
                            taxonomyClassification: {
                              ...prev.taxonomyClassification,
                              opportunityType: nextType,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      >
                        {Object.entries(OPPORTUNITY_TYPE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Rubro principal
                      </label>
                      <select
                        disabled={!canEdit}
                        value={activeRecord.taxonomyClassification.sectorId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const matched = taxonomyCatalog.find((t) => t.id === nextId);
                          updateDraft((prev) => ({
                            ...prev,
                            taxonomyClassification: {
                              ...prev.taxonomyClassification,
                              sectorId: nextId,
                              sectorName: matched?.name || prev.taxonomyClassification.sectorName,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      >
                        {taxonomyCatalog.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                            {item.isCustom ? ' (Personalizado)' : ''}
                          </option>
                        ))}
                        {!taxonomyCatalog.some(
                          (t) => t.id === activeRecord.taxonomyClassification.sectorId,
                        ) && (
                          <option value={activeRecord.taxonomyClassification.sectorId}>
                            {activeRecord.taxonomyClassification.sectorName} (Propuesto)
                          </option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Subrubro específico
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.taxonomyClassification.subSector}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            taxonomyClassification: {
                              ...prev.taxonomyClassification,
                              subSector: val,
                            },
                          }));
                        }}
                        placeholder="Ej.: Cafeterías y especialidad"
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  {(activeRecord.taxonomyClassification.subSectorSuggestions.length > 0 ||
                    activeSectorSubSectors.length > 0) && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Subrubros sugeridos para seleccionar con un clic:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from(
                          new Set([
                            ...activeRecord.taxonomyClassification.subSectorSuggestions,
                            ...activeSectorSubSectors,
                          ]),
                        )
                          .slice(0, 10)
                          .map((sub) => (
                            <button
                              key={sub}
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  taxonomyClassification: {
                                    ...prev.taxonomyClassification,
                                    subSector: sub,
                                  },
                                }))
                              }
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                                activeRecord.taxonomyClassification.subSector === sub
                                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-medium'
                                  : 'border-slate-200 dark:border-[#273859] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131e36]'
                              }`}
                            >
                              {sub}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={taxonomyConfirmed}
                        onChange={(e) => setTaxonomyConfirmed(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>
                        Confirmo que el rubro y subrubro seleccionados son correctos para esta oferta.
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={!canEdit || savingTaxonomy || !activeRecord.taxonomyClassification.subSector.trim()}
                      onClick={handleExtendTaxonomyCatalog}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] hover:bg-slate-100 dark:hover:bg-[#131e36] disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        {savingTaxonomy
                          ? 'Guardando en catálogo...'
                          : 'Ampliar catálogo con este subrubro'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 32.9 Contradictions & Missing Data */}
                <div className="pt-6 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                      Detección de contradicciones y datos faltantes (§32.9)
                    </h3>
                  </div>

                  {activeRecord.economicExtraction.doubleCountWarning && (
                    <div className="rounded-lg border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/25 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
                      <span className="font-semibold">Control anti-duplicación económica: </span>
                      {activeRecord.economicExtraction.doubleCountWarning}
                    </div>
                  )}

                  {activeRecord.economicExtraction.unconfirmedOrMissingEconomics.length > 0 && (
                    <div className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b]/50 p-4 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Datos económicos no confirmados o ausentes en los archivos:
                      </div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400">
                        {activeRecord.economicExtraction.unconfirmedOrMissingEconomics.map(
                          (missing, idx) => (
                            <li key={idx}>{missing}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}

                  {activeRecord.contradictionsAndErrors.length === 0 ? (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300">
                      No se detectaron contradicciones numéricas ni omisiones graves entre los documentos analizados.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeRecord.contradictionsAndErrors.map((item: DocumentContradictionItem) => (
                        <div
                          key={item.id}
                          className={`rounded-lg border p-4 space-y-2.5 text-xs ${
                            item.resolved
                              ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-950/15'
                              : item.severity === 'critica'
                                ? 'border-red-300 dark:border-red-800/70 bg-red-50/40 dark:bg-red-950/20'
                                : 'border-amber-300 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.severity === 'critica' ? 'Alerta crítica' : 'Advertencia'} ·{' '}
                              {item.category.replace(/_/g, ' ')}
                            </span>
                            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.resolved}
                                onChange={(e) => {
                                  const nextChecked = e.target.checked;
                                  updateDraft((prev) => ({
                                    ...prev,
                                    contradictionsAndErrors: prev.contradictionsAndErrors.map((c) =>
                                      c.id === item.id ? { ...c, resolved: nextChecked } : c,
                                    ),
                                  }));
                                }}
                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                              />
                              <span
                                className={
                                  item.resolved
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-700 dark:text-slate-300'
                                }
                              >
                                {item.resolved ? 'Aclarado' : 'Marcar aclarado'}
                              </span>
                            </label>
                          </div>

                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            {item.description}
                          </p>

                          {item.conflictingValues.length > 0 && (
                            <div className="text-slate-600 dark:text-slate-400">
                              <span className="font-medium">Valores detectados: </span>
                              {item.conflictingValues.join(' vs ')}
                            </div>
                          )}

                          <div className="text-slate-700 dark:text-slate-200 font-medium">
                            Pregunta para vos: {item.resolutionQuestion}
                          </div>

                          <input
                            type="text"
                            disabled={!canEdit}
                            value={item.resolutionNote}
                            onChange={(e) => {
                              const note = e.target.value;
                              updateDraft((prev) => ({
                                ...prev,
                                contradictionsAndErrors: prev.contradictionsAndErrors.map((c) =>
                                  c.id === item.id ? { ...c, resolutionNote: note } : c,
                                ),
                              }));
                            }}
                            placeholder="Escribí tu aclaración (ej.: Vale USD 65.000 de la lista 2026)..."
                            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs"
                          />
                        </div>
                      ))}

                      {unresolvedCriticalCount > 0 && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={allowUnresolvedCritical}
                            onChange={(e) => setAllowUnresolvedCritical(e.target.checked)}
                            className="rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                          />
                          <span>
                            Autorizo publicar igualmente asumiendo las {unresolvedCriticalCount} alerta(s) crítica(s) abierta(s).
                          </span>
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* 32.10 Version Comparison & Impact Gate */}
                {activeRecord.versionDiff && (
                  <div className="pt-6 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        Comparativa contra versión vigente e impacto (§32.10)
                      </h3>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {activeRecord.versionDiff.summary}
                    </p>

                    {activeRecord.versionDiff.changesDetected.length > 0 && (
                      <>
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1e2d4a]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-[#070d1b]/60 text-slate-600 dark:text-slate-400">
                              <tr>
                                <th className="px-3 py-2 font-medium">Campo modificado</th>
                                <th className="px-3 py-2 font-medium">Valor vigente</th>
                                <th className="px-3 py-2 font-medium">Valor nuevo documento</th>
                                <th className="px-3 py-2 font-medium">Impacto</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                              {activeRecord.versionDiff.changesDetected.map((chg, idx) => (
                                <tr key={idx}>
                                  <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                    {chg.field}
                                  </td>
                                  <td className="px-3 py-2 font-mono-tabular text-slate-500 dark:text-slate-400">
                                    {chg.previousValue}
                                  </td>
                                  <td className="px-3 py-2 font-mono-tabular font-semibold text-blue-700 dark:text-blue-300">
                                    {chg.newValue}
                                  </td>
                                  <td className="px-3 py-2 uppercase font-semibold text-amber-700 dark:text-amber-400">
                                    {chg.impactLevel}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            Activos impactados:{' '}
                          </span>
                          {activeRecord.versionDiff.affectedAssets.join(' · ')}
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeRecord.versionDiff.approvedForSync}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              updateDraft((prev) => ({
                                ...prev,
                                versionDiff: prev.versionDiff
                                  ? { ...prev.versionDiff, approvedForSync: checked }
                                  : null,
                              }));
                            }}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                          />
                          <span>
                            Autorizo aplicar estos cambios a la oportunidad activa y sincronizar activos vinculados.
                          </span>
                        </label>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Economic Breakdown & Provenance */}
            {activeTab === 'economia' && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        Desglose económico extraído (§32.4)
                      </h3>
                    </div>
                    {activeRecord.economicExtraction.updatedDate && (
                      <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        Vigencia documental: {activeRecord.economicExtraction.updatedDate}
                      </span>
                    )}
                  </div>

                  <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                    <span className="font-semibold">Regla de transparencia financiera: </span>
                    {activeRecord.economicExtraction.nonGuaranteeNotice}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Moneda
                      </label>
                      <select
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.currency}
                        onChange={(e) => {
                          const curr = e.target.value as CurrencyCode;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, currency: curr },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      >
                        <option value="USD">USD</option>
                        <option value="ARS">ARS</option>
                        <option value="EUR">EUR</option>
                        <option value="MXN">MXN</option>
                        <option value="BRL">BRL</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Precio venta / adquisición
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={String(activeRecord.economicExtraction.acquisitionPrice)}
                        onChange={(e) => {
                          const num = parseNumberSafe(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              acquisitionPrice: num,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Inversión inicial
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={String(activeRecord.economicExtraction.initialInvestment)}
                        onChange={(e) => {
                          const num = parseNumberSafe(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              initialInvestment: num,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Capital propio mínimo exigido
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={String(activeRecord.economicExtraction.ownCapitalRequired)}
                        onChange={(e) => {
                          const num = parseNumberSafe(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              ownCapitalRequired: num,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Inversión total mínima
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={String(activeRecord.economicExtraction.totalInvestmentMin)}
                        onChange={(e) => {
                          const num = parseNumberSafe(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              totalInvestmentMin: num,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Inversión total máxima
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={String(activeRecord.economicExtraction.totalInvestmentMax)}
                        onChange={(e) => {
                          const num = parseNumberSafe(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              totalInvestmentMax: num,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Canon / derecho de ingreso
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.entryFeeCanon}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, entryFeeCanon: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Equipamiento / obra
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.equipmentCost}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, equipmentCost: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Capital de trabajo
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.workingCapital}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, workingCapital: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Regalías / canon mensual
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.royalties}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, royalties: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Facturación estimada (no garantizada)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.estimatedRevenue}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              estimatedRevenue: val,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Recupero estimado
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.paybackPeriod}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: { ...prev.economicExtraction, paybackPeriod: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeRecord.economicExtraction.financingAvailable}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updateDraft((prev) => ({
                              ...prev,
                              economicExtraction: {
                                ...prev.economicExtraction,
                                financingAvailable: checked,
                              },
                            }));
                          }}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>Acepta financiación o pago en cuotas</span>
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit || !activeRecord.economicExtraction.financingAvailable}
                        value={activeRecord.economicExtraction.financingConditions}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              financingConditions: val,
                            },
                          }));
                        }}
                        placeholder="Condiciones de financiación (anticipo, cuotas, garantías)..."
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Costos adicionales / puesta en marcha / stock
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.economicExtraction.additionalCosts}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            economicExtraction: {
                              ...prev.economicExtraction,
                              additionalCosts: val,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Provenance Table (§32.1.10) */}
                <div className="pt-6 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                      Trazabilidad: archivo y ubicación exacta de cada dato (§32.1)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Cada cifra y requisito indica en qué documento, página, hoja de cálculo o diapositiva se encontró.
                    </p>
                  </div>

                  {activeRecord.provenance.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No se registraron referencias de origen detalladas en este análisis.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1e2d4a]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#070d1b]/60 text-slate-600 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-medium">Dato / campo</th>
                            <th className="px-3 py-2 font-medium">Valor extraído</th>
                            <th className="px-3 py-2 font-medium">Archivo fuente</th>
                            <th className="px-3 py-2 font-medium">Página / Hoja / Sección</th>
                            <th className="px-3 py-2 font-medium">Estado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                          {activeRecord.provenance.map((p, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                {p.fieldLabel}
                              </td>
                              <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                                {p.extractedValue}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                                {p.sourceFileName}
                              </td>
                              <td className="px-3 py-2 font-mono-tabular text-slate-600 dark:text-slate-400">
                                {p.sectionOrLocation}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={
                                    p.verificationType === 'confirmado_documento'
                                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                      : p.verificationType === 'calculado_compatible'
                                        ? 'text-blue-700 dark:text-blue-400 font-medium'
                                        : 'text-amber-700 dark:text-amber-400 font-medium'
                                  }
                                >
                                  {p.verificationType.replace(/_/g, ' ')}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeRecord.analyzedFiles.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                      {activeRecord.analyzedFiles.map((file, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-3.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {file.fileName}
                            </span>
                            <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                              {file.documentType} · {file.pageOrSlideEstimate} pág/hojas
                              {file.usedOcr ? ' · OCR' : ''}
                            </span>
                          </div>
                          {file.keyFindings.length > 0 && (
                            <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                              {file.keyFindings.slice(0, 4).map((kf, kIdx) => (
                                <li key={kIdx}>{kf}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Editable Commercial Card (§32.3) */}
            {activeTab === 'ficha' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Título de la publicación / oportunidad
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: { ...prev.commercialCard, title: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Marca o empresa
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.brandOrCompany}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: { ...prev.commercialCard, brandOrCompany: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Ubicación / plazas / cobertura
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.locationScope}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: { ...prev.commercialCard, locationScope: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Descripción comercial estructurada
                  </label>
                  <textarea
                    rows={4}
                    disabled={!canEdit}
                    value={activeRecord.commercialCard.description}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateDraft((prev) => ({
                        ...prev,
                        commercialCard: { ...prev.commercialCard, description: val },
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Público objetivo / comprador ideal
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.targetAudience}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: { ...prev.commercialCard, targetAudience: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Condiciones comerciales
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.commercialConditions}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: { ...prev.commercialCard, commercialConditions: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Requisitos obligatorios (uno por línea)
                    </label>
                    <textarea
                      rows={4}
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.mandatoryRequirements.join('\n')}
                      onChange={(e) => {
                        const lines = parseLines(e.target.value);
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: {
                            ...prev.commercialCard,
                            mandatoryRequirements: lines,
                          },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Requisitos negociables (uno por línea)
                    </label>
                    <textarea
                      rows={4}
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.negotiableRequirements.join('\n')}
                      onChange={(e) => {
                        const lines = parseLines(e.target.value);
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: {
                            ...prev.commercialCard,
                            negotiableRequirements: lines,
                          },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Requisitos deseables (uno por línea)
                    </label>
                    <textarea
                      rows={4}
                      disabled={!canEdit}
                      value={activeRecord.commercialCard.desirableRequirements.join('\n')}
                      onChange={(e) => {
                        const lines = parseLines(e.target.value);
                        updateDraft((prev) => ({
                          ...prev,
                          commercialCard: {
                            ...prev.commercialCard,
                            desirableRequirements: lines,
                          },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Smart Form Blueprint + Adaptive Scoring Weights */}
            {activeTab === 'formulario' && (
              <div className="space-y-8">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                      Formulario inteligente y filtros automáticos por valor (§32.5 - §32.6)
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Título del formulario generado
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.smartFormBlueprint.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: { ...prev.smartFormBlueprint, title: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Monto mínimo mostrado al interesado
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeRecord.smartFormBlueprint.minimumInvestmentDisplay}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: {
                              ...prev.smartFormBlueprint,
                              minimumInvestmentDisplay: val,
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRecord.smartFormBlueprint.showMinimumInvestment}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: {
                              ...prev.smartFormBlueprint,
                              showMinimumInvestment: checked,
                            },
                          }));
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>Mostrar monto mínimo antes de responder</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRecord.smartFormBlueprint.requireEmailValidation}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: {
                              ...prev.smartFormBlueprint,
                              requireEmailValidation: checked,
                            },
                          }));
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>Validar correo real anti-spam</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeRecord.smartFormBlueprint.requirePhoneValidation}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: {
                              ...prev.smartFormBlueprint,
                              requirePhoneValidation: checked,
                            },
                          }));
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>Validar WhatsApp / teléfono</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Mensaje introductorio para el prospecto
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeRecord.smartFormBlueprint.introMessage}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          smartFormBlueprint: { ...prev.smartFormBlueprint, introMessage: val },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Preguntas adaptadas al rubro (una por línea)
                      </label>
                      <textarea
                        rows={7}
                        disabled={!canEdit}
                        value={activeRecord.smartFormBlueprint.questions.join('\n')}
                        onChange={(e) => {
                          const qs = parseLines(e.target.value);
                          updateDraft((prev) => ({
                            ...prev,
                            smartFormBlueprint: { ...prev.smartFormBlueprint, questions: qs },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs leading-relaxed"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Reglas condicionales de liquidez y requisitos
                      </div>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                        {activeRecord.smartFormBlueprint.conditionalRules.map((rule, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 dark:bg-[#070d1b]/40 p-3 text-xs space-y-1"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              Si "{rule.triggerQuestion}" ({rule.triggerOperator}: {rule.triggerValue})
                            </div>
                            <div className="text-blue-700 dark:text-blue-300">
                              → {rule.actionLabel}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Adaptive Scoring & Value Filters (§32.7) */}
                <div className="pt-6 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                      Scoring adaptativo por tipo de venta (§32.7)
                    </h3>
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {formatAdaptiveScoringSummary(activeRecord.adaptiveScoringBlueprint)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {activeRecord.adaptiveScoringBlueprint.tierThresholdsSummary}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {(
                      [
                        ['economicCapacity', 'Capacidad económica'],
                        ['realInterest', 'Interés real'],
                        ['requirementsMatch', 'Requisitos'],
                        ['purchaseUrgency', 'Urgencia'],
                        ['dataCoherence', 'Coherencia'],
                        ['locationAndConsent', 'Zona y consent.'],
                      ] as Array<[keyof LeadScoringWeights, string]>
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {label} (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={80}
                          disabled={!canEdit}
                          value={activeRecord.adaptiveScoringBlueprint.weights[key]}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(80, Number(e.target.value) || 0));
                            updateDraft((prev) => ({
                              ...prev,
                              adaptiveScoringBlueprint: {
                                ...prev.adaptiveScoringBlueprint,
                                weights: {
                                  ...prev.adaptiveScoringBlueprint.weights,
                                  [key]: val,
                                },
                              },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-sm font-mono-tabular"
                        />
                      </div>
                    ))}
                  </div>

                  {activeRecord.adaptiveScoringBlueprint.automaticFilters.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      {activeRecord.adaptiveScoringBlueprint.automaticFilters.map((af, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-3.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {af.label}
                            </span>
                            <span
                              className={`uppercase font-semibold text-[11px] ${
                                af.tier === 'excluyente'
                                  ? 'text-red-700 dark:text-red-400'
                                  : af.tier === 'importante'
                                    ? 'text-blue-700 dark:text-blue-400'
                                    : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {af.tier}
                            </span>
                          </div>
                          <div className="text-slate-700 dark:text-slate-300">{af.expectedRule}</div>
                          <div className="text-slate-500 dark:text-slate-400">{af.rationale}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

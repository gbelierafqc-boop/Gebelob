import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { parseMoneyInput } from '../../utils/moneyParsing';
import React, { useEffect, useMemo, useState } from 'react';
import { getPublicFunnelById, submitPublicFunnelInquiry } from '../../services/gelobStore';
import {
  LeadCapitalState,
  LeadUrgency,
  PublicFunnelRecord,
} from '../../types/gelob';
import {
  detectOriginChannelFromUtm,
  extractAttributionFromSearch,
} from '../../utils/attributionAndConversions';
import { CAPITAL_STATE_LABELS, validateContactData } from '../../utils/leadScoring';

interface PublicFunnelViewProps {
  funnelId: string;
  onExitToApp?: () => void;
}

export function PublicFunnelView({ funnelId, onExitToApp }: PublicFunnelViewProps) {
  const [loading, setLoading] = useState(true);
  const [funnel, setFunnel] = useState<PublicFunnelRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const attribution = useMemo(
    () => extractAttributionFromSearch(window.location.search),
    [],
  );

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [declaredBudget, setDeclaredBudget] = useState('');
  const [capitalState, setCapitalState] = useState<LeadCapitalState>('liquido_disponible_hoy');
  const [urgency, setUrgency] = useState<LeadUrgency>('30_dias');
  const [questionAnswers, setQuestionAnswers] = useState<Record<number, string>>({});
  const [consentRecorded, setConsentRecorded] = useState(false);

  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRefId, setSubmittedRefId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    getPublicFunnelById(funnelId)
      .then((record) => {
        if (!active) return;
        if (!record || !record.active) {
          setLoadError('Esta página o formulario ya no está disponible o fue pausado por el anunciante.');
          setFunnel(null);
        } else {
          setFunnel(record);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError('No pudimos cargar los datos de esta oportunidad comercial.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [funnelId]);

  const numericBudget = parseMoneyInput(declaredBudget);

  const activeHeadline = useMemo(() => {
    if (!funnel) return '';
    if (attribution.abVariant === 'B' && funnel.variantBHeadline.trim()) {
      return funnel.variantBHeadline;
    }
    return funnel.headline || funnel.title;
  }, [funnel, attribution.abVariant]);

  const belowMinCapitalWarning = useMemo(() => {
    if (!funnel || funnel.minimumCapital <= 0 || numericBudget <= 0) return false;
    return numericBudget < funnel.minimumCapital;
  }, [funnel, numericBudget]);

  const triggeredConditionalHints = useMemo(() => {
    if (!funnel) return [];
    const answersJoined = Object.values(questionAnswers).join(' ').toLowerCase();
    return funnel.conditionalRules
      .filter((rule) => {
        if (rule.triggerOperator === 'below_minimum') {
          return belowMinCapitalWarning;
        }
        const val = rule.triggerValue.trim().toLowerCase();
        if (!val) return false;
        if (rule.triggerOperator === 'equals') {
          return Object.values(questionAnswers).some((a) => a.trim().toLowerCase() === val);
        }
        return answersJoined.includes(val);
      })
      .map((r) => r.actionLabel)
      .filter(Boolean);
  }, [funnel, questionAnswers, belowMinCapitalWarning]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!funnel) return;
    setSubmitError(null);

    if (funnel.requireEmailValidation && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setSubmitError('Ingresá un correo electrónico válido para poder enviarte la documentación.');
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (funnel.requirePhoneValidation && phoneDigits.length < 7) {
      setSubmitError('Ingresá un número de teléfono o WhatsApp válido con código de área.');
      return;
    }

    const validation = validateContactData({
      fullName,
      email,
      phone,
      declaredBudget: numericBudget,
      capitalState,
    });

    if (!validation.isValid) {
      setSubmitError(
        `Revisá tus datos de contacto: ${validation.issues.join(' · ')}.`,
      );
      return;
    }

    if (!consentRecorded) {
      setSubmitError('Confirmá tu consentimiento para que el equipo comercial pueda contactarte.');
      return;
    }

    const answersSummary = funnel.questions
      .map((q, idx) => {
        const ans = (questionAnswers[idx] || '').trim();
        return ans ? `${q}: ${ans}` : '';
      })
      .filter(Boolean)
      .join(' | ');

    const originChannel = detectOriginChannelFromUtm(attribution, 'formulario');

    setSubmitting(true);
    try {
      const submissionId = await submitPublicFunnelInquiry({
        orgId: funnel.orgId,
        funnelId: funnel.id,
        funnelType: funnel.funnelType,
        abVariant: attribution.abVariant,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        location: location.trim(),
        declaredBudget: numericBudget,
        currency: funnel.currency,
        capitalState,
        urgency,
        answersSummary,
        utmSource: attribution.utmSource,
        utmMedium: attribution.utmMedium,
        utmCampaign: attribution.utmCampaign,
        utmContent: attribution.utmContent,
        fbclid: attribution.fbclid,
        gclid: attribution.gclid,
        originChannel,
      });
      setSubmittedRefId(submissionId);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No pudimos registrar tu consulta en este momento. Intentá nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm font-medium text-slate-600">Cargando información de la oportunidad...</p>
        </div>
      </div>
    );
  }

  if (loadError || !funnel) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Enlace no disponible</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            {loadError || 'La página solicitada no existe o fue desactivada.'}
          </p>
          {onExitToApp && (
            <button
              type="button"
              onClick={onExitToApp}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              Ir al panel principal
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
              {funnel.orgDisplayName || 'Oportunidad Comercial'}
            </p>
            <p className="text-sm font-semibold text-slate-900 truncate">
              {funnel.opportunityTitle || funnel.title}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Evaluación directa</span>
            </span>
            {onExitToApp && (
              <button
                type="button"
                onClick={onExitToApp}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
              >
                Acceso administrador
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left column: Value proposition, investment transparency, requirements, FAQ */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                Información oficial para interesados
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
                {activeHeadline}
              </h1>
              {funnel.subheadline && (
                <p className="text-base text-slate-600 leading-relaxed">{funnel.subheadline}</p>
              )}
              {funnel.introMessage && (
                <p className="text-sm text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-lg p-4">
                  {funnel.introMessage}
                </p>
              )}
            </div>

            {funnel.showMinimumInvestment && (funnel.minimumInvestmentDisplay || funnel.minimumCapital > 0) && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Inversión o capital mínimo requerido
                </p>
                <p className="text-2xl font-semibold text-slate-900">
                  {funnel.minimumInvestmentDisplay ||
                    `${funnel.currency} ${funnel.minimumCapital.toLocaleString('es-AR')}`}
                </p>
                <p className="text-xs text-slate-500">
                  {funnel.financingAvailable
                    ? 'Cuenta con alternativas de financiación sujetas a evaluación.'
                    : 'Requiere disponibilidad de capital propio según condiciones informadas.'}
                </p>
              </div>
            )}

            {funnel.valueBullets.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-600" />
                  <span>Puntos clave de la propuesta</span>
                </h2>
                <ul className="space-y-2.5">
                  {funnel.valueBullets.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {funnel.requirementsSummary && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <h2 className="text-sm font-semibold text-slate-900">Requisitos del perfil comprador</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{funnel.requirementsSummary}</p>
              </div>
            )}

            {funnel.faqItems.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">Preguntas frecuentes</h2>
                <div className="divide-y divide-slate-100">
                  {funnel.faqItems.map((faq, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="w-full flex items-center justify-between gap-2 text-left text-sm font-medium text-slate-800 hover:text-sky-700"
                        >
                          <span>{faq.question}</span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <p className="mt-2 text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right column: Smart Qualification Form */}
          <div className="lg:col-span-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
              {submittedRefId ? (
                <div className="space-y-4 py-4">
                  <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    ¡Recibimos tu consulta correctamente!
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Tu solicitud fue evaluada y derivada al equipo comercial de{' '}
                    <strong>{funnel.orgDisplayName || 'la empresa'}</strong>. Un asesor se
                    pondrá en contacto con vos por WhatsApp o correo con los próximos pasos.
                  </p>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 space-y-1">
                    <p>
                      Código de seguimiento:{' '}
                      <span className="font-mono font-semibold text-slate-800">{submittedRefId}</span>
                    </p>
                    {belowMinCapitalWarning && !funnel.financingAvailable && (
                      <p className="text-amber-700">
                        Nota: El monto informado es menor al capital mínimo habitual; el asesor te confirmará si existe alguna alternativa vigente.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-slate-900">
                      Completá tus datos para avanzar
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tus respuestas permiten confirmar compatibilidad comercial sin demoras.
                    </p>
                  </div>

                  {submitError && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nombre y apellido *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ej. Laura Martínez"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Ciudad / Zona *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Ej. Buenos Aires / Córdoba"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Correo electrónico {funnel.requireEmailValidation ? '*' : ''}
                      </label>
                      <input
                        type="email"
                        required={funnel.requireEmailValidation}
                        maxLength={180}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nombre@empresa.com"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        WhatsApp / Teléfono {funnel.requirePhoneValidation ? '*' : ''}
                      </label>
                      <input
                        type="tel"
                        required={funnel.requirePhoneValidation}
                        maxLength={50}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+54 9 11 ..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Capital disponible ({funnel.currency}) *
                      </label>
                      <input
                        type="text"
                    inputMode="decimal"
                        required
                        value={declaredBudget}
                        onChange={(e) => setDeclaredBudget(e.target.value)}
                        placeholder={
                          funnel.minimumCapital > 0
                            ? `Mínimo sugerido ${funnel.minimumCapital.toLocaleString('es-AR')}`
                            : 'Monto aproximado'
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      {numericBudget > 0 && (
                        <p className="mt-1 text-xs text-slate-600">
                          Vas a informar {funnel.currency} {numericBudget.toLocaleString('es-AR')}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Disponibilidad real del capital *
                      </label>
                      <select
                        value={capitalState}
                        onChange={(e) => setCapitalState(e.target.value as LeadCapitalState)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        {(Object.keys(CAPITAL_STATE_LABELS) as LeadCapitalState[]).map((key) => (
                          <option key={key} value={key}>
                            {CAPITAL_STATE_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {belowMinCapitalWarning && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                      El monto ingresado es menor al mínimo habitual ({funnel.currency}{' '}
                      {funnel.minimumCapital.toLocaleString('es-AR')}).{' '}
                      {funnel.financingAvailable
                        ? 'Podés continuar indicando si buscás financiación.'
                        : 'Tené en cuenta que esta oportunidad prioriza capital disponible completo.'}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Plazo estimado para decidir o concretar
                    </label>
                    <select
                      value={urgency}
                      onChange={(e) => setUrgency(e.target.value as LeadUrgency)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="inmediata">Inmediato (esta semana)</option>
                      <option value="30_dias">Dentro de los próximos 30 días</option>
                      <option value="90_dias">En 60 a 90 días</option>
                      <option value="explorando">Solo evaluando opciones</option>
                    </select>
                  </div>

                  {funnel.questions.length > 0 && (
                    <div className="space-y-3 pt-1 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-700">
                        Preguntas específicas de pre-calificación
                      </p>
                      {funnel.questions.slice(0, 6).map((q, idx) => (
                        <div key={idx}>
                          <label className="block text-xs text-slate-700 mb-1">{q}</label>
                          <input
                            type="text"
                            maxLength={220}
                            value={questionAnswers[idx] || ''}
                            onChange={(e) =>
                              setQuestionAnswers((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            placeholder="Tu respuesta..."
                            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {triggeredConditionalHints.length > 0 && (
                    <div className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900 space-y-1">
                      {triggeredConditionalHints.map((hint, idx) => (
                        <p key={idx}>• {hint}</p>
                      ))}
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={consentRecorded}
                      onChange={(e) => setConsentRecorded(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span>
                      Autorizo a recibir información comercial sobre esta propuesta por los
                      medios de contacto informados.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <span>
                      {submitting
                        ? 'Enviando evaluación...'
                        : funnel.heroCtaText || 'Enviar solicitud'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Tus datos se transmiten de forma cifrada al equipo comercial</span>
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

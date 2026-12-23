import type { AssistantPlanPayload, WebhookQueuedLead } from '../src/types/gelob';
import { parseMoneyInput } from '../src/utils/moneyParsing';

type Body = Record<string, unknown>;
const str = (v: unknown, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const TAG = 'Ejemplo de demo';
let queue: WebhookQueuedLead[] = [];

function simulateMeta(body: Body): WebhookQueuedLead {
  const value = (body as { entry: Array<{ changes: Array<{ value: { field_data: Array<{ name: string; values: string[] }> } }> }> })
    .entry[0].changes[0].value;
  const f = Object.fromEntries(value.field_data.map((x) => [x.name, x.values[0]]));
  return {
    id: `whk_${Date.now()}`, orgId: '', sourcePlatform: 'simulacion', channel: 'instagram', fullName: f.full_name, email: f.email,
    phone: f.phone_number, location: f.city, declaredBudget: parseMoneyInput(f.budget), messageSummary: `Lead de formulario instantáneo. Capital: ${f.budget}`,
    campaignId: '', utmSource: 'instagram', utmMedium: 'lead_ads', utmCampaign: '', utmContent: '', fbclid: '', gclid: '', receivedAt: new Date().toISOString(),
  };
}

function chat(message: string): string {
  const m = message.toLowerCase();
  if (/precio|presupuesto|gast|invert/.test(m))
    return `${TAG}: arrancaría con una sola campaña y un tope diario chico. A los 7 días compararía el costo por lead calificado, no por lead. Cualquier gasto lo tenés que aprobar vos.`;
  if (/llam|segui|respond/.test(m))
    return `${TAG}: empezá por los leads premium sin responder, después los seguimientos vencidos. A los que no informaron capital mandales una sola pregunta: con cuánto cuentan hoy.`;
  if (/anuncio|copy|texto|campa/.test(m))
    return `${TAG}: poné la inversión mínima en el anuncio. Vas a recibir menos consultas, pero de gente que puede comprar.`;
  return `${TAG}: esta es una respuesta fija. En la versión real contesta la IA con los datos de tu organización. Probá preguntarme por presupuesto, anuncios o seguimiento.`;
}

function plan(b: Body): AssistantPlanPayload {
  const offer = str(b.offeringName, 'tu oferta');
  const zone = str(b.locationScope, 'tu zona');
  return {
    businessUnderstanding: `${TAG}. Querés vender ${offer} en ${zone} y necesitás hablar solo con gente que tenga el capital.`,
    missingInformation: [{ field: 'Zonas disponibles', whyItMatters: 'Evita pagar por consultas de ciudades donde no podés vender.' }],
    smartQuestions: [
      { id: 'q1', question: '¿Cuál es el capital mínimo real para empezar?', reason: 'Es el filtro que más mejora la calidad.' },
      { id: 'q2', question: '¿Quién responde las consultas y en cuánto tiempo?', reason: 'Un lead sin respuesta se enfría rápido.' },
    ],
    idealBuyerProfile: {
      summary: 'Persona con capital propio, zona definida y ganas de operar el negocio.',
      economicCapacityCriteria: ['Capital disponible igual o mayor al mínimo', 'Local propio o presupuesto para alquilar'],
      disqualificationSignals: ['No informa capital después de dos consultas', 'Busca ganancia garantizada'],
    },
    recommendedStrategy: {
      coreApproach: 'Mostrar la inversión mínima desde el anuncio y calificar con tres preguntas.',
      recommendedChannels: ['Instagram', 'WhatsApp', 'Búsqueda de Google'],
      plainLanguageExplanation: 'Menos consultas, pero más compradores posibles.',
    },
    campaignDesign: { campaignName: `${offer} · Prueba inicial`, objective: 'Clientes potenciales calificados', segmentationAngles: ['Interés en franquicias', 'Dueños de comercios', 'Inversores chicos'] },
    adDrafts: [
      { variantName: 'A · Inversión clara', headline: `Sumate a ${offer}`, primaryText: `Buscamos personas con capital disponible en ${zone}. Dejá tus datos y revisamos tu perfil.`, callToAction: 'Quiero que me evalúen', visualIdea: 'Local en funcionamiento con el monto mínimo visible' },
      { variantName: 'B · Pregunta directa', headline: '¿Tenés capital y local?', primaryText: `Contanos en qué zona querés abrir ${offer}.`, callToAction: 'Consultar mi zona', visualIdea: 'Mapa con zonas disponibles' },
    ],
    budgetRecommendation: { suggestedRange: 'A definir con vos', rationale: 'Conviene probar pocos días y comparar costo por lead calificado.', caveatNote: 'No hay resultados garantizados.' },
    qualificationForm: [
      { question: '¿Con qué capital contás hoy?', purpose: 'Confirma si llega al mínimo.' },
      { question: '¿En qué ciudad querés abrir?', purpose: 'Verifica zona disponible.' },
      { question: '¿Cuándo querés empezar?', purpose: 'Ordena la prioridad de llamado.' },
    ],
    captureSetup: { primaryChannel: 'Formulario y WhatsApp', routingSummary: 'Los premium se llaman primero.' },
    pendingApprovals: [
      { id: 'ap1', category: 'Presupuesto', title: 'Aprobar tope diario', description: 'Nada se gasta sin tu aprobación.', requiresSpendPermission: true },
      { id: 'ap2', category: 'Contenido', title: 'Revisar los dos anuncios', description: 'Controlá montos y condiciones antes de publicar.', requiresSpendPermission: false },
    ],
  };
}

const handlers: Record<string, (b: Body) => unknown> = {
  '/api/assistant/analyze': (b) => ({ plan: plan(b), modelUsed: 'demo-sin-ia' }),
  '/api/assistant/chat': (b) => ({ reply: chat(str(b.message)), createdAt: new Date().toISOString() }),
  '/api/capture/suggest-reply': (b) => {
    const name = str(b.senderName, 'Hola').split(' ')[0];
    const budget = Number(b.declaredBudget) || 0;
    const question = budget > 0 ? '¿Ya tenés local o zona definida?' : '¿Con qué capital contás hoy para invertir?';
    return {
      suggestion: {
        suggestedReply: `Hola ${name}, gracias por escribirnos. Te cuento cómo es la propuesta y vemos si encaja con lo que buscás. ${question}`,
        qualificationFollowUpQuestion: question,
        urgencyAssessment: budget > 0 ? 'Prioridad alta: informó capital' : 'Prioridad media: falta saber el capital',
        requiresHumanReviewNote: `${TAG}. Revisá zona disponible y montos antes de enviar.`,
      },
    };
  },
  '/api/ads/generate': (b) => {
    const offer = str(b.offeringName, 'tu oferta');
    return {
      creative: {
        title: `${offer} · ejemplo`, headline: `Conocé ${offer}`, primaryCopy: `${offer}: propuesta clara y requisitos a la vista. Dejá tus datos y revisamos si es para vos.`,
        variantBCopy: `¿Te interesa ${offer}? Contanos tu zona y con qué capital contás.`, videoScript: 'Escena 1: el producto. Escena 2: requisito principal. Escena 3: invitación a consultar.',
        landingHeadline: `${offer}, con requisitos claros`, policyCheckStatus: 'conforme', policyNotes: `${TAG}, sin promesas de ganancias.`,
      },
    };
  },
  '/api/ads/keywords': (b) => {
    const offer = str(b.offeringName, 'franquicia').toLowerCase();
    return { plan: { highIntentKeywords: [`${offer} precio`, `invertir en ${offer}`, `requisitos ${offer}`], negativeKeywords: ['empleo', 'trabajo', 'gratis', 'curso'], adExtensions: ['Inversión mínima a la vista', 'Capacitación incluida'] } };
  },
  '/api/ads/strategy': () => ({
    strategy: {
      executiveSummary: `${TAG}: mostrar el capital mínimo desde el primer contacto.`, idealBuyerAngle: 'Persona con capital propio y zona definida.',
      channelMix: [
        { channel: 'Instagram', role: 'Generar consultas', budgetSharePct: 50, rationale: 'Permite mostrar el local.' },
        { channel: 'Google', role: 'Captar búsquedas', budgetSharePct: 30, rationale: 'Llega gente que ya está buscando.' },
        { channel: 'WhatsApp', role: 'Calificar', budgetSharePct: 20, rationale: 'Respuesta rápida.' },
      ],
      antiCuriosoFilterStrategy: 'Inversión mínima en el anuncio y pregunta de capital en el formulario.',
      funnelSteps: ['Anuncio con monto', 'Formulario de tres preguntas', 'Llamado a premium', 'Reunión'], complianceCheck: 'No prometer ganancias.',
    },
  }),
  '/api/analytics/insights': () => ({
    insights: {
      diagnosis: `${TAG}: búsqueda de Google trajo la única venta cargada. Instagram trae más consultas, con calidad despareja.`,
      recommendations: ['Responder primero a los premium sin atender', 'Resolver el seguimiento vencido', 'Mostrar la inversión mínima en Instagram'],
      dataGaps: ['Falta el costo de atención por lead', 'Con una sola venta no se puede sacar una conclusión firme'],
    },
  }),
  '/api/creative-studio/copy-and-qa': (b) =>
    b.task === 'qa'
      ? { summary: `${TAG}: revisión fija, no analizó tu pieza.`, score: 80, issues: [] }
      : { variants: [
          { label: 'Directa', headline: 'Requisitos claros desde el inicio', primaryCopy: 'Mirá la propuesta y contanos tu zona.', ctaLabel: 'Consultar', videoScript: 'Producto, requisito y cierre.' },
          { label: 'Pregunta', headline: '¿Tenés capital y zona definida?', primaryCopy: 'Dejá tus datos y revisamos tu perfil.', ctaLabel: 'Evaluar mi perfil', videoScript: 'Pregunta a cámara y cierre.' },
        ] },
  '/api/conversions/dispatch': (b) => ({
    sent: false, readyForDispatch: true, platform: b.platform, missingEnvVar: b.platform === 'ga4' ? 'GA4_API_SECRET' : 'META_CAPI_ACCESS_TOKEN',
    payloadPreview: { demo: true, evento: b.eventName },
  }),
};

export function installDemoApi() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const at = url.indexOf('/api/');
    if (/^https:\/\/[^/]*googleapis\.com/.test(url)) return Response.json({ error: 'Desactivado en la demo.' }, { status: 503 });
    if (at < 0) return realFetch(input, init);
    const path = url.slice(at).split('?')[0];
    const body = (typeof init?.body === 'string' ? JSON.parse(init.body) : {}) as Body;
    await new Promise((r) => setTimeout(r, 450));
    if (path.endsWith('/simulate') && path.includes('/webhooks/')) {
      queue = [...queue, simulateMeta(body)];
      return Response.json({ ok: true, pendingLeads: queue });
    }
    if (path.endsWith('/pending')) return Response.json({ pendingLeads: queue });
    if (path.endsWith('/ack')) {
      const ids = body.ids as string[];
      queue = queue.filter((l) => !ids.includes(l.id));
      return Response.json({ ok: true, remainingCount: queue.length });
    }
    const handler = handlers[path];
    if (handler) return Response.json(handler(body));
    return Response.json({ error: 'Esta función usa IA en vivo y está desactivada en la demo. Funciona en la plataforma con su clave de Gemini.' }, { status: 503 });
  };
}

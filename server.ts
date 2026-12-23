import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { parseUploadedDocument, UploadedDocumentInput } from './server/documentParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  apiKey: string;
  projectId: string;
};

const GEMINI_MODEL = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el entorno del servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearerToken(
  authHeader: string | undefined,
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return null;
  }

  const lookupUrl = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const resp = await fetch(lookupUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  if (!resp.ok) {
    return null;
  }

  const data = (await resp.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const firstUser = data.users?.[0];
  if (!firstUser?.localId || !firstUser.email || !firstUser.emailVerified) {
    return null;
  }

  return {
    uid: firstUser.localId,
    email: firstUser.email,
    emailVerified: Boolean(firstUser.emailVerified),
  };
}

function clampInput(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function ensureMinLen(val: unknown, minLen: number, fallback: string, maxLen: number): string {
  const cleaned = clampInput(val, maxLen);
  return cleaned.length >= minLen ? cleaned : fallback.slice(0, maxLen);
}

const VALID_SECTOR_IDS = new Set([
  'inmobiliario',
  'automotor',
  'gastronomia',
  'construccion',
  'salud',
  'belleza-estetica',
  'educacion',
  'tecnologia',
  'industria',
  'comercio',
  'distribucion',
  'mayoristas',
  'turismo',
  'servicios-profesionales',
  'servicios-empresariales',
  'agricultura',
  'franquicias',
  'personalizado',
]);

const VALID_CURRENCIES = new Set(['USD', 'ARS', 'EUR', 'MXN', 'BRL']);
const VALID_AGENT_TYPES = new Set([
  'director_general',
  'investigacion',
  'competencia',
  'estrategia_comercial',
  'google_ads',
  'meta_ads',
  'media_buyer',
  'segmentacion',
  'captacion',
  'calificacion',
  'capacidad_economica',
  'ventas_conversion',
  'copywriter',
  'diseno_creativo',
  'video_audiovisual',
  'landing_pages',
  'seo',
  'datos_metricas',
  'atribucion',
  'automatizaciones',
  'crm_admin',
  'remarketing',
  'cumplimiento_politicas',
  'creatividad',
  'rentabilidad',
]);

function normalizeSectorId(val: unknown, fallback = 'franquicias'): string {
  const raw = clampInput(val, 64).toLowerCase();
  return VALID_SECTOR_IDS.has(raw) ? raw : fallback;
}

function normalizeCurrency(val: unknown, fallback = 'USD'): string {
  const raw = clampInput(val, 10).toUpperCase();
  if (VALID_CURRENCIES.has(raw)) return raw;
  return VALID_CURRENCIES.has(fallback.toUpperCase()) ? fallback.toUpperCase() : 'USD';
}

function normalizeCreativeFormat(val: unknown): 'feed' | 'reels' | 'carrusel' | 'whatsapp' {
  const raw = clampInput(val, 40).toLowerCase();
  if (raw.includes('reel') || raw.includes('video')) return 'reels';
  if (raw.includes('carrusel') || raw.includes('carousel')) return 'carrusel';
  if (raw.includes('whatsapp') || raw.includes('wa')) return 'whatsapp';
  return 'feed';
}

function normalizeCampaignChannel(
  val: unknown,
):
  | 'meta_facebook'
  | 'meta_instagram'
  | 'meta_whatsapp'
  | 'formulario_web'
  | 'google_search'
  | 'google_display'
  | 'google_youtube'
  | 'google_pmax'
  | 'google_shopping'
  | 'tiktok_ads'
  | 'linkedin_ads'
  | 'email_marketing' {
  const raw = clampInput(val, 40).toLowerCase();
  if (raw.includes('youtube')) return 'google_youtube';
  if (raw.includes('pmax') || raw.includes('performance')) return 'google_pmax';
  if (raw.includes('shopping')) return 'google_shopping';
  if (raw.includes('display')) return 'google_display';
  if (raw.includes('google') || raw.includes('search')) return 'google_search';
  if (raw.includes('tiktok')) return 'tiktok_ads';
  if (raw.includes('linkedin')) return 'linkedin_ads';
  if (raw.includes('email')) return 'email_marketing';
  if (raw.includes('facebook') || raw === 'fb') return 'meta_facebook';
  if (raw.includes('whatsapp') || raw === 'wa') return 'meta_whatsapp';
  if (raw.includes('form') || raw.includes('web')) return 'formulario_web';
  return 'meta_instagram';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeAgentType(val: unknown): string {
  const raw = clampInput(val, 60)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
  if (VALID_AGENT_TYPES.has(raw)) return raw;
  if (raw.includes('director')) return 'director_general';
  if (raw.includes('invest')) return 'investigacion';
  if (raw.includes('comp')) return 'competencia';
  if (raw.includes('estrat')) return 'estrategia_comercial';
  if (raw.includes('google')) return 'google_ads';
  if (raw.includes('meta')) return 'meta_ads';
  if (raw.includes('media')) return 'media_buyer';
  if (raw.includes('segm')) return 'segmentacion';
  if (raw.includes('capt')) return 'captacion';
  if (raw.includes('capacidad') || raw.includes('econom')) return 'capacidad_economica';
  if (raw.includes('calif')) return 'calificacion';
  if (raw.includes('venta') || raw.includes('conver')) return 'ventas_conversion';
  if (raw.includes('copy')) return 'copywriter';
  if (raw.includes('diseno') || raw.includes('creativ')) return 'diseno_creativo';
  if (raw.includes('video') || raw.includes('audio')) return 'video_audiovisual';
  if (raw.includes('landing')) return 'landing_pages';
  if (raw.includes('seo')) return 'seo';
  if (raw.includes('atrib')) return 'atribucion';
  if (raw.includes('auto')) return 'automatizaciones';
  if (raw.includes('crm')) return 'crm_admin';
  if (raw.includes('remark')) return 'remarketing';
  if (raw.includes('polit') || raw.includes('priv')) return 'cumplimiento_politicas';
  return 'datos_metricas';
}

const PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    businessUnderstanding: {
      type: Type.STRING,
      description: 'Resumen claro en lenguaje cotidiano de qué vende el usuario y qué resultado busca.',
    },
    missingInformation: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          field: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
        },
        required: ['field', 'whyItMatters'],
      },
    },
    smartQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          question: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ['id', 'question', 'reason'],
      },
    },
    idealBuyerProfile: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        economicCapacityCriteria: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        disqualificationSignals: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['summary', 'economicCapacityCriteria', 'disqualificationSignals'],
    },
    recommendedStrategy: {
      type: Type.OBJECT,
      properties: {
        coreApproach: { type: Type.STRING },
        recommendedChannels: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        plainLanguageExplanation: { type: Type.STRING },
      },
      required: ['coreApproach', 'recommendedChannels', 'plainLanguageExplanation'],
    },
    campaignDesign: {
      type: Type.OBJECT,
      properties: {
        campaignName: { type: Type.STRING },
        objective: { type: Type.STRING },
        segmentationAngles: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['campaignName', 'objective', 'segmentationAngles'],
    },
    adDrafts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          variantName: { type: Type.STRING },
          headline: { type: Type.STRING },
          primaryText: { type: Type.STRING },
          callToAction: { type: Type.STRING },
          visualIdea: { type: Type.STRING },
        },
        required: ['variantName', 'headline', 'primaryText', 'callToAction', 'visualIdea'],
      },
    },
    budgetRecommendation: {
      type: Type.OBJECT,
      properties: {
        suggestedRange: { type: Type.STRING },
        rationale: { type: Type.STRING },
        caveatNote: { type: Type.STRING },
      },
      required: ['suggestedRange', 'rationale', 'caveatNote'],
    },
    qualificationForm: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          purpose: { type: Type.STRING },
        },
        required: ['question', 'purpose'],
      },
    },
    captureSetup: {
      type: Type.OBJECT,
      properties: {
        primaryChannel: { type: Type.STRING },
        routingSummary: { type: Type.STRING },
      },
      required: ['primaryChannel', 'routingSummary'],
    },
    pendingApprovals: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          requiresSpendPermission: { type: Type.BOOLEAN },
        },
        required: ['id', 'category', 'title', 'description', 'requiresSpendPermission'],
      },
    },
  },
  required: [
    'businessUnderstanding',
    'missingInformation',
    'smartQuestions',
    'idealBuyerProfile',
    'recommendedStrategy',
    'campaignDesign',
    'adDrafts',
    'budgetRecommendation',
    'qualificationForm',
    'captureSetup',
    'pendingApprovals',
  ],
};

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(
    express.json({
      limit: '25mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'gelob-backend', phase: 10 });
  });

  app.post('/api/assistant/analyze', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Autenticación verificada requerida para usar Hacélo por mí.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const profileMode = body.profileMode === 'empresa' ? 'empresa' : 'emprendedor';
      const offeringName = clampInput(body.offeringName, 160);
      const sectorName = clampInput(body.sectorName, 120);
      const locationScope = clampInput(body.locationScope, 160);
      const currency = clampInput(body.currency, 10) || 'USD';
      const budgetSummary = clampInput(body.budgetSummary, 160);
      const commercialObjective = clampInput(body.commercialObjective, 2000);
      const orgName = clampInput(body.orgName, 120);

      if (!offeringName && !commercialObjective) {
        res.status(400).json({
          error:
            'Contanos qué producto o servicio ofrecés o qué resultado buscás antes de generar el plan.',
        });
        return;
      }

      const rawAnswers = Array.isArray(body.followUpAnswers)
        ? body.followUpAnswers.slice(0, 8)
        : [];
      const formattedAnswers = rawAnswers
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const q = clampInput((item as Record<string, unknown>).question, 240);
          const a = clampInput((item as Record<string, unknown>).answer, 500);
          return q && a ? `- Pregunta: ${q}\n  Respuesta: ${a}` : null;
        })
        .filter(Boolean)
        .join('\n');

      const systemInstruction = `Sos el equipo virtual de marketing e inteligencia comercial de GELOB ("HACÉLO POR MÍ").
Tu prioridad es ayudar al usuario a conseguir compradores reales con capacidad económica compatible con su oferta.

Reglas obligatorias:
1. Respondé siempre en español claro y natural.
2. ${
        profileMode === 'emprendedor'
          ? 'El usuario está en modo Emprendedores: no uses jerga técnica publicitaria sin explicarla en palabras sencillas y cotidianas.'
          : 'El usuario está en modo Empresas: mantené estructura estratégica profesional, clara y accionable por canales y calificación.'
      }
3. Nunca inventes cifras comprobadas de mercado, impresiones, clics ni retornos garantizados. Dejá explícito cuando algo es una estimación o recomendación de IA sujeta a validación.
4. Ninguna campaña, presupuesto ni publicación se ejecuta automáticamente: incluí las decisiones sensibles en pendingApprovals (marcando requiresSpendPermission: true únicamente en decisiones de presupuesto o publicación paga).
5. Generá exactamente 3 preguntas inteligentes en smartQuestions, 2 variantes de anuncios en adDrafts, 4 preguntas progresivas en qualificationForm y 4 elementos en pendingApprovals (ids simples como "apr_estrategia", "apr_presupuesto", "apr_anuncios", "apr_captacion").`;

      const prompt = `Datos actuales de la organización y oferta:
- Organización: ${orgName || 'Sin especificar'}
- Experiencia activa: ${profileMode === 'emprendedor' ? 'Emprendedores (lenguaje simple)' : 'Empresas (gestión avanzada)'}
- Rubro: ${sectorName || 'No especificado'}
- Producto o servicio: ${offeringName || 'No especificado'}
- Ubicación objetivo: ${locationScope || 'No especificada'}
- Moneda y valor/capital compatible: ${currency} · ${budgetSummary || 'No especificado'}
- Explicación del usuario: ${commercialObjective || 'No especificada'}
${formattedAnswers ? `\nRespuestas adicionales del usuario:\n${formattedAnswers}` : ''}

Prepará el diagnóstico inicial, la información faltante, las preguntas inteligentes, el perfil de comprador ideal con capacidad económica compatible, la estrategia, los borradores de anuncios, la recomendación inicial de presupuesto, el formulario de calificación y las aprobaciones sensibles pendientes.`;

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: PLAN_RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'El asistente no devolvió una respuesta válida. Intentá nuevamente.',
        });
        return;
      }

      const plan = JSON.parse(rawText);
      res.json({
        plan,
        modelUsed: GEMINI_MODEL,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error en /api/assistant/analyze:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Error al consultar el asistente de inteligencia comercial.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Autenticación verificada requerida para conversar con Hacélo por mí.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const profileMode = body.profileMode === 'empresa' ? 'empresa' : 'emprendedor';
      const userMessage = clampInput(body.message, 1500);
      const contextSummary = clampInput(body.contextSummary, 3000);

      if (!userMessage) {
        res.status(400).json({ error: 'Escribí tu consulta antes de enviarla.' });
        return;
      }

      const historyRaw = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const historyText = historyRaw
        .map((m) => {
          if (!m || typeof m !== 'object') return null;
          const role = (m as Record<string, unknown>).role === 'assistant' ? 'Asistente' : 'Usuario';
          const text = clampInput((m as Record<string, unknown>).text, 800);
          return text ? `${role}: ${text}` : null;
        })
        .filter(Boolean)
        .join('\n');

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `${contextSummary ? `Contexto del negocio y plan actual:\n${contextSummary}\n\n` : ''}${historyText ? `Historial reciente:\n${historyText}\n\n` : ''}Usuario: ${userMessage}`,
        config: {
          systemInstruction: `Sos el asistente permanente "HACÉLO POR MÍ" de GELOB.
Respondé en español claro, directo y sin exigir conocimientos técnicos al usuario (${profileMode === 'emprendedor' ? 'modo Emprendedores: explicaciones sencillas y prácticas' : 'modo Empresas: foco comercial y operativo'}).
Nunca inventes resultados garantizados ni métricas reales de campañas que aún no existen. Recordá al usuario cuando una decisión requiera su aprobación antes de publicar o gastar presupuesto.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'No se recibió respuesta del asistente.' });
        return;
      }

      res.json({
        reply,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error en /api/assistant/chat:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo procesar tu consulta en este momento.';
      res.status(500).json({ error: message });
    }
  });

  // Phase 4: Market Research with Google Search Grounding
  app.post('/api/research/market', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Autenticación verificada requerida para ejecutar investigación de mercado.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sectorName = clampInput(body.sectorName, 120);
      const offeringName = clampInput(body.offeringName, 160);
      const locationScope = clampInput(body.locationScope, 160) || 'Latinoamérica y España';
      const priceReference = clampInput(body.priceReference, 120);
      const profileMode = body.profileMode === 'empresa' ? 'empresa' : 'emprendedor';

      if (!sectorName) {
        res.status(400).json({ error: 'Indicá el rubro a investigar.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Investigá el mercado actual usando búsqueda web real para:
- Rubro: ${sectorName}
- Oferta o producto: ${offeringName || 'General del rubro'}
- Ubicación: ${locationScope}
- Precio o capital de referencia: ${priceReference || 'No especificado'}
- Perfil de lectura: ${profileMode === 'emprendedor' ? 'Emprendedor (claro y práctico)' : 'Empresa (estratégico)'}

Devolvé ÚNICAMENTE un JSON válido (sin texto adicional fuera del JSON) con esta estructura exacta:
{
  "summary": "Síntesis ejecutiva del mercado y potencial real en español",
  "confirmedFacts": ["Dato comprobado en fuentes web con contexto", "..."],
  "aiEstimates": ["Estimación analítica de IA claramente marcada como estimación", "..."],
  "competitors": ["Competidor o categoría de competencia detectada y rango observado", "..."],
  "opportunities": ["Necesidad insatisfecha u oportunidad de posicionamiento", "..."]
}
Reglas estrictas:
- Separá con rigor lo que surge de fuentes web reales ("confirmedFacts") de lo que es análisis o estimación ("aiEstimates").
- Máximo 5 ítems por lista. Nunca inventes estadísticas falsas ni enlaces.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = (response.text ?? '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        res.status(502).json({
          error: 'No se pudo estructurar el informe de investigación. Intentá nuevamente.',
        });
        return;
      }

      const parsed = JSON.parse(jsonMatch[0]) as {
        summary?: string;
        confirmedFacts?: unknown[];
        aiEstimates?: unknown[];
        competitors?: unknown[];
        opportunities?: unknown[];
      };

      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = rawChunks
        .map((chunk) => {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (!web?.uri) return null;
          try {
            const url = new URL(web.uri);
            if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
            return {
              title: clampInput(web.title || url.hostname, 120),
              uri: url.toString().slice(0, 500),
            };
          } catch {
            return null;
          }
        })
        .filter((item): item is { title: string; uri: string } => Boolean(item))
        .slice(0, 12);

      const cleanList = (arr: unknown): string[] =>
        Array.isArray(arr)
          ? arr
              .map((v) => clampInput(v, 360))
              .filter(Boolean)
              .slice(0, 8)
          : [];

      res.json({
        report: {
          sectorName,
          locationScope,
          priceReference: priceReference || 'Sin especificar',
          summary: clampInput(parsed.summary || '', 3800),
          confirmedFacts: cleanList(parsed.confirmedFacts),
          aiEstimates: cleanList(parsed.aiEstimates),
          competitors: cleanList(parsed.competitors),
          opportunities: cleanList(parsed.opportunities),
          sources,
        },
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error en /api/research/market:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo completar la investigación de mercado.',
      });
    }
  });

  // Phase 4: Dynamic Sector Engine Configurator
  app.post('/api/sectors/configure', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sectorName = clampInput(body.sectorName, 120);
      const businessContext = clampInput(body.businessContext, 600);
      if (!sectorName) {
        res.status(400).json({ error: 'Indicá el nombre del rubro a configurar.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Configurá criterios comerciales y de calificación económica para el rubro "${sectorName}". Contexto adicional: ${businessContext || 'General'}.`,
        config: {
          systemInstruction:
            'Sos el arquitecto del Motor Universal de Rubros de GELOB. Respondé en español claro con criterios prácticos para filtrar compradores con capacidad económica real.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              qualificationAxes: { type: Type.ARRAY, items: { type: Type.STRING } },
              progressiveQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              disqualifiers: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['category', 'qualificationAxes', 'progressiveQuestions', 'disqualifiers'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se recibió configuración del rubro.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        category?: unknown;
        qualificationAxes?: unknown[];
        progressiveQuestions?: unknown[];
        disqualifiers?: unknown[];
      };
      const cleanArr = (arr: unknown, maxItemLen: number): string[] =>
        Array.isArray(arr)
          ? arr.map((item) => clampInput(item, maxItemLen)).filter(Boolean).slice(0, 12)
          : [];

      res.json({
        config: {
          category: ensureMinLen(parsed.category, 2, 'Rubro configurable', 120),
          qualificationAxes: cleanArr(parsed.qualificationAxes, 140),
          progressiveQuestions: cleanArr(parsed.progressiveQuestions, 240),
          disqualifiers: cleanArr(parsed.disqualifiers, 180),
        },
      });
    } catch (error) {
      console.error('Error en /api/sectors/configure:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al configurar el rubro.',
      });
    }
  });

  // Phase 6: Ad Studio Creative & Policy Generator
  app.post('/api/ads/generate', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const offeringName = clampInput(body.offeringName, 160);
      const locationScope = clampInput(body.locationScope, 120);
      const format = clampInput(body.format, 32) || 'feed';
      const commercialObjective = clampInput(body.commercialObjective, 1200);
      const profileMode = body.profileMode === 'empresa' ? 'empresa' : 'emprendedor';

      if (!offeringName && !commercialObjective) {
        res.status(400).json({
          error: 'Definí primero el producto o servicio para crear las piezas publicitarias.',
        });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generá una pieza publicitaria profesional en español para:
- Formato: ${format}
- Rubro: ${sectorName}
- Oferta: ${offeringName}
- Ubicación: ${locationScope || 'Regional'}
- Objetivo: ${commercialObjective || 'Captar compradores calificados'}
- Perfil: ${profileMode === 'emprendedor' ? 'Emprendedor (cercano y claro)' : 'Empresa (corporativo y orientado a conversión)'}

Incluí copia principal, variante A/B, guion breve de video/reels, titular de landing page y revisión de políticas de Meta Ads (evitando promesas económicas garantizadas o atributos personales discriminatorios).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              headline: { type: Type.STRING },
              primaryCopy: { type: Type.STRING },
              variantBCopy: { type: Type.STRING },
              videoScript: { type: Type.STRING },
              landingHeadline: { type: Type.STRING },
              policyCheckStatus: { type: Type.STRING },
              policyNotes: { type: Type.STRING },
            },
            required: [
              'title',
              'headline',
              'primaryCopy',
              'variantBCopy',
              'videoScript',
              'landingHeadline',
              'policyCheckStatus',
              'policyNotes',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar la creatividad.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        creative: {
          title: ensureMinLen(parsed.title, 2, `Pieza ${offeringName || sectorName}`, 140),
          headline: clampInput(parsed.headline, 180),
          primaryCopy: clampInput(parsed.primaryCopy, 2000),
          variantBCopy: clampInput(parsed.variantBCopy, 2000),
          videoScript: clampInput(parsed.videoScript, 2500),
          landingHeadline: clampInput(parsed.landingHeadline, 200),
          policyCheckStatus:
            clampInput(parsed.policyCheckStatus, 24).toLowerCase() === 'observaciones'
              ? 'observaciones'
              : 'conforme',
          policyNotes: clampInput(parsed.policyNotes, 1000),
        },
      });
    } catch (error) {
      console.error('Error en /api/ads/generate:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar anuncios.',
      });
    }
  });

  // Phase 8: Profitability Intelligence grounded strictly in real org metrics
  app.post('/api/analytics/insights', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const summaryStats = clampInput(body.summaryStats, 3000);
      if (!summaryStats) {
        res.status(400).json({ error: 'Faltan métricas registradas para analizar.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analizá exclusivamente estas métricas reales registradas por la organización en GELOB y proponé acciones prácticas en español (sin inventar datos faltantes; si no hay gasto o ventas cerradas suficientes, indicá exactamente qué registrar primero):\n\n${summaryStats}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: { type: Type.STRING },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              dataGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['diagnosis', 'recommendations', 'dataGaps'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se recibió diagnóstico de rentabilidad.' });
        return;
      }

      res.json({ insights: JSON.parse(rawText) });
    } catch (error) {
      console.error('Error en /api/analytics/insights:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo analizar la rentabilidad en este momento.',
      });
    }
  });

  // Phase 9: Specialized Multi-Agent Evaluation (Human-Approval Gated)
  app.post('/api/automations/evaluate', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const orgContext = clampInput(body.orgContext, 3000);
      const autonomyMode = clampInput(body.autonomyMode, 40) || 'supervisado';
      const globalEmergencyPause = Boolean(body.globalEmergencyPause);
      if (!orgContext) {
        res.status(400).json({ error: 'Falta contexto de la organización para evaluar.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Director General de Marketing de GELOB coordinando a los 22 agentes especializados (investigacion, competencia, estrategia_comercial, google_ads, meta_ads, media_buyer, segmentacion, captacion, calificacion, capacidad_economica, ventas_conversion, copywriter, diseno_creativo, video_audiovisual, landing_pages, seo, datos_metricas, atribucion, automatizaciones, crm_admin, remarketing, cumplimiento_politicas).
Estado actual de la organización:
${orgContext}
Modo de autonomía activo: ${autonomyMode}
Pausa global de emergencia: ${globalEmergencyPause ? 'ACTIVADA (no proponer ejecuciones de pauta)' : 'Inactiva'}

Instrucciones:
1. Verificá coherencia entre agentes (por ejemplo, que pauta, copies y calificación respeten el capital mínimo y políticas, sin contradicciones).
2. Devolvé "directorSummary" (validación del Director General), "contradictionsChecked" (lista breve de chequeos realizados entre áreas) y exactamente 4 propuestas concretas ("proposals") asignando a cada una el "agentType" exacto de la lista anterior.
3. Marcá requiresSpendPermission: true si implica inversión, publicación o cambio de presupuesto.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              directorSummary: { type: Type.STRING },
              contradictionsChecked: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              proposals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    agentType: { type: Type.STRING },
                    title: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    requiresSpendPermission: { type: Type.BOOLEAN },
                  },
                  required: ['agentType', 'title', 'rationale', 'requiresSpendPermission'],
                },
              },
            },
            required: ['directorSummary', 'contradictionsChecked', 'proposals'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudieron generar propuestas de agentes.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        directorSummary?: unknown;
        contradictionsChecked?: unknown;
        proposals?: Array<Record<string, unknown>>;
      };
      const proposals = Array.isArray(parsed.proposals)
        ? parsed.proposals.slice(0, 5).map((p, idx) => ({
            agentType: normalizeAgentType(p.agentType),
            title: ensureMinLen(p.title, 2, `Acción sugerida #${idx + 1}`, 160),
            rationale: clampInput(p.rationale, 800),
            requiresSpendPermission: Boolean(p.requiresSpendPermission),
          }))
        : [];
      const contradictionsChecked = Array.isArray(parsed.contradictionsChecked)
        ? parsed.contradictionsChecked.map((c) => clampInput(c, 220)).filter(Boolean).slice(0, 6)
        : [];

      res.json({
        directorSummary: clampInput(parsed.directorSummary, 800),
        contradictionsChecked,
        proposals,
      });
    } catch (error) {
      console.error('Error en /api/automations/evaluate:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo ejecutar la evaluación de agentes.',
      });
    }
  });

  // Franchise Dossier Analyzer: Detects underlying sector & builds potable-lead campaign
  app.post('/api/franchises/analyze-dossier', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Autenticación verificada requerida para analizar dossiers de franquicias.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const franchiseNameHint = clampInput(body.franchiseNameHint, 140);
      const sourceFileName = clampInput(body.sourceFileName, 180) || 'dossier-franquicia';
      const dossierText = clampInput(body.dossierText, 30000);
      const pdfBase64 =
        typeof body.pdfBase64 === 'string' && body.pdfBase64.length <= 6_500_000
          ? body.pdfBase64.trim()
          : '';
      const defaultCurrency = clampInput(body.currency, 10) || 'USD';

      if (!dossierText && !pdfBase64) {
        res.status(400).json({
          error:
            'Cargá un archivo de dossier (PDF, TXT o Markdown) o pegá el contenido de la franquicia antes de analizar.',
        });
        return;
      }

      const textPrompt = `Analizá este dossier de franquicia comercial para GELOB.
Nombre sugerido (si aplica): ${franchiseNameHint || 'Extraer del dossier'}
Archivo fuente: ${sourceFileName}
Moneda de referencia por defecto si no figura otra: ${defaultCurrency}

Instrucciones obligatorias:
1. Distinguí el RUBRO REAL de actividad al que pertenece esta franquicia y asignalo a UNO de estos sectorId exactos:
   "inmobiliario", "automotor", "gastronomia", "construccion", "salud", "belleza-estetica", "educacion", "tecnologia", "industria", "comercio", "distribucion", "mayoristas", "turismo", "servicios-profesionales", "servicios-empresariales", "agricultura", "franquicias", "personalizado".
   (Nota: elegí el rubro operativo específico del negocio de la franquicia, por ejemplo "gastronomia" si es cafetería o hamburguesería, "salud" si es óptica o clínica, "belleza-estetica" si es estética, "educacion" si es instituto, etc., e indicá el subrubro exacto en detectedSubSector).
2. Extraé el rango de inversión/capital mínimo y máximo que necesita el candidato (investmentMin, investmentMax en formato numérico simple como "45000" o "120000") y la moneda (USD, ARS, EUR, MXN o BRL).
3. Definí criterios estrictos para generar LEADS POTABLES (inversores o franquiciados con capital real compatible, experiencia o dedicación y zona disponible), separando señales de descarte (curiosos sin capital).
4. Armá la campaña publicitaria específica para esa franquicia (título, formato recomendado "feed" | "reels" | "carrusel" | "whatsapp", titular, texto principal, variante B A/B, guion de video/reels, titular de landing page, revisión previa de políticas de Meta evitando promesas garantizadas de rentabilidad, y presupuesto diario sugerido).
${dossierText ? `\nContenido del dossier:\n${dossierText}` : ''}`;

      const contents = pdfBase64
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: pdfBase64,
                },
              },
              { text: textPrompt },
            ],
          }
        : textPrompt;

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction:
            'Sos el especialista en expansión de franquicias, detección de rubro y captación de inversores calificados de GELOB. Respondé siempre en español claro y sin promesas financieras garantizadas.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              franchiseName: { type: Type.STRING },
              detectedSectorId: { type: Type.STRING },
              detectedSectorName: { type: Type.STRING },
              detectedSubSector: { type: Type.STRING },
              currency: { type: Type.STRING },
              investmentMin: { type: Type.STRING },
              investmentMax: { type: Type.STRING },
              territoryScope: { type: Type.STRING },
              valueProposition: { type: Type.STRING },
              idealInvestorProfile: { type: Type.STRING },
              disqualificationSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
              qualificationQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              campaignPackage: {
                type: Type.OBJECT,
                properties: {
                  campaignName: { type: Type.STRING },
                  recommendedFormat: { type: Type.STRING },
                  recommendedChannel: { type: Type.STRING },
                  dailyBudgetSuggestion: { type: Type.NUMBER },
                  segmentationAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
                  headline: { type: Type.STRING },
                  primaryCopy: { type: Type.STRING },
                  variantBCopy: { type: Type.STRING },
                  videoScript: { type: Type.STRING },
                  landingHeadline: { type: Type.STRING },
                  policyCheckStatus: { type: Type.STRING },
                  policyNotes: { type: Type.STRING },
                },
                required: [
                  'campaignName',
                  'recommendedFormat',
                  'recommendedChannel',
                  'dailyBudgetSuggestion',
                  'segmentationAngles',
                  'headline',
                  'primaryCopy',
                  'variantBCopy',
                  'videoScript',
                  'landingHeadline',
                  'policyCheckStatus',
                  'policyNotes',
                ],
              },
            },
            required: [
              'franchiseName',
              'detectedSectorId',
              'detectedSectorName',
              'detectedSubSector',
              'currency',
              'investmentMin',
              'investmentMax',
              'territoryScope',
              'valueProposition',
              'idealInvestorProfile',
              'disqualificationSignals',
              'qualificationQuestions',
              'campaignPackage',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'No se pudo extraer la estructura del dossier de franquicia.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const rawPkg =
        parsed.campaignPackage && typeof parsed.campaignPackage === 'object'
          ? (parsed.campaignPackage as Record<string, unknown>)
          : {};
      const cleanList = (arr: unknown, maxItemLen: number): string[] =>
        Array.isArray(arr)
          ? arr.map((v) => clampInput(v, maxItemLen)).filter(Boolean).slice(0, 10)
          : [];

      const safeName = ensureMinLen(
        parsed.franchiseName,
        2,
        franchiseNameHint || 'Franquicia sin nombre',
        140,
      );

      res.json({
        dossier: {
          franchiseName: safeName,
          sourceFileName,
          detectedSectorId: normalizeSectorId(parsed.detectedSectorId, 'franquicias'),
          detectedSectorName: ensureMinLen(parsed.detectedSectorName, 2, 'Franquicias', 120),
          detectedSubSector: clampInput(parsed.detectedSubSector, 120) || 'Operación comercial',
          currency: normalizeCurrency(parsed.currency, defaultCurrency),
          investmentMin: clampInput(parsed.investmentMin, 40),
          investmentMax: clampInput(parsed.investmentMax, 40),
          territoryScope: clampInput(parsed.territoryScope, 160),
          valueProposition: clampInput(parsed.valueProposition, 1500),
          idealInvestorProfile: clampInput(parsed.idealInvestorProfile, 1200),
          disqualificationSignals: cleanList(parsed.disqualificationSignals, 200),
          qualificationQuestions: cleanList(parsed.qualificationQuestions, 240),
          campaignPackage: {
            campaignName: ensureMinLen(rawPkg.campaignName, 2, `Campaña ${safeName}`, 120),
            recommendedFormat: normalizeCreativeFormat(rawPkg.recommendedFormat),
            recommendedChannel: normalizeCampaignChannel(rawPkg.recommendedChannel),
            dailyBudgetSuggestion: Math.max(1, Number(rawPkg.dailyBudgetSuggestion || 25)),
            segmentationAngles: cleanList(rawPkg.segmentationAngles, 180),
            headline: clampInput(rawPkg.headline, 180),
            primaryCopy: clampInput(rawPkg.primaryCopy, 2000),
            variantBCopy: clampInput(rawPkg.variantBCopy, 2000),
            videoScript: clampInput(rawPkg.videoScript, 2500),
            landingHeadline: clampInput(rawPkg.landingHeadline, 200),
            policyCheckStatus:
              clampInput(rawPkg.policyCheckStatus, 24).toLowerCase() === 'observaciones'
                ? 'observaciones'
                : 'conforme',
            policyNotes: clampInput(rawPkg.policyNotes, 1000),
          },
        },
      });
    } catch (error) {
      console.error('Error en /api/franchises/analyze-dossier:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo analizar el dossier de la franquicia.',
      });
    }
  });

  // Section 32: Universal Multi-Format Document Intelligence, Economic Extraction & Form Generator
  app.post('/api/documents/analyze', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Autenticación verificada requerida para analizar documentación comercial.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawFiles = Array.isArray(body.files) ? body.files.slice(0, 6) : [];
      const userNotes = clampInput(body.userNotes, 4000);
      const defaultCurrency = normalizeCurrency(body.defaultCurrency, 'USD');
      const existingTaxonomy = Array.isArray(body.existingTaxonomy)
        ? body.existingTaxonomy.slice(0, 25)
        : [];
      const existingOpportunity =
        body.existingOpportunity && typeof body.existingOpportunity === 'object'
          ? (body.existingOpportunity as Record<string, unknown>)
          : null;

      if (rawFiles.length === 0 && !userNotes) {
        res.status(400).json({
          error: 'Subí al menos un archivo (PDF, Word, Excel, PowerPoint, imagen o texto) o describí el contenido.',
        });
        return;
      }

      let totalBase64Bytes = 0;
      const docInputs: UploadedDocumentInput[] = [];
      for (const rawFile of rawFiles) {
        if (!rawFile || typeof rawFile !== 'object') continue;
        const f = rawFile as Record<string, unknown>;
        const base64Data = typeof f.base64Data === 'string' ? f.base64Data.trim() : '';
        const textPreview = typeof f.textPreview === 'string' ? f.textPreview.trim() : '';
        totalBase64Bytes += base64Data.length;
        if (totalBase64Bytes > 20_000_000) {
          res.status(400).json({
            error: 'El tamaño conjunto de los archivos supera el máximo permitido (15 MB netos por lote). Subilos en lotes más pequeños.',
          });
          return;
        }
        docInputs.push({
          fileName: clampInput(f.fileName, 180) || `documento_${docInputs.length + 1}`,
          mimeType: clampInput(f.mimeType, 120),
          base64Data,
          textPreview,
        });
      }

      const parsedDocs = await Promise.all(docInputs.map((d) => parseUploadedDocument(d)));

      const taxonomySummary = existingTaxonomy
        .map((item) => {
          if (!item || typeof item !== 'object') return '';
          const rec = item as Record<string, unknown>;
          const subs = Array.isArray(rec.subSectors)
            ? rec.subSectors.map((s) => clampInput(s, 80)).filter(Boolean).join(', ')
            : '';
          return `- ${clampInput(rec.id, 64)} (${clampInput(rec.name, 80)}): ${subs}`;
        })
        .filter(Boolean)
        .join('\n');

      const existingOppText = existingOpportunity
        ? `OPORTUNIDAD EXISTENTE SELECCIONADA PARA COMPARAR VERSIONES:
- id: ${clampInput(existingOpportunity.id, 128)}
- título: ${clampInput(existingOpportunity.title, 140)}
- tipo: ${clampInput(existingOpportunity.opportunityType, 40)}
- sectorId: ${clampInput(existingOpportunity.sectorId, 64)} / subSector: ${clampInput(existingOpportunity.subSector, 120)}
- moneda: ${clampInput(existingOpportunity.currency, 10)}
- precio venta: ${Number(existingOpportunity.salePrice || 0)}
- inversión inicial: ${Number(existingOpportunity.initialInvestment || 0)}
- capital mínimo obligatorio: ${Number(existingOpportunity.mandatoryMinimumCapital || 0)}
- inversión máxima: ${Number(existingOpportunity.maximumInvestment || 0)}
- financiación: ${existingOpportunity.financingAvailable ? 'Sí' : 'No'} (${clampInput(existingOpportunity.financingConditions, 240)})
- ubicación: ${clampInput(existingOpportunity.locationScope, 160)}
- requisitos obligatorios: ${Array.isArray(existingOpportunity.mandatoryRequirements) ? existingOpportunity.mandatoryRequirements.map((r) => clampInput(r, 120)).join('; ') : ''}`
        : 'No se seleccionó oportunidad previa (es un análisis inicial / nuevo).';

      const textCorpus = parsedDocs
        .map((doc, idx) => {
          const header = `=== ARCHIVO ${idx + 1}: ${doc.fileName} (${doc.documentType}, ~${doc.pageOrSlideEstimate} pág/hojas/diapositivas) ===`;
          if (doc.inlinePart) {
            return `${header}\n[Adjunto multimodal completo enviado para lectura integral y OCR de texto, tablas, gráficos e imágenes]${doc.extractedText ? `\nNotas extra: ${doc.extractedText}` : ''}`;
          }
          return `${header}\n${doc.extractedText}`;
        })
        .join('\n\n')
        .slice(0, 90000);

      const analysisPrompt = `Analizá de forma integral y sin omitir ninguna página, hoja, diapositiva ni tabla los documentos subidos a GELOB.
Moneda de referencia por defecto si el documento omite moneda: ${defaultCurrency}.
Notas adicionales del usuario: ${userNotes || 'Sin notas adicionales.'}

CATÁLOGO JERÁRQUICO EXISTENTE DE RUBROS Y SUBRUBROS:
${taxonomySummary || 'Usar los 18 rubros base de GELOB o proponer uno nuevo si corresponde.'}

${existingOppText}

CONTENIDO EXTRAÍDO DE ARCHIVOS DE TEXTO/OFFICE/PLANILLAS:
${textCorpus}

INSTRUCCIONES CRÍTICAS (SECCIÓN 32):
1. LECTURA INTEGRAL Y OCR: Leé todo el contenido (PDF completo, imágenes escaneadas, hojas de cálculo, diapositivas y tablas). No te limites al título o primera página.
2. PROVENANCIA POR DATO (provenance): Cada dato clave (precios, inversión, canon, requisitos, zona, condiciones) debe indicar en qué archivo exacto (sourceFileName) y sección/página/hoja/diapositiva (sectionOrLocation) apareció, más verificationType ("confirmado_documento" | "calculado_compatible" | "pendiente_confirmacion").
3. RUBRO Y SUBRUBRO (taxonomyClassification): Identificá sectorId (preferentemente del catálogo existente o un slug claro si isNewSectorProposal=true), sectorName, subSector, subSectorSuggestions (2 a 5 opciones probables), confidence ("alta"|"media"|"baja"), requiresConfirmation (true si hay ambigüedad o confianza no alta), confirmationPrompt, y opportunityType ("producto"|"servicio"|"negocio"|"franquicia"|"proyecto"|"inmueble"|"otro"). No decidas de forma rígida por una sola palabra aislada.
4. ECONOMÍA RIGUROSA (economicExtraction):
   - No sumes dos veces montos ya incluidos (si un dossier dice "Inversión total USD 60.000 incluye canon USD 15.000", NO sumes 60.000 + 15.000; aclaralo en doubleCountWarning).
   - No confundas facturación estimada con ganancia/rentabilidad.
   - Aclará en nonGuaranteeNotice que toda proyección es estimativa y nunca garantizada.
   - Si falta moneda, fecha de actualización, capital de trabajo o hay duda sobre equipamiento incluido, listalo en unconfirmedOrMissingEconomics y en contradictionsAndErrors.
5. DETECCIÓN DE CONTRADICCIONES (contradictionsAndErrors): Si hay montos distintos entre documentos o secciones, moneda ausente, fecha de precios ausente, inversión inicial vs total confusa o falta capital de trabajo, reportalo explícitamente sin inventar ni elegir arbitrariamente.
6. FORMULARIO INTELIGENTE Y FILTROS (smartFormBlueprint + adaptiveScoringBlueprint):
   - Generá preguntas adaptadas al tipo real de oportunidad (no preguntes cosas de franquicia para un auto o servicio profesional).
   - Incluí reglas condicionales que distingan liquidez (capital suficiente hoy, capital parcial, financiación aprobada vs en trámite, no cumple, desconoce monto).
   - Ajustá weights (LeadScoringWeights: economicCapacity, realInterest, requirementsMatch, purchaseUrgency, dataCoherence, locationAndConsent) sumando exactamente 100 según el tipo de venta.
   - Generá automaticFilters con tiers "excluyente" | "importante" | "preferencia".
7. COMPARACIÓN DE VERSIONES (versionDiff): Si se informó una oportunidad existente arriba, compará campo por campo y listá cambios, impacto y activos afectados; caso contrario devolvé isNewVersion=false y changesDetected=[].`;

      const parts: Array<Record<string, unknown>> = [];
      for (const doc of parsedDocs) {
        if (doc.inlinePart) {
          parts.push({
            inlineData: {
              mimeType: doc.inlinePart.mimeType,
              data: doc.inlinePart.data,
            },
          });
        }
      }
      parts.push({ text: analysisPrompt });

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts: parts as never },
        config: {
          systemInstruction:
            'Sos el Motor de Inteligencia Documental y Análisis Económico-Comercial de GELOB. Extraés hechos con trazabilidad de página/archivo, detectás contradicciones entre documentos, nunca inventás precios ni prometés rentabilidades garantizadas, y preparás fichas, formularios y scoring adaptados para revisión humana.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              analyzedFiles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fileName: { type: Type.STRING },
                    documentType: { type: Type.STRING },
                    pageOrSlideEstimate: { type: Type.NUMBER },
                    keyFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
                    usedOcr: { type: Type.BOOLEAN },
                  },
                  required: ['fileName', 'documentType', 'pageOrSlideEstimate', 'keyFindings', 'usedOcr'],
                },
              },
              taxonomyClassification: {
                type: Type.OBJECT,
                properties: {
                  sectorId: { type: Type.STRING },
                  sectorName: { type: Type.STRING },
                  subSector: { type: Type.STRING },
                  subSectorSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  isNewSectorProposal: { type: Type.BOOLEAN },
                  confidence: { type: Type.STRING },
                  requiresConfirmation: { type: Type.BOOLEAN },
                  confirmationPrompt: { type: Type.STRING },
                  opportunityType: { type: Type.STRING },
                },
                required: [
                  'sectorId',
                  'sectorName',
                  'subSector',
                  'subSectorSuggestions',
                  'isNewSectorProposal',
                  'confidence',
                  'requiresConfirmation',
                  'confirmationPrompt',
                  'opportunityType',
                ],
              },
              economicExtraction: {
                type: Type.OBJECT,
                properties: {
                  currency: { type: Type.STRING },
                  updatedDate: { type: Type.STRING },
                  hasSufficientCompatibleData: { type: Type.BOOLEAN },
                  doubleCountWarning: { type: Type.STRING },
                  acquisitionPrice: { type: Type.NUMBER },
                  initialInvestment: { type: Type.NUMBER },
                  totalInvestmentMin: { type: Type.NUMBER },
                  totalInvestmentMax: { type: Type.NUMBER },
                  entryFeeCanon: { type: Type.STRING },
                  equipmentCost: { type: Type.STRING },
                  buildoutCost: { type: Type.STRING },
                  initialStockCost: { type: Type.STRING },
                  workingCapital: { type: Type.STRING },
                  royalties: { type: Type.STRING },
                  adFundCanon: { type: Type.STRING },
                  monthlyCosts: { type: Type.STRING },
                  estimatedRevenue: { type: Type.STRING },
                  estimatedProfitability: { type: Type.STRING },
                  paybackPeriod: { type: Type.STRING },
                  ownCapitalRequired: { type: Type.NUMBER },
                  financingAvailable: { type: Type.BOOLEAN },
                  financingConditions: { type: Type.STRING },
                  additionalCosts: { type: Type.STRING },
                  operatingExpensesEstimated: { type: Type.STRING },
                  sectorSpecificTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
                  unconfirmedOrMissingEconomics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  nonGuaranteeNotice: { type: Type.STRING },
                },
                required: [
                  'currency',
                  'updatedDate',
                  'hasSufficientCompatibleData',
                  'doubleCountWarning',
                  'acquisitionPrice',
                  'initialInvestment',
                  'totalInvestmentMin',
                  'totalInvestmentMax',
                  'ownCapitalRequired',
                  'financingAvailable',
                  'financingConditions',
                  'unconfirmedOrMissingEconomics',
                  'nonGuaranteeNotice',
                ],
              },
              commercialCard: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  brandOrCompany: { type: Type.STRING },
                  description: { type: Type.STRING },
                  mainFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
                  locationScope: { type: Type.STRING },
                  commercialConditions: { type: Type.STRING },
                  mandatoryRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  negotiableRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  desirableRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  benefits: { type: Type.ARRAY, items: { type: Type.STRING } },
                  targetAudience: { type: Type.STRING },
                  differentiators: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mediaNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
                  pendingConfirmations: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'title',
                  'brandOrCompany',
                  'description',
                  'mainFeatures',
                  'locationScope',
                  'commercialConditions',
                  'mandatoryRequirements',
                  'benefits',
                  'targetAudience',
                  'differentiators',
                  'pendingConfirmations',
                ],
              },
              provenance: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fieldLabel: { type: Type.STRING },
                    extractedValue: { type: Type.STRING },
                    sourceFileName: { type: Type.STRING },
                    sectionOrLocation: { type: Type.STRING },
                    verificationType: { type: Type.STRING },
                  },
                  required: ['fieldLabel', 'extractedValue', 'sourceFileName', 'sectionOrLocation', 'verificationType'],
                },
              },
              contradictionsAndErrors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    category: { type: Type.STRING },
                    description: { type: Type.STRING },
                    conflictingValues: { type: Type.ARRAY, items: { type: Type.STRING } },
                    resolutionQuestion: { type: Type.STRING },
                  },
                  required: ['id', 'severity', 'category', 'description', 'conflictingValues', 'resolutionQuestion'],
                },
              },
              smartFormBlueprint: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  introMessage: { type: Type.STRING },
                  showMinimumInvestment: { type: Type.BOOLEAN },
                  minimumInvestmentDisplay: { type: Type.STRING },
                  questions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  conditionalRules: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        triggerQuestion: { type: Type.STRING },
                        triggerOperator: { type: Type.STRING },
                        triggerValue: { type: Type.STRING },
                        actionLabel: { type: Type.STRING },
                      },
                      required: ['triggerQuestion', 'triggerOperator', 'triggerValue', 'actionLabel'],
                    },
                  },
                  requireEmailValidation: { type: Type.BOOLEAN },
                  requirePhoneValidation: { type: Type.BOOLEAN },
                },
                required: [
                  'title',
                  'introMessage',
                  'showMinimumInvestment',
                  'minimumInvestmentDisplay',
                  'questions',
                  'conditionalRules',
                  'requireEmailValidation',
                  'requirePhoneValidation',
                ],
              },
              adaptiveScoringBlueprint: {
                type: Type.OBJECT,
                properties: {
                  weights: {
                    type: Type.OBJECT,
                    properties: {
                      economicCapacity: { type: Type.NUMBER },
                      realInterest: { type: Type.NUMBER },
                      requirementsMatch: { type: Type.NUMBER },
                      purchaseUrgency: { type: Type.NUMBER },
                      dataCoherence: { type: Type.NUMBER },
                      locationAndConsent: { type: Type.NUMBER },
                    },
                    required: [
                      'economicCapacity',
                      'realInterest',
                      'requirementsMatch',
                      'purchaseUrgency',
                      'dataCoherence',
                      'locationAndConsent',
                    ],
                  },
                  tierThresholdsSummary: { type: Type.STRING },
                  specificCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
                  automaticFilters: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        tier: { type: Type.STRING },
                        label: { type: Type.STRING },
                        expectedRule: { type: Type.STRING },
                        rationale: { type: Type.STRING },
                      },
                      required: ['tier', 'label', 'expectedRule', 'rationale'],
                    },
                  },
                  notes: { type: Type.STRING },
                },
                required: ['weights', 'tierThresholdsSummary', 'specificCriteria', 'automaticFilters', 'notes'],
              },
            },
            required: [
              'title',
              'analyzedFiles',
              'taxonomyClassification',
              'economicExtraction',
              'commercialCard',
              'provenance',
              'contradictionsAndErrors',
              'smartFormBlueprint',
              'adaptiveScoringBlueprint',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'El motor de lectura no devolvió contenido estructurado para los documentos enviados.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const cleanStrList = (arr: unknown, maxItems = 12, maxLen = 240): string[] =>
        Array.isArray(arr)
          ? arr.map((v) => clampInput(v, maxLen)).filter(Boolean).slice(0, maxItems)
          : [];

      const rawTax =
        parsed.taxonomyClassification && typeof parsed.taxonomyClassification === 'object'
          ? (parsed.taxonomyClassification as Record<string, unknown>)
          : {};
      const rawEcon =
        parsed.economicExtraction && typeof parsed.economicExtraction === 'object'
          ? (parsed.economicExtraction as Record<string, unknown>)
          : {};
      const rawCard =
        parsed.commercialCard && typeof parsed.commercialCard === 'object'
          ? (parsed.commercialCard as Record<string, unknown>)
          : {};
      const rawForm =
        parsed.smartFormBlueprint && typeof parsed.smartFormBlueprint === 'object'
          ? (parsed.smartFormBlueprint as Record<string, unknown>)
          : {};
      const rawScore =
        parsed.adaptiveScoringBlueprint && typeof parsed.adaptiveScoringBlueprint === 'object'
          ? (parsed.adaptiveScoringBlueprint as Record<string, unknown>)
          : {};

      const validTypes = new Set(['producto', 'servicio', 'negocio', 'franquicia', 'proyecto', 'inmueble', 'otro']);
      const rawType = clampInput(rawTax.opportunityType, 40).toLowerCase();
      const oppType = validTypes.has(rawType) ? rawType : 'otro';

      const rawConf = clampInput(rawTax.confidence, 20).toLowerCase();
      const confidence = rawConf === 'alta' || rawConf === 'baja' ? rawConf : 'media';

      const analyzedFiles = Array.isArray(parsed.analyzedFiles) && parsed.analyzedFiles.length > 0
        ? parsed.analyzedFiles.slice(0, 6).map((af, idx) => {
            const item = af && typeof af === 'object' ? (af as Record<string, unknown>) : {};
            return {
              fileName: clampInput(item.fileName, 180) || parsedDocs[idx]?.fileName || `archivo_${idx + 1}`,
              documentType: clampInput(item.documentType, 100) || parsedDocs[idx]?.documentType || 'Documento',
              pageOrSlideEstimate: Math.max(1, Math.round(Number(item.pageOrSlideEstimate || parsedDocs[idx]?.pageOrSlideEstimate || 1))),
              keyFindings: cleanStrList(item.keyFindings, 8, 220),
              usedOcr: Boolean(item.usedOcr ?? parsedDocs[idx]?.usedOcrLikely),
            };
          })
        : parsedDocs.map((d) => ({
            fileName: d.fileName,
            documentType: d.documentType,
            pageOrSlideEstimate: d.pageOrSlideEstimate,
            keyFindings: ['Lectura completa realizada'],
            usedOcr: d.usedOcrLikely,
          }));

      const rawWeights =
        rawScore.weights && typeof rawScore.weights === 'object'
          ? (rawScore.weights as Record<string, unknown>)
          : {};
      const wEco = Math.max(5, Math.round(Number(rawWeights.economicCapacity ?? 35)));
      const wInt = Math.max(5, Math.round(Number(rawWeights.realInterest ?? 20)));
      const wReq = Math.max(5, Math.round(Number(rawWeights.requirementsMatch ?? 20)));
      const wUrg = Math.max(0, Math.round(Number(rawWeights.purchaseUrgency ?? 10)));
      const wCoh = Math.max(0, Math.round(Number(rawWeights.dataCoherence ?? 10)));
      const wLoc = Math.max(0, Math.round(Number(rawWeights.locationAndConsent ?? 5)));
      const wSum = wEco + wInt + wReq + wUrg + wCoh + wLoc || 100;
      const weights = {
        economicCapacity: Math.round((wEco / wSum) * 100),
        realInterest: Math.round((wInt / wSum) * 100),
        requirementsMatch: Math.round((wReq / wSum) * 100),
        purchaseUrgency: Math.round((wUrg / wSum) * 100),
        dataCoherence: Math.round((wCoh / wSum) * 100),
        locationAndConsent: Math.round((wLoc / wSum) * 100),
      };
      const adjustedSum =
        weights.economicCapacity +
        weights.realInterest +
        weights.requirementsMatch +
        weights.purchaseUrgency +
        weights.dataCoherence +
        weights.locationAndConsent;
      weights.economicCapacity += 100 - adjustedSum;

      const validContradictionCats = new Set([
        'montos_diferentes',
        'moneda_faltante',
        'fecha_faltante',
        'equipamiento_ambiguo',
        'capital_trabajo_faltante',
        'inversion_inicial_vs_total',
        'requisito_ambiguo',
      ]);

      const contradictions = Array.isArray(parsed.contradictionsAndErrors)
        ? parsed.contradictionsAndErrors.slice(0, 15).map((c, idx) => {
            const item = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
            const cat = clampInput(item.category, 60);
            return {
              id: clampInput(item.id, 64) || `c_${idx + 1}`,
              severity: clampInput(item.severity, 20) === 'critica' ? 'critica' : 'advertencia',
              category: validContradictionCats.has(cat) ? cat : 'requisito_ambiguo',
              description: clampInput(item.description, 400),
              conflictingValues: cleanStrList(item.conflictingValues, 6, 160),
              resolutionQuestion: clampInput(item.resolutionQuestion, 240),
              resolved: false,
              resolutionNote: '',
            };
          })
        : [];

      const provenance = Array.isArray(parsed.provenance)
        ? parsed.provenance.slice(0, 25).map((p) => {
            const item = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
            const vt = clampInput(item.verificationType, 40);
            return {
              fieldLabel: clampInput(item.fieldLabel, 120),
              extractedValue: clampInput(item.extractedValue, 240),
              sourceFileName: clampInput(item.sourceFileName, 180) || analyzedFiles[0]?.fileName || 'Documento',
              sectionOrLocation: clampInput(item.sectionOrLocation, 140) || 'Contenido general',
              verificationType:
                vt === 'calculado_compatible' || vt === 'pendiente_confirmacion'
                  ? vt
                  : 'confirmado_documento',
            };
          })
        : [];

      const safeTitle = ensureMinLen(
        parsed.title || rawCard.title,
        2,
        analyzedFiles[0]?.fileName || 'Análisis documental comercial',
        160,
      );

      res.json({
        analysis: {
          title: safeTitle,
          analyzedFiles,
          taxonomyClassification: {
            sectorId: clampInput(rawTax.sectorId, 64) || 'personalizado',
            sectorName: ensureMinLen(rawTax.sectorName, 2, 'Rubro detectado', 120),
            subSector: clampInput(rawTax.subSector, 120),
            subSectorSuggestions: cleanStrList(rawTax.subSectorSuggestions, 6, 120),
            isNewSectorProposal: Boolean(rawTax.isNewSectorProposal),
            confidence,
            requiresConfirmation: Boolean(rawTax.requiresConfirmation || confidence !== 'alta'),
            confirmationPrompt:
              clampInput(rawTax.confirmationPrompt, 300) ||
              'Confirmá si el rubro y subrubro detectados representan exactamente tu oferta comercial.',
            opportunityType: oppType,
          },
          economicExtraction: {
            currency: normalizeCurrency(rawEcon.currency, defaultCurrency),
            updatedDate: clampInput(rawEcon.updatedDate, 64),
            hasSufficientCompatibleData: Boolean(rawEcon.hasSufficientCompatibleData ?? true),
            doubleCountWarning: clampInput(rawEcon.doubleCountWarning, 360),
            acquisitionPrice: Math.max(0, Number(rawEcon.acquisitionPrice || 0)),
            initialInvestment: Math.max(0, Number(rawEcon.initialInvestment || 0)),
            totalInvestmentMin: Math.max(0, Number(rawEcon.totalInvestmentMin || 0)),
            totalInvestmentMax: Math.max(0, Number(rawEcon.totalInvestmentMax || 0)),
            entryFeeCanon: clampInput(rawEcon.entryFeeCanon, 160),
            equipmentCost: clampInput(rawEcon.equipmentCost, 160),
            buildoutCost: clampInput(rawEcon.buildoutCost, 160),
            initialStockCost: clampInput(rawEcon.initialStockCost, 160),
            workingCapital: clampInput(rawEcon.workingCapital, 160),
            royalties: clampInput(rawEcon.royalties, 160),
            adFundCanon: clampInput(rawEcon.adFundCanon, 160),
            monthlyCosts: clampInput(rawEcon.monthlyCosts, 180),
            estimatedRevenue: clampInput(rawEcon.estimatedRevenue, 180),
            estimatedProfitability: clampInput(rawEcon.estimatedProfitability, 180),
            paybackPeriod: clampInput(rawEcon.paybackPeriod, 120),
            ownCapitalRequired: Math.max(0, Number(rawEcon.ownCapitalRequired || 0)),
            financingAvailable: Boolean(rawEcon.financingAvailable),
            financingConditions: clampInput(rawEcon.financingConditions, 400),
            additionalCosts: clampInput(rawEcon.additionalCosts, 320),
            operatingExpensesEstimated: clampInput(rawEcon.operatingExpensesEstimated, 320),
            sectorSpecificTerms: cleanStrList(rawEcon.sectorSpecificTerms, 10, 200),
            unconfirmedOrMissingEconomics: cleanStrList(rawEcon.unconfirmedOrMissingEconomics, 12, 220),
            nonGuaranteeNotice:
              clampInput(rawEcon.nonGuaranteeNotice, 360) ||
              'Los ingresos o rentabilidades proyectadas en documentación comercial son estimaciones orientativas y no constituyen garantía de resultado.',
          },
          commercialCard: {
            title: ensureMinLen(rawCard.title, 2, safeTitle, 140),
            brandOrCompany: clampInput(rawCard.brandOrCompany, 140),
            description: clampInput(rawCard.description, 1500),
            mainFeatures: cleanStrList(rawCard.mainFeatures, 12, 220),
            locationScope: clampInput(rawCard.locationScope, 160),
            commercialConditions: clampInput(rawCard.commercialConditions, 1000),
            mandatoryRequirements: cleanStrList(rawCard.mandatoryRequirements, 12, 240),
            negotiableRequirements: cleanStrList(rawCard.negotiableRequirements, 10, 240),
            desirableRequirements: cleanStrList(rawCard.desirableRequirements, 10, 240),
            benefits: cleanStrList(rawCard.benefits, 10, 220),
            targetAudience: clampInput(rawCard.targetAudience, 500),
            differentiators: cleanStrList(rawCard.differentiators, 10, 220),
            mediaNotes: cleanStrList(rawCard.mediaNotes, 10, 240),
            pendingConfirmations: cleanStrList(rawCard.pendingConfirmations, 12, 240),
          },
          provenance,
          contradictionsAndErrors: contradictions,
          smartFormBlueprint: {
            title: ensureMinLen(rawForm.title, 2, `Calificación · ${safeTitle}`, 140),
            introMessage:
              clampInput(rawForm.introMessage, 500) ||
              'Completá estos datos para validar compatibilidad, presupuesto y disponibilidad.',
            showMinimumInvestment: Boolean(rawForm.showMinimumInvestment ?? true),
            minimumInvestmentDisplay: clampInput(rawForm.minimumInvestmentDisplay, 120),
            questions: cleanStrList(rawForm.questions, 12, 240),
            conditionalRules: Array.isArray(rawForm.conditionalRules)
              ? rawForm.conditionalRules.slice(0, 10).map((r) => {
                  const item = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
                  const op = clampInput(item.triggerOperator, 30);
                  return {
                    triggerQuestion: clampInput(item.triggerQuestion, 180),
                    triggerOperator:
                      op === 'below_minimum' || op === 'equals' ? op : 'contains',
                    triggerValue: clampInput(item.triggerValue, 160),
                    actionLabel: clampInput(item.actionLabel, 180),
                  };
                })
              : [],
            requireEmailValidation: Boolean(rawForm.requireEmailValidation ?? true),
            requirePhoneValidation: Boolean(rawForm.requirePhoneValidation ?? true),
          },
          adaptiveScoringBlueprint: {
            weights,
            tierThresholdsSummary:
              clampInput(rawScore.tierThresholdsSummary, 320) ||
              'PREMIUM >= 82 con capital líquido/aprobado · Calificado >= 62 · En desarrollo >= 40 · No calificado < 40 o sin requisito obligatorio.',
            specificCriteria: cleanStrList(rawScore.specificCriteria, 10, 220),
            automaticFilters: Array.isArray(rawScore.automaticFilters)
              ? rawScore.automaticFilters.slice(0, 12).map((f) => {
                  const item = f && typeof f === 'object' ? (f as Record<string, unknown>) : {};
                  const tier = clampInput(item.tier, 20);
                  return {
                    tier:
                      tier === 'excluyente' || tier === 'preferencia'
                        ? tier
                        : 'importante',
                    label: clampInput(item.label, 140),
                    expectedRule: clampInput(item.expectedRule, 200),
                    rationale: clampInput(item.rationale, 240),
                  };
                })
              : [],
            notes: clampInput(rawScore.notes, 400),
          },
        },
      });
    } catch (error) {
      console.error('Error en /api/documents/analyze:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudieron analizar los documentos cargados.',
      });
    }
  });

  // Etapa 5: Google Ads Keyword & Measurement Planner
  app.post('/api/ads/keywords', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const offeringName = clampInput(body.offeringName, 160);
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const locationScope = clampInput(body.locationScope, 160) || 'Regional';
      const currency = normalizeCurrency(body.currency, 'USD');
      const mandatoryMinimumCapital = Number(body.mandatoryMinimumCapital || 0);
      const commercialObjective = clampInput(body.commercialObjective, 800);

      if (!offeringName && !commercialObjective) {
        res.status(400).json({ error: 'Indicá la oferta u objetivo antes de planificar palabras clave.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Especialista en Google Ads, SEO y Medición de GELOB.
Generá un plan de palabras clave de alta intención compradora y exclusión de curiosos sin capital para:
- Oferta: ${offeringName || 'General del rubro'}
- Rubro: ${sectorName}
- Ubicación: ${locationScope}
- Capital mínimo obligatorio: ${mandatoryMinimumCapital > 0 ? `${currency} ${mandatoryMinimumCapital}` : 'No informado'}
- Objetivo: ${commercialObjective || 'Captar compradores con capacidad económica real'}

Reglas:
1. highIntentKeywords: 10 palabras clave de intención comercial/transaccional en español (incluí formato de concordancia [exacta] o "frase").
2. negativeKeywords: 10 palabras clave negativas para bloquear buscadores de empleo, gratis, cursos, PDF gratis, curiosos sin capital.
3. adExtensions: 4 extensiones recomendadas (enlaces de sitio, textos destacados, llamada/formulario).
4. trackingPlan: 4 eventos recomendados para GA4, Google Tag Manager y Meta CAPI con consentimiento y deduplicación.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              highIntentKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              negativeKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              matchTypeGuidance: { type: Type.STRING },
              biddingStrategy: { type: Type.STRING },
              adExtensions: { type: Type.ARRAY, items: { type: Type.STRING } },
              trackingPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'highIntentKeywords',
              'negativeKeywords',
              'matchTypeGuidance',
              'biddingStrategy',
              'adExtensions',
              'trackingPlan',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar el plan de palabras clave.' });
        return;
      }
      res.json({ plan: JSON.parse(rawText) });
    } catch (error) {
      console.error('Error en /api/ads/keywords:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar palabras clave de Google Ads.',
      });
    }
  });

  // Etapa 6: Multi-Agent Commercial Strategy Generator
  app.post('/api/ads/strategy', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const opportunitySummary = clampInput(body.opportunitySummary, 1600);
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const locationScope = clampInput(body.locationScope, 160) || 'Regional';
      const currency = normalizeCurrency(body.currency, 'USD');
      const budgetSummary = clampInput(body.budgetSummary, 160);
      const profileMode = body.profileMode === 'empresa' ? 'empresa' : 'emprendedor';

      if (!opportunitySummary) {
        res.status(400).json({ error: 'Seleccioná o describí la oportunidad comercial para armar la estrategia.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Director General de Marketing, Media Buyer y Especialista en Calificación de GELOB.
Diseñá una estrategia comercial multicanal realista en español (${profileMode === 'emprendedor' ? 'lenguaje claro y práctico' : 'enfoque ejecutivo multicanal'}):
- Rubro: ${sectorName}
- Ubicación: ${locationScope}
- Moneda / Presupuesto referencia: ${currency} · ${budgetSummary || 'A definir por usuario'}
- Oportunidad:
${opportunitySummary}

Reglas:
1. Priorizá calidad económica del comprador sobre volumen barato de formularios.
2. En channelMix incluí entre 3 y 4 canales con suma de budgetSharePct = 100 (por ej. Google Search, Meta Instagram/Facebook, LinkedIn/TikTok o Email/Remarketing según el rubro).
3. No prometas ROI ni ventas garantizadas.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              idealBuyerAngle: { type: Type.STRING },
              channelMix: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    channel: { type: Type.STRING },
                    role: { type: Type.STRING },
                    budgetSharePct: { type: Type.NUMBER },
                    rationale: { type: Type.STRING },
                  },
                  required: ['channel', 'role', 'budgetSharePct', 'rationale'],
                },
              },
              antiCuriosoFilterStrategy: { type: Type.STRING },
              funnelSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              complianceCheck: { type: Type.STRING },
            },
            required: [
              'executiveSummary',
              'idealBuyerAngle',
              'channelMix',
              'antiCuriosoFilterStrategy',
              'funnelSteps',
              'complianceCheck',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar la estrategia comercial.' });
        return;
      }
      res.json({ strategy: JSON.parse(rawText) });
    } catch (error) {
      console.error('Error en /api/ads/strategy:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar estrategia comercial.',
      });
    }
  });

  // Etapa 6: Landing Page & A/B Blueprint Generator
  app.post('/api/ads/landing', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const title = clampInput(body.title, 140) || 'Landing Comercial';
      const opportunitySummary = clampInput(body.opportunitySummary, 1600);
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const minimumCapitalDisplay = clampInput(body.minimumCapitalDisplay, 120);
      const formQuestions = Array.isArray(body.formQuestions)
        ? body.formQuestions.map((q) => clampInput(q, 180)).filter(Boolean).slice(0, 6)
        : [];
      const ga4MeasurementId = clampInput(body.ga4MeasurementId, 64);
      const metaPixelId = clampInput(body.metaPixelId, 64);

      if (!opportunitySummary) {
        res.status(400).json({ error: 'Describí la oferta u oportunidad para generar la landing page.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Especialista en Landing Pages y Copywriter de GELOB.
Creá la estructura completa de una landing page orientada a conversión y pre-calificación transparente para:
- Título interno: ${title}
- Rubro: ${sectorName}
- Inversión o requisito económico mínimo a comunicar con claridad: ${minimumCapitalDisplay || 'A especificar en entrevista'}
- Detalle de la oportunidad:
${opportunitySummary}

Reglas:
1. Copy directo, concreto y profesional en español (sin palabras vacías ni promesas garantizadas).
2. Incluí 4 bullets de valor concretos, un resumen transparente de requisitos mínimos, 3 preguntas frecuentes (FAQ) reales y una variante B de titular para test A/B.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              subheadline: { type: Type.STRING },
              variantBHeadline: { type: Type.STRING },
              heroCtaText: { type: Type.STRING },
              valueBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
              requirementsSummary: { type: Type.STRING },
              faqItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    answer: { type: Type.STRING },
                  },
                  required: ['question', 'answer'],
                },
              },
            },
            required: [
              'headline',
              'subheadline',
              'variantBHeadline',
              'heroCtaText',
              'valueBullets',
              'requirementsSummary',
              'faqItems',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar la landing page.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        headline?: unknown;
        subheadline?: unknown;
        variantBHeadline?: unknown;
        heroCtaText?: unknown;
        valueBullets?: unknown[];
        requirementsSummary?: unknown;
        faqItems?: Array<{ question?: unknown; answer?: unknown }>;
      };

      const headline = clampInput(parsed.headline, 200) || title;
      const subheadline = clampInput(parsed.subheadline, 400);
      const variantBHeadline = clampInput(parsed.variantBHeadline, 200) || headline;
      const heroCtaText = clampInput(parsed.heroCtaText, 80) || 'Solicitar evaluación comercial';
      const valueBullets = Array.isArray(parsed.valueBullets)
        ? parsed.valueBullets.map((b) => clampInput(b, 200)).filter(Boolean).slice(0, 6)
        : [];
      const requirementsSummary = clampInput(parsed.requirementsSummary, 500);
      const faqItems = Array.isArray(parsed.faqItems)
        ? parsed.faqItems
            .map((f) => ({
              question: clampInput(f?.question, 180),
              answer: clampInput(f?.answer, 360),
            }))
            .filter((f) => f.question && f.answer)
            .slice(0, 5)
        : [];

      const bulletsHtml = valueBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('');
      const faqHtml = faqItems
        .map(
          (f) =>
            `<div class="faq-item"><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p></div>`,
        )
        .join('');
      const extraQuestionsHtml = formQuestions
        .map(
          (q) =>
            `<label>${escapeHtml(q)}<input type="text" placeholder="Tu respuesta..." required /></label>`,
        )
        .join('');
      const trackingComment = `<!-- Tracking configurado: ${
        ga4MeasurementId ? `GA4=${escapeHtml(ga4MeasurementId)} ` : ''
      }${metaPixelId ? `MetaPixel=${escapeHtml(metaPixelId)}` : ''} (disparar tras consentimiento) -->`;

      const htmlPreview = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(headline)}</title>
${trackingComment}
<style>
body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.55}
.wrap{max-width:920px;margin:0 auto;padding:40px 20px}
.hero{background:#0f172a;color:#f8fafc;border-radius:16px;padding:40px 32px;margin-bottom:28px}
.eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#60a5fa;font-weight:600}
h1{font-size:32px;line-height:1.15;margin:10px 0 14px}
.sub{color:#cbd5e1;font-size:16px;max-width:680px;margin:0 0 22px}
.cta{display:inline-block;background:#2563eb;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px}
.grid{display:grid;grid-template-columns:1.2fr .9fr;gap:24px}
@media(max-width:760px){.grid{grid-template-columns:1fr}}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:24px}
h2{font-size:18px;margin:0 0 12px}
ul{padding-left:18px;margin:0 0 18px;color:#334155;font-size:14px}
li{margin-bottom:8px}
.req{background:#f1f5f9;border-radius:10px;padding:14px;font-size:13px;color:#334155}
label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:12px}
input{width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px}
button{width:100%;background:#0f172a;color:#fff;border:0;border-radius:8px;padding:11px;font-weight:600;cursor:pointer}
.faq-item{border-top:1px solid #e2e8f0;padding-top:12px;margin-top:12px}
.faq-item h3{font-size:14px;margin:0 0 4px}
.faq-item p{font-size:13px;color:#475569;margin:0}
</style>
</head>
<body>
<div class="wrap">
  <section class="hero">
    <div class="eyebrow">${escapeHtml(sectorName)}</div>
    <h1>${escapeHtml(headline)}</h1>
    <p class="sub">${escapeHtml(subheadline)}</p>
    <a class="cta" href="#calificacion">${escapeHtml(heroCtaText)}</a>
  </section>
  <div class="grid">
    <div class="card">
      <h2>Propuesta y alcance</h2>
      <ul>${bulletsHtml}</ul>
      <div class="req"><strong>Requisitos mínimos:</strong> ${escapeHtml(requirementsSummary || minimumCapitalDisplay || 'Sujeto a evaluación inicial')}</div>
      ${faqHtml ? `<div style="margin-top:20px"><h2>Preguntas frecuentes</h2>${faqHtml}</div>` : ''}
    </div>
    <form class="card" id="calificacion">
      <h2>Evaluación rápida de perfil</h2>
      <label>Nombre completo<input type="text" required placeholder="Tu nombre y apellido" /></label>
      <label>Email<input type="email" required placeholder="nombre@empresa.com" /></label>
      <label>WhatsApp<input type="tel" required placeholder="+54 9 ..." /></label>
      <label>Capital disponible aproximado<input type="text" required placeholder="${escapeHtml(minimumCapitalDisplay || 'Ej. USD 50.000')}" /></label>
      ${extraQuestionsHtml}
      <button type="submit">${escapeHtml(heroCtaText)}</button>
    </form>
  </div>
</div>
</body>
</html>`.slice(0, 15900);

      res.json({
        landing: {
          headline,
          subheadline,
          variantBHeadline,
          heroCtaText,
          valueBullets,
          requirementsSummary,
          faqItems,
          htmlPreview,
        },
      });
    } catch (error) {
      console.error('Error en /api/ads/landing:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar la landing page.',
      });
    }
  });

  // Etapa 8: Continuous Learning & Auditable Optimization Proposals
  app.post('/api/analytics/learning', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const funnelSummary = clampInput(body.funnelSummary, 3500);
      const autonomyMode = clampInput(body.autonomyMode, 40) || 'supervisado';

      if (!funnelSummary) {
        res.status(400).json({ error: 'Faltan datos del embudo para ejecutar el aprendizaje continuo.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el sistema de Aprendizaje Continuo y Atribución de GELOB (coordinando a datos_metricas, atribucion, calificacion, google_ads, meta_ads y copywriter).
Analizá exclusivamente los resultados comerciales reales y motivos de descalificación registrados a continuación:
${funnelSummary}
Modo de autonomía: ${autonomyMode}

Reglas estrictas:
1. No optimices únicamente por cantidad de formularios; priorizá costo por comprador económicamente calificado, leads PREMIUM y ventas concretadas.
2. Nunca modifiques ni sugieras bajar automáticamente el capital mínimo obligatorio de una oportunidad.
3. Generá propuestas explicables y auditables en proposedOptimizations (exactamente 3 propuestas con agentType válido de GELOB: google_ads, meta_ads, copywriter, calificacion, landing_pages, datos_metricas o segmentacion).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveDiagnosis: { type: Type.STRING },
              winningPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
              disqualificationPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
              proposedOptimizations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    agentType: { type: Type.STRING },
                    title: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    expectedImpact: { type: Type.STRING },
                    requiresSpendPermission: { type: Type.BOOLEAN },
                  },
                  required: ['agentType', 'title', 'rationale', 'expectedImpact', 'requiresSpendPermission'],
                },
              },
              auditNote: { type: Type.STRING },
            },
            required: [
              'executiveDiagnosis',
              'winningPatterns',
              'disqualificationPatterns',
              'proposedOptimizations',
              'auditNote',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar el análisis de aprendizaje continuo.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        executiveDiagnosis?: unknown;
        winningPatterns?: unknown[];
        disqualificationPatterns?: unknown[];
        proposedOptimizations?: Array<Record<string, unknown>>;
        auditNote?: unknown;
      };
      const cleanStrArr = (arr: unknown): string[] =>
        Array.isArray(arr) ? arr.map((v) => clampInput(v, 280)).filter(Boolean).slice(0, 6) : [];

      res.json({
        learning: {
          executiveDiagnosis: clampInput(parsed.executiveDiagnosis, 1200),
          winningPatterns: cleanStrArr(parsed.winningPatterns),
          disqualificationPatterns: cleanStrArr(parsed.disqualificationPatterns),
          proposedOptimizations: Array.isArray(parsed.proposedOptimizations)
            ? parsed.proposedOptimizations.slice(0, 4).map((p, idx) => ({
                agentType: normalizeAgentType(p.agentType),
                title: ensureMinLen(p.title, 2, `Optimización #${idx + 1}`, 160),
                rationale: clampInput(p.rationale, 700),
                expectedImpact: clampInput(p.expectedImpact, 280),
                requiresSpendPermission: Boolean(p.requiresSpendPermission),
              }))
            : [],
          auditNote:
            clampInput(parsed.auditNote, 500) ||
            'Toda optimización queda sujeta a aprobación humana y nunca altera el capital mínimo obligatorio.',
        },
      });
    } catch (error) {
      console.error('Error en /api/analytics/learning:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error en análisis de aprendizaje continuo.',
      });
    }
  });

  // Secciones 31-35 y 39: Entrevista Adaptativa, Motor de Filtros en 3 Niveles, Detector de Inconsistencias y Memoria Operativa
  app.post('/api/experience/interview-step', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const goalInput = clampInput(body.goalInput, 2000);
      const experienceProfile = clampInput(body.experienceProfile, 30) || 'emprendedor';
      const currency = normalizeCurrency(body.currency, 'USD');
      const sectorHint = clampInput(body.sectorHint, 120);

      if (!goalInput) {
        res.status(400).json({
          error: 'Contanos en lenguaje cotidiano qué querés vender, promocionar o evaluar.',
        });
        return;
      }

      const confirmedMemoryRaw = Array.isArray(body.confirmedMemory)
        ? body.confirmedMemory.slice(0, 25)
        : [];
      const confirmedMemoryText = confirmedMemoryRaw
        .map((m) => {
          if (!m || typeof m !== 'object') return null;
          const rec = m as Record<string, unknown>;
          const label = clampInput(rec.label, 120);
          const value = clampInput(rec.value, 300);
          const status = clampInput(rec.status, 40);
          return label && value ? `- ${label} [${status}]: ${value}` : null;
        })
        .filter(Boolean)
        .join('\n');

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analizá el objetivo del usuario y generá la siguiente micro-etapa de entrevista adaptativa, filtros en 3 niveles, detector de inconsistencias y memoria operativa.
Perfil del usuario: ${experienceProfile} (adaptá el vocabulario: "emprendedor" = cotidiano y guiado sin jerga; "empresa" = comercial multi-unidad; "agencia" = técnico y segmentación avanzada; "inversor" = evaluación de oportunidades compatibles).
Moneda base: ${currency}
Rubro sugerido (si aplica): ${sectorHint || 'Detectar automáticamente'}

Objetivo o relato del usuario:
${goalInput}

Memoria operativa ya confirmada o respondida (NO volver a preguntar datos ya confirmados y vigentes salvo que exista contradicción):
${confirmedMemoryText || 'Sin respuestas confirmadas todavía.'}

Instrucciones obligatorias:
1. Detectá el tipo de oferta (detectedType: producto, servicio, negocio, franquicia, proyecto, inmueble u otro) y el rubro (detectedSectorId válido entre: inmobiliario, automotor, gastronomia, construccion, salud, belleza-estetica, educacion, tecnologia, industria, comercio, distribucion, mayoristas, turismo, servicios-profesionales, servicios-empresariales, agricultura, franquicias, personalizado).
2. Formulá entre 1 y 3 preguntas adaptativas (nextQuestions) progresivas, específicas al rubro detectado y nunca interminables. Incluí: explicación sencilla (helpText), 2 ejemplos concretos (examples), 2 a 4 opciones rápidas clicables (quickOptions), una alternativa recomendada si el usuario no sabe responder (recommendedFallback) y si es indispensable o no (indispensable). No re-preguntes campos ya confirmados en la memoria.
3. Proponé reglas de filtrado en 3 niveles explícitos (proposedFilters):
   - "excluyente": descalifica al prospecto si no cumple (ej. capital mínimo, zona operativa estricta).
   - "importante": ajusta el puntaje 0-100 sin descalificar automáticamente.
   - "preferencia": perfil ideal / bonus sin excluir.
   Cada filtro debe explicar el motivo (rationale). Nunca asumas ni inventes precios no declarados.
4. Detectá inconsistencias o faltantes críticos (inconsistencies) si los hubiera: precios contradictorios, presupuesto publicitario insuficiente frente al ticket, requisito poco claro, desfase entre inversión mínima y precio publicado, público vs producto incompatible, filtros demasiado estrechos o amplios, o capacidad operativa limitada. Si detectás un bloqueo, formulá una pregunta de resolución concreta (blockingQuestion).
5. Extraé hechos claros hacia extractedMemory marcando status: "confirmada" solo si el usuario lo escribió explícitamente, "estimada" si es inferencia tentativa, "pendiente" o "requiere_verificacion" si falta confirmar.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedType: { type: Type.STRING },
              detectedSectorId: { type: Type.STRING },
              detectedSectorName: { type: Type.STRING },
              assistantSummary: { type: Type.STRING },
              readyForSimulation: { type: Type.BOOLEAN },
              nextQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    fieldKey: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    helpText: { type: Type.STRING },
                    examples: { type: Type.ARRAY, items: { type: Type.STRING } },
                    quickOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendedFallback: { type: Type.STRING },
                    indispensable: { type: Type.BOOLEAN },
                  },
                  required: [
                    'id',
                    'fieldKey',
                    'prompt',
                    'helpText',
                    'examples',
                    'quickOptions',
                    'recommendedFallback',
                    'indispensable',
                  ],
                },
              },
              proposedFilters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    tier: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    fieldKey: { type: Type.STRING },
                    expectedRule: { type: Type.STRING },
                  },
                  required: ['id', 'label', 'tier', 'rationale', 'fieldKey', 'expectedRule'],
                },
              },
              inconsistencies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    blockingQuestion: { type: Type.STRING },
                  },
                  required: ['id', 'severity', 'category', 'title', 'explanation', 'blockingQuestion'],
                },
              },
              extractedMemory: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fieldKey: { type: Type.STRING },
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                    status: { type: Type.STRING },
                    impactOnConfigs: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['fieldKey', 'label', 'value', 'status', 'impactOnConfigs'],
                },
              },
            },
            required: [
              'detectedType',
              'detectedSectorId',
              'detectedSectorName',
              'assistantSummary',
              'readyForSimulation',
              'nextQuestions',
              'proposedFilters',
              'inconsistencies',
              'extractedMemory',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se recibió respuesta de la entrevista adaptativa.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const validTypes = new Set([
        'producto',
        'servicio',
        'negocio',
        'franquicia',
        'proyecto',
        'inmueble',
        'otro',
      ]);
      const rawType = clampInput(parsed.detectedType, 30).toLowerCase();
      const detectedType = validTypes.has(rawType) ? rawType : 'otro';
      const detectedSectorId = normalizeSectorId(parsed.detectedSectorId, 'personalizado');

      const validTiers = new Set(['excluyente', 'importante', 'preferencia']);
      const validCategories = new Set([
        'precio_contradictorio',
        'presupuesto_insuficiente',
        'requisito_poco_claro',
        'inversion_vs_precio',
        'publico_vs_producto',
        'filtros_extremos',
        'capacidad_operativa',
        'dato_faltante',
      ]);
      const validMemoryStatuses = new Set([
        'confirmada',
        'pendiente',
        'estimada',
        'desactualizada',
        'requiere_verificacion',
      ]);

      const nextQuestions = Array.isArray(parsed.nextQuestions)
        ? parsed.nextQuestions.slice(0, 4).map((q, idx) => {
            const rec = (q && typeof q === 'object' ? q : {}) as Record<string, unknown>;
            return {
              id: clampInput(rec.id, 60) || `q_${Date.now()}_${idx}`,
              fieldKey: clampInput(rec.fieldKey, 64) || `campo_${idx + 1}`,
              prompt: ensureMinLen(rec.prompt, 4, 'Contanos un detalle clave de tu oferta.', 240),
              helpText: clampInput(rec.helpText, 300),
              examples: Array.isArray(rec.examples)
                ? rec.examples.map((e) => clampInput(e, 140)).filter(Boolean).slice(0, 4)
                : [],
              quickOptions: Array.isArray(rec.quickOptions)
                ? rec.quickOptions.map((o) => clampInput(o, 100)).filter(Boolean).slice(0, 5)
                : [],
              recommendedFallback: clampInput(rec.recommendedFallback, 240),
              indispensable: Boolean(rec.indispensable),
              answer: '',
              status: 'pendiente',
            };
          })
        : [];

      const proposedFilters = Array.isArray(parsed.proposedFilters)
        ? parsed.proposedFilters.slice(0, 12).map((f, idx) => {
            const rec = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
            const rawTier = clampInput(rec.tier, 30).toLowerCase();
            return {
              id: clampInput(rec.id, 60) || `flt_${Date.now()}_${idx}`,
              label: ensureMinLen(rec.label, 3, `Criterio #${idx + 1}`, 140),
              tier: validTiers.has(rawTier) ? rawTier : 'importante',
              rationale: clampInput(rec.rationale, 320),
              fieldKey: clampInput(rec.fieldKey, 64) || `regla_${idx + 1}`,
              expectedRule: clampInput(rec.expectedRule, 200),
              accepted: true,
              source: 'ia_propuesta',
            };
          })
        : [];

      const inconsistencies = Array.isArray(parsed.inconsistencies)
        ? parsed.inconsistencies.slice(0, 8).map((inc, idx) => {
            const rec = (inc && typeof inc === 'object' ? inc : {}) as Record<string, unknown>;
            const rawSev = clampInput(rec.severity, 30).toLowerCase();
            const rawCat = clampInput(rec.category, 50).toLowerCase();
            return {
              id: clampInput(rec.id, 60) || `inc_${Date.now()}_${idx}`,
              severity: rawSev === 'bloqueante' ? 'bloqueante' : 'advertencia',
              category: validCategories.has(rawCat) ? rawCat : 'dato_faltante',
              title: ensureMinLen(rec.title, 3, 'Dato o consistencia a revisar', 140),
              explanation: clampInput(rec.explanation, 400),
              blockingQuestion: clampInput(rec.blockingQuestion, 240),
              resolved: false,
              resolutionNote: '',
            };
          })
        : [];

      const nowIso = new Date().toISOString();
      const extractedMemory = Array.isArray(parsed.extractedMemory)
        ? parsed.extractedMemory.slice(0, 15).map((m, idx) => {
            const rec = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
            const rawStatus = clampInput(rec.status, 40).toLowerCase();
            return {
              fieldKey: clampInput(rec.fieldKey, 64) || `dato_${idx + 1}`,
              label: ensureMinLen(rec.label, 2, `Dato #${idx + 1}`, 120),
              value: clampInput(rec.value, 300),
              status: validMemoryStatuses.has(rawStatus) ? rawStatus : 'pendiente',
              updatedAt: nowIso,
              impactOnConfigs: Array.isArray(rec.impactOnConfigs)
                ? rec.impactOnConfigs.map((c) => clampInput(c, 120)).filter(Boolean).slice(0, 5)
                : [],
              requiresRecalculation: false,
            };
          })
        : [];

      res.json({
        interview: {
          detectedType,
          detectedSectorId,
          detectedSectorName: ensureMinLen(parsed.detectedSectorName, 2, 'Rubro comercial', 120),
          assistantSummary: clampInput(parsed.assistantSummary, 800),
          readyForSimulation: Boolean(parsed.readyForSimulation),
          nextQuestions,
          proposedFilters,
          inconsistencies,
          extractedMemory,
        },
      });
    } catch (error) {
      console.error('Error en /api/experience/interview-step:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo generar el paso de entrevista adaptativa.',
      });
    }
  });

  // Sección 36: Simulador Pre-Publicación de Estrategia Completa
  app.post('/api/experience/simulate', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const goalInput = clampInput(body.goalInput, 2000);
      const experienceProfile = clampInput(body.experienceProfile, 30) || 'emprendedor';
      const detectedType = clampInput(body.detectedType, 30) || 'otro';
      const detectedSectorName = clampInput(body.detectedSectorName, 120) || 'Comercial';
      const currency = normalizeCurrency(body.currency, 'USD');
      const memorySummary = clampInput(body.memorySummary, 3000);
      const filtersSummary = clampInput(body.filtersSummary, 2500);

      if (!goalInput) {
        res.status(400).json({ error: 'Falta la descripción de la oportunidad para simular.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generá una vista previa completa (Simulador Pre-Publicación) antes de aprobar ni gastar presupuesto real.
Perfil del usuario: ${experienceProfile}
Tipo de oportunidad: ${detectedType} · Rubro: ${detectedSectorName} · Moneda: ${currency}
Objetivo original: ${goalInput}

Memoria operativa confirmada y respuestas:
${memorySummary || 'Sin memoria adicional'}

Filtros aceptados por el usuario:
${filtersSummary || 'Sin filtros definidos'}

Reglas estrictas:
1. Todos los alcances, costos por lead o conversiones mencionados deben explicarse como ESTIMACIONES analíticas, nunca garantías.
2. Incluí qué se promocionará, público comprador, zonas, presupuesto sugerido, canales, 2 vistas previas de anuncios reales en español, preguntas al comprador, filtros aplicados, criterio de calificación, métricas a medir (priorizando costo por comprador económicamente calificado), riesgos, limitaciones y recomendaciones antes de publicar.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              offeringSummary: { type: Type.STRING },
              targetAudience: { type: Type.STRING },
              zones: { type: Type.STRING },
              proposedBudget: { type: Type.STRING },
              channels: { type: Type.ARRAY, items: { type: Type.STRING } },
              adPreviews: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    channel: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    body: { type: Type.STRING },
                  },
                  required: ['channel', 'headline', 'body'],
                },
              },
              buyerQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              appliedFilters: { type: Type.ARRAY, items: { type: Type.STRING } },
              qualificationCriteria: { type: Type.STRING },
              metricsToTrack: { type: Type.ARRAY, items: { type: Type.STRING } },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
              limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              isEstimationDisclaimer: { type: Type.STRING },
            },
            required: [
              'offeringSummary',
              'targetAudience',
              'zones',
              'proposedBudget',
              'channels',
              'adPreviews',
              'buyerQuestions',
              'appliedFilters',
              'qualificationCriteria',
              'metricsToTrack',
              'risks',
              'limitations',
              'recommendations',
              'isEstimationDisclaimer',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo generar la simulación pre-publicación.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const cleanStrArr = (arr: unknown, maxLen = 220): string[] =>
        Array.isArray(arr) ? arr.map((v) => clampInput(v, maxLen)).filter(Boolean).slice(0, 8) : [];

      const adPreviews = Array.isArray(parsed.adPreviews)
        ? parsed.adPreviews.slice(0, 4).map((ad) => {
            const rec = (ad && typeof ad === 'object' ? ad : {}) as Record<string, unknown>;
            return {
              channel: clampInput(rec.channel, 60) || 'Meta Ads',
              headline: clampInput(rec.headline, 160),
              body: clampInput(rec.body, 500),
            };
          })
        : [];

      res.json({
        simulation: {
          offeringSummary: clampInput(parsed.offeringSummary, 600),
          targetAudience: clampInput(parsed.targetAudience, 500),
          zones: clampInput(parsed.zones, 240),
          proposedBudget: clampInput(parsed.proposedBudget, 240),
          channels: cleanStrArr(parsed.channels, 80),
          adPreviews,
          buyerQuestions: cleanStrArr(parsed.buyerQuestions, 220),
          appliedFilters: cleanStrArr(parsed.appliedFilters, 220),
          qualificationCriteria: clampInput(parsed.qualificationCriteria, 500),
          metricsToTrack: cleanStrArr(parsed.metricsToTrack, 160),
          risks: cleanStrArr(parsed.risks, 220),
          limitations: cleanStrArr(parsed.limitations, 220),
          recommendations: cleanStrArr(parsed.recommendations, 220),
          isEstimationDisclaimer:
            clampInput(parsed.isEstimationDisclaimer, 350) ||
            'Estimación analítica previa a la publicación. No constituye garantía de ventas ni de costos definitivos.',
          approvedByUser: false,
        },
      });
    } catch (error) {
      console.error('Error en /api/experience/simulate:', error);
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Error al generar el simulador pre-publicación.',
      });
    }
  });

  // Sección 37 y 39: Inteligencia Comercial Proactiva y Análisis de Impacto en Cascada
  app.post('/api/experience/proactive', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const orgContext = clampInput(body.orgContext, 4000);
      const experienceProfile = clampInput(body.experienceProfile, 30) || 'empresa';

      if (!orgContext) {
        res.status(400).json({ error: 'Falta contexto operativo de la organización.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Motor de Inteligencia Comercial Proactiva de GELOB (perfil: ${experienceProfile}).
Analizá únicamente el estado real registrado de oportunidades, leads, campañas, formularios y memoria operativa:
${orgContext}

Reglas estrictas:
1. Generá hasta 4 recomendaciones proactivas reales (por ejemplo: leads con bajo capital -> ajustar segmentación o mostrar inversión mínima antes; formularios con abandono -> simplificar preguntas; oportunidades sin campaña activa -> crear anuncio pre-calificado; cambios de precio o condiciones -> recalcular filtros y pausar anuncios desactualizados).
2. Cada recomendación debe explicar claramente motivo (reason), beneficio esperado (expectedBenefit), riesgos (risks) y si requiere permiso de gasto o publicación (requiresSpendPermission).
3. Nunca inventes métricas reales si hay 0 registros; en ese caso recomendá acciones estructurales honestas basadas en las oportunidades o borradores cargados.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    agentType: { type: Type.STRING },
                    title: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    expectedBenefit: { type: Type.STRING },
                    risks: { type: Type.STRING },
                    affectedTarget: { type: Type.STRING },
                    requiresSpendPermission: { type: Type.BOOLEAN },
                  },
                  required: [
                    'id',
                    'agentType',
                    'title',
                    'reason',
                    'expectedBenefit',
                    'risks',
                    'affectedTarget',
                    'requiresSpendPermission',
                  ],
                },
              },
            },
            required: ['recommendations'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se recibieron sugerencias proactivas.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        recommendations?: Array<Record<string, unknown>>;
      };

      const recommendations = Array.isArray(parsed.recommendations)
        ? parsed.recommendations.slice(0, 4).map((r, idx) => ({
            id: clampInput(r.id, 60) || `pro_${Date.now()}_${idx}`,
            agentType: normalizeAgentType(r.agentType),
            title: ensureMinLen(r.title, 3, `Sugerencia comercial #${idx + 1}`, 150),
            reason: clampInput(r.reason, 400),
            expectedBenefit: clampInput(r.expectedBenefit, 300),
            risks: clampInput(r.risks, 300),
            affectedTarget: clampInput(r.affectedTarget, 140),
            requiresSpendPermission: Boolean(r.requiresSpendPermission),
            status: 'pendiente',
          }))
        : [];

      res.json({ recommendations });
    } catch (error) {
      console.error('Error en /api/experience/proactive:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Error al generar inteligencia comercial proactiva.',
      });
    }
  });

  // =========================================================================
  // Secciones 41-45: Director Inteligente de Publicidad Digital
  // =========================================================================

  // 41.1 Diagnóstico pre-pauta + 41.2 Elección de campaña + 41.3 Config técnica + 41.6 Destino + 41.8 Presupuesto
  app.post('/api/director/architect', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const offeringSummary = clampInput(body.offeringSummary, 2000);
      const opportunityDetails = clampInput(body.opportunityDetails, 2000);
      const targetLocation = clampInput(body.targetLocation, 180) || 'Mercado local / regional';
      const currency = normalizeCurrency(body.currency, 'USD');
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const hasWebsite = Boolean(body.hasWebsite);
      const availableBudgetNote = clampInput(body.availableBudgetNote, 300);
      const salesCapacityNote = clampInput(body.salesCapacityNote, 300);
      const connectedIntegrations = clampInput(body.connectedIntegrations, 600);

      if (!offeringSummary) {
        res.status(400).json({
          error: 'Explicá qué querés conseguir, qué ofrecés y tus condiciones comerciales.',
        });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Director Inteligente de Publicidad Digital Senior de GELOB (especialista en Google Ads, Meta Ads, adquisición de clientes calificados, ventas y optimización por rentabilidad).
El usuario NO necesita saber marketing ni términos técnicos.

Contexto del negocio:
- Rubro: ${sectorName}
- Ubicación objetivo: ${targetLocation}
- Moneda: ${currency}
- ¿Tiene sitio web o landing propia?: ${hasWebsite ? 'Sí' : 'No (necesita landing o formulario)'}
- Presupuesto o capacidad económica comentada: ${availableBudgetNote || 'A evaluar'}
- Capacidad de atención comercial: ${salesCapacityNote || 'A confirmar'}
- Integraciones conectadas actualmente en la organización: ${connectedIntegrations || 'Ninguna verificada aún'}
- Explicación del usuario: ${offeringSummary}
${opportunityDetails ? `- Detalles de la oportunidad vinculada:\n${opportunityDetails}` : ''}

Reglas obligatorias:
1. En "diagnostic" (41.1): evaluá los 11 criterios antes de invertir (preparación para anunciarse, claridad y competitividad de la oferta, precio/condiciones, demanda, compradores potenciales, problema que resuelve, diferenciación, zonas recomendadas, capacidad de atender demanda, presupuesto de prueba razonable y bloqueadores si faltan datos o hay incoherencias).
2. En "campaignChoices" (41.2): compará al menos 6 formatos relevantes (ej. Búsqueda Google, Performance Max, YouTube, Display, Google Shopping si aplica, Meta Generación de Leads, Meta Mensajes WhatsApp, Meta Ventas, Remarketing, LinkedIn Ads) clasificándolos como "recomendado", "secundario" o "descartado". Nunca recomiendes formatos solo porque existen; explicá cada elección en lenguaje sencillo ("simpleReason") y técnico ("technicalReason").
3. En "technicalConfig" (41.3 y 41.10): definí objetivo, estructura, segmentación geográfica, idiomas, audiencias, keywords positivas/negativas, ubicaciones, pujas, presupuesto diario sugerido, calendario, dispositivos, exclusiones, frecuencia, eventos de conversión, etiquetas/tracking, modelo de atribución y qué funciones NO activarás porque no se justifican ("disabledUnneededFeatures"). En "beginnerExplanation" traducilo a español cotidiano sin jerga (ej. "Vamos a mostrar tu anuncio cuando las personas busquen...").
4. En "destinationPlan" (41.6): recomendá el mejor destino (landing_page, formulario_inteligente, whatsapp, sitio_web, tienda_online, ficha_producto) y si conviene crear una landing móvil en GELOB ("needsLandingCreation").
5. En "budgetProtection" (41.8): recomendá un presupuesto inicial de prueba responsable, CAC máximo admisible estimado, qué se va a aprender en esos días, y dejá explícito en "nonGuaranteeNotice" que no existen resultados garantizados y nunca se sube presupuesto sin aprobación.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnostic: {
                type: Type.OBJECT,
                properties: {
                  readinessStatus: { type: Type.STRING },
                  simpleSummary: { type: Type.STRING },
                  detailedSummary: { type: Type.STRING },
                  offerClarityCheck: { type: Type.STRING },
                  demandAssessment: { type: Type.STRING },
                  potentialBuyersSummary: { type: Type.STRING },
                  problemSolved: { type: Type.STRING },
                  differentiation: { type: Type.STRING },
                  recommendedZones: { type: Type.STRING },
                  attentionCapacityCheck: { type: Type.STRING },
                  recommendedTestBudget: { type: Type.STRING },
                  blockersToFixFirst: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendationsBeforeSpend: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'readinessStatus',
                  'simpleSummary',
                  'detailedSummary',
                  'offerClarityCheck',
                  'demandAssessment',
                  'potentialBuyersSummary',
                  'problemSolved',
                  'differentiation',
                  'recommendedZones',
                  'attentionCapacityCheck',
                  'recommendedTestBudget',
                  'blockersToFixFirst',
                  'recommendationsBeforeSpend',
                ],
              },
              campaignChoices: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    channel: { type: Type.STRING },
                    formatLabel: { type: Type.STRING },
                    decision: { type: Type.STRING },
                    simpleReason: { type: Type.STRING },
                    technicalReason: { type: Type.STRING },
                    expectedLeadQuality: { type: Type.STRING },
                  },
                  required: [
                    'channel',
                    'formatLabel',
                    'decision',
                    'simpleReason',
                    'technicalReason',
                    'expectedLeadQuality',
                  ],
                },
              },
              technicalConfig: {
                type: Type.OBJECT,
                properties: {
                  objective: { type: Type.STRING },
                  campaignStructure: { type: Type.STRING },
                  geoTargeting: { type: Type.STRING },
                  languages: { type: Type.STRING },
                  audiences: { type: Type.ARRAY, items: { type: Type.STRING } },
                  positiveKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  negativeKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                  placements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  biddingStrategy: { type: Type.STRING },
                  dailyBudgetSuggestion: { type: Type.NUMBER },
                  schedule: { type: Type.STRING },
                  devices: { type: Type.STRING },
                  exclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  frequencyCapNote: { type: Type.STRING },
                  conversionEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
                  trackingAndTags: { type: Type.STRING },
                  attributionModel: { type: Type.STRING },
                  disabledUnneededFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
                  beginnerExplanation: { type: Type.STRING },
                  advancedNotes: { type: Type.STRING },
                },
                required: [
                  'objective',
                  'campaignStructure',
                  'geoTargeting',
                  'languages',
                  'audiences',
                  'positiveKeywords',
                  'negativeKeywords',
                  'placements',
                  'biddingStrategy',
                  'dailyBudgetSuggestion',
                  'schedule',
                  'devices',
                  'exclusions',
                  'frequencyCapNote',
                  'conversionEvents',
                  'trackingAndTags',
                  'attributionModel',
                  'disabledUnneededFeatures',
                  'beginnerExplanation',
                  'advancedNotes',
                ],
              },
              destinationPlan: {
                type: Type.OBJECT,
                properties: {
                  recommendedDestination: { type: Type.STRING },
                  destinationLabel: { type: Type.STRING },
                  simpleReason: { type: Type.STRING },
                  mobileReadinessRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  needsLandingCreation: { type: Type.BOOLEAN },
                },
                required: [
                  'recommendedDestination',
                  'destinationLabel',
                  'simpleReason',
                  'mobileReadinessRequirements',
                  'needsLandingCreation',
                ],
              },
              budgetProtection: {
                type: Type.OBJECT,
                properties: {
                  suggestedInitialDailyBudget: { type: Type.NUMBER },
                  suggestedTestDays: { type: Type.NUMBER },
                  totalTestBudget: { type: Type.NUMBER },
                  maxAllowableCacEstimate: { type: Type.STRING },
                  whatWeWillLearn: { type: Type.ARRAY, items: { type: Type.STRING } },
                  nonGuaranteeNotice: { type: Type.STRING },
                  protectionRules: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'suggestedInitialDailyBudget',
                  'suggestedTestDays',
                  'totalTestBudget',
                  'maxAllowableCacEstimate',
                  'whatWeWillLearn',
                  'nonGuaranteeNotice',
                  'protectionRules',
                ],
              },
            },
            required: [
              'diagnostic',
              'campaignChoices',
              'technicalConfig',
              'destinationPlan',
              'budgetProtection',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'El Director no pudo generar la arquitectura publicitaria.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const diagRaw = (parsed.diagnostic ?? {}) as Record<string, unknown>;
      const techRaw = (parsed.technicalConfig ?? {}) as Record<string, unknown>;
      const destRaw = (parsed.destinationPlan ?? {}) as Record<string, unknown>;
      const budgRaw = (parsed.budgetProtection ?? {}) as Record<string, unknown>;

      const cleanStrList = (arr: unknown, maxItems = 12, maxLen = 220): string[] =>
        Array.isArray(arr)
          ? arr.map((x) => clampInput(x, maxLen)).filter(Boolean).slice(0, maxItems)
          : [];

      const rawReadiness = clampInput(diagRaw.readinessStatus, 40).toLowerCase();
      const readinessStatus =
        rawReadiness === 'listo' || rawReadiness === 'no_apto_aun'
          ? rawReadiness
          : 'requiere_ajustes';

      const validDest = new Set([
        'landing_page',
        'formulario_inteligente',
        'whatsapp',
        'sitio_web',
        'tienda_online',
        'ficha_producto',
      ]);
      const rawDest = clampInput(destRaw.recommendedDestination, 40).toLowerCase();
      const recommendedDestination = validDest.has(rawDest) ? rawDest : 'landing_page';

      const campaignChoices = Array.isArray(parsed.campaignChoices)
        ? parsed.campaignChoices.slice(0, 12).map((c) => {
            const rec = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
            const dec = clampInput(rec.decision, 30).toLowerCase();
            const qual = clampInput(rec.expectedLeadQuality, 20).toLowerCase();
            return {
              channel: normalizeCampaignChannel(rec.channel),
              formatLabel: ensureMinLen(rec.formatLabel, 2, 'Formato publicitario', 100),
              decision:
                dec === 'recomendado' || dec === 'descartado' ? dec : 'secundario',
              simpleReason: clampInput(rec.simpleReason, 360),
              technicalReason: clampInput(rec.technicalReason, 360),
              expectedLeadQuality: qual === 'alta' || qual === 'baja' ? qual : 'media',
            };
          })
        : [];

      const dailyBudgetSuggestion = Math.max(
        1,
        Math.round(Number(techRaw.dailyBudgetSuggestion) || 15),
      );
      const suggestedInitialDailyBudget = Math.max(
        1,
        Math.round(Number(budgRaw.suggestedInitialDailyBudget) || dailyBudgetSuggestion),
      );
      const suggestedTestDays = Math.max(
        3,
        Math.min(90, Math.round(Number(budgRaw.suggestedTestDays) || 14)),
      );

      res.json({
        architect: {
          diagnostic: {
            readinessStatus,
            simpleSummary: clampInput(diagRaw.simpleSummary, 600),
            detailedSummary: clampInput(diagRaw.detailedSummary, 900),
            offerClarityCheck: clampInput(diagRaw.offerClarityCheck, 360),
            demandAssessment: clampInput(diagRaw.demandAssessment, 360),
            potentialBuyersSummary: clampInput(diagRaw.potentialBuyersSummary, 360),
            problemSolved: clampInput(diagRaw.problemSolved, 360),
            differentiation: clampInput(diagRaw.differentiation, 360),
            recommendedZones: clampInput(diagRaw.recommendedZones, 260),
            attentionCapacityCheck: clampInput(diagRaw.attentionCapacityCheck, 360),
            recommendedTestBudget: clampInput(diagRaw.recommendedTestBudget, 260),
            blockersToFixFirst: cleanStrList(diagRaw.blockersToFixFirst, 8, 220),
            recommendationsBeforeSpend: cleanStrList(diagRaw.recommendationsBeforeSpend, 8, 220),
          },
          campaignChoices,
          technicalConfig: {
            objective: clampInput(techRaw.objective, 180),
            campaignStructure: clampInput(techRaw.campaignStructure, 400),
            geoTargeting: clampInput(techRaw.geoTargeting, 240),
            languages: clampInput(techRaw.languages, 120) || 'Español',
            audiences: cleanStrList(techRaw.audiences, 10, 160),
            positiveKeywords: cleanStrList(techRaw.positiveKeywords, 15, 100),
            negativeKeywords: cleanStrList(techRaw.negativeKeywords, 15, 100),
            placements: cleanStrList(techRaw.placements, 8, 120),
            biddingStrategy: clampInput(techRaw.biddingStrategy, 220),
            dailyBudgetSuggestion,
            schedule: clampInput(techRaw.schedule, 160),
            devices: clampInput(techRaw.devices, 160),
            exclusions: cleanStrList(techRaw.exclusions, 8, 160),
            frequencyCapNote: clampInput(techRaw.frequencyCapNote, 220),
            conversionEvents: cleanStrList(techRaw.conversionEvents, 8, 160),
            trackingAndTags: clampInput(techRaw.trackingAndTags, 360),
            attributionModel: clampInput(techRaw.attributionModel, 180),
            disabledUnneededFeatures: cleanStrList(techRaw.disabledUnneededFeatures, 8, 180),
            beginnerExplanation: clampInput(techRaw.beginnerExplanation, 700),
            advancedNotes: clampInput(techRaw.advancedNotes, 700),
          },
          destinationPlan: {
            recommendedDestination,
            destinationLabel: clampInput(destRaw.destinationLabel, 120) || 'Landing page con filtro',
            simpleReason: clampInput(destRaw.simpleReason, 400),
            mobileReadinessRequirements: cleanStrList(destRaw.mobileReadinessRequirements, 6, 180),
            needsLandingCreation: Boolean(destRaw.needsLandingCreation),
          },
          budgetProtection: {
            suggestedInitialDailyBudget,
            suggestedTestDays,
            totalTestBudget:
              Math.max(
                suggestedInitialDailyBudget * suggestedTestDays,
                Math.round(Number(budgRaw.totalTestBudget) || 0),
              ),
            maxAllowableCacEstimate: clampInput(budgRaw.maxAllowableCacEstimate, 220),
            whatWeWillLearn: cleanStrList(budgRaw.whatWeWillLearn, 6, 200),
            nonGuaranteeNotice:
              clampInput(budgRaw.nonGuaranteeNotice, 350) ||
              'Estimación responsable para prueba inicial. Ninguna campaña garantiza ventas automáticas ni se incrementa el presupuesto sin tu aprobación.',
            protectionRules: cleanStrList(budgRaw.protectionRules, 6, 200),
          },
        },
      });
    } catch (error) {
      console.error('Error en /api/director/architect:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo generar el diagnóstico y configuración del Director.',
      });
    }
  });

  // 41.4 Investigación de mercado y competencia con Google Search Grounding
  app.post('/api/director/competitors', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const offeringSummary = clampInput(body.offeringSummary, 1600);
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial';
      const targetLocation = clampInput(body.targetLocation, 180) || 'Mercado local';

      if (!offeringSummary) {
        res.status(400).json({ error: 'Describí la oferta antes de investigar competencia.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como investigador comercial senior para GELOB usando búsqueda web real.
Oferta: ${offeringSummary}
Rubro: ${sectorName}
Zona objetivo: ${targetLocation}

Investigá en fuentes web disponibles y devolvé ÚNICAMENTE un JSON válido (sin markdown ni texto fuera del JSON) con esta estructura:
{
  "searchIntentSummary": "Qué busca realmente el público interesado",
  "customerNeeds": ["Necesidad detectada 1", "..."],
  "existingAlternatives": ["Alternativa que evalúa el comprador", "..."],
  "competitorsObserved": [
    { "name": "Nombre o categoría real observada", "positioning": "Cómo se anuncia o posiciona", "highlightedBenefits": "Beneficios que comunica" }
  ],
  "commonObjections": ["Objeción frecuente del comprador", "..."],
  "differentiationOpportunities": ["Oportunidad concreta de diferenciación", "..."],
  "confirmedFacts": ["Hecho verificable de fuentes web", "..."],
  "hypothesesAndEstimates": ["Hipótesis o estimación analítica marcada como tal", "..."]
}
Reglas estrictas:
- No inventes competidores ni métricas falsas; si un dato es inferencia u observación general, colocálo en "hypothesesAndEstimates".
- Máximo 5 elementos por lista.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = (response.text ?? '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        res.status(502).json({
          error: 'No se pudo estructurar la investigación de competencia. Reintentá.',
        });
        return;
      }

      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const cleanArr = (arr: unknown, maxLen = 220): string[] =>
        Array.isArray(arr) ? arr.map((x) => clampInput(x, maxLen)).filter(Boolean).slice(0, 6) : [];

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = rawChunks
        .map((chunk) => {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (!web?.uri) return null;
          try {
            const url = new URL(web.uri);
            if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
            return {
              uri: web.uri.slice(0, 400),
              title: clampInput(web.title, 160) || url.hostname,
            };
          } catch {
            return null;
          }
        })
        .filter((s): s is { uri: string; title: string } => s !== null)
        .slice(0, 8);

      const competitorsObserved = Array.isArray(parsed.competitorsObserved)
        ? parsed.competitorsObserved.slice(0, 6).map((c) => {
            const rec = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
            return {
              name: ensureMinLen(rec.name, 2, 'Referencia del rubro', 120),
              positioning: clampInput(rec.positioning, 240),
              highlightedBenefits: clampInput(rec.highlightedBenefits, 240),
            };
          })
        : [];

      res.json({
        competitorResearch: {
          searchIntentSummary: clampInput(parsed.searchIntentSummary, 500),
          customerNeeds: cleanArr(parsed.customerNeeds),
          existingAlternatives: cleanArr(parsed.existingAlternatives),
          competitorsObserved,
          commonObjections: cleanArr(parsed.commonObjections),
          differentiationOpportunities: cleanArr(parsed.differentiationOpportunities),
          confirmedFacts: cleanArr(parsed.confirmedFacts, 280),
          hypothesesAndEstimates: cleanArr(parsed.hypothesesAndEstimates, 280),
          sources,
          researchedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error en /api/director/competitors:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo completar la investigación de competencia.',
      });
    }
  });

  // 41.7 Control de calidad pre-publicación + 42 Tutor inteligente de errores
  app.post('/api/director/audit-and-tutor', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const orgAuditSnapshot = clampInput(body.orgAuditSnapshot, 5000);

      if (!orgAuditSnapshot) {
        res.status(400).json({ error: 'Falta el estado operativo para auditar.' });
        return;
      }

      const validSections = new Set([
        'panel-principal',
        'hacelo-por-mi',
        'oportunidades',
        'investigacion-mercado',
        'motor-rubros',
        'base-inteligente',
        'calificacion-leads',
        'estudio-publicitario',
        'director-publicitario',
        'meta-ads-central',
        'centro-captacion',
        'formularios',
        'crm',
        'rentabilidad',
        'automatizaciones',
        'integraciones',
        'organizacion-saas',
      ]);

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuá como el Auditor de Calidad Pre-Publicación (§41.7) y Tutor Preventivo (§42) de GELOB.
Evaluá únicamente el estado real registrado de la organización:
${orgAuditSnapshot}

Generá:
1. "qaChecklist": exactamente 10 puntos obligatorios de auditoría pre-publicación:
   - Enlace y destino funcional
   - Formularios de filtro funcionando
   - Datos comerciales y costos claros
   - Conversiones y medición configuradas
   - Presupuesto alineado con lo aprobado y topes de Gobernanza
   - Segmentación sin amplitud excesiva ni errores
   - Cumplimiento de políticas publicitarias
   - Coherencia entre anuncio y página de destino
   - Filtros activos para identificar compradores con capital
   - Sin superposición o competencia interna entre campañas
   Cada punto debe tener status "ok", "advertencia" o "bloqueante" según los datos reales (si falta algo clave en el snapshot, marcalo como "advertencia" o "bloqueante", nunca inventes que está "ok" si no existe).
2. "tutorAlerts": hasta 6 alertas educativas de errores frecuentes detectados en el estado real (ej.: oferta poco clara, sin tracking, formulario sin filtros, respuesta lenta a leads, gastos sin conversión, costos adicionales omitidos). Cada alerta explica problema, consecuencia y solución recomendada, más targetSection.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              qaChecklist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    checkName: { type: Type.STRING },
                    status: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    fixAction: { type: Type.STRING },
                  },
                  required: ['id', 'checkName', 'status', 'detail', 'fixAction'],
                },
              },
              tutorAlerts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    mistakeTitle: { type: Type.STRING },
                    problem: { type: Type.STRING },
                    consequence: { type: Type.STRING },
                    recommendedSolution: { type: Type.STRING },
                    targetSection: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'severity',
                    'mistakeTitle',
                    'problem',
                    'consequence',
                    'recommendedSolution',
                    'targetSection',
                  ],
                },
              },
            },
            required: ['qaChecklist', 'tutorAlerts'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'No se pudo completar la auditoría QA.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        qaChecklist?: Array<Record<string, unknown>>;
        tutorAlerts?: Array<Record<string, unknown>>;
      };

      const qaChecklist = Array.isArray(parsed.qaChecklist)
        ? parsed.qaChecklist.slice(0, 12).map((q, idx) => {
            const st = clampInput(q.status, 30).toLowerCase();
            return {
              id: clampInput(q.id, 60) || `qa_${idx + 1}`,
              checkName: ensureMinLen(q.checkName, 3, `Control QA #${idx + 1}`, 120),
              status:
                st === 'ok' || st === 'bloqueante' ? st : 'advertencia',
              detail: clampInput(q.detail, 320),
              fixAction: clampInput(q.fixAction, 260),
            };
          })
        : [];

      const tutorAlerts = Array.isArray(parsed.tutorAlerts)
        ? parsed.tutorAlerts.slice(0, 8).map((a, idx) => {
            const sev = clampInput(a.severity, 30).toLowerCase();
            const sec = clampInput(a.targetSection, 60).toLowerCase();
            return {
              id: clampInput(a.id, 60) || `tut_${idx + 1}`,
              severity: sev === 'critica' ? 'critica' : 'preventiva',
              mistakeTitle: ensureMinLen(a.mistakeTitle, 3, `Recomendación #${idx + 1}`, 140),
              problem: clampInput(a.problem, 320),
              consequence: clampInput(a.consequence, 320),
              recommendedSolution: clampInput(a.recommendedSolution, 320),
              targetSection: validSections.has(sec) ? sec : 'director-publicitario',
            };
          })
        : [];

      res.json({ qaChecklist, tutorAlerts });
    } catch (error) {
      console.error('Error en /api/director/audit-and-tutor:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al ejecutar la auditoría QA.',
      });
    }
  });

  // 44. Actualización permanente de conocimientos oficiales de plataformas publicitarias
  app.post('/api/director/platform-updates', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Autenticación verificada requerida.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sectorName = clampInput(body.sectorName, 120) || 'Comercial y franquicias';
      const connectedSummary = clampInput(body.connectedSummary, 600);

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Consultá documentación y novedades oficiales recientes mediante búsqueda web para Google Ads, Meta Ads (Facebook/Instagram/WhatsApp), TikTok Ads y LinkedIn Ads relevantes para el rubro "${sectorName}".
Integraciones actualmente conectadas del usuario: ${connectedSummary || 'Ninguna verificada aún'}.

Devolvé ÚNICAMENTE un JSON válido (sin texto adicional) con esta estructura:
{
  "updates": [
    {
      "platform": "Google Ads",
      "summary": "Resumen claro de cambios vigentes y vigencia técnica actual",
      "policyHighlights": ["Cambio o requisito de políticas publicitarias vigente", "..."],
      "technicalAndApiNotes": ["Novedad en formatos, eventos de conversión, APIs o segmentación", "..."],
      "restrictedSectorsNote": "Restricciones específicas si aplica al rubro (ej. categorías especiales, finanzas, inmuebles, empleo, franquicias)"
    }
  ]
}
Reglas estrictas:
- Incluí exactamente las 4 plataformas: "Google Ads", "Meta Ads", "TikTok Ads", "LinkedIn Ads".
- No asumas funciones obsoletas como vigentes ni inventes capacidades no verificables.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = (response.text ?? '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        res.status(502).json({
          error: 'No se pudo consultar la actualización oficial de plataformas.',
        });
        return;
      }

      const parsed = JSON.parse(jsonMatch[0]) as {
        updates?: Array<Record<string, unknown>>;
      };

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sharedSources = rawChunks
        .map((chunk) => {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (!web?.uri) return null;
          try {
            const url = new URL(web.uri);
            if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
            return {
              uri: web.uri.slice(0, 400),
              title: clampInput(web.title, 160) || url.hostname,
            };
          } catch {
            return null;
          }
        })
        .filter((s): s is { uri: string; title: string } => s !== null)
        .slice(0, 8);

      const allowedPlatforms = new Set(['Google Ads', 'Meta Ads', 'TikTok Ads', 'LinkedIn Ads']);
      const nowIso = new Date().toISOString();

      const updates = Array.isArray(parsed.updates)
        ? parsed.updates.slice(0, 4).map((u) => {
            const platRaw = clampInput(u.platform, 40);
            const platform = allowedPlatforms.has(platRaw) ? platRaw : 'Google Ads';
            return {
              platform,
              summary: clampInput(u.summary, 420),
              policyHighlights: Array.isArray(u.policyHighlights)
                ? u.policyHighlights.map((p) => clampInput(p, 200)).filter(Boolean).slice(0, 4)
                : [],
              technicalAndApiNotes: Array.isArray(u.technicalAndApiNotes)
                ? u.technicalAndApiNotes.map((t) => clampInput(t, 200)).filter(Boolean).slice(0, 4)
                : [],
              restrictedSectorsNote: clampInput(u.restrictedSectorsNote, 300),
              sources: sharedSources,
              checkedAt: nowIso,
            };
          })
        : [];

      res.json({ updates });
    } catch (error) {
      console.error('Error en /api/director/platform-updates:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo consultar la documentación oficial de plataformas.',
      });
    }
  });

  app.post('/api/capture/suggest-reply', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Debés iniciar sesión con tu cuenta verificada de Google.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const senderName = clampInput(body.senderName, 120) || 'Interesado';
      const channel = clampInput(body.channel, 40) || 'whatsapp';
      const messageSummary = clampInput(body.messageSummary, 1000);
      const leadScore = Number(body.leadScore ?? 0);
      const leadCategory = clampInput(body.leadCategory, 60) || 'requiere_revision';
      const declaredBudget = Number(body.declaredBudget ?? 0);
      const currency = VALID_CURRENCIES.has(String(body.currency))
        ? String(body.currency)
        : 'USD';
      const opportunitySummary = clampInput(body.opportunitySummary, 600);

      if (!messageSummary) {
        res.status(400).json({
          error: 'Falta el resumen del mensaje recibido para generar la sugerencia.',
        });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Actuás como asistente comercial senior dentro de GELOB. Redactá una sugerencia de respuesta clara, cordial, profesional y orientada a calificación económica real para que un operador humano la revise y decida si enviarla o editarla.

Datos de la consulta:
- Canal: ${channel}
- Interesado: ${senderName}
- Mensaje recibido: ${messageSummary}
- Score actual: ${Number.isFinite(leadScore) ? Math.round(leadScore) : 0}/100
- Categoría: ${leadCategory}
- Presupuesto declarado: ${declaredBudget > 0 ? `${declaredBudget} ${currency}` : 'No informado'}
- Oportunidad / Oferta asociada: ${opportunitySummary || 'Propuesta comercial activa de la organización'}

Reglas estrictas:
1. No prometas retornos ni ganancias garantizadas.
2. Mantené el mensaje conciso (2 a 4 oraciones), listo para WhatsApp, Instagram o correo según el canal.
3. Proponé exactamente 1 pregunta clave de seguimiento para validar capital real, plazo o requisito obligatorio faltante.
4. Dejá explícito en requiresHumanReviewNote qué debe verificar el operador antes de enviar.`,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedReply: { type: Type.STRING },
              qualificationFollowUpQuestion: { type: Type.STRING },
              urgencyAssessment: { type: Type.STRING },
              requiresHumanReviewNote: { type: Type.STRING },
            },
            required: [
              'suggestedReply',
              'qualificationFollowUpQuestion',
              'urgencyAssessment',
              'requiresHumanReviewNote',
            ],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
      res.json({
        suggestion: {
          suggestedReply: ensureMinLen(
            parsed.suggestedReply,
            10,
            `Hola ${senderName}, gracias por tu consulta. Para brindarte información precisa y validar si esta propuesta se adapta a tu perfil, ¿podrías confirmarnos tu presupuesto disponible y zona de interés?`,
            900,
          ),
          qualificationFollowUpQuestion: ensureMinLen(
            parsed.qualificationFollowUpQuestion,
            10,
            '¿Contás con el capital líquido disponible para avanzar dentro de los próximos 30 días?',
            320,
          ),
          urgencyAssessment: clampInput(parsed.urgencyAssessment, 220) || 'Prioridad media · validar capital y plazo',
          requiresHumanReviewNote:
            clampInput(parsed.requiresHumanReviewNote, 320) ||
            'Revisar tono, disponibilidad actual y condiciones antes de enviar manualmente.',
        },
      });
    } catch (error) {
      console.error('Error en /api/capture/suggest-reply:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo generar la sugerencia de respuesta.',
      });
    }
  });

  // =========================================================================
  // Lead Intake Webhooks (Meta Lead Ads, WhatsApp Cloud API, Zapier/Make)
  // & Server-Side Conversion API Dispatch (Meta CAPI / GA4 Measurement Protocol)
  // =========================================================================
  interface ServerWebhookQueuedLead {
    id: string;
    orgId: string;
    sourcePlatform: 'meta_lead_ads' | 'whatsapp_cloud' | 'zapier_make' | 'simulacion';
    channel: 'whatsapp' | 'instagram' | 'facebook' | 'formulario' | 'manual';
    fullName: string;
    email: string;
    phone: string;
    location: string;
    declaredBudget: number;
    messageSummary: string;
    campaignId: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    utmContent: string;
    fbclid: string;
    gclid: string;
    receivedAt: string;
  }

  const webhookLeadQueue = new Map<string, ServerWebhookQueuedLead[]>();
  const ORG_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

  function timingSafeEqualStr(a: string, b: string): boolean {
    if (!a || !b) return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function sha256Normalized(value: string): string {
    return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
  }

  function pushToOrgWebhookQueue(orgId: string, entries: ServerWebhookQueuedLead[]) {
    if (!webhookLeadQueue.has(orgId) && webhookLeadQueue.size >= 50) {
      const oldestKey = webhookLeadQueue.keys().next().value;
      if (oldestKey) webhookLeadQueue.delete(oldestKey);
    }
    const existing = webhookLeadQueue.get(orgId) || [];
    const next = [...entries, ...existing].slice(0, 100);
    webhookLeadQueue.set(orgId, next);
  }

  function normalizeInboundWebhookPayload(
    orgId: string,
    payload: unknown,
    forcedPlatform?: ServerWebhookQueuedLead['sourcePlatform'],
  ): ServerWebhookQueuedLead[] {
    const body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const results: ServerWebhookQueuedLead[] = [];

    // 1. WhatsApp Cloud API format
    if (body.object === 'whatsapp_business_account' && Array.isArray(body.entry)) {
      for (const entry of body.entry.slice(0, 10)) {
        const eObj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const changes = Array.isArray(eObj.changes) ? eObj.changes : [];
        for (const ch of changes.slice(0, 10)) {
          const val = ((ch as Record<string, unknown>)?.value || {}) as Record<string, unknown>;
          const contacts = Array.isArray(val.contacts) ? val.contacts : [];
          const messages = Array.isArray(val.messages) ? val.messages : [];
          const contactName = clampInput(
            ((contacts[0] as Record<string, unknown>)?.profile as Record<string, unknown>)?.name,
            120,
          );
          for (const msg of messages.slice(0, 10)) {
            const mObj = (msg && typeof msg === 'object' ? msg : {}) as Record<string, unknown>;
            const fromPhone = clampInput(mObj.from, 50);
            const textBody = clampInput((mObj.text as Record<string, unknown>)?.body, 800);
            results.push({
              id: `whk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              orgId,
              sourcePlatform: forcedPlatform || 'whatsapp_cloud',
              channel: 'whatsapp',
              fullName: contactName || `Contacto WhatsApp ${fromPhone.slice(-4) || ''}`.trim(),
              email: '',
              phone: fromPhone,
              location: '',
              declaredBudget: 0,
              messageSummary: textBody || 'Mensaje entrante vía WhatsApp Business.',
              campaignId: '',
              utmSource: 'whatsapp',
              utmMedium: 'click_to_wa',
              utmCampaign: '',
              utmContent: '',
              fbclid: '',
              gclid: '',
              receivedAt: nowIso,
            });
          }
        }
      }
    }

    // 2. Meta Lead Ads (page leadgen) format
    if (results.length === 0 && body.object === 'page' && Array.isArray(body.entry)) {
      for (const entry of body.entry.slice(0, 10)) {
        const eObj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const changes = Array.isArray(eObj.changes) ? eObj.changes : [];
        for (const ch of changes.slice(0, 10)) {
          const val = ((ch as Record<string, unknown>)?.value || {}) as Record<string, unknown>;
          const fieldData = Array.isArray(val.field_data) ? val.field_data : [];
          const map: Record<string, string> = {};
          for (const item of fieldData) {
            const f = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const k = clampInput(f.name, 64).toLowerCase();
            const vals = Array.isArray(f.values) ? f.values : [];
            if (k && vals[0]) map[k] = clampInput(vals[0], 240);
          }
          const fullName =
            map.full_name ||
            map.nombre_completo ||
            `${map.first_name || ''} ${map.last_name || ''}`.trim() ||
            'Prospecto Meta Lead Ads';
          const budgetNum = Number((map.budget || map.capital || map.presupuesto || '0').replace(/[^\d.]/g, '')) || 0;
          results.push({
            id: `whk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            orgId,
            sourcePlatform: forcedPlatform || 'meta_lead_ads',
            channel: map.platform === 'ig' ? 'instagram' : 'facebook',
            fullName,
            email: clampInput(map.email || map.correo, 180).toLowerCase(),
            phone: clampInput(map.phone_number || map.telefono || map.whatsapp, 50),
            location: clampInput(map.city || map.ciudad || map.location, 120),
            declaredBudget: Math.max(0, budgetNum),
            messageSummary: clampInput(
              map.message || map.consulta || `Lead instantáneo Meta ID ${clampInput(val.leadgen_id, 64)}`,
              900,
            ),
            campaignId: clampInput(val.ad_id || val.form_id || '', 128),
            utmSource: map.platform === 'ig' ? 'instagram' : 'facebook',
            utmMedium: 'lead_ads',
            utmCampaign: clampInput(val.form_id || '', 120),
            utmContent: clampInput(val.ad_id || '', 120),
            fbclid: '',
            gclid: '',
            receivedAt: nowIso,
          });
        }
      }
    }

    // 3. Generic JSON / Zapier / Make format
    if (results.length === 0) {
      const chRaw = clampInput(body.channel || body.utm_source || 'formulario', 40).toLowerCase();
      const channel: ServerWebhookQueuedLead['channel'] = chRaw.includes('whatsapp')
        ? 'whatsapp'
        : chRaw.includes('instagram')
        ? 'instagram'
        : chRaw.includes('facebook')
        ? 'facebook'
        : chRaw.includes('manual')
        ? 'manual'
        : 'formulario';

      results.push({
        id: `whk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        orgId,
        sourcePlatform: forcedPlatform || 'zapier_make',
        channel,
        fullName: ensureMinLen(body.fullName || body.name || body.senderName, 2, 'Contacto Webhook', 120),
        email: clampInput(body.email, 180).toLowerCase(),
        phone: clampInput(body.phone || body.whatsapp, 50),
        location: clampInput(body.location || body.city, 120),
        declaredBudget: Math.max(0, Number(body.declaredBudget || body.budget || 0) || 0),
        messageSummary: clampInput(body.messageSummary || body.message || 'Consulta recibida vía webhook externo.', 900),
        campaignId: clampInput(body.campaignId, 128),
        utmSource: clampInput(body.utmSource || body.utm_source || channel, 80),
        utmMedium: clampInput(body.utmMedium || body.utm_medium || 'webhook', 80),
        utmCampaign: clampInput(body.utmCampaign || body.utm_campaign, 120),
        utmContent: clampInput(body.utmContent || body.utm_content, 120),
        fbclid: clampInput(body.fbclid, 160),
        gclid: clampInput(body.gclid, 160),
        receivedAt: nowIso,
      });
    }

    return results;
  }

  app.get('/api/webhooks/leads/:orgId', (req, res) => {
    const orgId = clampInput(req.params.orgId, 128);
    if (!ORG_ID_PATTERN.test(orgId)) {
      res.status(400).send('Identificador de organización inválido.');
      return;
    }

    const expectedToken = (process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim();
    if (!expectedToken) {
      res.status(503).send('META_WEBHOOK_VERIFY_TOKEN no está configurado en el servidor.');
      return;
    }

    const mode = clampInput(req.query['hub.mode'], 40);
    const token = clampInput(req.query['hub.verify_token'], 240);
    const challenge = clampInput(req.query['hub.challenge'], 240);

    if (mode === 'subscribe' && timingSafeEqualStr(token, expectedToken)) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }

    res.status(403).send('Verificación de webhook rechazada.');
  });

  app.post('/api/webhooks/leads/:orgId', (req, res) => {
    const orgId = clampInput(req.params.orgId, 128);
    if (!ORG_ID_PATTERN.test(orgId)) {
      res.status(400).json({ error: 'Identificador de organización inválido.' });
      return;
    }

    const metaAppSecret = (process.env.META_APP_SECRET || '').trim();
    const gelobWebhookToken = (process.env.GELOB_WEBHOOK_TOKEN || '').trim();
    if (!metaAppSecret && !gelobWebhookToken) {
      res.status(503).json({
        error:
          'Configurá META_APP_SECRET o GELOB_WEBHOOK_TOKEN en el entorno del servidor para aceptar webhooks externos.',
      });
      return;
    }

    let authorized = false;
    const sigHeader = clampInput(req.headers['x-hub-signature-256'], 200);
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (metaAppSecret && sigHeader.startsWith('sha256=') && rawBody) {
      const expectedSig = `sha256=${crypto.createHmac('sha256', metaAppSecret).update(rawBody).digest('hex')}`;
      if (timingSafeEqualStr(sigHeader, expectedSig)) {
        authorized = true;
      }
    }

    const tokenHeader = clampInput(req.headers['x-gelob-webhook-token'], 240);
    if (!authorized && gelobWebhookToken && timingSafeEqualStr(tokenHeader, gelobWebhookToken)) {
      authorized = true;
    }

    if (!authorized) {
      res.status(401).json({ error: 'Firma HMAC o token de webhook inválido.' });
      return;
    }

    const entries = normalizeInboundWebhookPayload(orgId, req.body);
    pushToOrgWebhookQueue(orgId, entries);
    res.json({
      ok: true,
      queuedCount: entries.length,
      leadIds: entries.map((e) => e.id),
    });
  });

  app.get('/api/webhooks/leads/:orgId/pending', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Sesión no autorizada.' });
        return;
      }

      const orgId = clampInput(req.params.orgId, 128);
      if (!ORG_ID_PATTERN.test(orgId)) {
        res.status(400).json({ error: 'Identificador de organización inválido.' });
        return;
      }

      res.json({
        pendingLeads: webhookLeadQueue.get(orgId) || [],
        configStatus: {
          metaWebhookTokenConfigured: Boolean((process.env.META_WEBHOOK_VERIFY_TOKEN || '').trim()),
          metaAppSecretConfigured: Boolean((process.env.META_APP_SECRET || '').trim()),
          gelobWebhookTokenConfigured: Boolean((process.env.GELOB_WEBHOOK_TOKEN || '').trim()),
          metaCapiConfigured: Boolean((process.env.META_CAPI_ACCESS_TOKEN || '').trim()),
          ga4MpConfigured: Boolean((process.env.GA4_API_SECRET || '').trim()),
        },
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al consultar cola de webhooks.',
      });
    }
  });

  app.post('/api/webhooks/leads/:orgId/ack', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Sesión no autorizada.' });
        return;
      }

      const orgId = clampInput(req.params.orgId, 128);
      if (!ORG_ID_PATTERN.test(orgId)) {
        res.status(400).json({ error: 'Identificador de organización inválido.' });
        return;
      }

      const ids = Array.isArray(req.body?.ids)
        ? new Set((req.body.ids as unknown[]).map((i) => clampInput(i, 128)))
        : new Set<string>();
      const current = webhookLeadQueue.get(orgId) || [];
      const remaining = current.filter((item) => !ids.has(item.id));
      webhookLeadQueue.set(orgId, remaining);
      res.json({ ok: true, remainingCount: remaining.length });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al confirmar sincronización.',
      });
    }
  });

  app.post('/api/webhooks/leads/:orgId/simulate', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Sesión no autorizada.' });
        return;
      }

      const orgId = clampInput(req.params.orgId, 128);
      if (!ORG_ID_PATTERN.test(orgId)) {
        res.status(400).json({ error: 'Identificador de organización inválido.' });
        return;
      }

      const entries = normalizeInboundWebhookPayload(orgId, req.body, 'simulacion');
      pushToOrgWebhookQueue(orgId, entries);
      res.json({ ok: true, pendingLeads: webhookLeadQueue.get(orgId) || [] });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al simular entrada de webhook.',
      });
    }
  });

  app.post('/api/conversions/dispatch', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Sesión no autorizada.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const platform = body.platform === 'ga4' ? 'ga4' : 'meta_capi';
      const eventName = ensureMinLen(body.eventName, 2, 'QualifiedLead', 64).replace(/[^a-zA-Z0-9_]/g, '_');
      const pixelOrMeasurementId = clampInput(body.pixelOrMeasurementId, 64);
      const leadRaw = (body.lead && typeof body.lead === 'object' ? body.lead : {}) as Record<string, unknown>;

      const email = clampInput(leadRaw.email, 180).toLowerCase();
      const phoneDigits = clampInput(leadRaw.phone, 50).replace(/\D/g, '');
      const currency = VALID_CURRENCIES.has(clampInput(leadRaw.currency, 8).toUpperCase())
        ? clampInput(leadRaw.currency, 8).toUpperCase()
        : 'USD';
      const closedRev = Math.max(0, Number(leadRaw.closedRevenue || 0) || 0);
      const declaredBudget = Math.max(0, Number(leadRaw.declaredBudget || 0) || 0);
      const eventValue = closedRev > 0 ? closedRev : declaredBudget > 0 ? Math.round(declaredBudget * 0.02) : 50;
      const fbclid = clampInput(leadRaw.fbclid, 160);
      const gclid = clampInput(leadRaw.gclid, 160);
      const leadId = clampInput(leadRaw.id, 128) || `lead_${Date.now()}`;

      if (platform === 'meta_capi') {
        if (!/^\d{8,24}$/.test(pixelOrMeasurementId)) {
          res.status(400).json({
            error: 'Ingresá un Meta Pixel ID numérico válido (8 a 24 dígitos) para enviar por Meta CAPI.',
          });
          return;
        }

        const userData: Record<string, unknown> = {};
        if (email) userData.em = [sha256Normalized(email)];
        if (phoneDigits) userData.ph = [sha256Normalized(phoneDigits)];
        if (fbclid) userData.fbc = `fb.1.${Date.now()}.${fbclid}`;

        const capiPayload: Record<string, unknown> = {
          data: [
            {
              event_name: eventName,
              event_time: Math.floor(Date.now() / 1000),
              event_id: `gelob_${leadId}_${eventName}`,
              action_source: 'system_generated',
              user_data: userData,
              custom_data: {
                currency,
                value: eventValue,
                lead_event_source: 'GELOB_CRM',
              },
            },
          ],
        };
        const testEventCode = clampInput(body.testEventCode, 64);
        if (testEventCode) {
          capiPayload.test_event_code = testEventCode;
        }

        const accessToken = (process.env.META_CAPI_ACCESS_TOKEN || '').trim();
        if (!accessToken) {
          res.json({
            sent: false,
            readyForDispatch: true,
            platform: 'meta_capi',
            missingEnvVar: 'META_CAPI_ACCESS_TOKEN',
            payloadPreview: capiPayload,
          });
          return;
        }

        const targetUrl = `https://graph.facebook.com/v21.0/${pixelOrMeasurementId}/events?access_token=${encodeURIComponent(accessToken)}`;
        const upstream = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(capiPayload),
        });
        const upstreamJson = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          res.status(502).json({
            error: `Meta CAPI rechazó el evento (${upstream.status}): ${JSON.stringify(upstreamJson).slice(0, 300)}`,
          });
          return;
        }

        res.json({
          sent: true,
          platform: 'meta_capi',
          upstreamResponse: upstreamJson,
          payloadPreview: capiPayload,
        });
        return;
      }

      // GA4 Measurement Protocol
      if (!/^G-[A-Z0-9]{6,20}$/.test(pixelOrMeasurementId)) {
        res.status(400).json({
          error: 'Ingresá un GA4 Measurement ID válido (ej. G-XXXXXXXXXX) para despachar por Measurement Protocol.',
        });
        return;
      }

      const ga4Payload = {
        client_id: gclid || `gelob.${leadId}`,
        events: [
          {
            name: eventName.toLowerCase().slice(0, 40),
            params: {
              currency,
              value: eventValue,
              lead_id: leadId,
              source_platform: 'gelob_crm',
            },
          },
        ],
      };

      const apiSecret = (process.env.GA4_API_SECRET || '').trim();
      if (!apiSecret) {
        res.json({
          sent: false,
          readyForDispatch: true,
          platform: 'ga4',
          missingEnvVar: 'GA4_API_SECRET',
          payloadPreview: ga4Payload,
        });
        return;
      }

      const ga4Url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(pixelOrMeasurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;
      const upstream = await fetch(ga4Url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ga4Payload),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `GA4 Measurement Protocol devolvió HTTP ${upstream.status}.` });
        return;
      }

      res.json({
        sent: true,
        platform: 'ga4',
        payloadPreview: ga4Payload,
      });
    } catch (error) {
      console.error('Error en /api/conversions/dispatch:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'No se pudo procesar la señal de conversión.',
      });
    }
  });

  // GELOB Creative Studio: Multimodal Art Director & Live Canvas Command Engine
  app.post('/api/creative-studio/director', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({
          error: 'Iniciá sesión para usar el Director Creativo IA.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const instruction = clampInput(body.instruction, 2000);
      const studioMode = clampInput(body.studioMode, 40) || 'asistente';
      const businessContext = clampInput(body.businessContext, 2500);
      const projectSummary = clampInput(body.projectSummary, 4000);
      const brandSummary = clampInput(body.brandSummary, 1000);
      const referenceImageDataUrl = clampInput(body.referenceImageDataUrl, 4_500_000);

      if (!instruction) {
        res.status(400).json({ error: 'Escribí o dictá una instrucción creativa.' });
        return;
      }

      const contentParts: Array<Record<string, unknown>> = [];
      if (referenceImageDataUrl.startsWith('data:image/')) {
        const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(referenceImageDataUrl);
        if (match && match[2].length <= 4_000_000) {
          contentParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }

      contentParts.push({
        text: `Sos el Director Creativo, Director de Arte, Fotógrafo Publicitario y Diseñador Gráfico senior de GELOB CREATIVE STUDIO.
El usuario trabaja en modalidad "${studioMode}". Respondé siempre en español claro y profesional.

Contexto del negocio / producto:
${businessContext || 'No especificado aún.'}

Kit de marca activo:
${brandSummary || 'Sin kit de marca definido aún.'}

Estado actual del proyecto y capas del lienzo:
${projectSummary || 'Lienzo inicial vacío.'}

Instrucción del usuario:
"${instruction}"

REGLAS OBLIGATORIAS:
1. NUNCA inventes precios, descuentos, testimonios, garantías ni datos comerciales que no estén en el contexto o instrucción.
2. Si el usuario pide modificar algo específico (ej: "cambiá el fondo", "agrandá el título", "hacelo más elegante", "sacá el elemento"), generá SOLO las operaciones necesarias en "operations" preservando las demás capas.
3. Usá colores hexadecimales válidos (#0f172a, #ffffff, #2563eb, etc.).
4. Tipos válidos de operación en "operations":
   - "set_background": usa bgType ("solid" | "gradient"), bgColor, bgColorEnd, gradientAngle.
   - "update_layer": usa targetLayerId (o targetRole: "headline"|"body"|"cta"|"eyebrow"|"first_shape"), text, color, fontSize, fontFamily, xPct, yPct, widthPct, opacity, animationIn.
   - "add_text_layer": usa layerName, text, color, fontSize, fontWeight, xPct, yPct, widthPct, animationIn.
   - "add_shape_layer": usa layerName, shapeType ("rect"|"circle"|"pill"), fill, xPct, yPct, widthPct, heightPct, opacity.
   - "remove_layer": usa targetLayerId o targetRole.
   - "apply_photo_adjustments": usa brightness, contrast, saturation, temperature, blur, vignette (números en rangos seguros: brightness/contrast/saturation 50-150, temperature -40 a 40, blur 0-12, vignette 0-60).
   - "set_format": usa formatId ("1:1"|"4:5"|"9:16"|"16:9"|"1200x628").
5. Si el usuario pide un video o storyboard, completá "storyboardScenes" con 3 a 5 escenas claras y concretas.
6. Recordá en "warnings" cuando falte un precio real, logo o foto auténtica del producto.`,
      });

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts: contentParts as never }],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              artDirection: {
                type: Type.OBJECT,
                properties: {
                  concept: { type: Type.STRING },
                  visualStyle: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  palette: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendedFonts: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['concept', 'visualStyle', 'rationale', 'palette', 'recommendedFonts'],
              },
              operations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    op: { type: Type.STRING },
                    targetLayerId: { type: Type.STRING },
                    targetRole: { type: Type.STRING },
                    layerName: { type: Type.STRING },
                    text: { type: Type.STRING },
                    color: { type: Type.STRING },
                    fill: { type: Type.STRING },
                    bgType: { type: Type.STRING },
                    bgColor: { type: Type.STRING },
                    bgColorEnd: { type: Type.STRING },
                    gradientAngle: { type: Type.NUMBER },
                    fontSize: { type: Type.NUMBER },
                    fontWeight: { type: Type.NUMBER },
                    fontFamily: { type: Type.STRING },
                    shapeType: { type: Type.STRING },
                    xPct: { type: Type.NUMBER },
                    yPct: { type: Type.NUMBER },
                    widthPct: { type: Type.NUMBER },
                    heightPct: { type: Type.NUMBER },
                    opacity: { type: Type.NUMBER },
                    brightness: { type: Type.NUMBER },
                    contrast: { type: Type.NUMBER },
                    saturation: { type: Type.NUMBER },
                    temperature: { type: Type.NUMBER },
                    blur: { type: Type.NUMBER },
                    vignette: { type: Type.NUMBER },
                    formatId: { type: Type.STRING },
                    animationIn: { type: Type.STRING },
                  },
                  required: ['op'],
                },
              },
              copyVariants: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    tone: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    primaryCopy: { type: Type.STRING },
                    ctaLabel: { type: Type.STRING },
                  },
                  required: ['tone', 'headline', 'primaryCopy', 'ctaLabel'],
                },
              },
              storyboardScenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    durationSec: { type: Type.NUMBER },
                    onScreenText: { type: Type.STRING },
                    voiceoverText: { type: Type.STRING },
                    visualDirection: { type: Type.STRING },
                  },
                  required: ['title', 'durationSec', 'onScreenText', 'voiceoverText', 'visualDirection'],
                },
              },
              warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['reply', 'artDirection', 'operations', 'copyVariants', 'storyboardScenes', 'warnings'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'El Director Creativo no devolvió respuesta.' });
        return;
      }
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      let parsedDirector: unknown;
      try {
        parsedDirector = JSON.parse(cleaned);
      } catch {
        res.status(502).json({ error: 'La respuesta del Director Creativo tuvo un formato inesperado. Probá de nuevo.' });
        return;
      }
      res.json({ result: parsedDirector, createdAt: new Date().toISOString() });
    } catch (error) {
      console.error('Error en /api/creative-studio/director:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'No se pudo procesar la instrucción creativa.',
      });
    }
  });

  app.post('/api/creative-studio/copy-and-qa', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Iniciá sesión para generar copys y revisiones.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const task = body.task === 'qa' ? 'qa' : 'copy';
      const tone = clampInput(body.tone, 60) || 'Profesional';
      const platform = clampInput(body.platform, 80) || 'Instagram / Meta Ads';
      const briefText = clampInput(body.briefText, 2500);
      const currentTexts = clampInput(body.currentTexts, 2000);

      if (!briefText && !currentTexts) {
        res.status(400).json({ error: 'Indicá el contexto comercial o textos actuales.' });
        return;
      }

      const ai = createGeminiClient();
      const prompt =
        task === 'qa'
          ? `Revisá ortografía, legibilidad, claridad comercial y cumplimiento publicitario de estos textos para ${platform}. No inventes precios ni garantías.
Contexto real del producto: ${briefText || 'General'}
Textos visibles en la pieza:
${currentTexts}`
          : `Actuá como Redactor Creativo publicitario de GELOB.
Creá 3 variantes reales en español con tono "${tone}" para "${platform}", sin inventar precios, testimonios ni promociones no informadas.
Contexto real:
${briefText}
Texto actual de referencia:
${currentTexts || 'Ninguno'}`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema:
            task === 'qa'
              ? {
                  type: Type.OBJECT,
                  properties: {
                    summary: { type: Type.STRING },
                    score: { type: Type.NUMBER },
                    issues: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          severity: { type: Type.STRING },
                          message: { type: Type.STRING },
                          suggestion: { type: Type.STRING },
                        },
                        required: ['severity', 'message', 'suggestion'],
                      },
                    },
                  },
                  required: ['summary', 'score', 'issues'],
                }
              : {
                  type: Type.OBJECT,
                  properties: {
                    variants: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          headline: { type: Type.STRING },
                          primaryCopy: { type: Type.STRING },
                          ctaLabel: { type: Type.STRING },
                          videoScript: { type: Type.STRING },
                        },
                        required: ['label', 'headline', 'primaryCopy', 'ctaLabel', 'videoScript'],
                      },
                    },
                  },
                  required: ['variants'],
                },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'No se recibió respuesta del motor de redacción.' });
        return;
      }
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      let parsedCopy: unknown;
      try {
        parsedCopy = JSON.parse(cleaned);
      } catch {
        res.status(502).json({ error: 'El motor de redacción devolvió un formato inesperado. Probá de nuevo.' });
        return;
      }
      res.json(parsedCopy);
    } catch (error) {
      console.error('Error en /api/creative-studio/copy-and-qa:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar copys o control de calidad.',
      });
    }
  });

  function sanitizeServerSvg(raw: string): string {
    const start = raw.indexOf('<svg');
    const end = raw.lastIndexOf('</svg>');
    if (start === -1 || end === -1 || end <= start) return '';
    let svg = raw.slice(start, end + 6);
    svg = svg.replace(/<script[\s\S]*?<\/script>/gi, '');
    svg = svg.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
    svg = svg.replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
    svg = svg.replace(/<object[\s\S]*?<\/object>/gi, '');
    svg = svg.replace(/<embed[\s\S]*?>/gi, '');
    svg = svg.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    svg = svg.replace(/\s(xlink:)?href\s*=\s*("(?!(#))[^"]*"|'(?!(#))[^']*')/gi, '');
    svg = svg.replace(/javascript:/gi, '');
    svg = svg.replace(/url\s*\(\s*["']?https?:[^)]*\)/gi, 'none');
    if (!/\sxmlns=/.test(svg)) {
      svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return svg.trim();
  }

  app.post('/api/creative-studio/free-svg-art', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Iniciá sesión para generar ilustraciones vectoriales gratis.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const prompt = clampInput(body.prompt, 1200);
      const style = clampInput(body.style, 60) || 'editorial';
      const width = Math.min(1920, Math.max(400, Number(body.width) || 1080));
      const height = Math.min(1920, Math.max(400, Number(body.height) || 1080));
      const primaryColor = clampInput(body.primaryColor, 20) || '#2563eb';
      const secondaryColor = clampInput(body.secondaryColor, 20) || '#0f172a';
      const accentColor = clampInput(body.accentColor, 20) || '#38bdf8';

      if (!prompt) {
        res.status(400).json({ error: 'Describí la ilustración o fondo que querés generar.' });
        return;
      }

      const ai = createGeminiClient();
      const systemPrompt = `Actuá como Ilustrador Vectorial Senior de GELOB Creative Studio.
Creá una composición SVG de alta calidad estética, limpia y moderna (NO texto largo dentro del SVG, dejá espacio visual para superponer titulares).
Estilo: ${style}.
Tamaño exacto: viewBox="0 0 ${width} ${height}".
Paleta sugerida: primario ${primaryColor}, secundario ${secondaryColor}, acento ${accentColor}.
Reglas estrictas de seguridad y calidad:
- Usá solo primitivas vectoriales SVG (<defs>, <linearGradient>, <radialGradient>, <rect>, <circle>, <ellipse>, <path>, <polygon>, <g>, <line>, <polyline>, filtros suaves <feGaussianBlur>).
- NO incluyas <script>, <image>, <foreignObject>, enlaces externos ni atributos on*.
- Usá capas orgánicas, iluminación suave, profundidad visual y composición equilibrada.
- Devolvé el SVG completo dentro del campo "svg".
Pedido del usuario: ${prompt}`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: systemPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              svg: { type: Type.STRING },
            },
            required: ['title', 'description', 'svg'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'No se recibió respuesta del generador vectorial.' });
        return;
      }
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      let parsed: { title?: string; description?: string; svg?: string };
      try {
        parsed = JSON.parse(cleaned) as { title?: string; description?: string; svg?: string };
      } catch {
        res.status(502).json({ error: 'No se pudo interpretar la ilustración generada. Probá de nuevo.' });
        return;
      }
      const cleanSvg = sanitizeServerSvg(String(parsed.svg || ''));
      if (!cleanSvg) {
        res.status(502).json({ error: 'El motor no devolvió un SVG válido. Probá reformulando la descripción.' });
        return;
      }
      res.json({
        title: String(parsed.title || 'Ilustración vectorial').slice(0, 80),
        description: String(parsed.description || '').slice(0, 220),
        svg: cleanSvg,
      });
    } catch (error) {
      console.error('Error en /api/creative-studio/free-svg-art:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar ilustración SVG gratis.',
      });
    }
  });

  app.post('/api/creative-studio/free-video-storyboard', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Iniciá sesión para generar guiones de video gratis.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const prompt = clampInput(body.prompt, 1500);
      const tone = clampInput(body.tone, 60) || 'Profesional y claro';
      const targetSec = Math.min(30, Math.max(6, Number(body.targetDurationSec) || 12));
      const sceneCount = Math.min(6, Math.max(3, Math.round(targetSec / 3.5)));
      const primaryColor = clampInput(body.primaryColor, 20) || '#2563eb';
      const secondaryColor = clampInput(body.secondaryColor, 20) || '#0f172a';
      const briefContext = clampInput(body.briefContext, 1200);

      if (!prompt) {
        res.status(400).json({ error: 'Contanos de qué trata el video que querés armar.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Sos Director Audiovisual de GELOB. Armá un video publicitario listo para renderizar en HTML5 Canvas/WebM de aproximadamente ${targetSec} segundos dividido en ${sceneCount} escenas.
Tono: ${tone}. Colores base de marca: primario ${primaryColor}, secundario ${secondaryColor}.
Contexto real del producto/negocio: ${briefContext || 'General'}
Pedido: ${prompt}
No inventes precios, descuentos ni garantías que no estén en el contexto.
Para cada escena definí:
- title (corto)
- durationSec (número entre 2 y 6)
- bgColor y bgColorEnd (colores hexadecimales con buen contraste para texto blanco)
- gradientAngle (0 a 360)
- onScreenText (titular breve impactante, máx 10 palabras)
- voiceoverText (subtítulo/locución clara, máx 18 palabras)
- visualDirection (breve)
- cameraMotion ("zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "static")
- transition ("fade" | "slide" | "cut")
- stockSearchQuery (2 a 4 palabras en inglés para buscar foto real en bancos gratuitos)
Y elegí audioMood: "none" | "corporate" | "energetic" | "minimal".`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              audioMood: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    durationSec: { type: Type.NUMBER },
                    bgColor: { type: Type.STRING },
                    bgColorEnd: { type: Type.STRING },
                    gradientAngle: { type: Type.NUMBER },
                    onScreenText: { type: Type.STRING },
                    voiceoverText: { type: Type.STRING },
                    visualDirection: { type: Type.STRING },
                    cameraMotion: { type: Type.STRING },
                    transition: { type: Type.STRING },
                    stockSearchQuery: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'durationSec',
                    'bgColor',
                    'bgColorEnd',
                    'gradientAngle',
                    'onScreenText',
                    'voiceoverText',
                    'visualDirection',
                    'cameraMotion',
                    'transition',
                    'stockSearchQuery',
                  ],
                },
              },
            },
            required: ['title', 'audioMood', 'scenes'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'No se recibió guion del motor audiovisual.' });
        return;
      }
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      let parsedBoard: unknown;
      try {
        parsedBoard = JSON.parse(cleaned);
      } catch {
        res.status(502).json({ error: 'No se pudo interpretar el guion de video. Probá de nuevo.' });
        return;
      }
      res.json(parsedBoard);
    } catch (error) {
      console.error('Error en /api/creative-studio/free-video-storyboard:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al generar guion de video.',
      });
    }
  });

  app.post('/api/creative-studio/free-media-search', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Iniciá sesión para buscar fotos y videos gratuitos.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const query = clampInput(body.query, 120);
      const mediaType = body.mediaType === 'video' ? 'video' : 'image';
      if (!query) {
        res.status(400).json({ error: 'Escribí qué tipo de foto o video querés buscar.' });
        return;
      }

      const pexelsKey = process.env.PEXELS_API_KEY?.trim() || '';
      const unsplashKey = process.env.UNSPLASH_ACCESS_KEY?.trim() || '';
      const items: Array<{
        id: string;
        source: 'wikimedia' | 'pexels' | 'unsplash';
        type: 'image' | 'video';
        title: string;
        thumbUrl: string;
        fullUrl: string;
        author: string;
        license: string;
        pageUrl: string;
        width?: number;
        height?: number;
      }> = [];

      // 1. Pexels (optional free key)
      if (pexelsKey) {
        try {
          const endpoint =
            mediaType === 'video'
              ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=8`
              : `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=8`;
          const pxRes = await fetch(endpoint, {
            headers: { Authorization: pexelsKey },
          });
          if (pxRes.ok) {
            const pxData = (await pxRes.json()) as Record<string, unknown>;
            if (mediaType === 'video') {
              const videos = (pxData.videos as Array<Record<string, unknown>>) || [];
              for (const v of videos) {
                const files = (v.video_files as Array<Record<string, unknown>>) || [];
                const mp4 =
                  files.find((f) => f.file_type === 'video/mp4' && Number(f.width) >= 640 && Number(f.width) <= 1920) ||
                  files[0];
                if (!mp4?.link) continue;
                const userObj = (v.user as Record<string, unknown>) || {};
                items.push({
                  id: `px_v_${v.id}`,
                  source: 'pexels',
                  type: 'video',
                  title: `Video Pexels #${v.id}`,
                  thumbUrl: String(v.image || ''),
                  fullUrl: String(mp4.link),
                  author: String(userObj.name || 'Pexels'),
                  license: 'Licencia gratuita Pexels',
                  pageUrl: String(v.url || 'https://www.pexels.com'),
                  width: Number(mp4.width) || undefined,
                  height: Number(mp4.height) || undefined,
                });
              }
            } else {
              const photos = (pxData.photos as Array<Record<string, unknown>>) || [];
              for (const p of photos) {
                const srcObj = (p.src as Record<string, unknown>) || {};
                if (!srcObj.large && !srcObj.medium) continue;
                items.push({
                  id: `px_i_${p.id}`,
                  source: 'pexels',
                  type: 'image',
                  title: String(p.alt || `Foto Pexels #${p.id}`),
                  thumbUrl: String(srcObj.medium || srcObj.large),
                  fullUrl: String(srcObj.large2x || srcObj.large || srcObj.original),
                  author: String(p.photographer || 'Pexels'),
                  license: 'Licencia gratuita Pexels',
                  pageUrl: String(p.url || 'https://www.pexels.com'),
                  width: Number(p.width) || undefined,
                  height: Number(p.height) || undefined,
                });
              }
            }
          }
        } catch (err) {
          console.warn('Pexels search warning:', err);
        }
      }

      // 2. Unsplash (optional free key, images)
      if (unsplashKey && mediaType === 'image') {
        try {
          const unRes = await fetch(
            `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=8`,
            { headers: { Authorization: `Client-ID ${unsplashKey}` } },
          );
          if (unRes.ok) {
            const unData = (await unRes.json()) as { results?: Array<Record<string, unknown>> };
            for (const r of unData.results || []) {
              const urls = (r.urls as Record<string, unknown>) || {};
              const userObj = (r.user as Record<string, unknown>) || {};
              const links = (r.links as Record<string, unknown>) || {};
              if (!urls.regular) continue;
              items.push({
                id: `un_${r.id}`,
                source: 'unsplash',
                type: 'image',
                title: String(r.alt_description || r.description || 'Fotografía Unsplash'),
                thumbUrl: String(urls.small || urls.regular),
                fullUrl: String(urls.regular),
                author: String(userObj.name || 'Unsplash'),
                license: 'Licencia gratuita Unsplash',
                pageUrl: String(links.html || 'https://unsplash.com'),
                width: Number(r.width) || undefined,
                height: Number(r.height) || undefined,
              });
            }
          }
        } catch (err) {
          console.warn('Unsplash search warning:', err);
        }
      }

      // 3. Wikimedia Commons (ALWAYS live, open license, NO API key needed)
      if (mediaType === 'image') {
        try {
          const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${encodeURIComponent(
            `${query} filetype:bitmap`,
          )}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960`;
          const wmRes = await fetch(wmUrl, {
            headers: { 'User-Agent': 'GELOBCreativeStudio/1.0' },
          });
          if (wmRes.ok) {
            const wmData = (await wmRes.json()) as {
              query?: { pages?: Record<string, Record<string, unknown>> };
            };
            const pages = Object.values(wmData.query?.pages || {});
            for (const pg of pages) {
              const infoList = (pg.imageinfo as Array<Record<string, unknown>>) || [];
              const info = infoList[0];
              if (!info) continue;
              const mime = String(info.mime || '');
              if (!mime.startsWith('image/') || mime.includes('tiff')) continue;
              const thumb = String(info.thumburl || info.url || '');
              if (!thumb.startsWith('https://upload.wikimedia.org/')) continue;
              const meta = (info.extmetadata as Record<string, { value?: string }>) || {};
              const rawArtist = String(meta.Artist?.value || 'Wikimedia Commons').replace(/<[^>]+>/g, '').trim();
              const licenseName = String(meta.LicenseShortName?.value || 'Creative Commons').replace(/<[^>]+>/g, '').trim();
              items.push({
                id: `wm_${pg.pageid}`,
                source: 'wikimedia',
                type: 'image',
                title: String(pg.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
                thumbUrl: thumb,
                fullUrl: thumb,
                author: rawArtist.slice(0, 60) || 'Wikimedia Commons',
                license: licenseName.slice(0, 60) || 'Creative Commons',
                pageUrl: String(info.descriptionurl || 'https://commons.wikimedia.org'),
                width: Number(info.thumbwidth || info.width) || undefined,
                height: Number(info.thumbheight || info.height) || undefined,
              });
            }
          }
        } catch (err) {
          console.warn('Wikimedia search warning:', err);
        }
      }

      res.json({
        items,
        sourcesAvailable: {
          wikimedia: true,
          pexels: Boolean(pexelsKey),
          unsplash: Boolean(unsplashKey),
        },
      });
    } catch (error) {
      console.error('Error en /api/creative-studio/free-media-search:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Error al buscar recursos gratuitos.',
      });
    }
  });

  const ALLOWED_PROXY_HOSTS = new Set([
    'upload.wikimedia.org',
    'images.pexels.com',
    'images.unsplash.com',
    'videos.pexels.com',
  ]);

  app.get('/api/creative-studio/proxy-media', async (req, res) => {
    try {
      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Iniciá sesión para importar recursos al lienzo.' });
        return;
      }

      const rawUrl = String(req.query.url || '').trim();
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: 'URL de recurso inválida.' });
        return;
      }

      if (parsed.protocol !== 'https:' || !ALLOWED_PROXY_HOSTS.has(parsed.hostname)) {
        res.status(403).json({ error: 'Origen de recurso no permitido.' });
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'GELOBCreativeStudio/1.0' },
        redirect: 'error',
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'No se pudo descargar el recurso seleccionado.' });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const allowedImage = contentType.startsWith('image/') && contentType !== 'image/svg+xml';
      const allowedVideo = contentType.startsWith('video/');
      if (!allowedImage && !allowedVideo) {
        res.status(400).json({ error: 'El recurso no es una imagen raster o video válido.' });
        return;
      }

      const len = Number(upstream.headers.get('content-length') || 0);
      if (len > 15 * 1024 * 1024) {
        res.status(413).json({ error: 'El recurso supera el límite de 15 MB.' });
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 15 * 1024 * 1024) {
        res.status(413).json({ error: 'El recurso supera el límite de 15 MB.' });
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(Buffer.from(arrayBuffer));
    } catch (error) {
      console.error('Error en /api/creative-studio/proxy-media:', error);
      res.status(500).json({ error: 'No se pudo importar el recurso.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GELOB server listening on port ${port}`);
  });
}

void startServer();

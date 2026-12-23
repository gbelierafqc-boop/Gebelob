import { describe, expect, it } from 'vitest';
import { CommercialGoalDraft, OrganizationLeadRecord } from '../../types/gelob';
import { LeadWriteData, mergeIncomingLead } from '../leadMerge';
import { findDuplicateLead, scoreLeadCompatibility } from '../leadScoring';
import { parseMoneyInput } from '../moneyParsing';

describe('montos escritos por personas', () => {
  it.each([
    ['50.000', 50000],
    ['50,000', 50000],
    ['50000', 50000],
    ['60000.00', 60000],
    ['50.000,50', 50000.5],
    ['1.500.000', 1500000],
    ['USD 50.000', 50000],
    ['50 mil', 50000],
    ['50k', 50000],
    ['1,5 millones', 1500000],
    ['50 000', 50000],
    ['entre 50.000 y 100.000', 50000],
    ['50 a 100 mil', 50000],
    ['50.000_a_100.000_usd', 50000],
    ['0,5', 0.5],
    ['sin definir', 0],
    ['', 0],
  ])('%s -> %d', (input, expected) => expect(parseMoneyInput(input)).toBe(expected));
});

const LEAD: OrganizationLeadRecord = {
  id: 'l1', orgId: 'o', createdByUid: 'u', fullName: 'Ana Pérez', email: 'ana@ejemplo.com',
  phone: '+54 9 11 5555-0199', sectorId: 'franquicias', location: 'Rosario', declaredBudget: 60000,
  currency: 'USD', urgency: 'inmediata', originChannel: 'instagram', campaignId: 'c1', consentRecorded: true,
  verificationStatus: 'verificado', pipelineStage: 'venta_concretada', closedRevenue: 60000, score: 90,
  priorityLabel: 'prioridad_alta', scoreBreakdown: [], notes: 'Firmó', leadCategory: 'premium',
};

describe('consulta repetida de un lead existente', () => {
  it('no pisa la venta ni los datos ya cargados', () => {
    const { id: _i, orgId: _o, createdByUid: _c, ...base } = LEAD;
    const incoming: LeadWriteData = {
      ...base, location: '', email: '', declaredBudget: 0, pipelineStage: 'nuevo', closedRevenue: 0,
      score: 20, leadCategory: 'pendiente_validacion', verificationStatus: 'declarado', notes: 'Volvió a escribir',
    };
    expect(mergeIncomingLead(LEAD, incoming)).toMatchObject({
      pipelineStage: 'venta_concretada', closedRevenue: 60000, email: 'ana@ejemplo.com', location: 'Rosario',
      declaredBudget: 60000, score: 90, leadCategory: 'premium', verificationStatus: 'verificado',
      notes: 'Volvió a escribir\nFirmó',
    });
  });

  it('reconoce el mismo teléfono con distinto formato', () => {
    expect(findDuplicateLead([LEAD], '', '011 5555-0199')?.id).toBe('l1');
    expect(findDuplicateLead([LEAD], '', '11 5555 0198')).toBeNull();
  });
});

describe('presupuesto no informado', () => {
  const score = (declaredBudget: number) =>
    scoreLeadCompatibility({
      declaredBudget, urgency: '30_dias', location: 'Rosario', originChannel: 'whatsapp',
      verificationStatus: 'declarado', consentRecorded: true, fullName: 'Ana Pérez', email: '',
      phone: '1155550199', overrideMin: 50000,
      goalDraft: { sectorId: 'franquicias', budgetMin: '', budgetMax: '', estimatedTicket: '', locationScope: '' } as CommercialGoalDraft,
    }).leadCategory;

  it('pide validar en lugar de descartar', () => {
    expect(score(0)).toBe('pendiente_validacion');
    expect(score(1000)).toBe('no_calificado');
  });
});

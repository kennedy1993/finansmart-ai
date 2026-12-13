import { describe, expect, it } from 'vitest';
import { effectiveAssistantPlan } from './assistantUsage.ts';

describe('plano efetivo do assistente', () => {
  const now = new Date('2026-12-13T15:00:00.000Z');

  it('mantém o Pro até a data de vencimento após cancelamento e rebaixa depois dela', () => {
    expect(
      effectiveAssistantPlan('free', { status: 'cancelled', currentPeriodEnd: '2026-12-14T15:00:00.000Z' }, now),
    ).toBe('pro');
    expect(
      effectiveAssistantPlan('pro', { status: 'cancelled', currentPeriodEnd: '2026-12-13T14:59:59.000Z' }, now),
    ).toBe('free');
  });

  it('não ativa planos pendentes ou pausados', () => {
    expect(effectiveAssistantPlan('free', { status: 'pending', currentPeriodEnd: null }, now)).toBe('free');
    expect(effectiveAssistantPlan('pro', { status: 'paused', currentPeriodEnd: null }, now)).toBe('free');
    expect(effectiveAssistantPlan('free', { status: 'authorized', currentPeriodEnd: null }, now)).toBe('free');
    expect(
      effectiveAssistantPlan('free', { status: 'authorized', currentPeriodEnd: '2026-12-14T15:00:00.000Z' }, now),
    ).toBe('pro');
  });
});

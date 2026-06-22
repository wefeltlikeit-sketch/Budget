import type { BudgetState, Expense, ProjectionSettings } from './types';
import { initialExpenses } from '../data/initialExpenses';

const STORAGE_KEY = 'budget-tool-state';

const defaultProjectionSettings: ProjectionSettings = {
  inflationRate: 3,
  categoryMultipliers: {},
  toggles: {
    eliminateCommuting: false,
    addHealthcarePremium: false,
    eliminateMortgage: false,
    reducedEntertainment: false,
  },
  healthcarePremiumAmount: 500,
};

export function loadState(): BudgetState {
  if (typeof window === 'undefined') {
    return { expenses: initialExpenses, projectionSettings: defaultProjectionSettings, lastUpdated: new Date().toISOString() };
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { expenses: initialExpenses, projectionSettings: defaultProjectionSettings, lastUpdated: new Date().toISOString() };
  }
  try {
    return JSON.parse(raw) as BudgetState;
  } catch {
    return { expenses: initialExpenses, projectionSettings: defaultProjectionSettings, lastUpdated: new Date().toISOString() };
  }
}

export function saveState(state: BudgetState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, lastUpdated: new Date().toISOString() }));
}

export function resetToDefaults(): BudgetState {
  const state = { expenses: initialExpenses, projectionSettings: defaultProjectionSettings, lastUpdated: new Date().toISOString() };
  saveState(state);
  return state;
}

export function getMonthlyAmount(expense: Expense): number {
  switch (expense.frequency) {
    case 'monthly': return expense.amount;
    case 'annual': return expense.amount / 12;
    case 'quarterly': return expense.amount / 3;
    case 'one-time': return 0;
    default: return expense.amount;
  }
}

export function getAnnualAmount(expense: Expense): number {
  switch (expense.frequency) {
    case 'monthly': return expense.amount * 12;
    case 'annual': return expense.amount;
    case 'quarterly': return expense.amount * 4;
    case 'one-time': return expense.amount;
    default: return expense.amount * 12;
  }
}

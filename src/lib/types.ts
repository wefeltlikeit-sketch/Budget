export type ExpenseType = 'imported' | 'manual';
export type Frequency = 'monthly' | 'annual' | 'one-time' | 'quarterly';

export type Category =
  | 'Mortgage'
  | 'Utilities'
  | 'Subscriptions'
  | 'Food'
  | 'Entertainment'
  | 'Pets'
  | 'Car Maintenance'
  | 'Clothing'
  | 'Travel'
  | 'Medical'
  | 'Insurance'
  | 'Cell Phone'
  | 'Internet'
  | 'Loan Payment'
  | 'Miscellaneous';

export interface Expense {
  id: string;
  name: string;
  amount: number;
  category: Category;
  account?: string;
  frequency: Frequency;
  dueDate?: string;
  type: ExpenseType;
  isProjected: boolean;
  active: boolean;
}

export interface ProjectionSettings {
  inflationRate: number;
  categoryMultipliers: Record<string, number>;
  toggles: {
    eliminateCommuting: boolean;
    addHealthcarePremium: boolean;
    eliminateMortgage: boolean;
    reducedEntertainment: boolean;
  };
  healthcarePremiumAmount: number;
}

export interface BudgetState {
  expenses: Expense[];
  projectionSettings: ProjectionSettings;
  lastUpdated: string;
}

import { useState, useEffect, useCallback } from 'react';
import type { BudgetState, Expense } from '../lib/types';
import { loadState, saveState, resetToDefaults } from '../lib/store';
import { ExpenseManager } from './ExpenseManager';
import { Dashboard } from './Dashboard';
import { ProjectionView } from './ProjectionView';

type Tab = 'dashboard' | 'expenses' | 'projections';

export default function BudgetApp() {
  const [state, setState] = useState<BudgetState | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  useEffect(() => {
    setState(loadState());
  }, []);

  const updateState = useCallback((updater: (prev: BudgetState) => BudgetState) => {
    setState(prev => {
      if (!prev) return prev;
      const next = updater(prev);
      saveState(next);
      return next;
    });
  }, []);

  if (!state) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="text-gray-400 text-lg">Loading...</div>
    </div>
  );

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'expenses', label: 'Expense Manager' },
    { id: 'projections', label: 'Retirement Simulator' },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Budget Planner</h1>
            <p className="text-sm text-gray-400">Retirement Planning Tool</p>
          </div>
          <button
            onClick={() => { if (confirm('Reset all data to defaults?')) setState(resetToDefaults()); }}
            className="text-xs text-gray-500 hover:text-red-400 transition-colors"
          >
            Reset to Defaults
          </button>
        </div>
      </header>

      <nav className="bg-gray-900 border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-gray-400 hover:text-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === 'dashboard' && <Dashboard state={state} />}
        {activeTab === 'expenses' && <ExpenseManager state={state} updateState={updateState} />}
        {activeTab === 'projections' && <ProjectionView state={state} updateState={updateState} />}
      </main>
    </div>
  );
}

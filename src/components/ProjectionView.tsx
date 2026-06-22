import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import type { BudgetState, ProjectionSettings, Category } from '../lib/types';
import { getMonthlyAmount } from '../lib/store';

const SLIDER_CATEGORIES: Category[] = [
  'Food', 'Entertainment', 'Travel', 'Medical', 'Clothing',
  'Pets', 'Car Maintenance', 'Utilities', 'Subscriptions',
];

interface Props {
  state: BudgetState;
  updateState: (updater: (prev: BudgetState) => BudgetState) => void;
}

export function ProjectionView({ state, updateState }: Props) {
  const { projectionSettings: ps } = state;

  function setPs(updater: (prev: ProjectionSettings) => ProjectionSettings) {
    updateState(prev => ({ ...prev, projectionSettings: updater(prev.projectionSettings) }));
  }

  function setToggle(key: keyof ProjectionSettings['toggles'], val: boolean) {
    setPs(prev => ({ ...prev, toggles: { ...prev.toggles, [key]: val } }));
  }

  function setCategoryMultiplier(cat: string, val: number) {
    setPs(prev => ({ ...prev, categoryMultipliers: { ...prev.categoryMultipliers, [cat]: val } }));
  }

  const activeExpenses = state.expenses.filter(e => e.active);

  const projectedMonthly = useMemo(() => {
    let total = 0;
    for (const e of activeExpenses) {
      if (ps.toggles.eliminateMortgage && e.category === 'Mortgage') continue;
      if (ps.toggles.eliminateCommuting && e.category === 'Car Maintenance') continue;

      let monthly = getMonthlyAmount(e);
      const mult = ps.categoryMultipliers[e.category] ?? 100;
      monthly = monthly * (mult / 100);

      if (ps.toggles.reducedEntertainment && e.category === 'Entertainment') {
        monthly = monthly * 0.5;
      }

      total += monthly;
    }
    if (ps.toggles.addHealthcarePremium) {
      total += ps.healthcarePremiumAmount;
    }
    return total;
  }, [activeExpenses, ps]);

  const currentMonthly = useMemo(() =>
    activeExpenses.reduce((s, e) => s + getMonthlyAmount(e), 0),
    [activeExpenses]
  );

  const projectionData = useMemo(() => {
    const data = [];
    for (let year = 0; year <= 20; year++) {
      const inflationFactor = Math.pow(1 + ps.inflationRate / 100, year);
      data.push({
        year: `Year ${year}`,
        current: parseFloat((currentMonthly * inflationFactor).toFixed(2)),
        projected: parseFloat((projectedMonthly * inflationFactor).toFixed(2)),
      });
    }
    return data;
  }, [currentMonthly, projectedMonthly, ps.inflationRate]);

  const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const diff = projectedMonthly - currentMonthly;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Controls */}
      <div className="lg:col-span-1 space-y-6">
        {/* Inflation */}
        <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
          <h3 className="font-semibold mb-4 text-gray-200">Global Inflation Rate</h3>
          <div className="flex items-center gap-3">
            <input type="range" min={0} max={10} step={0.5} value={ps.inflationRate}
              onChange={e => setPs(prev => ({ ...prev, inflationRate: parseFloat(e.target.value) }))}
              className="flex-1 accent-blue-500" />
            <span className="text-blue-400 font-mono w-12 text-right">{ps.inflationRate}%</span>
          </div>
          <p className="text-xs text-gray-500 mt-2">Applied annually to all costs over the projection period</p>
        </div>

        {/* Lifestyle Toggles */}
        <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
          <h3 className="font-semibold mb-4 text-gray-200">Retirement Lifestyle Changes</h3>
          <div className="space-y-3">
            <Toggle label="Eliminate Mortgage" description="House paid off / renting" checked={ps.toggles.eliminateMortgage} onChange={v => setToggle('eliminateMortgage', v)} />
            <Toggle label="Eliminate Commuting" description="Remove Car Maintenance expenses" checked={ps.toggles.eliminateCommuting} onChange={v => setToggle('eliminateCommuting', v)} />
            <Toggle label="Add Healthcare Premium" description={`Add ${fmt(ps.healthcarePremiumAmount)}/mo`} checked={ps.toggles.addHealthcarePremium} onChange={v => setToggle('addHealthcarePremium', v)} />
            <Toggle label="Reduce Entertainment" description="Cut entertainment in half" checked={ps.toggles.reducedEntertainment} onChange={v => setToggle('reducedEntertainment', v)} />
          </div>
          {ps.toggles.addHealthcarePremium && (
            <div className="mt-4 pt-4 border-t border-gray-800">
              <label className="text-xs text-gray-400 block mb-2">Healthcare Premium Amount</label>
              <div className="flex items-center gap-3">
                <input type="range" min={100} max={2000} step={50} value={ps.healthcarePremiumAmount}
                  onChange={e => setPs(prev => ({ ...prev, healthcarePremiumAmount: parseInt(e.target.value) }))}
                  className="flex-1 accent-blue-500" />
                <span className="text-blue-400 font-mono w-16 text-right">{fmt(ps.healthcarePremiumAmount)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Category Sliders */}
        <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
          <h3 className="font-semibold mb-4 text-gray-200">Category Adjustments</h3>
          <div className="space-y-4">
            {SLIDER_CATEGORIES.map(cat => {
              const mult = ps.categoryMultipliers[cat] ?? 100;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-400">{cat}</span>
                    <span className={`font-mono ${mult < 100 ? 'text-emerald-400' : mult > 100 ? 'text-amber-400' : 'text-gray-400'}`}>{mult}%</span>
                  </div>
                  <input type="range" min={0} max={300} step={5} value={mult}
                    onChange={e => setCategoryMultiplier(cat, parseInt(e.target.value))}
                    className="w-full accent-blue-500" />
                </div>
              );
            })}
          </div>
          <button onClick={() => setPs(prev => ({ ...prev, categoryMultipliers: {} }))}
            className="mt-4 text-xs text-gray-500 hover:text-gray-300 transition-colors">
            Reset all to 100%
          </button>
        </div>
      </div>

      {/* Results */}
      <div className="lg:col-span-2 space-y-6">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
            <p className="text-xs text-gray-400 mb-1">Current Monthly</p>
            <p className="text-2xl font-bold text-gray-200">{fmt(currentMonthly)}</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
            <p className="text-xs text-gray-400 mb-1">Projected Monthly</p>
            <p className="text-2xl font-bold text-blue-400">{fmt(projectedMonthly)}</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
            <p className="text-xs text-gray-400 mb-1">Monthly Difference</p>
            <p className={`text-2xl font-bold ${diff < 0 ? 'text-emerald-400' : diff > 0 ? 'text-red-400' : 'text-gray-400'}`}>
              {diff >= 0 ? '+' : ''}{fmt(diff)}
            </p>
          </div>
        </div>

        {/* Annual Summary */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
            <p className="text-xs text-gray-400 mb-1">Projected Annual Spend</p>
            <p className="text-xl font-bold text-blue-400">{fmt(projectedMonthly * 12)}</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
            <p className="text-xs text-gray-400 mb-1">10-Year Total (w/ inflation)</p>
            <p className="text-xl font-bold text-purple-400">
              {fmt(projectionData.slice(1, 11).reduce((s, d) => s + d.projected * 12, 0))}
            </p>
          </div>
        </div>

        {/* Chart */}
        <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
          <h3 className="font-semibold mb-4 text-gray-200">20-Year Cost Projection (Monthly, with Inflation)</h3>
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={projectionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#9ca3af' }} interval={4} />
              <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <Tooltip formatter={(v: number) => fmt(v)} />
              <Legend />
              <Line type="monotone" dataKey="current" name="Current Spend" stroke="#6b7280" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="projected" name="Projected (Retirement)" stroke="#3b82f6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Active Toggles Summary */}
        <div className="bg-gray-900 rounded-xl p-5 border border-gray-800">
          <h3 className="font-semibold mb-3 text-gray-200 text-sm">Active Adjustments</h3>
          <div className="flex flex-wrap gap-2">
            {ps.toggles.eliminateMortgage && <Badge label="No Mortgage" color="emerald" />}
            {ps.toggles.eliminateCommuting && <Badge label="No Commuting" color="emerald" />}
            {ps.toggles.addHealthcarePremium && <Badge label={`+Healthcare ${fmt(ps.healthcarePremiumAmount)}/mo`} color="amber" />}
            {ps.toggles.reducedEntertainment && <Badge label="50% Entertainment" color="blue" />}
            {Object.entries(ps.categoryMultipliers).filter(([, v]) => v !== 100).map(([cat, v]) => (
              <Badge key={cat} label={`${cat}: ${v}%`} color={v < 100 ? 'emerald' : 'amber'} />
            ))}
            {!ps.toggles.eliminateMortgage && !ps.toggles.eliminateCommuting && !ps.toggles.addHealthcarePremium &&
              !ps.toggles.reducedEntertainment && Object.values(ps.categoryMultipliers).every(v => v === 100) &&
              <span className="text-xs text-gray-500">No adjustments active — use controls to model retirement</span>
            }
          </div>
        </div>
      </div>
    </div>
  );
}

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-200">{label}</p>
        <p className="text-xs text-gray-500">{description}</p>
      </div>
      <button onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-gray-700'}`}>
        <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  );
}

function Badge({ label, color }: { label: string; color: 'emerald' | 'amber' | 'blue' }) {
  const colors = { emerald: 'bg-emerald-900/40 text-emerald-300', amber: 'bg-amber-900/40 text-amber-300', blue: 'bg-blue-900/40 text-blue-300' };
  return <span className={`text-xs px-2.5 py-1 rounded-full ${colors[color]}`}>{label}</span>;
}

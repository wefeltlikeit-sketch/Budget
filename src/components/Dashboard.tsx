import { useMemo } from 'react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { BudgetState } from '../lib/types';
import { getMonthlyAmount, getAnnualAmount } from '../lib/store';

const COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#06b6d4', '#f97316', '#84cc16', '#ec4899', '#14b8a6',
  '#6366f1', '#a855f7', '#fb923c', '#4ade80', '#38bdf8',
];

interface Props {
  state: BudgetState;
}

export function Dashboard({ state }: Props) {
  const activeExpenses = state.expenses.filter(e => e.active);

  const monthlyTotal = useMemo(() => activeExpenses.reduce((sum, e) => sum + getMonthlyAmount(e), 0), [activeExpenses]);
  const annualTotal = useMemo(() => activeExpenses.reduce((sum, e) => sum + getAnnualAmount(e), 0), [activeExpenses]);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of activeExpenses) {
      map[e.category] = (map[e.category] || 0) + getMonthlyAmount(e);
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value: parseFloat(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [activeExpenses]);

  const fixedCategories = new Set(['Mortgage', 'Utilities', 'Cell Phone', 'Internet', 'Insurance', 'Loan Payment']);
  const fixedTotal = useMemo(() =>
    activeExpenses.filter(e => fixedCategories.has(e.category)).reduce((s, e) => s + getMonthlyAmount(e), 0),
    [activeExpenses]
  );
  const variableTotal = monthlyTotal - fixedTotal;

  const fixedVsVariable = [
    { name: 'Fixed', value: parseFloat(fixedTotal.toFixed(2)) },
    { name: 'Variable', value: parseFloat(variableTotal.toFixed(2)) },
  ];

  const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SummaryCard label="Monthly Total" value={fmt(monthlyTotal)} sub={`${activeExpenses.length} active expenses`} color="blue" />
        <SummaryCard label="Annual Total" value={fmt(annualTotal)} sub="Projected yearly spend" color="emerald" />
        <SummaryCard label="Fixed vs Variable" value={`${Math.round((fixedTotal / monthlyTotal) * 100)}% fixed`} sub={`${fmt(fixedTotal)} fixed / ${fmt(variableTotal)} variable`} color="purple" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
          <h2 className="text-lg font-semibold mb-4">Monthly Spend by Category</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v: number) => fmt(v)} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
          <h2 className="text-lg font-semibold mb-4">Fixed vs Variable Costs</h2>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={fixedVsVariable} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                <Cell fill="#3b82f6" />
                <Cell fill="#f59e0b" />
              </Pie>
              <Tooltip formatter={(v: number) => fmt(v)} />
            </PieChart>
          </ResponsiveContainer>

          <h2 className="text-lg font-semibold mt-6 mb-4">Category Breakdown (Monthly)</h2>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={byCategory} layout="vertical" margin={{ left: 60 }}>
              <XAxis type="number" tickFormatter={(v) => `$${v}`} tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} width={90} />
              <Tooltip formatter={(v: number) => fmt(v)} />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Breakdown Table */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-800">
          <h2 className="text-lg font-semibold">Category Summary</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400">
              <th className="px-6 py-3 text-left">Category</th>
              <th className="px-6 py-3 text-right">Monthly</th>
              <th className="px-6 py-3 text-right">Annual</th>
              <th className="px-6 py-3 text-right">% of Budget</th>
            </tr>
          </thead>
          <tbody>
            {byCategory.map((cat, i) => (
              <tr key={cat.name} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                <td className="px-6 py-3 flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full inline-block" style={{ background: COLORS[i % COLORS.length] }} />
                  {cat.name}
                </td>
                <td className="px-6 py-3 text-right font-mono">{fmt(cat.value)}</td>
                <td className="px-6 py-3 text-right font-mono">{fmt(cat.value * 12)}</td>
                <td className="px-6 py-3 text-right text-gray-400">{((cat.value / monthlyTotal) * 100).toFixed(1)}%</td>
              </tr>
            ))}
            <tr className="bg-gray-800/50 font-semibold">
              <td className="px-6 py-3">Total</td>
              <td className="px-6 py-3 text-right font-mono text-blue-400">{fmt(monthlyTotal)}</td>
              <td className="px-6 py-3 text-right font-mono text-blue-400">{fmt(annualTotal)}</td>
              <td className="px-6 py-3 text-right text-gray-400">100%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  const colors: Record<string, string> = { blue: 'text-blue-400', emerald: 'text-emerald-400', purple: 'text-purple-400' };
  return (
    <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
      <p className="text-sm text-gray-400 mb-1">{label}</p>
      <p className={`text-3xl font-bold ${colors[color]} mb-1`}>{value}</p>
      <p className="text-xs text-gray-500">{sub}</p>
    </div>
  );
}

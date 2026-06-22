import { useState, useRef } from 'react';
import type { BudgetState, Expense, Category, Frequency, ExpenseType } from '../lib/types';
import { getMonthlyAmount } from '../lib/store';

const CATEGORIES: Category[] = [
  'Mortgage', 'Utilities', 'Subscriptions', 'Food', 'Entertainment',
  'Pets', 'Car Maintenance', 'Clothing', 'Travel', 'Medical',
  'Insurance', 'Cell Phone', 'Internet', 'Loan Payment', 'Miscellaneous',
];

const FREQUENCIES: Frequency[] = ['monthly', 'annual', 'quarterly', 'one-time'];

interface Props {
  state: BudgetState;
  updateState: (updater: (prev: BudgetState) => BudgetState) => void;
}

function genId() {
  return `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const emptyForm = (): Partial<Expense> => ({
  name: '',
  amount: 0,
  category: 'Miscellaneous',
  frequency: 'monthly',
  account: '',
  type: 'manual',
  isProjected: false,
  active: true,
});

type SubTab = 'all' | 'imported' | 'manual';

export function ExpenseManager({ state, updateState }: Props) {
  const [subTab, setSubTab] = useState<SubTab>('all');
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Expense>>(emptyForm());
  const [search, setSearch] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = state.expenses.filter(e => {
    const matchesTab = subTab === 'all' || e.type === subTab;
    const matchesSearch = e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.category.toLowerCase().includes(search.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  function openAdd() {
    setEditId(null);
    setForm(emptyForm());
    setShowForm(true);
  }

  function openEdit(e: Expense) {
    setEditId(e.id);
    setForm({ ...e });
    setShowForm(true);
  }

  function saveForm() {
    if (!form.name || !form.amount) return;
    updateState(prev => {
      const expense: Expense = {
        id: editId ?? genId(),
        name: form.name!,
        amount: Number(form.amount),
        category: form.category as Category,
        frequency: form.frequency as Frequency,
        account: form.account,
        type: (form.type ?? 'manual') as ExpenseType,
        isProjected: form.isProjected ?? false,
        active: form.active ?? true,
        dueDate: form.dueDate,
      };
      const expenses = editId
        ? prev.expenses.map(e => e.id === editId ? expense : e)
        : [...prev.expenses, expense];
      return { ...prev, expenses };
    });
    setShowForm(false);
  }

  function deleteExpense(id: string) {
    if (!confirm('Delete this expense?')) return;
    updateState(prev => ({ ...prev, expenses: prev.expenses.filter(e => e.id !== id) }));
  }

  function toggleActive(id: string) {
    updateState(prev => ({
      ...prev,
      expenses: prev.expenses.map(e => e.id === id ? { ...e, active: !e.active } : e),
    }));
  }

  function handleCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = ev.target?.result as string;
      const lines = text.trim().split('\n');
      const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
      const rows = lines.slice(1).map(line => {
        const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? '']));
      });
      const newExpenses: Expense[] = rows.map(row => ({
        id: genId(),
        name: row['Name'] || row['name'] || 'Unknown',
        amount: parseFloat((row['Amount'] || row['amount'] || '0').replace(/[$,]/g, '')),
        category: (row['Category'] || row['category'] || 'Miscellaneous') as Category,
        account: row['Account'] || row['account'] || '',
        frequency: 'monthly' as Frequency,
        dueDate: row['DueDate'] || row['dueDate'] || '',
        type: 'imported' as ExpenseType,
        isProjected: false,
        active: true,
      }));
      updateState(prev => ({ ...prev, expenses: [...prev.expenses, ...newExpenses] }));
      alert(`Imported ${newExpenses.length} expenses.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  const monthlyTotal = filtered.filter(e => e.active).reduce((s, e) => s + getMonthlyAmount(e), 0);

  const subTabs: { id: SubTab; label: string }[] = [
    { id: 'all', label: 'All Expenses' },
    { id: 'imported', label: 'Imported' },
    { id: 'manual', label: 'Manual Entries' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-gray-900 rounded-lg p-1 border border-gray-800">
          {subTabs.map(t => (
            <button key={t.id} onClick={() => setSubTab(t.id)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${subTab === t.id ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <input ref={fileRef} type="file" accept=".csv" onChange={handleCSV} className="hidden" />
          <button onClick={() => fileRef.current?.click()}
            className="px-4 py-2 text-sm bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg border border-gray-700 transition-colors">
            Import CSV
          </button>
          <button onClick={openAdd}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
            + Add Expense
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <input
          type="text"
          placeholder="Search expenses..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500"
        />
        <span className="text-sm text-gray-400">
          {filtered.filter(e => e.active).length} active · {fmt(monthlyTotal)}/mo
        </span>
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-lg p-6 shadow-2xl">
            <h3 className="text-lg font-semibold mb-4">{editId ? 'Edit Expense' : 'Add Expense'}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-xs text-gray-400 mb-1">Name</label>
                <input value={form.name ?? ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Amount ($)</label>
                <input type="number" step="0.01" value={form.amount ?? ''} onChange={e => setForm(f => ({ ...f, amount: parseFloat(e.target.value) }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Frequency</label>
                <select value={form.frequency} onChange={e => setForm(f => ({ ...f, frequency: e.target.value as Frequency }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                  {FREQUENCIES.map(f => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value as Category }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Account</label>
                <input value={form.account ?? ''} onChange={e => setForm(f => ({ ...f, account: e.target.value }))}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div className="col-span-2 flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-400">
                  <input type="checkbox" checked={form.isProjected ?? false} onChange={e => setForm(f => ({ ...f, isProjected: e.target.checked }))}
                    className="rounded border-gray-600 bg-gray-800" />
                  Projected (future) expense
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-400">
                  <input type="checkbox" checked={form.active ?? true} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))}
                    className="rounded border-gray-600 bg-gray-800" />
                  Active
                </label>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={saveForm}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg py-2 text-sm font-medium transition-colors">
                {editId ? 'Save Changes' : 'Add Expense'}
              </button>
              <button onClick={() => setShowForm(false)}
                className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-lg py-2 text-sm font-medium transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider">
              <th className="px-4 py-3 text-left w-8"></th>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Category</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-center">Freq.</th>
              <th className="px-4 py-3 text-right">Monthly</th>
              <th className="px-4 py-3 text-center">Type</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(expense => (
              <tr key={expense.id}
                className={`border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors ${!expense.active ? 'opacity-40' : ''}`}>
                <td className="px-4 py-3">
                  <button onClick={() => toggleActive(expense.id)}
                    className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${expense.active ? 'border-blue-500 bg-blue-500' : 'border-gray-600'}`}>
                    {expense.active && <span className="text-white text-xs">✓</span>}
                  </button>
                </td>
                <td className="px-4 py-3 font-medium">{expense.name}</td>
                <td className="px-4 py-3 text-gray-400">{expense.category}</td>
                <td className="px-4 py-3 text-right font-mono">{fmt(expense.amount)}</td>
                <td className="px-4 py-3 text-center text-gray-400 text-xs">{expense.frequency}</td>
                <td className="px-4 py-3 text-right font-mono text-blue-300">{fmt(getMonthlyAmount(expense))}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${expense.type === 'imported' ? 'bg-gray-700 text-gray-300' : 'bg-blue-900/50 text-blue-300'}`}>
                    {expense.type}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => openEdit(expense)} className="text-gray-400 hover:text-blue-400 transition-colors">Edit</button>
                    <button onClick={() => deleteExpense(expense.id)} className="text-gray-400 hover:text-red-400 transition-colors">Del</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="text-center py-12 text-gray-500">No expenses found.</div>
        )}
      </div>
    </div>
  );
}

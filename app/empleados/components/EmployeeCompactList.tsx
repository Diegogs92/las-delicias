'use client';

import { Search, UserPlus } from 'lucide-react';
import { getInitials, formatNombreCompleto } from '../utils';

interface EmployeeCompactListProps {
  empleados: any[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (emp: any) => void;
  onNewEmployee: () => void;
  search: string;
  onSearchChange: (s: string) => void;
}

export default function EmployeeCompactList({
  empleados,
  loading,
  selectedId,
  onSelect,
  onNewEmployee,
  search,
  onSearchChange,
}: EmployeeCompactListProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col max-h-[calc(100vh-320px)] overflow-hidden">
      {/* Search */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar empleado..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      {/* Count + New button */}
      <div className="px-3 py-2 flex items-center justify-between border-b border-slate-50 dark:border-slate-800">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {empleados.length} empleados
        </span>
        <button
          onClick={onNewEmployee}
          className="text-xs text-primary font-semibold flex items-center gap-1 hover:text-primary-dark transition-colors"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Nuevo
        </button>
      </div>

      {/* Scrollable list */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
          </div>
        ) : empleados.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-8">No se encontraron empleados.</p>
        ) : (
          empleados.map((empleado) => {
            const isSelected = selectedId === empleado.id;
            return (
              <button
                key={empleado.id}
                onClick={() => onSelect(empleado)}
                className={`
                  w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors
                  ${isSelected
                    ? 'bg-primary/10 border-l-2 border-primary dark:bg-primary/15'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-2 border-transparent'
                  }
                `}
              >
                <div className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 flex-shrink-0 flex items-center justify-center overflow-hidden text-xs font-bold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                  {empleado.foto_url ? (
                    <img src={empleado.foto_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    getInitials(formatNombreCompleto(empleado as any))
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {formatNombreCompleto(empleado as any)}
                  </p>
                  <p className="text-xs text-slate-400 font-mono">{empleado.legajo || '-'}</p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

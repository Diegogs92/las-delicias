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
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:sticky lg:top-6 max-h-[calc(100vh-120px)] overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre, legajo..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <button
          onClick={onNewEmployee}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow-lg shadow-primary/20 hover:bg-primary-dark transition-all hover:scale-105 active:scale-95 shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          <span className="hidden xl:inline">Nuevo Empleado</span>
          <span className="xl:hidden">Nuevo</span>
        </button>
      </div>

      {/* Table Header */}
      <div className="grid grid-cols-[1fr_auto_auto] items-center px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 gap-4">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Empleado</span>
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider w-20 text-center">Legajo</span>
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider w-28 text-center hidden sm:block">Puesto</span>
      </div>

      {/* Count */}
      <div className="px-4 py-1.5 border-b border-slate-50 dark:border-slate-800/50">
        <span className="text-xs text-slate-400">{empleados.length} empleados</span>
      </div>

      {/* Scrollable rows */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary" />
          </div>
        ) : empleados.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-12">No se encontraron empleados.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {empleados.map((empleado) => {
              const isSelected = selectedId === empleado.id;
              return (
                <button
                  key={empleado.id}
                  onClick={() => onSelect(empleado)}
                  className={`
                    w-full grid grid-cols-[1fr_auto_auto] items-center px-4 py-3 text-left transition-all gap-4
                    ${isSelected
                      ? 'bg-primary/5 border-l-[3px] border-l-primary dark:bg-primary/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-[3px] border-l-transparent'
                    }
                  `}
                >
                  {/* Employee */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 flex-shrink-0 flex items-center justify-center overflow-hidden text-xs font-bold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                      {empleado.foto_url ? (
                        <img src={empleado.foto_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        getInitials(formatNombreCompleto(empleado as any))
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {formatNombreCompleto(empleado as any)}
                    </p>
                  </div>

                  {/* Legajo */}
                  <span className="text-xs text-slate-500 font-mono w-20 text-center">
                    {empleado.legajo || '-'}
                  </span>

                  {/* Puesto */}
                  <span className="w-28 text-center hidden sm:block">
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {empleado.lugar_trabajo || 'Sin Asignar'}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

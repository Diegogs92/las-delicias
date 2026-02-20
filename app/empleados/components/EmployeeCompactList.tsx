'use client';

import { Search, UserPlus, AlarmClockPlus } from 'lucide-react';
import { getInitials, formatNombreCompleto } from '../utils';

interface EmployeeCompactListProps {
  empleados: any[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (emp: any) => void;
  onQuickLateArrival: (emp: any) => void;
  onNewEmployee: () => void;
  search: string;
  onSearchChange: (s: string) => void;
}

export default function EmployeeCompactList({
  empleados,
  loading,
  selectedId,
  onSelect,
  onQuickLateArrival,
  onNewEmployee,
  search,
  onSearchChange,
}: EmployeeCompactListProps) {
  return (
    <aside className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col xl:w-[calc(100%-6rem)] 2xl:w-[calc(100%-7rem)] xl:mx-auto">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
        <div className="relative flex-1">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            name="buscar_empleado"
            autoComplete="off"
            placeholder="Buscar por nombre, legajo…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            aria-label="Buscar empleado"
          />
        </div>
        <button
          onClick={onNewEmployee}
          className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow-lg shadow-primary/20 hover:bg-primary-dark transition-transform duration-150 ease-out hover:scale-[1.02] active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          aria-label="Crear nuevo empleado"
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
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
      <div className="px-4 py-2 border-b border-slate-50 dark:border-slate-800/50">
        <span className="text-xs text-slate-400">{empleados.length} empleados</span>
      </div>

      {/* Scrollable rows */}
      <div>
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
                <div
                  key={empleado.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelect(empleado)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(empleado);
                    }
                  }}
                  className={`
                    w-full grid grid-cols-[1fr_auto_auto] items-center px-4 py-3 text-left transition-colors duration-150 gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50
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
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {formatNombreCompleto(empleado as any)}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickLateArrival(empleado);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-primary/40 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-primary/50"
                        aria-label={`Registrar llegada tarde de ${formatNombreCompleto(empleado as any)}`}
                      >
                        <AlarmClockPlus aria-hidden="true" className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Llegada tarde</span>
                      </button>
                    </div>
                  </div>

                  {/* Legajo */}
                  <span className="text-xs text-slate-500 font-mono w-20 text-center">
                    {empleado.legajo || '-'}
                  </span>

                  {/* Puesto */}
                  <div className="w-28 sm:w-auto flex items-center justify-end">
                    <span className="text-center hidden sm:block">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {empleado.lugar_trabajo || 'Sin Asignar'}
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}

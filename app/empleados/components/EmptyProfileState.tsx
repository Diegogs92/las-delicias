import { Users } from 'lucide-react';

export default function EmptyProfileState() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center min-h-[400px] text-center p-6 lg:sticky lg:top-6">
      <div className="h-16 w-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
        <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Selecciona un empleado de la lista para ver su perfil.
      </p>
    </div>
  );
}

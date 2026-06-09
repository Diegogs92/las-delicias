import { Users } from 'lucide-react';

export default function EmptyProfileState() {
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col items-center justify-center min-h-[400px] text-center p-6 lg:sticky lg:top-6">
      <div className="h-16 w-16 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mb-4">
        <Users className="h-8 w-8 text-zinc-300 dark:text-zinc-600" />
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Selecciona un empleado de la lista para ver su perfil.
      </p>
    </div>
  );
}

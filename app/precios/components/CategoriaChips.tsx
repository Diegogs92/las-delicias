'use client';

interface Categoria {
  nombre: string;
  cantidad: number;
}

interface CategoriaChipsProps {
  categorias: Categoria[];
  seleccionada: string;
  onSelect: (categoria: string) => void;
  totalLabel?: string;
  className?: string;
}

export function CategoriaChips({
  categorias,
  seleccionada,
  onSelect,
  totalLabel = 'Todas',
  className,
}: CategoriaChipsProps) {
  const total = categorias.reduce((acc, cat) => acc + cat.cantidad, 0);

  return (
    <div className={`flex flex-wrap gap-2 ${className ?? ''}`}>
      <button
        type="button"
        onClick={() => onSelect('Todas')}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-all ${
          seleccionada === 'Todas'
            ? 'border-brand bg-brand/10 text-brand-dark shadow-sm dark:border-dark-accent dark:bg-dark-accent/20 dark:text-white'
            : 'border-brand/20 text-brand-dark/70 hover:border-brand/40 hover:bg-brand/5 dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-hover'
        }`}
      >
        <span>{totalLabel}</span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-xs ${
            seleccionada === 'Todas'
              ? 'bg-brand/20 dark:bg-dark-accent/30'
              : 'bg-brand/10 dark:bg-dark-hover'
          }`}
        >
          {total}
        </span>
      </button>

      {categorias.map((cat) => (
        <button
          key={cat.nombre}
          type="button"
          onClick={() => onSelect(cat.nombre)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-all ${
            seleccionada === cat.nombre
              ? 'border-brand bg-brand/10 text-brand-dark shadow-sm dark:border-dark-accent dark:bg-dark-accent/20 dark:text-white'
              : 'border-brand/20 text-brand-dark/70 hover:border-brand/40 hover:bg-brand/5 dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-hover'
          }`}
        >
          <span>{cat.nombre}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-xs ${
              seleccionada === cat.nombre
                ? 'bg-brand/20 dark:bg-dark-accent/30'
                : 'bg-brand/10 dark:bg-dark-hover'
            }`}
          >
            {cat.cantidad}
          </span>
        </button>
      ))}
    </div>
  );
}

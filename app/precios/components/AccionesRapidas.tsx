'use client';

import { useState } from 'react';
import { Percent, Tag, Download, Upload } from 'lucide-react';
import { AjusteMasivoModal } from './AjusteMasivoModal';
import { RenombrarCategoriaModal } from './RenombrarCategoriaModal';

interface Categoria {
  nombre: string;
  cantidad: number;
}

interface AccionesRapidasProps {
  categoriasFiestas: Categoria[];
  categoriasCatalogo: Categoria[];
  preciosFiestas: { variedad: string; precio: number; categoria?: string | null }[];
  preciosReventa: { nombre: string; precio: number; categoria?: string | null }[];
  preciosSalon: { nombre: string; precio: number; categoria?: string | null }[];
  preciosEmpleados: { nombre: string; precio: number; categoria?: string | null }[];
  onAjustarFiestas: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarReventa: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarSalon: (categoria: string, porcentaje: number) => Promise<void>;
  onAjustarEmpleados: (categoria: string, porcentaje: number) => Promise<void>;
  onRenombrarCategoria: (categoriaActual: string, categoriaNueva: string) => Promise<void>;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
  onOpenImportExport?: () => void;
}

export function AccionesRapidas({
  categoriasFiestas,
  categoriasCatalogo,
  preciosFiestas,
  preciosReventa,
  preciosSalon,
  preciosEmpleados,
  onAjustarFiestas,
  onAjustarReventa,
  onAjustarSalon,
  onAjustarEmpleados,
  onRenombrarCategoria,
  onShowToast,
  onOpenImportExport,
}: AccionesRapidasProps) {
  const [showAjusteMasivo, setShowAjusteMasivo] = useState(false);
  const [showRenombrar, setShowRenombrar] = useState(false);

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setShowAjusteMasivo(true)}
          className="flex items-center gap-2 rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm font-medium text-primary-dark transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white dark:hover:bg-dark-hover"
        >
          <Percent className="h-4 w-4 text-primary" />
          Ajuste masivo
        </button>
        <button
          type="button"
          onClick={() => setShowRenombrar(true)}
          className="flex items-center gap-2 rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm font-medium text-primary-dark transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white dark:hover:bg-dark-hover"
        >
          <Tag className="h-4 w-4 text-primary" />
          Renombrar categoría
        </button>
        {onOpenImportExport && (
          <button
            type="button"
            onClick={onOpenImportExport}
            className="flex items-center gap-2 rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm font-medium text-primary-dark transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white dark:hover:bg-dark-hover"
          >
            <Download className="h-4 w-4 text-primary" />
            Importar/Exportar
          </button>
        )}
      </div>

      <AjusteMasivoModal
        isOpen={showAjusteMasivo}
        onClose={() => setShowAjusteMasivo(false)}
        categoriasFiestas={categoriasFiestas}
        categoriasCatalogo={categoriasCatalogo}
        preciosFiestas={preciosFiestas}
        preciosReventa={preciosReventa}
        preciosSalon={preciosSalon}
        preciosEmpleados={preciosEmpleados}
        onAjustarFiestas={onAjustarFiestas}
        onAjustarReventa={onAjustarReventa}
        onAjustarSalon={onAjustarSalon}
        onAjustarEmpleados={onAjustarEmpleados}
        onShowToast={onShowToast}
      />

      <RenombrarCategoriaModal
        isOpen={showRenombrar}
        onClose={() => setShowRenombrar(false)}
        categorias={categoriasCatalogo}
        onRenombrar={onRenombrarCategoria}
        onShowToast={onShowToast}
      />
    </>
  );
}

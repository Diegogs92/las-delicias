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
          className="btn-secondary btn-sm flex items-center gap-2"
        >
          <Percent className="h-4 w-4 text-primary" />
          Ajuste masivo
        </button>
        <button
          type="button"
          onClick={() => setShowRenombrar(true)}
          className="btn-secondary btn-sm flex items-center gap-2"
        >
          <Tag className="h-4 w-4 text-primary" />
          Renombrar categoría
        </button>
        {onOpenImportExport && (
          <button
            type="button"
            onClick={onOpenImportExport}
            className="btn-secondary btn-sm flex items-center gap-2"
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

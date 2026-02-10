'use client';

import { useState, useCallback, useRef } from 'react';
import { Download, Upload, FileText, AlertCircle, CheckCircle } from 'lucide-react';
import { Modal } from './Modal';
import {
  exportarCatalogoCSV,
  exportarFiestasCSV,
  parsearCSV,
  validarImportacionCatalogo,
  validarImportacionFiestas,
  descargarCSV,
  type ParsedCSVRow,
  type ImportValidationResult,
} from '../lib/csv';
import type { ProductoUnificado } from '../hooks/usePreciosCatalogo';
import type { VariedadPrecio } from '../hooks/usePreciosFiestas';
import { formatCurrency } from '@/lib/format';

type Tab = 'exportar' | 'importar';
type TipoExport = 'catalogo' | 'fiestas';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  productosCatalogo: ProductoUnificado[];
  productosFiestas: VariedadPrecio[];
  onImportarCatalogo: (rows: ParsedCSVRow[]) => Promise<void>;
  onImportarFiestas: (rows: ParsedCSVRow[]) => Promise<void>;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function ImportExportModal({
  isOpen,
  onClose,
  productosCatalogo,
  productosFiestas,
  onImportarCatalogo,
  onImportarFiestas,
  onShowToast,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<Tab>('exportar');
  const [tipoExport, setTipoExport] = useState<TipoExport>('catalogo');
  const [tipoImport, setTipoImport] = useState<TipoExport>('catalogo');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [validacion, setValidacion] = useState<ImportValidationResult | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportar = useCallback(() => {
    const fecha = new Date().toISOString().split('T')[0];
    if (tipoExport === 'catalogo') {
      const csv = exportarCatalogoCSV(productosCatalogo);
      descargarCSV(csv, `precios-catalogo-${fecha}.csv`);
      onShowToast('Catálogo exportado correctamente', 'success');
    } else {
      const csv = exportarFiestasCSV(productosFiestas);
      descargarCSV(csv, `precios-fiestas-${fecha}.csv`);
      onShowToast('Precios de fiestas exportados correctamente', 'success');
    }
  }, [tipoExport, productosCatalogo, productosFiestas, onShowToast]);

  const handleArchivoChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setArchivo(file);
      setValidacion(null);

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const contenido = event.target?.result as string;
          const rows = parsearCSV(contenido);

          if (rows.length === 0) {
            onShowToast('El archivo está vacío o tiene formato inválido', 'error');
            return;
          }

          const resultado =
            tipoImport === 'catalogo'
              ? validarImportacionCatalogo(rows, productosCatalogo)
              : validarImportacionFiestas(rows, productosFiestas);

          setValidacion(resultado);
        } catch (err) {
          const mensaje = err instanceof Error ? err.message : 'Error al leer el archivo';
          onShowToast(mensaje, 'error');
        }
      };
      reader.readAsText(file);
    },
    [tipoImport, productosCatalogo, productosFiestas, onShowToast]
  );

  const handleImportar = useCallback(async () => {
    if (!validacion || validacion.validos.length === 0) return;

    setSaving(true);
    try {
      if (tipoImport === 'catalogo') {
        await onImportarCatalogo(validacion.validos);
      } else {
        await onImportarFiestas(validacion.validos);
      }
      onShowToast(
        `Importación completada: ${validacion.actualizados} actualizados, ${validacion.nuevos} nuevos`,
        'success'
      );
      handleClose();
    } catch {
      onShowToast('Error al importar datos', 'error');
    } finally {
      setSaving(false);
    }
  }, [validacion, tipoImport, onImportarCatalogo, onImportarFiestas, onShowToast]);

  const handleClose = () => {
    setTab('exportar');
    setArchivo(null);
    setValidacion(null);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Importar / Exportar Precios" size="lg">
      <div className="mb-4 flex gap-2 border-b border-primary/10 pb-4 dark:border-dark-border">
        <button
          type="button"
          onClick={() => setTab('exportar')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'exportar'
              ? 'bg-primary text-white'
              : 'text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover'
          }`}
        >
          <Download className="h-4 w-4" />
          Exportar
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('importar');
            setArchivo(null);
            setValidacion(null);
          }}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'importar'
              ? 'bg-primary text-white'
              : 'text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover'
          }`}
        >
          <Upload className="h-4 w-4" />
          Importar
        </button>
      </div>

      {tab === 'exportar' && (
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-primary-dark dark:text-white">
              Tipo de datos a exportar
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTipoExport('catalogo')}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  tipoExport === 'catalogo'
                    ? 'bg-primary text-white'
                    : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
                }`}
              >
                Catálogo ({productosCatalogo.length})
              </button>
              <button
                type="button"
                onClick={() => setTipoExport('fiestas')}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  tipoExport === 'fiestas'
                    ? 'bg-primary text-white'
                    : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
                }`}
              >
                Fiestas ({productosFiestas.length})
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-primary/5 p-4 dark:bg-dark-hover">
            <p className="text-sm text-primary-dark dark:text-white">
              {tipoExport === 'catalogo' ? (
                <>
                  Se exportarán <strong>{productosCatalogo.length}</strong> productos con sus precios de Reventa,
                  Salón y Empleados.
                </>
              ) : (
                <>
                  Se exportarán <strong>{productosFiestas.length}</strong> variedades con sus precios para fiestas.
                </>
              )}
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportar}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
            >
              <Download className="h-4 w-4" />
              Descargar CSV
            </button>
          </div>
        </div>
      )}

      {tab === 'importar' && (
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-primary-dark dark:text-white">
              Tipo de datos a importar
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTipoImport('catalogo');
                  setArchivo(null);
                  setValidacion(null);
                }}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  tipoImport === 'catalogo'
                    ? 'bg-primary text-white'
                    : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
                }`}
              >
                Catálogo
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoImport('fiestas');
                  setArchivo(null);
                  setValidacion(null);
                }}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  tipoImport === 'fiestas'
                    ? 'bg-primary text-white'
                    : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
                }`}
              >
                Fiestas
              </button>
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleArchivoChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 px-4 py-8 text-sm font-medium text-primary-dark transition-colors hover:border-primary/50 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:text-white"
            >
              <FileText className="h-5 w-5" />
              {archivo ? archivo.name : 'Seleccionar archivo CSV'}
            </button>
          </div>

          {validacion && (
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
                  <span className="text-primary-dark dark:text-white">
                    <strong>{validacion.validos.length}</strong> válidos
                  </span>
                </div>
                {validacion.errores.length > 0 && (
                  <div className="flex items-center gap-2 text-sm">
                    <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                    <span className="text-primary-dark dark:text-white">
                      <strong>{validacion.errores.length}</strong> errores
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-primary/5 p-3 dark:bg-dark-hover">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-primary-dark/70 dark:text-dark-text-secondary">Serán actualizados:</span>
                  <span className="font-medium text-blue-600 dark:text-blue-400">{validacion.actualizados}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-primary-dark/70 dark:text-dark-text-secondary">Serán creados:</span>
                  <span className="font-medium text-green-600 dark:text-green-400">{validacion.nuevos}</span>
                </div>
              </div>

              {validacion.errores.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-900/20">
                  <p className="mb-2 text-xs font-medium text-red-800 dark:text-red-300">Errores encontrados:</p>
                  <ul className="space-y-1 text-xs text-red-700 dark:text-red-400">
                    {validacion.errores.slice(0, 5).map((e, idx) => (
                      <li key={idx}>
                        Fila {e.fila}: {e.mensaje}
                      </li>
                    ))}
                    {validacion.errores.length > 5 && (
                      <li>... y {validacion.errores.length - 5} errores más</li>
                    )}
                  </ul>
                </div>
              )}

              {validacion.validos.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-primary-dark dark:text-white">Vista previa:</p>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-primary/10 dark:border-dark-border">
                    <table className="min-w-full text-xs">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr>
                          <th className="px-2 py-1.5 text-left font-medium text-primary-dark dark:text-white">
                            Nombre
                          </th>
                          <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                            Precio
                          </th>
                          <th className="px-2 py-1.5 text-left font-medium text-primary-dark dark:text-white">
                            Categoría
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {validacion.validos.slice(0, 8).map((row, idx) => (
                          <tr key={idx} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-2 py-1.5 text-primary-dark dark:text-white">{row.nombre}</td>
                            <td className="px-2 py-1.5 text-right font-medium text-green-600 dark:text-green-400">
                              {formatCurrency(row.precioReventa || row.precioEmpleados || row.precio)}
                            </td>
                            <td className="px-2 py-1.5 text-primary-dark/70 dark:text-dark-text-secondary">
                              {row.categoria || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {validacion.validos.length > 8 && (
                      <p className="px-2 py-1.5 text-center text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                        ... y {validacion.validos.length - 8} más
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleImportar()}
              disabled={saving || !validacion || validacion.validos.length === 0}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {saving ? 'Importando...' : 'Importar datos'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

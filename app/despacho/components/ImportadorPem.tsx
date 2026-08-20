'use client';

import { useCallback, useRef, useState } from 'react';
import { FileUp, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';
import { importarReporte, type ResultadoImportacion, type Transporte } from '@/lib/despacho/importar';

/**
 * Subida de los .PEM del controlador fiscal.
 *
 * El archivo nunca viaja entero: se descifra y parsea acá, en el navegador, y
 * al servidor van los tickets en lotes. Un mes son 38 MB, muy por encima del
 * limite de body de una API route.
 */

const enviar: Transporte = async (cuerpo) => {
  const respuesta = await fetch('/api/despacho/importar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return respuesta.json();
};

interface Estado {
  archivo: string;
  fase: 'leyendo' | 'subiendo' | 'listo' | 'error';
  hechos: number;
  total: number;
  resultado?: ResultadoImportacion;
  error?: string;
}

export interface PeriodoImportado {
  desde: string;
  hasta: string;
}

export default function ImportadorPem({
  usuario,
  onImportado,
}: {
  usuario: string | null;
  onImportado: (periodo: PeriodoImportado | null) => void;
}) {
  const [estados, setEstados] = useState<Estado[]>([]);
  const [trabajando, setTrabajando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const actualizar = useCallback((archivo: string, cambio: Partial<Estado>) => {
    setEstados((previos) =>
      previos.map((e) => (e.archivo === archivo ? { ...e, ...cambio } : e))
    );
  }, []);

  const procesar = useCallback(
    async (archivos: File[]) => {
      const pems = archivos.filter((f) => f.name.toUpperCase().endsWith('.PEM'));
      if (pems.length === 0) return;

      const estadosFinales = new Map<string, ResultadoImportacion>();

      setTrabajando(true);
      setEstados(
        pems.map((f) => ({ archivo: f.name, fase: 'leyendo' as const, hechos: 0, total: 0 }))
      );

      for (const archivo of pems) {
        try {
          // latin-1 explicito: el XML de adentro declara iso-8859-1 y leerlo
          // como utf-8 rompe los acentos y la razon social.
          const contenido = await archivo
            .arrayBuffer()
            .then((b) => new TextDecoder('iso-8859-1').decode(b));

          actualizar(archivo.name, { fase: 'subiendo' });

          const resultado = await importarReporte(
            { nombre: archivo.name, contenido },
            {
              enviar,
              importadoPor: usuario,
              onProgreso: ({ hechos, total }) => actualizar(archivo.name, { hechos, total }),
            }
          );

          estadosFinales.set(archivo.name, resultado);
          actualizar(archivo.name, { fase: 'listo', resultado });
        } catch (error) {
          const mensaje = error instanceof Error ? error.message : 'No se pudo importar.';
          actualizar(archivo.name, { fase: 'error', error: mensaje });
        }
      }

      setTrabajando(false);
      // El periodo del ultimo archivo con datos, para que la pantalla se
      // pare donde el usuario acaba de cargar y no en el mes actual.
      const conDatos = [...pems].reverse().find((f) => {
        const e = estadosFinales.get(f.name);
        return e?.tipoReporte === 'cinta' && e.tickets > 0;
      });
      const periodo = conDatos ? estadosFinales.get(conDatos.name)!.periodo : null;
      onImportado(periodo);
    },
    [actualizar, onImportado, usuario]
  );

  return (
    <section className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          if (!trabajando) void procesar([...e.dataTransfer.files]);
        }}
        onClick={() => !trabajando && inputRef.current?.click()}
        className={`flex cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed px-4 py-5 text-center transition-all duration-200 ${
          arrastrando
            ? 'scale-[1.005] border-brand bg-brand/5'
            : 'border-zinc-300 hover:border-brand/50 hover:bg-zinc-50/60 dark:border-dark-border dark:hover:bg-white/2'
        } ${trabajando ? 'pointer-events-none opacity-60' : ''}`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            arrastrando ? 'bg-brand/15 text-brand' : 'bg-zinc-100 text-zinc-400 dark:bg-white/5'
          }`}
        >
          {trabajando ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
          ) : (
            <FileUp className="h-4 w-4" />
          )}
        </span>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          <span className="block font-medium text-zinc-800 dark:text-zinc-100">
            {arrastrando ? 'Soltá los archivos acá' : 'Importar .PEM de la registradora'}
          </span>
          <span className="block text-xs text-zinc-500 dark:text-dark-text-secondary">
            Arrastrá o hacé clic. Se pueden volver a subir sin duplicar nada.
          </span>
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".PEM,.pem"
          className="hidden"
          onChange={(e) => {
            void procesar([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </div>

      {estados.length > 0 && (
        <ul className="space-y-2">
          {estados.map((estado) => (
            <li
              key={estado.archivo}
              className="reveal-up rounded-xl border border-zinc-200/80 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-card"
            >
              <div className="flex items-center gap-2">
                {estado.fase === 'listo' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : estado.fase === 'error' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                ) : (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
                )}
                <span className="truncate font-mono text-xs text-zinc-700 dark:text-zinc-200">
                  {estado.archivo}
                </span>
              </div>

              {estado.fase === 'subiendo' && estado.total > 0 && (
                <div className="mt-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-white/5">
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out"
                      style={{ width: `${Math.round((estado.hechos / estado.total) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 flex items-center justify-between text-xs text-zinc-500 dark:text-dark-text-secondary">
                    <span>
                      {formatNumber(estado.hechos)} de {formatNumber(estado.total)} comprobantes
                    </span>
                    <span className="tabular-nums">
                      {Math.round((estado.hechos / estado.total) * 100)}%
                    </span>
                  </p>
                </div>
              )}

              {estado.resultado && (
                <p className="mt-1 text-xs text-zinc-600 dark:text-dark-text-secondary">
                  {estado.resultado.tipoReporte === 'auditoria'
                    ? `${estado.resultado.cierresZ} cierres Z · ${formatCurrency(estado.resultado.importeTotal)}`
                    : `${formatNumber(estado.resultado.tickets)} comprobantes · ${formatCurrency(estado.resultado.importeTotal)} · ${estado.resultado.anulados} anulados`}
                  {' · '}
                  {formatearFechaAR(estado.resultado.periodo.desde)} a{' '}
                  {formatearFechaAR(estado.resultado.periodo.hasta)}
                </p>
              )}

              {estado.error && <p className="mt-1 text-xs text-rose-600">{estado.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

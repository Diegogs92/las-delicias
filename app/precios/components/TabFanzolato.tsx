'use client';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumberInput, stripNonDigits } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';
import SkeletonLoader from '@/components/SkeletonLoader';
import { useToast } from '@/hooks/useToast';


type FanzolaPrecio = {
  id: string;
  nombre: string;
  precio: number;
  iva?: number | null;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  codigo_barras?: string | null;
  activo?: boolean;
  updated_at?: string | null;
};

// Vista previa del código de barras (mismo patrón que el módulo de Stock)
function BarcodeDisplay({ code }: { code: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!svgRef.current || !code.trim()) return;
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try {
        JsBarcode(svgRef.current, code.trim(), {
          format: 'CODE128',
          displayValue: true,
          fontSize: 14,
          margin: 10,
          width: 2,
          height: 60,
        });
      } catch { /* código inválido */ }
    });
  }, [code]);
  return <svg ref={svgRef} className="max-w-full" />;
}

// Genera un EAN-13 con dígito verificador válido
const generateEAN13 = (): string => {
  const digits = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10));
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3), 0);
  const check = (10 - (sum % 10)) % 10;
  return [...digits, check].join('');
};

// Abre una ventana con la etiqueta lista para imprimir
const printBarcode = (code: string, productName: string) => {
  import('jsbarcode').then(({ default: JsBarcode }) => {
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    try {
      JsBarcode(svgEl, code, { format: 'CODE128', displayValue: true, fontSize: 14, margin: 10, width: 2, height: 60 });
    } catch { return; }
    const svgContent = svgEl.outerHTML;
    const win = window.open('', '_blank', 'width=400,height=300');
    if (!win) return;
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Etiqueta: ${productName}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .label { display: flex; flex-direction: column; align-items: center; gap: 6px; border: 1px solid #ccc; border-radius: 8px; padding: 16px 24px; }
    .name { font-size: 14px; font-weight: 700; text-align: center; color: #111; }
    svg { display: block; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="label">
    <p class="name">${productName}</p>
    ${svgContent}
  </div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`);
    win.document.close();
  });
};

type ModalState =
  | { modo: 'agregar' }
  | { modo: 'editar'; producto: FanzolaPrecio }
  | null;

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function TabFanzolato() {
  const { showToast, ToastContainer } = useToast();
  const [productos, setProductos] = useState<FanzolaPrecio[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [confirmDelete, setConfirmDelete] = useState<FanzolaPrecio | null>(null);
  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [busqueda, setBusqueda] = useState('');

  // Form state
  const [formNombre, setFormNombre] = useState('');
  const [formPrecio, setFormPrecio] = useState('');
  const [formIva, setFormIva] = useState<number>(21);
  const [formCategoria, setFormCategoria] = useState('');
  const [formCategoriaCustom, setFormCategoriaCustom] = useState('');
  const [formUsarCategoriaCustom, setFormUsarCategoriaCustom] = useState(false);
  const [formPermiteGr, setFormPermiteGr] = useState(false);
  const [formPermiteKg, setFormPermiteKg] = useState(false);
  const [formPermiteUn, setFormPermiteUn] = useState(true);
  const [formPermitePaq, setFormPermitePaq] = useState(false);
  const [formCodigoBarras, setFormCodigoBarras] = useState('');

  const fetchProductos = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('fanzolato_productos')
        .select('id, nombre, precio, iva, categoria, permite_gr, permite_kg, permite_un, permite_paq, codigo_barras, activo, updated_at')
        .eq('activo', true)
        .order('categoria', { ascending: true })
        .order('nombre', { ascending: true });
      if (error) throw error;
      setProductos((data ?? []) as FanzolaPrecio[]);
    } catch {
      showToast('No se pudo cargar el catálogo de Fanzolato.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchProductos();
  }, [fetchProductos]);

  const categorias = useMemo(
    () => [...new Set(productos.map((p) => p.categoria ?? 'Sin categoría').filter(Boolean))].sort(),
    [productos]
  );

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim();
    const norm = q ? normalizeStr(q) : '';
    return productos.filter((p) => {
      const matchCategoria = filtroCategoria === 'Todas' || (p.categoria ?? 'Sin categoría') === filtroCategoria;
      const matchBusqueda = !norm || normalizeStr(p.nombre).includes(norm);
      return matchCategoria && matchBusqueda;
    });
  }, [productos, filtroCategoria, busqueda]);

  const secciones = useMemo(() => {
    const map = new Map<string, FanzolaPrecio[]>();
    for (const p of productosFiltrados) {
      const cat = p.categoria ?? 'Sin categoría';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(p);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [productosFiltrados]);

  const resetForm = () => {
    setFormNombre('');
    setFormPrecio('');
    setFormIva(21);
    setFormCategoria(categorias[0] ?? '');
    setFormCategoriaCustom('');
    setFormUsarCategoriaCustom(false);
    setFormPermiteGr(false);
    setFormPermiteKg(false);
    setFormPermiteUn(true);
    setFormPermitePaq(false);
    setFormCodigoBarras('');
  };

  const abrirAgregar = () => {
    resetForm();
    setModal({ modo: 'agregar' });
  };

  const abrirEditar = (p: FanzolaPrecio) => {
    setFormNombre(p.nombre);
    setFormPrecio(String(p.precio));
    setFormIva(p.iva ?? 10.5);
    const catExistente = categorias.includes(p.categoria ?? '') ? (p.categoria ?? '') : '';
    if (catExistente) {
      setFormCategoria(catExistente);
      setFormUsarCategoriaCustom(false);
    } else {
      setFormCategoria('');
      setFormCategoriaCustom(p.categoria ?? '');
      setFormUsarCategoriaCustom(true);
    }
    setFormPermiteGr(p.permite_gr ?? false);
    setFormPermiteKg(p.permite_kg ?? false);
    setFormPermiteUn(p.permite_un ?? true);
    setFormPermitePaq(p.permite_paq ?? false);
    setFormCodigoBarras(p.codigo_barras ?? '');
    setModal({ modo: 'editar', producto: p });
  };

  const categoriaFinal = formUsarCategoriaCustom ? formCategoriaCustom.trim() : formCategoria.trim();

  const guardar = async () => {
    const nombre = formNombre.trim();
    const precio = Number(stripNonDigits(formPrecio));

    if (!nombre) { showToast('Ingresa un nombre.', 'error'); return; }
    if (!precio || precio <= 0) { showToast('Ingresa un precio válido.', 'error'); return; }
    if (!categoriaFinal) { showToast('Ingresa una categoría.', 'error'); return; }
    if (!formPermiteGr && !formPermiteKg && !formPermiteUn && !formPermitePaq) {
      showToast('Selecciona al menos una unidad de venta.', 'error'); return;
    }

    setSaving(true);
    try {
      if (modal?.modo === 'agregar') {
        const { error } = await (supabase as any).from('fanzolato_productos').insert({
          nombre,
          precio,
          iva: formIva,
          categoria: categoriaFinal,
          permite_gr: formPermiteGr,
          permite_kg: formPermiteKg,
          permite_un: formPermiteUn,
          permite_paq: formPermitePaq,
          codigo_barras: formCodigoBarras.trim() || null,
          activo: true,
        });
        if (error) throw error;
        showToast('Producto agregado.', 'success');
      } else if (modal?.modo === 'editar') {
        const { error } = await (supabase as any)
          .from('fanzolato_productos')
          .update({
            nombre,
            precio,
            iva: formIva,
            categoria: categoriaFinal,
            permite_gr: formPermiteGr,
            permite_kg: formPermiteKg,
            permite_un: formPermiteUn,
            permite_paq: formPermitePaq,
            codigo_barras: formCodigoBarras.trim() || null,
          })
          .eq('id', modal.producto.id);
        if (error) throw error;
        showToast('Producto actualizado.', 'success');
      }
      setModal(null);
      await fetchProductos(true);
    } catch (err: any) {
      const msg = err?.message ?? '';
      if (msg.includes('codigo_barras')) {
        showToast('Ese código de barras ya está asignado a otro producto.', 'error');
      } else if (msg.includes('unique') || msg.includes('duplicate')) {
        showToast('Ya existe un producto con ese nombre.', 'error');
      } else {
        showToast('No se pudo guardar el producto.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async (p: FanzolaPrecio) => {
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('fanzolato_productos')
        .update({ activo: false })
        .eq('id', p.id);
      if (error) throw error;
      showToast('Producto eliminado.', 'success');
      setConfirmDelete(null);
      await fetchProductos(true);
    } catch {
      showToast('No se pudo eliminar el producto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const unidadesLabel = (p: FanzolaPrecio) => {
    const u: string[] = [];
    if (p.permite_un) u.push('Un');
    if (p.permite_kg) u.push('Kg');
    if (p.permite_gr) u.push('Gr');
    if (p.permite_paq) u.push('Paq');
    return u;
  };

  return (
    <section className="card space-y-4">
      <ToastContainer />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.4em] text-zinc-500 dark:text-dark-text-secondary">Fanzolato</p>
          <h2 className="text-2xl font-semibold text-zinc-900 dark:text-white">Catálogo de productos</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold tracking-[0.3em] text-zinc-500 dark:text-dark-text-secondary">
            {productosFiltrados.length} producto{productosFiltrados.length !== 1 ? 's' : ''}
          </span>
          <div className="min-w-[190px]">
            <select
              className="input-field"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
            >
              <option value="Todas">Todas las categorías</option>
              {categorias.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <input
            type="text"
            className="input-field min-w-[180px]"
            placeholder="Buscar producto..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <button
            type="button"
            className="btn-primary inline-flex h-10 items-center gap-2 px-4 text-sm"
            onClick={abrirAgregar}
          >
            <Plus className="h-4 w-4" />
            Agregar producto
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-primary/20 p-4 dark:border-dark-border">
          <SkeletonLoader type="table" />
        </div>
      ) : secciones.length === 0 ? (
        <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
          <p className="p-4 text-sm text-zinc-600 dark:text-dark-text-secondary">
            {busqueda || filtroCategoria !== 'Todas'
              ? 'No hay productos que coincidan con los filtros.'
              : 'No hay productos en el catálogo Fanzolato.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {secciones.map(([cat, items]) => (
            <div key={cat} className="rounded-xl border border-primary/20 dark:border-dark-border">
              <div className="border-b border-primary/10 bg-primary/5 px-4 py-2 dark:border-dark-border dark:bg-dark-hover">
                <p className="text-xs tracking-[0.3em] text-zinc-500 dark:text-dark-text-secondary">Categoría</p>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">{cat}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-zinc-900 dark:text-white">
                      <th className="px-4 py-2 font-semibold">Producto</th>
                      <th className="px-4 py-2 font-semibold">Precio</th>
                      <th className="px-4 py-2 font-semibold">IVA</th>
                      <th className="px-4 py-2 font-semibold">Unidades</th>
                      <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p) => (
                      <tr key={p.id} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-zinc-900 dark:text-white">{p.nombre}</td>
                        <td className="px-4 py-2 text-zinc-900 dark:text-white">{formatCurrency(p.precio)}</td>
                        <td className="px-4 py-2 text-zinc-600 dark:text-dark-text-secondary text-sm">
                          {p.iva ?? 10.5}%
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-1.5">
                            {unidadesLabel(p).map((u) => (
                              <span
                                key={u}
                                className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-0.5 text-xs font-semibold text-zinc-900 dark:border-dark-border dark:bg-dark-hover dark:text-dark-text"
                              >
                                {u}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-right space-x-2">
                          {p.codigo_barras && (
                            <button
                              type="button"
                              className="btn-outline-primary btn-sm inline-flex items-center gap-1.5"
                              onClick={() => printBarcode(p.codigo_barras!, p.nombre)}
                              title={`Imprimir etiqueta (${p.codigo_barras})`}
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Etiqueta
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-outline-primary btn-sm inline-flex items-center gap-1.5"
                            onClick={() => abrirEditar(p)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn-outline-danger btn-sm inline-flex items-center gap-1.5"
                            onClick={() => setConfirmDelete(p)}
                            disabled={saving}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal agregar / editar */}
      {modal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-md bg-white shadow-xl dark:bg-dark-card">
              <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-dark-border">
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  {modal.modo === 'agregar' ? 'Agregar producto Fanzolato' : 'Editar producto Fanzolato'}
                </h2>
                <button
                  type="button"
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-dark-hover"
                  onClick={() => setModal(null)}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4 px-6 py-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">Nombre</label>
                  <input
                    type="text"
                    className="input-field w-full"
                    placeholder="Ej. Pan Francés"
                    value={formNombre}
                    onChange={(e) => setFormNombre(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">Precio</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="input-field w-full"
                    placeholder="Ej. 1500"
                    value={formPrecio}
                    onChange={(e) => setFormPrecio(formatNumberInput(e.target.value))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">
                    Alícuota IVA (%)
                  </label>
                  <select
                    className="input-field w-full"
                    value={formIva}
                    onChange={(e) => setFormIva(Number(e.target.value))}
                  >
                    <option value={10.5}>10.5%</option>
                    <option value={21}>21%</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">Categoría</label>
                  {!formUsarCategoriaCustom && categorias.length > 0 ? (
                    <div className="flex gap-2">
                      <select
                        className="input-field flex-1"
                        value={formCategoria}
                        onChange={(e) => setFormCategoria(e.target.value)}
                      >
                        <option value="">Seleccionar...</option>
                        {categorias.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-outline-primary btn-sm whitespace-nowrap"
                        onClick={() => setFormUsarCategoriaCustom(true)}
                      >
                        Nueva
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="input-field flex-1"
                        placeholder="Ej. Panes"
                        value={formCategoriaCustom}
                        onChange={(e) => setFormCategoriaCustom(e.target.value)}
                      />
                      {categorias.length > 0 && (
                        <button
                          type="button"
                          className="btn-outline-primary btn-sm whitespace-nowrap"
                          onClick={() => { setFormUsarCategoriaCustom(false); setFormCategoriaCustom(''); }}
                        >
                          Existente
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-dark-text">Unidades de venta</label>
                  <div className="flex flex-wrap gap-3">
                    {[
                      { key: 'un', label: 'Unidad', value: formPermiteUn, set: setFormPermiteUn },
                      { key: 'kg', label: 'Kg', value: formPermiteKg, set: setFormPermiteKg },
                      { key: 'gr', label: 'Gr', value: formPermiteGr, set: setFormPermiteGr },
                      { key: 'paq', label: 'Paquete', value: formPermitePaq, set: setFormPermitePaq },
                    ].map(({ key, label, value, set }) => (
                      <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-dark-text">
                        <input
                          type="checkbox"
                          checked={value}
                          onChange={(e) => set(e.target.checked)}
                          className="h-4 w-4 rounded border-zinc-300 accent-primary"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">Código de barras</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      className="input-field flex-1"
                      placeholder="Escaneá o generá un código"
                      value={formCodigoBarras}
                      onChange={(e) => setFormCodigoBarras(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-outline-primary btn-sm whitespace-nowrap"
                      onClick={() => setFormCodigoBarras(generateEAN13())}
                    >
                      Generar
                    </button>
                  </div>
                  {formCodigoBarras.trim() && (
                    <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-primary/20 p-3 dark:border-dark-border">
                      <BarcodeDisplay code={formCodigoBarras.trim()} />
                      <button
                        type="button"
                        className="btn-outline-primary btn-sm inline-flex items-center gap-1.5"
                        onClick={() => printBarcode(formCodigoBarras.trim(), formNombre.trim() || 'Producto')}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Imprimir etiqueta
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-3 border-t border-zinc-200 px-6 py-4 dark:border-dark-border">
                <button
                  type="button"
                  className="btn-outline-primary"
                  onClick={() => setModal(null)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={guardar}
                  disabled={saving}
                >
                  {saving ? 'Guardando...' : modal.modo === 'agregar' ? 'Agregar' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal confirmar eliminación */}
      {confirmDelete && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-md bg-white shadow-xl dark:bg-dark-card">
              <div className="px-6 py-5">
                <h2 className="mb-2 text-lg font-semibold text-zinc-900 dark:text-white">Confirmar eliminación</h2>
                <p className="text-sm text-zinc-600 dark:text-dark-text-secondary">
                  ¿Eliminar <span className="font-semibold text-zinc-900 dark:text-white">{confirmDelete.nombre}</span> del catálogo Fanzolato?
                </p>
              </div>
              <div className="flex justify-end gap-3 border-t border-zinc-200 px-6 py-4 dark:border-dark-border">
                <button
                  type="button"
                  className="btn-outline-primary"
                  onClick={() => setConfirmDelete(null)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => eliminar(confirmDelete)}
                  disabled={saving}
                >
                  {saving ? 'Eliminando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}

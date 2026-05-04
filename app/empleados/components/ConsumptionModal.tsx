import { useState, useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { getOrCreateOpenPeriodo, getPeriodoByRange } from '@/lib/empleadosPeriodos';
import ModalPortal from '@/components/ModalPortal';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';
import { useProductosEmpleados, type EmpleadoProducto } from '@/app/empleados/hooks/useProductosEmpleados';
import { formatCurrency } from '@/lib/format';
interface ConsumptionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    empleadoId: string;
    initialData?: { id: string; descripcion: string; monto: number; fecha?: string } | null;
    defaultFecha?: string;
    periodoFecha?: { inicio: string; fin: string };
}

type Unidad = 'un' | 'paq' | 'gr' | 'kg';

const UNIDAD_LABELS: Record<Unidad, string> = {
    un: 'Unidades',
    paq: 'Paquetes',
    gr: 'Gramos',
    kg: 'Kilogramos',
};

function getUnidadesPermitidas(producto?: EmpleadoProducto): Unidad[] {
    const permiteUn = producto?.permite_un ?? true;
    const permitePaq = producto?.permite_paq ?? true;
    const permiteGr = producto?.permite_gr ?? false;
    const permiteKg = producto?.permite_kg ?? false;
    const unidades: Unidad[] = [];
    if (permiteUn) unidades.push('un');
    if (permitePaq) unidades.push('paq');
    if (permiteGr) unidades.push('gr');
    if (permiteKg) unidades.push('kg');
    return unidades.length ? unidades : ['un'];
}

export default function ConsumptionModal({ isOpen, onClose, onSuccess, empleadoId, initialData, defaultFecha, periodoFecha }: ConsumptionModalProps) {
    const { showToast } = useToast();
    const { productosActivos, getProducto } = useProductosEmpleados();
    const [loading, setLoading] = useState(false);
    const [fecha, setFecha] = useState('');

    // Product picker state (for new records)
    const [productoId, setProductoId] = useState('');
    const [cantidad, setCantidad] = useState('1');
    const [unidad, setUnidad] = useState<Unidad>('un');

    // Simple edit state (for existing records)
    const [editDescripcion, setEditDescripcion] = useState('');
    const [editMonto, setEditMonto] = useState('');

    const isEditing = !!initialData;

    useEffect(() => {
        const today = new Date().toISOString().split('T')[0];
        if (isOpen && initialData) {
            setEditDescripcion(initialData.descripcion);
            setEditMonto(String(initialData.monto));
            setFecha(initialData.fecha || today);
        } else if (isOpen) {
            setProductoId('');
            setCantidad('1');
            setUnidad('un');
            setFecha(defaultFecha || today);
        }
    }, [isOpen, initialData, defaultFecha]);

    const producto = useMemo(() => productoId ? getProducto(productoId) : undefined, [productoId, getProducto]);
    const unidadesPermitidas = useMemo(() => getUnidadesPermitidas(producto), [producto]);

    const precio = producto?.precio ?? 0;
    const cantidadNum = parseFloat(cantidad) || 0;
    const total = precio * cantidadNum;

    const handleProductoChange = (id: string) => {
        setProductoId(id);
        const prod = getProducto(id);
        const unidades = getUnidadesPermitidas(prod);
        if (!unidades.includes(unidad)) {
            setUnidad(unidades[0]);
        }
    };

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        let descripcion: string;
        let monto: number;

        if (isEditing) {
            if (!editDescripcion || !editMonto) return;
            descripcion = editDescripcion;
            monto = parseFloat(editMonto);
        } else {
            if (!productoId || cantidadNum <= 0) return;
            const prod = getProducto(productoId);
            if (!prod) return;
            descripcion = `${prod.nombre} x ${cantidad} ${unidad}`;
            monto = total;
        }

        setLoading(true);
        try {
            let error;

            if (initialData?.id) {
                const { error: updateError } = await (supabase as any).from('empleados_consumos').update({
                    descripcion,
                    monto,
                    fecha,
                }).eq('id', initialData.id);
                error = updateError;
            } else {
                const periodData = periodoFecha
                    ? await getPeriodoByRange(periodoFecha.inicio, periodoFecha.fin)
                    : await getOrCreateOpenPeriodo();

                const { error: insertError } = await (supabase as any).from('empleados_consumos').insert([
                    {
                        empleado_id: empleadoId,
                        fecha,
                        descripcion,
                        monto,
                        periodo_id: periodData.id,
                    },
                ]);
                error = insertError;
            }

            if (error) throw error;

            showToast(initialData ? 'Mercadería actualizada' : 'Mercadería registrada', 'success');
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error process consumption:', error);
            showToast(error.message || 'Error al procesar mercadería', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-slate-900">
                    <div className="mb-6 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                            {initialData ? 'Editar Mercadería' : 'Registrar Mercadería'}
                        </h2>
                        <button
                            onClick={onClose}
                            className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                            <X className="h-5 w-5 text-slate-500" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Fecha
                            </label>
                            <input
                                type="date"
                                required
                                value={fecha}
                                onChange={(e) => setFecha(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            />
                        </div>
                        {isEditing ? (
                            <>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Descripción
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={editDescripcion}
                                        onChange={(e) => setEditDescripcion(e.target.value)}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Precio
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-2.5 text-slate-500">$</span>
                                        <input
                                            type="number"
                                            required
                                            min="0"
                                            step="1"
                                            value={editMonto}
                                            onChange={(e) => setEditMonto(e.target.value)}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 pl-7 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                            placeholder="0"
                                        />
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Producto
                                    </label>
                                    <ProductCombobox
                                        value={productoId}
                                        options={productosActivos}
                                        onChange={handleProductoChange}
                                        placeholder="Buscar producto..."
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Cantidad
                                        </label>
                                        <input
                                            type="number"
                                            required
                                            min="0.01"
                                            step="any"
                                            value={cantidad}
                                            onChange={(e) => setCantidad(e.target.value)}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                            placeholder="1"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Unidad
                                        </label>
                                        <select
                                            value={unidad}
                                            onChange={(e) => setUnidad(e.target.value as Unidad)}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        >
                                            {unidadesPermitidas.map((u) => (
                                                <option key={u} value={u}>{UNIDAD_LABELS[u]}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {producto && (
                                    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800 space-y-1">
                                        <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
                                            <span>Precio unitario</span>
                                            <span>{formatCurrency(precio)}</span>
                                        </div>
                                        <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                                            <span>Total</span>
                                            <span>{formatCurrency(total)}</span>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        <div className="flex justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={loading || (!isEditing && (!productoId || cantidadNum <= 0))}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                            >
                                {loading ? 'Guardando...' : 'Guardar'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
}

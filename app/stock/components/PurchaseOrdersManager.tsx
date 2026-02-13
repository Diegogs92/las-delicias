'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Save, X, ClipboardList, PackageCheck, Truck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ModalPortal from '@/components/ModalPortal';
import type {
    RawMaterial,
    RawMaterialPurchaseOrder,
    RawMaterialPurchaseOrderItem,
    RawMaterialSupplier
} from '@/types/stock';

interface PurchaseOrdersManagerProps {
    materials: RawMaterial[];
    onStockUpdated: () => void;
    onError?: (msg: string) => void;
}

interface PurchaseOrderRow extends RawMaterialPurchaseOrder {
    supplier?: RawMaterialSupplier | null;
    items: RawMaterialPurchaseOrderItem[];
}

interface NewOrderItem {
    material_id: string;
    quantity: number;
    unit_cost: number;
    notes: string;
}

const statusStyles: Record<string, string> = {
    OPEN: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    PARTIAL: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    RECEIVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    CANCELLED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
};

export default function PurchaseOrdersManager({ materials, onStockUpdated, onError }: PurchaseOrdersManagerProps) {
    const { userName } = useAuth();
    const [orders, setOrders] = useState<PurchaseOrderRow[]>([]);
    const [suppliers, setSuppliers] = useState<RawMaterialSupplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [openCreate, setOpenCreate] = useState(false);
    const [receiveOrder, setReceiveOrder] = useState<PurchaseOrderRow | null>(null);
    const [supplierId, setSupplierId] = useState('');
    const [expectedDate, setExpectedDate] = useState('');
    const [notes, setNotes] = useState('');
    const [items, setItems] = useState<NewOrderItem[]>([{ material_id: '', quantity: 0, unit_cost: 0, notes: '' }]);
    const [receiveMap, setReceiveMap] = useState<Record<string, number>>({});

    useEffect(() => {
        fetchData();
    }, []);

    const lowStockSuggestions = useMemo(
        () => materials.filter((m) => m.quantity <= m.min_stock).sort((a, b) => a.name.localeCompare(b.name)),
        [materials]
    );

    const fetchData = async () => {
        try {
            setLoading(true);
            const [{ data: suppliersData, error: suppliersError }, { data: ordersData, error: ordersError }] = await Promise.all([
                (supabase as any).from('raw_material_suppliers').select('*').order('name'),
                (supabase as any)
                    .from('raw_material_purchase_orders')
                    .select('*, supplier:raw_material_suppliers(*)')
                    .order('created_at', { ascending: false })
            ]);

            if (suppliersError) throw suppliersError;
            if (ordersError) throw ordersError;

            const orderIds = (ordersData || []).map((o: any) => o.id);
            let itemsByOrder: Record<string, RawMaterialPurchaseOrderItem[]> = {};

            if (orderIds.length) {
                const { data: itemsData, error: itemsError } = await (supabase as any)
                    .from('raw_material_purchase_order_items')
                    .select('*, material:raw_materials(*)')
                    .in('purchase_order_id', orderIds);

                if (itemsError) throw itemsError;

                itemsByOrder = (itemsData || []).reduce((acc: Record<string, RawMaterialPurchaseOrderItem[]>, item: any) => {
                    if (!acc[item.purchase_order_id]) acc[item.purchase_order_id] = [];
                    acc[item.purchase_order_id].push(item);
                    return acc;
                }, {});
            }

            const mappedOrders: PurchaseOrderRow[] = (ordersData || []).map((order: any) => ({
                ...order,
                items: itemsByOrder[order.id] || []
            }));

            setSuppliers(suppliersData || []);
            setOrders(mappedOrders);
        } catch (error) {
            console.error('Error fetching purchase order data:', error);
            onError?.('Error al cargar órdenes de compra');
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setSupplierId('');
        setExpectedDate('');
        setNotes('');
        setItems([{ material_id: '', quantity: 0, unit_cost: 0, notes: '' }]);
    };

    const addItem = () => setItems((prev) => [...prev, { material_id: '', quantity: 0, unit_cost: 0, notes: '' }]);
    const removeItem = (index: number) => setItems((prev) => prev.filter((_, i) => i !== index));
    const updateItem = (index: number, patch: Partial<NewOrderItem>) => {
        setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    };

    const handleCreateOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        const validItems = items.filter((item) => item.material_id && item.quantity > 0);
        if (!supplierId || validItems.length === 0) {
            onError?.('Completa proveedor y al menos un producto válido');
            return;
        }

        setSaving(true);
        try {
            const { data: orderData, error: orderError } = await (supabase as any)
                .from('raw_material_purchase_orders')
                .insert([{
                    supplier_id: supplierId,
                    status: 'OPEN',
                    expected_date: expectedDate || null,
                    notes: notes || null,
                    created_by: userName || null
                }])
                .select()
                .single();

            if (orderError) throw orderError;

            const itemRows = validItems.map((item) => ({
                purchase_order_id: orderData.id,
                material_id: item.material_id,
                quantity: Number(item.quantity),
                unit_cost: Number(item.unit_cost || 0),
                notes: item.notes || null
            }));

            const { error: itemsError } = await (supabase as any).from('raw_material_purchase_order_items').insert(itemRows);
            if (itemsError) throw itemsError;

            setOpenCreate(false);
            resetForm();
            fetchData();
        } catch (error) {
            console.error('Error creating purchase order:', error);
            onError?.('Error al crear la orden de compra');
        } finally {
            setSaving(false);
        }
    };

    const openReceiveModal = (order: PurchaseOrderRow) => {
        const initialMap: Record<string, number> = {};
        order.items.forEach((item) => {
            const pending = Math.max(item.quantity - item.received_quantity, 0);
            initialMap[item.id] = pending;
        });
        setReceiveMap(initialMap);
        setReceiveOrder(order);
    };

    const handleReceive = async () => {
        if (!receiveOrder) return;
        setSaving(true);

        try {
            for (const item of receiveOrder.items) {
                const receiveQty = Number(receiveMap[item.id] || 0);
                const pending = Math.max(item.quantity - item.received_quantity, 0);
                if (receiveQty <= 0) continue;
                if (receiveQty > pending) throw new Error(`La recepción de "${item.material?.name || 'material'}" supera lo pendiente`);

                const newReceived = Number(item.received_quantity) + receiveQty;
                const { error: itemError } = await (supabase as any)
                    .from('raw_material_purchase_order_items')
                    .update({ received_quantity: newReceived })
                    .eq('id', item.id);
                if (itemError) throw itemError;

                const { data: materialData, error: materialError } = await (supabase as any)
                    .from('raw_materials')
                    .select('quantity')
                    .eq('id', item.material_id)
                    .single();
                if (materialError) throw materialError;

                const { error: updateMaterialError } = await (supabase as any)
                    .from('raw_materials')
                    .update({ quantity: Number(materialData.quantity || 0) + receiveQty })
                    .eq('id', item.material_id);
                if (updateMaterialError) throw updateMaterialError;

                const { error: moveError } = await (supabase as any).from('stock_movements').insert([{
                    material_id: item.material_id,
                    type: 'IN',
                    quantity: receiveQty,
                    reason: `Ingreso por OC ${receiveOrder.id.slice(0, 8)}`,
                    user_id: userName || null
                }]);
                if (moveError) throw moveError;
            }

            const isComplete = receiveOrder.items.every((item) => {
                const newReceived = Number(item.received_quantity) + Number(receiveMap[item.id] || 0);
                return newReceived >= Number(item.quantity);
            });

            const { error: statusError } = await (supabase as any)
                .from('raw_material_purchase_orders')
                .update({ status: isComplete ? 'RECEIVED' : 'PARTIAL', updated_at: new Date().toISOString() })
                .eq('id', receiveOrder.id);
            if (statusError) throw statusError;

            setReceiveOrder(null);
            fetchData();
            onStockUpdated();
        } catch (error) {
            console.error('Error receiving order:', error);
            onError?.(error instanceof Error ? error.message : 'Error al registrar recepción');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 xl:col-span-2">
                    <div className="mb-3 flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Órdenes de compra</h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Crea pedidos de reposición y registra recepciones.</p>
                        </div>
                        <button
                            onClick={() => setOpenCreate(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                        >
                            <Plus className="h-4 w-4" />
                            Nueva orden
                        </button>
                    </div>

                    {loading ? (
                        <div className="py-8 text-center text-sm text-slate-500">Cargando órdenes...</div>
                    ) : (
                        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">Orden</th>
                                        <th className="px-4 py-3 font-medium">Proveedor</th>
                                        <th className="px-4 py-3 font-medium">Fecha</th>
                                        <th className="px-4 py-3 font-medium">Estado</th>
                                        <th className="px-4 py-3 text-right font-medium">Total</th>
                                        <th className="px-4 py-3 text-right font-medium">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {orders.map((order) => {
                                        const total = order.items.reduce((acc, item) => acc + item.quantity * item.unit_cost, 0);
                                        return (
                                            <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">#{order.id.slice(0, 8)}</td>
                                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{order.supplier?.name || '-'}</td>
                                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{new Date(order.created_at).toLocaleDateString('es-AR')}</td>
                                                <td className="px-4 py-3">
                                                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[order.status] || statusStyles.OPEN}`}>
                                                        {order.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-right font-semibold text-slate-700 dark:text-slate-200">{formatCurrency(total)}</td>
                                                <td className="px-4 py-3">
                                                    <div className="flex justify-end gap-2">
                                                        {(order.status === 'OPEN' || order.status === 'PARTIAL') && (
                                                            <button
                                                                onClick={() => openReceiveModal(order)}
                                                                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                                                            >
                                                                <PackageCheck className="h-3.5 w-3.5" />
                                                                Recibir
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {orders.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                                                No hay órdenes de compra.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-3 flex items-center gap-2 text-slate-900 dark:text-white">
                        <Truck className="h-5 w-5 text-primary" />
                        <h3 className="text-base font-bold">Sugerencia de reposición</h3>
                    </div>
                    <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
                        Materiales por debajo del mínimo para planificar compras.
                    </p>
                    <div className="space-y-2">
                        {lowStockSuggestions.map((material) => {
                            const shortage = Math.max(material.min_stock - material.quantity, 0);
                            return (
                                <div
                                    key={material.id}
                                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900/50 dark:bg-amber-900/20"
                                >
                                    <div className="font-semibold text-slate-800 dark:text-amber-200">{material.name}</div>
                                    <div className="text-xs text-slate-600 dark:text-amber-300">
                                        Faltante sugerido: {shortage.toFixed(2)} {material.unit}
                                    </div>
                                </div>
                            );
                        })}
                        {lowStockSuggestions.length === 0 && (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300">
                                Sin faltantes por reponer.
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {openCreate && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                            <div className="mb-4 flex items-center justify-between">
                                <div>
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">Nueva orden de compra</h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Carga proveedor, materiales y costos.</p>
                                </div>
                                <button onClick={() => setOpenCreate(false)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700">
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>

                            <form onSubmit={handleCreateOrder} className="space-y-4">
                                <div className="grid gap-4 sm:grid-cols-3">
                                    <div className="sm:col-span-2">
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Proveedor</label>
                                        <select
                                            required
                                            value={supplierId}
                                            onChange={(e) => setSupplierId(e.target.value)}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        >
                                            <option value="">Seleccionar proveedor</option>
                                            {suppliers.filter((s) => s.active).map((supplier) => (
                                                <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Entrega estimada</label>
                                        <input
                                            type="date"
                                            value={expectedDate}
                                            onChange={(e) => setExpectedDate(e.target.value)}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                    <div className="mb-1 flex items-center justify-between">
                                        <h4 className="font-semibold text-slate-900 dark:text-white">Materiales</h4>
                                        <button
                                            type="button"
                                            onClick={addItem}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Agregar fila
                                        </button>
                                    </div>

                                    {items.map((item, index) => (
                                        <div key={index} className="grid gap-2 sm:grid-cols-12">
                                            <div className="sm:col-span-5">
                                                <select
                                                    value={item.material_id}
                                                    onChange={(e) => updateItem(index, { material_id: e.target.value })}
                                                    className="w-full rounded-lg border border-slate-200 p-2 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                >
                                                    <option value="">Seleccionar material</option>
                                                    {materials.map((material) => (
                                                        <option key={material.id} value={material.id}>{material.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="sm:col-span-2">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min={0}
                                                    value={item.quantity || ''}
                                                    onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })}
                                                    placeholder="Cantidad"
                                                    className="w-full rounded-lg border border-slate-200 p-2 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                />
                                            </div>
                                            <div className="sm:col-span-2">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min={0}
                                                    value={item.unit_cost || ''}
                                                    onChange={(e) => updateItem(index, { unit_cost: Number(e.target.value) })}
                                                    placeholder="Costo"
                                                    className="w-full rounded-lg border border-slate-200 p-2 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                />
                                            </div>
                                            <div className="sm:col-span-2">
                                                <input
                                                    value={item.notes}
                                                    onChange={(e) => updateItem(index, { notes: e.target.value })}
                                                    placeholder="Notas"
                                                    className="w-full rounded-lg border border-slate-200 p-2 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                />
                                            </div>
                                            <div className="sm:col-span-1">
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(index)}
                                                    disabled={items.length === 1}
                                                    className="w-full rounded-lg border border-slate-200 p-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                                >
                                                    Quitar
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Notas</label>
                                    <textarea
                                        rows={3}
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Condiciones de entrega, observaciones, etc."
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setOpenCreate(false)}
                                        className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
                                    >
                                        <Save className="h-4 w-4" />
                                        {saving ? 'Guardando...' : 'Crear orden'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {receiveOrder && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                            <div className="mb-4 flex items-center justify-between">
                                <div>
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">Recibir mercadería</h3>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        Orden #{receiveOrder.id.slice(0, 8)} - {receiveOrder.supplier?.name || '-'}
                                    </p>
                                </div>
                                <button onClick={() => setReceiveOrder(null)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700">
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>

                            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                                        <tr>
                                            <th className="px-4 py-3 font-medium">Material</th>
                                            <th className="px-4 py-3 font-medium text-right">Pedido</th>
                                            <th className="px-4 py-3 font-medium text-right">Recibido</th>
                                            <th className="px-4 py-3 font-medium text-right">Pendiente</th>
                                            <th className="px-4 py-3 font-medium text-right">Ingresar ahora</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {receiveOrder.items.map((item) => {
                                            const pending = Math.max(item.quantity - item.received_quantity, 0);
                                            return (
                                                <tr key={item.id}>
                                                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{item.material?.name || '-'}</td>
                                                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{item.quantity}</td>
                                                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{item.received_quantity}</td>
                                                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{pending}</td>
                                                    <td className="px-4 py-3 text-right">
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            min={0}
                                                            max={pending}
                                                            value={receiveMap[item.id] ?? ''}
                                                            onChange={(e) => setReceiveMap((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))}
                                                            className="w-28 rounded-lg border border-slate-200 p-2 text-right text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="mt-4 flex justify-end gap-3">
                                <button
                                    onClick={() => setReceiveOrder(null)}
                                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleReceive}
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    <ClipboardList className="h-4 w-4" />
                                    {saving ? 'Registrando...' : 'Confirmar recepción'}
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
}

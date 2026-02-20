'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
// import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'; // Removed
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Calendar, Wallet, Hash, CreditCard, Briefcase, Printer } from 'lucide-react';
import Link from 'next/link';

import { formatCurrency } from '@/lib/format';
import { EmpleadoExtra, PlanillaDia, SueldoEmpleado, MovimientoEmpleado, PLANILLA_TIPOS } from '../types';
import { formatNombreCompleto, formatDateDisplay, getInitials } from '../utils';

export default function EmpleadoDetailPage() {
    const router = useRouter();
    const params = useParams();
    const id = params?.id as string;
    // const supabase = createClientComponentClient(); // Removed
    const supabaseAny = supabase as any;

    const [loading, setLoading] = useState(true);
    const [empleado, setEmpleado] = useState<EmpleadoExtra | null>(null);
    const [history, setHistory] = useState<{
        attendance: PlanillaDia[];
        payments: SueldoEmpleado[];
        movements: MovimientoEmpleado[];
    }>({ attendance: [], payments: [], movements: [] });

    const [activeTab, setActiveTab] = useState<'attendance' | 'payments' | 'movements'>('attendance');

    const fetchEmployeeData = useCallback(async () => {
        if (!id) return;

        // Fetch Profile
        const { data: emp } = await supabase.from('empleados').select('*').eq('id', id).single();
        if (emp) setEmpleado(emp as EmpleadoExtra);

        // Fetch Attendance History
        const { data: att } = await supabaseAny.from('empleados_planilla_dias')
            .select('*')
            .eq('empleado_id', id)
            .order('fecha', { ascending: false });

        // Fetch Payments (Liquidaciones)
        const { data: pay } = await supabaseAny.from('empleados_sueldos')
            .select('*')
            .eq('empleado_id', id)
            .order('periodo_fin', { ascending: false });

        // Fetch Movements (Consumos/Vales)
        const { data: consumos } = await supabaseAny.from('empleados_consumos').select('*').eq('empleado_id', id);
        const { data: vales } = await supabaseAny.from('empleados_vales').select('*').eq('empleado_id', id);

        const allMovs = [
            ...(consumos || []).map((c: any) => ({ ...c, tipo: 'Mercadería' })),
            ...(vales || []).map((v: any) => ({ ...v, tipo: 'Adelanto' }))
        ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

        setHistory({
            attendance: att || [],
            payments: pay || [],
            movements: allMovs
        });
        setLoading(false);
    }, [id, supabase, supabaseAny]);

    useEffect(() => {
        fetchEmployeeData();
    }, [fetchEmployeeData]);

    if (loading) return <div className="p-10 flex justify-center"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div></div>;
    if (!empleado) return <div className="p-10 text-center">Empleado no encontrado</div>;

    const escapeHtml = (v: string) =>
        v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const printViaIframe = (html: string) => {
        const iframe = document.createElement('iframe');
        Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', opacity: '0' });
        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);
        const win = iframe.contentWindow;
        if (!win) { document.body.removeChild(iframe); return; }
        win.document.open(); win.document.write(html); win.document.close();
        let printed = false;
        const cleanup = () => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); };
        const doPrint = () => { if (printed) return; printed = true; win.focus(); win.print(); setTimeout(cleanup, 1000); };
        iframe.addEventListener('load', doPrint);
        setTimeout(doPrint, 0);
    };

    const baseStyle = `
        <style>
          *{box-sizing:border-box}
          body{margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;background:#fff}
          h1{margin:0;font-size:18px} .meta{margin-top:4px;color:#475569;font-size:12px}
          table{width:100%;border-collapse:collapse;margin-top:16px}
          th,td{border:1px solid #e2e8f0;padding:8px;text-align:left;font-size:12px;vertical-align:top}
          th{background:#f8fafc;font-weight:700} .amt{text-align:right;font-weight:700;white-space:nowrap}
          .footer{margin-top:10px;font-size:11px;color:#64748b}
          @media print{body{padding:16px}}
        </style>`;

    const handlePrintPdf = () => {
        const nombre = formatNombreCompleto(empleado);
        const generado = new Date().toLocaleString('es-AR');

        if (activeTab === 'attendance') {
            if (!history.attendance.length) return;
            const rows = history.attendance.map(item => {
                const typeInfo = PLANILLA_TIPOS.find(t => t.value === item.tipo);
                const label = typeInfo?.label || item.tipo.replace(/_/g, ' ');
                const desde = formatDateDisplay(item.fecha);
                const hasta = item.fecha_hasta ? formatDateDisplay(item.fecha_hasta) : '-';
                const hora = item.hora_llegada || '-';
                return `<tr><td>${escapeHtml(desde)}</td><td>${escapeHtml(hasta)}</td><td>${escapeHtml(label)}</td><td>${escapeHtml(hora)}</td></tr>`;
            }).join('');
            printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Asistencia - ${escapeHtml(nombre)}</title>${baseStyle}</head><body>
                <h1>Historial de Asistencia — ${escapeHtml(nombre)}</h1>
                <div class="meta">Generado: ${escapeHtml(generado)} | ${history.attendance.length} registros</div>
                <table><thead><tr><th>Fecha</th><th>Hasta</th><th>Tipo</th><th>Hora llegada</th></tr></thead><tbody>${rows}</tbody></table>
                <div class="footer">Documento para impresión/exportación en PDF desde el navegador.</div>
            </body></html>`);
        }

        if (activeTab === 'payments') {
            if (!history.payments.length) return;
            const rows = history.payments.map(pay =>
                `<tr><td>${escapeHtml(formatDateDisplay(pay.periodo_inicio))} — ${escapeHtml(formatDateDisplay(pay.periodo_fin))}</td><td>${escapeHtml(pay.pagado_at ? formatDateDisplay(pay.pagado_at) : 'Pendiente')}</td><td class="amt">${escapeHtml(formatCurrency(pay.total || 0))}</td></tr>`
            ).join('');
            printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Liquidaciones - ${escapeHtml(nombre)}</title>${baseStyle}</head><body>
                <h1>Liquidaciones y Pagos — ${escapeHtml(nombre)}</h1>
                <div class="meta">Generado: ${escapeHtml(generado)} | ${history.payments.length} registros</div>
                <table><thead><tr><th>Periodo</th><th>Fecha pago</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
                <div class="footer">Documento para impresión/exportación en PDF desde el navegador.</div>
            </body></html>`);
        }

        if (activeTab === 'movements') {
            if (!history.movements.length) return;
            const rows = history.movements.map((mov: any) =>
                `<tr><td>${escapeHtml(formatDateDisplay(mov.fecha))}</td><td>${escapeHtml(mov.tipo)}</td><td>${escapeHtml(mov.descripcion || '-')}</td><td class="amt">${escapeHtml(formatCurrency(mov.monto))}</td></tr>`
            ).join('');
            printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Movimientos - ${escapeHtml(nombre)}</title>${baseStyle}</head><body>
                <h1>Mercadería y Adelantos — ${escapeHtml(nombre)}</h1>
                <div class="meta">Generado: ${escapeHtml(generado)} | ${history.movements.length} registros</div>
                <table><thead><tr><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Monto</th></tr></thead><tbody>${rows}</tbody></table>
                <div class="footer">Documento para impresión/exportación en PDF desde el navegador.</div>
            </body></html>`);
        }
    };

    return (
        <div className="mx-auto max-w-[1200px] space-y-6">
            {/* Header / Profile Card */}
            <div className="mb-6">
                <Link href="/empleados" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 mb-4 transition-colors">
                    <ArrowLeft className="h-4 w-4" /> Volver al directorio
                </Link>

                <div className="rounded-lg bg-white p-4 md:p-6 shadow-sm border border-slate-200 dark:bg-slate-900 dark:border-slate-700 flex flex-col md:flex-row gap-6 items-start">
                    <div className="h-20 w-20 rounded-full bg-slate-100 flex-shrink-0 flex items-center justify-center overflow-hidden border-2 border-slate-50 shadow-inner">
                        {empleado.foto_url ? (
                            <img src={empleado.foto_url} className="h-full w-full object-cover" />
                        ) : (
                            <span className="text-xl font-bold text-slate-300">{getInitials(formatNombreCompleto(empleado))}</span>
                        )}
                    </div>

                    <div className="flex-1 space-y-3 w-full">
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">{formatNombreCompleto(empleado)}</h1>
                            <p className="text-slate-500 font-medium flex items-center gap-2 mt-1">
                                {empleado.lugar_trabajo || 'Sin puesto asignado'} • <span className="text-xs bg-slate-100 px-2 py-0.5 rounded-full dark:bg-white/10">Activo</span>
                            </p>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-lg dark:bg-white/5">
                            <div>
                                <span className="text-xs uppercase font-bold text-slate-400 flex items-center gap-1 mb-1"><Hash className="h-3 w-3" /> Legajo</span>
                                <p className="font-semibold text-slate-700 dark:text-slate-200">{empleado.legajo || '-'}</p>
                            </div>
                            <div>
                                <span className="text-xs uppercase font-bold text-slate-400 flex items-center gap-1 mb-1"><CreditCard className="h-3 w-3" /> DNI</span>
                                <p className="font-semibold text-slate-700 dark:text-slate-200">{empleado.dni || '-'}</p>
                            </div>
                            <div>
                                <span className="text-xs uppercase font-bold text-slate-400 flex items-center gap-1 mb-1"><Calendar className="h-3 w-3" /> Nacimiento</span>
                                <p className="font-semibold text-slate-700 dark:text-slate-200">{formatDateDisplay(empleado.fecha_nacimiento)}</p>
                            </div>
                            {/* Can add more fields like entry date if available */}
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div>
                <div className="border-b border-slate-200 dark:border-dark-border mb-6 flex gap-6 items-end justify-between">
                    <button
                        onClick={() => setActiveTab('attendance')}
                        className={`pb-3 text-sm font-bold border-b-2 transition-all ${activeTab === 'attendance' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    >
                        Historial de Asistencia
                    </button>
                    <button
                        onClick={() => setActiveTab('payments')}
                        className={`pb-3 text-sm font-bold border-b-2 transition-all ${activeTab === 'payments' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    >
                        Liquidaciones y Pagos
                    </button>
                    <button
                        onClick={() => setActiveTab('movements')}
                        className={`pb-3 text-sm font-bold border-b-2 transition-all ${activeTab === 'movements' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                    >
                        Mercadería y Adelantos
                    </button>
                    <div className="flex-1" />
                    <button
                        type="button"
                        onClick={handlePrintPdf}
                        className="mb-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        Imprimir PDF
                    </button>
                </div>

                <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                    {activeTab === 'attendance' && (
                        <div className="space-y-3">
                            {history.attendance.length === 0 && <p className="text-slate-400 text-sm">No hay registros de asistencia.</p>}
                            {history.attendance.map(item => {
                                const typeInfo = PLANILLA_TIPOS.find(t => t.value === item.tipo);
                                const Icon = typeInfo?.icon || Calendar;
                                return (
                                    <div key={item.id} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-sm dark:bg-dark-card dark:border-dark-border">
                                        <div className="flex items-center gap-4">
                                            <div className={`p-2 rounded-lg ${typeInfo?.tone.split(' ')[1] || 'bg-slate-100'} bg-opacity-20`}>
                                                <Icon className={`h-5 w-5 ${typeInfo?.tone.split(' ')[0] || 'text-slate-500'}`} />
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-800 dark:text-white capitalize">
                                                    {typeInfo?.label || item.tipo.replace(/_/g, ' ')}
                                                </p>
                                                <p className="text-xs text-slate-500 flex gap-2">
                                                    <span>{formatDateDisplay(item.fecha)}</span>
                                                    {item.fecha_hasta && <span>→ {formatDateDisplay(item.fecha_hasta)}</span>}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right text-sm">
                                            {item.hora_llegada && <p className="font-mono bg-slate-100 px-2 py-1 rounded text-slate-700 dark:bg-white/10 dark:text-white">{item.hora_llegada}</p>}
                                            {item.certificado_url && (
                                                <a href={item.certificado_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline mt-1 block">
                                                    Ver Certificado
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {activeTab === 'payments' && (
                        <div className="space-y-3">
                            {history.payments.length === 0 && <p className="text-slate-400 text-sm">No hay registros de pagos.</p>}
                            {history.payments.map(pay => (
                                <div key={pay.id} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-sm dark:bg-dark-card dark:border-dark-border">
                                    <div className="flex items-center gap-4">
                                        <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                                            <Wallet className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <p className="font-bold text-slate-800 dark:text-white">Liquidación de Sueldo</p>
                                            <p className="text-xs text-slate-500">Periodo: {formatDateDisplay(pay.periodo_inicio)} - {formatDateDisplay(pay.periodo_fin)}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-lg font-bold text-emerald-600">{formatCurrency(pay.total || 0)}</p>
                                        <p className="text-xs text-slate-400">{pay.pagado_at ? formatDateDisplay(pay.pagado_at) : 'Pendiente'}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {activeTab === 'movements' && (
                        <div className="space-y-3">
                            {history.movements.length === 0 && <p className="text-slate-400 text-sm">No hay movimientos registrados.</p>}
                            {history.movements.map((mov, i) => (
                                <div key={mov.id || i} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-sm dark:bg-dark-card dark:border-dark-border">
                                    <div className="flex items-center gap-4">
                                        <div className={`p-2 rounded-lg ${mov.tipo === 'Adelanto' ? 'bg-amber-50 text-amber-600' : 'bg-orange-50 text-orange-600'}`}>
                                            {mov.tipo === 'Adelanto' ? <Wallet className="h-5 w-5" /> : <Briefcase className="h-5 w-5" />}
                                        </div>
                                        <div>
                                            <p className="font-bold text-slate-800 dark:text-white capitalize">{mov.tipo}</p>
                                            <p className="text-xs text-slate-500">{formatDateDisplay(mov.fecha)} • {mov.descripcion || 'Sin descripción'}</p>
                                        </div>
                                    </div>
                                    <span className="font-bold text-slate-700 dark:text-white">{formatCurrency(mov.monto)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

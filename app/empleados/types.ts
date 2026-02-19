
import { type LucideIcon, AlertTriangle, BadgeCheck, Sun, PartyPopper, X } from 'lucide-react';
import type { Empleado } from '@/types/database';

export interface PlanillaPeriodo {
    id: string;
    empleado_id: string;
    periodo_id: string;
    llegadas_tarde: number;
    faltas_con_cert: number;
    faltas_sin_cert: number;
    vacaciones: number;
    feriados: number;
    anticipos_vales: number;
    descuento_aplicado?: number;
    observaciones: string | null;
    deuda_final: number | null;
    bloqueado: boolean;
}

export interface MovimientoEmpleado {
    id: string;
    empleado_id: string;
    periodo_id: string;
    fecha: string;
    monto: number;
    descripcion: string | null;
    tipo?: string | null;
}

export interface SueldoEmpleado {
    id: string;
    empleado_id: string;
    periodo_inicio: string;
    periodo_fin: string;
    total: number | null;
    pagado_at?: string | null;
}

export interface PlanillaDia {
    id: string;
    empleado_id: string;
    periodo_id: string;
    fecha: string;
    fecha_hasta?: string | null;
    hora_llegada?: string | null;
    tipo: string;
    trabajado?: boolean | null;
    certificado_url?: string | null;
    observaciones?: string | null;
}

export interface PeriodoLiquidacion {
    id: string;
    fecha_inicio: string;
    fecha_fin: string;
    abierto: boolean;
    creado_at?: string | null;
    cerrado_at?: string | null;
}

export interface EmpleadoExtra extends Empleado {
    dni?: string | null;
    legajo?: string | null;
    lugar_trabajo?: string | null;
    foto_url?: string | null;
    apellido?: string | null;
    usuario_id?: string | null;
    fecha_nacimiento?: string | null;
}

export const defaultPlanilla = {
    llegadas_tarde: 0,
    faltas_con_cert: 0,
    faltas_sin_cert: 0,
    vacaciones: 0,
    feriados: 0,
    anticipos_vales: 0,
    observaciones: '',
};

export const PLANILLA_TIPOS: Array<{ value: string; label: string; icon: LucideIcon; tone: string }> = [
    { value: 'llegada_tarde', label: 'Llegada tarde', icon: AlertTriangle, tone: 'text-amber-600 bg-amber-50 border-amber-200' },
    { value: 'falta_con_cert', label: 'Falta con certificado', icon: BadgeCheck, tone: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
    { value: 'falta_sin_cert', label: 'Falta sin certificado', icon: AlertTriangle, tone: 'text-rose-600 bg-rose-50 border-rose-200' },
    { value: 'falta_art', label: 'Falta ART', icon: AlertTriangle, tone: 'text-cyan-600 bg-cyan-50 border-cyan-200' },
    { value: 'vacaciones', label: 'Vacaciones', icon: Sun, tone: 'text-sky-600 bg-sky-50 border-sky-200' },
    { value: 'feriado', label: 'Feriado trabajado', icon: PartyPopper, tone: 'text-purple-600 bg-purple-50 border-purple-200' },
    { value: 'inhabil', label: 'Día inhábil trabajado', icon: X, tone: 'text-slate-600 bg-slate-50 border-slate-200' },
];

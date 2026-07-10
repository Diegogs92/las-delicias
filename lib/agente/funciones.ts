import { supabase } from '@/lib/supabase';
import { buildSanguchitosResumen } from '@/lib/estadisticas/sanguchitosResumen';
import { buildReventaResumen } from '@/lib/reventa/resumen';
import { buildFanzolatoResumen } from '@/lib/fanzolato/resumen';
import { buildEmpleadosResumen } from '@/lib/empleados/resumen';
import { buildSaldoFromCutoff, getGlobalCutoffMs, fetchTodosLosAjustes } from '@/lib/reventa/saldos';
import { formatCurrency, formatNumber } from '@/lib/format';
import type { GeminiFunctionDeclaration } from './gemini';
import type { RawMaterial, ReventaPagoAjuste } from '@/types/database';

/**
 * Catálogo de consultas predefinidas del agente.
 * El LLM solo elige una función y sus parámetros; los datos se calculan con
 * las mismas libs que usan Contabilidad y Reventa, así los números coinciden.
 * Para agregar un dominio nuevo alcanza con sumar una entrada acá.
 */

export interface RangoFechas {
  from: string;
  to: string;
}

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validarRango(args: unknown): RangoFechas | null {
  if (!args || typeof args !== 'object') return null;
  const { from, to } = args as Record<string, unknown>;
  if (typeof from !== 'string' || typeof to !== 'string') return null;
  if (!FECHA_RE.test(from) || !FECHA_RE.test(to)) return null;
  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T00:00:00`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return null;
  if (fromDate > toDate) return null;
  return { from, to };
}

const RANGO_PARAMETERS = {
  type: 'object',
  properties: {
    from: { type: 'string', description: 'Fecha inicial del período en formato YYYY-MM-DD' },
    to: { type: 'string', description: 'Fecha final del período (inclusive) en formato YYYY-MM-DD' },
  },
  required: ['from', 'to'],
};

const SIN_PARAMETERS = { type: 'object', properties: {} };

export interface FuncionAgente {
  declaracion: GeminiFunctionDeclaration;
  /** Si es false, la función no recibe rango de fechas (consulta el estado actual). */
  requiereRango: boolean;
  ejecutar: (rango: RangoFechas | null) => Promise<Record<string, unknown>>;
  /** Respuesta en texto sin pasar por el LLM (chips rápidos y fallback). */
  formatear: (resultado: Record<string, unknown>, rango: RangoFechas | null) => string;
}

const fechaCorta = (iso: string) => {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
};

const describirRango = (rango: RangoFechas | null) => {
  if (!rango) return '';
  return rango.from === rango.to
    ? `el ${fechaCorta(rango.from)}`
    : `del ${fechaCorta(rango.from)} al ${fechaCorta(rango.to)}`;
};

async function ejecutarVentasSanguchitos(rango: RangoFechas) {
  const r = await buildSanguchitosResumen(rango.from, rango.to);
  return {
    totalVendido: r.totalIngresos,
    cantidadPedidos: r.totalPedidos,
    cantidadSandwiches: r.totalSandwiches,
    ticketPromedio: r.ticketPromedio,
    pedidosPagados: r.pedidosPagados,
    pedidosSenados: r.pedidosSenados,
    topProductos: r.topProductos.slice(0, 3),
    estadosPedidos: r.estados,
  };
}

async function ejecutarVentasReventa(rango: RangoFechas) {
  const { summary } = await buildReventaResumen(rango.from, rango.to);
  return {
    totalVendido: summary.totalVendidoDinero,
    productosVendidos: summary.totalVendidoProductos,
    vendidoPorCadetes: summary.totalVendidoCadetesDinero,
    vendidoEnLocal: summary.totalVendidoLocalDinero,
    egresosTotales: summary.egresosTotales,
  };
}

async function ejecutarVentasFanzolato(rango: RangoFechas) {
  const r = await buildFanzolatoResumen(rango.from, rango.to);
  return {
    totalVendido: r.totalVentas,
    promedioVentaDia: r.promedioVentaDia,
    diasConVentas: r.diasConVentas,
    medioMasUsado: r.medioMasUsado,
    productoMasVendido: r.productoMasVendido,
  };
}

async function ejecutarGastos(rango: RangoFechas) {
  // La tabla gastos tiene granularidad mensual (anio + mes): se toman los
  // meses que el rango toca, aunque el rango cubra días parciales.
  const [fromY, fromM] = rango.from.split('-').map(Number);
  const [toY, toM] = rango.to.split('-').map(Number);
  const desdeYM = fromY * 100 + fromM;
  const hastaYM = toY * 100 + toM;

  const { data, error } = await supabase
    .from('gastos')
    .select('anio, mes, concepto, monto')
    .gte('anio', fromY)
    .lte('anio', toY);
  if (error) throw error;

  const gastos = ((data ?? []) as Array<{ anio: number; mes: number; concepto: string; monto: number }>).filter(
    (g) => g.anio * 100 + g.mes >= desdeYM && g.anio * 100 + g.mes <= hastaYM,
  );

  const total = gastos.reduce((acc, g) => acc + Number(g.monto ?? 0), 0);
  const porConcepto = new Map<string, number>();
  gastos.forEach((g) => {
    const key = g.concepto || 'Sin concepto';
    porConcepto.set(key, (porConcepto.get(key) ?? 0) + Number(g.monto ?? 0));
  });
  const topConceptos = Array.from(porConcepto.entries())
    .map(([concepto, monto]) => ({ concepto, monto }))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 5);

  return { totalGastos: total, cantidadRegistros: gastos.length, topConceptos, granularidad: 'mensual' };
}

async function ejecutarDeudasClientes() {
  const [ajustes, clientesRes] = await Promise.all([
    fetchTodosLosAjustes(supabase),
    (supabase as any).from('reventa_clientes').select('id, nombre, bloqueado'),
  ]);
  if (clientesRes.error) throw clientesRes.error;

  const clientes = (clientesRes.data ?? []) as Array<{ id: string; nombre: string; bloqueado: boolean }>;
  const nombrePorId = new Map(clientes.map((c) => [c.id, c.nombre]));
  const bloqueadoPorId = new Map(clientes.map((c) => [c.id, Boolean(c.bloqueado)]));

  const porCliente = new Map<string, ReventaPagoAjuste[]>();
  ajustes.forEach((a) => {
    const lista = porCliente.get(a.cliente_id) ?? [];
    lista.push(a);
    porCliente.set(a.cliente_id, lista);
  });

  const globalCutoffMs = getGlobalCutoffMs(ajustes);
  const deudores: Array<{ nombre: string; deuda: number; bloqueado: boolean }> = [];
  porCliente.forEach((lista, clienteId) => {
    const { saldoTotal } = buildSaldoFromCutoff(lista, globalCutoffMs);
    if (saldoTotal < -0.01) {
      deudores.push({
        nombre: nombrePorId.get(clienteId) ?? 'Cliente desconocido',
        deuda: Math.abs(saldoTotal),
        bloqueado: bloqueadoPorId.get(clienteId) ?? false,
      });
    }
  });
  deudores.sort((a, b) => b.deuda - a.deuda);

  return {
    cantidadDeudores: deudores.length,
    deudaTotal: deudores.reduce((acc, d) => acc + d.deuda, 0),
    clientesBloqueados: deudores.filter((d) => d.bloqueado).length,
    topDeudores: deudores.slice(0, 5),
  };
}

async function ejecutarResumenEmpleados(rango: RangoFechas) {
  const { rows, totals } = await buildEmpleadosResumen(rango.from, rango.to);
  return {
    cantidadEmpleados: rows.length,
    totalGenerado: totals.totalGenerado,
    totalDescontado: totals.totalDescontado,
    faltasConCertificado: totals.faltasConCert,
    faltasSinCertificado: totals.faltasSinCert,
    llegadasTarde: totals.llegadasTarde,
    diasVacaciones: totals.vacaciones,
    sinPresentismo: rows.filter((r) => r.presentismo === 'NO').map((r) => r.empleado),
    topFaltas: rows
      .filter((r) => r.faltasConCert + r.faltasSinCert > 0)
      .sort((a, b) => b.faltasConCert + b.faltasSinCert - (a.faltasConCert + a.faltasSinCert))
      .slice(0, 5)
      .map((r) => ({ empleado: r.empleado, sinCertificado: r.faltasSinCert, conCertificado: r.faltasConCert })),
    topLlegadasTarde: rows
      .filter((r) => r.llegadasTarde > 0)
      .sort((a, b) => b.llegadasTarde - a.llegadasTarde)
      .slice(0, 5)
      .map((r) => ({ empleado: r.empleado, llegadasTarde: r.llegadasTarde })),
    topDescuentos: rows
      .filter((r) => r.totalDescontado > 0)
      .sort((a, b) => b.totalDescontado - a.totalDescontado)
      .slice(0, 5)
      .map((r) => ({ empleado: r.empleado, descontado: r.totalDescontado })),
    deVacaciones: rows
      .filter((r) => r.vacaciones > 0)
      .map((r) => ({ empleado: r.empleado, dias: r.vacaciones, detalle: r.vacacionesDetalle })),
  };
}

async function ejecutarAsistencias(rango: RangoFechas) {
  // La tabla real del sistema de fichaje QR es empleados_fichajes
  // (empleados_asistencias es legacy y no la escribe nadie).
  const { data, error } = await (supabase as any)
    .from('empleados_fichajes')
    .select('fecha, turno, estado, hora_entrada, hora_salida, empleado:empleados(nombre, apellido)')
    .gte('fecha', rango.from)
    .lte('fecha', rango.to)
    .order('fecha', { ascending: true });
  if (error) throw error;

  const fichajes = (data ?? []) as Array<{
    fecha: string;
    turno: string;
    estado: string;
    hora_entrada: string | null;
    hora_salida: string | null;
    empleado: { nombre: string; apellido: string | null } | null;
  }>;

  const porEstado = new Map<string, number>();
  const porEmpleado = new Map<string, { puntual: number; tarde: number; ausente: number; otros: number }>();
  fichajes.forEach((f) => {
    const estado = f.estado || 'Sin estado';
    porEstado.set(estado, (porEstado.get(estado) ?? 0) + 1);

    const nombre = f.empleado
      ? f.empleado.apellido
        ? `${f.empleado.apellido}, ${f.empleado.nombre}`
        : f.empleado.nombre
      : 'Empleado desconocido';
    const acc = porEmpleado.get(nombre) ?? { puntual: 0, tarde: 0, ausente: 0, otros: 0 };
    if (estado === 'puntual') acc.puntual += 1;
    else if (estado === 'tarde') acc.tarde += 1;
    else if (estado === 'ausente') acc.ausente += 1;
    else acc.otros += 1;
    porEmpleado.set(nombre, acc);
  });

  const resumenEmpleados = Array.from(porEmpleado.entries()).map(([empleado, c]) => ({ empleado, ...c }));

  return {
    cantidadFichajes: fichajes.length,
    porEstado: Array.from(porEstado.entries()).map(([estado, cantidad]) => ({ estado, cantidad })),
    masAusencias: resumenEmpleados
      .filter((e) => e.ausente > 0)
      .sort((a, b) => b.ausente - a.ausente)
      .slice(0, 5)
      .map((e) => ({ empleado: e.empleado, ausencias: e.ausente })),
    masTardanzas: resumenEmpleados
      .filter((e) => e.tarde > 0)
      .sort((a, b) => b.tarde - a.tarde)
      .slice(0, 5)
      .map((e) => ({ empleado: e.empleado, tardanzas: e.tarde })),
    // Detalle solo para rangos chicos, para no inflar la respuesta al LLM
    detalle:
      fichajes.length <= 30
        ? fichajes.map((f) => ({
            empleado: f.empleado
              ? f.empleado.apellido
                ? `${f.empleado.apellido}, ${f.empleado.nombre}`
                : f.empleado.nombre
              : 'Empleado desconocido',
            fecha: f.fecha,
            turno: f.turno,
            estado: f.estado,
            entrada: f.hora_entrada,
            salida: f.hora_salida,
          }))
        : undefined,
  };
}

async function ejecutarStockBajo() {
  const { data, error } = await supabase.from('raw_materials').select('name, quantity, unit, min_stock');
  if (error) throw error;

  const items = ((data ?? []) as Pick<RawMaterial, 'name' | 'quantity' | 'unit' | 'min_stock'>[])
    .filter((m) => Number(m.min_stock ?? 0) > 0 && Number(m.quantity ?? 0) <= Number(m.min_stock ?? 0))
    .map((m) => ({ nombre: m.name, cantidad: Number(m.quantity ?? 0), minimo: Number(m.min_stock ?? 0), unidad: m.unit }))
    .sort((a, b) => a.cantidad / (a.minimo || 1) - b.cantidad / (b.minimo || 1));

  return { cantidadItems: items.length, items: items.slice(0, 10) };
}

export const FUNCIONES: Record<string, FuncionAgente> = {
  ventas_sanguchitos: {
    declaracion: {
      name: 'ventas_sanguchitos',
      description:
        'Ventas de la sanguchería (pedidos de sandwiches) en un período: total vendido en pesos, cantidad de pedidos y de sandwiches, ticket promedio, productos más vendidos y estados de los pedidos (pendiente cocina, en preparación, listo entregar, entregado).',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarVentasSanguchitos(rango!),
    formatear: (r, rango) =>
      `Sanguchitos ${describirRango(rango)}: ${formatCurrency(Number(r.totalVendido))} en ${formatNumber(
        Number(r.cantidadPedidos),
      )} pedidos (${formatNumber(Number(r.cantidadSandwiches))} sandwiches, ticket promedio ${formatCurrency(
        Number(r.ticketPromedio),
      )}).`,
  },
  ventas_reventa: {
    declaracion: {
      name: 'ventas_reventa',
      description:
        'Ventas mayoristas (reventa) en un período: total vendido en pesos, cantidad de productos, desglose entre cadetes y local, y egresos del período.',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarVentasReventa(rango!),
    formatear: (r, rango) =>
      `Reventa ${describirRango(rango)}: ${formatCurrency(Number(r.totalVendido))} (${formatNumber(
        Number(r.productosVendidos),
      )} productos; cadetes ${formatCurrency(Number(r.vendidoPorCadetes))}, local ${formatCurrency(
        Number(r.vendidoEnLocal),
      )}).`,
  },
  ventas_fanzolato: {
    declaracion: {
      name: 'ventas_fanzolato',
      description:
        'Ventas de la sucursal Fanzolato en un período: total vendido, promedio por día, días con ventas, medio de pago más usado y producto más vendido.',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarVentasFanzolato(rango!),
    formatear: (r, rango) =>
      `Fanzolato ${describirRango(rango)}: ${formatCurrency(Number(r.totalVendido))} en ${formatNumber(
        Number(r.diasConVentas),
      )} días con ventas (promedio ${formatCurrency(Number(r.promedioVentaDia))} por día).`,
  },
  ventas_totales: {
    declaracion: {
      name: 'ventas_totales',
      description:
        'Ventas totales del negocio (sanguchería + reventa mayorista + Fanzolato) en un período. Usar cuando preguntan cuánto se vendió sin especificar rubro.',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: async (rango) => {
      const [sanguchitos, reventa, fanzolato] = await Promise.all([
        ejecutarVentasSanguchitos(rango!),
        ejecutarVentasReventa(rango!),
        ejecutarVentasFanzolato(rango!),
      ]);
      return {
        totalVendido:
          Number(sanguchitos.totalVendido) + Number(reventa.totalVendido) + Number(fanzolato.totalVendido),
        sanguchitos,
        reventa,
        fanzolato,
      };
    },
    formatear: (r, rango) => {
      const sang = r.sanguchitos as Record<string, unknown>;
      const rev = r.reventa as Record<string, unknown>;
      const fanz = r.fanzolato as Record<string, unknown>;
      return `Ventas totales ${describirRango(rango)}: ${formatCurrency(
        Number(r.totalVendido),
      )} — Sanguchitos ${formatCurrency(Number(sang.totalVendido))} (${formatNumber(
        Number(sang.cantidadPedidos),
      )} pedidos) + Reventa ${formatCurrency(Number(rev.totalVendido))} + Fanzolato ${formatCurrency(
        Number(fanz.totalVendido),
      )}.`;
    },
  },
  gastos: {
    declaracion: {
      name: 'gastos',
      description:
        'Gastos del negocio en un período: total gastado y principales conceptos. Los gastos se registran por mes, así que el resultado cubre los meses que toca el rango pedido.',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarGastos(rango!),
    formatear: (r, rango) => {
      const top = (r.topConceptos as Array<{ concepto: string; monto: number }>)
        .slice(0, 3)
        .map((c) => `${c.concepto} ${formatCurrency(c.monto)}`)
        .join(', ');
      return `Gastos ${describirRango(rango)} (por mes): ${formatCurrency(Number(r.totalGastos))}${
        top ? ` — principales: ${top}` : ''
      }.`;
    },
  },
  deudas_clientes: {
    declaracion: {
      name: 'deudas_clientes',
      description:
        'Estado actual de deudas de los clientes mayoristas (reventa): cuántos deben, deuda total, mayores deudores y clientes bloqueados. No requiere fechas, es el estado de hoy.',
      parameters: SIN_PARAMETERS,
    },
    requiereRango: false,
    ejecutar: () => ejecutarDeudasClientes(),
    formatear: (r) => {
      const top = (r.topDeudores as Array<{ nombre: string; deuda: number }>)
        .slice(0, 3)
        .map((d) => `${d.nombre} ${formatCurrency(d.deuda)}`)
        .join(', ');
      return `Hay ${formatNumber(Number(r.cantidadDeudores))} clientes con deuda por un total de ${formatCurrency(
        Number(r.deudaTotal),
      )}${top ? ` — mayores deudores: ${top}` : ''}.`;
    },
  },
  resumen_empleados: {
    declaracion: {
      name: 'resumen_empleados',
      description:
        'Resumen del personal en un período: total generado en sueldos, descuentos (consumos y vales), faltas con y sin certificado, llegadas tarde, vacaciones y presentismo. Incluye rankings por empleado: quién faltó más, quién llegó más tarde, quién tiene más descuentos y quiénes están de vacaciones. Mismos números que la subsección Empleados de Contabilidad.',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarResumenEmpleados(rango!),
    formatear: (r, rango) => {
      const sinPresentismo = r.sinPresentismo as string[];
      const topFaltas = (r.topFaltas as Array<{ empleado: string; sinCertificado: number; conCertificado: number }>)
        .slice(0, 3)
        .map((f) => `${f.empleado} (${formatNumber(f.sinCertificado + f.conCertificado)})`)
        .join(', ');
      const topTarde = (r.topLlegadasTarde as Array<{ empleado: string; llegadasTarde: number }>)
        .slice(0, 3)
        .map((t) => `${t.empleado} (${formatNumber(t.llegadasTarde)})`)
        .join(', ');
      return `Empleados ${describirRango(rango)}: ${formatNumber(Number(r.cantidadEmpleados))} empleados, generado ${formatCurrency(
        Number(r.totalGenerado),
      )}, descontado ${formatCurrency(Number(r.totalDescontado))}. Faltas: ${formatNumber(
        Number(r.faltasSinCertificado),
      )} sin certificado y ${formatNumber(Number(r.faltasConCertificado))} con certificado${
        topFaltas ? ` (más faltas: ${topFaltas})` : ''
      }; llegadas tarde: ${formatNumber(Number(r.llegadasTarde))}${topTarde ? ` (${topTarde})` : ''}.${
        sinPresentismo.length ? ` Pierden presentismo: ${sinPresentismo.join(', ')}.` : ' Todos conservan el presentismo.'
      }`;
    },
  },
  asistencias: {
    declaracion: {
      name: 'asistencias',
      description:
        'Fichajes de asistencia de los empleados en un período: cantidad por estado, ranking de quién faltó más y quién llegó más tarde, y en rangos cortos el detalle por empleado con turno y horarios de entrada/salida. Útil para "¿quién vino hoy?", "¿quién faltó más este mes?" o "¿quién llegó tarde esta semana?".',
      parameters: RANGO_PARAMETERS,
    },
    requiereRango: true,
    ejecutar: (rango) => ejecutarAsistencias(rango!),
    formatear: (r, rango) => {
      const porEstado = (r.porEstado as Array<{ estado: string; cantidad: number }>)
        .map((e) => `${e.estado}: ${formatNumber(e.cantidad)}`)
        .join(', ');
      const masAusencias = (r.masAusencias as Array<{ empleado: string; ausencias: number }>)
        .slice(0, 3)
        .map((e) => `${e.empleado} (${formatNumber(e.ausencias)})`)
        .join(', ');
      const masTardanzas = (r.masTardanzas as Array<{ empleado: string; tardanzas: number }>)
        .slice(0, 3)
        .map((e) => `${e.empleado} (${formatNumber(e.tardanzas)})`)
        .join(', ');
      return `Asistencias ${describirRango(rango)}: ${formatNumber(Number(r.cantidadFichajes))} fichajes${
        porEstado ? ` (${porEstado})` : ''
      }.${masAusencias ? ` Más ausencias: ${masAusencias}.` : ''}${masTardanzas ? ` Más tardanzas: ${masTardanzas}.` : ''}`;
    },
  },
  stock_bajo: {
    declaracion: {
      name: 'stock_bajo',
      description:
        'Materias primas con stock actual en o por debajo del mínimo configurado. No requiere fechas, es el estado de hoy.',
      parameters: SIN_PARAMETERS,
    },
    requiereRango: false,
    ejecutar: () => ejecutarStockBajo(),
    formatear: (r) => {
      const items = r.items as Array<{ nombre: string; cantidad: number; minimo: number; unidad: string }>;
      if (!items.length) return 'No hay materias primas por debajo del stock mínimo. Todo en orden.';
      const lista = items
        .slice(0, 5)
        .map((i) => `${i.nombre} (${formatNumber(i.cantidad)}/${formatNumber(i.minimo)} ${i.unidad})`)
        .join(', ');
      return `Hay ${formatNumber(Number(r.cantidadItems))} materias primas en o bajo el mínimo: ${lista}.`;
    },
  },
};

export const declaracionesFunciones = Object.values(FUNCIONES).map((f) => f.declaracion);

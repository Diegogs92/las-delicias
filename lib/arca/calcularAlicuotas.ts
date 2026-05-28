import { IVA_ID } from './tipos';

export interface AlicuotaIvaItem {
  id:      number;  // IVA_ID según tabla ARCA
  rate:    number;  // 10.5, 21, etc. (para auditoría y persistencia)
  baseImp: number;  // neto gravado
  importe: number;  // IVA
}

export interface DesgloseAlicuotas {
  alicuotas:   AlicuotaIvaItem[];
  importeNeto: number;  // suma de baseImp
  importeIva:  number;  // suma de importe
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function getIvaId(rate: number): number {
  if (rate === 0)    return IVA_ID.EXENTO;
  if (rate === 10.5) return IVA_ID.IVA_10_5;
  if (rate === 21)   return IVA_ID.IVA_21;
  if (rate === 27)   return IVA_ID.IVA_27;
  return IVA_ID.IVA_10_5;
}

function splitBruto(rate: number, bruto: number): { neto: number; iva: number } {
  const neto = round2(bruto / (1 + rate / 100));
  const iva  = round2(bruto - neto);
  return { neto, iva };
}

function desgloseSimple(importeTotal: number, rate: number): DesgloseAlicuotas {
  const { neto, iva } = splitBruto(rate, importeTotal);
  return {
    alicuotas: [{ id: getIvaId(rate), rate, baseImp: neto, importe: iva }],
    importeNeto: neto,
    importeIva:  iva,
  };
}

type Item    = { nombre?: string | null; subtotal?: number | null };
type DbClient = { from: (table: string) => any };

// Calcula el desglose por alícuota leyendo los items de la operación y la
// alícuota IVA configurada por producto. Prorratea las diferencias de redondeo
// para que la suma neto+IVA coincida exactamente con importeTotal.
export async function calcularDesgloseAlicuotas(
  db: DbClient,
  operacionId: string | null,
  importeTotal: number,
): Promise<DesgloseAlicuotas> {
  if (!operacionId) return desgloseSimple(importeTotal, 10.5);

  const { data: op } = await db.from('fanzolato_operaciones')
    .select('items, producto_nombre, importe')
    .eq('id', operacionId)
    .single();

  const items: Item[] =
    Array.isArray(op?.items) && op.items.length > 0
      ? op.items
      : op?.producto_nombre
        ? [{ nombre: op.producto_nombre, subtotal: Number(op.importe) }]
        : [];

  if (items.length === 0) return desgloseSimple(importeTotal, 10.5);

  const nombres = [...new Set(items.map(i => i.nombre).filter(Boolean) as string[])];
  const ivaMap  = new Map<string, number>();
  if (nombres.length > 0) {
    const { data: prods } = await db.from('fanzolato_productos')
      .select('nombre, iva')
      .in('nombre', nombres);
    for (const p of (prods ?? [])) {
      ivaMap.set(p.nombre, Number(p.iva ?? 10.5));
    }
  }

  // Agrupar subtotales brutos por alícuota
  const buckets    = new Map<number, number>();
  let totalItems   = 0;
  for (const item of items) {
    const rate = item.nombre ? (ivaMap.get(item.nombre) ?? 10.5) : 10.5;
    const sub  = Number(item.subtotal) || 0;
    buckets.set(rate, (buckets.get(rate) ?? 0) + sub);
    totalItems += sub;
  }

  if (totalItems <= 0) return desgloseSimple(importeTotal, 10.5);

  // Si una sola alícuota → desglose directo sin prorrateo
  if (buckets.size === 1) {
    const [rate] = [...buckets.keys()];
    return desgloseSimple(importeTotal, rate);
  }

  // Escalar cada bruto al importeTotal preservando proporciones.
  // La última alícuota absorbe el redondeo para que la suma sea exacta.
  const rates    = [...buckets.keys()].sort((a, b) => a - b);
  const escalados: Record<number, number> = {};
  let asignado   = 0;
  for (let i = 0; i < rates.length - 1; i++) {
    const r        = rates[i];
    const escalado = round2(buckets.get(r)! * importeTotal / totalItems);
    escalados[r]   = escalado;
    asignado      += escalado;
  }
  escalados[rates[rates.length - 1]] = round2(importeTotal - asignado);

  const alicuotas: AlicuotaIvaItem[] = [];
  let sumNeto = 0;
  let sumIva  = 0;
  for (const rate of rates) {
    const { neto, iva } = splitBruto(rate, escalados[rate]);
    alicuotas.push({ id: getIvaId(rate), rate, baseImp: neto, importe: iva });
    sumNeto += neto;
    sumIva  += iva;
  }

  return {
    alicuotas,
    importeNeto: round2(sumNeto),
    importeIva:  round2(sumIva),
  };
}

// Reconstruye un desglose válido a partir de un array persistido en BD.
// Útil para emitir Notas de Crédito asociadas a una factura ya emitida.
export function desgloseDesdeDetalle(
  detalle: unknown,
  fallback: { importeNeto: number; importeIva: number } | null,
): DesgloseAlicuotas | null {
  if (!Array.isArray(detalle) || detalle.length === 0) return null;
  const alicuotas: AlicuotaIvaItem[] = [];
  let sumNeto = 0;
  let sumIva  = 0;
  for (const raw of detalle) {
    const r = raw as Partial<AlicuotaIvaItem>;
    if (typeof r.id !== 'number' || typeof r.baseImp !== 'number' || typeof r.importe !== 'number') {
      return null;
    }
    alicuotas.push({
      id:      r.id,
      rate:    typeof r.rate === 'number' ? r.rate : 10.5,
      baseImp: r.baseImp,
      importe: r.importe,
    });
    sumNeto += r.baseImp;
    sumIva  += r.importe;
  }
  return {
    alicuotas,
    importeNeto: fallback ? fallback.importeNeto : round2(sumNeto),
    importeIva:  fallback ? fallback.importeIva  : round2(sumIva),
  };
}

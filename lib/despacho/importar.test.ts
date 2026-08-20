import { describe, it, expect, vi } from 'vitest';
import { importarReporte, TAM_LOTE, type Transporte } from './importar';

// PEM minimo con la misma forma que emite el equipo, para no depender de
// archivos fiscales reales en los tests.
function armarPem(xml: string): string {
  const bytes = [...xml].map((c) => c.charCodeAt(0));
  const oct: number[] = [];
  for (let i = 0; i < bytes.length; i += 1024) {
    const trozo = bytes.slice(i, i + 1024);
    oct.push(0x04, 0x82, (trozo.length >> 8) & 0xff, trozo.length & 0xff, ...trozo);
  }
  const OID_DATA = [0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x01];
  const OID_SD = [0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02];
  const cuerpo = [
    0x30, 0x80, ...OID_SD, 0xa0, 0x80,
    0x30, 0x80, 0x02, 0x01, 0x01,
    0x30, 0x80, ...OID_DATA, 0xa0, 0x80, ...oct, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ];
  // De a pedazos: String.fromCharCode(...) con un array grande revienta la pila.
  let binario = '';
  for (let i = 0; i < cuerpo.length; i += 8192) {
    binario += String.fromCharCode(...cuerpo.slice(i, i + 8192));
  }
  const b64 = btoa(binario).match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN CMS-----\n${b64}\n-----END CMS-----\n`;
}

const CAB = `<?xml version="1.0" encoding="iso-8859-1"?><tns:cintaTestigoDigital xmlns:tns="x"><controladorFiscal><numeroSerieCF>0000046630</numeroSerieCF></controladorFiscal><cuitEmisor>30715713639</cuitEmisor><numeroPuntoVenta>16</numeroPuntoVenta><fechaDesde>2026-07-01T00:00:00</fechaDesde><fechaHasta>2026-07-31T23:59:59</fechaHasta>`;

function ticket(numero: number, importe: number, anulado = false) {
  return `<detalleComprobante><numeroComprobante>${numero}</numeroComprobante><fechaHoraEmision>2026-07-01T08:00:00</fechaHoraEmision><importeTotal>${importe.toFixed(2)}</importeTotal>${anulado ? '<anulado>S</anulado>' : ''}<arrayFormasPago><formaPago><codigoFormaPago>8</codigoFormaPago><textoLibre>EFECTIVO</textoLibre><importePago>${importe.toFixed(2)}</importePago></formaPago></arrayFormasPago><arrayItems><item><codigo>DEPT01</codigo><descripcion>PANADERIA</descripcion><cantidad>1.000000</cantidad><precioUnitario>${importe.toFixed(6)}</precioUnitario><porcentajeIVA>10.50</porcentajeIVA><importeIVA>0.00</importeIVA><importeItem>${importe.toFixed(2)}</importeItem></item></arrayItems></detalleComprobante>`;
}

function cintaPem(cantidad: number, importe = 1000) {
  const detalles = Array.from({ length: cantidad }, (_, i) => ticket(1000 + i, importe)).join('');
  return armarPem(
    `${CAB}<arrayGruposComprobantesFiscales><grupoComprobantes><codigoTipoComprobante>83</codigoTipoComprobante><arrayDetallesComprobantes>${detalles}</arrayDetallesComprobantes></grupoComprobantes></arrayGruposComprobantesFiscales></tns:cintaTestigoDigital>`
  );
}

const AUDIT_PEM = armarPem(
  `<?xml version="1.0" encoding="iso-8859-1"?><tns:auditoria xmlns:tns="http://ar.gob.afip.controladorfiscal/comprobantes_auditoria"><emisor><cuitEmisor>30715713639</cuitEmisor><numeroPuntoVenta>16</numeroPuntoVenta></emisor><controladorFiscal><numeroSerieCF>0000046630</numeroSerieCF></controladorFiscal><arrayComprobantesAuditoria><comprobanteAuditoria><arrayCierresZ><cierreZFecha><fechaHoraEmisionCierreZ>2026-07-01T20:52:31</fechaHoraEmisionCierreZ><cierreZ><numeroZ>690</numeroZ><cantidadComprobantesFiscales>676</cantidadComprobantesFiscales><importeTotalComprobantesFiscales>5511777.40</importeTotalComprobantesFiscales></cierreZ></cierreZFecha></arrayCierresZ></comprobanteAuditoria></arrayComprobantesAuditoria></tns:auditoria>`
);

function transporteFalso() {
  const llamadas: any[] = [];
  const enviar: Transporte = async (cuerpo: any) => {
    llamadas.push(cuerpo);
    if (cuerpo.accion === 'iniciar') return { ok: true, cintaId: 'cinta-1' };
    if (cuerpo.accion === 'lote') return { ok: true, guardados: cuerpo.tickets.length };
    if (cuerpo.accion === 'cierresZ') return { ok: true, guardados: cuerpo.cierres.length };
    return { ok: true };
  };
  return { enviar, llamadas };
}

describe('importarReporte', () => {
  it('importa una cinta y devuelve el resumen de lo cargado', async () => {
    const { enviar, llamadas } = transporteFalso();
    const r = await importarReporte(
      { nombre: 'F8010.PEM', contenido: cintaPem(3) },
      { enviar, importadoPor: 'dgarcias' }
    );

    expect(r.tipoReporte).toBe('cinta');
    expect(r.tickets).toBe(3);
    expect(r.importeTotal).toBe(3000);
    expect(r.periodo).toEqual({ desde: '2026-07-01', hasta: '2026-07-31' });
    expect(llamadas[0]).toMatchObject({
      accion: 'iniciar',
      puntoVenta: 16,
      cuit: '30715713639',
      importadoPor: 'dgarcias',
    });
    expect(llamadas.at(-1)).toMatchObject({ accion: 'finalizar', ticketsLeidos: 3 });
  });

  // 21.000 tickets en un solo request son 8 MB de JSON: Vercel corta en 4,5.
  // Si los lotes dejan de partirse, la importacion del mes falla entera.
  it('parte los tickets en lotes', async () => {
    const { enviar, llamadas } = transporteFalso();
    await importarReporte(
      { nombre: 'F8010.PEM', contenido: cintaPem(TAM_LOTE + 5) },
      { enviar }
    );

    const lotes = llamadas.filter((l) => l.accion === 'lote');
    expect(lotes.length).toBe(2);
    expect(lotes[0].tickets.length).toBe(TAM_LOTE);
    expect(lotes[1].tickets.length).toBe(5);
  });

  it('avisa el avance a medida que sube los lotes', async () => {
    const { enviar } = transporteFalso();
    const onProgreso = vi.fn();
    await importarReporte(
      { nombre: 'F8010.PEM', contenido: cintaPem(TAM_LOTE + 1) },
      { enviar, onProgreso }
    );

    expect(onProgreso).toHaveBeenCalled();
    const ultimo = onProgreso.mock.calls.at(-1)![0];
    expect(ultimo).toEqual({ hechos: TAM_LOTE + 1, total: TAM_LOTE + 1 });
  });

  it('reconoce un reporte de auditoria y sube los cierres Z', async () => {
    const { enviar, llamadas } = transporteFalso();
    const r = await importarReporte({ nombre: 'F8011.PEM', contenido: AUDIT_PEM }, { enviar });

    expect(r.tipoReporte).toBe('auditoria');
    expect(r.cierresZ).toBe(1);
    expect(llamadas.some((l) => l.accion === 'cierresZ')).toBe(true);
  });

  // Un periodo sin ventas es un archivo valido, no un error: hay que dejar
  // constancia de que se importo y que estaba vacio.
  it('acepta una cinta sin movimientos', async () => {
    const vacia = armarPem(
      `${CAB}<arrayGruposComprobantesFiscales/><codigoTipoInfRep>908</codigoTipoInfRep></tns:cintaTestigoDigital>`
    );
    const { enviar, llamadas } = transporteFalso();
    const r = await importarReporte({ nombre: 'F8012.PEM', contenido: vacia }, { enviar });

    expect(r.tickets).toBe(0);
    expect(llamadas.filter((l) => l.accion === 'lote')).toHaveLength(0);
    expect(llamadas.at(-1)).toMatchObject({ accion: 'finalizar' });
  });

  it('corta la importacion si el servidor rechaza un lote', async () => {
    const enviar: Transporte = async (cuerpo: any) => {
      if (cuerpo.accion === 'iniciar') return { ok: true, cintaId: 'cinta-1' };
      if (cuerpo.accion === 'lote') return { ok: false, error: 'se cayo la base' };
      return { ok: true };
    };

    await expect(
      importarReporte({ nombre: 'F8010.PEM', contenido: cintaPem(2) }, { enviar })
    ).rejects.toThrow(/se cayo la base/);
  });

  it('rechaza un archivo que no es del controlador fiscal', async () => {
    const { enviar } = transporteFalso();
    await expect(
      importarReporte({ nombre: 'cualquiera.txt', contenido: 'hola' }, { enviar })
    ).rejects.toThrow(/PEM/i);
  });
});

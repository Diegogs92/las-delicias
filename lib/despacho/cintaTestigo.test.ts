import { describe, it, expect } from 'vitest';
import { parsearCintaTestigo, parsearAuditoria } from './cintaTestigo';

const CABECERA = `<?xml version="1.0" encoding="iso-8859-1"?>
<tns:cintaTestigoDigital xmlns:tns="http://ar.gob.afip.controladorfiscal/cinta_testigo_digital"><controladorFiscal><codigoFabricaCF>SE</codigoFabricaCF><codigoMarcaCF>SH</codigoMarcaCF><codigoModeloCF>RA</codigoModeloCF><numeroSerieCF>0000046630</numeroSerieCF><versionEquipo>1.02</versionEquipo></controladorFiscal><cuitEmisor>30715713639</cuitEmisor><numeroPuntoVenta>16</numeroPuntoVenta><fechaDesde>2026-07-01T00:00:00</fechaDesde><fechaHasta>2026-07-31T23:59:59</fechaHasta>`;

const TICKET = `<detalleComprobante><numeroComprobante>379018</numeroComprobante><idImpositivoReceptor>5</idImpositivoReceptor><fechaHoraEmision>2026-07-01T06:59:03</fechaHoraEmision><codigoMoneda>PES</codigoMoneda><cotizacionMoneda>1</cotizacionMoneda><textoLibre1/><textoLibre2/><textoLibre3>    T R A N S P A R E N C I A   F I S C A L     
  IVA contenido:                       $1235,29 
                                         CAJERO1</textoLibre3><importeTotal>13000.00</importeTotal><arrayFormasPago><formaPago><codigoFormaPago>8</codigoFormaPago><textoLibre>EFECTIVO</textoLibre><importePago>13000.00</importePago></formaPago></arrayFormasPago><arrayComprobantesAsociados/><arrayItems><item><unidadesMtx>1</unidadesMtx><codigo>DEPT01</codigo><descripcion>PANADERIA</descripcion><cantidad>1.000000</cantidad><codigoUnidadMedida>0</codigoUnidadMedida><precioUnitario>13000.000000</precioUnitario><codigoCondicionIVA>7</codigoCondicionIVA><porcentajeIVA>10.50</porcentajeIVA><importeIVA>1235.29</importeIVA><importeItem>13000.00</importeItem></item></arrayItems><arrayOtrosTributos/><arraySubtotalesIVA><subtotalIVA><porcentajeIVA>10.50</porcentajeIVA><importe>1235.29</importe></subtotalIVA></arraySubtotalesIVA></detalleComprobante>`;

const ANULADO = `<detalleComprobante><numeroComprobante>379100</numeroComprobante><idImpositivoReceptor>5</idImpositivoReceptor><fechaHoraEmision>2026-07-03T07:50:01</fechaHoraEmision><codigoMoneda>PES</codigoMoneda><cotizacionMoneda>1</cotizacionMoneda><importeTotal>0.00</importeTotal><anulado>S</anulado><arrayFormasPago/><arrayItems/></detalleComprobante>`;

function cinta(detalles: string, tipo = '83') {
  return `${CABECERA}<arrayGruposComprobantesFiscales><grupoComprobantes><codigoTipoComprobante>${tipo}</codigoTipoComprobante><arrayDetallesComprobantes>${detalles}</arrayDetallesComprobantes></grupoComprobantes></arrayGruposComprobantesFiscales><codigoTipoInfRep>909</codigoTipoInfRep></tns:cintaTestigoDigital>`;
}

describe('parsearCintaTestigo', () => {
  it('lee la cabecera del periodo y del equipo', () => {
    const c = parsearCintaTestigo(cinta(TICKET));
    expect(c.cuit).toBe('30715713639');
    expect(c.puntoVenta).toBe(16);
    expect(c.numeroSerie).toBe('0000046630');
    expect(c.fechaDesde).toBe('2026-07-01');
    expect(c.fechaHasta).toBe('2026-07-31');
  });

  it('lee un ticket completo con su item', () => {
    const [t] = parsearCintaTestigo(cinta(TICKET)).tickets;
    expect(t.numero).toBe(379018);
    expect(t.tipoComprobante).toBe(83);
    expect(t.fechaHora).toBe('2026-07-01T06:59:03');
    expect(t.importeTotal).toBe(13000);
    expect(t.anulado).toBe(false);
    expect(t.formaPago).toBe('EFECTIVO');
    expect(t.ivaTotal).toBe(1235.29);
    expect(t.items).toEqual([
      {
        codigo: 'DEPT01',
        descripcion: 'PANADERIA',
        cantidad: 1,
        precioUnitario: 13000,
        porcentajeIva: 10.5,
        importeIva: 1235.29,
        importe: 13000,
      },
    ]);
  });

  // El cajero solo existe como ultima linea del texto de transparencia fiscal.
  // Es el unico dato que permite separar ventas por caja el dia que sumen otra.
  it('saca el cajero de la ultima linea del texto libre', () => {
    expect(parsearCintaTestigo(cinta(TICKET)).tickets[0].cajero).toBe('CAJERO1');
  });

  // Los anulados vienen en $0 y sin items: si se cuentan como venta, el ticket
  // promedio del dia se desploma sin motivo.
  it('marca los anulados y no les inventa items ni pago', () => {
    const t = parsearCintaTestigo(cinta(ANULADO)).tickets[0];
    expect(t.anulado).toBe(true);
    expect(t.importeTotal).toBe(0);
    expect(t.items).toEqual([]);
    expect(t.formaPago).toBeNull();
  });

  it('lee varios tickets del mismo grupo', () => {
    const c = parsearCintaTestigo(cinta(TICKET + ANULADO));
    expect(c.tickets.map((t) => t.numero)).toEqual([379018, 379100]);
  });

  it('devuelve cinta vacia cuando el periodo no tuvo movimientos', () => {
    const vacia = `${CABECERA}<arrayGruposComprobantesFiscales/><codigoTipoInfRep>908</codigoTipoInfRep></tns:cintaTestigoDigital>`;
    expect(parsearCintaTestigo(vacia).tickets).toEqual([]);
  });

  it('rechaza un XML que no es una cinta testigo', () => {
    expect(() => parsearCintaTestigo('<tns:auditoria/>')).toThrow(/cinta testigo/i);
  });
});

const AUDITORIA = `<?xml version="1.0" encoding="iso-8859-1"?>
<tns:auditoria xmlns:tns="http://ar.gob.afip.controladorfiscal/comprobantes_auditoria"><emisor><numeroPuntoVenta>16</numeroPuntoVenta></emisor><arrayComprobantesAuditoria><comprobanteAuditoria><arrayCierresZ><cierreZFecha><fechaHoraEmisionCierreZ>2026-07-01T20:52:31</fechaHoraEmisionCierreZ><cierreZ><numeroZ>690</numeroZ><arrayConjuntosComprobantesFiscales><conjuntoComprobantesFiscales><codigoTipoComprobante>83</codigoTipoComprobante><cantidadComprobantes>676</cantidadComprobantes></conjuntoComprobantesFiscales></arrayConjuntosComprobantesFiscales><cantidadComprobantesFiscales>676</cantidadComprobantesFiscales><totalGravadoComprobantesFiscales>4844422.23</totalGravadoComprobantesFiscales><totalNoGravadoComprobantesFiscales>0.00</totalNoGravadoComprobantesFiscales><totalExentoComprobantesFiscales>0.00</totalExentoComprobantesFiscales><importeTotalComprobantesFiscales>5511777.40</importeTotalComprobantesFiscales><cantidadBloqueos>0</cantidadBloqueos></cierreZ></cierreZFecha></arrayCierresZ></comprobanteAuditoria></arrayComprobantesAuditoria></tns:auditoria>`;

describe('parsearAuditoria', () => {
  it('lee los cierres Z con sus totales', () => {
    const a = parsearAuditoria(AUDITORIA);
    expect(a.puntoVenta).toBe(16);
    expect(a.cierres).toEqual([
      {
        numeroZ: 690,
        fechaHora: '2026-07-01T20:52:31',
        fecha: '2026-07-01',
        cantidadComprobantes: 676,
        totalGravado: 4844422.23,
        totalNoGravado: 0,
        totalExento: 0,
        importeTotal: 5511777.4,
        cantidadBloqueos: 0,
      },
    ]);
  });

  it('rechaza un XML que no es una auditoria', () => {
    expect(() => parsearAuditoria('<tns:cintaTestigoDigital/>')).toThrow(/auditor/i);
  });
});

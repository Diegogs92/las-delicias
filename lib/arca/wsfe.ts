import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { ARCA_AMBIENTES, type ArcaAmbiente, CONCEPTO, DOC_TIPO, IVA_ID } from './tipos';
import { getToken } from './wsaa';
import { httpsPost } from './httpAgent';

const CUIT = process.env.ARCA_CUIT ?? '30715713639';

async function soap(ambiente: ArcaAmbiente, action: string, body: string): Promise<string> {
  const { wsfe } = ARCA_AMBIENTES[ambiente];
  const { token, sign } = await getToken(ambiente);

  const envelope = `<?xml version="1.0" encoding="utf-8"?>\
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">\
<soap:Body>\
<${action} xmlns="http://ar.gov.afip.dif.FEV1/">\
<Auth><Token>${token}</Token><Sign>${sign}</Sign><Cuit>${CUIT}</Cuit></Auth>\
${body}\
</${action}>\
</soap:Body>\
</soap:Envelope>`;

  console.log('[WSFE] Llamando a:', action, wsfe);
  try {
    const result = await httpsPost(
      wsfe,
      envelope,
      {
        'Content-Type': 'text/xml; charset=utf-8',
        'SOAPAction': `http://ar.gov.afip.dif.FEV1/${action}`,
      },
      20000,
    );
    console.log('[WSFE] Respuesta recibida para:', action);
    return result;
  } catch (e: any) {
    throw new Error(`WSFE ${action}: ${e.message}`);
  }
}

export async function ultimoNroAutorizado(ambiente: ArcaAmbiente, ptoVta: number, tipoCbte: number): Promise<number> {
  const xml = await soap(ambiente, 'FECompUltimoAutorizado',
    `<PtoVta>${ptoVta}</PtoVta><CbteTipo>${tipoCbte}</CbteTipo>`);
  const match = xml.match(/<CbteNro>(\d+)<\/CbteNro>/);
  return match ? parseInt(match[1], 10) : 0;
}

export interface CbteAsoc {
  tipo: number;
  ptoVta: number;
  nro: number;
}

export interface SolicitudCAE {
  ambiente: ArcaAmbiente;
  ptoVta: number;
  tipoCbte: number;
  fecha: string;          // YYYY-MM-DD
  importeTotal: number;   // precio final IVA incluido
  importeNeto: number;
  importeIva: number;
  docTipo?: number;
  docNro?: number;
  cbteAsoc?: CbteAsoc;   // para Notas de Crédito
}

export interface ResultadoCAE {
  cae: string;
  caeVto: string;   // YYYYMMDD
  nroCbte: number;
}

export async function solicitarCAE(req: SolicitudCAE): Promise<ResultadoCAE> {
  const nroUltimo = await ultimoNroAutorizado(req.ambiente, req.ptoVta, req.tipoCbte);
  const nroCbte   = nroUltimo + 1;
  const fecha     = req.fecha.replace(/-/g, ''); // YYYYMMDD

  const xml = await soap(req.ambiente, 'FECAESolicitar', `\
<FeCAEReq>\
<FeCabReq>\
<CantReg>1</CantReg>\
<PtoVta>${req.ptoVta}</PtoVta>\
<CbteTipo>${req.tipoCbte}</CbteTipo>\
</FeCabReq>\
<FeDetReq><FECAEDetRequest>\
<Concepto>${CONCEPTO.PRODUCTOS}</Concepto>\
<DocTipo>${req.docTipo ?? DOC_TIPO.CONSUMIDOR_FINAL}</DocTipo>\
<DocNro>${req.docNro ?? 0}</DocNro>\
<CbteDesde>${nroCbte}</CbteDesde>\
<CbteHasta>${nroCbte}</CbteHasta>\
<CbteFch>${fecha}</CbteFch>\
<ImpTotal>${req.importeTotal.toFixed(2)}</ImpTotal>\
<ImpTotConc>0.00</ImpTotConc>\
<ImpNeto>${req.importeNeto.toFixed(2)}</ImpNeto>\
<ImpOpEx>0.00</ImpOpEx>\
<ImpIVA>${req.importeIva.toFixed(2)}</ImpIVA>\
<ImpTrib>0.00</ImpTrib>\
<MonId>PES</MonId>\
<MonCotiz>1</MonCotiz>\
<Iva><AlicIva>\
<Id>${IVA_ID.IVA_10_5}</Id>\
<BaseImp>${req.importeNeto.toFixed(2)}</BaseImp>\
<Importe>${req.importeIva.toFixed(2)}</Importe>\
</AlicIva></Iva>\
${req.cbteAsoc ? `<CbtesAsoc><CbteAsoc>\
<Tipo>${req.cbteAsoc.tipo}</Tipo>\
<PtoVta>${req.cbteAsoc.ptoVta}</PtoVta>\
<Nro>${req.cbteAsoc.nro}</Nro>\
</CbteAsoc></CbtesAsoc>` : ''}\
</FECAEDetRequest></FeDetReq>\
</FeCAEReq>`);

  const resultado = xml.match(/<Resultado>([A-Z])<\/Resultado>/)?.[1];
  const cae       = xml.match(/<CAE>(\w+)<\/CAE>/)?.[1];
  const caeVto    = xml.match(/<CAEFchVto>(\d+)<\/CAEFchVto>/)?.[1];
  const errMsg    = xml.match(/<Msg>([\s\S]*?)<\/Msg>/)?.[1];

  if (resultado !== 'A' || !cae) {
    throw new Error(`ARCA rechazó la factura: ${errMsg ?? 'error desconocido'}`);
  }

  return { cae, caeVto: caeVto!, nroCbte };
}

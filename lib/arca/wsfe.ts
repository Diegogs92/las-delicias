import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { ARCA_AMBIENTES, type ArcaAmbiente, CONCEPTO, DOC_TIPO, IVA_ID } from './tipos';
import { getToken } from './wsaa';
import { arcaDispatcher } from './httpAgent';

const CUIT = process.env.ARCA_CUIT!;

async function soap(ambiente: ArcaAmbiente, action: string, body: string): Promise<string> {
  const { wsfe } = ARCA_AMBIENTES[ambiente];
  const { token, sign } = await getToken(ambiente);

  const envelope = `<?xml version="1.0" encoding="utf-8"?>\
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/">\
<soap:Body>\
<ar:${action}>\
<ar:Auth><ar:Token>${token}</ar:Token><ar:Sign>${sign}</ar:Sign><ar:Cuit>${CUIT}</ar:Cuit></ar:Auth>\
${body}\
</ar:${action}>\
</soap:Body>\
</soap:Envelope>`;

  const res = await fetch(wsfe, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'SOAPAction': `http://ar.gov.afip.dif.FEV1/${action}`,
    },
    body: envelope,
    signal: AbortSignal.timeout(20000),
    // @ts-expect-error - dispatcher es de undici
    dispatcher: arcaDispatcher,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const fault = body.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i)?.[1]?.trim() ?? `HTTP ${res.status}`;
    throw new Error(`WSFEv1: ${fault}`);
  }
  return res.text();
}

export async function ultimoNroAutorizado(ambiente: ArcaAmbiente, ptoVta: number, tipoCbte: number): Promise<number> {
  const xml = await soap(ambiente, 'FECompUltimoAutorizado',
    `<ar:PtoVta>${ptoVta}</ar:PtoVta><ar:CbteTipo>${tipoCbte}</ar:CbteTipo>`);
  const match = xml.match(/<CbteNro>(\d+)<\/CbteNro>/);
  return match ? parseInt(match[1], 10) : 0;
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
<ar:FeCAEReq>\
<ar:FeCabReq>\
<ar:CantReg>1</ar:CantReg>\
<ar:PtoVta>${req.ptoVta}</ar:PtoVta>\
<ar:CbteTipo>${req.tipoCbte}</ar:CbteTipo>\
</ar:FeCabReq>\
<ar:FeDetReq><ar:FECAEDetRequest>\
<ar:Concepto>${CONCEPTO.PRODUCTOS}</ar:Concepto>\
<ar:DocTipo>${req.docTipo ?? DOC_TIPO.CONSUMIDOR_FINAL}</ar:DocTipo>\
<ar:DocNro>${req.docNro ?? 0}</ar:DocNro>\
<ar:CbteDesde>${nroCbte}</ar:CbteDesde>\
<ar:CbteHasta>${nroCbte}</ar:CbteHasta>\
<ar:CbteFch>${fecha}</ar:CbteFch>\
<ar:ImpTotal>${req.importeTotal.toFixed(2)}</ar:ImpTotal>\
<ar:ImpTotConc>0.00</ar:ImpTotConc>\
<ar:ImpNeto>${req.importeNeto.toFixed(2)}</ar:ImpNeto>\
<ar:ImpOpEx>0.00</ar:ImpOpEx>\
<ar:ImpIVA>${req.importeIva.toFixed(2)}</ar:ImpIVA>\
<ar:ImpTrib>0.00</ar:ImpTrib>\
<ar:MonId>PES</ar:MonId>\
<ar:MonCotiz>1</ar:MonCotiz>\
<ar:Iva><ar:AlicIva>\
<ar:Id>${IVA_ID.IVA_21}</ar:Id>\
<ar:BaseImp>${req.importeNeto.toFixed(2)}</ar:BaseImp>\
<ar:Importe>${req.importeIva.toFixed(2)}</ar:Importe>\
</ar:AlicIva></ar:Iva>\
</ar:FECAEDetRequest></ar:FeDetReq>\
</ar:FeCAEReq>`);

  const resultado = xml.match(/<Resultado>([A-Z])<\/Resultado>/)?.[1];
  const cae       = xml.match(/<CAE>(\w+)<\/CAE>/)?.[1];
  const caeVto    = xml.match(/<CAEFchVto>(\d+)<\/CAEFchVto>/)?.[1];
  const errMsg    = xml.match(/<Msg>([\s\S]*?)<\/Msg>/)?.[1];

  if (resultado !== 'A' || !cae) {
    throw new Error(`ARCA rechazó la factura: ${errMsg ?? 'error desconocido'}`);
  }

  return { cae, caeVto: caeVto!, nroCbte };
}

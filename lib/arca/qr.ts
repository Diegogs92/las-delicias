// QR fiscal según RG ARCA 4291/2018
export interface DatosQR {
  ver: number;
  fecha: string;   // YYYY-MM-DD
  cuit: number;
  ptoVta: number;
  tipoCmp: number;
  nroCmp: number;
  importe: number;
  moneda: string;
  ctz: number;
  tipoDocRec: number;
  nroDocRec: number;
  tipoCodAut: string; // 'E' = CAE
  codAut: number;
}

export function buildQrUrl(datos: DatosQR): string {
  const json = JSON.stringify(datos);
  const b64  = Buffer.from(json).toString('base64');
  return `https://www.afip.gob.ar/fe/qr/?p=${encodeURIComponent(b64)}`;
}

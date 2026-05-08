export const ARCA_AMBIENTES = {
  homo: {
    wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
    service: 'wsfe',
  },
  prod: {
    wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
    service: 'wsfe',
  },
} as const;

export type ArcaAmbiente = keyof typeof ARCA_AMBIENTES;

export const CBTE_TIPO = {
  FACTURA_A:       1,
  FACTURA_B:       6,
  NOTA_CREDITO_B:  8,
} as const;

export const DOC_TIPO = {
  CUIT: 80,
  DNI: 96,
  CONSUMIDOR_FINAL: 99,
} as const;

export const CONCEPTO = {
  PRODUCTOS: 1,
  SERVICIOS: 2,
  PRODUCTOS_Y_SERVICIOS: 3,
} as const;

// IDs de alícuotas según tabla ARCA
export const IVA_ID = {
  EXENTO: 3,
  IVA_10_5: 4,
  IVA_21: 5,
  IVA_27: 6,
} as const;

import { describe, it, expect } from 'vitest';
import { extraerXmlDesdeCms } from './cms';

// Construye un CMS/PKCS#7 SignedData minimo pero con la MISMA forma que emite
// el controlador fiscal: longitudes indefinidas y el contenido partido en
// varios OCTET STRING de 1024 bytes. Sin esto los tests pasarian con un DER
// prolijo que la registradora nunca genera.
function ber(hex: string): number[] {
  return hex.match(/../g)!.map((b) => parseInt(b, 16));
}

const OID_SIGNED_DATA = ber('06092A864886F70D010702');
const OID_DATA = ber('06092A864886F70D010701');
const INDEF = [0x80];
const FIN = [0x00, 0x00];

function octetString(bytes: number[]): number[] {
  if (bytes.length < 128) return [0x04, bytes.length, ...bytes];
  return [0x04, 0x82, (bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function armarCms(contenido: string, tamChunk = 1024): string {
  const bytes = [...contenido].map((c) => c.charCodeAt(0));
  const chunks: number[] = [];
  for (let i = 0; i < bytes.length; i += tamChunk) {
    chunks.push(...octetString(bytes.slice(i, i + tamChunk)));
  }
  const eContent = [0xa0, ...INDEF, ...chunks, ...FIN];
  const encapContentInfo = [0x30, ...INDEF, ...OID_DATA, ...eContent, ...FIN];
  const signedData = [0x30, ...INDEF, 0x02, 0x01, 0x01, 0x31, 0x00, ...encapContentInfo, ...FIN];
  const contentInfo = [
    0x30, ...INDEF, ...OID_SIGNED_DATA, 0xa0, ...INDEF, ...signedData, ...FIN, ...FIN,
  ];
  const b64 = btoa(String.fromCharCode(...contentInfo));
  const lineas = b64.match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN CMS-----\n${lineas}\n-----END CMS-----\n`;
}

describe('extraerXmlDesdeCms', () => {
  it('extrae el contenido de un CMS de una sola porcion', () => {
    const xml = '<?xml version="1.0"?><a>hola</a>';
    expect(extraerXmlDesdeCms(armarCms(xml))).toBe(xml);
  });

  // El caso que importa: la registradora parte el XML en OCTET STRING de 1 KB.
  // Un decodificador ingenuo devuelve el primer chunk y se come el resto, o
  // deja los headers DER (\x04\x82\x04\x00) incrustados en medio del XML.
  it('reensambla el contenido partido en varios OCTET STRING', () => {
    const xml = `<raiz>${'x'.repeat(5000)}</raiz>`;
    expect(extraerXmlDesdeCms(armarCms(xml))).toBe(xml);
  });

  it('respeta los bytes altos como latin-1 y no como utf-8', () => {
    const xml = '<a>PANIFICACION AÑEJA</a>';
    expect(extraerXmlDesdeCms(armarCms(xml))).toBe(xml);
  });

  it('tolera espacios y saltos alrededor del bloque PEM', () => {
    const xml = '<a>1</a>';
    expect(extraerXmlDesdeCms(`\n\n  ${armarCms(xml)}  \n`)).toBe(xml);
  });

  it('rechaza un archivo que no es PEM', () => {
    expect(() => extraerXmlDesdeCms('cualquier cosa')).toThrow(/PEM/i);
  });

  it('rechaza un PEM sin contenido embebido', () => {
    const vacio = btoa(String.fromCharCode(0x30, 0x03, 0x02, 0x01, 0x01));
    expect(() => extraerXmlDesdeCms(`-----BEGIN CMS-----\n${vacio}\n-----END CMS-----`)).toThrow(
      /contenido/i
    );
  });
});

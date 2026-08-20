/**
 * Lector de los archivos .PEM que emite el controlador fiscal (SAM4S NR-330F).
 *
 * Cada archivo es un CMS/PKCS#7 SignedData firmado por AFIP, en base64 entre
 * cabeceras -----BEGIN CMS-----. Adentro viaja el XML del reporte (Cinta
 * Testigo Digital o Auditoria) en iso-8859-1.
 *
 * Dos detalles del formato real que obligan a parsear BER a mano en vez de
 * buscar el "<?xml" y cortar:
 *
 *  1. Las longitudes son INDEFINIDAS (0x80 ... 0x00 0x00), no DER definido.
 *  2. El XML viene partido en OCTET STRING de 1 KB. Entre porcion y porcion
 *     hay 4 bytes de header (04 82 04 00) que, si no se sacan, quedan
 *     incrustados en el medio del XML y lo rompen.
 *
 * No validamos la firma: para eso ya esta AFIP y el equipo. Acá solo leemos.
 */

const OID_DATA = '2a864886f70d010701';

interface Tlv {
  tag: number;
  constructed: boolean;
  inicio: number;   // primer byte del contenido
  fin: number;      // primer byte despues del contenido
  siguiente: number; // primer byte del TLV que sigue
}

/**
 * Recorre los hijos de un contenido de longitud indefinida hasta el
 * end-of-contents (00 00) que le corresponde y devuelve su posicion.
 *
 * Es imprescindible calcularlo: si se asume que un contenido indefinido llega
 * hasta el final del archivo, el lector se sigue de largo y termina levantando
 * tambien los OCTET STRING de los certificados y de la firma, que no son parte
 * del reporte.
 */
function buscarFinIndefinido(bytes: Uint8Array, desde: number): number {
  let pos = desde;
  while (pos < bytes.length) {
    if (bytes[pos] === 0x00 && bytes[pos + 1] === 0x00) return pos;
    const hijo = leerTlv(bytes, pos);
    if (!hijo || hijo.siguiente <= pos) return pos;
    pos = hijo.siguiente;
  }
  return bytes.length;
}

function leerTlv(bytes: Uint8Array, pos: number): Tlv | null {
  if (pos + 1 >= bytes.length) return null;
  const tag = bytes[pos];
  if (tag === 0x00) return null; // marca de fin de un contenido indefinido

  let p = pos + 1;
  const primeraLong = bytes[p++];

  if (primeraLong === 0x80) {
    const inicio = p;
    const fin = buscarFinIndefinido(bytes, inicio);
    return { tag, constructed: (tag & 0x20) !== 0, inicio, fin, siguiente: fin + 2 };
  }

  let largo: number;
  if (primeraLong & 0x80) {
    const octetos = primeraLong & 0x7f;
    largo = 0;
    for (let i = 0; i < octetos; i++) largo = largo * 256 + bytes[p++];
  } else {
    largo = primeraLong;
  }

  const inicio = p;
  const fin = Math.min(inicio + largo, bytes.length);
  return { tag, constructed: (tag & 0x20) !== 0, inicio, fin, siguiente: fin };
}

function hex(bytes: Uint8Array, desde: number, hasta: number): string {
  let s = '';
  for (let i = desde; i < hasta; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

/** Concatena todos los OCTET STRING primitivos que cuelgan de un nodo. */
function juntarOctetos(bytes: Uint8Array, desde: number, hasta: number, salida: number[][]): void {
  let pos = desde;
  while (pos < hasta) {
    const tlv = leerTlv(bytes, pos);
    if (!tlv || tlv.siguiente <= pos) {
      pos += 2; // end-of-contents
      continue;
    }
    if (tlv.tag === 0x04 && !tlv.constructed) {
      salida.push([tlv.inicio, Math.min(tlv.fin, hasta)]);
    } else if (tlv.constructed) {
      juntarOctetos(bytes, tlv.inicio, Math.min(tlv.fin, hasta), salida);
    }
    pos = tlv.siguiente;
  }
}

/** Busca el encapContentInfo (OID id-data) y devuelve el rango de su contenido. */
function buscarContenido(bytes: Uint8Array, desde: number, hasta: number): [number, number] | null {
  let pos = desde;
  while (pos < hasta) {
    const tlv = leerTlv(bytes, pos);
    if (!tlv || tlv.siguiente <= pos) {
      pos += 2;
      continue;
    }

    if (tlv.tag === 0x06 && hex(bytes, tlv.inicio, tlv.fin) === OID_DATA) {
      const eContent = leerTlv(bytes, tlv.siguiente);
      // [0] EXPLICIT: solo nos sirve si realmente trae algo adentro.
      if (eContent && eContent.tag === 0xa0 && eContent.fin > eContent.inicio) {
        return [eContent.inicio, eContent.fin];
      }
    }

    if (tlv.constructed) {
      const encontrado = buscarContenido(bytes, tlv.inicio, Math.min(tlv.fin, hasta));
      if (encontrado) return encontrado;
    }

    pos = tlv.siguiente;
  }
  return null;
}

function base64ABytes(b64: string): Uint8Array {
  const binario = atob(b64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

// El XML declara iso-8859-1: cada byte es un caracter. Pasarlo por TextDecoder
// utf-8 convertiria las eñes y acentos en U+FFFD.
function bytesALatin1(bytes: Uint8Array, rangos: number[][]): string {
  const partes: string[] = [];
  for (const [desde, hasta] of rangos) {
    let s = '';
    // De a pedazos: String.fromCharCode(...) con 28 MB de golpe revienta la pila.
    for (let i = desde; i < hasta; i += 8192) {
      s += String.fromCharCode(...bytes.subarray(i, Math.min(i + 8192, hasta)));
    }
    partes.push(s);
  }
  return partes.join('');
}

/** Devuelve el XML embebido en un archivo .PEM del controlador fiscal. */
export function extraerXmlDesdeCms(pem: string): string {
  const bloque = pem.match(/-----BEGIN [^-]+-----([\s\S]*?)-----END [^-]+-----/);
  if (!bloque) {
    throw new Error('El archivo no tiene un bloque PEM valido (falta -----BEGIN-----).');
  }

  const bytes = base64ABytes(bloque[1].replace(/\s+/g, ''));
  const contenido = buscarContenido(bytes, 0, bytes.length);
  if (!contenido) {
    throw new Error('El PEM no trae contenido embebido: no se encontro el reporte del controlador.');
  }

  const rangos: number[][] = [];
  juntarOctetos(bytes, contenido[0], contenido[1], rangos);
  if (rangos.length === 0) {
    throw new Error('El PEM no trae contenido embebido: el reporte vino vacio.');
  }

  return bytesALatin1(bytes, rangos);
}

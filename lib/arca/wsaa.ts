import forge from 'node-forge';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { ARCA_AMBIENTES, type ArcaAmbiente } from './tipos';
import { arcaDispatcher } from './httpAgent';

function buildLoginTicketRequest(service: string): string {
  const now = new Date();
  const expire = new Date(now.getTime() + 12 * 60 * 60 * 1000);
  const fmt = (d: Date) => {
    const ar = new Date(d.getTime() - 3 * 60 * 60 * 1000);
    return ar.toISOString().replace(/\.\d{3}Z$/, '-03:00');
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\
<loginTicketRequest version="1.0">\
<header>\
<uniqueId>${Math.floor(now.getTime() / 1000)}</uniqueId>\
<generationTime>${fmt(now)}</generationTime>\
<expirationTime>${fmt(expire)}</expirationTime>\
</header>\
<service>${service}</service>\
</loginTicketRequest>`;
}

function signCms(xml: string, certPem: string, privateKeyPem: string): string {
  const cert = forge.pki.certificateFromPem(certPem);
  const key  = forge.pki.privateKeyFromPem(privateKeyPem);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(xml, 'utf8');
  p7.addCertificate(cert);
  p7.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date().toISOString() },
    ],
  });
  p7.sign();

  const der = forge.asn1.toDer(p7.toAsn1()).getBytes();
  return Buffer.from(der, 'binary').toString('base64');
}

async function callWsaa(wsaaUrl: string, cms: string): Promise<{ token: string; sign: string; expiration: Date }> {
  const soap = `<?xml version="1.0" encoding="utf-8"?>\
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">\
<soap:Body>\
<loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov">\
<in0>${cms}</in0>\
</loginCms>\
</soap:Body>\
</soap:Envelope>`;

  const res = await fetch(wsaaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': '' },
    body: soap,
    signal: AbortSignal.timeout(15000),
    // @ts-expect-error - dispatcher es de undici
    dispatcher: arcaDispatcher,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '(sin cuerpo)');
    const faultString = body.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i)?.[1]?.trim()
      ?? body.match(/<faultcode[^>]*>([\s\S]*?)<\/faultcode>/i)?.[1]?.trim()
      ?? body.slice(0, 1200);
    throw new Error(`WSAA HTTP ${res.status}: ${faultString}`);
  }
  const raw = await res.text();

  // El contenido del loginTicketResponse viene HTML-encoded dentro del SOAP envelope
  const decodeEntities = (s: string) =>
    s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const text = decodeEntities(raw);

  // Verificar SOAP fault con HTTP 200
  const faultIn200 = text.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i)?.[1]?.trim();
  if (faultIn200) throw new Error(`WSAA Fault: ${faultIn200}`);

  const token      = text.match(/<token>([\s\S]*?)<\/token>/)?.[1]?.trim();
  const sign       = text.match(/<sign>([\s\S]*?)<\/sign>/)?.[1]?.trim();
  const expRaw     = text.match(/<expirationTime>([\s\S]*?)<\/expirationTime>/)?.[1]?.trim();

  if (!token || !sign) throw new Error(`WSAA: respuesta sin token/sign:\n${text.slice(0, 500)}`);

  return {
    token,
    sign,
    expiration: expRaw ? new Date(expRaw) : new Date(Date.now() + 12 * 60 * 60 * 1000),
  };
}

export async function getToken(ambiente: ArcaAmbiente): Promise<{ token: string; sign: string }> {
  const { wsaa, service } = ARCA_AMBIENTES[ambiente];
  const db = getSupabaseAdmin();

  // Usar token cacheado si vence en más de 10 minutos
  const { data: cached } = await (db as any)
    .from('arca_token_cache')
    .select('token, sign')
    .eq('servicio', service)
    .eq('ambiente', ambiente)
    .gt('expiration_time', new Date(Date.now() + 10 * 60 * 1000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (cached) return { token: cached.token, sign: cached.sign };

  const certPem = process.env.ARCA_CERTIFICATE?.replace(/\\n/g, '\n');
  const keyPem  = process.env.ARCA_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!certPem || !keyPem) throw new Error('Faltan ARCA_CERTIFICATE y/o ARCA_PRIVATE_KEY en las variables de entorno.');

  const xml = buildLoginTicketRequest(service);
  const cms = signCms(xml, certPem, keyPem);
  const { token, sign, expiration } = await callWsaa(wsaa, cms);

  await (db as any).from('arca_token_cache').insert({
    servicio: service,
    ambiente,
    token,
    sign,
    expiration_time: expiration.toISOString(),
  });

  return { token, sign };
}

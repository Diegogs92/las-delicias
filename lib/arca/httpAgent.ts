import https from 'node:https';

// Los servidores AFIP/ARCA usan claves DH menores a 2048 bits, rechazadas por
// OpenSSL moderno con "dh key too small". Bajamos SECLEVEL solo para estas conexiones.
export const arcaAgent = new https.Agent({
  ciphers: 'DEFAULT@SECLEVEL=0',
  keepAlive: false,
});

export function httpsPost(url: string, body: string, headers: Record<string, string>, timeoutMs = 20000): Promise<string> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
        agent: arcaAgent,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8');
          if ((res.statusCode ?? 200) >= 400) {
            const fault = text.match(/<faultstring[^>]*>([\s\S]*?)<\/faultstring>/i)?.[1]?.trim()
              ?? text.match(/<detail[^>]*>([\s\S]*?)<\/detail>/i)?.[1]?.trim()
              ?? text.slice(0, 1200);
            reject(new Error(`HTTP ${res.statusCode}: ${fault}`));
          } else {
            resolve(text);
          }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('ARCA timeout')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

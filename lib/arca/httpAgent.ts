import { Agent } from 'undici';

// Los servidores AFIP/ARCA usan claves Diffie-Hellman menores a 2048 bits, lo que
// OpenSSL moderno rechaza por defecto con "dh key too small". Bajamos el nivel
// de seguridad para esta conexion especifica (no afecta el resto del sistema).
export const arcaDispatcher = new Agent({
  connect: {
    ciphers: 'DEFAULT@SECLEVEL=0',
  },
});

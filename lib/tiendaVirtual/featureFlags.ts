/**
 * Interruptor de la sección Sanguchitos de la tienda virtual. Está apagado por
 * defecto: se prende con NEXT_PUBLIC_TIENDA_SANGUCHITOS=true (por ejemplo en
 * .env.local para trabajarla en local). Apagado, no se muestra el acceso, la
 * ruta responde 404 y la API no acepta pedidos de este tipo.
 */
export const sanguchitosHabilitado = (valor: string | undefined): boolean => valor === 'true' || valor === '1';

// Next reemplaza `process.env.NEXT_PUBLIC_*` solo cuando se lee con el nombre
// completo, por eso no se pasa `process.env` entero.
export const SANGUCHITOS_HABILITADO = sanguchitosHabilitado(process.env.NEXT_PUBLIC_TIENDA_SANGUCHITOS);

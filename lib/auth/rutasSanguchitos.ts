/**
 * Rutas del rol Sanguchitos: la sección Sanguchitos y sus subsecciones
 * (las mismas pestañas de app/pedidos/components/PedidosSubnav.tsx).
 */
export const RUTAS_SANGUCHITOS = ['/pedidos', '/cocina', '/pedidos-en-espera', '/produccion'] as const;

export function rutaPermitidaSanguchitos(pathname: string): boolean {
  // El panel también se sirve bajo `/admin/...` (ver next.config.js).
  const ruta = pathname.startsWith('/admin/') ? pathname.slice('/admin'.length) : pathname;
  return RUTAS_SANGUCHITOS.some((base) => ruta === base || ruta.startsWith(`${base}/`));
}

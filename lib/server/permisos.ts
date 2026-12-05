import type { UserRole } from '@/lib/auth/roles';

// Roles por accion de las rutas protegidas. Salen de quien usa cada pantalla
// hoy (ver el reporte del cambio de sesion en servidor); si una pantalla se abre
// a otro rol, hay que sumarlo aca.

/**
 * Listado de pedidos de la tienda: cualquier usuario con sesion.
 * - widget flotante (todo rol salvo empleado), dashboard (admin/developer),
 *   /tienda-virtual-config (admin/developer/tienda_virtual) y la pestaña de
 *   cobros de Sanguchitos en /pedidos (empleado, tienda_virtual, admin...).
 */
export const ROLES_VER_PEDIDOS_TIENDA: readonly UserRole[] = [];

/** Confirmar / rechazar: la audiencia del widget flotante y del panel de la tienda. */
export const ROLES_GESTIONAR_PEDIDOS_TIENDA: readonly UserRole[] = [
  'admin',
  'developer',
  'tienda_virtual',
  'estudio',
  'stock',
];

/** Pantalla /tienda-virtual-config: comprobantes, borrar una venta, fotos, promos, configuracion. */
export const ROLES_ADMIN_TIENDA: readonly UserRole[] = ['admin', 'developer', 'tienda_virtual'];

/** Borrar todo el historial de pedidos. */
export const ROLES_BORRAR_HISTORIAL_TIENDA: readonly UserRole[] = ['admin', 'developer'];

/** Resumen global de /contabilidad. */
export const ROLES_CONTABILIDAD: readonly UserRole[] = ['admin', 'developer', 'estudio'];

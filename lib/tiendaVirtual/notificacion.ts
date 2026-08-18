'use client';

import { formatCurrency } from '@/lib/format';

/**
 * Notificacion de escritorio (la burbuja de Windows) cuando entra un pedido.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LIMITE QUE CONVIENE TENER PRESENTE
 *
 * Esto es la Notification API, no Web Push: avisa mientras la pestana del
 * panel siga abierta, aunque este minimizada o en segundo plano. Con Chrome
 * cerrado no llega nada. Alcanza porque el panel ya tiene que quedar abierto
 * para que se impriman los tickets automaticos.
 *
 * Espeja a `ringtone.ts` a proposito: mismo problema (el navegador exige un
 * gesto del usuario antes de dejarte hacer ruido o mostrar burbujas), misma
 * forma de resolverlo.
 * ─────────────────────────────────────────────────────────────────────────
 */

type PedidoNotificable = {
  id: string;
  clienteNombre?: string | null;
  total?: number | null;
};

const soportado = () => typeof window !== 'undefined' && 'Notification' in window;

/**
 * Pide el permiso en la primera interaccion del usuario.
 *
 * Chrome descarta (o degrada a un cartelito silencioso) los pedidos de permiso
 * que no vienen de un gesto, asi que pedirlo al montar el componente se
 * perderia. Mismo enganche que el desbloqueo del ringtone.
 *
 * Devuelve la funcion de limpieza para el `useEffect` que lo llame.
 */
export function registrarPermisoNotificaciones(): () => void {
  if (!soportado()) return () => {};
  // 'denied' no se puede revertir por codigo: lo tiene que reactivar el usuario
  // desde el candado de la barra de direcciones. Insistir solo molesta.
  if (Notification.permission !== 'default') return () => {};

  const pedir = () => {
    void Notification.requestPermission().catch(() => {});
    quitar();
  };

  const quitar = () => {
    window.removeEventListener('pointerdown', pedir);
    window.removeEventListener('keydown', pedir);
  };

  window.addEventListener('pointerdown', pedir);
  window.addEventListener('keydown', pedir);
  return quitar;
}

/**
 * Muestra la burbuja. Si no hay permiso no hace nada y no rompe: el pedido
 * igual entro, el widget igual se pone en rojo y el ringtone igual suena.
 */
export function notificarPedidosNuevos(pedidos: PedidoNotificable[]): void {
  if (!soportado() || Notification.permission !== 'granted') return;
  if (pedidos.length === 0) return;

  const varios = pedidos.length > 1;
  const cuerpo = varios
    ? `${pedidos.length} pedidos esperando confirmacion.`
    : [pedidos[0].clienteNombre?.trim(), formatCurrency(pedidos[0].total ?? 0)]
        .filter(Boolean)
        .join(' · ');

  try {
    const notificacion = new Notification(
      varios ? 'Pedidos nuevos · Tienda virtual' : 'Pedido nuevo · Tienda virtual',
      {
        body: cuerpo,
        // El tag colapsa avisos del mismo pedido: si el poll y el evento
        // realtime llegan juntos, Windows muestra una sola burbuja.
        tag: varios ? 'tienda-virtual-pedidos' : `tienda-virtual-pedido-${pedidos[0].id}`,
        // En un local con movimiento, una burbuja que se va sola a los 5
        // segundos no la ve nadie. Queda hasta que alguien la cierre.
        requireInteraction: true,
      }
    );

    notificacion.onclick = () => {
      window.focus();
      notificacion.close();
    };
  } catch {
    // Algunas versiones de Chrome tiran si el sitio no esta en HTTPS o si el
    // usuario revoco el permiso entre el chequeo y el constructor. No vale la
    // pena propagarlo: es un aviso, no el pedido.
  }
}

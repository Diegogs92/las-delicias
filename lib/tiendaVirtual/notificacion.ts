'use client';

import { formatCurrency } from '@/lib/format';

/**
 * Notificacion de escritorio (la burbuja de Windows) cuando entra un pedido.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LIMITE QUE CONVIENE TENER PRESENTE
 *
 * Esto es la Notification API, no Web Push: avisa mientras la app siga
 * abierta, aunque este minimizada o en segundo plano. Con la app cerrada no
 * llega nada. Alcanza porque el panel ya tiene que quedar abierto para que se
 * impriman los tickets automaticos.
 *
 * NINGUNA API del navegador trae la ventana al frente sola. La unica excepcion
 * es `client.focus()` adentro del `notificationclick` de un service worker:
 * un click en la burbuja y la app instalada salta adelante de todo. Por eso el
 * aviso se muestra con `registration.showNotification()` y no con
 * `new Notification()`, que en una app instalada abre la burbuja pero despues
 * no puede levantar la ventana.
 *
 * `new Notification()` queda igual como respaldo, para el navegador comun o
 * si el service worker no llego a activarse.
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

type Aviso = {
  titulo: string;
  cuerpo: string;
  tag: string;
};

const SW_URL = '/sw.js';

// Ruta que abre el service worker si no quedo ninguna ventana viva. Es `/admin`
// y no `/` porque `/` redirige a `/tienda`, la tienda publica: un click en la
// burbuja de un pedido abriria la pantalla del cliente en vez del panel.
const INICIO_PANEL = '/admin';

const soportado = () => typeof window !== 'undefined' && 'Notification' in window;

/**
 * Promesa unica a nivel modulo del service worker ya ACTIVO.
 *
 * `register()` resuelve antes de que el worker este activo, y
 * `showNotification()` sobre un registro sin worker activo tira. Por eso se
 * encadena con `navigator.serviceWorker.ready`, que espera la activacion.
 */
let swListo: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * Registra el service worker que levanta la ventana al tocar la burbuja.
 *
 * Es idempotente: llamarlo en cada navegacion no reinstala nada.
 */
export function registrarServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (swListo) return;

  swListo = navigator.serviceWorker
    .register(SW_URL, { scope: '/' })
    .then(() => navigator.serviceWorker.ready)
    // Si falla (http sin localhost, el usuario bloqueo el worker, etc.) no se
    // propaga: el aviso cae al respaldo de pagina y el pedido igual entro.
    .catch(() => null);
}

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
 * Arma el texto de la burbuja. Separado del envio porque es la unica parte con
 * decisiones propias, y asi se puede probar sin navegador.
 */
export function componerAviso(pedidos: PedidoNotificable[]): Aviso | null {
  if (pedidos.length === 0) return null;

  const varios = pedidos.length > 1;

  return {
    titulo: varios ? 'Pedidos nuevos · Tienda virtual' : 'Pedido nuevo · Tienda virtual',
    cuerpo: varios
      ? `${pedidos.length} pedidos esperando confirmacion.`
      : [pedidos[0].clienteNombre?.trim(), formatCurrency(pedidos[0].total ?? 0)]
          .filter(Boolean)
          .join(' · '),
    // El tag colapsa avisos del mismo pedido: si el poll y el evento realtime
    // llegan juntos, Windows muestra una sola burbuja.
    tag: varios ? 'tienda-virtual-pedidos' : `tienda-virtual-pedido-${pedidos[0].id}`,
  };
}

/**
 * Muestra la burbuja. Si no hay permiso no hace nada y no rompe: el pedido
 * igual entro, el widget igual se pone en rojo y el ringtone igual suena.
 */
export function notificarPedidosNuevos(pedidos: PedidoNotificable[]): void {
  if (!soportado() || Notification.permission !== 'granted') return;

  const aviso = componerAviso(pedidos);
  if (!aviso) return;

  // Sin `await`: el llamador esta adentro del refresco de pedidos y no tiene
  // que esperar a una burbuja para seguir.
  void mostrar(aviso);
}

async function mostrar(aviso: Aviso): Promise<void> {
  const opciones: NotificationOptions = {
    body: aviso.cuerpo,
    tag: aviso.tag,
    // En un local con movimiento, una burbuja que se va sola a los 5 segundos
    // no la ve nadie. Queda hasta que alguien la cierre.
    requireInteraction: true,
    // Lo lee el `notificationclick` del service worker para saber que abrir si
    // no quedo ninguna ventana viva.
    data: { url: INICIO_PANEL },
  };

  try {
    const registro = swListo ? await swListo : null;
    if (registro) {
      await registro.showNotification(aviso.titulo, opciones);
      return;
    }
  } catch {
    // Cae al respaldo de abajo.
  }

  try {
    const notificacion = new Notification(aviso.titulo, opciones);
    // Respaldo pobre a proposito: en el navegador comun `window.focus()` como
    // mucho marca la pestana; en una app instalada no hace nada. El camino
    // bueno es el del service worker.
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

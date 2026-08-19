/* eslint-disable no-undef */
/**
 * Service worker del panel.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUE HACE Y QUE NO
 *
 * Hace UNA sola cosa: cuando alguien toca la burbuja de un pedido nuevo,
 * trae la ventana de la app al frente de la pantalla.
 *
 * `client.focus()` adentro de `notificationclick` es el UNICO lugar donde el
 * navegador deja levantar una ventana al frente. Desde la pagina,
 * `window.focus()` no alcanza: en una app instalada en Windows normalmente no
 * hace nada. Por eso el aviso se muestra desde aca y no con `new Notification`.
 *
 * NO cachea nada. Un service worker que intercepta `fetch` sin entender el
 * ruteo de Next sirve HTML viejo con chunks que ya no existen, y la app queda
 * en pantalla blanca hasta que alguien la desregistre a mano. Este archivo no
 * escucha `fetch` a proposito.
 * ─────────────────────────────────────────────────────────────────────────
 */

// Ruta a la que se abre la app si no quedo ninguna ventana viva.
const INICIO_PANEL = '/admin';

// Rutas publicas: la tienda del cliente y el fichaje de empleados. Si hay
// varias ventanas abiertas, el aviso de un pedido tiene que levantar la del
// panel, no la de la tienda.
const RUTAS_PUBLICAS = ['/tienda', '/tienda-virtual', '/fichar'];

const esPublica = (url) => {
  try {
    const { pathname } = new URL(url);
    return RUTAS_PUBLICAS.some((ruta) => pathname === ruta || pathname.startsWith(`${ruta}/`));
  } catch {
    return false;
  }
};

// Sin `skipWaiting` una version nueva se queda esperando a que se cierren
// TODAS las ventanas. En un local donde el panel nunca se cierra, eso es
// nunca: el arreglo quedaria instalado y sin usar por semanas.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Toma el control de las pestanas que ya estaban abiertas cuando se
  // registro, sin esperar a que recarguen.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const destino = (event.notification.data && event.notification.data.url) || INICIO_PANEL;

  event.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({
        type: 'window',
        // Sin esto no aparecen las ventanas que todavia no controla este
        // worker, que es justo el caso del primer arranque tras registrarlo.
        includeUncontrolled: true,
      });

      const panel = ventanas.find((v) => !esPublica(v.url)) || ventanas[0];

      if (panel) {
        // `focus()` puede rechazar si el sistema le niega el foco a Chrome.
        // No es motivo para abrir una ventana de mas: el aviso ya cumplio.
        await panel.focus().catch(() => {});
        return;
      }

      await self.clients.openWindow(destino).catch(() => {});
    })()
  );
});

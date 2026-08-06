'use client';

/**
 * Sonido de pedido nuevo de la tienda virtual.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE ESTE MODULO EXISTE
 *
 * Antes habia dos sonidos para el mismo evento: el widget flotante sintetizaba
 * unos beeps con Web Audio y la pantalla del panel reproducia este WAV. Como
 * el widget esta montado en toda la app, estando en el panel sonaban los dos y
 * en cualquier otra pantalla sonaba solo el sintetizado. Cambiar el archivo no
 * hacia nada: el que sonaba casi siempre no era un archivo.
 *
 * Ahora hay una sola fuente. Cambiar el ringtone es reemplazar el WAV.
 * ─────────────────────────────────────────────────────────────────────────
 */

const RINGTONE_SRC = '/ringtone-tienda.wav';

/**
 * Instancia unica a nivel modulo, no por componente.
 *
 * Es lo que hace que dos disparos simultaneos (el poll y el evento realtime,
 * por ejemplo) suenen una sola vez: el segundo `play()` reinicia el mismo
 * elemento en vez de superponer una segunda voz.
 */
let audio: HTMLAudioElement | null = null;

function getRingtone(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audio) {
    audio = new Audio(RINGTONE_SRC);
    audio.preload = 'auto';
  }
  return audio;
}

export function playRingtone(): void {
  const el = getRingtone();
  if (!el) return;
  el.currentTime = 0;
  // El navegador bloquea el audio hasta la primera interaccion del usuario.
  // No es un error que valga la pena propagar: el pedido igual entra y el
  // widget igual se pone en rojo.
  void el.play().catch(() => {});
}

/**
 * Registra el desbloqueo por autoplay policy: reproduce y pausa en la primera
 * interaccion, para que el `play()` posterior (que no viene de un gesto del
 * usuario) no quede bloqueado.
 *
 * Devuelve la funcion de limpieza para el `useEffect` que lo llame.
 */
export function registrarDesbloqueoRingtone(): () => void {
  if (typeof window === 'undefined') return () => {};

  const unlock = () => {
    const el = getRingtone();
    if (el) {
      void el
        .play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
        })
        .catch(() => {});
    }
    quitar();
  };

  const quitar = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };

  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  return quitar;
}

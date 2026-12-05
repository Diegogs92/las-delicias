// Cliente: fetch a rutas protegidas del panel. Si el servidor responde 401 la
// sesion (cookie) vencio o no existe: se avisa al AuthContext, que cierra la
// sesion local y muestra "Tu sesión venció, volvé a ingresar".

export const EVENTO_SESION_VENCIDA = 'lasdelicias:sesion-vencida';
export const CLAVE_AVISO_SESION_VENCIDA = 'lasdelicias-sesion-vencida';
export const MENSAJE_SESION_VENCIDA = 'Tu sesión venció, volvé a ingresar.';

export function avisarSesionVencida() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA));
}

export async function fetchConSesion(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const respuesta = await fetch(input, { credentials: 'same-origin', ...init });
  if (respuesta.status === 401) avisarSesionVencida();
  return respuesta;
}

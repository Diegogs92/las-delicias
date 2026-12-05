import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NextResponse } from 'next/server';
import { derivarSecreto, firmarSesion } from '@/lib/auth/token';
import {
  DURACION_SESION_SEGUNDOS,
  NOMBRE_COOKIE_SESION,
  aplicarCookieSesion,
  borrarCookieSesion,
  leerSesion,
  requerirSesion,
} from './sesion';

const CLAVE = 'service-role-de-prueba';
const claveOriginal = process.env.SUPABASE_SERVICE_ROLE_KEY;

const enUnaHora = () => Math.floor(Date.now() / 1000) + 3600;

const pedido = (cookie?: string) =>
  new Request('http://localhost/api/tienda-virtual/orders', {
    headers: cookie ? { cookie } : {},
  });

const cookieDe = (role: string, exp = enUnaHora(), clave = CLAVE) =>
  `otra=1; ${NOMBRE_COOKIE_SESION}=${firmarSesion(
    { username: 'juan', role: role as 'admin', exp },
    derivarSecreto(clave)
  )}`;

beforeEach(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = CLAVE;
});

afterEach(() => {
  if (claveOriginal === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = claveOriginal;
});

describe('leerSesion', () => {
  it('lee la sesion de la cookie firmada', () => {
    expect(leerSesion(pedido(cookieDe('stock')))).toMatchObject({ username: 'juan', role: 'stock' });
  });

  it('sin cookie no hay sesion', () => {
    expect(leerSesion(pedido())).toBeNull();
  });

  it('sin clave de servicio no hay sesion (falla cerrado)', () => {
    const cookie = cookieDe('admin');
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(leerSesion(pedido(cookie))).toBeNull();
  });
});

describe('requerirSesion', () => {
  it('sin cookie responde 401', async () => {
    const resultado = requerirSesion(pedido());
    expect(resultado).toBeInstanceOf(NextResponse);
    expect((resultado as NextResponse).status).toBe(401);
    expect(await (resultado as NextResponse).json()).toMatchObject({ ok: false });
  });

  it('con cookie vencida responde 401', () => {
    const resultado = requerirSesion(pedido(cookieDe('admin', Math.floor(Date.now() / 1000) - 1)));
    expect((resultado as NextResponse).status).toBe(401);
  });

  it('con cookie firmada con otra clave responde 401', () => {
    const resultado = requerirSesion(pedido(cookieDe('admin', enUnaHora(), 'otra-clave')));
    expect((resultado as NextResponse).status).toBe(401);
  });

  it('con un rol no permitido responde 403', () => {
    const resultado = requerirSesion(pedido(cookieDe('empleado')), ['admin', 'developer']);
    expect((resultado as NextResponse).status).toBe(403);
  });

  it('con un rol permitido devuelve la sesion', () => {
    const resultado = requerirSesion(pedido(cookieDe('developer')), ['admin', 'developer']);
    expect(resultado).not.toBeInstanceOf(NextResponse);
    expect(resultado).toMatchObject({ role: 'developer', username: 'juan' });
  });

  it('sin lista de roles alcanza con tener sesion', () => {
    expect(requerirSesion(pedido(cookieDe('empleado')))).toMatchObject({ role: 'empleado' });
  });

  it('sin clave de servicio responde 500 y no deja pasar', () => {
    const cookie = cookieDe('admin');
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((requerirSesion(pedido(cookie)) as NextResponse).status).toBe(500);
  });
});

describe('cookie de sesion', () => {
  it('se setea httpOnly, SameSite=Lax, path / y con vencimiento', () => {
    const respuesta = NextResponse.json({ ok: true });
    aplicarCookieSesion(respuesta, { username: 'juan', role: 'admin' });
    const cabecera = respuesta.headers.get('set-cookie') ?? '';
    expect(cabecera).toContain(`${NOMBRE_COOKIE_SESION}=`);
    expect(cabecera.toLowerCase()).toContain('httponly');
    expect(cabecera.toLowerCase()).toContain('samesite=lax');
    expect(cabecera).toContain('Path=/');
    expect(cabecera).toContain(`Max-Age=${DURACION_SESION_SEGUNDOS}`);
  });

  it('la cookie emitida abre una sesion valida', () => {
    const respuesta = NextResponse.json({ ok: true });
    aplicarCookieSesion(respuesta, { username: 'juan', role: 'tienda_virtual', employeeId: 'e1' });
    const valor = respuesta.cookies.get(NOMBRE_COOKIE_SESION)?.value;
    expect(leerSesion(pedido(`${NOMBRE_COOKIE_SESION}=${valor}`))).toMatchObject({
      username: 'juan',
      role: 'tienda_virtual',
      employeeId: 'e1',
    });
  });

  it('borrarla la deja vencida', () => {
    const respuesta = NextResponse.json({ ok: true });
    borrarCookieSesion(respuesta);
    expect(respuesta.headers.get('set-cookie') ?? '').toContain('Max-Age=0');
  });
});

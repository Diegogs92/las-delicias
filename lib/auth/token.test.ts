import { describe, expect, it } from 'vitest';
import { derivarSecreto, firmarSesion, verificarSesion, type PayloadSesion } from './token';

const SECRETO = derivarSecreto('service-role-de-prueba');
const AHORA = Date.UTC(2026, 11, 5, 12, 0, 0);
const EN_UNA_HORA = Math.floor(AHORA / 1000) + 3600;

const payload: PayloadSesion = {
  username: 'juan',
  role: 'tienda_virtual',
  name: 'Juan Pérez',
  employeeId: 'emp-1',
  sucursal: 'CC',
  exp: EN_UNA_HORA,
};

describe('derivarSecreto', () => {
  it('es determinista y depende de la clave', () => {
    expect(derivarSecreto('a').equals(derivarSecreto('a'))).toBe(true);
    expect(derivarSecreto('a').equals(derivarSecreto('b'))).toBe(false);
  });

  it('no devuelve la clave en crudo', () => {
    expect(derivarSecreto('clave').toString('utf8')).not.toContain('clave');
  });
});

describe('firmarSesion / verificarSesion', () => {
  it('un token valido vuelve con el mismo payload', () => {
    const token = firmarSesion(payload, SECRETO);
    expect(verificarSesion(token, SECRETO, AHORA)).toEqual(payload);
  });

  it('rechaza un payload adulterado', () => {
    const token = firmarSesion(payload, SECRETO);
    const [, firma] = token.split('.');
    const falso = Buffer.from(JSON.stringify({ ...payload, role: 'admin' })).toString('base64url');
    expect(verificarSesion(`${falso}.${firma}`, SECRETO, AHORA)).toBeNull();
  });

  it('rechaza una firma adulterada', () => {
    const token = firmarSesion(payload, SECRETO);
    const ultimo = token.at(-1) === 'A' ? 'B' : 'A';
    expect(verificarSesion(token.slice(0, -1) + ultimo, SECRETO, AHORA)).toBeNull();
  });

  it('rechaza un token vencido', () => {
    const token = firmarSesion(payload, SECRETO);
    expect(verificarSesion(token, SECRETO, (EN_UNA_HORA + 1) * 1000)).toBeNull();
    expect(verificarSesion(token, SECRETO, EN_UNA_HORA * 1000)).toBeNull();
  });

  it('rechaza un token firmado con otro secreto', () => {
    const token = firmarSesion(payload, derivarSecreto('otra-clave'));
    expect(verificarSesion(token, SECRETO, AHORA)).toBeNull();
  });

  it.each([undefined, null, '', 'basura', 'a.b.c', '.', 'abc.'])('rechaza el token malformado %s', (token) => {
    expect(verificarSesion(token as string | null | undefined, SECRETO, AHORA)).toBeNull();
  });

  it('rechaza un payload firmado pero con forma invalida', () => {
    const token = firmarSesion({ ...payload, role: 'superusuario' } as unknown as PayloadSesion, SECRETO);
    expect(verificarSesion(token, SECRETO, AHORA)).toBeNull();
  });

  it('omite los campos opcionales vacios', () => {
    const minimo: PayloadSesion = { username: 'admin', role: 'admin', exp: EN_UNA_HORA };
    expect(verificarSesion(firmarSesion(minimo, SECRETO), SECRETO, AHORA)).toEqual(minimo);
  });
});

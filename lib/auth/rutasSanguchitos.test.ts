import { describe, expect, it } from 'vitest';
import { rutaPermitidaSanguchitos } from './rutasSanguchitos';

describe('rutaPermitidaSanguchitos', () => {
  it.each([
    '/pedidos',
    '/pedidos/123',
    '/cocina',
    '/pedidos-en-espera',
    '/produccion',
    '/admin/pedidos',
    '/admin/cocina',
  ])('%s está permitida', (ruta) => {
    expect(rutaPermitidaSanguchitos(ruta)).toBe(true);
  });

  it.each(['/admin', '/reventa', '/stock', '/pedidosx', '/usuarios', '/admin/reventa'])(
    '%s no está permitida',
    (ruta) => {
      expect(rutaPermitidaSanguchitos(ruta)).toBe(false);
    }
  );
});

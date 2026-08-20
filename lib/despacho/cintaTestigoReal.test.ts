import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { extraerXmlDesdeCms } from './cms';
import { parsearCintaTestigo, parsearAuditoria } from './cintaTestigo';

/**
 * Verificacion contra archivos reales del controlador fiscal.
 *
 * Se saltea sola si no hay una carpeta `pem/` con exportaciones: los PEM son
 * datos fiscales de la empresa y no viven en el repo. Para correrla, copiar
 * ahi los archivos que baja el pendrive de la registradora.
 */
const DIR = 'pem';
const hayArchivos = fs.existsSync(DIR) && fs.readdirSync(DIR).some((f) => f.endsWith('.PEM'));

describe.skipIf(!hayArchivos)('archivos PEM reales', () => {
  const archivos = fs.readdirSync(DIR).filter((f) => f.endsWith('.PEM'));
  const leer = (f: string) => extraerXmlDesdeCms(fs.readFileSync(path.join(DIR, f), 'latin1'));

  it('descifra todos los PEM de la carpeta', () => {
    for (const f of archivos) {
      const xml = leer(f);
      expect(xml.startsWith('<?xml version="1.0" encoding="iso-8859-1"?>')).toBe(true);
      expect(xml.trimEnd().endsWith('>')).toBe(true);
    }
  });

  const cintas = archivos
    .map(leer)
    .filter((xml) => xml.includes('cintaTestigoDigital'))
    .map(parsearCintaTestigo);
  const auditorias = archivos
    .map(leer)
    .filter((xml) => xml.includes('comprobantes_auditoria'))
    .map(parsearAuditoria);

  it('cada ticket con importe trae fecha, pago, cajero e items', () => {
    for (const cinta of cintas) {
      for (const t of cinta.tickets.filter((x) => !x.anulado)) {
        expect(t.fechaHora).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
        expect(t.formaPago).not.toBeNull();
        expect(t.cajero).not.toBeNull();
        expect(t.items.length).toBeGreaterThan(0);
      }
    }
  });

  it('los anulados vienen en cero y sin items', () => {
    for (const cinta of cintas) {
      for (const t of cinta.tickets.filter((x) => x.anulado)) {
        expect(t.importeTotal).toBe(0);
        expect(t.items).toEqual([]);
      }
    }
  });

  // La prueba que de verdad importa: lo que leemos ticket por ticket tiene que
  // dar lo mismo que los cierres Z, que son el numero oficial ante AFIP. Si
  // esto no cuadra, el modulo Despacho miente.
  //
  // Ojo con la cantidad: AFIP cuenta los anulados dentro del Z (en $0), asi
  // que se comparan TODOS los tickets y no solo los vivos.
  it.skipIf(cintas.length === 0 || auditorias.length === 0)(
    'concilia importe y cantidad contra los cierres Z',
    () => {
      const porTickets = cintas.flatMap((c) => c.tickets);
      const cierres = auditorias.flatMap((a) => a.cierres);
      const totalTickets = porTickets.reduce((a, t) => a + t.importeTotal, 0);
      const totalZ = cierres.reduce((a, z) => a + z.importeTotal, 0);

      expect(Math.round(totalTickets * 100) / 100).toBe(Math.round(totalZ * 100) / 100);
      expect(porTickets.length).toBe(cierres.reduce((a, z) => a + z.cantidadComprobantes, 0));
    }
  );
});

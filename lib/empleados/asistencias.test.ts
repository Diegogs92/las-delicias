import { describe, expect, it } from 'vitest';

import {
  clasificarLicenciaComoFalta,
  resumirAsistencias,
  type AsistenciaDia,
  type AsistenciaEstado,
  type JustificacionAusencia,
  type TipoLicencia,
} from './asistencias';

const dia = (estado: AsistenciaEstado, extra: Partial<AsistenciaDia> = {}): AsistenciaDia => ({
  fecha: '2026-09-17',
  jsDay: 4,
  estado,
  entrada: null,
  salida: null,
  trabajadoMin: 0,
  extraMin: 0,
  sinSalida: false,
  detalle: null,
  justificacion: null,
  tipoLicencia: null,
  licenciaConCertificado: null,
  ...extra,
});

const licencia = (tipo: TipoLicencia, conCertificado: boolean) =>
  dia('licencia', { tipoLicencia: tipo, licenciaConCertificado: conCertificado });

const falta = (justificacion: JustificacionAusencia) => dia('falta', { justificacion });

describe('clasificarLicenciaComoFalta', () => {
  it('manda la licencia ART a la columna ART, tenga certificado o no', () => {
    expect(clasificarLicenciaComoFalta('art', true)).toBe('con_art');
    expect(clasificarLicenciaComoFalta('art', false)).toBe('con_art');
  });

  it('usa el certificado para decidir la columna del resto de las licencias', () => {
    expect(clasificarLicenciaComoFalta('enfermedad', true)).toBe('con_certificado');
    expect(clasificarLicenciaComoFalta('otra', false)).toBe('sin_certificado');
  });

  it('trata la licencia sin dato de certificado como justificada', () => {
    expect(clasificarLicenciaComoFalta('otra', null)).toBe('con_certificado');
  });
});

describe('resumirAsistencias', () => {
  it('cuenta la licencia como falta, con certificado o sin él', () => {
    const r = resumirAsistencias([
      licencia('enfermedad', true),
      licencia('otra', false),
      licencia('art', true),
    ]);
    expect(r.faltas).toBe(3);
    expect(r.faltasConCert).toBe(1);
    expect(r.faltasSinCert).toBe(1);
    expect(r.faltasArt).toBe(1);
  });

  it('suma las licencias a las ausencias cargadas a mano', () => {
    const r = resumirAsistencias([falta('sin_certificado'), licencia('enfermedad', true)]);
    expect(r.faltas).toBe(2);
    expect(r.faltasSinCert).toBe(1);
    expect(r.faltasConCert).toBe(1);
  });

  it('sigue exponiendo los contadores propios de licencia', () => {
    const r = resumirAsistencias([licencia('otra', false), licencia('enfermedad', true)]);
    expect(r.licencias).toBe(2);
    expect(r.licenciasSinCert).toBe(1);
    expect(r.licenciasFechas).toHaveLength(2);
  });

  it('no cuenta como falta los días que no son falta ni licencia', () => {
    const r = resumirAsistencias([
      dia('presente'),
      dia('tarde'),
      dia('vacaciones'),
      dia('feriado_trabajado'),
      dia('libre'),
      dia('sin_marcar'),
    ]);
    expect(r.faltas).toBe(0);
    expect(r.presentes).toBe(2);
    expect(r.tardes).toBe(1);
    expect(r.vacaciones).toBe(1);
  });
});

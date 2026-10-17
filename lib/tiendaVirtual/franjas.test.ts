import { describe, it, expect } from 'vitest';
import {
  FRANJAS,
  agruparPorFranja,
  diaSemana,
  franjaValidaParaFecha,
  franjasDisponibles,
  horarioDeEntregaCompleto,
  labelFranja,
  porTurno,
  soloManana,
} from './franjas';

// Referencias de calendario 2026 usadas abajo:
//   2026-08-05 miercoles      2026-08-08 sabado
//   2026-08-09 domingo        2026-08-10 lunes
//   2026-12-25 viernes, Navidad (feriado)
const MIERCOLES = '2026-08-05';
const SABADO = '2026-08-08';
const DOMINGO = '2026-08-09';
const NAVIDAD = '2026-12-25';
const FERIADOS = [NAVIDAD];

const ids = (fecha: string, opciones = {}) => franjasDisponibles(fecha, opciones).map((f) => f.id);

describe('diaSemana', () => {
  it('no se corre de dia por zona horaria', () => {
    expect(diaSemana(DOMINGO)).toBe(0);
    expect(diaSemana(SABADO)).toBe(6);
    expect(diaSemana(MIERCOLES)).toBe(3);
  });
});

describe('soloManana', () => {
  it('marca los domingos', () => {
    expect(soloManana(DOMINGO)).toBe(true);
  });

  it('marca los feriados aunque caigan en dia habil', () => {
    expect(diaSemana(NAVIDAD)).toBe(5); // viernes
    expect(soloManana(NAVIDAD, FERIADOS)).toBe(true);
  });

  it('no marca un dia habil comun', () => {
    expect(soloManana(MIERCOLES, FERIADOS)).toBe(false);
    expect(soloManana(SABADO, FERIADOS)).toBe(false);
  });
});

describe('franjasDisponibles — por tipo de dia', () => {
  it('de lunes a sabado ofrece las cuatro franjas', () => {
    expect(ids(MIERCOLES)).toEqual(['09_11', '11_13', '1630_19', '19_21']);
    expect(ids(SABADO)).toEqual(['09_11', '11_13', '1630_19', '19_21']);
  });

  it('el domingo ofrece solo la mañana', () => {
    expect(ids(DOMINGO)).toEqual(['09_11', '11_13']);
  });

  it('el feriado ofrece solo la mañana', () => {
    expect(ids(NAVIDAD, { feriados: FERIADOS })).toEqual(['09_11', '11_13']);
  });

  it('sin la lista de feriados, un feriado se trata como dia comun', () => {
    // Documenta la dependencia: si la tabla `feriados` no carga, la tienda
    // ofrece franjas de tarde en Navidad. Es la razon por la que la carga
    // fallida tiene que ser visible y no silenciosa.
    expect(ids(NAVIDAD)).toHaveLength(4);
  });
});

describe('franjasDisponibles — franjas ya pasadas (pedido para hoy)', () => {
  it('a las 8:00 estan las cuatro', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 8 * 60 })).toHaveLength(4);
  });

  it('a las 9:30 sigue ofreciendo la franja en curso (retiro)', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 9 * 60 + 30 })).toEqual([
      '09_11',
      '11_13',
      '1630_19',
      '19_21',
    ]);
  });

  it('a las 11:00 en punto la franja 09-11 ya termino', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 11 * 60 })).toEqual([
      '11_13',
      '1630_19',
      '19_21',
    ]);
  });

  it('a las 12:00 la franja 11-13 sigue en curso y se ofrece', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 12 * 60 })).toEqual([
      '11_13',
      '1630_19',
      '19_21',
    ]);
  });

  it('no filtra por hora si la fecha no es hoy', () => {
    expect(ids(SABADO, { hoy: MIERCOLES, ahoraMinutos: 20 * 60 })).toHaveLength(4);
  });
});

describe('franjasDisponibles — corte de las 13 hs (envio)', () => {
  const envio = { modalidad: 'delivery' as const };

  it('a las 14 no toma envios para hoy, ni en franjas de tarde', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 14 * 60, ...envio })).toEqual([]);
  });

  // Regresion: a las 18:50 la franja 19-21 todavia no empezo, asi que el
  // filtro por hora la dejaba pasar. El corte de las 13 es el que la frena.
  it('a las 18:50 no ofrece la franja 19-21 de hoy', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 18 * 60 + 50, ...envio })).toEqual([]);
  });

  it('justo a las 13:00 ya corto', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 13 * 60, ...envio })).toEqual([]);
  });

  // El envio sigue con el criterio estricto: una franja empezada ya no entra
  // en la vuelta del reparto, aunque para el mostrador siga siendo valida.
  it('a las 10:00 no ofrece la franja 9-11 en curso', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 10 * 60, ...envio })).toEqual(['11_13']);
  });

  it('a las 12:00 ya no quedan franjas de envio para hoy', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 12 * 60, ...envio })).toEqual([]);
  });

  // A la tarde se puede programar un envio para otro dia, siempre a la mañana.
  it('el corte no afecta a los dias siguientes', () => {
    expect(ids(SABADO, { hoy: MIERCOLES, ahoraMinutos: 20 * 60, ...envio })).toEqual([
      '09_11',
      '11_13',
    ]);
  });
});

describe('franjasDisponibles — el envio es solo a la mañana', () => {
  const envio = { modalidad: 'delivery' as const };

  it('no ofrece franjas de tarde para envio en dia habil', () => {
    expect(ids(MIERCOLES, envio)).toEqual(['09_11', '11_13']);
  });

  it('el retiro en el local sigue teniendo las franjas de tarde', () => {
    expect(ids(MIERCOLES, { modalidad: 'takeaway' as const })).toHaveLength(4);
  });
});

describe('franjasDisponibles — el retiro en el local no tiene corte', () => {
  const retiro = { modalidad: 'takeaway' as const };

  it('a las 14 sigue ofreciendo las franjas de tarde de hoy', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 14 * 60, ...retiro })).toEqual([
      '1630_19',
      '19_21',
    ]);
  });

  // El mostrador esta abierto: a las 18:50 la franja 16:30-19 sigue en curso
  // y se puede retirar igual. Solo se cae cuando la franja termino.
  it('a las 18:50 sigue ofreciendo la franja en curso y la siguiente', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 18 * 60 + 50, ...retiro })).toEqual([
      '1630_19',
      '19_21',
    ]);
  });

  // Regresion: a las 19:30 la ultima franja esta en curso y el local abierto.
  // Antes se ofrecia el dia vacio y el cliente no podia pedir para hoy.
  it('a las 19:30 todavia se puede retirar en la ultima franja', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 19 * 60 + 30, ...retiro })).toEqual([
      '19_21',
    ]);
  });

  it('pasada la ultima franja el dia si se queda sin horarios', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 21 * 60, ...retiro })).toEqual([]);
  });

  it('un domingo a las 14 no quedan horarios: solo hay franjas de mañana', () => {
    expect(ids(DOMINGO, { hoy: DOMINGO, ahoraMinutos: 14 * 60, ...retiro })).toEqual([]);
  });

  // La tienda pide la fecha antes que la modalidad: sin modalidad elegida se
  // ofrece el dia completo y recien al elegir envio se aplica el corte.
  it('sin modalidad se comporta como el retiro', () => {
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 14 * 60 })).toEqual([
      '1630_19',
      '19_21',
    ]);
    expect(ids(MIERCOLES, { hoy: MIERCOLES, ahoraMinutos: 19 * 60 + 30 })).toEqual(['19_21']);
  });
});

describe('franjaValidaParaFecha', () => {
  it('rechaza una franja inexistente', () => {
    expect(franjaValidaParaFecha('23_24', MIERCOLES)).toBe(false);
  });

  it('rechaza una franja de tarde en domingo', () => {
    expect(franjaValidaParaFecha('19_21', DOMINGO)).toBe(false);
  });

  it('acepta una franja de mañana en domingo', () => {
    expect(franjaValidaParaFecha('09_11', DOMINGO)).toBe(true);
  });

  it('rechaza una franja de tarde en feriado', () => {
    expect(franjaValidaParaFecha('1630_19', NAVIDAD, FERIADOS)).toBe(false);
  });

  it('acepta cualquier franja en dia habil', () => {
    for (const f of FRANJAS) {
      expect(franjaValidaParaFecha(f.id, MIERCOLES, FERIADOS)).toBe(true);
    }
  });

  it('rechaza una franja de tarde para envio', () => {
    expect(franjaValidaParaFecha('1630_19', MIERCOLES, FERIADOS, 'delivery')).toBe(false);
    expect(franjaValidaParaFecha('19_21', MIERCOLES, FERIADOS, 'delivery')).toBe(false);
  });

  it('acepta una franja de mañana para envio', () => {
    expect(franjaValidaParaFecha('09_11', MIERCOLES, FERIADOS, 'delivery')).toBe(true);
  });

  it('acepta una franja de tarde para retiro', () => {
    expect(franjaValidaParaFecha('19_21', MIERCOLES, FERIADOS, 'takeaway')).toBe(true);
  });

  // El servidor no mira el reloj: rechazar una franja recien vencida entre que
  // el cliente arma el pedido y confirma es peor que aceptarla.
  it('no depende de la hora', () => {
    expect(franjaValidaParaFecha('09_11', MIERCOLES)).toBe(true);
  });
});

describe('labelFranja', () => {
  it('devuelve la etiqueta legible', () => {
    expect(labelFranja('1630_19')).toBe('16:30 a 19 hs');
  });

  it('devuelve null si no hay franja', () => {
    expect(labelFranja(null)).toBeNull();
  });

  it('cae al id crudo si la franja ya no existe en el catalogo', () => {
    expect(labelFranja('vieja')).toBe('vieja');
  });
});

describe('porTurno', () => {
  it('parte el dia completo en mañana y tarde, en ese orden', () => {
    const grupos = porTurno(FRANJAS);
    expect(grupos.map((g) => g.label)).toEqual(['Mañana', 'Tarde']);
    expect(grupos[0].franjas.map((f) => f.id)).toEqual(['09_11', '11_13']);
    expect(grupos[1].franjas.map((f) => f.id)).toEqual(['1630_19', '19_21']);
  });

  // Un domingo, o un dia en curso donde ya paso la mañana, no tiene que
  // mostrar un encabezado de turno con nada debajo.
  it('omite los turnos sin franjas', () => {
    const grupos = porTurno(franjasDisponibles(DOMINGO));
    expect(grupos.map((g) => g.label)).toEqual(['Mañana']);
  });

  it('devuelve vacio si no hay franjas', () => {
    expect(porTurno([])).toEqual([]);
  });

  it('respeta el orden aunque la entrada venga desordenada', () => {
    const desordenadas = [FRANJAS[3], FRANJAS[0]];
    const grupos = porTurno(desordenadas);
    expect(grupos.map((g) => g.turno)).toEqual(['manana', 'tarde']);
  });
});

describe('agruparPorFranja', () => {
  const pedido = (id: string, franja: string | null) => ({ id, franja });

  it('ordena los grupos cronologicamente, no por aparicion', () => {
    const grupos = agruparPorFranja(
      [pedido('a', '19_21'), pedido('b', '09_11'), pedido('c', '1630_19')],
      (p) => p.franja
    );
    expect(grupos.map((g) => g.franja?.id)).toEqual(['09_11', '1630_19', '19_21']);
  });

  it('junta los pedidos de la misma franja', () => {
    const grupos = agruparPorFranja(
      [pedido('a', '09_11'), pedido('b', '09_11')],
      (p) => p.franja
    );
    expect(grupos).toHaveLength(1);
    expect(grupos[0].items.map((p) => p.id)).toEqual(['a', 'b']);
  });

  // Los pedidos anteriores a esta feature no tienen franja. No pueden
  // desaparecer de la agenda: van al final, agrupados aparte.
  it('manda los pedidos sin franja al final', () => {
    const grupos = agruparPorFranja(
      [pedido('viejo', null), pedido('nuevo', '11_13')],
      (p) => p.franja
    );
    expect(grupos.map((g) => g.franja?.id ?? null)).toEqual(['11_13', null]);
    expect(grupos[1].items.map((p) => p.id)).toEqual(['viejo']);
  });

  it('devuelve vacio si no hay pedidos', () => {
    expect(agruparPorFranja([], (p: { franja: string | null }) => p.franja)).toEqual([]);
  });
});

// El envio necesita fecha y horario: sin ellos no se puede armar el reparto.
// El retiro puede ir sin fecha, pero nunca con fecha y sin horario.
describe('horarioDeEntregaCompleto', () => {
  it('rechaza un envio sin fecha', () => {
    expect(horarioDeEntregaCompleto('delivery', null, null)).toBe(false);
  });

  it('rechaza un envio con fecha pero sin horario', () => {
    expect(horarioDeEntregaCompleto('delivery', MIERCOLES, null)).toBe(false);
  });

  it('acepta un envio con fecha y horario', () => {
    expect(horarioDeEntregaCompleto('delivery', MIERCOLES, '09_11')).toBe(true);
  });

  it('acepta un retiro sin fecha', () => {
    expect(horarioDeEntregaCompleto('takeaway', null, null)).toBe(true);
  });

  it('rechaza un retiro con fecha pero sin horario', () => {
    expect(horarioDeEntregaCompleto('takeaway', MIERCOLES, null)).toBe(false);
  });
});

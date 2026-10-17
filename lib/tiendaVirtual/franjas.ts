/**
 * Franjas horarias de retiro y envio de la tienda virtual.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LAS REGLAS
 *
 * De lunes a sabado hay cuatro franjas: dos a la mañana y dos a la tarde.
 * Los domingos y feriados solo se entrega a la mañana.
 *
 * El ENVIO a domicilio es solo a la mañana, cualquier dia: el reparto sale a
 * la mañana y a la tarde solo se atiende el mostrador. Las franjas de tarde
 * quedan para el RETIRO EN EL LOCAL. A la tarde se puede igual programar un
 * envio para la mañana de otro dia.
 *
 * Sobre eso se aplican dos filtros mas, y conviene no confundirlos porque
 * responden a cosas distintas:
 *
 *   1. Franja ya pasada — no se puede retirar a las 9 si son las 18. Aplica
 *      solo cuando el pedido es para HOY. El limite cambia segun la modalidad:
 *      para RETIRO la franja EN CURSO todavia sirve (el mostrador esta abierto,
 *      el cliente pasa y se lo lleva), asi que se ofrece hasta que termina.
 *      Para ENVIO no: una franja empezada ya no entra en la vuelta del reparto,
 *      asi que solo se ofrecen las que todavia no arrancaron.
 *
 *   2. Corte de las 13 hs — regla comercial, no de reloj: pasada esa hora no
 *      se toma ningun pedido de ENVIO para hoy, ni siquiera para una franja
 *      de la tarde que todavia no empezo. El reparto se arma a la mañana, asi
 *      que un envio pedido a las 14 ya no entra en la vuelta del dia.
 *      El RETIRO EN EL LOCAL no tiene este corte: el mostrador sigue abierto
 *      a la tarde y se puede pedir para hoy a cualquier hora, siempre que
 *      alguna franja no haya terminado todavia (filtro 1).
 * ─────────────────────────────────────────────────────────────────────────
 */

export type TurnoFranja = 'manana' | 'tarde';

/** Retiro en el local vs envio a domicilio. Cambia el corte de las 13 hs. */
export type ModalidadEntrega = 'takeaway' | 'delivery';

export type Franja = {
  /** Se persiste en `tienda_virtual_pedidos.franja_horaria`. No cambiarlo. */
  id: string;
  turno: TurnoFranja;
  /** Minutos desde medianoche. Sirve para ordenar y comparar contra el reloj. */
  desde: number;
  hasta: number;
  /** Como se muestra al cliente y en el ticket. */
  label: string;
};

const min = (hora: number, minutos = 0) => hora * 60 + minutos;

export const FRANJAS: Franja[] = [
  { id: '09_11', turno: 'manana', desde: min(9), hasta: min(11), label: '9 a 11 hs' },
  { id: '11_13', turno: 'manana', desde: min(11), hasta: min(13), label: '11 a 13 hs' },
  { id: '1630_19', turno: 'tarde', desde: min(16, 30), hasta: min(19), label: '16:30 a 19 hs' },
  { id: '19_21', turno: 'tarde', desde: min(19), hasta: min(21), label: '19 a 21 hs' },
];

/** Hora a partir de la cual no se toman mas ENVIOS para el mismo dia. */
export const CIERRE_PEDIDOS_HORA = 13;

/**
 * ¿El corte de las 13 hs aplica a esta modalidad?
 * Solo a los envios. El retiro en el local no se cierra.
 * Sin modalidad elegida se asume que no corta: la tienda pide la fecha antes
 * que la modalidad, y es preferible ofrecer hoy y corregir al elegir envio
 * que esconder una fecha que para retiro es perfectamente valida.
 */
export const cierreAplicaA = (modalidad?: ModalidadEntrega | null): boolean =>
  modalidad === 'delivery';

/**
 * ¿El pedido tiene lo que necesita para saber cuando entregarlo?
 * El ENVIO exige fecha y horario: sin eso no entra en la vuelta del reparto
 * ni pasa por la regla de franjas de mañana. El RETIRO puede ir sin fecha,
 * pero si trae fecha tiene que traer horario.
 */
export function horarioDeEntregaCompleto(
  modalidad: ModalidadEntrega,
  fecha: string | null | undefined,
  franjaId: string | null | undefined
): boolean {
  if (modalidad === 'delivery') return !!fecha && !!franjaId;
  return !fecha || !!franjaId;
}

const PorId = new Map(FRANJAS.map((f) => [f.id, f]));

export const getFranja = (id: string | null | undefined): Franja | null =>
  (id && PorId.get(id)) || null;

/** Etiqueta lista para mostrar; cae al id crudo si la franja ya no existe. */
export const labelFranja = (id: string | null | undefined): string | null => {
  if (!id) return null;
  return PorId.get(id)?.label ?? id;
};

/**
 * Dia de la semana de una fecha YYYY-MM-DD (0 domingo … 6 sabado).
 * Se ancla a mediodia UTC como el resto del sistema: a medianoche cualquier
 * desfase de zona horaria devuelve el dia de al lado, y aca eso significaria
 * ofrecer franjas de tarde un domingo.
 */
export const diaSemana = (fecha: string): number =>
  new Date(`${fecha}T12:00:00Z`).getUTCDay();

export type OpcionesFranjas = {
  /** Fechas YYYY-MM-DD marcadas como feriado. */
  feriados?: Iterable<string>;
  /** Hoy en Argentina. Si se omite, no se filtran franjas por hora. */
  hoy?: string;
  /** Minutos desde medianoche, hora argentina. Requiere `hoy`. */
  ahoraMinutos?: number;
  /**
   * Retiro o envio. El corte de las 13 hs solo aplica a `delivery`.
   * Si se omite, no corta (ver `cierreAplicaA`).
   */
  modalidad?: ModalidadEntrega | null;
};

/** ¿Ese dia solo tiene entregas a la mañana? */
export const soloManana = (fecha: string, feriados?: Iterable<string>): boolean =>
  diaSemana(fecha) === 0 || (feriados ? new Set(feriados).has(fecha) : false);

/**
 * Franjas que se le pueden ofrecer al cliente para esa fecha.
 * Devuelve [] si no queda ninguna: el dia entero ya no es elegible.
 */
export function franjasDisponibles(fecha: string, opciones: OpcionesFranjas = {}): Franja[] {
  const { feriados, hoy, ahoraMinutos, modalidad } = opciones;

  const base = soloManana(fecha, feriados) || modalidad === 'delivery'
    ? FRANJAS.filter((f) => f.turno === 'manana')
    : FRANJAS;

  const esHoy = hoy != null && fecha === hoy;
  if (!esHoy || ahoraMinutos == null) return base;

  // Corte comercial: pasadas las 13 el dia se cierra para los ENVIOS. Se
  // evalua antes que la hora de cada franja porque no depende de ella — a las
  // 14 tampoco se manda un envio a las 19, aunque esa franja no haya empezado.
  // Para retiro en el local no corta: sigue mandando el filtro por hora.
  if (cierreAplicaA(modalidad) && ahoraMinutos >= min(CIERRE_PEDIDOS_HORA)) return [];

  // Para retiro alcanza con que la franja no haya terminado: a las 19:30 el
  // local esta abierto y el pedido de "19 a 21" se puede pasar a buscar igual.
  // Para envio manda el arranque: una vuelta de reparto ya salida no se alcanza.
  const limite = cierreAplicaA(modalidad) ? (f: Franja) => f.desde : (f: Franja) => f.hasta;
  return base.filter((f) => ahoraMinutos < limite(f));
}

/** ¿Esa franja es valida para esa fecha? Es la validacion del servidor. */
export function franjaValidaParaFecha(
  franjaId: string,
  fecha: string,
  feriados?: Iterable<string>,
  modalidad?: ModalidadEntrega | null
): boolean {
  const franja = PorId.get(franjaId);
  if (!franja) return false;
  if (modalidad === 'delivery' && franja.turno !== 'manana') return false;
  // El servidor NO valida contra el reloj a proposito: entre que el cliente
  // arma el pedido y confirma pueden pasar minutos, y rechazarle una franja
  // recien vencida es peor que aceptarla. La hora filtra en la UI; esto solo
  // frena una franja que ese dia no existe (una tarde en domingo).
  return !soloManana(fecha, feriados) || franja.turno === 'manana';
}

export const TURNO_LABELS: Record<TurnoFranja, string> = {
  manana: 'Mañana',
  tarde: 'Tarde',
};

/**
 * Parte una lista de franjas en sus turnos, en orden y sin turnos vacios.
 *
 * La tienda muestra las franjas asi y no como una lista plana: "9 a 11 /
 * 11 a 13 / 16:30 a 19 / 19 a 21" obliga a leer los cuatro numeros para
 * entender que hay dos tandas. Con el turno adelante se entiende de un vistazo,
 * y es ademas como estan pensados los horarios del local.
 */
export function porTurno(franjas: Franja[]): { turno: TurnoFranja; label: string; franjas: Franja[] }[] {
  const turnos: TurnoFranja[] = ['manana', 'tarde'];
  return turnos
    .map((turno) => ({
      turno,
      label: TURNO_LABELS[turno],
      franjas: franjas.filter((f) => f.turno === turno),
    }))
    .filter((grupo) => grupo.franjas.length > 0);
}

/** Agrupa pedidos por franja, en orden cronologico. Para la agenda. */
export function agruparPorFranja<T>(
  items: T[],
  getFranjaId: (item: T) => string | null | undefined
): { franja: Franja | null; items: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const item of items) {
    const id = getFranjaId(item) || '';
    const bucket = grupos.get(id);
    if (bucket) bucket.push(item);
    else grupos.set(id, [item]);
  }

  const conFranja = FRANJAS.filter((f) => grupos.has(f.id)).map((f) => ({
    franja: f,
    items: grupos.get(f.id)!,
  }));

  // Los pedidos viejos no tienen franja: van al final, no se pierden.
  const sinFranja = grupos.get('');
  return sinFranja ? [...conFranja, { franja: null, items: sinFranja }] : conFranja;
}

import type { VariedadNombre } from '@/lib/variedades';

export type MedioPago =
  | 'Tarjeta de débito'
  | 'Tarjeta de crédito'
  | 'Transferencia'
  | 'QR'
  | 'Efectivo';
export type TipoPan = 'Miga blanco' | 'Miga negro' | 'Arolladito' | 'Tarteleta' | 'Surtido' | 'Sin pan';

export interface Variedad {
  id: string;
  nombre: VariedadNombre | string;
  precio_unitario: number;
  tipo_pan?: TipoPan | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Cliente {
  id: string;
  apellido_nombre: string;
  telefono: string;
  created_at: string;
  updated_at: string;
}

export interface Sandwich {
  id: string;
  pedido_id: string;
  variedad: VariedadNombre | string;
  cantidad: number;
  precio_unitario: number;
  tipo_pan: TipoPan | null;
  created_at: string;
}

export interface Empleado {
  id: string;
  nombre: string;
  apellido?: string | null;
  usuario: string;
  usuario_id?: string | null;
  password_hash: string;
  rol: 'admin' | 'user' | 'developer' | 'lector' | 'salon' | 'fanzolato';
  dni?: string | null;
  legajo?: string | null;
  lugar_trabajo?: string | null;
  foto_url?: string | null;
  fecha_nacimiento?: string | null;
  vacaciones_dias_disponibles?: number | null;
  requiere_fichaje?: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmpleadoPeriodo {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
  abierto: boolean;
  creado_at: string;
  cerrado_at?: string | null;
}

export interface EmpleadoPlanilla {
  id: string;
  empleado_id: string;
  periodo_id: string;
  llegadas_tarde: number;
  faltas_con_cert: number;
  faltas_sin_cert: number;
  vacaciones: number;
  feriados: number;
  anticipos_vales: number;
  observaciones?: string | null;
  deuda_final?: number | null;
  bloqueado: boolean;
  created_at: string;
}

export interface EmpleadoPlanillaDia {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  tipo: string;
  observaciones?: string | null;
  created_at: string;
}

export interface EmpleadoConsumo {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  monto: number;
  descripcion?: string | null;
  created_at: string;
}

export interface EmpleadoVale {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  monto: number;
  descripcion?: string | null;
  tipo?: string | null;
  created_at: string;
}

export interface EmpleadoAsistencia {
  id: string;
  empleado_id: string;
  fecha: string; // date
  estado: string;
  horas?: number | null;
  observaciones?: string | null;
  created_at: string;
}

export interface EmpleadoAdelanto {
  id: string;
  empleado_id: string;
  fecha: string; // date
  monto: number;
  motivo?: string | null;
  created_at: string;
}

export interface EmpleadoSueldo {
  id: string;
  empleado_id: string;
  periodo_inicio: string; // date
  periodo_fin: string; // date
  sueldo_base: number;
  horas_extra: number;
  bonificaciones: number;
  descuentos: number;
  total?: number | null;
  pagado_at?: string | null;
  notas?: string | null;
  created_at: string;
}

export interface EmpleadoAguinaldo {
  id: string;
  empleado_id: string;
  anio: number;
  semestre: number;
  monto: number;
  pagado_at?: string | null;
  notas?: string | null;
  created_at: string;
}

export interface EmpleadoTurno {
  id: string;
  empleado_id: string;
  fecha: string; // date
  turno: string;
  created_at: string;
}

export interface Sucursal {
  id: string;
  codigo: string;
  nombre: string;
  direccion?: string | null;
  activo: boolean;
  qr_token: string;
  latitud?: number | null;
  longitud?: number | null;
  radio_metros: number;
  geo_habilitado: boolean;
  created_at: string;
  updated_at: string;
}

export type FichajeTurno = 'manana' | 'tarde';
export type FichajeEstado = 'puntual' | 'tarde' | 'ausente';

export interface EmpleadoFichaje {
  id: string;
  empleado_id: string;
  sucursal_id: string;
  fecha: string; // date
  turno: FichajeTurno;
  estado: FichajeEstado;
  hora_entrada?: string | null;
  hora_salida?: string | null;
  lat_entrada?: number | null;
  lng_entrada?: number | null;
  lat_salida?: number | null;
  lng_salida?: number | null;
  precision_entrada?: number | null;
  precision_salida?: number | null;
  distancia_entrada_m?: number | null;
  distancia_salida_m?: number | null;
  observaciones?: string | null;
  motivo_salida_temprana?: 'enfermedad' | 'particular' | 'fin_produccion' | null;
  /** true si un admin lo cargó a mano en vez de fichar por QR (sin geo que lo respalde). */
  registro_manual?: boolean | null;
  /** Usuario que cargó el fichaje manual. NULL en los fichajes por QR. */
  registrado_por?: string | null;
  created_at: string;
  updated_at: string;
}

export type MotivoSalidaTemprana = 'enfermedad' | 'particular' | 'fin_produccion';

export interface Feriado {
  id: string;
  fecha: string;
  descripcion: string;
  created_at: string;
}

export interface FeriadoEmpleado {
  id: string;
  feriado_id: string;
  empleado_id: string;
  hora_entrada: string;
  hora_salida: string;
}

export interface EmpleadoVacaciones {
  id: string;
  empleado_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  observaciones?: string | null;
  created_at: string;
}

export type JustificacionAusencia = 'sin_certificado' | 'con_certificado' | 'con_art';

export interface EmpleadoAusencia {
  id: string;
  empleado_id: string;
  fecha: string;
  justificacion: JustificacionAusencia;
  certificado_url?: string | null;
  observaciones?: string | null;
  created_at: string;
  updated_at: string;
}

// Tabla reventa_clientes (solo nombre)
export interface ReventaCliente {
  id: string;
  nombre: string;
  bloqueado: boolean;
  bloqueado_razon?: string | null;
  bloqueado_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReventaCadete {
  id: string;
  nombre: string;
  created_at: string;
  updated_at: string;
}

// Tabla reventa_productos (catálogo para revendedores)
export interface ReventaProducto {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReventaPlantilla {
  id: string;
  cliente_id: string;
  created_at: string;
  updated_at: string;
}

export interface ReventaPlantillaItem {
  id: string;
  plantilla_id: string;
  producto_id: string;
  cantidad: number;
  created_at: string;
  updated_at: string;
}

export interface ReventaPedidoDia {
  id: string;
  cliente_id: string;
  pedido_reventa?: number;
  fecha_entrega: string; // date
  entregado?: boolean;
  cadete_id?: string | null;
  monto_pagado?: number | null;
  saldo_previo?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ReventaPedidoItem {
  id: string;
  pedido_id: string;
  producto_id: string;
  cantidad: number;
  created_at: string;
  updated_at: string;
}

export interface ReventaPagoAjuste {
  id: string;
  cliente_id: string;
  pedido_id?: string | null;
  pedido_fecha: string; // fecha en la que retiró y se registró el ajuste
  alertar_en_fecha: string; // fecha en la que debe mostrarse la alerta (día siguiente)
  monto: number; // positivo: a favor, negativo: deuda
  nota: string | null;
  created_by_username?: string | null;
  created_by_nombre?: string | null;
  created_at: string;
}

export interface ReventaRendicionCadete {
  id: string;
  cadete_id: string | null;
  fecha: string;
  monto_esperado: number;
  monto_rendido: number;
  diferencia: number;
  notas?: string | null;
  rendido_at: string;
  created_at: string;
  updated_at: string;
}

export interface Comentario {
  id: string;
  mensaje: string;
  autor_nombre: string | null;
  autor_usuario: string | null;
  created_at: string;
}

export interface Recordatorio {
  id: string;
  titulo: string;
  nota?: string | null;
  fecha: string; // date
  hora: string; // time
  created_by?: string | null;
  created_at: string;
}

export interface Gasto {
  id: string;
  anio: number;
  mes: number;
  concepto: string;
  detalle?: string | null;
  forma_pago: string;
  monto: number;
  observaciones?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RawMaterial {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  min_stock: number;
  cost: number;
  category?: string | null;
  parametro_catalogo_id?: string | null;
  envase?: string | null;
  cantidad_por_envase?: number | null;
  peso_tamano_por_unidad?: number | null;
  unidad_presentacion?: StockUnidadMedida | null;
  created_at: string;
  updated_at: string;
}

export type StockUnidadMedida = 'l' | 'ml' | 'kg' | 'g' | 'un';

export interface StockParametroCatalogo {
  id: string;
  producto: string;
  envase?: string | null;
  cantidad?: number | null;
  peso_tamano?: number | null;
  unidad_medida: StockUnidadMedida;
  flag_litros: boolean;
  flag_mililitros: boolean;
  flag_kilos: boolean;
  flag_gramos: boolean;
  activo: boolean;
  source_file: string;
  codigo_barras?: string | null;
  created_at: string;
  updated_at: string;
}

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

// ── Fanzolato ────────────────────────────────────────────────────────────────

export type FanzolotoTipo = 'ingreso' | 'egreso';

export type FanzolotoSubtipoIngreso = 'venta' | 'ingreso_manual';
export type FanzolotoSubtipoEgreso  = 'compra_insumos' | 'pago_proveedor' | 'devolucion' | 'gastos_varios';
export type FanzolotoSubtipo        = FanzolotoSubtipoIngreso | FanzolotoSubtipoEgreso;

export type FanzolotoMedioIngreso =
  | 'Efectivo'
  | 'Transferencia'
  | 'Débito'
  | 'Crédito'
  | 'Pedidos Ya - Efectivo'
  | 'Pedidos Ya - Tarjeta'
  | 'QR'
  | 'Factura A - Casa Central';

export type FanzolotoMedioEgreso =
  | 'Efectivo'
  | 'Transferencia'
  | 'Débito'
  | 'Crédito';

export type FanzolotoTurno  = 'Mañana' | 'Tarde';

export type FanzolotoCartItem = {
  id:             string | null;
  nombre:         string;
  cantidad:       number;
  unidad:         string;
  precio_unitario: number;
  subtotal:       number;
  tipo_item:      'producto' | 'promo';
};

export interface FanzolotoOperacion {
  id:                  string;
  created_at:          string;
  tipo:                FanzolotoTipo;
  subtipo:             FanzolotoSubtipo;
  medio:               string;
  medio2:              string | null;
  importe2:            number | null;
  turno:               FanzolotoTurno;
  usuario:             string;
  producto_id:         string | null;
  producto_nombre:     string | null;
  cantidad:            number | null;
  importe:             number;
  importe_redondeado:  number | null;
  items:               FanzolotoCartItem[] | null;
  notas:               string | null;
}

export type FanzolotoOperacionInsert = Omit<FanzolotoOperacion, 'id' | 'created_at'>;

// ── Fanzolato · Remitos de mercadería (Casa Central ↔ sucursal) ───────────────

export type FanzolatoRemitoEstado = 'abierto' | 'cerrado';

export interface FanzolatoRemitoItem {
  id:                string;
  remito_id:         string;
  producto_id:       string | null;
  producto_nombre:   string;
  categoria:         string | null;
  unidad:            string;
  cantidad_recibida: number;
  cantidad_devuelta: number;
  precio_unitario:   number;
  created_at:        string;
}

export interface FanzolatoRemito {
  id:                 string;
  created_at:         string;
  updated_at:         string;
  fecha:              string;
  turno:              FanzolotoTurno;
  estado:             FanzolatoRemitoEstado;
  usuario_recepcion:  string;
  usuario_devolucion: string | null;
  devuelto_at:        string | null;
  notas:              string | null;
  items:              FanzolatoRemitoItem[];
}

// ── Stock ─────────────────────────────────────────────────────────────────────

export interface StockMovement {
  id: string;
  material_id: string;
  type: MovementType;
  quantity: number;
  reason?: string | null;
  user_id?: string | null;
  created_at: string;
}

export type EmpleadoSummary = Pick<Empleado, 'id' | 'nombre' | 'usuario'>;

export type EstadoPago = 'Señado' | 'Pagado totalmente';
export type EstadoPedido = 'Pendiente de cocina' | 'En preparación' | 'Listo para entregar' | 'Entregado';

export interface Pedido {
  id: string;
  cliente_id: string;
  codigo: string;
  precio_total: number;
  sena: number;
  fecha_pago_sena: string;
  medio_pago_sena: MedioPago;
  fecha_retiro: string;
  hora_retiro: string;
  saldo_restante_pagado: boolean;
  medio_pago_saldo?: MedioPago;
  fecha_pago_saldo?: string;
  observaciones?: string | null;
  estado_pago: EstadoPago;
  estado_pedido: EstadoPedido;
  en_espera?: boolean;
  en_salon?: boolean;
  empleado_toma_pedido_id?: string | null;
  empleado_entrega_pedido_id?: string | null;
  /** 'retiro' por defecto. Migración 20261227000000. */
  modalidad_entrega?: 'retiro' | 'envio';
  /** Solo envío. */
  direccion_entrega?: string | null;
  /** Solo envío: "lat,lon". */
  ubicacion_pin?: string | null;
  /** Solo envío. Ya está incluido en precio_total. */
  costo_envio?: number;
  created_at: string;
  updated_at: string;
  cliente?: Cliente;
  sandwiches?: Sandwich[];
  empleado_toma_pedido?: EmpleadoSummary | null;
  empleado_entrega_pedido?: EmpleadoSummary | null;
}

export interface DespachoCinta {
  id: string;
  archivo: string;
  cuit: string;
  punto_venta: number;
  numero_serie: string;
  fecha_desde: string;
  fecha_hasta: string;
  tipo_reporte: 'cinta' | 'auditoria';
  tickets_leidos: number;
  importe_total: number;
  importado_por: string | null;
  created_at: string;
}

export interface DespachoTicket {
  id: number;
  cinta_id: string | null;
  punto_venta: number;
  tipo_comprobante: number;
  numero_comprobante: number;
  fecha_hora: string;
  fecha: string;
  importe_total: number;
  iva_total: number;
  anulado: boolean;
  codigo_forma_pago: number | null;
  forma_pago: string | null;
  cajero: string | null;
  created_at: string;
}

export interface DespachoTicketItem {
  id: number;
  ticket_id: number;
  linea: number;
  codigo: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  porcentaje_iva: number;
  importe_iva: number;
  importe: number;
}

export interface DespachoCierreZ {
  id: number;
  cinta_id: string | null;
  punto_venta: number;
  numero_z: number;
  fecha_hora: string;
  fecha: string;
  cantidad_comprobantes: number;
  total_gravado: number;
  total_no_gravado: number;
  total_exento: number;
  importe_total: number;
  cantidad_bloqueos: number;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      despacho_cintas: {
        Row: DespachoCinta;
        Insert: Omit<DespachoCinta, 'id' | 'created_at'>;
        Update: Partial<Omit<DespachoCinta, 'id' | 'created_at'>>;
      };
      despacho_tickets: {
        Row: DespachoTicket;
        Insert: Omit<DespachoTicket, 'id' | 'created_at'>;
        Update: Partial<Omit<DespachoTicket, 'id' | 'created_at'>>;
      };
      despacho_ticket_items: {
        Row: DespachoTicketItem;
        Insert: Omit<DespachoTicketItem, 'id'>;
        Update: Partial<Omit<DespachoTicketItem, 'id'>>;
      };
      despacho_cierres_z: {
        Row: DespachoCierreZ;
        Insert: Omit<DespachoCierreZ, 'id' | 'created_at'>;
        Update: Partial<Omit<DespachoCierreZ, 'id' | 'created_at'>>;
      };
      variedades: {
        Row: Variedad;
        Insert: Omit<Variedad, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Variedad, 'id' | 'created_at' | 'updated_at'>>;
      };
      clientes: {
        Row: Cliente;
        Insert: Omit<Cliente, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Cliente, 'id' | 'created_at' | 'updated_at'>>;
      };
      pedidos: {
        Row: Pedido;
        Insert: Omit<Pedido, 'id' | 'created_at' | 'updated_at' | 'cliente' | 'sandwiches' | 'empleado_toma_pedido' | 'empleado_entrega_pedido'>;
        Update: Partial<Omit<Pedido, 'id' | 'created_at' | 'updated_at' | 'cliente' | 'sandwiches' | 'empleado_toma_pedido' | 'empleado_entrega_pedido'>>;
      };
      sandwiches: {
        Row: Sandwich;
        Insert: Omit<Sandwich, 'id' | 'created_at'>;
        Update: Partial<Omit<Sandwich, 'id' | 'created_at'>>;
      };
      empleados: {
        Row: Empleado;
        Insert: Omit<Empleado, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Empleado, 'id' | 'created_at' | 'updated_at'>>;
      };
      empleados_periodos: {
        Row: EmpleadoPeriodo;
        Insert: Omit<EmpleadoPeriodo, 'id' | 'creado_at' | 'cerrado_at'>;
        Update: Partial<Omit<EmpleadoPeriodo, 'id' | 'creado_at'>>;
      };
      empleados_planillas: {
        Row: EmpleadoPlanilla;
        Insert: Omit<EmpleadoPlanilla, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoPlanilla, 'id' | 'created_at'>>;
      };
      empleados_planilla_dias: {
        Row: EmpleadoPlanillaDia;
        Insert: Omit<EmpleadoPlanillaDia, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoPlanillaDia, 'id' | 'created_at'>>;
      };
      empleados_consumos: {
        Row: EmpleadoConsumo;
        Insert: Omit<EmpleadoConsumo, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoConsumo, 'id' | 'created_at'>>;
      };
      empleados_vales: {
        Row: EmpleadoVale;
        Insert: Omit<EmpleadoVale, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoVale, 'id' | 'created_at'>>;
      };
      empleados_asistencias: {
        Row: EmpleadoAsistencia;
        Insert: Omit<EmpleadoAsistencia, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoAsistencia, 'id' | 'created_at'>>;
      };
      empleados_adelantos: {
        Row: EmpleadoAdelanto;
        Insert: Omit<EmpleadoAdelanto, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoAdelanto, 'id' | 'created_at'>>;
      };
      empleados_sueldos: {
        Row: EmpleadoSueldo;
        Insert: Omit<EmpleadoSueldo, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoSueldo, 'id' | 'created_at'>>;
      };
      empleados_aguinaldos: {
        Row: EmpleadoAguinaldo;
        Insert: Omit<EmpleadoAguinaldo, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoAguinaldo, 'id' | 'created_at'>>;
      };
      empleados_turnos: {
        Row: EmpleadoTurno;
        Insert: Omit<EmpleadoTurno, 'id' | 'created_at'>;
        Update: Partial<Omit<EmpleadoTurno, 'id' | 'created_at'>>;
      };
      empleados_fichajes: {
        Row: EmpleadoFichaje;
        Insert: Omit<EmpleadoFichaje, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<EmpleadoFichaje, 'id' | 'created_at' | 'updated_at'>>;
      };
      sucursales: {
        Row: Sucursal;
        Insert: Omit<Sucursal, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Sucursal, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_clientes: {
        Row: ReventaCliente;
        Insert: Omit<ReventaCliente, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaCliente, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_cadetes: {
        Row: ReventaCadete;
        Insert: Omit<ReventaCadete, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaCadete, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_productos: {
        Row: ReventaProducto;
        Insert: Omit<ReventaProducto, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaProducto, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_plantillas: {
        Row: ReventaPlantilla;
        Insert: Omit<ReventaPlantilla, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaPlantilla, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_plantilla_items: {
        Row: ReventaPlantillaItem;
        Insert: Omit<ReventaPlantillaItem, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaPlantillaItem, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_pedidos_dia: {
        Row: ReventaPedidoDia;
        Insert: Omit<ReventaPedidoDia, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaPedidoDia, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_pedido_items: {
        Row: ReventaPedidoItem;
        Insert: Omit<ReventaPedidoItem, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<ReventaPedidoItem, 'id' | 'created_at' | 'updated_at'>>;
      };
      reventa_pagos_ajustes: {
        Row: ReventaPagoAjuste;
        Insert: Omit<ReventaPagoAjuste, 'id' | 'created_at'>;
        Update: Partial<Omit<ReventaPagoAjuste, 'id' | 'created_at'>>;
      };
      comentarios: {
        Row: Comentario;
        Insert: Omit<Comentario, 'id' | 'created_at'>;
        Update: Partial<Omit<Comentario, 'id' | 'created_at'>>;
      };
      gastos: {
        Row: Gasto;
        Insert: Omit<Gasto, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<Gasto, 'id' | 'created_at' | 'updated_at'>>;
      };
      recordatorios: {
        Row: Recordatorio;
        Insert: Omit<Recordatorio, 'id' | 'created_at'>;
        Update: Partial<Omit<Recordatorio, 'id' | 'created_at'>>;
      };
      raw_materials: {
        Row: RawMaterial;
        Insert: Omit<RawMaterial, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<RawMaterial, 'id' | 'created_at' | 'updated_at'>>;
      };
      stock_parametros_catalogo: {
        Row: StockParametroCatalogo;
        Insert: Omit<StockParametroCatalogo, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Omit<StockParametroCatalogo, 'id' | 'created_at' | 'updated_at'>>;
      };
      stock_movements: {
        Row: StockMovement;
        Insert: Omit<StockMovement, 'id' | 'created_at'>;
        Update: Partial<Omit<StockMovement, 'id' | 'created_at'>>;
      };
      raw_material_categories: {
        Row: {
          id: string;
          name: string;
          created_at: string;
        };
        Insert: {
          name: string;
        };
        Update: {
          name?: string;
        };
      };
    };
  };
}

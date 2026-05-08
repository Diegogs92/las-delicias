-- Facturas electrónicas ARCA emitidas desde Fanzolato
CREATE TABLE IF NOT EXISTS public.fanzolato_facturas (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  operacion_id    uuid,                                          -- referencia a fanzolato_operaciones
  ambiente        text        NOT NULL CHECK (ambiente IN ('homo', 'prod')),
  pto_vta         integer     NOT NULL DEFAULT 17,
  tipo_cbte       integer     NOT NULL DEFAULT 6,               -- 6 = Factura B
  nro_cbte        bigint,
  cae             text,
  cae_vto         date,
  fecha_cbte      date        NOT NULL,
  importe_neto    numeric(12,2) NOT NULL,
  importe_iva     numeric(12,2) NOT NULL,
  importe_total   numeric(12,2) NOT NULL,
  alicuota_iva    numeric(5,2)  NOT NULL DEFAULT 21.00,
  doc_tipo        integer     NOT NULL DEFAULT 99,              -- 99 = Consumidor Final
  doc_nro         bigint      NOT NULL DEFAULT 0,
  medio_pago      text,                                         -- para tracking efectivo vs no-efectivo
  estado          text        NOT NULL DEFAULT 'pendiente'
                              CHECK (estado IN ('pendiente', 'emitida', 'error')),
  error_msg       text,
  qr_data         jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fanzolato_facturas_fecha_cbte  ON public.fanzolato_facturas (fecha_cbte);
CREATE INDEX IF NOT EXISTS idx_fanzolato_facturas_operacion_id ON public.fanzolato_facturas (operacion_id);
CREATE INDEX IF NOT EXISTS idx_fanzolato_facturas_estado       ON public.fanzolato_facturas (estado);

-- Cache del token WSAA (válido 12hs, se renueva automáticamente)
CREATE TABLE IF NOT EXISTS public.arca_token_cache (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  servicio        text        NOT NULL DEFAULT 'wsfe',
  ambiente        text        NOT NULL,
  token           text        NOT NULL,
  sign            text        NOT NULL,
  expiration_time timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_arca_token_cache_lookup
  ON public.arca_token_cache (servicio, ambiente, expiration_time DESC);

CREATE TABLE IF NOT EXISTS fanzolato_novedades (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha      DATE NOT NULL DEFAULT CURRENT_DATE,
  turno      TEXT NOT NULL,
  usuario    TEXT NOT NULL,
  texto      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS fanzolato_novedades_fecha_idx ON fanzolato_novedades (fecha DESC);

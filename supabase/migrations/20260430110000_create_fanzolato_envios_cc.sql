CREATE TABLE IF NOT EXISTS public.fanzolato_envios_cc (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha         date NOT NULL DEFAULT (CURRENT_DATE AT TIME ZONE 'America/Argentina/Buenos_Aires'),
  monto_inicial numeric(12,2) NOT NULL,
  monto_enviado numeric(12,2) NOT NULL,
  notas         text,
  usuario       text NOT NULL,
  turno         text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

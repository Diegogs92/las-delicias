BEGIN;

-- ---------------------------------------------------------------------------
-- Carga manual de asistencia (admin / developer)
--
-- Un fichaje puede nacer de dos formas: el empleado escanea el QR en la puerta,
-- o un admin lo carga a mano porque el QR falló (celular sin bateria, sin
-- señal, olvido). Ambos casos valen igual para liquidar, pero NO son lo mismo
-- para auditar: el manual no tiene geolocalizacion que lo respalde, solo la
-- palabra de quien lo cargó. Por eso queda marcado y firmado.
-- ---------------------------------------------------------------------------

ALTER TABLE public.empleados_fichajes
  ADD COLUMN IF NOT EXISTS registro_manual BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS registrado_por TEXT;

COMMENT ON COLUMN public.empleados_fichajes.registro_manual IS
  'true si la entrada fue cargada a mano por un admin en vez de fichada por QR.';
COMMENT ON COLUMN public.empleados_fichajes.registrado_por IS
  'Usuario que cargó el fichaje manual. NULL en los fichajes por QR.';

COMMIT;

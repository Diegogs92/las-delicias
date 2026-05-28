-- Persiste el desglose por alícuota IVA enviado a ARCA al solicitar el CAE.
-- Formato: [{ id: number, rate: number, baseImp: number, importe: number }]
-- NULL para facturas previas al fix multi-alícuota (todas con una sola alícuota
-- hardcodeada). Se usa al emitir Notas de Crédito para mantener consistencia
-- con la factura original.
ALTER TABLE public.fanzolato_facturas
  ADD COLUMN IF NOT EXISTS alicuotas_detalle JSONB;

-- Forzar recarga del schema cache de PostgREST tras crear tabla sandwiches
-- Date: 2025-03-12

NOTIFY pgrst, 'reload schema';

-- ROLLBACK (usar solo si hay que deshacer la carga completa)
-- Marca de carga: CARGA_INICIAL_REVENTA_2026-03-09

begin;

delete from public.reventa_pagos_ajustes
where nota = 'CARGA_INICIAL_REVENTA_2026-03-09';

-- revisar cantidad borrada
select count(*) as restantes
from public.reventa_pagos_ajustes
where nota = 'CARGA_INICIAL_REVENTA_2026-03-09';

commit;

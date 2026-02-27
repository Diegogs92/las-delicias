import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

const SETTINGS_AUTHOR_USER = 'tienda_virtual_config';
const SETTINGS_PREFIX = 'TV_CONFIG:';
const DEFAULT_SETTINGS = {
  deliveryCost: 0,
};

const parseSettings = (raw: string) => {
  if (!raw.startsWith(SETTINGS_PREFIX)) return null;
  try {
    const payload = JSON.parse(raw.slice(SETTINGS_PREFIX.length));
    const deliveryCost = Math.max(0, Math.round(Number(payload?.deliveryCost || 0)));
    return { deliveryCost };
  } catch {
    return null;
  }
};

const encodeSettings = (deliveryCost: number) =>
  `${SETTINGS_PREFIX}${JSON.stringify({ deliveryCost: Math.max(0, Math.round(deliveryCost)) })}`;

export const getTiendaVirtualSettings = async () => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase as any)
    .from('comentarios')
    .select('id, mensaje, created_at')
    .eq('autor_usuario', SETTINGS_AUTHOR_USER)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (!data) return DEFAULT_SETTINGS;
  const parsed = parseSettings(String(data.mensaje || ''));
  return parsed ?? DEFAULT_SETTINGS;
};

export const setTiendaVirtualDeliveryCost = async (deliveryCost: number) => {
  const supabase = getSupabaseAdmin();
  const safeDeliveryCost = Math.max(0, Math.round(Number(deliveryCost || 0)));
  const payload = {
    mensaje: encodeSettings(safeDeliveryCost),
    autor_nombre: 'tv_config',
    autor_usuario: SETTINGS_AUTHOR_USER,
  };

  const { data: latest, error: latestError } = await (supabase as any)
    .from('comentarios')
    .select('id')
    .eq('autor_usuario', SETTINGS_AUTHOR_USER)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) throw new Error(latestError.message);

  if (latest?.id) {
    const { error } = await (supabase as any).from('comentarios').update(payload).eq('id', latest.id);
    if (error) throw new Error(error.message);
    return { deliveryCost: safeDeliveryCost };
  }

  const { error } = await (supabase as any).from('comentarios').insert([payload]);
  if (error) throw new Error(error.message);
  return { deliveryCost: safeDeliveryCost };
};

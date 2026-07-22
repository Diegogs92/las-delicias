import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

const SETTINGS_AUTHOR_USER = 'tienda_virtual_config';
const SETTINGS_PREFIX = 'TV_CONFIG:';
const DEFAULT_SETTINGS = {
  deliveryCost: 0,
  whatsappPhone: '+543812011518',
  transferAlias: 'DELICIAS.TIENDA',
  enabled: true,
};

export type TiendaVirtualSettings = typeof DEFAULT_SETTINGS;

const parseSettings = (raw: string): TiendaVirtualSettings | null => {
  if (!raw.startsWith(SETTINGS_PREFIX)) return null;
  try {
    const payload = JSON.parse(raw.slice(SETTINGS_PREFIX.length));
    const deliveryCost = Math.max(0, Math.round(Number(payload?.deliveryCost || 0)));
    const whatsappPhone = String(payload?.whatsappPhone || DEFAULT_SETTINGS.whatsappPhone).trim();
    const transferAlias = String(payload?.transferAlias || DEFAULT_SETTINGS.transferAlias).trim();
    const enabled = payload?.enabled === undefined ? DEFAULT_SETTINGS.enabled : Boolean(payload.enabled);
    return { deliveryCost, whatsappPhone, transferAlias, enabled };
  } catch {
    return null;
  }
};

const encodeSettings = (settings: TiendaVirtualSettings) =>
  `${SETTINGS_PREFIX}${JSON.stringify(settings)}`;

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

export const setTiendaVirtualSettings = async (updates: Partial<TiendaVirtualSettings>) => {
  const supabase = getSupabaseAdmin();
  const current = await getTiendaVirtualSettings();
  const next: TiendaVirtualSettings = {
    deliveryCost: updates.deliveryCost !== undefined
      ? Math.max(0, Math.round(Number(updates.deliveryCost || 0)))
      : current.deliveryCost,
    whatsappPhone: updates.whatsappPhone !== undefined
      ? String(updates.whatsappPhone).trim() || current.whatsappPhone
      : current.whatsappPhone,
    transferAlias: updates.transferAlias !== undefined
      ? String(updates.transferAlias).trim() || current.transferAlias
      : current.transferAlias,
    enabled: updates.enabled !== undefined ? Boolean(updates.enabled) : current.enabled,
  };
  const payload = {
    mensaje: encodeSettings(next),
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
    return next;
  }

  const { error } = await (supabase as any).from('comentarios').insert([payload]);
  if (error) throw new Error(error.message);
  return next;
};

/** @deprecated use setTiendaVirtualSettings */
export const setTiendaVirtualDeliveryCost = (deliveryCost: number) =>
  setTiendaVirtualSettings({ deliveryCost });

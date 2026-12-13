import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export function getSupabaseAnonClient(accessToken: string): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) {
    throw new Error('Supabase URL / anon key не настроены на сервере');
  }

  return createClient(url, anon, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function requireUser(
  accessToken: string
): Promise<{ supabase: SupabaseClient; user: User }> {
  const supabase = getSupabaseAnonClient(accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) {
    throw Object.assign(new Error('Нужна авторизация'), { status: 401 });
  }
  return { supabase, user: data.user };
}

export function extractBearer(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw) return null;
  const m = raw.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

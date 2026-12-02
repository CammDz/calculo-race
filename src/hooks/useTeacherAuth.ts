import { useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';

export interface TeacherUser {
  id: string;
  email: string;
}

/** Auth del profesor con Supabase Auth. */
export function useTeacherAuth() {
  const [user, setUser] = useState<TeacherUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setLoading(false);
      return;
    }
    let active = true;
    let version = 0;
    async function refresh() {
      const request = ++version;
      try {
        const { data } = await sb!.auth.getUser();
        const u = data.user;
        const membership = u ? await sb!.from('game_admins').select('user_id').eq('user_id', u.id).maybeSingle() : null;
        if (active && request === version) {
          setUser(u && membership?.data ? { id: u.id, email: u.email ?? '' } : null);
          setLoading(false);
        }
      } catch {
        if (active && request === version) { setUser(null); setLoading(false); }
      }
    }
    void refresh();
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      if (!session) { ++version; setUser(null); setLoading(false); }
      else window.setTimeout(() => { if (active) void refresh(); }, 0);
    });
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { active = false; sub.subscription.unsubscribe(); window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  async function signIn(email: string, password: string): Promise<string | null> {
    const sb = getSupabase();
    if (!sb) return 'Servicio no disponible. Intenta de nuevo en unos minutos.';
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) return 'Credenciales inválidas o cuenta inexistente.';
    const { data: membership, error: membershipError } = await sb.from('game_admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
    if (membershipError || !membership) {
      await sb.auth.signOut();
      return 'Esta cuenta no tiene acceso de administrador.';
    }
    setUser({ id: data.user.id, email: data.user.email ?? '' });
    return null;
  }

  async function signOut(): Promise<void> {
    const sb = getSupabase();
    if (!sb) {
      setUser(null);
      return;
    }
    await sb.auth.signOut();
    setUser(null);
  }

  return { user, loading, signIn, signOut };
}

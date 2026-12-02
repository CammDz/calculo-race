import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Inicia sesión para continuar.' }, 401);
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: identity, error: authError } = await sb.auth.getUser(authorization.slice(7));
    if (authError || !identity.user) return json({ error: 'Sesión inválida. Vuelve a iniciar sesión.' }, 401);
    const callerId = identity.user.id;
    const { data: member, error: memberError } = await sb.from('game_admins').select('user_id').eq('user_id', callerId).maybeSingle();
    if (memberError) return json({ error: 'No se pudieron verificar los permisos.' }, 503);
    if (!member) return json({ error: 'No tienes permiso de administrador.' }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: 'Solicitud inválida.' }, 400); }
    if (!body || typeof body !== 'object') return json({ error: 'Solicitud inválida.' }, 400);
    if (body.action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
        return json({ error: 'Escribe un correo válido y una contraseña de 12 a 128 caracteres.' }, 400);
      }
      const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !created.user) return json({ error: 'No se pudo crear la cuenta. Revisa si el correo ya existe y los requisitos de contraseña.' }, 400);
      // Recheck caller in the same database transaction that grants access.
      const { error: grantError } = await sb.rpc('grant_game_admin', { caller_id: callerId, target_id: created.user.id });
      if (grantError) {
        await sb.auth.admin.deleteUser(created.user.id);
        return json({ error: 'No se pudo asignar el acceso de administrador.' }, 409);
      }
    } else if (body.action === 'remove') {
      if (typeof body.userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId)) return json({ error: 'Usuario inválido.' }, 400);
      if (body.userId === callerId) return json({ error: 'No puedes eliminar tu propio acceso.' }, 409);
      const { error } = await sb.rpc('remove_game_admin', { caller_id: callerId, target_id: body.userId });
      if (error) return json({ error: 'No se pudo eliminar el acceso. Actualiza la lista y revisa tus permisos.' }, 409);
    } else if (body.action !== 'list') return json({ error: 'Acción inválida.' }, 400);
    const { data: admins, error } = await sb.from('game_admins').select('user_id,created_at,profiles!inner(email)').order('created_at');
    if (error) throw error;
    return json({ admins: (admins ?? []).map((row) => ({ id: row.user_id, email: (row.profiles as unknown as { email: string }).email, created_at: row.created_at })) });
  } catch {
    return json({ error: 'No se pudo completar la operación. Intenta de nuevo.' }, 500);
  }
});

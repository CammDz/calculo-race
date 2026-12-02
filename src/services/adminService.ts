import { requireSupabase } from '../lib/supabase';

export interface AdminAccount { id: string; email: string; created_at: string }

export async function manageAdmins(body: { action: 'list' | 'create' | 'remove'; email?: string; password?: string; userId?: string }): Promise<AdminAccount[]> {
  const { data, error } = await requireSupabase().functions.invoke('manage-admins', { body });
  if (error) {
    let message = 'No se pudo completar la operación. Intenta de nuevo.';
    if (error.context instanceof Response) {
      const result = await error.context.json().catch(() => null);
      if (typeof result?.error === 'string') message = result.error;
    }
    throw new Error(message);
  }
  if (!Array.isArray(data?.admins)) throw new Error('Respuesta inválida del servidor.');
  return data.admins;
}

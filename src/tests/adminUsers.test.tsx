import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import { manageAdmins } from '../services/adminService';

vi.mock('../services/adminService', () => ({ manageAdmins: vi.fn() }));
vi.mock('../hooks/useTeacherAuth', () => ({ useTeacherAuth: () => ({ user: { id: 'self', email: 'owner@example.com' }, loading: false }) }));
const accounts = [
  { id: 'self', email: 'owner@example.com', created_at: '2026-12-02' },
  { id: 'other', email: 'teacher@example.com', created_at: '2026-12-02' },
];
const mockManage = vi.mocked(manageAdmins);
const open = () => render(<MemoryRouter><AdminUsersPage /></MemoryRouter>);
beforeEach(() => { vi.resetAllMocks(); mockManage.mockResolvedValue(accounts); });
afterEach(cleanup);

describe('gestión de administradores', () => {
  it('protege el acceso propio y exige confirmación antes de eliminar otro', async () => {
    const user = userEvent.setup(); open();
    const self = await screen.findByText('owner@example.com (tú)');
    expect(within(self.closest('li')!).getByRole('button')).toBeDisabled();
    await user.click(within(screen.getByText('teacher@example.com').closest('li')!).getByRole('button'));
    expect(mockManage).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('button', { name: 'Confirmar eliminación' })).not.toBeInTheDocument();
    await user.click(within(screen.getByText('teacher@example.com').closest('li')!).getByRole('button'));
    mockManage.mockResolvedValueOnce([accounts[0]]);
    await user.click(screen.getByRole('button', { name: 'Confirmar eliminación' }));
    await waitFor(() => expect(mockManage).toHaveBeenLastCalledWith({ action: 'remove', userId: 'other' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Sus partidas se conservan');
  });
  it('crea una cuenta y limpia la contraseña al finalizar', async () => {
    const user = userEvent.setup(); open();
    await screen.findByText('owner@example.com (tú)');
    await user.type(screen.getByLabelText('Correo electrónico'), 'new@example.com');
    await user.type(screen.getByLabelText(/Contraseña inicial/), 'secure-password-123');
    await user.click(screen.getByRole('button', { name: 'Crear administrador' }));
    await waitFor(() => expect(mockManage).toHaveBeenLastCalledWith({ action: 'create', email: 'new@example.com', password: 'secure-password-123' }));
    expect(screen.getByLabelText(/Contraseña inicial/)).toHaveValue('');
  });
  it('muestra el error del servidor sin anunciar éxito', async () => {
    const user = userEvent.setup(); open();
    await screen.findByText('owner@example.com (tú)');
    await user.type(screen.getByLabelText('Correo electrónico'), 'new@example.com');
    await user.type(screen.getByLabelText(/Contraseña inicial/), 'secure-password-123');
    mockManage.mockRejectedValueOnce(new Error('No tienes permiso de administrador.'));
    await user.click(screen.getByRole('button', { name: 'Crear administrador' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

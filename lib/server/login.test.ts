import { describe, expect, it, vi } from 'vitest';
import { hashSync } from 'bcryptjs';
import { verificarCredenciales, type EmpleadoLogin } from './login';

const HASH = hashSync('secreta', 4);

const empleado = (extra: Partial<EmpleadoLogin> = {}): EmpleadoLogin => ({
  id: 'emp-1',
  nombre: 'Juan',
  usuario: 'juan',
  password_hash: HASH,
  rol: 'salon',
  sucursal: 'CC',
  ...extra,
});

describe('verificarCredenciales', () => {
  it('el admin fijo entra sin consultar empleados', async () => {
    const buscar = vi.fn();
    expect(await verificarCredenciales(' Admin ', 'delicias-admin ', buscar)).toEqual({
      role: 'admin',
      name: 'Administrador',
      username: 'admin',
    });
    expect(buscar).not.toHaveBeenCalled();
  });

  it('el admin con clave incorrecta cae a empleados', async () => {
    const buscar = vi.fn().mockResolvedValue(null);
    expect(await verificarCredenciales('admin', 'otra', buscar)).toBeNull();
    expect(buscar).toHaveBeenCalledWith('admin');
  });

  it('un empleado con clave correcta entra con el rol migrado', async () => {
    const buscar = vi.fn().mockResolvedValue(empleado());
    expect(await verificarCredenciales('JUAN', 'secreta', buscar)).toEqual({
      role: 'tienda_virtual',
      name: 'Juan',
      username: 'juan',
      employeeId: 'emp-1',
      sucursal: 'CC',
    });
    expect(buscar).toHaveBeenCalledWith('juan');
  });

  it('dgarcias entra como developer', async () => {
    const buscar = vi.fn().mockResolvedValue(empleado({ usuario: 'dgarcias', rol: 'empleado' }));
    expect(await verificarCredenciales('dgarcias', 'secreta', buscar)).toMatchObject({ role: 'developer' });
  });

  it('clave incorrecta no entra', async () => {
    const buscar = vi.fn().mockResolvedValue(empleado());
    expect(await verificarCredenciales('juan', 'mala', buscar)).toBeNull();
  });

  it('usuario inexistente o sin clave cargada no entra', async () => {
    expect(await verificarCredenciales('nadie', 'x', vi.fn().mockResolvedValue(null))).toBeNull();
    expect(
      await verificarCredenciales('juan', 'secreta', vi.fn().mockResolvedValue(empleado({ password_hash: null })))
    ).toBeNull();
  });

  it('campos vacios no consultan nada', async () => {
    const buscar = vi.fn();
    expect(await verificarCredenciales('  ', 'x', buscar)).toBeNull();
    expect(await verificarCredenciales('juan', '   ', buscar)).toBeNull();
    expect(buscar).not.toHaveBeenCalled();
  });

  it('sin sucursal queda null', async () => {
    const buscar = vi.fn().mockResolvedValue(empleado({ sucursal: null }));
    expect(await verificarCredenciales('juan', 'secreta', buscar)).toMatchObject({ sucursal: null });
  });
});

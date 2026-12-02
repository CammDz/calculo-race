# Gestión de administradores

En el panel, abre **Administrar usuarios** (`/admin/usuarios`). Permite crear
cuentas con correo y contraseña inicial y eliminar el acceso de otros
administradores. Eliminar acceso conserva la cuenta y el historial de partidas;
no elimina datos de Supabase Auth. No se permite eliminar el acceso propio.

## Instalación

1. Revisar y ejecutar `supabase/migrations/20261202214017_admin_management.sql`
   después de las migraciones 001–005. La migración conserva como administradores
   los profesores con perfil y correo confirmado existentes al ejecutarla.
   Las cuentas creadas posteriormente en Auth no reciben este permiso por sí solas.
2. Desplegar `manage-admins` con verificación JWT activada. La función además
   valida el usuario con Auth y consulta su pertenencia actual a `game_admins`.
3. Configurar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, compilar con
   `npm ci` y `npm run build` y publicar `dist/` en el alojamiento actual.
   Las credenciales privadas solo se usan en la función de servidor.
4. Verificar con un administrador real: listar, crear un administrador de prueba,
   iniciar sesión con esa cuenta y quitarle el permiso desde la cuenta original.
   La cuenta retirada debe perder tanto el panel como las escrituras directas.

## Permisos y conservación de datos

- `game_admins` solo permite al cliente consultar su propia pertenencia.
- Las altas y bajas pasan por funciones SQL invocables solo por `service_role`.
  Serializan los cambios y comprueban el permiso del solicitante bajo bloqueo.
- Las políticas restrictivas de las seis tablas existentes impiden que un
  administrador retirado siga operando con un JWT anterior. Las políticas de
  estudiantes anónimos siguen aplicándose.
- La escritura directa de perfiles se reserva al servidor para que un cliente
  no pueda falsear el correo mostrado en la lista de administradores.
- La migración se ejecuta una vez; no se debe repetir la carga inicial de roles
  después de retirar administradores.

## Validación realizada

Compilación de producción y 80 pruebas de Vitest aprobadas, incluidas las pruebas
de la interfaz de administración. Estas pruebas no sustituyen la comprobación
integrada de Auth, RLS y la función desplegada en Supabase.

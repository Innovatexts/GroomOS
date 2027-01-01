# GroomOS

Aplicación web para barberías (Colombia: COP, America/Bogota).

| Carpeta     | Contenido                                       |
|-------------|-------------------------------------------------|
| `frontend/` | Interfaz web (Next.js + TypeScript)             |
| `backend/`  | API (Fastify), reglas de negocio y migraciones  |
| `shared/`   | Tipos y validaciones usados por ambos           |
| `docs/`     | Diseño y decisiones, una carpeta por etapa      |

## Empezar

Se necesita Node.js 24 y Docker Desktop encendido.

1. `git clone https://github.com/Innovatexts/GroomOS.git` y entrar a la carpeta.
2. Copiar `.env.example` a `.env`. Si ya lo tenías, agrega las variables nuevas.
3. `npm install`
4. `npm run db:iniciar`: enciende PostgreSQL y el buzón de correo.
5. `npm run db:migrar`: crea las tablas.
6. `npm run db:ejemplo`: crea barberías y cuentas inventadas, y muestra con qué ingresar.
7. `npm run dev`: abre la aplicación en http://localhost:3000.

Los correos que envía la aplicación no salen a internet: se leen en http://localhost:8025.

## Registrar una barbería

Lo hace el equipo, desde la terminal. La aplicación no tiene registro público.

- `npm run barberia:crear`: pregunta los datos, crea la barbería y le envía la invitación al dueño.
- `npm run barberia:reenviar`: envía otra invitación al dueño, si la primera venció (7 días) o si el correo quedó mal escrito. El enlace anterior deja de servir.

## Pruebas

| Comando | Qué revisa |
|---|---|
| `npm test` | Reglas de la base y del servidor. Usa una base aparte, `barberia_pruebas`, que se recrea cada vez |
| `npm run test:e2e` | La aplicación en el navegador, en tamaño celular y computador, con su propia base (`barberia_e2e`). La primera vez: `npx playwright install chromium` |
| `npm run lint`, `npm run tipos`, `npm run formato:revisar` | Calidad del código |

## Cambiar la base de datos

1. Crear un archivo nuevo en `backend/migrations`, con la fecha y hora al inicio del nombre. Una migración ya aplicada no se edita.
2. Si la tabla es de negocio: columna `barberia_id`, regla de acceso por fila y permisos. Las pruebas fallan si falta la regla.
3. `npm run db:migrar` y `npm run db:tipos`.

El servidor consulta datos de negocio solo dentro de `enBarberia(...)`, en `backend/src/shared/db.ts`.

## Agregar una ruta al servidor

1. Declarar quién puede usarla: `{ config: { acceso: 'servicios.editar' } }`. Sin eso el servidor no arranca. Los permisos y sus roles están en `shared/src/permisos.ts`.
2. Validar la entrada con `validar(esquema, peticion.body)`. El esquema va en `shared/`.
3. Agregarla a la tabla de `backend/tests/permisos.test.ts`.
4. Si cambia precios, roles, accesos o datos de la barbería, dejar constancia con `registrarAccion(...)` en la misma transacción.

## Trabajar en equipo

Ramas, commits, Pull Requests y versiones: [CONTRIBUTING.md](CONTRIBUTING.md).

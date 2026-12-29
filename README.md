# barberia-app

Aplicación web para barberías (Colombia: COP, America/Bogota).

| Carpeta     | Contenido                                       |
|-------------|-------------------------------------------------|
| `frontend/` | Interfaz web (Next.js + TypeScript)             |
| `backend/`  | API (Fastify), reglas de negocio y migraciones  |
| `shared/`   | Tipos y validaciones usados por ambos           |
| `docs/`     | Diseño y decisiones, una carpeta por etapa      |

## Empezar

Se necesita Node.js 24 y Docker Desktop encendido.

1. Copiar `.env.example` a `.env`.
2. `npm install`
3. `npm run db:iniciar`: enciende PostgreSQL.
4. `npm run db:migrar`: crea las tablas.
5. `npm run dev`: abre la aplicación en http://localhost:3000.

## Pruebas

| Comando | Qué revisa |
|---|---|
| `npm test` | Reglas de la base y del servidor. Usa una base aparte, `barberia_pruebas`, que se recrea cada vez |
| `npm run test:e2e` | La aplicación en el navegador, en tamaño celular y computador. La primera vez: `npx playwright install chromium` |
| `npm run lint`, `npm run tipos`, `npm run formato:revisar` | Calidad del código |

## Cambiar la base de datos

1. Crear un archivo nuevo en `backend/migrations`, con la fecha y hora al inicio del nombre. Una migración ya aplicada no se edita.
2. Si la tabla es de negocio: columna `barberia_id`, regla de acceso por fila y permisos. Las pruebas fallan si falta la regla.
3. `npm run db:migrar` y `npm run db:tipos`.

El servidor consulta datos de negocio solo dentro de `enBarberia(...)`, en `backend/src/shared/db.ts`.

## Git

- Nadie sube directo a `main` ni a `develop`: todo entra por Pull Request, con una aprobación y las pruebas en verde.
- Ramas: `feature/RF-XXX-descripcion`.
- Commits: `feat|fix|docs|test|refactor|chore(modulo): descripción (RF-XXX)`.

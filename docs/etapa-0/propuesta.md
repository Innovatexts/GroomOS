# Etapa 0: propuesta para aprobar

Estado: **pendiente de aprobación**. No hay código de la aplicación todavía.
El SQL completo está en [esquema.sql](esquema.sql).

## 1. Tecnologías

| Parte | Propuesta | Razón |
|---|---|---|
| Frontend | Next.js + TypeScript | Lo pide la guía |
| Backend | Fastify + TypeScript | **Cambia la guía**, que ponía el servidor dentro de Next.js. Es consecuencia de separar front y back |
| Acceso | Sesiones propias en PostgreSQL, argon2id | **Cambia la guía** (Supabase Auth o Auth.js). Auth.js está pensado para vivir dentro de Next.js, y aquí el acceso lo controla el backend |
| Base de datos | PostgreSQL, migraciones en SQL | Las reglas de solape y de acceso por fila se escriben en SQL |
| Consultas | Kysely | Consultas con tipos y siempre parametrizadas |
| Validación | Zod, en `shared/` | El mismo esquema valida el formulario y el endpoint |
| Pruebas | Vitest, Playwright, GitHub Actions | Lo pide la guía |

El navegador solo habla con el dominio del frontend: Next.js reenvía `/api/*` al backend.
Así las cookies son de un solo sitio (`httpOnly`, `secure`, `sameSite=lax`) y no hace falta CORS.

## 2. Base de datos: 24 tablas

| Grupo | Tablas |
|---|---|
| Cuentas | `usuarios`, `sesiones`, `tokens_usuario`, `intentos_acceso` |
| Barbería | `barberias`, `sedes`, `roles_usuario`, `servicios`, `personal`, `personal_servicios`, `disponibilidad`, `bloqueos` |
| Clientes | `clientes`, `avisos_privacidad`, `consentimientos` |
| Turnos | `citas`, `fila_virtual` |
| Dinero | `medios_pago`, `turnos_caja`, `cierres_caja`, `ventas`, `venta_items`, `movimientos_caja` |
| Control | `auditoria` |

Puntos que conviene revisar:

- **`usuarios` no tiene `barberia_id`.** Una persona puede ser cliente de una barbería y barbero en otra con el mismo correo. La relación con cada barbería está en `roles_usuario`. Tampoco lo tienen `tokens_usuario` ni `intentos_acceso`.
- **Un servicio por cita.** "Corte + barba" se crea como un servicio con su duración y precio. Al cobrar sí se pueden agregar varios servicios.
- **La posición en la fila no se guarda, se calcula.** Así no hay que renumerar cuando alguien se va.
- **Quien se atiende desde la fila genera una cita**, para que su tiempo también ocupe la agenda.
- **Dinero en pesos enteros**, sin decimales.
- **Un turno de caja cerrado no se modifica.** Un error de un turno cerrado se corrige con un movimiento contrario en el turno actual (`corrige_id`), no anulando el original.

### Cómo se cumplen tus reglas de datos

| Regla | Dónde se garantiza |
|---|---|
| Una barbería no ve datos de otra | Acceso por fila (RLS) en las 20 tablas de negocio, más claves foráneas que incluyen `barberia_id` |
| No se borran citas ni dinero | El servidor no tiene permiso de `DELETE` |
| Anular exige motivo y usuario | Restricción `CHECK`; una anulación no se puede deshacer |
| El valor de un movimiento no cambia | El servidor solo puede escribir las columnas de anulación |
| Precio y nombre se copian | Columnas propias en `citas` y `venta_items` |
| Un barbero no tiene citas solapadas | Restricción de exclusión por rango de tiempo |

Los bloqueos (ausencias, festivos) y el horario base los valida el servidor al reservar, no una restricción de la base.

## 3. Acceso por barbería

1. El servidor lee la cookie de sesión y obtiene usuario y barbería. La barbería nunca se toma de lo que envía el navegador.
2. Verifica que el usuario tenga un rol activo en esa barbería y que el rol permita la acción.
3. Abre una transacción con esa barbería fijada. PostgreSQL oculta todo lo demás.

Si un programador olvida el paso 3, la consulta falla o devuelve cero filas; no muestra datos ajenos.

La reserva web pública identifica la barbería por su dirección (`/b/nombre-barberia`) y solo muestra servicios, barberos y horas libres, nunca quién tiene las otras horas.

## 4. Roles

Un usuario puede tener varios roles: un dueño que también corta tiene `dueno` y `barbero`.

| Acción | Dueño | Recepción | Barbero | Cliente |
|---|:-:|:-:|:-:|:-:|
| Datos de la barbería, servicios, precios, personal, roles | ✔ | | | |
| Ver servicios y personal | ✔ | ✔ | ✔ | ✔ |
| Agenda de todos | ✔ | ✔ | | |
| Agenda propia | ✔ | ✔ | ✔ | |
| Crear, mover y cancelar citas | ✔ | ✔ | Las suyas | Las suyas |
| Marcar atendida o no asistió | ✔ | ✔ | Las suyas | |
| Bloquear horas | ✔ | ✔ | Las suyas | |
| Manejar la fila | ✔ | ✔ | Llamar a su siguiente | Entrar y salir |
| Clientes | ✔ | ✔ | Los de sus citas | Sus datos |
| Abrir caja, cobrar, registrar gastos, cerrar caja | ✔ | ✔ | | |
| Anular ventas y movimientos | ✔ | | | |
| Reportes | ✔ | Caja del día | Sus servicios | |
| Auditoría | ✔ | | | |

Un barbero que también cobra recibe además el rol `recepcion`.

## 5. Carpetas

```text
barberia-app/
├── backend/
│   ├── migrations/            SQL versionado
│   ├── src/
│   │   ├── config/            variables de entorno validadas
│   │   ├── shared/            conexión, transacción por barbería, errores, permisos
│   │   └── modules/
│   │       ├── auth/          cada módulo: rutas, servicio, consultas y pruebas
│   │       ├── barberias/  servicios/  personal/          Etapa 1
│   │       ├── citas/  fila/  disponibilidad/             Etapa 2
│   │       ├── caja/  ventas/                             Etapa 3
│   │       └── clientes/  reportes/                       Etapa 4
│   └── tests/                 aislamiento entre dos barberías
├── frontend/
│   ├── src/app/
│   │   ├── (acceso)/          ingresar, verificar correo, recuperar contraseña
│   │   ├── (panel)/           agenda, fila, caja, reportes, configuración
│   │   └── b/[slug]/          reserva web pública
│   ├── src/features/          un directorio por módulo, igual que el backend
│   ├── src/components/        botones, formularios, tablas
│   └── tests/e2e/             Playwright: reservar, cobrar, cerrar caja
├── shared/src/                esquemas Zod, roles y permisos
└── docs/                      una carpeta por etapa
```

## 6. Decisiones pendientes

No se implementa nada de esto sin confirmación.

| Código | Decisión | Efecto en el esquema | Recomendación |
|---|---|---|---|
| **P-29** | Quién registra la barbería | Ninguno | Que la registre el equipo, como propone el plan. En la v1 basta un comando interno |
| **P-10** | Facturación electrónica en la v1 | Tablas nuevas | Dejarla fuera. Confirmar con un contador si las barberías del piloto están obligadas a facturar |
| P-25 | Permisos con tres o más barberos sin dueño | Podría cambiar roles | Antes de vender a ese tipo de barbería |
| P-23, P-28 | Plazos, puesto en la fila y canal de aviso | Reglas y tabla de avisos | Antes de la Etapa 2 |
| P-09, P-30 | Esquema y frecuencia de pago a barberos | Tablas nuevas | Antes de la Etapa 3. `venta_items` ya guarda quién hizo cada servicio |
| P-18 | Medio de pago de las suscripciones | Tablas nuevas | Antes de vender |
| Plan Individual | $22.000 al mes para un barbero solo | Columna `plan`, hoy vacía | Antes de vender |

**P-29 y P-10 se necesitan antes de la Etapa 1**, según la guía.

## 7. Qué se comprobó

El esquema se aplicó en un PostgreSQL 19 temporal (PGlite) con dos barberías de prueba y pasó 35 comprobaciones: aislamiento, solapes, anulaciones, precios copiados, cierre de caja y permisos de borrado.

No se ha probado con varias conexiones a la vez ni en el servidor donde se va a alojar. Al aprobarse, estas comprobaciones pasan a ser pruebas automáticas del proyecto.

## 8. Qué falta para cerrar la Etapa 0

Del equipo:

- Texto de RF-001 a RF-030 y RNF-005.
- Entrevistas con barberías.
- Respuesta a P-29 y P-10.

Al aprobar esta propuesta:

1. Repositorio Git con `main` y `develop`.
2. Esquema como primera migración, con sus pruebas.
3. PostgreSQL local con Docker, TypeScript y revisión de código configurados.
4. GitHub Actions corriendo las pruebas en cada Pull Request.
5. Bocetos de las pantallas principales para celular.

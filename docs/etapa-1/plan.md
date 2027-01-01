# Etapa 1: plan

Estado: **aprobado el 29 de diciembre de 2026**. Cumple los [requerimientos](requerimientos.md).

## 1. Orden de trabajo

Cada módulo es una rama y un Pull Request.

| # | Módulo | Rama | Requerimientos |
|---|---|---|---|
| 1 | Acceso: sesiones, permisos y correo | `feature/E1-03-acceso` | E1-03, E1-04, E1-05, E1-06 |
| 2 | Registro de barberías e invitaciones | `feature/E1-01-registro` | E1-01, E1-02, E1-07, E1-12 |
| 3 | Servicios | `feature/E1-08-servicios` | E1-08 |
| 4 | Personal y roles | `feature/E1-09-personal` | E1-09, E1-10, E1-11 |

Al terminar los cuatro: versión `v0.1.0`.

## 2. Tablas

Se usan las de la Etapa 0, con **un cambio**: una tabla nueva, `invitaciones`.

**Por qué.** El esquema actual obliga a darle el rol a una persona antes de que acepte. Se comprobó en la base que eso deja al dueño de una barbería escribir el correo de cualquier persona registrada y ver su nombre y teléfono. Con la tabla nueva, la cuenta y los roles se crean solo al aceptar.

```sql
CREATE TABLE invitaciones (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id uuid NOT NULL REFERENCES barberias (id),
  personal_id uuid NOT NULL,
  correo      text NOT NULL CHECK (correo = lower(correo) AND correo LIKE '%_@_%'),
  roles       text[] NOT NULL CHECK (cardinality(roles) > 0 AND roles <@ ARRAY['dueno', 'barbero', 'recepcion']),
  token_hash  bytea NOT NULL UNIQUE,
  creado_por  uuid DEFAULT usuario_actual() REFERENCES usuarios (id), -- NULL: la creó el equipo
  creado_en   timestamptz NOT NULL DEFAULT now(),
  expira_en   timestamptz NOT NULL,
  aceptada_en timestamptz,
  anulada_en  timestamptz,
  CHECK (num_nonnulls(aceptada_en, anulada_en) <= 1),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id)
);
```

Lleva acceso por fila, una sola invitación pendiente por persona, y su correo y roles no se pueden cambiar después de enviada. `tokens_usuario` deja de tener el tipo `invitacion`. Este cambio ya se probó en PostgreSQL 18 sin guardarlo.

Todo el que trabaja en la barbería, incluido el dueño, tiene ficha en `personal`.

## 3. Endpoints

El navegador los llama con `/api` delante. Todos validan la entrada con Zod.

| Método y ruta | Para qué | Quién |
|---|---|---|
| `POST /sesion` | Ingresar | Público |
| `GET /sesion` | Usuario, barbería activa y roles | Con sesión |
| `PUT /sesion/barberia` | Cambiar de barbería | Con sesión |
| `DELETE /sesion` | Salir | Con sesión |
| `DELETE /sesiones` | Salir de todos los dispositivos | Con sesión |
| `POST /contrasena/olvido` | Pedir el enlace | Público |
| `POST /contrasena/restablecer` | Cambiarla con el enlace | Público |
| `PATCH /cuenta`, `PUT /cuenta/contrasena` | Mis datos y mi contraseña | Con sesión |
| `POST /invitaciones/consultar` | Ver quién invita | Público, con enlace |
| `POST /invitaciones/aceptar` | Aceptar | Público, con enlace |
| `GET /barberia` | Ver datos de la barbería | Equipo |
| `PATCH /barberia` | Editarlos | Dueño |
| `GET /servicios` | Lista de servicios | Equipo |
| `POST /servicios`, `PATCH /servicios/:id` | Crear, editar, activar o desactivar | Dueño |
| `GET /personal` | Lista del personal | Equipo; teléfonos y correos, solo el dueño |
| `POST /personal`, `PATCH /personal/:id` | Crear, editar, activar o desactivar | Dueño |
| `PUT /personal/:id/roles` | Cambiar roles | Dueño |
| `POST /personal/:id/invitacion` | Invitar o reenviar | Dueño |
| `DELETE /personal/:id/invitacion` | Anular la invitación | Dueño |

Comando interno: `npm run barberia:crear`. Y `npm run barberia:reenviar`, para cuando la invitación del dueño venza o su correo quede mal escrito.

Un registro de otra barbería responde "no encontrado", igual que uno que no existe.

## 4. Pantallas

Siguen los [bocetos](../etapa-0/bocetos.html).

| Pantalla | Quién | Contenido |
|---|---|---|
| Ingresar | Público | Correo, contraseña, "Olvidé mi contraseña" |
| Olvidé mi contraseña / Nueva contraseña | Público | Un campo cada una |
| Invitación | Público | Barbería, roles, y crear contraseña o ingresar |
| Elegir barbería | Quien tiene varias | Lista para tocar |
| Servicios | Equipo | Lista. El dueño agrega y edita |
| Personal | Equipo | Lista con roles y estado del acceso: sin cuenta, invitada, activa |
| Ficha de una persona | Dueño | Datos, servicios que hace, roles, invitar, desactivar |
| Datos de la barbería | Dueño | Formulario |
| Mi cuenta | Con sesión | Datos, contraseña, cerrar sesiones |

El menú muestra solo lo que ya existe y lo que el rol permite. Agenda, Fila y Caja aparecen cuando se construyan.

## 5. Seguridad

- **Cookie de sesión** `httpOnly`, `secure`, `sameSite=lax`, con un código al azar. En la base solo queda su hash.
- **Peticiones de otros sitios (CSRF):** además de `sameSite`, el servidor rechaza cambios que no vengan del dominio propio.
- **Enlaces por correo:** el código va después de `#`, así no queda en los registros de los servidores.
- **Límite de intentos:** 5 por correo y lugar en 15 minutos. Hay dos más amplios: 50 por lugar en 15 minutos, porque todo el equipo de una barbería comparte internet, y 50 por correo en 1 hora desde cualquier lugar. Quien quede bloqueado puede crear una contraseña nueva por correo.
- **IP del visitante:** en producción, el proxy que atiende al público debe escribir `X-Forwarded-For`. Sin eso, el límite por lugar cuenta a todos como uno solo. Revisarlo antes del piloto.
- **Roles leídos en cada petición**, no guardados en la cookie. Por eso quitar un acceso es inmediato.
- **Último dueño:** se verifica bloqueando el registro, para que dos cambios a la vez no dejen la barbería sin dueño.

## 6. Pruebas

| Tipo | Qué cubre |
|---|---|
| Permisos | Cada endpoint con cada rol y sin sesión, a partir de una sola tabla. Un endpoint nuevo sin fila en la tabla hace fallar la prueba |
| Aislamiento | Cada endpoint con un `id` de otra barbería |
| Acceso | Contraseña errada, bloqueo por intentos, sesión vencida, enlace usado, vencido o anulado |
| Reglas | Último dueño, dos cambios a la vez, nombre de servicio repetido, precio sin decimales |
| Privacidad | Invitar un correo registrado y uno que no lo está da la misma respuesta |
| Navegador | Aceptar invitación, ingresar, crear un servicio, invitar a un barbero y que el barbero no pueda editar. En celular y computador |
| Accesibilidad | Revisión automática de cada pantalla con axe |

## 7. Correo

Se envía por SMTP, que aceptan todos los proveedores. En desarrollo, los correos llegan a un buzón local (Mailpit, en Docker) y no salen a internet.

Antes del piloto, el equipo debe elegir un proveedor y tener un dominio propio para que los correos no caigan en spam. No bloquea la programación.

## 8. Valores que conviene confirmar

| Tema | Propuesta |
|---|---|
| Duración de la sesión | Se cierra tras 7 días sin uso y, en todo caso, a los 30. En un computador compartido hay que salir al terminar |
| Contraseña | 10 caracteres o más, sin exigir símbolos |
| Invitación | Vence a los 7 días |
| Teléfonos y correos del personal | Solo los ve el dueño |

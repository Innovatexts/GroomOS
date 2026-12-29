-- PROPUESTA de esquema, Etapa 0. Pendiente de aprobación: todavía no es una migración.
-- PostgreSQL 17 o superior. Dinero en pesos enteros (COP). Fechas en timestamptz (UTC en la base).

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------------
-- 1. Roles de la base de datos
-- ---------------------------------------------------------------------------
-- El servidor se conecta como app_login, que por sí solo no puede leer nada.
-- En cada transacción asume uno de los otros dos con SET LOCAL ROLE.
--   app_auth:     cuentas, sesiones y códigos. No ve citas ni dinero.
--   app_barberia: datos de UNA barbería, la indicada en app.barberia_id.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_auth') THEN
    CREATE ROLE app_auth NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_barberia') THEN
    CREATE ROLE app_barberia NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_login') THEN
    CREATE ROLE app_login LOGIN NOINHERIT; -- la contraseña se asigna por entorno
  END IF;
END $$;
GRANT app_auth, app_barberia TO app_login;

-- ---------------------------------------------------------------------------
-- 2. Funciones comunes
-- ---------------------------------------------------------------------------
-- Sin contexto devuelven NULL, y ninguna fila cumple la regla de acceso.
CREATE FUNCTION barberia_actual() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.barberia_id', true), '')::uuid $$;

CREATE FUNCTION usuario_actual() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.usuario_id', true), '')::uuid $$;

CREATE FUNCTION marcar_actualizado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;

-- Una anulación es definitiva.
CREATE FUNCTION proteger_anulado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.anulado_en IS NOT NULL THEN
    RAISE EXCEPTION 'El registro ya está anulado y no se puede modificar'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Cuentas y acceso (globales: una persona puede estar en varias barberías)
-- ---------------------------------------------------------------------------
CREATE TABLE usuarios (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correo               text NOT NULL UNIQUE CHECK (correo = lower(correo) AND correo LIKE '%_@_%'),
  nombre               text NOT NULL CHECK (btrim(nombre) <> ''),
  telefono             text,
  contrasena_hash      text,          -- argon2id; NULL mientras no acepte la invitación
  correo_verificado_en timestamptz,
  activo               boolean NOT NULL DEFAULT true,
  creado_en            timestamptz NOT NULL DEFAULT now(),
  actualizado_en       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE barberias (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                 text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre               text NOT NULL CHECK (btrim(nombre) <> ''),
  nit                  text,
  telefono             text,
  correo               text,
  ciudad               text,
  plan                 text,          -- PENDIENTE: P-18 y Plan Individual
  estado               text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'suspendida')),
  zona_horaria         text NOT NULL DEFAULT 'America/Bogota',
  moneda               text NOT NULL DEFAULT 'COP' CHECK (moneda = 'COP'),
  intervalo_agenda_min integer NOT NULL DEFAULT 15 CHECK (intervalo_agenda_min BETWEEN 5 AND 60),
  creado_en            timestamptz NOT NULL DEFAULT now(),
  actualizado_en       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sesiones (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuarios (id),
  barberia_id uuid REFERENCES barberias (id), -- barbería activa en esta sesión
  token_hash  bytea NOT NULL UNIQUE,          -- nunca el token en texto
  ip          inet,
  agente      text,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  expira_en   timestamptz NOT NULL,
  revocada_en timestamptz
);
CREATE INDEX ON sesiones (usuario_id);

CREATE TABLE tokens_usuario (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuarios (id),
  tipo        text NOT NULL CHECK (tipo IN ('verificar_correo', 'restablecer_contrasena', 'invitacion')),
  token_hash  bytea NOT NULL UNIQUE,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  expira_en   timestamptz NOT NULL,
  usado_en    timestamptz
);
CREATE INDEX ON tokens_usuario (usuario_id);

CREATE TABLE intentos_acceso (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  correo    text NOT NULL,
  ip        inet NOT NULL,
  exitoso   boolean NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON intentos_acceso (correo, creado_en);
CREATE INDEX ON intentos_acceso (ip, creado_en);

-- ---------------------------------------------------------------------------
-- 4. Configuración de la barbería
-- ---------------------------------------------------------------------------
-- UNIQUE (barberia_id, id) permite claves foráneas compuestas: la base rechaza,
-- por ejemplo, una cita de la barbería A con un barbero de la barbería B.
CREATE TABLE roles_usuario (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  usuario_id     uuid NOT NULL REFERENCES usuarios (id),
  rol            text NOT NULL CHECK (rol IN ('dueno', 'barbero', 'recepcion', 'cliente')),
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, usuario_id, rol)
);
CREATE INDEX ON roles_usuario (usuario_id);

CREATE TABLE sedes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  nombre         text NOT NULL,
  direccion      text,
  telefono       text,
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id)
);

CREATE TABLE servicios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  nombre         text NOT NULL CHECK (btrim(nombre) <> ''),
  descripcion    text,
  duracion_min   integer NOT NULL CHECK (duracion_min BETWEEN 5 AND 480),
  precio         integer NOT NULL CHECK (precio >= 0),
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id)
);
CREATE UNIQUE INDEX servicios_nombre_activo ON servicios (barberia_id, lower(nombre)) WHERE activo;

CREATE TABLE personal (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  sede_id        uuid NOT NULL,
  usuario_id     uuid REFERENCES usuarios (id), -- NULL: barbero sin cuenta propia
  nombre         text NOT NULL CHECK (btrim(nombre) <> ''),
  telefono       text,
  atiende        boolean NOT NULL DEFAULT true, -- false: recepción, no sale en la agenda
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id),
  UNIQUE (barberia_id, usuario_id),
  FOREIGN KEY (barberia_id, sede_id) REFERENCES sedes (barberia_id, id)
);

CREATE TABLE personal_servicios (
  barberia_id uuid NOT NULL REFERENCES barberias (id),
  personal_id uuid NOT NULL,
  servicio_id uuid NOT NULL,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (personal_id, servicio_id),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id),
  FOREIGN KEY (barberia_id, servicio_id) REFERENCES servicios (barberia_id, id)
);

-- Horario base semanal, en hora local de la barbería. 1 = lunes, 7 = domingo.
CREATE TABLE disponibilidad (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id uuid NOT NULL REFERENCES barberias (id),
  personal_id uuid NOT NULL,
  dia_semana  smallint NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_inicio time NOT NULL,
  hora_fin    time NOT NULL,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_fin > hora_inicio),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id),
  CONSTRAINT disponibilidad_sin_solape EXCLUDE USING gist (
    personal_id WITH =,
    dia_semana WITH =,
    tsrange(date '2000-01-01' + hora_inicio, date '2000-01-01' + hora_fin) WITH &&
  )
);

-- personal_id NULL: cierra toda la barbería (por ejemplo, un festivo).
CREATE TABLE bloqueos (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id      uuid NOT NULL REFERENCES barberias (id),
  personal_id      uuid,
  tipo             text NOT NULL CHECK (tipo IN ('ausencia', 'festivo', 'descanso', 'otro')),
  nota             text,
  inicio           timestamptz NOT NULL,
  fin              timestamptz NOT NULL,
  creado_por       uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  anulado_en       timestamptz,
  anulado_por      uuid REFERENCES usuarios (id),
  motivo_anulacion text,
  CHECK (fin > inicio),
  CHECK (num_nonnulls(anulado_en, anulado_por, nullif(btrim(motivo_anulacion), '')) IN (0, 3)),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id)
);
CREATE INDEX ON bloqueos USING gist (barberia_id, tstzrange(inicio, fin)) WHERE anulado_en IS NULL;

-- ---------------------------------------------------------------------------
-- 5. Clientes y datos personales (Ley 1581 de 2012)
-- ---------------------------------------------------------------------------
CREATE TABLE clientes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  usuario_id     uuid REFERENCES usuarios (id), -- NULL: cliente sin cuenta
  nombre         text NOT NULL CHECK (btrim(nombre) <> ''),
  telefono       text,
  correo         text,
  notas          text,
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id),
  UNIQUE (barberia_id, usuario_id)
);
CREATE INDEX ON clientes (barberia_id, telefono);

CREATE TABLE avisos_privacidad (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id   uuid NOT NULL REFERENCES barberias (id),
  version       integer NOT NULL CHECK (version > 0),
  texto         text NOT NULL,
  vigente_desde timestamptz NOT NULL DEFAULT now(),
  creado_en     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id),
  UNIQUE (barberia_id, version)
);

-- Guarda la prueba de la autorización: quién, cuándo, por qué canal y qué texto aceptó.
CREATE TABLE consentimientos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  cliente_id     uuid NOT NULL,
  aviso_id       uuid NOT NULL,
  finalidad      text NOT NULL CHECK (finalidad IN ('servicio', 'publicidad')),
  canal          text NOT NULL CHECK (canal IN ('web', 'recepcion')),
  ip             inet,
  registrado_por uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  otorgado_en    timestamptz NOT NULL DEFAULT now(),
  revocado_en    timestamptz,
  FOREIGN KEY (barberia_id, cliente_id) REFERENCES clientes (barberia_id, id),
  FOREIGN KEY (barberia_id, aviso_id) REFERENCES avisos_privacidad (barberia_id, id)
);
CREATE INDEX ON consentimientos (barberia_id, cliente_id);

-- ---------------------------------------------------------------------------
-- 6. Turnos
-- ---------------------------------------------------------------------------
CREATE TABLE citas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id      uuid NOT NULL REFERENCES barberias (id),
  sede_id          uuid NOT NULL,
  cliente_id       uuid,               -- NULL: visitante de la fila sin ficha
  personal_id      uuid NOT NULL,
  servicio_id      uuid NOT NULL,
  servicio_nombre  text NOT NULL,      -- copia al crear la cita
  precio           integer NOT NULL CHECK (precio >= 0), -- copia al crear la cita
  inicio           timestamptz NOT NULL,
  fin              timestamptz NOT NULL,
  estado           text NOT NULL DEFAULT 'pendiente'
                   CHECK (estado IN ('pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio')),
  origen           text NOT NULL CHECK (origen IN ('recepcion', 'web', 'fila')),
  nota             text,
  creado_por       uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  actualizado_en   timestamptz NOT NULL DEFAULT now(),
  anulado_en       timestamptz,
  anulado_por      uuid REFERENCES usuarios (id),
  motivo_anulacion text,
  UNIQUE (barberia_id, id),
  CHECK (fin > inicio),
  CHECK (cliente_id IS NOT NULL OR origen = 'fila'),
  CHECK (num_nonnulls(anulado_en, anulado_por, nullif(btrim(motivo_anulacion), '')) IN (0, 3)),
  CHECK ((estado = 'cancelada') = (anulado_en IS NOT NULL)),
  FOREIGN KEY (barberia_id, sede_id) REFERENCES sedes (barberia_id, id),
  FOREIGN KEY (barberia_id, cliente_id) REFERENCES clientes (barberia_id, id),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id),
  FOREIGN KEY (barberia_id, servicio_id) REFERENCES servicios (barberia_id, id),
  -- '[)': una cita puede empezar justo cuando termina la anterior.
  CONSTRAINT citas_sin_solape EXCLUDE USING gist (
    personal_id WITH =,
    tstzrange(inicio, fin, '[)') WITH &&
  ) WHERE (estado IN ('pendiente', 'confirmada', 'atendida'))
);
CREATE INDEX ON citas (barberia_id, inicio);
CREATE INDEX ON citas (barberia_id, cliente_id);

-- La posición no se guarda: se calcula ordenando por "orden" a quienes esperan.
-- PENDIENTE P-23 y P-28: qué pasa con el puesto de quien pierde su turno.
CREATE TABLE fila_virtual (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id       uuid NOT NULL REFERENCES barberias (id),
  sede_id           uuid NOT NULL,
  cliente_id        uuid,
  nombre_visitante  text,
  servicio_id       uuid NOT NULL,
  personal_id       uuid,              -- NULL: cualquier barbero
  cita_id           uuid,              -- se crea al pasar a la silla
  orden             bigint GENERATED BY DEFAULT AS IDENTITY,
  estado            text NOT NULL DEFAULT 'esperando'
                    CHECK (estado IN ('esperando', 'llamado', 'en_atencion', 'atendido', 'retirado')),
  llegada_en        timestamptz NOT NULL DEFAULT now(),
  creado_en         timestamptz NOT NULL DEFAULT now(),
  actualizado_en    timestamptz NOT NULL DEFAULT now(),
  CHECK (cliente_id IS NOT NULL OR btrim(nombre_visitante) <> ''),
  FOREIGN KEY (barberia_id, sede_id) REFERENCES sedes (barberia_id, id),
  FOREIGN KEY (barberia_id, cliente_id) REFERENCES clientes (barberia_id, id),
  FOREIGN KEY (barberia_id, servicio_id) REFERENCES servicios (barberia_id, id),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id),
  FOREIGN KEY (barberia_id, cita_id) REFERENCES citas (barberia_id, id)
);
CREATE INDEX ON fila_virtual (barberia_id, sede_id, orden) WHERE estado IN ('esperando', 'llamado');

-- ---------------------------------------------------------------------------
-- 7. Dinero
-- ---------------------------------------------------------------------------
CREATE TABLE medios_pago (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id    uuid NOT NULL REFERENCES barberias (id),
  nombre         text NOT NULL,        -- Efectivo, Nequi, Daviplata, Datáfono...
  es_efectivo    boolean NOT NULL DEFAULT false, -- solo el efectivo se cuenta al cerrar
  activo         boolean NOT NULL DEFAULT true,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barberia_id, id),
  UNIQUE (barberia_id, nombre)
);

CREATE TABLE turnos_caja (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id  uuid NOT NULL REFERENCES barberias (id),
  sede_id      uuid NOT NULL,
  base_inicial integer NOT NULL CHECK (base_inicial >= 0),
  abierto_por  uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  abierto_en   timestamptz NOT NULL DEFAULT now(),
  cerrado_en   timestamptz,
  UNIQUE (barberia_id, id),
  FOREIGN KEY (barberia_id, sede_id) REFERENCES sedes (barberia_id, id)
);
CREATE UNIQUE INDEX turnos_caja_uno_abierto ON turnos_caja (barberia_id, sede_id) WHERE cerrado_en IS NULL;

CREATE TABLE cierres_caja (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id       uuid NOT NULL REFERENCES barberias (id),
  turno_caja_id     uuid NOT NULL UNIQUE,
  efectivo_esperado integer NOT NULL,
  efectivo_contado  integer NOT NULL CHECK (efectivo_contado >= 0),
  diferencia        integer GENERATED ALWAYS AS (efectivo_contado - efectivo_esperado) STORED,
  observacion       text,
  cerrado_por       uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  creado_en         timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (barberia_id, turno_caja_id) REFERENCES turnos_caja (barberia_id, id)
);

CREATE TABLE ventas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id      uuid NOT NULL REFERENCES barberias (id),
  turno_caja_id    uuid NOT NULL,
  cita_id          uuid,
  cliente_id       uuid,
  total            integer NOT NULL CHECK (total >= 0),
  creado_por       uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  anulado_en       timestamptz,
  anulado_por      uuid REFERENCES usuarios (id),
  motivo_anulacion text,
  UNIQUE (barberia_id, id),
  CHECK (num_nonnulls(anulado_en, anulado_por, nullif(btrim(motivo_anulacion), '')) IN (0, 3)),
  FOREIGN KEY (barberia_id, turno_caja_id) REFERENCES turnos_caja (barberia_id, id),
  FOREIGN KEY (barberia_id, cita_id) REFERENCES citas (barberia_id, id),
  FOREIGN KEY (barberia_id, cliente_id) REFERENCES clientes (barberia_id, id)
);
CREATE INDEX ON ventas (barberia_id, creado_en);
CREATE UNIQUE INDEX ventas_cita_una_vez ON ventas (cita_id) WHERE anulado_en IS NULL;

CREATE TABLE venta_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id     uuid NOT NULL REFERENCES barberias (id),
  venta_id        uuid NOT NULL,
  servicio_id     uuid NOT NULL,
  personal_id     uuid NOT NULL,       -- quién hizo el servicio
  servicio_nombre text NOT NULL,       -- copia al vender
  precio          integer NOT NULL CHECK (precio >= 0), -- copia al vender
  creado_en       timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (barberia_id, venta_id) REFERENCES ventas (barberia_id, id),
  FOREIGN KEY (barberia_id, servicio_id) REFERENCES servicios (barberia_id, id),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id)
);
CREATE INDEX ON venta_items (barberia_id, venta_id);
CREATE INDEX ON venta_items (barberia_id, personal_id, creado_en);

-- Una venta pagada con dos medios genera dos entradas.
CREATE TABLE movimientos_caja (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id      uuid NOT NULL REFERENCES barberias (id),
  turno_caja_id    uuid NOT NULL,
  tipo             text NOT NULL CHECK (tipo IN ('entrada', 'gasto')),
  medio_pago_id    uuid NOT NULL,
  valor            integer NOT NULL CHECK (valor > 0),
  concepto         text NOT NULL CHECK (btrim(concepto) <> ''),
  venta_id         uuid,
  corrige_id       uuid,               -- corrección de un movimiento de un turno ya cerrado
  creado_por       uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  anulado_en       timestamptz,
  anulado_por      uuid REFERENCES usuarios (id),
  motivo_anulacion text,
  UNIQUE (barberia_id, id),
  CHECK (venta_id IS NULL OR tipo = 'entrada'),
  CHECK (num_nonnulls(anulado_en, anulado_por, nullif(btrim(motivo_anulacion), '')) IN (0, 3)),
  FOREIGN KEY (barberia_id, turno_caja_id) REFERENCES turnos_caja (barberia_id, id),
  FOREIGN KEY (barberia_id, medio_pago_id) REFERENCES medios_pago (barberia_id, id),
  FOREIGN KEY (barberia_id, venta_id) REFERENCES ventas (barberia_id, id),
  FOREIGN KEY (barberia_id, corrige_id) REFERENCES movimientos_caja (barberia_id, id)
);
CREATE INDEX ON movimientos_caja (barberia_id, creado_en);
CREATE INDEX ON movimientos_caja (turno_caja_id);

-- Ventas y movimientos solo se crean o anulan con el turno de caja abierto.
-- FOR SHARE evita que el turno se cierre mientras se registra el movimiento.
CREATE FUNCTION exigir_turno_abierto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cerrado timestamptz;
BEGIN
  SELECT cerrado_en INTO cerrado FROM turnos_caja
   WHERE id = NEW.turno_caja_id AND barberia_id = NEW.barberia_id
   FOR SHARE;
  IF cerrado IS NOT NULL THEN
    RAISE EXCEPTION 'El turno de caja está cerrado' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION cerrar_turno() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE turnos_caja SET cerrado_en = NEW.creado_en
   WHERE id = NEW.turno_caja_id AND barberia_id = NEW.barberia_id;
  RETURN NEW;
END $$;

CREATE FUNCTION proteger_turno_cerrado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cerrado_en IS NOT NULL THEN
    RAISE EXCEPTION 'Un turno de caja cerrado no se puede modificar' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER turno_abierto BEFORE INSERT OR UPDATE ON ventas
  FOR EACH ROW EXECUTE FUNCTION exigir_turno_abierto();
CREATE TRIGGER turno_abierto BEFORE INSERT OR UPDATE ON movimientos_caja
  FOR EACH ROW EXECUTE FUNCTION exigir_turno_abierto();
CREATE TRIGGER cerrar_turno AFTER INSERT ON cierres_caja
  FOR EACH ROW EXECUTE FUNCTION cerrar_turno();
CREATE TRIGGER turno_cerrado BEFORE UPDATE ON turnos_caja
  FOR EACH ROW EXECUTE FUNCTION proteger_turno_cerrado();

-- ---------------------------------------------------------------------------
-- 8. Auditoría
-- ---------------------------------------------------------------------------
CREATE TABLE auditoria (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barberia_id uuid NOT NULL REFERENCES barberias (id),
  usuario_id  uuid NOT NULL DEFAULT usuario_actual() REFERENCES usuarios (id),
  accion      text NOT NULL,           -- por ejemplo: servicio.cambiar_precio
  entidad     text NOT NULL,
  entidad_id  uuid,
  antes       jsonb,
  despues     jsonb,
  ip          inet,
  creado_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON auditoria (barberia_id, creado_en);

-- ---------------------------------------------------------------------------
-- 9. Disparadores comunes
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['usuarios', 'barberias', 'roles_usuario', 'sedes', 'servicios',
                           'personal', 'clientes', 'citas', 'fila_virtual', 'medios_pago'] LOOP
    EXECUTE format('CREATE TRIGGER actualizado BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION marcar_actualizado()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['bloqueos', 'citas', 'ventas', 'movimientos_caja'] LOOP
    EXECUTE format('CREATE TRIGGER anulado BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION proteger_anulado()', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 10. Acceso por fila (RLS): cada barbería solo ve y escribe lo suyo
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['roles_usuario', 'sedes', 'servicios', 'personal', 'personal_servicios',
                           'disponibilidad', 'bloqueos', 'clientes', 'avisos_privacidad',
                           'consentimientos', 'citas', 'fila_virtual', 'medios_pago', 'turnos_caja',
                           'cierres_caja', 'ventas', 'venta_items', 'movimientos_caja', 'auditoria'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY por_barberia ON %I
                    USING (barberia_id = barberia_actual())
                    WITH CHECK (barberia_id = barberia_actual())', t);
  END LOOP;
END $$;

ALTER TABLE barberias ENABLE ROW LEVEL SECURITY;
ALTER TABLE barberias FORCE ROW LEVEL SECURITY;
CREATE POLICY por_barberia ON barberias
  USING (id = barberia_actual()) WITH CHECK (id = barberia_actual());

ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY de_mi_barberia ON usuarios FOR SELECT TO app_barberia
  USING (EXISTS (SELECT FROM roles_usuario r
                  WHERE r.usuario_id = usuarios.id AND r.barberia_id = barberia_actual()));
CREATE POLICY acceso ON usuarios TO app_auth USING (true) WITH CHECK (true);

-- Al iniciar sesión todavía no hay barbería elegida: app_auth necesita ver en cuáles está la persona.
CREATE POLICY acceso ON barberias FOR SELECT TO app_auth USING (true);
CREATE POLICY acceso ON roles_usuario FOR SELECT TO app_auth USING (true);

-- ---------------------------------------------------------------------------
-- 11. Permisos. Lo que no aparece aquí está prohibido, incluido borrar.
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON usuarios, sesiones, tokens_usuario TO app_auth;
GRANT SELECT, INSERT, DELETE ON intentos_acceso TO app_auth; -- se depuran los viejos
GRANT SELECT ON roles_usuario TO app_auth;
GRANT SELECT (id, slug, nombre, estado) ON barberias TO app_auth;

GRANT SELECT (id, nombre, correo, telefono, activo) ON usuarios TO app_barberia; -- sin contrasena_hash
GRANT SELECT ON barberias TO app_barberia;
GRANT UPDATE (nombre, nit, telefono, correo, ciudad, intervalo_agenda_min) ON barberias TO app_barberia;

GRANT SELECT, INSERT, UPDATE ON roles_usuario, sedes, servicios, personal, clientes,
  citas, fila_virtual, medios_pago TO app_barberia;
GRANT SELECT, INSERT, DELETE ON personal_servicios, disponibilidad TO app_barberia;

GRANT SELECT, INSERT ON bloqueos, avisos_privacidad, consentimientos, turnos_caja, cierres_caja,
  ventas, venta_items, movimientos_caja, auditoria TO app_barberia;
GRANT UPDATE (revocado_en) ON consentimientos TO app_barberia;
GRANT UPDATE (cerrado_en) ON turnos_caja TO app_barberia;
-- Del dinero solo se puede escribir la anulación: el valor registrado no cambia nunca.
GRANT UPDATE (anulado_en, anulado_por, motivo_anulacion)
  ON bloqueos, ventas, movimientos_caja TO app_barberia;

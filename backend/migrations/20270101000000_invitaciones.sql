-- Invitaciones al equipo de una barbería (E1-02, E1-11).
-- La cuenta y los roles se crean solo cuando la persona acepta. Hasta entonces, quien
-- invita no ve ningún dato de la cuenta que pueda existir con ese correo.

CREATE TABLE invitaciones (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barberia_id uuid NOT NULL REFERENCES barberias (id),
  personal_id uuid NOT NULL,
  correo      text NOT NULL CHECK (correo = lower(correo) AND correo LIKE '%_@_%'),
  roles       text[] NOT NULL CHECK (cardinality(roles) > 0 AND roles <@ ARRAY['dueno', 'barbero', 'recepcion']),
  token_hash  bytea NOT NULL UNIQUE,  -- nunca el código en texto
  creado_por  uuid DEFAULT usuario_actual() REFERENCES usuarios (id), -- NULL: la creó el equipo de la plataforma
  creado_en   timestamptz NOT NULL DEFAULT now(),
  expira_en   timestamptz NOT NULL,
  aceptada_en timestamptz,
  anulada_en  timestamptz,
  CHECK (num_nonnulls(aceptada_en, anulada_en) <= 1),
  FOREIGN KEY (barberia_id, personal_id) REFERENCES personal (barberia_id, id)
);
-- Reenviar una invitación exige anular la anterior.
CREATE UNIQUE INDEX invitaciones_una_pendiente ON invitaciones (personal_id)
  WHERE aceptada_en IS NULL AND anulada_en IS NULL;

ALTER TABLE invitaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitaciones FORCE ROW LEVEL SECURITY;
CREATE POLICY por_barberia ON invitaciones
  USING (barberia_id = barberia_actual()) WITH CHECK (barberia_id = barberia_actual());
-- Una invitación aceptada o anulada no se vuelve a tocar.
CREATE POLICY definitiva ON invitaciones AS RESTRICTIVE FOR UPDATE
  USING (aceptada_en IS NULL AND anulada_en IS NULL) WITH CHECK (true);
-- Quien abre el enlace todavía no tiene barbería: se busca por el código.
CREATE POLICY acceso ON invitaciones FOR SELECT TO app_auth USING (true);

GRANT SELECT ON invitaciones TO app_auth;
-- Sin token_hash, y sin poder cambiar el correo ni los roles después de enviada.
GRANT SELECT (id, barberia_id, personal_id, correo, roles, creado_por, creado_en, expira_en,
              aceptada_en, anulada_en) ON invitaciones TO app_barberia;
GRANT INSERT, UPDATE (aceptada_en, anulada_en) ON invitaciones TO app_barberia;

-- Las invitaciones ya no usan esta tabla.
ALTER TABLE tokens_usuario
  DROP CONSTRAINT tokens_usuario_tipo_check,
  ADD CONSTRAINT tokens_usuario_tipo_check CHECK (tipo IN ('verificar_correo', 'restablecer_contrasena'));

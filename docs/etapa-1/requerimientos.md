# Etapa 1: requerimientos

Estado: **aprobados el 29 de diciembre de 2026**.

Redactados a partir de la guía y del diseño aprobado de la Etapa 0. Los códigos `E1-XX` son provisionales: la guía cita RF-001 a RF-030, pero no trae su texto, así que no se les asignó un RF para no inventar la correspondencia. Cuando aparezca la lista original, se anota el RF de cada uno.

## Requerimientos funcionales

### E1-01. Registrar una barbería
El equipo de la plataforma registra cada barbería con un comando interno (P-29).

- Pide nombre, dirección web (`/b/nombre`), ciudad, y nombre y correo del dueño.
- Crea la barbería, su sede principal y la ficha del dueño, y le envía la invitación.
- Si la dirección web ya existe o falta un dato, no crea nada y dice qué corregir.

### E1-02. Aceptar una invitación
Una persona invitada entra por el enlace de su correo.

- Ve qué barbería la invita y con qué roles antes de aceptar.
- Si no tiene cuenta, escribe su nombre y crea su contraseña. El correo queda verificado, porque el enlace llegó a él.
- Si ya tiene cuenta, ingresa con su contraseña de siempre y acepta.
- El enlace sirve una vez y vence a los 7 días. Si venció o fue anulado, la pantalla dice a quién pedir otro.

### E1-03. Ingresar y salir
- Se ingresa con correo y contraseña.
- Si algo falla, el mensaje es siempre el mismo: no revela si el correo está registrado.
- Tras 5 intentos fallidos con el mismo correo desde el mismo lugar, hay que esperar 15 minutos.
- La sesión se cierra tras 7 días sin uso, y en todo caso a los 30 días.
- Salir cierra la sesión en el servidor, no solo en el celular.

### E1-04. Recuperar la contraseña
- La persona escribe su correo y recibe un enlace que sirve una vez y vence en 1 hora.
- La respuesta es la misma exista o no la cuenta.
- Al cambiarla se cierran todas las sesiones abiertas.

### E1-05. Mi cuenta
- Cambiar nombre, teléfono y contraseña. Para la contraseña se pide la actual.
- Cerrar la sesión en todos los dispositivos.

### E1-06. Trabajar en varias barberías
- Quien pertenece a una sola entra directo. Quien pertenece a varias elige, y puede cambiar sin volver a ingresar.
- En cada barbería tiene solo los roles que esa barbería le dio.

### E1-07. Datos de la barbería
- El dueño edita nombre, NIT, teléfono, correo, ciudad y dirección.
- La dirección web y la moneda no se cambian desde la aplicación.

### E1-08. Servicios
- El dueño crea y edita servicios con nombre, descripción, duración (múltiplos de 5 minutos) y precio en pesos enteros.
- No puede haber dos servicios activos con el mismo nombre.
- Un servicio no se borra: se desactiva y se puede volver a activar.
- Todo el equipo ve los servicios; solo el dueño los cambia.

### E1-09. Personal
- El dueño agrega personas con nombre, teléfono, si atienden clientes y qué servicios hacen.
- Una persona puede estar en el personal sin tener cuenta.
- No se borra: se desactiva. Su historial se conserva.

### E1-10. Roles
- El dueño asigna a cada persona uno o varios roles: dueño, recepción, barbero.
- Un cambio de rol se aplica de inmediato, sin esperar a que la persona vuelva a ingresar.
- Siempre queda al menos un dueño activo.
- El rol cliente no se asigna aquí: llega con la Etapa 4.

### E1-11. Dar y quitar acceso
- El dueño invita por correo a una persona del personal, reenvía la invitación o la anula.
- Quien invita no ve ningún dato de la cuenta de la otra persona hasta que acepte.
- Al desactivar a alguien, pierde el acceso a esa barbería de inmediato. Su cuenta sigue sirviendo en otras.

### E1-12. Registro de acciones sensibles
- Queda guardado quién hizo qué y cuándo en: cambios de precio, de roles, de acceso y de datos de la barbería.
- La pantalla para consultarlo llega con los reportes, en la Etapa 4.

## Requerimientos no funcionales

| Código | Requerimiento | Cómo se comprueba |
|---|---|---|
| E1-N1 | Una barbería no ve ni cambia datos de otra | Prueba automática en cada endpoint |
| E1-N2 | Los permisos se verifican en el servidor | Prueba de cada endpoint con cada rol. Un endpoint sin permiso declarado impide arrancar |
| E1-N3 | Contraseñas con argon2id, de 10 caracteres o más. De enlaces y sesiones la base guarda solo el hash | Pruebas y revisión de la base |
| E1-N4 | Funciona en celular desde 360 px de ancho, con teclado y lector de pantalla (WCAG AA) | Playwright en tamaño celular y revisión automática de accesibilidad |
| E1-N5 | Los errores dicen qué corregir, en español, sin detalles técnicos | Pruebas y revisión |

## Fuera de esta etapa

- Horarios y ausencias del personal: Etapa 2, con la agenda.
- Registro de clientes y aviso de privacidad: Etapa 4.
- Permisos para barberías de varios barberos sin dueño (P-25): pendiente.
- Suspender barberías por falta de pago (P-18): pendiente.

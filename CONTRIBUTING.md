# Cómo trabajamos

Usamos Gitflow. `main` y `develop` solo cambian por Pull Request, con una aprobación de otra persona y las pruebas en verde.

## Ramas

| Rama | Para qué | Sale de | Se une a |
|---|---|---|---|
| `main` | Lo que está en producción, con etiqueta de versión | | |
| `develop` | Lo terminado, a la espera de la próxima versión | | |
| `feature/RF-XXX-descripcion` | Una tarea, de 1 a 3 días | `develop` | `develop` |
| `release/0.1.0` | Preparar una versión: solo correcciones | `develop` | `main` y `develop` |
| `hotfix/descripcion` | Arreglo urgente de producción | `main` | `main` y `develop` |

Mientras no exista la lista oficial de RF, se usa el código de `docs/`, por ejemplo `feature/E1-08-servicios`.

## El día a día

1. Partir de `develop` al día:
   ```
   git switch develop
   git pull
   git switch -c feature/E1-08-servicios
   ```
2. Hacer commits pequeños y subir la rama:
   ```
   git push -u origin feature/E1-08-servicios
   ```
3. Abrir el Pull Request hacia `develop` y pedir revisión.
4. Si `develop` avanzó, traer los cambios a la rama: `git pull origin develop`.
5. Al aprobarse, unirlo con **Create a merge commit** y borrar la rama.

## Commits

`tipo(modulo): descripción (RF-XXX)`, con tipo `feat`, `fix`, `docs`, `test`, `refactor` o `chore`.

Ejemplo: `feat(turnos): evita cruces de horario (RF-006)`.

## Antes de abrir el Pull Request

```
npm run formato
npm run lint
npm run tipos
npm test
npm run test:e2e
```

GitHub repite estas comprobaciones en cada Pull Request.

## Publicar una versión

1. Crear `release/0.1.0` desde `develop` y abrir un Pull Request hacia `main`.
2. Al unirlo, etiquetar `main`:
   ```
   git switch main
   git pull
   git tag -a v0.1.0 -m "v0.1.0"
   git push origin v0.1.0
   ```
3. Abrir otro Pull Request de `release/0.1.0` hacia `develop`, para no perder las correcciones.

Un `hotfix` sigue los mismos pasos, pero sale de `main`.

## Reglas que no se negocian

- Ninguna clave en el repositorio: van en `.env`. Si una se sube por error, se cambia; borrarla del código no basta.
- Una migración ya unida a `develop` no se edita: se crea otra.
- Las decisiones pendientes (P-XX) no se programan sin acordarlas.

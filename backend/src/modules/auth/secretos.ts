import { hash, verify } from '@node-rs/argon2';
import { createHash, randomBytes } from 'node:crypto';

// argon2id con los parámetros que recomienda OWASP.
const OPCIONES = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

// La misma contraseña con tilde se puede codificar de dos formas según el teclado.
const normalizar = (contrasena: string) => contrasena.normalize('NFKC');

export const cifrarContrasena = (contrasena: string) => hash(normalizar(contrasena), OPCIONES);

const senuelo = cifrarContrasena(randomBytes(16).toString('hex'));

/** Sin hash compara contra un señuelo: así tarda lo mismo exista o no la cuenta. */
export async function contrasenaCorrecta(guardado: string | null | undefined, contrasena: string) {
  const correcta = await verify(guardado ?? (await senuelo), normalizar(contrasena));
  return correcta && Boolean(guardado);
}

/** Código al azar para cookies y enlaces. En la base solo queda su hash. */
export function crearToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest();

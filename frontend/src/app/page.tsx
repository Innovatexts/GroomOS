import { redirect } from 'next/navigation';
import { exigirSesion } from '@/lib/sesion';

/** Lleva a cada persona a donde le corresponde. */
export default async function Inicio() {
  const { barberia } = await exigirSesion();
  redirect(barberia ? '/mi-cuenta' : '/elegir-barberia');
}

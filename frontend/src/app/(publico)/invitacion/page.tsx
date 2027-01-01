import type { Metadata } from 'next';
import { AceptarInvitacion } from '@/features/barberia/invitacion';

export const metadata: Metadata = { title: 'Invitación' };

export default function PaginaInvitacion() {
  return (
    <main className="angosto">
      <AceptarInvitacion />
    </main>
  );
}

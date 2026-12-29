const formato = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** El dinero se maneja siempre en pesos enteros. */
export function formatearPesos(valor: number): string {
  return formato.format(valor);
}

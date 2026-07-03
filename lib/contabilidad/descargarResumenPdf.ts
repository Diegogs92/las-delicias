import type { ResumenPdfModel } from './resumenPdfModel';

/**
 * Envía el modelo al endpoint de PDF y dispara la descarga del archivo.
 * Lanza si la respuesta no es OK para que el llamador muestre el toast de error.
 */
export async function descargarResumenPdf(model: ResumenPdfModel): Promise<void> {
  const response = await fetch('/api/contabilidad/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model),
  });

  if (!response.ok) {
    throw new Error('No se pudo generar el PDF.');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${model.filename}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

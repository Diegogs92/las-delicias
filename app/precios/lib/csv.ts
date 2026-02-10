import type { ProductoUnificado } from '../hooks/usePreciosCatalogo';
import type { VariedadPrecio } from '../hooks/usePreciosFiestas';

export interface ParsedCSVRow {
  nombre: string;
  precio: number;
  categoria?: string;
  precioReventa?: number;
  precioSalon?: number;
  precioEmpleados?: number;
}

export interface ImportValidationResult {
  validos: ParsedCSVRow[];
  errores: { fila: number; mensaje: string }[];
  nuevos: number;
  actualizados: number;
}

export function exportarCatalogoCSV(productos: ProductoUnificado[]): string {
  const headers = ['Nombre', 'Categoría', 'Precio Reventa', 'Precio Salón', 'Precio Empleados', 'Diferencia %'];
  const rows = productos.map((p) => [
    escaparCSV(p.nombre),
    escaparCSV(p.categoria),
    p.reventa?.precio?.toString() ?? '',
    p.salon?.precio?.toString() ?? '',
    p.empleados?.precio?.toString() ?? '',
    p.diferenciaPorcentual?.toString() ?? '',
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function exportarFiestasCSV(productos: VariedadPrecio[]): string {
  const headers = ['Variedad', 'Precio', 'Categoría'];
  const rows = productos.map((p) => [
    escaparCSV(p.variedad),
    p.precio.toString(),
    escaparCSV(p.categoria ?? ''),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function parsearCSV(contenido: string): ParsedCSVRow[] {
  const lineas = contenido.split('\n').filter((l) => l.trim());
  if (lineas.length < 2) return [];

  const headers = parsearLineaCSV(lineas[0]).map((h) => h.toLowerCase().trim());
  const nombreIdx = headers.findIndex((h) => h.includes('nombre') || h.includes('variedad') || h.includes('producto'));
  const precioIdx = headers.findIndex((h) => h === 'precio' || h.includes('precio reventa'));
  const precioSalonIdx = headers.findIndex((h) => h.includes('precio salon') || h.includes('precio salón'));
  const precioEmpleadosIdx = headers.findIndex((h) => h.includes('precio empleados'));
  const categoriaIdx = headers.findIndex((h) => h.includes('categor'));

  if (nombreIdx === -1) {
    throw new Error('No se encontró columna de nombre/variedad/producto');
  }

  const rows: ParsedCSVRow[] = [];

  for (let i = 1; i < lineas.length; i++) {
    const valores = parsearLineaCSV(lineas[i]);
    const nombre = valores[nombreIdx]?.trim();
    if (!nombre) continue;

    const precioStr = precioIdx !== -1 ? valores[precioIdx]?.trim() : '';
    const precioSalonStr = precioSalonIdx !== -1 ? valores[precioSalonIdx]?.trim() : '';
    const precioEmpleadosStr = precioEmpleadosIdx !== -1 ? valores[precioEmpleadosIdx]?.trim() : '';
    const categoria = categoriaIdx !== -1 ? valores[categoriaIdx]?.trim() : undefined;

    const precio = precioStr ? parseInt(precioStr.replace(/[^\d]/g, ''), 10) : 0;
    const precioSalon = precioSalonStr ? parseInt(precioSalonStr.replace(/[^\d]/g, ''), 10) : undefined;
    const precioEmpleados = precioEmpleadosStr ? parseInt(precioEmpleadosStr.replace(/[^\d]/g, ''), 10) : undefined;

    rows.push({
      nombre,
      precio,
      categoria: categoria || undefined,
      precioReventa: precio || undefined,
      precioSalon,
      precioEmpleados,
    });
  }

  return rows;
}

export function validarImportacionCatalogo(
  rows: ParsedCSVRow[],
  productosExistentes: ProductoUnificado[]
): ImportValidationResult {
  const existentesMap = new Map(productosExistentes.map((p) => [p.nombre.toLowerCase(), p]));
  const validos: ParsedCSVRow[] = [];
  const errores: { fila: number; mensaje: string }[] = [];
  let nuevos = 0;
  let actualizados = 0;

  rows.forEach((row, idx) => {
    const fila = idx + 2;

    if (!row.nombre) {
      errores.push({ fila, mensaje: 'Nombre vacío' });
      return;
    }

    if (!row.precioReventa && !row.precioSalon && !row.precioEmpleados && !row.precio) {
      errores.push({ fila, mensaje: `${row.nombre}: Sin precio` });
      return;
    }

    const precio = row.precioReventa || row.precioEmpleados || row.precio || 0;
    if (precio < 0) {
      errores.push({ fila, mensaje: `${row.nombre}: Precio negativo` });
      return;
    }

    const existe = existentesMap.has(row.nombre.toLowerCase());
    if (existe) {
      actualizados++;
    } else {
      nuevos++;
    }

    validos.push(row);
  });

  return { validos, errores, nuevos, actualizados };
}

export function validarImportacionFiestas(
  rows: ParsedCSVRow[],
  productosExistentes: VariedadPrecio[]
): ImportValidationResult {
  const existentesMap = new Map(productosExistentes.map((p) => [p.variedad.toLowerCase(), p]));
  const validos: ParsedCSVRow[] = [];
  const errores: { fila: number; mensaje: string }[] = [];
  let nuevos = 0;
  let actualizados = 0;

  rows.forEach((row, idx) => {
    const fila = idx + 2;

    if (!row.nombre) {
      errores.push({ fila, mensaje: 'Nombre vacío' });
      return;
    }

    if (!row.precio || row.precio <= 0) {
      errores.push({ fila, mensaje: `${row.nombre}: Precio inválido` });
      return;
    }

    const existe = existentesMap.has(row.nombre.toLowerCase());
    if (existe) {
      actualizados++;
    } else {
      nuevos++;
    }

    validos.push(row);
  });

  return { validos, errores, nuevos, actualizados };
}

export function descargarCSV(contenido: string, nombreArchivo: string): void {
  const blob = new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escaparCSV(valor: string): string {
  if (!valor) return '';
  if (valor.includes(',') || valor.includes('"') || valor.includes('\n')) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

function parsearLineaCSV(linea: string): string[] {
  const resultado: string[] = [];
  let actual = '';
  let dentroComillas = false;

  for (let i = 0; i < linea.length; i++) {
    const char = linea[i];

    if (char === '"') {
      if (dentroComillas && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else {
        dentroComillas = !dentroComillas;
      }
    } else if (char === ',' && !dentroComillas) {
      resultado.push(actual);
      actual = '';
    } else {
      actual += char;
    }
  }

  resultado.push(actual);
  return resultado;
}


import { EmpleadoExtra } from "./types";

export const getInitials = (name: string) =>
    name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('');

export const formatNombreCompleto = (empleado: EmpleadoExtra) =>
    empleado.apellido ? `${empleado.apellido}, ${empleado.nombre}`.trim() : empleado.nombre;

export const formatDateDisplay = (dateValue?: string | null) => {
    if (!dateValue) return '-';
    const parts = dateValue.split('-');
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return dateValue;
    return parsed.toLocaleDateString('es-AR');
};

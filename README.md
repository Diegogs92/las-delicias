# Las Delicias — Panel Operativo

Sistema de gestión operativa para una sandwichería. Cubre pedidos, empleados, stock, reventa mayorista, contabilidad, reportes PDF y una tienda virtual.

---

## 📚 Documentación

### Desarrollo
- **[CLAUDE.md](CLAUDE.md)** — Stack, estructura del proyecto, convenciones y variables de entorno. Instrucciones para Claude Code.
- **[.interface-design/system.md](.interface-design/system.md)** — Guía de diseño: paleta de colores, tipografía, componentes, patrones de UI/UX.

### Módulos y Features
- **[REVENTA_MEJORAS.md](REVENTA_MEJORAS.md)** — Documentación del sistema mayorista (reventa): arquitectura, clientes, cadetes, rendiciones, saldos.

### Operacional
- **[exports/](exports/)** — Checklists y plantillas de exportación para operaciones diarias.

---

## 🚀 Quick Start

```bash
# Instalar dependencias
npm install

# Ejecutar en desarrollo
npm run dev

# Build para producción
npm run build
npm run start
```

Accede a `http://localhost:3000`

---

## 🔐 Credenciales por Defecto

- **Usuario:** `admin`
- **Contraseña:** `delicias-admin`

---

## 🛠️ Stack Principal

- **Framework:** Next.js 16 + React 18 + TypeScript 5
- **Estilos:** Tailwind CSS 3.4 (dark mode)
- **Base de datos:** Supabase (PostgreSQL + Auth + Realtime)
- **PDF:** PDFKit + svg-to-pdfkit (server-side)
- **Otros:** bcryptjs, react-datepicker, Vercel Speed Insights

---

## 📁 Estructura Principal

```
app/                    # Páginas y API routes (Next.js App Router)
  api/                  # Rutas de API (PDFs, WhatsApp, Telegram)
  pedidos/              # Gestión de pedidos
  reventa/              # Sistema mayorista
  stock/                # Inventario
  empleados/            # Legajos, turnos, planillas
  tienda-virtual/       # E-commerce
  contabilidad/         # Movimientos contables
  reportes/             # Generación de reportes

components/             # 32+ componentes reutilizables
hooks/                  # Custom hooks
lib/                    # Utilidades y clientes
types/                  # Tipos TypeScript
supabase/migrations/    # 135+ migraciones SQL
```

---

## 📖 Para empezar a desarrollar

1. Lee [CLAUDE.md](CLAUDE.md) para entender la arquitectura
2. Revisa [.interface-design/system.md](.interface-design/system.md) para componentes y diseño
3. Si trabajas en reventa, consulta [REVENTA_MEJORAS.md](REVENTA_MEJORAS.md)
4. Usa `npm run dev` para desarrollo local

---

**Idioma del código:** Español

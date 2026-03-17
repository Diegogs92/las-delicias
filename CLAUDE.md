# Las Delicias — Panel Operativo

Sistema de gestión operativa para una sandwichería ("Las Delicias"). Cubre pedidos, empleados, stock, reventa mayorista, contabilidad, reportes PDF y una tienda virtual.

---

## Stack

- **Framework**: Next.js 16 (App Router) + React 18 + TypeScript 5
- **Estilos**: Tailwind CSS 3.4 (dark mode por clase, color brand: `#c77a1f`)
- **Base de datos**: Supabase (PostgreSQL + Auth + Realtime + Storage)
- **PDF**: PDFKit + svg-to-pdfkit (server-side)
- **Drag & drop**: @dnd-kit (calendario de turnos)
- **Otros**: bcryptjs, react-datepicker, Vercel Speed Insights

---

## Estructura del proyecto

```
app/                    # Páginas y API routes (Next.js App Router)
  api/
    pedidos/[id]/pdf|whatsapp
    reportes/empleados|entregas|movimientos|reventa — todos generan PDF
    tienda-virtual/orders|products|fotos|settings
    comentarios/
    telegram/webhook
  page.tsx              # Dashboard con KPIs y resumen diario
  pedidos/              # Gestión de pedidos
  nuevos-pedidos/
  pedidos-en-espera/
  cocina/
  produccion/
  clientes/
  reventa/              # Sistema mayorista (~1800 líneas)
  stock/                # Inventario (~2000 líneas)
  precios/
  empleados/[id]/
  calendario/           # Turnos con drag-and-drop
  contabilidad/
  reportes/
  estadisticas/
  gastos/
  consultas/
  configuracion/
  tienda-virtual/
  usuarios/
  sandbox/              # Área de desarrollo (alias /dev)

components/             # 32 componentes reutilizables
  pedidos/              # FormularioCliente, FormularioPago, SelectorSandwiches...
  calendario/TurnosDnD.tsx
  inputs/ProductCombobox.tsx
  ConfirmationModal, ModalPortal, LoadingOverlay, SkeletonLoader, EmptyState...

contexts/
  AuthContext.tsx       # Auth, roles, presencia online en tiempo real
  EmployeePanelContext.tsx

hooks/
  useCodigoUnico, usePrecioVariedades, useVariedadesCatalogo
  useLockBodyScroll, useTheme, useToast

lib/
  supabase.ts           # Cliente Supabase
  format.ts             # Formateo de moneda / números
  variedades.ts         # Catálogo de variedades de sandwiches
  whatsapp.ts
  capacidad.ts
  listaEsperaEvents.ts
  pedidos/pdf.ts
  reventa/entregaPdf.ts
  reportes/pdf|empleadosPdf|entregasPdf|reventaPdf.ts
  server/supabaseAdmin.ts  # Cliente admin (service role, solo server)

types/
  database.ts           # Tipos completos del esquema de BD

supabase/migrations/    # 135+ migraciones SQL
```

---

## Módulos principales

### Pedidos
Gestión del ciclo de vida de pedidos: creación, cocina, preparación, entrega. Estados: `Pendiente cocina → En preparación → Listo entregar → Entregado`. Pagos: Señado / Pagado totalmente. Medios: Tarjeta débito/crédito, Transferencia, QR, Efectivo. Tipos de pan: Miga blanco/negro, Arolladito, Tarteleta, Surtido, Sin pan.

### Reventa (Mayorista)
Sistema completo para clientes mayoristas. Incluye: clientes con bloqueo por deuda, cadetes/repartidores, plantillas de pedido, rendiciones de cadetes, arqueos de caja, egresos/distribuciones, saldos por cliente. Documentado en `REVENTA_MEJORAS.md`.

### Stock
Gestión de materias primas con categorías, movimientos (IN/OUT/ADJUSTMENT), stock mínimo, costo, parámetros de catálogo, destinos/sucursales. Subcomponentes: `StockDashboard`, `StockAdjustment`, `MovementHistory`, `CategoryManager`, `PurchaseOrdersManager`, `SuppliersManager`.

### Empleados
Legajos, asistencias, turnos (calendario drag-and-drop), planillas de sueldo, adelantos, vales, consumos, aguinaldos, fotos en Supabase Storage. Períodos de empleo abiertos/cerrados.

### Tienda Virtual
E-commerce con catálogo, pedidos, prueba de pago (upload), estados (`pending_comprobante → confirmado/rechazado`), múltiples sucursales (`don_bosco`, `fanzolato`).

### Reportes
PDFs generados server-side con PDFKit: pedidos, empleados, entregas, movimientos, reventa.

---

## Auth y roles

- Auth propia con username/password, hash bcryptjs, sesión en localStorage.
- Roles: `admin`, `user`, `developer`, `lector`.
- El usuario `dgarcias` recibe automáticamente rol `developer`.
- Presencia online en tiempo real via Supabase Realtime.
- Credencial admin por defecto: `admin` / `delicias-admin`.

---

## Base de datos — tablas clave

| Dominio | Tablas |
|---|---|
| Pedidos | `pedidos`, `sandwiches`, `clientes`, `variedades` |
| Reventa | `reventa_clientes`, `reventa_productos`, `reventa_pedidos_dia`, `reventa_pedido_items`, `reventa_plantillas`, `reventa_cadetes`, `reventa_rendiciones_cadetes`, `reventa_arqueos`, `reventa_egresos`, `reventa_pagos_ajustes`, `reventa_clientes_saldos` (view) |
| Stock | `raw_materials`, `raw_material_categories`, `stock_movements`, `stock_destinations`, `stock_parametros_catalogo` |
| Empleados | `empleados`, `empleados_periodos`, `empleados_planillas`, `empleados_planilla_dias`, `empleados_asistencias`, `empleados_adelantos`, `empleados_sueldos`, `empleados_aguinaldos`, `empleados_turnos`, `empleados_consumos`, `empleados_vales`, `empleados_fotos`, `calendario_dias` |
| Tienda virtual | `tienda_virtual_*` |
| Otros | `gastos`, `recordatorios`, `comentarios` |

---

## Variables de entorno

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
APP_BASE_URL / NEXT_PUBLIC_APP_URL   # para PDFs y WhatsApp
TWILIO_*                              # opcional, WhatsApp
```

---

## Convenciones

- Idioma del código y UI: **español** (nombres de variables, labels, comentarios).
- Rutas API usan `lib/server/supabaseAdmin.ts` para operaciones privilegiadas.
- Los PDFs se generan en rutas API (`/api/reportes/...`) con streaming de Buffer.
- Dark mode habilitado por clase `.dark` en el HTML raíz.
- Fuentes custom: Inter (sans), IBM Plex Mono (mono). OpenSans en PDFs.
- Assets estacionales en `lib/seasonalAssets.ts` (ej. logo navidad).
- Alias de path: `@/` apunta a la raíz del proyecto.
- `/dev` redirige a `/sandbox` (ver `next.config.js`).

---

## Documentación interna

- `REVENTA_MEJORAS.md` — mejoras del sistema mayorista
- `.interface-design/system.md` — guía de diseño e interfaz
- `exports/` — plantillas y checklists de exportación

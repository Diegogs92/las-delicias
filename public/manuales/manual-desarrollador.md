# 📚 MANUAL DEL DESARROLLADOR
## Sistema de Gestión "Las Delicias"

---

## 📋 ÍNDICE

1. [Introducción](#introducción)
2. [Permisos de Desarrollador](#permisos-de-desarrollador)
3. [Acceso al Sistema](#acceso-al-sistema)
4. [Funcionalidades de Administrador](#funcionalidades-de-administrador)
5. [Módulo de Reventa](#módulo-de-reventa)
6. [Gestión de Clientes Revendedores](#gestión-de-clientes-revendedores)
7. [Plantillas de Pedidos](#plantillas-de-pedidos)
8. [Pedidos Diarios de Reventa](#pedidos-diarios-de-reventa)
9. [Agenda de Reventa](#agenda-de-reventa)
10. [Egresos](#egresos)
11. [Rendiciones](#rendiciones)
12. [Arqueos de Caja](#arqueos-de-caja)
13. [Gestión de Productos de Reventa](#gestión-de-productos-de-reventa)
14. [Arquitectura del Sistema](#arquitectura-del-sistema)
15. [Base de Datos](#base-de-datos)
16. [Mantenimiento y Soporte](#mantenimiento-y-soporte)
17. [Preguntas Frecuentes](#preguntas-frecuentes)

---

## 🎯 INTRODUCCIÓN

Como **Desarrollador** del sistema "Las Delicias", usted tiene el nivel máximo de acceso al sistema. Este manual detalla tanto las funcionalidades exclusivas del rol de desarrollador como las heredadas del rol de administrador.

### Alcance del Manual

Este manual cubre:
- ✅ Todas las funcionalidades de **Administrador**
- ✅ Acceso exclusivo al **Módulo de Reventa**
- ✅ Gestión de usuarios desarrolladores
- ✅ Arquitectura y estructura del sistema
- ✅ Mantenimiento y soporte

> 💡 **Nota:** Para funcionalidades básicas de administrador (pedidos, clientes, precios, reportes, usuarios), consulte también el **Manual de Administrador**.

---

## 🔑 PERMISOS DE DESARROLLADOR

### Permisos Completos de Administrador

Como desarrollador, tiene todos los permisos de administrador:

✅ Gestionar pedidos (crear, editar, eliminar)
✅ Gestionar clientes
✅ Gestionar precios y catálogo
✅ Gestionar usuarios y empleados
✅ Generar reportes
✅ Ver estadísticas y analíticas
✅ Acceso a cocina y producción

### Permisos Adicionales de Desarrollador

Además, tiene acceso exclusivo a:

✅ **Módulo de Reventa completo:**
  - Gestión de clientes revendedores
  - Pedidos diarios de reventa
  - Plantillas de pedidos
  - Agenda de pedidos
  - Egresos del negocio
  - Rendiciones por cliente
  - Arqueos de caja

✅ **Gestión avanzada de usuarios:**
  - Crear usuarios desarrolladores
  - Eliminar usuarios desarrolladores
  - Gestión completa de todos los roles

✅ **Acceso a configuraciones del sistema**

---

## 🔐 ACCESO AL SISTEMA

### Inicio de Sesión

1. Abra el navegador e ingrese a la dirección del sistema
2. Ingrese sus credenciales de desarrollador
3. Haga clic en **"Iniciar Sesión"**

> 💡 **Nota:** El usuario `dgarcias` está forzado automáticamente al rol de desarrollador por código.

### Usuario Administrador Hardcoded

El sistema tiene un usuario administrador hardcoded:
- **Usuario:** `admin`
- **Contraseña:** `delicias-admin`

Este usuario **NO** puede eliminarse del sistema.

---

## 👨‍💼 FUNCIONALIDADES DE ADMINISTRADOR

Como desarrollador, tiene acceso completo a todas las funcionalidades de administrador:

### Resumen de Módulos

1. **Inicio:** Dashboard con métricas del día
2. **Pedidos:** Gestión completa de pedidos
3. **Nuevo Pedido:** Crear pedidos de clientes
4. **Clientes:** Base de datos de clientes
5. **Precios:** Gestión de precios y catálogo
6. **Cocina:** Sistema KDS para cocina
7. **Producción:** Vista de producción por variedad
8. **Reportes:** Reportes diarios de movimientos y entregas
9. **Empleados:** Gestión de usuarios del sistema

> 📘 **Para detalles completos**, consulte el **Manual de Administrador**.

---

## 🏪 MÓDULO DE REVENTA

### ¿Qué es el Módulo de Reventa?

El módulo de **Reventa** es un sistema completo para gestionar la distribución de productos a revendedores, incluyendo:

- Clientes revendedores con plantillas de pedidos
- Pedidos diarios automatizados
- Control de entregas y rendiciones
- Gestión de egresos
- Arqueos de caja

### Acceder al Módulo

1. En el menú lateral, haga clic en **"Reventa"**
2. Verá el dashboard de reventa con pestañas:
   - **Pedidos del Día**
   - **Agenda**
   - **Egresos**
   - **Rendiciones**
   - **Arqueos**
   - **Clientes**

> ⚠️ **Importante:** Este módulo solo es visible para usuarios con rol **Desarrollador**.

---

## 👥 GESTIÓN DE CLIENTES REVENDEDORES

### Acceder

1. En el módulo de **Reventa**, haga clic en la pestaña **"Clientes"**

### Ver Clientes Revendedores

Verá la lista de todos los clientes que revenden productos:

**Información visible:**
- Nombre del cliente
- Estado (activo/inactivo)
- Fecha de registro
- Cantidad de pedidos
- Plantilla asociada (si tiene)

### Crear Nuevo Cliente Revendedor

1. Haga clic en **"Crear Cliente"**
2. Complete el formulario:
   - **Nombre:** Nombre del revendedor
   - **Contacto:** Teléfono, email, etc.
   - **Estado:** Activo/Inactivo
3. Haga clic en **"Guardar"**

### Editar Cliente

1. Haga clic en **"Editar"** junto al cliente
2. Modifique los datos necesarios
3. Guarde los cambios

### Eliminar Cliente

1. Haga clic en **"Eliminar"**
2. Confirme la acción

> ⚠️ **Advertencia:** Al eliminar un cliente, se eliminan sus pedidos, rendiciones y plantillas asociadas.

---

## 📋 PLANTILLAS DE PEDIDOS

### ¿Qué son las Plantillas?

Las **plantillas** son pedidos predefinidos para cada cliente revendedor. Permiten crear pedidos recurrentes rápidamente sin tener que ingresar los mismos productos cada vez.

### Crear Plantilla para un Cliente

1. En la lista de clientes, haga clic en **"Crear Plantilla"** junto al cliente
2. Seleccione los **productos** del catálogo de reventa
3. Ingrese la **cantidad** para cada producto
4. Haga clic en **"Guardar Plantilla"**

### Estructura de una Plantilla

Una plantilla contiene:
- **Cliente** al que pertenece
- **Lista de productos** con cantidades predefinidas
- **Fecha de creación**
- **Última modificación**

### Editar Plantilla

1. Haga clic en **"Editar Plantilla"** junto al cliente
2. Agregue, quite o modifique productos
3. Cambie cantidades según necesidad
4. Guarde los cambios

### Usar una Plantilla

Al crear un pedido diario:
1. Seleccione el cliente
2. El sistema pregunta si desea usar la plantilla
3. Confirme
4. El pedido se carga automáticamente con los productos de la plantilla
5. Puede modificar cantidades antes de guardar

---

## 📦 PEDIDOS DIARIOS DE REVENTA

### Acceder

1. En el módulo de **Reventa**, pestaña **"Pedidos del Día"**

### Ver Pedidos del Día

Verá todos los pedidos de reventa para la fecha seleccionada:

**Información visible:**
- Cliente
- Productos y cantidades
- Monto total
- Estado (pendiente/entregado)
- Hora de creación

### Crear Pedido Diario

#### Método 1: Desde Plantilla

1. Haga clic en **"Crear Pedido"**
2. Seleccione el **cliente**
3. Si tiene plantilla, haga clic en **"Usar Plantilla"**
4. Revise y ajuste cantidades si es necesario
5. Haga clic en **"Guardar"**

#### Método 2: Manual

1. Haga clic en **"Crear Pedido"**
2. Seleccione el **cliente**
3. Agregue productos manualmente del **catálogo de reventa**
4. Ingrese cantidades
5. Haga clic en **"Guardar"**

### Editar Pedido

1. Haga clic en **"Editar"** junto al pedido
2. Modifique productos o cantidades
3. Guarde

> ⚠️ **Nota:** Solo se pueden editar pedidos no entregados.

### Marcar como Entregado

1. Haga clic en **"Entregar"** junto al pedido
2. Confirme la entrega
3. El sistema registra:
   - Fecha y hora de entrega
   - Monto entregado
   - Usuario que entregó

### Eliminar Pedido

1. Haga clic en **"Eliminar"**
2. Confirme

> ⚠️ Solo elimine pedidos que no fueron procesados. Los pedidos entregados deben quedar registrados.

---

## 📅 AGENDA DE REVENTA

### Acceder

1. En el módulo de **Reventa**, pestaña **"Agenda"**

### ¿Qué es la Agenda?

La agenda muestra una **vista de próximos pedidos** de reventa, permitiendo planificar la producción con anticipación.

### Funcionalidades

**Ver próximos pedidos:**
- Vista calendario de pedidos programados
- Filtros por cliente
- Filtros por fecha

**Pre-armado automático:**
- El sistema puede pre-armar automáticamente los pedidos del **próximo mes**
- Usa las plantillas de cada cliente
- Crea pedidos pendientes que luego pueden ajustarse

**Activar pre-armado:**
1. Haga clic en **"Pre-armar próximo mes"**
2. El sistema crea pedidos automáticos para todos los clientes con plantilla
3. Los pedidos quedan en estado **pendiente**
4. Puede editarlos antes de confirmarlos

### Filtrar Agenda

**Por fecha:**
- Seleccione un rango de fechas
- Use atajos: Próxima semana, Próximo mes

**Por cliente:**
- Filtre para ver solo un cliente específico

**Por estado:**
- Pendientes
- Confirmados
- Entregados

---

## 💸 EGRESOS

### Acceder

1. En el módulo de **Reventa**, pestaña **"Egresos"**

### ¿Qué son los Egresos?

Los **egresos** son gastos del negocio de reventa:
- Compra de insumos
- Gastos operativos
- Pagos a proveedores
- Otros gastos

### Crear Egreso

1. Haga clic en **"Registrar Egreso"**
2. Complete:
   - **Concepto:** Descripción del gasto
   - **Monto:** Cantidad pagada
   - **Categoría:** Tipo de gasto (Insumos, Servicios, Salarios, Otros)
   - **Fecha:** Fecha del gasto
   - **Medio de pago:** Efectivo, Transferencia, etc.
   - **Observaciones:** Notas adicionales
3. Haga clic en **"Guardar"**

### Ver Egresos

**Filtros disponibles:**
- Por rango de fechas
- Por categoría
- Por medio de pago

**Información visible:**
- Fecha del egreso
- Concepto
- Categoría
- Monto
- Medio de pago
- Observaciones

### Editar Egreso

1. Haga clic en **"Editar"** junto al egreso
2. Modifique los datos
3. Guarde

### Eliminar Egreso

1. Haga clic en **"Eliminar"**
2. Confirme

### Totales

En la parte superior verá:
- **Total egresos** del período seleccionado
- **Desglose por categoría**
- **Desglose por medio de pago**

---

## 📊 RENDICIONES

### Acceder

1. En el módulo de **Reventa**, pestaña **"Rendiciones"**

### ¿Qué son las Rendiciones?

Las **rendiciones** son cierres de cuenta con cada cliente revendedor:
- Resumen de entregas en un período
- Cálculo de montos totales
- Registro de pagos recibidos
- Ajustes y descuentos

### Ver Rendiciones

**Por cliente:**
- Seleccione un cliente
- Vea todas sus rendiciones históricas

**Por fecha:**
- Filtre por rango de fechas
- Vea rendiciones de un período

### Crear Rendición

1. Haga clic en **"Crear Rendición"**
2. Seleccione el **cliente**
3. Seleccione el **rango de fechas** a rendir
4. El sistema calcula automáticamente:
   - **Total entregado:** Suma de pedidos entregados en el período
   - **Cantidad de entregas**
   - **Productos entregados**
5. Ingrese:
   - **Monto pagado:** Lo que el cliente abona
   - **Medio de pago**
   - **Fecha de pago**
6. Si hay diferencia, ingrese:
   - **Ajuste:** Monto de ajuste (positivo o negativo)
   - **Concepto del ajuste:** Razón del ajuste
7. Haga clic en **"Guardar Rendición"**

### Información en la Rendición

Cada rendición muestra:
- **Cliente**
- **Período rendido** (desde - hasta)
- **Cantidad de entregas**
- **Total entregado** (en dinero)
- **Monto pagado**
- **Ajustes** (si los hay)
- **Saldo** (positivo o negativo)
- **Fecha de pago**
- **Medio de pago**

### Ajustes de Pago

Los ajustes permiten:
- **Descuentos** por productos en mal estado
- **Bonificaciones** por volumen
- **Correcciones** de errores
- **Devoluciones**

Pueden ser positivos (a favor del cliente) o negativos (a favor del negocio).

### Imprimir Rendición

1. Haga clic en **"Imprimir"** junto a la rendición
2. Se genera un PDF con:
   - Detalle de entregas del período
   - Productos y cantidades
   - Montos
   - Ajustes
   - Total a pagar/pagado

---

## 💰 ARQUEOS DE CAJA

### Acceder

1. En el módulo de **Reventa**, pestaña **"Arqueos"**

### ¿Qué es un Arqueo?

El **arqueo de caja** es el conteo físico del efectivo al cierre del día, comparándolo con lo que debería haber según el sistema.

### Realizar Arqueo

1. Haga clic en **"Nuevo Arqueo"**
2. Seleccione la **fecha** del arqueo
3. **Cuente el efectivo** físicamente
4. Ingrese la cantidad de billetes y monedas de cada denominación:

**Billetes:**
- $1000
- $500
- $200
- $100
- $50
- $20
- $10

**Monedas:**
- $10
- $5
- $2
- $1
- $0.50
- $0.25
- $0.10

5. El sistema calcula automáticamente:
   - **Total contado:** Suma del efectivo físico
   - **Total esperado:** Según movimientos del sistema
   - **Diferencia:** Faltante o sobrante

6. Si hay diferencia, ingrese:
   - **Observaciones:** Explicación de la diferencia

7. Haga clic en **"Guardar Arqueo"**

### Ver Historial de Arqueos

Verá todos los arqueos realizados:
- Fecha del arqueo
- Total contado
- Total esperado
- Diferencia
- Estado (cuadrado / con diferencia)
- Observaciones

### Indicadores

- 🟢 **Verde:** Caja cuadrada (diferencia = 0)
- 🟡 **Amarillo:** Diferencia menor (< $100)
- 🔴 **Rojo:** Diferencia significativa (≥ $100)

### Imprimir Arqueo

1. Haga clic en **"Imprimir"** junto al arqueo
2. Se genera un PDF con:
   - Fecha del arqueo
   - Detalle de denominaciones
   - Total contado
   - Total esperado
   - Diferencia
   - Observaciones

---

## 🛍️ GESTIÓN DE PRODUCTOS DE REVENTA

### Acceder

1. Vaya al módulo **"Precios"**
2. Sección **"Productos de Reventa"**

### Catálogo de Reventa

El catálogo de reventa contiene productos específicos para revendedores, que pueden tener:
- Precios diferentes a los del mostrador
- Presentaciones especiales
- Productos exclusivos

### Crear Producto de Reventa

1. En la sección de Precios, haga clic en **"Crear Nuevo Producto"**
2. Complete:
   - **Nombre** del producto
   - **Precio** para reventa
   - **Categoría**
   - **Crear para:** Seleccione **"Reventa"** o **"Ambos"**
3. Guarde

### Editar Producto de Reventa

1. En la lista de productos de reventa, haga clic en **"Editar"**
2. Modifique:
   - Nombre
   - Precio
   - Categoría
3. Guarde

> 💡 **Nota:** El cambio de precio se registra en el historial.

### Eliminar Producto de Reventa

1. Haga clic en **"Eliminar"**
2. Confirme

> ⚠️ **Nota:** Es un soft delete. El producto se marca como eliminado pero no se borra físicamente.

### Historial de Precios

Ver cambios de precio:
- Fecha del cambio
- Precio anterior
- Precio nuevo
- Usuario que realizó el cambio

---

## 🏗️ ARQUITECTURA DEL SISTEMA

### Stack Tecnológico

**Frontend:**
- **Framework:** Next.js 16 (React 18)
- **Lenguaje:** TypeScript
- **Estilos:** Tailwind CSS
- **UI Components:** Lucide React Icons
- **Date Picker:** React DatePicker

**Backend:**
- **Base de datos:** Supabase (PostgreSQL)
- **Autenticación:** Sistema custom con bcrypt
- **API:** Next.js API Routes

**Otros:**
- **PDF Generation:** PDFKit
- **Deployment:** Vercel
- **Real-time:** Supabase Realtime Subscriptions

### Estructura de Carpetas

```
las-delicias/
├── app/                    # Páginas Next.js (App Router)
│   ├── page.tsx           # Inicio
│   ├── pedidos/           # Gestión de pedidos
│   ├── nuevos-pedidos/    # Crear pedidos
│   ├── clientes/          # Gestión de clientes
│   ├── precios/           # Gestión de precios
│   ├── cocina/            # Vista KDS
│   ├── produccion/        # Vista de producción
│   ├── reportes/          # Reportes
│   ├── empleados/         # Gestión de usuarios
│   ├── reventa/           # Módulo de reventa
│   └── pedidos-en-espera/ # Lista de espera
├── components/            # Componentes React
├── lib/                   # Utilidades y helpers
│   └── supabase.ts       # Cliente de Supabase
├── public/               # Archivos estáticos
│   └── manuales/         # Manuales PDF
└── types/                # Tipos TypeScript
```

### Patrones de Diseño

**Componentes:**
- Componentes funcionales con hooks
- Client components (`'use client'`) para interactividad
- Server components por defecto

**Estado:**
- Estado local con `useState`
- Efectos con `useEffect`
- No se usa Redux ni contextos globales complejos

**Tiempo Real:**
- Suscripciones a tablas de Supabase
- Polling cada X segundos como fallback
- Actualización automática de vistas

---

## 🗄️ BASE DE DATOS

### Tablas Principales

#### Pedidos y Clientes

**`clientes`**
- `id` (PK)
- `apellido`
- `nombre`
- `telefono`
- `fecha_registro`

**`pedidos`**
- `id` (PK)
- `codigo` (único)
- `cliente_id` (FK → clientes)
- `empleado_id` (FK → empleados)
- `empleado_entrega_id` (FK → empleados)
- `fecha_retiro`
- `hora_retiro`
- `turno_retiro`
- `observaciones`
- `precio_total`
- `sena`
- `medio_pago_sena`
- `fecha_pago_sena`
- `saldo_pagado`
- `medio_pago_saldo`
- `fecha_pago_saldo`
- `estado` (pendiente_cocina | en_preparacion | listo_entregar | entregado | cancelado)
- `en_espera` (boolean)
- `fecha_creacion`
- `fecha_entrega`

**`sandwiches`**
- `id` (PK)
- `pedido_id` (FK → pedidos)
- `variedad`
- `cantidad`
- `tipo_pan`
- `precio_unitario`

#### Precios

**`variedad_precios`**
- `id` (PK)
- `nombre`
- `precio`
- `categoria`
- `activo` (boolean)
- `fecha_actualizacion`

**`variedad_precios_historial`**
- `id` (PK)
- `variedad_id` (FK → variedad_precios)
- `precio_anterior`
- `precio_nuevo`
- `usuario_id` (FK → empleados)
- `fecha_cambio`

#### Usuarios

**`empleados`**
- `id` (PK)
- `nombre`
- `usuario` (único)
- `password_hash`
- `rol` (admin | user | developer)
- `activo` (boolean)
- `fecha_creacion`

#### Reventa

**`reventa_clientes`**
- `id` (PK)
- `nombre`
- `contacto`
- `activo` (boolean)
- `fecha_registro`

**`reventa_productos`**
- `id` (PK)
- `nombre`
- `precio`
- `categoria`
- `activo` (boolean)
- `fecha_actualizacion`

**`reventa_plantillas`**
- `id` (PK)
- `cliente_id` (FK → reventa_clientes)
- `fecha_creacion`
- `fecha_modificacion`

**`reventa_plantilla_items`**
- `id` (PK)
- `plantilla_id` (FK → reventa_plantillas)
- `producto_id` (FK → reventa_productos)
- `cantidad`

**`reventa_pedidos_dia`**
- `id` (PK)
- `cliente_id` (FK → reventa_clientes)
- `fecha`
- `monto_total`
- `entregado` (boolean)
- `fecha_entrega`
- `empleado_entrega_id` (FK → empleados)

**`reventa_pedido_items`**
- `id` (PK)
- `pedido_id` (FK → reventa_pedidos_dia)
- `producto_id` (FK → reventa_productos)
- `cantidad`
- `precio_unitario`

**`reventa_pagos_ajustes`**
- `id` (PK)
- `cliente_id` (FK → reventa_clientes)
- `fecha_desde`
- `fecha_hasta`
- `monto_total_entregado`
- `monto_pagado`
- `ajuste`
- `concepto_ajuste`
- `medio_pago`
- `fecha_pago`
- `fecha_registro`

**`reventa_egresos`**
- `id` (PK)
- `concepto`
- `monto`
- `categoria`
- `fecha`
- `medio_pago`
- `observaciones`
- `fecha_registro`

**`reventa_arqueos`**
- `id` (PK)
- `fecha`
- `billetes_1000`
- `billetes_500`
- `billetes_200`
- `billetes_100`
- `billetes_50`
- `billetes_20`
- `billetes_10`
- `monedas_10`
- `monedas_5`
- `monedas_2`
- `monedas_1`
- `monedas_050`
- `monedas_025`
- `monedas_010`
- `total_contado`
- `total_esperado`
- `diferencia`
- `observaciones`
- `fecha_registro`

### Relaciones Clave

```
clientes 1 ─── N pedidos
empleados 1 ─── N pedidos (tomó el pedido)
empleados 1 ─── N pedidos (entregó el pedido)
pedidos 1 ─── N sandwiches
variedad_precios 1 ─── N variedad_precios_historial

reventa_clientes 1 ─── 1 reventa_plantillas
reventa_clientes 1 ─── N reventa_pedidos_dia
reventa_clientes 1 ─── N reventa_pagos_ajustes
reventa_plantillas 1 ─── N reventa_plantilla_items
reventa_pedidos_dia 1 ─── N reventa_pedido_items
```

---

## 🔧 MANTENIMIENTO Y SOPORTE

### Tareas de Mantenimiento

**Diarias:**
- Verificar que los pedidos se procesen correctamente
- Revisar logs de errores (si hay sistema de logging)
- Verificar suscripciones en tiempo real

**Semanales:**
- Revisar capacidad de fechas especiales
- Verificar integridad de datos
- Backup de base de datos (según configuración de Supabase)

**Mensuales:**
- Limpieza de datos antiguos (si es necesario)
- Revisión de rendimiento
- Actualización de dependencias (si es seguro)

### Resolver Problemas Comunes

#### Problema: Usuario no puede iniciar sesión

**Posibles causas:**
1. Contraseña incorrecta
2. Usuario inactivo
3. Problema de red

**Solución:**
1. Verificar en la tabla `empleados` que el usuario existe y está activo
2. Resetear contraseña si es necesario
3. Verificar conexión a Supabase

#### Problema: Pedido no se actualiza en tiempo real

**Posibles causas:**
1. Suscripción no activa
2. Error en el componente

**Solución:**
1. Refrescar la página
2. Verificar consola del navegador para errores
3. Verificar que Supabase Realtime esté activo

#### Problema: No se genera PDF

**Posibles causas:**
1. Error en PDFKit
2. Datos faltantes
3. Problema de permisos

**Solución:**
1. Verificar consola para errores
2. Verificar que todos los datos del pedido estén completos
3. Regenerar el PDF

### Actualizar Contraseña de Usuario

**Desde la interfaz:**
1. Vaya a Empleados
2. Edite el usuario
3. Cambie la contraseña
4. Guarde

**Directamente en la base de datos (emergencia):**
1. Genere un hash bcrypt de la nueva contraseña
2. Actualice el campo `password_hash` en la tabla `empleados`

```sql
UPDATE empleados
SET password_hash = '[nuevo_hash_bcrypt]'
WHERE usuario = '[nombre_usuario]';
```

### Forzar Rol de Usuario

El usuario `dgarcias` está forzado a rol `developer` por código:

**Ubicación:** `app/page.tsx` y otros componentes con autenticación

```typescript
if (user.usuario === 'dgarcias') {
  user.rol = 'developer';
}
```

Para cambiar esto, modifique el código directamente.

---

## ❓ PREGUNTAS FRECUENTES

### ¿Cómo agrego un nuevo empleado desarrollador?

1. Vaya a **Empleados**
2. Cree un nuevo usuario
3. Seleccione rol **"Desarrollador"**
4. Guarde

Solo usuarios desarrolladores pueden crear otros desarrolladores.

### ¿Puedo eliminar el usuario admin?

**NO.** El usuario `admin` está hardcoded y no puede eliminarse. Es un usuario de seguridad.

### ¿Cómo cambio los precios de reventa?

1. Vaya a **Precios**
2. Sección **Productos de Reventa**
3. Edite el producto
4. Cambie el precio
5. Guarde

El cambio queda registrado en el historial.

### ¿Cómo restauro un producto eliminado?

Los productos eliminados tienen soft delete. Para restaurarlos:
1. Acceda a la base de datos directamente
2. Actualice el campo `activo` a `true`:

```sql
UPDATE variedad_precios
SET activo = true
WHERE id = [id_del_producto];
```

O para productos de reventa:

```sql
UPDATE reventa_productos
SET activo = true
WHERE id = [id_del_producto];
```

### ¿Cómo aumento el límite de capacidad de una fecha?

El límite de **12,000 sándwiches** está hardcoded en el código.

**Ubicación:** `app/nuevos-pedidos/page.tsx`

Busque la constante `CAPACIDAD_MAXIMA` y modifíquela.

### ¿Qué hago si Supabase está caído?

1. Verifique el estado de Supabase en su dashboard
2. Si es un problema temporal, espere
3. Si es prolongado:
   - Informe a los usuarios
   - Use el backup de datos si es necesario
   - Contacte soporte de Supabase

### ¿Cómo migro datos de producción?

**Para modificar la estructura:**
1. Cree la migración en Supabase
2. Pruebe en entorno de desarrollo primero
3. Ejecute en producción fuera de horarios pico
4. Haga backup antes

**Para importar datos:**
1. Use el SQL Editor de Supabase
2. Ejecute scripts de inserción/actualización
3. Verifique la integridad después

---

## 🛡️ SEGURIDAD

### Mejores Prácticas

✅ **Contraseñas:**
- Siempre use bcrypt para hashear contraseñas
- Nunca almacene contraseñas en texto plano
- Use contraseñas fuertes para usuarios admin

✅ **Permisos:**
- Revise periódicamente los usuarios activos
- Elimine usuarios que ya no trabajen en el negocio
- No comparta credenciales de desarrollador

✅ **Base de datos:**
- Configure Row Level Security (RLS) en Supabase
- Limite acceso solo a IPs conocidas si es posible
- Haga backups regulares

✅ **Código:**
- No cometa credenciales en el repositorio
- Use variables de entorno para secretos
- Mantenga dependencias actualizadas

### Auditoría

El sistema registra automáticamente:
- Quién tomó cada pedido
- Quién entregó cada pedido
- Quién modificó precios
- Cambios en la base de datos (mediante triggers si están configurados)

Revise estos registros periódicamente para detectar anomalías.

---

## 📞 SOPORTE TÉCNICO

### Documentación Adicional

- **Manual de Administrador:** Funcionalidades de administrador
- **Manual de Empleado:** Uso básico del sistema
- **Guía de Cliente:** Información para clientes

### Recursos Externos

- **Next.js Docs:** https://nextjs.org/docs
- **Supabase Docs:** https://supabase.com/docs
- **React Docs:** https://react.dev
- **Tailwind CSS:** https://tailwindcss.com/docs

### Reportar Problemas

Para reportar bugs o solicitar funcionalidades:
1. Documente el problema claramente
2. Incluya pasos para reproducirlo
3. Agregue capturas de pantalla si es posible
4. Registre el issue en el sistema de seguimiento (si existe)

---

## 📝 NOTAS FINALES

- **Mantenga este manual actualizado** cuando se agreguen nuevas funcionalidades
- **Documente cambios importantes** en la arquitectura
- **Capacite a nuevos desarrolladores** usando esta documentación
- **Reporte mejoras** al sistema

---

**Versión del Manual:** 1.0
**Fecha:** Diciembre 2025
**Sistema:** Las Delicias - Gestión de Pedidos
**Contacto de Desarrollo:** [Información de contacto]

---

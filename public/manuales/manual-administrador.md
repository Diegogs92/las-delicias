# 📚 MANUAL DEL ADMINISTRADOR
## Sistema de Gestión "Las Delicias"

---

## 📋 ÍNDICE

1. [Introducción](#introducción)
2. [Acceso al Sistema](#acceso-al-sistema)
3. [Página de Inicio](#página-de-inicio)
4. [Gestión de Pedidos](#gestión-de-pedidos)
5. [Crear Nuevo Pedido](#crear-nuevo-pedido)
6. [Gestión de Clientes](#gestión-de-clientes)
7. [Gestión de Precios](#gestión-de-precios)
8. [Cocina y Producción](#cocina-y-producción)
9. [Reportes](#reportes)
10. [Gestión de Usuarios](#gestión-de-usuarios)
11. [Configuración y Ajustes](#configuración-y-ajustes)
12. [Preguntas Frecuentes](#preguntas-frecuentes)

---

## 🎯 INTRODUCCIÓN

Como **Administrador** del sistema "Las Delicias", usted tiene acceso completo a todas las funcionalidades del sistema. Este manual le guiará en el uso de cada módulo para gestionar eficientemente su negocio.

### Permisos de Administrador
✅ Gestionar pedidos (crear, editar, eliminar)
✅ Gestionar clientes
✅ Gestionar precios y catálogo de productos
✅ Gestionar usuarios y empleados
✅ Generar reportes diarios
✅ Ver estadísticas y analíticas
✅ Acceso a cocina y producción

---

## 🔐 ACCESO AL SISTEMA

### Iniciar Sesión

1. Abra el navegador web e ingrese a la dirección del sistema
2. Ingrese su **usuario** y **contraseña** de administrador
3. Haga clic en **"Iniciar Sesión"**

> 💡 **Nota:** Si olvidó su contraseña, contacte al administrador principal o desarrollador del sistema.

### Cerrar Sesión

1. Haga clic en su nombre de usuario en la esquina superior derecha
2. Seleccione **"Cerrar Sesión"**

---

## 🏠 PÁGINA DE INICIO

Al ingresar, verá el **Dashboard Principal** con información clave del día:

### Panel de Resumen del Día

- **Pedidos Totales:** Cantidad total de pedidos del día
- **Pedidos Entregados:** Pedidos completados
- **Pedidos Pendientes:** Pedidos en preparación
- **Pedidos en Espera:** Clientes esperando su pedido
- **Total Sándwiches:** Cantidad total de unidades
- **Saldos Pagados/Pendientes:** Estado de pagos

### Panel de Resumen Histórico

Muestra métricas de todos los tiempos:
- Total de pedidos históricos
- Total de clientes registrados
- Ventas totales acumuladas
- Promedio por pedido

### Capacidad Especial Fiestas 2025

Visualiza la capacidad disponible para fechas especiales:
- **23 de diciembre**
- **24 de diciembre**
- **30 de diciembre**
- **31 de diciembre**

**Límite por fecha:** 12,000 sándwiches

### Resumen de Caja

Totales por medio de pago:
- Tarjeta débito/crédito
- Transferencia
- QR
- Efectivo

### Pedidos Listos para Entregar

Tarjetas flotantes con pedidos listos, mostrando:
- Código del pedido
- Cliente
- Cantidad de unidades
- Turno de retiro

---

## 📦 GESTIÓN DE PEDIDOS

### Acceder a Pedidos

1. Haga clic en **"Pedidos"** en el menú lateral
2. Verá la lista completa de todos los pedidos

### Buscar Pedidos

**Búsqueda rápida (Ctrl+F):**
1. Presione `Ctrl + F` o haga clic en el ícono de búsqueda
2. Ingrese: nombre del cliente, teléfono o código del pedido
3. Los resultados se filtran automáticamente

### Filtrar Pedidos

**Por Estado:**
- Todos
- Pendiente de cocina
- Señado
- En preparación
- Listo para entregar
- Entregado
- Cancelado

**Por Estado de Pago:**
- Señado (solo seña pagada)
- Pagado totalmente

**Por Medio de Pago:**
- Tarjeta
- Transferencia
- QR
- Efectivo

**Por Rango de Fechas:**
- Selector de fechas personalizadas
- Atajos: **Hoy**, **Mañana**, **Esta Semana**

### Ordenar Pedidos

Opciones de ordenamiento:
- **Pedidos recientes** (más nuevo primero)
- **Fecha de retiro** (próximo primero)
- **Hora de retiro**
- **Monto** (mayor a menor)
- **Apellido del cliente** (A-Z)

### Acciones sobre Pedidos

Para cada pedido puede:

#### 1. ✏️ Editar Pedido
- Haga clic en **"Editar"**
- Modifique los datos necesarios
- Guarde los cambios

> ⚠️ **Importante:** No se puede editar un pedido ya entregado.

#### 2. 🗑️ Eliminar Pedido
- Haga clic en **"Eliminar"**
- Confirme la acción

> ⚠️ **Solo administradores** pueden eliminar pedidos.

#### 3. 💰 Completar Pago del Saldo
- Haga clic en **"Completar Pago"**
- Seleccione el medio de pago del saldo
- Ingrese la fecha de pago
- Confirme

#### 4. ⏸️ Poner en Espera
- Solo disponible si el pedido está **pagado totalmente**
- Haga clic en **"Poner en espera"**
- El pedido aparecerá en la pantalla de "Pedidos en Espera"

#### 5. ✅ Marcar como Entregado
**Requisitos:**
- Estado: **Listo para entregar**
- Pago: **Pagado totalmente**

**Pasos:**
1. Haga clic en **"Entregar"**
2. Confirme la entrega
3. El sistema registra quién entregó y la hora

#### 6. 📄 Ver Comanda
- Haga clic en el ícono de documento
- Se descarga el PDF de la comanda

#### 7. 📱 Enviar WhatsApp
- Haga clic en el ícono de WhatsApp
- Se abre WhatsApp Web con un mensaje predefinido para el cliente

### Imprimir Comandas Masivamente

Para enviar múltiples pedidos a cocina:

1. Active el **modo de selección** (botón en la parte superior)
2. Marque los pedidos que desea enviar a cocina
3. Haga clic en **"Imprimir Comanda"**
4. Se genera un PDF con todas las comandas
5. Los pedidos cambian automáticamente a estado **"En preparación"**

### Notificaciones

El sistema muestra una alerta cuando hay pedidos con retiro en las próximas 2 horas.

---

## ➕ CREAR NUEVO PEDIDO

### Acceder al Formulario

1. Haga clic en **"Nuevo Pedido"** en el menú lateral
2. Complete el formulario paso a paso

### Paso 1: Datos del Cliente

#### Buscar Cliente Existente
1. Ingrese el **teléfono** del cliente
2. Si existe, los datos se completan automáticamente
3. Verifique que sean correctos

#### Crear Nuevo Cliente
1. Ingrese **Apellido** y **Nombre**
2. Ingrese **Teléfono**
3. Los datos se guardarán automáticamente

### Paso 2: Detalles del Pedido

#### Agregar Variedades de Sándwiches

1. Haga clic en **"Agregar variedad"**
2. Seleccione la **variedad** (ver lista de 18 variedades disponibles)
3. Ingrese la **cantidad** (múltiplos de 8, de 8 a 96)
4. Seleccione el **tipo de pan:**
   - Miga blanco
   - Miga negro
   - Arolladito
   - Tarteleta
   - Surtido

5. Para **Surtidos:** puede ingresar cantidad libre (sin restricción de múltiplos)

**Límites:**
- Máximo **12 variedades** por pedido
- Cantidades en múltiplos de 8 (excepto surtidos)

**Cálculo automático:**
El sistema calcula el precio total automáticamente según:
- Cantidad × Precio de la variedad

### Paso 3: Información de Pago

#### Precio Total
- Se muestra automáticamente según las variedades agregadas
- No se puede modificar manualmente

#### Seña (Obligatoria)
1. Ingrese el monto de la **seña**
2. Seleccione el **medio de pago de la seña:**
   - Tarjeta débito/crédito
   - Transferencia
   - QR
   - Efectivo
3. Seleccione la **fecha de pago de la seña**

> ⚠️ **Importante:** Es obligatorio ingresar la seña antes de guardar el pedido.

#### Pago Total (Opcional)
Si el cliente paga todo en el momento:
1. Marque la opción **"Completar pago total"**
2. Seleccione el **medio de pago del saldo**
3. Seleccione la **fecha de pago del saldo**

### Paso 4: Información de Retiro

#### Código del Pedido
- Se genera automáticamente
- Es único para cada pedido
- El cliente lo usará para retirar su pedido

#### Fecha de Retiro
Puede seleccionar:
- **Fechas especiales 2025:**
  - 23 de diciembre
  - 24 de diciembre
  - 30 de diciembre
  - 31 de diciembre
- **A partir del 1 de enero de 2026:** Cualquier fecha

> ⚠️ **Validación de Capacidad:** El sistema verifica que no se superen los 12,000 sándwiches por fecha especial.

#### Turno de Retiro
Seleccione:
- **Mañana** (hasta 12:00)
- **Tarde** (después de 12:00)
- **Hora específica** (ingrese la hora exacta)

#### Observaciones
- Campo opcional para notas especiales
- Ej: "Sin cebolla", "Cortar en 4", etc.

### Paso 5: Guardar el Pedido

1. Revise todos los datos
2. Haga clic en **"Guardar Pedido"**
3. El sistema valida:
   - Que se haya ingresado la seña
   - Que no se supere la capacidad por fecha
   - Que el código sea único
   - Para retiros del 23/12 y 24/12: debe estar pagado totalmente antes del 20/12

4. Si todo es correcto, se crea el pedido con estado **"Pendiente de cocina"**

### Validaciones Especiales

**Pedidos para 23/12 y 24/12:**
- Deben estar **pagados totalmente** antes del **20 de diciembre**
- El sistema no permitirá guardar con solo seña después de esa fecha

---

## 👥 GESTIÓN DE CLIENTES

### Acceder al Módulo de Clientes

1. Haga clic en **"Clientes"** en el menú lateral
2. Verá la lista completa de clientes

### Buscar Clientes

- Use el campo de búsqueda para filtrar por **nombre** o **teléfono**
- Los resultados se filtran en tiempo real

### Información Visible

Para cada cliente:
- **Apellido y Nombre**
- **Teléfono** (con enlace directo a WhatsApp)
- **Cantidad de pedidos** realizados
- **Fecha de registro**

### Editar Cliente

1. Haga clic en **"Editar"** junto al cliente
2. Modifique **nombre** o **teléfono**
3. Haga clic en **"Guardar"**

### Eliminar Cliente

1. Haga clic en **"Eliminar"**
2. Confirme la acción

> ⚠️ **Advertencia:** Al eliminar un cliente, también se eliminan todos sus pedidos asociados.

### Estadísticas de Clientes

En la parte superior verá:
- **Total de clientes** registrados
- **Total de pedidos** en el sistema
- **Promedio de pedidos** por cliente

---

## 💵 GESTIÓN DE PRECIOS

### Acceder al Módulo de Precios

1. Haga clic en **"Precios"** en el menú lateral
2. Verá todas las variedades y sus precios

### Ver Precios Actuales

La tabla muestra:
- **Nombre de la variedad**
- **Precio actual**
- **Categoría** (Sandwiches, Bocaditos, Picadas)
- **Fecha de última actualización**

### Editar Precio de una Variedad

1. Haga clic en **"Editar"** junto a la variedad
2. Modifique:
   - **Nombre de la variedad**
   - **Precio**
   - **Categoría**
3. Haga clic en **"Guardar"**

> 💡 **Nota:** El cambio se aplicará inmediatamente a todos los nuevos pedidos.

### Eliminar Variedad del Catálogo

1. Haga clic en **"Eliminar"**
2. Confirme la acción
3. La variedad se marca como eliminada (soft delete)
4. No aparecerá al crear nuevos pedidos, pero los pedidos existentes la conservan

### Crear Nueva Variedad

1. Haga clic en **"Crear Nuevo Producto"**
2. Complete el formulario:
   - **Nombre** de la variedad
   - **Precio**
   - **Categoría**
   - **Crear para:** Pedidos, Reventa, o Ambos
3. Haga clic en **"Guardar"**

### Autocompletado

Al escribir el nombre de una variedad:
- El sistema sugiere variedades existentes
- Puede crear una nueva o usar una existente

### Gestión de Catálogo de Reventa

(Solo si el módulo de reventa está activo)

En la sección **"Productos de Reventa"**:
- Ver productos para revendedores
- Editar nombre y precio
- Eliminar productos

### Historial de Cambios de Precio

En la parte inferior verá:
- **Últimos 14 cambios** de precio
- Fecha del cambio
- Usuario que realizó el cambio
- Precio anterior y nuevo precio

---

## 👨‍🍳 COCINA Y PRODUCCIÓN

### Pantalla de Cocina

#### Acceder
1. Haga clic en **"Cocina"** en el menú lateral
2. O use la vista especial para tablet (sin navegación)

#### Vista KDS (Kitchen Display System)

Muestra pedidos en preparación en formato de **tarjetas grandes**:

**Información por tarjeta:**
- Número de pedido (en grande)
- Cliente
- Cantidad de unidades
- Turno de retiro
- Indicador si está en espera (pulse rojo)

#### Marcar Pedido como Listo

1. Haga clic en la **tarjeta del pedido**
2. Confirme en el modal que el pedido está listo
3. El estado cambia a **"Listo para entregar"**
4. El pedido desaparece de la pantalla de cocina
5. Aparece en las tarjetas flotantes globales

#### Ver Pedidos Listos

1. Haga clic en **"Ver pedidos listos"**
2. Verá todos los pedidos listos para entregar
3. Puede:
   - **Devolver a preparación** (si hubo un error)
   - **Devolver a pendiente de cocina** (si necesita rehacerse)

#### Métricas de Cocina

En la parte superior:
- **Total en preparación**
- **Total listos para entregar**
- **Cantidad de sándwiches** por estado

#### Actualización Automática

La pantalla se actualiza:
- Cada **12 segundos** automáticamente
- En **tiempo real** cuando hay cambios en la base de datos

### Pantalla de Producción

#### Acceder
1. Haga clic en **"Producción"** en el menú lateral

#### Selector de Fecha
- Vea la producción de cualquier día
- Use el selector para cambiar de fecha

#### Tabla de Variedades

Muestra resumen por variedad para planificar la producción:

| Posición | Variedad | Cantidad | Pedidos | % del Total |
|----------|----------|----------|---------|-------------|
| 1 | Jamón y queso | 240 | 8 | 25% |
| 2 | Pollo y verdura | 192 | 6 | 20% |
| ... | ... | ... | ... | ... |

**Ordenamiento:**
- Las variedades se ordenan por cantidad (mayor a menor)

#### Totales

En la parte superior:
- **Total de sándwiches** del día
- **Variedades distintas**
- **Pedidos totales**

#### Actualizar Datos

Haga clic en el botón **"Actualizar"** para refrescar los datos.

---

## 📊 REPORTES

### Acceder al Módulo de Reportes

1. Haga clic en **"Reportes"** en el menú lateral

### Selector de Fecha

- Por defecto muestra la fecha actual
- Use el selector para generar reportes de días pasados

### Reporte de Movimientos del Día

#### Generar Reporte
1. Seleccione la fecha deseada
2. Haga clic en **"Generar Reporte de Movimientos"**
3. Se descarga un PDF con:

**Contenido del Reporte:**
- **Resumen de ingresos** del día
- **Detalle por medio de pago:**
  - Tarjeta débito/crédito
  - Transferencia
  - QR
  - Efectivo
- **Lista de todos los movimientos:**
  - Código de pedido
  - Cliente
  - Monto de seña
  - Monto de saldo
  - Total
  - Medio de pago
- **Totales generales:**
  - Total en señas
  - Total en saldos
  - Total general

### Reporte de Entregas del Día

#### Generar Reporte
1. Seleccione la fecha deseada
2. Haga clic en **"Generar Reporte de Entregas"**
3. Se descarga un PDF con:

**Contenido del Reporte:**
- **Lista de pedidos entregados:**
  - Código de pedido
  - Cliente
  - Cantidad de unidades
  - Monto total
  - Empleado que entregó
  - Hora de entrega
- **Totales:**
  - Total de pedidos entregados
  - Total de unidades
  - Total en dinero

### Uso de los Reportes

- **Cierre de caja:** Use el reporte de movimientos para cuadrar caja
- **Control de entregas:** Verifique qué empleado entregó cada pedido
- **Auditoría:** Consulte reportes de días pasados

---

## 👤 GESTIÓN DE USUARIOS

### Acceder al Módulo de Usuarios

1. Haga clic en **"Empleados"** en el menú lateral
2. Verá la lista de todos los usuarios del sistema

### Roles Disponibles

El sistema tiene 3 roles:

#### 1. 👔 Empleado (user)
- Puede crear y gestionar pedidos
- Acceso a cocina y producción
- **NO puede:**
  - Eliminar pedidos
  - Gestionar usuarios
  - Ver reportes
  - Editar precios

#### 2. 👨‍💼 Administrador (admin)
- Acceso completo a todas las funcionalidades
- Puede gestionar usuarios
- Puede eliminar pedidos
- Acceso a reportes
- Gestión de precios y clientes

#### 3. 👨‍💻 Desarrollador (developer)
- Acceso completo como administrador
- Acceso adicional al módulo de **Reventa**
- Puede gestionar usuarios desarrolladores
- Herramientas de mantenimiento

### Crear Nuevo Usuario

1. Haga clic en **"Crear Nuevo Usuario"**
2. Complete el formulario:
   - **Nombre completo**
   - **Nombre de usuario** (para login)
   - **Contraseña**
   - **Rol** (Empleado, Administrador, Desarrollador)
3. Haga clic en **"Guardar"**

> 💡 **Nota:** El nombre de usuario debe ser único.

### Editar Usuario

1. Haga clic en **"Editar"** junto al usuario
2. Puede modificar:
   - Nombre completo
   - Rol
3. Haga clic en **"Guardar"**

### Cambiar Contraseña

1. En la edición del usuario, haga clic en **"Cambiar contraseña"**
2. Ingrese la nueva contraseña
3. Haga clic en **"Guardar"**

### Eliminar Usuario

1. Haga clic en **"Eliminar"** junto al usuario
2. Confirme la acción

> ⚠️ **Restricción:** No se pueden eliminar usuarios con rol **Desarrollador** a menos que usted también sea desarrollador.

### Estadísticas de Desempeño

Para cada empleado verá:
- **Pedidos asignados** (pedidos que tomó)
- **Pedidos entregados** (pedidos que entregó)
- **Pedidos pendientes**
- **Ventas totales** generadas

### Resumen General

En la parte superior:
- **Usuarios activos** en el sistema
- **Pedidos entregados** totales
- **Ventas totales** del negocio

---

## ⚙️ CONFIGURACIÓN Y AJUSTES

### Modo Oscuro / Claro

1. Haga clic en el ícono de **sol/luna** en la barra superior
2. El tema cambia automáticamente
3. La preferencia se guarda en el navegador

### Vistas Especiales

#### Vista Tablet (Cocina)
- Acceda a `/cocina` agregando `?tablet=true` a la URL
- Se oculta la navegación lateral
- Optimizada para pantallas táctiles en cocina

#### Vista TV (Lista de Espera)
- Acceda a `/pedidos-en-espera` agregando `?tv=true` a la URL
- Pantalla completa sin navegación
- Ideal para mostrar en TV en el área de espera

### Actualización Automática

El sistema se actualiza automáticamente:
- **Página de Pedidos:** Cada 7 segundos
- **Cocina:** Cada 12 segundos
- **Lista de Espera:** Cada 10 segundos
- **Tiempo Real:** Suscripciones instantáneas a cambios en la base de datos

### Notificaciones del Navegador

El sistema puede mostrar notificaciones del navegador para:
- Pedidos con retiro próximo
- Nuevos pedidos en espera
- Pedidos listos para entregar

(Configure los permisos en su navegador)

---

## ❓ PREGUNTAS FRECUENTES

### ¿Qué hago si un cliente quiere cancelar un pedido?

1. Vaya a **Pedidos**
2. Busque el pedido del cliente
3. Haga clic en **"Eliminar"**
4. Confirme la eliminación
5. Procese la devolución del dinero fuera del sistema

### ¿Cómo modifico un pedido ya creado?

1. Vaya a **Pedidos**
2. Busque el pedido
3. Haga clic en **"Editar"**
4. Realice los cambios necesarios
5. Guarde

> ⚠️ No se puede editar un pedido ya entregado.

### ¿Qué hago si se agotó la capacidad de una fecha?

El sistema muestra en tiempo real la capacidad disponible:
- Si una fecha alcanzó el límite de 12,000 sándwiches, no permitirá crear más pedidos para esa fecha
- Ofrezca al cliente otra fecha disponible
- Consulte la disponibilidad en la página de inicio

### ¿Cómo marco un pedido como entregado?

**Requisitos previos:**
- El pedido debe estar en estado **"Listo para entregar"**
- Debe estar **pagado totalmente**

**Pasos:**
1. Vaya a **Pedidos**
2. Busque el pedido
3. Haga clic en **"Entregar"**
4. Confirme

### ¿Qué hago si un cliente llega antes de que su pedido esté listo?

1. Vaya a **Pedidos**
2. Busque el pedido del cliente
3. Verifique que esté **pagado totalmente**
4. Haga clic en **"Poner en espera"**
5. El pedido aparecerá en la pantalla de **"Pedidos en Espera"**
6. Cuando el pedido esté listo, entréguelo normalmente
7. Se quitará automáticamente de la lista de espera

### ¿Cómo agrego un nuevo empleado?

1. Vaya a **Empleados**
2. Haga clic en **"Crear Nuevo Usuario"**
3. Complete:
   - Nombre completo
   - Nombre de usuario
   - Contraseña
   - Seleccione rol **"Empleado"**
4. Guarde

### ¿Cómo cambio el precio de una variedad?

1. Vaya a **Precios**
2. Busque la variedad
3. Haga clic en **"Editar"**
4. Modifique el precio
5. Guarde

> 💡 El cambio se aplica inmediatamente solo a nuevos pedidos. Los pedidos existentes mantienen el precio original.

### ¿Cómo sé qué empleado tomó o entregó un pedido?

El sistema registra automáticamente:
- **Empleado que tomó el pedido:** Se guarda al crear
- **Empleado que entregó:** Se guarda al marcar como entregado

Esta información aparece en:
- Los detalles de cada pedido
- El reporte de entregas

### ¿Qué significa cada estado del pedido?

| Estado | Significado |
|--------|-------------|
| **Pendiente de cocina** | Pedido recién creado, aún no enviado a cocina |
| **En preparación** | Comanda impresa, cocina está preparándolo |
| **Listo para entregar** | Pedido terminado, esperando al cliente |
| **Entregado** | Pedido completado y entregado al cliente |
| **Cancelado** | Pedido cancelado |

### ¿Cómo genero el reporte de cierre de caja?

1. Vaya a **Reportes**
2. Seleccione la fecha (hoy o día pasado)
3. Haga clic en **"Generar Reporte de Movimientos"**
4. El PDF mostrará todos los ingresos del día por medio de pago
5. Use estos datos para cuadrar la caja

### ¿Puedo ver pedidos de días anteriores?

Sí:
1. Vaya a **Pedidos**
2. Use el filtro de **rango de fechas**
3. Seleccione las fechas deseadas
4. Los pedidos se filtrarán automáticamente

### ¿Cómo envío un mensaje de WhatsApp a un cliente?

Desde la lista de pedidos:
1. Haga clic en el ícono de **WhatsApp** junto al pedido
2. Se abre WhatsApp Web con un mensaje predefinido
3. Modifique el mensaje si es necesario
4. Envíe

---

## 📞 SOPORTE TÉCNICO

Si encuentra algún problema o tiene dudas:

1. **Consulte este manual** primero
2. **Contacte al administrador principal** del sistema
3. **Reporte problemas técnicos** al desarrollador

---

## 📝 NOTAS FINALES

- **Actualice este manual:** Si se agregan nuevas funcionalidades
- **Capacite a nuevos usuarios:** Use este manual como guía
- **Reporte mejoras:** Sugiera mejoras al sistema

---

**Versión del Manual:** 1.0
**Fecha:** Diciembre 2025
**Sistema:** Las Delicias - Gestión de Pedidos

---


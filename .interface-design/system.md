# Interface System

## Dirección
- Estilo operativo sobrio, consistente con módulos administrativos.
- Jerarquía clara con foco en legibilidad y densidad controlada.

## Móvil Edge-to-Edge
- Usar `viewport-fit=cover` para extender la app al área de barra de estado.
- Definir `theme-color` por esquema claro/oscuro para continuidad visual del sistema.
- Mantener fondo base en `html` y `body` (`bg-app-canvas` / dark equivalente).
- Usar `min-height: 100dvh` en `body` para cubrir viewport dinámico móvil.

## Color y Superficie
- Claro: fondo base `#f8fafc`.
- Oscuro: fondo base `#0f172a`.
- Evitar cortes visuales en top-area; el fondo de raíz siempre debe coincidir con el canvas de app.

## Regla de implementación
- Todo cambio de layout móvil debe preservar continuidad del fondo desde status bar hasta contenido.

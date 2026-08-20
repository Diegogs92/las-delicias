# Despacho — Controlador fiscal

Cómo entran al panel las operaciones que registra la registradora del mostrador.

## El equipo

| Dato | Valor |
|---|---|
| Marca / modelo | SAM4S NR-330F |
| Registro del controlador | SESHRA0000046630 |
| Punto de venta | 16 |
| CUIT emisor | 30715713639 (PANIFICACIÓN LAS DELICIAS SRL) |
| Red | 192.168.1.40 · USB en modo *Host Pendrive* |

## Los archivos .PEM

El equipo exporta reportes firmados por AFIP. Son **CMS/PKCS#7 SignedData** en base64
entre cabeceras `-----BEGIN CMS-----`, con un XML en **iso-8859-1** adentro.

| Prefijo | Reporte | Contenido |
|---|---|---|
| `F8010` | Cinta Testigo Digital | Detalle ticket por ticket del período |
| `F8011` | Auditoría | Cierres Z con los totales oficiales |
| `F8012` | Cinta Testigo Digital vacía | Período sin comprobantes (`codigoTipoInfRep` 908) |

Dos detalles del formato que obligan a parsear BER a mano y no a buscar `<?xml` y cortar:

1. Las longitudes son **indefinidas** (`80 … 00 00`), no DER definido. Si se asume que un
   contenido indefinido llega hasta el final del archivo, el lector se sigue de largo y
   levanta también los OCTET STRING de los certificados.
2. El XML viene **partido en OCTET STRING de 1 KB**. Entre porción y porción hay 4 bytes
   de header (`04 82 04 00`) que, sin sacar, quedan incrustados en medio del XML.

Está resuelto en [lib/despacho/cms.ts](lib/despacho/cms.ts), verificado byte a byte contra
`openssl cms -verify -noverify -inform PEM`.

## Qué registra (y qué no)

Un ticket real:

```
numeroComprobante 379018 · 2026-07-01T06:59:03 · $13.000,00 · EFECTIVO
  item: DEPT01 PANADERIA · cant 1 · IVA 10,50% · $13.000,00
```

- **No hay productos.** La caja carga por departamento: `DEPT01 PANADERIA`,
  `DEPT02 VARIOS`, `DEPT03 PAN FRANCES`, `DEPT04 MASAS`, `DEPT05 ESPECIALIDADES`,
  `DEPT06 SANDWICHS`. Ese es todo el detalle que existe.
- El **cajero** no tiene campo propio: es la última línea del texto de transparencia
  fiscal (`textoLibre3`).
- Los **anulados** vienen en `$0` y sin items, pero AFIP **los cuenta** dentro de los
  comprobantes del cierre Z. Al conciliar cantidades hay que incluirlos.
- Es información por **período cerrado**. No es tiempo real y no pretende serlo.

## Cómo se importa

El archivo **no se sube**: la cinta de un mes son 38 MB y 21.000 comprobantes, muy por
encima del límite de body de una API route en Vercel (4,5 MB) y de su timeout. Entonces:

1. El navegador lee el `.PEM`, lo descifra y lo parsea.
2. Manda los tickets a `/api/despacho/importar` en lotes de 1.000.
3. Cada lote es una llamada a `despacho_importar_lote`, que resuelve todo en una transacción.

**Reimportar es seguro.** La identidad de un ticket es fiscal —punto de venta + tipo +
número— y hay un `UNIQUE` sobre eso: subir dos veces el mismo mes actualiza, no duplica.

## Control contra AFIP

La pantalla compara **por día** lo importado contra los cierres Z. Una diferencia mayor a
un peso se marca en amarillo y casi siempre significa que falta subir la cinta testigo de
esos días.

Va por día y no por cierre porque **un día puede tener más de un Z**: el equipo se cierra
dos veces y la venta queda repartida. En julio 2026 pasa tres veces (19, 21 y 28). Comparar
cada Z contra el total del día marca descuadres que no existen.

Con los archivos de julio 2026 la conciliación da **exacta**: $217.290.722,90 en 21.141
comprobantes (107 anulados), contra 34 cierres Z.

## Mapa de archivos

| Archivo | Rol |
|---|---|
| [lib/despacho/cms.ts](lib/despacho/cms.ts) | Descifra el CMS y devuelve el XML |
| [lib/despacho/cintaTestigo.ts](lib/despacho/cintaTestigo.ts) | Parsea cinta testigo y auditoría |
| [lib/despacho/importar.ts](lib/despacho/importar.ts) | Orquesta el envío por lotes |
| [lib/server/despachoRepositorio.ts](lib/server/despachoRepositorio.ts) | Persistencia |
| [app/despacho/page.tsx](app/despacho/page.tsx) | La sección Despacho |
| [app/api/despacho/](app/api/despacho/) | Importación y resumen |
| `supabase/migrations/20261221000000_*`, `…000100_*`, `…000200_*` | Tablas, funciones y conciliación por día |

## Por qué se llama Despacho y no Salón

Porque "salón" ya está tomado dos veces y significa otras cosas: hay un **rol** `salon`
que da acceso solo a la administración de la tienda virtual (ver [SALON_ROLE.md](SALON_ROLE.md)),
y existe el **precio de salón** en el módulo de precios. Esta sección es el despacho del
mostrador y se llama así en todos lados: ruta `/despacho`, tablas `despacho_*`, código en
`lib/despacho/`. La ven únicamente `admin` y `developer`.

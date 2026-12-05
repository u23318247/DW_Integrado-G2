# API REST — La Moda te Llama (LMLL)

Contrato entre el backend Spring Boot (`proyectomdweb`) y la SPA Angular (`frontend-angular`).
Todo lo que aparece aquí está implementado y probado (ver `src/test/.../integracion`).

- **Base URL**: la misma de la tienda. En local `http://localhost:8080`; todas las rutas de la API empiezan con `/api`.
  - Con `ng serve` (puerto 4200) usa un proxy hacia `http://localhost:8080` o llama a esa URL directamente: CORS permite `http://localhost:4200` y `http://127.0.0.1:4200`.
- **Formato**: JSON en UTF-8 (`Content-Type: application/json`). Fechas en ISO-8601 sin zona (`2026-12-03T21:56:07.740691`, hora de Lima). Montos en soles (`PEN`) como números con 2 decimales.
- **Moneda e IGV**: los precios del catálogo **ya incluyen IGV** (precio al consumidor). El backend no suma IGV: lo desglosa del total (`opGravada = total / 1.18`, `igv = total - opGravada`). La SPA debe mostrar el total tal cual lo devuelve el backend.
- **Base de datos** (tablas, semilla, cómo arrancar con PostgreSQL): ver [BASE_DE_DATOS.md](BASE_DE_DATOS.md).

## Índice

1. [Autenticación](#1-autenticación)
2. [Errores](#2-errores)
3. [Roles y permisos](#3-roles-y-permisos)
4. [Modelos comunes](#4-modelos-comunes)
5. [Catálogo](#5-catálogo)
6. [Carrito, checkout y pasarela de pagos](#6-carrito-checkout-y-pasarela-de-pagos)
7. [Cliente: mis pedidos, comprobantes, favoritos, reseñas](#7-cliente)
8. [Público: seguimiento, libro de reclamaciones y utilidades](#8-público)
9. [Administración](#9-administración)
10. [La SPA servida por Spring](#10-la-spa-servida-por-spring)
11. [Notas para el frontend](#11-notas-para-el-frontend)

---

## 1. Autenticación

La API es **stateless**: no hay sesión, cookies ni CSRF. Flujo:

1. `POST /api/auth/login` (o `/api/auth/registro`, o `/api/auth/google`) → la respuesta trae `token`.
2. La SPA guarda el token (p. ej. `localStorage`) y lo envía en **cada** petición a la API:
   ```
   Authorization: Bearer eyJhbGciOiJIUzI1NiJ9...
   ```
3. El token dura `expiraEnMs` (30 minutos por defecto). Vencido o inválido → la API responde `401` y la SPA debe volver a `/auth/login`.
4. Cerrar sesión = borrar el token en la SPA (`POST /api/auth/logout` existe solo como llamada explícita).

Usuarios de prueba (contraseña `admin123`): `admin@email.com` (ADMIN), `vendedor@email.com`, `almacen@email.com`, `repartidor@email.com`, `cliente@email.com`. Se crean solo fuera del perfil `prod` (propiedad `app.semilla.usuarios-prueba`).

### `AuthResponse` (respuesta de login, registro y Google)

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "tipo": "Bearer",
  "id": 1,
  "username": "admin@email.com",
  "nombre": "Admin General",
  "email": "admin@email.com",
  "rol": "ROLE_ADMIN",
  "roles": ["ROLE_ADMIN", "ROLE_USER"],
  "avatar": null,
  "expiraEnMs": 1800000
}
```

- `username` = correo (identificador de login). `nombre` = nombre visible.
- `rol` = rol principal: `ROLE_ADMIN` | `ROLE_VENDEDOR` | `ROLE_ALMACENERO` | `ROLE_REPARTIDOR` | `ROLE_CLIENTE`. `roles` incluye además `ROLE_USER`.
- `avatar` solo viene con Google (foto de perfil); en los demás casos es `null`.

### POST `/api/auth/login` — público

| Campo | Tipo | Regla |
|---|---|---|
| `username` | string | obligatorio (correo, no distingue mayúsculas) |
| `password` | string | obligatorio |

```json
{ "username": "cliente@email.com", "password": "admin123" }
```

`200` → `AuthResponse`. Errores: `400` (campos vacíos), `401` "Correo o contraseña incorrectos.", `429` (más de 25 intentos por minuto desde la misma IP).

### POST `/api/auth/registro` — público

| Campo | Tipo | Regla |
|---|---|---|
| `nombre` | string | obligatorio, máx. 60 |
| `email` | string | obligatorio, formato correo, máx. 150 (se guarda en minúsculas) |
| `password` | string | obligatorio, 6 a 72 caracteres |
| `dni` | string | opcional: vacío u 8 dígitos |
| `telefono` | string | opcional: vacío o 9 dígitos empezando con 9 |
| `direccion` | string | opcional, máx. 255 |

`201` → `AuthResponse` (queda logueado como `ROLE_CLIENTE`). Errores: `400` validación, `409` "El correo … ya está registrado. Inicia sesión.", `429`.

### GET `/api/auth/me` — con sesión (cualquier rol)

`200`:
```json
{
  "usuario": {
    "id": 5, "nombre": "Antonela Jaimes", "email": "cliente@email.com",
    "dni": "72345678", "telefono": "933221100", "direccion": "Av. Larco 789, Miraflores",
    "fechaRegistro": null
  },
  "rol": "ROLE_CLIENTE",
  "roles": ["ROLE_CLIENTE", "ROLE_USER"]
}
```
Úsalo para prellenar el checkout. Tras la primera compra, si el perfil no tenía DNI, celular o dirección, el backend los completa con los datos de esa compra. Error: `401`.

### POST `/api/auth/logout` — público

`200` → `{ "mensaje": "Sesión cerrada. Elimina el token guardado en el navegador." }`

### GET `/api/auth/google/config` — público

`200` → `{ "enabled": true, "clientId": "321720668991-....apps.googleusercontent.com" }`

### POST `/api/auth/google` — público

Body: `{ "credential": "<ID token que entrega Google Identity Services>" }`.
`200` → `AuthResponse` (crea la cuenta `ROLE_CLIENTE` si no existía; `avatar` = foto de Google).
Errores: `400` sin `credential`, `401` token de Google inválido/vencido, `503` Google no configurado (falta `GOOGLE_CLIENT_ID`), `429`.

---

## 2. Errores

**Todos** los errores (de la API, de seguridad y de archivos estáticos) tienen el mismo formato:

```json
{
  "timestamp": "2026-12-03T21:55:14.3475049",
  "status": 404,
  "error": "No encontrado",
  "message": "Producto no encontrado con ID: 99",
  "path": "/api/productos/99"
}
```

En errores de validación (`400`) se agrega `errores` (campo → mensaje). Los campos anidados usan punto e índice (`pago.metodo`, `items[1].cantidad`):

```json
{
  "timestamp": "2026-12-03T21:55:14.5685756",
  "status": 400,
  "error": "Solicitud inválida",
  "message": "Revisa los datos enviados: La contraseña es obligatoria. El correo es obligatorio.",
  "path": "/api/auth/login",
  "errores": {
    "password": "La contraseña es obligatoria.",
    "username": "El correo es obligatorio."
  }
}
```

| status | `error` | Cuándo |
|---|---|---|
| 400 | Solicitud inválida | validación, JSON mal formado, parámetro con tipo incorrecto, PIN incorrecto, datos de tarjeta con formato inválido |
| 401 | No autenticado | falta el token, es inválido o venció (también login fallido) |
| 402 | Pago rechazado | la pasarela rechazó el cobro |
| 403 | Acceso denegado | el rol no alcanza para la ruta o la acción |
| 404 | No encontrado | recurso inexistente, ruta `/api/...` inexistente, archivo estático inexistente, pedido/comprobante de otro usuario |
| 405 | Método no permitido | p. ej. `DELETE` en una ruta que solo acepta `GET` |
| 409 | Conflicto | stock insuficiente, correo ya registrado, transición de estado inválida, compra ya en proceso, SKU repetido |
| 415 | Tipo de contenido no soportado | cuerpo que no es `application/json` |
| 429 | Demasiadas peticiones | más de 25/min por IP en login, registro, Google, checkout o consultas DNI/RUC |
| 500 | Error interno | error inesperado (el detalle queda en el log del servidor) |
| 503 | Servicio no disponible | login con Google sin configurar |

La SPA puede mostrar `message` directamente al usuario: siempre está en español.

---

## 3. Roles y permisos

ADMIN puede todo. "Sesión" = cualquier usuario autenticado (incluye CLIENTE y el personal).

| Recurso | Público | Sesión | ADMIN | VENDEDOR | ALMACENERO | REPARTIDOR |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Catálogo, categorías, reseñas (leer), recomendaciones, envío, cupón (validar), tipo de cambio, DNI/RUC, tallas | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Cotizar carrito (`POST /api/checkout/cotizar`) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Seguimiento de pedido, libro de reclamaciones (registrar y consultar) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Comprar, mis pedidos, favoritos, publicar reseña, `/api/auth/me` | | ✔ | ✔ | ✔ | ✔ | ✔ |
| Comprobante (JSON/PDF/correo) | | dueño | ✔ | ✔ | | |
| Crear/editar productos y variantes | | | ✔ | ✔ | | |
| Eliminar productos | | | ✔ | | | |
| Dashboard | | | ✔ | ✔ | | |
| Ingresos por período | | | ✔ | | | |
| Ver pedidos (lista y detalle) | | | ✔ | ✔ | ✔ | ✔ |
| Cambiar estado de pedido | | | ✔ (todo) | ✔ (menos ENTREGADO) | | solo → ENVIADO |
| Confirmar entrega con PIN | | | ✔ | ✔ | | ✔ |
| Inventario (ver) | | | ✔ | ✔ | ✔ | |
| Inventario (reabastecer) | | | ✔ | | ✔ | |
| Reclamaciones (gestionar) | | | ✔ | ✔ | | |
| Cupones (listar) | | | ✔ | ✔ | | |
| Cupones (crear) | | | ✔ | | | |
| Actuator `/actuator/health`, `/actuator/info` | ✔ | | | | | |
| Actuator (métricas) | | | ✔ | | | |

---

## 4. Modelos comunes

### `ProductoDTO`

```json
{
  "id": 1,
  "nombre": "Sudadera con Capucha",
  "genero": "Unisex",
  "imagenUrl": "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=900",
  "precioBase": 89.90,
  "disponibilidad": true,
  "categoriaId": 1,
  "categoriaNombre": "Superiores",
  "tallas": ["S", "M", "L"],
  "colores": ["Negro", "Gris"],
  "variantes": [ /* ProductoDetalleDTO */ ]
}
```

`genero`: `Hombre` | `Mujer` | `Unisex`. `imagenUrl` puede ser una URL absoluta o una ruta local (`/img/logo.png`).

### `ProductoDetalleDTO` (variante = SKU con talla, color y stock)

```json
{
  "id": 1,
  "sku": "SUD-CAP-NI01",
  "nombreCompleto": "Sudadera con Capucha Nike Adulto Negro",
  "imagenUrl": "https://images.unsplash.com/...",
  "marca": "Nike",
  "talla": "S",
  "color": "Negro",
  "descripcion": "Algodón perchado con capucha y bolsillo canguro.",
  "stock": 120,
  "precioBase": 89.90,
  "precioAdicional": 0.00,
  "precioTotal": 89.90
}
```

**`id` de la variante = `varianteId` que se envía al carrito/checkout.** `precioTotal = precioBase + precioAdicional` es el precio de venta (IGV incluido).

### `PaginaDTO<T>`

```json
{ "contenido": [ ... ], "pagina": 0, "tamanio": 12, "totalElementos": 15, "totalPaginas": 2, "primera": true, "ultima": false }
```
`pagina` empieza en 0; `tamanio` máximo 100.

### `ComprobanteDTO`

```json
{
  "ventaId": 1,
  "tipo": "BOLETA",
  "serieCorrelativo": "B001-000001",
  "fechaEmision": "2026-12-03T21:56:07.7406909",
  "subtotal": 147.31,
  "igv": 26.51,
  "total": 173.82,
  "metodoPago": "TARJETA_CREDITO",
  "pdfUrl": "/api/comprobantes/1/pdf"
}
```
`subtotal` = operación gravada (sin IGV). `tipo`: `BOLETA` (serie `B001-`) o `FACTURA` (serie `F001-`). `metodoPago` (como quedó en BD): `TARJETA_CREDITO` | `TARJETA_DEBITO` | `YAPE` (Plin también se guarda como `YAPE`).

### `PedidoDTO` (mis pedidos y administración)

```json
{
  "id": 1,
  "codigoSeguimiento": "LMLL-7K3F9Q2M",
  "estado": "PAGADO",
  "estadoDescripcion": "Pago confirmado, preparando tu pedido",
  "total": 173.82,
  "fecha": "2026-12-03T21:56:07.740691",
  "items": [
    { "productoId": 1, "varianteId": 1, "sku": "SUD-CAP-NI01", "nombre": "Sudadera con Capucha",
      "imagen": "/img/productos/sudadera-capucha.jpg", "talla": "S", "color": "Negro",
      "cantidad": 2, "precio": 89.90, "subtotal": 179.80 }
  ],
  "cantidadPrendas": 2,
  "direccionEnvio": "Av. Larco 789, Miraflores, Lima, Lima (Ref.: Frente al parque)",
  "telefonoContacto": "933221100",
  "codigoEntrega": "1211",
  "comprobante": { /* ComprobanteDTO */ },
  "cliente": null,
  "pasos": [
    { "estado": "PAGADO",    "titulo": "Pago confirmado", "completado": true,  "actual": true  },
    { "estado": "ENVIADO",   "titulo": "En camino",       "completado": false, "actual": false },
    { "estado": "ENTREGADO", "titulo": "Entregado",       "completado": false, "actual": false }
  ],
  "puedeConfirmarRecepcion": false
}
```

- `estado`: `PENDIENTE` | `PAGADO` | `ENVIADO` | `ENTREGADO` | `CANCELADO`. Una compra aprobada nace en `PAGADO`. Si `estado` es `CANCELADO`, `pasos` tiene un solo elemento `{ "estado": "CANCELADO", "titulo": "Pedido cancelado", ... }`.
- `codigoSeguimiento`: código público **aleatorio** de 8 caracteres (`LMLL-XXXXXXXX`, sin 0/O ni 1/I/L). Trátalo como texto: no se deduce del id.
- `fecha`: fecha de registro del pedido.
- `items`: prendas compradas con el precio cobrado (una "foto": no cambia si luego se edita o elimina el producto; `productoId`/`varianteId` pueden ser `null` si el producto ya no existe). `cantidadPrendas` = suma de cantidades. Pedidos muy antiguos pueden tener `items: []`.
- `codigoEntrega`: PIN de 4 dígitos que el cliente dicta al repartidor. **Solo** viene en `/api/mis-pedidos` (en administración es `null`).
- `cliente`: **solo** en administración: `{ "id", "nombre", "email", "telefono", "dni" }`; en mis pedidos es `null`.
- `puedeConfirmarRecepcion`: `true` si el pedido está `ENVIADO` (mostrar botón "Ya lo recibí").

---

## 5. Catálogo

### GET `/api/categorias` — público

`200` → `[ { "id": 1, "nombre": "Superiores" }, { "id": 2, "nombre": "Polos" } ]`

### GET `/api/productos` — público

Lista completa (sin paginar) con filtros opcionales:

| Parámetro | Tipo | Descripción |
|---|---|---|
| `categoriaId` | número | categoría |
| `genero` | `Hombre` \| `Mujer` \| `Unisex` | con Hombre o Mujer también vienen las prendas Unisex |
| `texto` | string | busca en nombre y categoría (sin tildes ni mayúsculas) |
| `precioMin`, `precioMax` | número | rango sobre `precioBase` (inclusive) |
| `soloDisponibles` | boolean (default `false`) | `true` oculta productos no disponibles o sin stock (úsalo en la tienda) |
| `orden` | string | `relevancia` (default) \| `precio_asc` \| `precio_desc` \| `nombre_asc` \| `nombre_desc` \| `nuevos` |

`GET /api/productos?genero=Mujer&soloDisponibles=true&orden=precio_asc` → `200` `[ProductoDTO, ...]`.
Errores: `400` orden inválido ("Orden no válido: 'x'. Usa: …") o `precioMin > precioMax`.

### GET `/api/productos/paginado` — público

Mismos filtros + `page` (default 0) y `size` (default 12, máx. 100) → `200` `PaginaDTO<ProductoDTO>`.
Además acepta `disponibilidad` (boolean, opcional; lo usa el panel): `true` = solo productos activos, `false` = solo desactivados (no mira el stock). Sin el parámetro vienen todos.

### GET `/api/productos/{id}` — público

`200` → `ProductoDTO` (con `variantes`). `404` si no existe.

### GET `/api/productos/{id}/ficha` — público

Todo para la página de detalle en una sola llamada:

```json
{
  "producto": { /* ProductoDTO con variantes */ },
  "imagenes": ["https://...principal.jpg", "https://...variante.jpg"],
  "stockTotal": 1511,
  "agotado": false,
  "resenas": {
    "productoId": 1, "total": 1, "promedio": 5.0,
    "resenas": [ { "id": 1, "productoId": 1, "autor": "Prueba Dos", "calificacion": 5,
                   "comentario": "Muy buena calidad", "fechaCreacion": "2026-12-03T21:56:44.471154" } ]
  },
  "recomendaciones": [ /* hasta 4 ProductoDTO de otras categorías y género compatible */ ]
}
```
`agotado` = sin stock o `disponibilidad=false`. Para elegir talla/color usa `producto.variantes` (cada variante tiene su `stock` y `precioTotal`). `404` si no existe.

### GET `/api/recomendaciones/producto/{id}` — público

`200` → `{ "productoBase": "Sudadera con Capucha", "outfitSugerido": [ProductoDTO, ...] }`. `404`.

### GET `/api/resenas/producto/{productoId}` — público

`200` → `{ "productoId": 1, "total": 0, "promedio": 0.0, "resenas": [] }` (más recientes primero).

### POST `/api/productos` — ADMIN, VENDEDOR

| Campo | Regla |
|---|---|
| `nombre` | obligatorio, máx. 120 |
| `genero` | `Hombre` \| `Mujer` \| `Unisex` |
| `precioBase` | obligatorio, > 0, ≤ 99999.99 |
| `disponibilidad` | boolean obligatorio |
| `categoriaId` | obligatorio, debe existir |
| `imagenUrl` | opcional (máx. 255); vacío → `/img/logo.png` |

```json
{ "nombre": "Polo Test", "genero": "Unisex", "precioBase": 59.90, "disponibilidad": true, "categoriaId": 1, "imagenUrl": "/img/logo.png" }
```
`201` → `ProductoDTO` + cabecera `Location: /api/productos/{id}`. Un producto nuevo no tiene variantes: agrégalas con `POST /api/productos/{id}/variantes` para poder venderlo. Errores: `400` (incluye "La categoría seleccionada no existe."), `401`, `403`.

### PUT `/api/productos/{id}` — ADMIN, VENDEDOR

Mismo body que POST. `200` → `ProductoDTO`. No agrega ni borra variantes; si cambia `precioBase`, cada variante toma el nuevo precio base y conserva su `precioAdicional` (su `precioTotal` cambia). Errores: `400`, `404`.

### PATCH `/api/productos/{id}/disponibilidad` — ADMIN, VENDEDOR

Body `{ "disponibilidad": false }` → `200` `ProductoDTO`. `400` si falta el campo, `404`.

### POST `/api/productos/{id}/variantes` — ADMIN, VENDEDOR

| Campo | Regla |
|---|---|
| `talla` | obligatorio, máx. 20 |
| `color` | obligatorio, máx. 30 |
| `stock` | obligatorio, 0 a 100000 |
| `precioAdicional` | opcional, ≥ 0 (default 0) |
| `sku` | opcional, máx. 20 (si falta se genera, p. ej. `P19-CED3EB`) |
| `marca`, `descripcion`, `imagenUrl` | opcionales (default: `LMLL`, nombre e imagen del producto) |

```json
{ "talla": "M", "color": "Blanco", "stock": 5, "precioAdicional": 5 }
```
`201` → `InventarioItemDTO` (ver [Inventario](#get-apiadmininventario--admin-vendedor-almacenero)). Errores: `400`, `404`, `409` SKU repetido.

### DELETE `/api/productos/{id}` — ADMIN

`204` sin cuerpo (borra también sus variantes). `404`.

---

## 6. Carrito, checkout y pasarela de pagos

El carrito vive en el navegador. El backend **no confía en precios ni totales del cliente**: solo recibe `varianteId` + `cantidad` y calcula todo con los datos de la base.

### Ítem del carrito (`ItemCarritoRequest`)

```json
{ "varianteId": 12, "cantidad": 2 }
```
`varianteId` = `producto.variantes[i].id`; `cantidad` entre 1 y 20. Si la misma variante llega dos veces, se suman las cantidades.

### POST `/api/checkout/cotizar` — público

Resumen oficial del carrito (no crea nada). Úsalo en `/carrito` y en `/pago` para mostrar precios reales, stock, cupón, envío e IGV.

```json
{
  "items": [ { "varianteId": 1, "cantidad": 2 }, { "varianteId": 99999, "cantidad": 1 } ],
  "cuponCodigo": "LMLL10",
  "distrito": "Miraflores"
}
```
`items` obligatorio (1 a 50). `cuponCodigo` y `distrito` opcionales (sin distrito se estima con la tarifa de Lima).

`200`:
```json
{
  "valido": false,
  "problemas": ["La prenda con varianteId 99999 ya no existe."],
  "items": [
    { "varianteId": 1, "productoId": 1, "sku": "SUD-CAP-NI01", "nombre": "Sudadera con Capucha",
      "talla": "S", "color": "Negro", "imagenUrl": "https://...", "precioUnitario": 89.90,
      "cantidad": 2, "subtotal": 179.80, "stockDisponible": 120, "disponible": true, "problema": null },
    { "varianteId": 99999, "productoId": null, "sku": null, "nombre": null, "talla": null, "color": null,
      "imagenUrl": null, "precioUnitario": null, "cantidad": 1, "subtotal": null, "stockDisponible": 0,
      "disponible": false, "problema": "La prenda con varianteId 99999 ya no existe." }
  ],
  "cantidadPrendas": 2,
  "subtotal": 179.80,
  "cupon": { "valido": true, "codigo": "LMLL10", "porcentajeDescuento": 10.00, "descuento": 17.98,
             "totalConDescuento": 161.82, "mensaje": "Cupón aplicado: 10% de descuento." },
  "descuento": 17.98,
  "envio": { "distrito": "Miraflores", "zona": "Lima Metropolitana", "costoEnvio": 12.00,
             "envioGratisDesde": 299.00, "tiempoEstimado": "24 horas" },
  "costoEnvio": 12.00,
  "total": 173.82,
  "opGravada": 147.31,
  "igv": 26.51,
  "moneda": "PEN"
}
```

Reglas de cálculo:
- `subtotal` = Σ `precioUnitario × cantidad` de las líneas con `disponible: true`.
- `descuento` = cupón sobre el `subtotal` (si es válido).
- `costoEnvio` según distrito (ver `/api/envio/calcular`); **gratis si `subtotal - descuento ≥ 299.00`**.
- `total` = `subtotal - descuento + costoEnvio` (lo que se cobra).
- Línea con problema: `disponible: false` y `problema` = "… ya no está disponible.", "… está agotado." o "…: solo quedan N unidades.". No suma al subtotal.
- `valido: false` si alguna línea tiene problema o el cupón no aplica (`cupon.valido: false`, el motivo también va en `problemas`).

Errores: `400` (carrito vacío, cantidad fuera de rango, JSON inválido).

### POST `/api/checkout` — con sesión

Compra completa en **una sola llamada**: valida, cobra con la pasarela y registra el pedido.

```json
{
  "items": [ { "varianteId": 1, "cantidad": 2 } ],
  "cliente": {
    "nombres": "Antonela", "apellidos": "Jaimes Daza", "dni": "72345678",
    "email": "cliente@email.com", "telefono": "933221100"
  },
  "envio": {
    "direccion": "Av. Larco 789", "distrito": "Miraflores", "provincia": "Lima",
    "departamento": "Lima", "referencia": "Frente al parque"
  },
  "tipoComprobante": "BOLETA",
  "ruc": null,
  "razonSocial": null,
  "cuponCodigo": "LMLL10",
  "pago": {
    "metodo": "TARJETA_CREDITO",
    "numeroTarjeta": "4111 1111 1111 1111",
    "titular": "ANTONELA JAIMES",
    "vencimiento": "12/29",
    "cvv": "123"
  },
  "idempotencyKey": "6f1c2b8e-3c1d-4c55-9a1e-2b7f0d0c9e11"
}
```

| Campo | Regla |
|---|---|
| `items` | obligatorio, 1 a 50 ítems (`varianteId`, `cantidad` 1–20) |
| `cliente.nombres`, `cliente.apellidos` | obligatorios, máx. 60 |
| `cliente.dni` | 8 dígitos |
| `cliente.email` | correo válido (allí se "envía" el comprobante) |
| `cliente.telefono` | 9 dígitos empezando con 9 |
| `envio.direccion` | 5 a 150 caracteres |
| `envio.distrito` | obligatorio, máx. 60 (define el costo de envío) |
| `envio.provincia`, `envio.departamento` | opcionales, máx. 60 |
| `envio.referencia` | opcional, máx. 120 |
| `tipoComprobante` | `BOLETA` \| `FACTURA` |
| `ruc`, `razonSocial` | solo FACTURA: RUC de 11 dígitos (empieza con 10, 15, 17 o 20) y razón social (mín. 3) |
| `cuponCodigo` | opcional |
| `pago.metodo` | `TARJETA_CREDITO` \| `TARJETA_DEBITO` \| `YAPE` \| `PLIN` |
| `pago.numeroTarjeta`, `titular`, `vencimiento` (`MM/AA`), `cvv` | obligatorios para tarjeta |
| `pago.celular`, `pago.codigoAprobacion` (6 dígitos) | obligatorios para Yape/Plin |
| `idempotencyKey` | opcional pero **recomendado**: un UUID por intento de compra (`crypto.randomUUID()`), máx. 100 |

`201`:
```json
{
  "pedidoId": 1,
  "codigoSeguimiento": "LMLL-7K3F9Q2M",
  "estado": "PAGADO",
  "mensaje": "¡Pago aprobado! Tu pedido LMLL-7K3F9Q2M fue registrado.",
  "pago": {
    "codigoOperacion": "SIM-36D4931E80",
    "estado": "APROBADO",
    "metodo": "TARJETA_CREDITO",
    "medio": "VISA **** 1111",
    "monto": 173.82,
    "moneda": "PEN",
    "modo": "SIMULADO",
    "fecha": "2026-12-03T21:56:07.756925"
  },
  "comprobante": { /* ComprobanteDTO */ },
  "resumen": { /* CotizacionDTO con la que se cobró (items, cupón, envío, IGV) */ },
  "codigoEntrega": "1211",
  "direccionEnvio": "Av. Larco 789, Miraflores, Lima, Lima (Ref.: Frente al parque)",
  "telefonoContacto": "933221100"
}
```

Tras el `201`: vacía el carrito y navega a `/pago-resultado` mostrando esta respuesta (puedes guardarla en `sessionStorage`). Si se recarga la página, `GET /api/mis-pedidos/{pedidoId}` devuelve el mismo pedido con sus `items`.

Errores:

| status | Causa | `message` (ejemplos) |
|---|---|---|
| 400 | validación / formato de tarjeta o Yape | "El número de tarjeta no es válido.", "El vencimiento debe tener el formato MM/AA (ej. 12/29).", "El CVV debe tener 3 o 4 dígitos.", "El celular de Yape debe tener 9 dígitos y empezar con 9.", "Para FACTURA ingresa un RUC válido…", cupón inválido ("El cupón venció el …") |
| 401 | sin sesión | |
| 402 | pago rechazado | "Pago rechazado por el banco emisor: fondos insuficientes.", "La tarjeta está vencida.", "El código de aprobación de Plin es inválido o venció." |
| 409 | stock / concurrencia | "No se puede completar la compra: Sudadera… (talla S, Negro): solo quedan 2 unidades.", "Esta compra ya se está procesando. Espera unos segundos." |
| 429 | más de 25 compras por minuto desde la misma IP | |

Con `400`, `402` o `409` **no se crea nada ni se descuenta stock**: el usuario puede corregir y reintentar (con `402` conviene generar una nueva `idempotencyKey`).

### Pasarela de pagos SIMULADA (modo sandbox)

En local no hay credenciales reales: `app.pagos.modo=SIMULADO` activa `PasarelaSimulada` (no se mueve dinero ni se llama a servicios externos). Valida el formato como una pasarela real y decide con reglas fijas:

| Método | Datos de prueba | Resultado |
|---|---|---|
| Tarjeta | `4111 1111 1111 1111` (VISA) o `5555 5555 5555 4444` (Mastercard), cualquier titular, vencimiento futuro, CVV `123` | APROBADO |
| Tarjeta | `4000 0000 0000 0002` | RECHAZADO (402, fondos insuficientes) |
| Tarjeta | cualquier número válido con vencimiento pasado | RECHAZADO (402, vencida) |
| Tarjeta | número que no pasa Luhn, CVV o vencimiento con mal formato | 400 |
| Yape / Plin | celular `987654321` (cualquiera de 9 dígitos que empiece con 9) y código `123456` (cualquier código de 6 dígitos) | APROBADO |
| Yape / Plin | código `000000` | RECHAZADO (402) |

Paso a paso dentro de `POST /api/checkout` (una transacción):
1. Si la `idempotencyKey` ya se usó (15 min), devuelve la misma compra sin cobrar otra vez.
2. Recalcula la cotización con precios y stock de la BD, cupón y envío.
3. Reserva el stock (lo descuenta; si otra compra simultánea tomó las mismas unidades → 409).
4. Cobra con la pasarela. Si rechaza → 402 y se revierte todo (el stock vuelve).
5. Crea el pedido `PAGADO` con sus líneas (`items`), PIN de entrega y código de seguimiento, el comprobante (`B001-…`/`F001-…`) y suma el uso del cupón.
6. "Envía" el comprobante por correo (simulado: queda en el log del servidor).

Los datos de tarjeta nunca se guardan ni se registran en logs (solo `VISA **** 1111`).

### GET `/api/pagos/config` — público

Para la pantalla de pago (mostrar "modo de prueba" y los datos de prueba):
```json
{
  "modo": "SIMULADO",
  "moneda": "PEN",
  "mensaje": "Pasarela en modo de prueba: no se realizan cobros reales.",
  "metodos": ["TARJETA_CREDITO", "TARJETA_DEBITO", "YAPE", "PLIN"],
  "tarjetasPrueba": [
    { "numero": "4111111111111111", "marca": "VISA", "resultado": "APROBADO" },
    { "numero": "5555555555554444", "marca": "MASTERCARD", "resultado": "APROBADO" },
    { "numero": "4000000000000002", "marca": "VISA", "resultado": "RECHAZADO (fondos insuficientes)" }
  ],
  "tarjetaIndicaciones": "Cualquier titular, vencimiento futuro (MM/AA) y CVV de 3 dígitos.",
  "billeteraPrueba": { "celular": "987654321", "codigoAprobado": "123456", "codigoRechazado": "000000" }
}
```

### GET `/api/cupones/validar?codigo=LMLL10&subtotal=180` — público

Siempre `200` (salvo que falte `codigo` → `400`). `subtotal` = suma de productos (default 0).
```json
{ "valido": true, "codigo": "LMLL10", "porcentajeDescuento": 10.00, "descuento": 18.00, "totalConDescuento": 162.00, "mensaje": "Cupón aplicado: 10% de descuento." }
```
```json
{ "valido": false, "codigo": "VIP20", "porcentajeDescuento": null, "descuento": null, "totalConDescuento": null, "mensaje": "El cupón requiere una compra mínima de S/ 250.00." }
```
Cupones sembrados: `LMLL10` (10%, sin mínimo), `BIENVENIDO15` (15%, mínimo 100), `VIP20` (20%, mínimo 250). El checkout vuelve a validar el cupón.

### GET `/api/envio/calcular?distrito=Miraflores&subtotal=150` — público

`subtotal` = monto de productos ya con descuento.
```json
{ "distrito": "Miraflores", "zona": "Lima Metropolitana", "costoEnvio": 12.00, "envioGratisDesde": 299.00, "tiempoEstimado": "24 horas" }
```
Tarifas: ≥ S/ 299 gratis; Callao, Bellavista, La Perla S/ 15; distritos de Lima Metropolitana S/ 12; otros (provincias) S/ 25 en 3–5 días hábiles. Sin `distrito` se usa "Lima".

### GET `/api/envio/buscar-direccion?q=av larco` — público

Autocompletado con OpenStreetMap (requiere internet; si falla devuelve `[]`): `[ { "direccion": "Avenida José Larco, Miraflores, Lima, Perú" } ]`.

---

## 7. Cliente

Todas requieren sesión. El usuario sale del token (no se envía `usuarioId`).

### GET `/api/mis-pedidos`

`200` → `[PedidoDTO, ...]` del más reciente al más antiguo (con `codigoEntrega`).

### GET `/api/mis-pedidos/{id}`

`200` → `PedidoDTO`. `404` si no existe **o es de otro usuario**.

### POST `/api/mis-pedidos/{id}/confirmar-recepcion`

Sin body. `ENVIADO` → `ENTREGADO`. `200` → `PedidoDTO`. Errores: `404`, `409` si no está `ENVIADO`.

### GET `/api/comprobantes/{ventaId}` — dueño, ADMIN o VENDEDOR

`200` → `ComprobanteDTO`. `404` si no existe o no tienes acceso. (`ventaId` = `pedido.comprobante.ventaId`).

### GET `/api/comprobantes/{ventaId}/pdf` — dueño, ADMIN o VENDEDOR

`200` `application/pdf` con `Content-Disposition: attachment; filename="Comprobante_LMLL_B001-000001.pdf"`. El PDF lista cada prenda (talla, color, cantidad, importe), el envío/descuento neto, la operación gravada, el IGV, el total y el PIN de entrega. `?descargar=false` → `inline` (para abrirlo en otra pestaña). Como necesita el token, descárgalo con `HttpClient` (`responseType: 'blob'`) y crea un enlace con `URL.createObjectURL`; un `<a href>` directo no envía el token. Errores `401`/`404` en JSON.

### POST `/api/comprobantes/{ventaId}/enviar` — dueño, ADMIN o VENDEDOR

Body `{ "email": "otro@correo.com" }` → `202` `{ "mensaje": "Enviamos el comprobante B001-000001 a otro@correo.com." }` (correo simulado en el log). `400`, `404`.

### Favoritos

| Método y ruta | Body | Respuesta |
|---|---|---|
| GET `/api/favoritos` | | `200` `[ { "favoritoId": 1, "fechaAgregado": "2026-12-03T21:56:44.3", "producto": ProductoDTO } ]` |
| GET `/api/favoritos/ids` | | `200` `[3, 7]` (para pintar los corazones) |
| POST `/api/favoritos/toggle` | `{ "productoId": 3 }` | `200` `{ "enFavoritos": true, "favoritoId": 1, "productoId": 3 }` o `{ "enFavoritos": false, "productoId": 3 }` |
| DELETE `/api/favoritos/{productoId}` | | `204` (también si no estaba) |

Errores: `400` sin `productoId`, `404` producto inexistente.

### POST `/api/resenas`

```json
{ "productoId": 3, "calificacion": 5, "comentario": "Muy buena calidad" }
```
`calificacion` 1–5, `comentario` obligatorio (máx. 500). El autor es el nombre del usuario del token.
`201` → `{ "id": 1, "productoId": 3, "autor": "Prueba Dos", "calificacion": 5, "comentario": "Muy buena calidad", "fechaCreacion": "2026-12-03T21:56:44.4711536" }`. Errores: `400`, `401`, `404`.

---

## 8. Público

### GET `/api/seguimiento/{codigo}`

Busca **solo** por el código de seguimiento del pedido (`LMLL-XXXXXXXX`, sin distinguir mayúsculas); el id interno no sirve. Sin datos sensibles (ni dirección, ni teléfono, ni PIN, ni montos).
```json
{
  "codigoSeguimiento": "LMLL-7K3F9Q2M",
  "estado": "PAGADO",
  "estadoDescripcion": "Pago confirmado, preparando tu pedido",
  "mensaje": "Estamos alistando tus prendas. Sale a reparto en 24 a 48 horas.",
  "fechaCompra": "2026-12-03T21:56:07.740691",
  "cliente": "Antonela J.",
  "pasos": [ /* igual que PedidoDTO.pasos */ ]
}
```
`fechaCompra` = fecha de registro del pedido. `404` → "No encontramos un pedido con el código LMLL-XXXX. Revisa el código de tu comprobante (ej. LMLL-7K3F9Q2M)." La SPA puede leer `?codigo=` de la URL (`/seguimiento?codigo=LMLL-7K3F9Q2M`): ese enlace aparece en el correo.

### POST `/api/reclamaciones` — Libro de Reclamaciones

| Campo | Regla |
|---|---|
| `tipo` | `RECLAMO` \| `QUEJA` |
| `tipoDocumento` | `DNI` \| `CE` \| `RUC` \| `PASAPORTE` |
| `numeroDocumento` | 8 a 12 letras o dígitos |
| `nombresApellidos` | obligatorio, máx. 150 |
| `email` | obligatorio, correo válido, máx. 100 |
| `telefono` | opcional, máx. 20 |
| `direccion` | opcional, máx. 200 |
| `tipoBien` | `PRODUCTO` \| `SERVICIO` |
| `montoReclamado` | opcional, ≥ 0 |
| `descripcionBien` | obligatorio, máx. 255 |
| `detalleReclamo` | obligatorio, 10 a 3000 |
| `pedidoConsumidor` | obligatorio, máx. 3000 |

```json
{
  "tipo": "RECLAMO", "tipoDocumento": "DNI", "numeroDocumento": "72345678",
  "nombresApellidos": "Antonela Jaimes", "email": "cliente@email.com", "telefono": "933221100",
  "direccion": "Av Larco", "tipoBien": "PRODUCTO", "montoReclamado": 89.9,
  "descripcionBien": "Sudadera talla S", "detalleReclamo": "Llegó con una costura abierta en la manga.",
  "pedidoConsumidor": "Cambio de prenda"
}
```
`201`:
```json
{ "codigoReclamo": "REC-2026-00001", "estado": "PENDIENTE", "fechaRegistro": "2026-12-03T21:56:53.2683627",
  "plazoDiasHabiles": 15, "mensaje": "Registramos tu reclamo con el código REC-2026-00001. Te responderemos en un plazo máximo de 15 días hábiles." }
```
Las quejas usan el prefijo `QUE-`. Error `400` con `errores` por campo.

### GET `/api/reclamaciones/{codigo}`

`200` → `{ "codigoReclamo": "REC-2026-00001", "tipo": "RECLAMO", "estado": "PENDIENTE", "fechaRegistro": "...", "respuestaProveedor": null, "plazoDiasHabiles": 15 }`. `404`.

### Utilidades públicas

| Ruta | Respuesta |
|---|---|
| GET `/api/consulta/dni/{dni}` | `{ "dni", "nombres", "apellidos", "nombre", "encontrado": true, "origen" }` o `{ "encontrado": false, "mensaje" }`. `400` si no tiene 8 dígitos. Límite 25/min. |
| GET `/api/consulta/ruc/{ruc}` | `{ "ruc", "razonSocial", "direccion", "estado", "condicion", "encontrado": true, "origen" }` o `{ "encontrado": false, "mensaje" }`. `400` si no tiene 11 dígitos. |
| POST `/api/tallas/recomendar` | body `{ "altura": 175, "peso": 70, "genero": "HOMBRE", "contextura": "ATLETICA", "corteDeseado": "OVERSIZE" }` → `{ "tallaRecomendada": "XL", "confianzaPorcentaje": 91, "imcCalculado": 22.9, "ajusteNota": "...", "mensaje": "..." }`. `400` si altura no está entre 50–250 cm o peso entre 10–300 kg. |
| GET `/api/tipo-cambio` | `{ "monedaBase": "USD", "monedaDestino": "PEN", "tasa": 3.75, "compra": 3.73, "venta": 3.77, "fuente": "...", "actualizadoEn": "..." }` |
| GET `/api/tipo-cambio/convertir?monto=100&de=PEN` | `{ "montoOriginal": 100, "monedaOrigen": "PEN", "montoConvertido": 26.67, "monedaDestino": "USD", "tasa": 3.75 }` (`de=USD` convierte a soles) |
| GET `/api/estado` | `{ "estado": "UP", "aplicacion": "...", "version": "1.0.0", "timestamp": "..." }` |

---

## 9. Administración

### GET `/api/admin/dashboard` — ADMIN, VENDEDOR

Parámetro opcional `umbralStock` (default 25, 0–10000).
```json
{
  "totalProductos": 18,
  "productosDisponibles": 17,
  "totalVariantes": 360,
  "unidadesEnStock": 26151,
  "totalClientes": 1,
  "totalUsuarios": 5,
  "ingresosTotales": 173.82,
  "ingresosHoy": 173.82,
  "ingresosMesActual": 173.82,
  "ticketPromedio": 173.82,
  "ventasCobradas": 1,
  "totalPedidos": 1,
  "pedidosPorEstado": { "PENDIENTE": 0, "PAGADO": 1, "ENVIADO": 0, "ENTREGADO": 0, "CANCELADO": 0 },
  "reclamacionesPendientes": 0,
  "umbralStockCritico": 25,
  "stockCritico": [ /* hasta 20 InventarioItemDTO con stock <= umbral, de menor a mayor */ ]
}
```
Ingresos = ventas con pedido `PAGADO`, `ENVIADO` o `ENTREGADO`. `ingresosHoy` = lo cobrado hoy (hora del servidor). "Por despachar" = `pedidosPorEstado.PAGADO`.

### GET `/api/admin/ingresos` — ADMIN

`?anio=2026` → 12 puntos (Ene…Dic). `?anio=2026&mes=12` → un punto por día (`"1"`…`"31"`). Sin `anio` = año actual.
```json
{ "anio": 2026, "mes": null, "periodo": "ANUAL", "total": 173.82,
  "puntos": [ { "etiqueta": "Ene", "total": 0 }, "...", { "etiqueta": "Dic", "total": 173.82 } ] }
```
`400` si `mes` no está entre 1 y 12 o `anio` fuera de 2000–2100.

### GET `/api/admin/pedidos` — ADMIN, VENDEDOR, ALMACENERO, REPARTIDOR

| Parámetro | Descripción |
|---|---|
| `estado` | `PENDIENTE` \| `PAGADO` \| `ENVIADO` \| `ENTREGADO` \| `CANCELADO` |
| `q` | texto: código de seguimiento, id del pedido, nombre, correo o DNI del cliente |
| `desde`, `hasta` | fechas `YYYY-MM-DD` (inclusive) sobre la fecha del pedido |
| `page`, `size` | default 0 y 20 |

`200` → `PaginaDTO<PedidoDTO>` (con `cliente`, sin `codigoEntrega`). `400` estado inválido o `desde > hasta`.

### GET `/api/admin/pedidos/{id}` — mismo acceso

`200` → `PedidoDTO`. `404`.

### PATCH `/api/admin/pedidos/{id}/estado` — ADMIN, VENDEDOR, REPARTIDOR

Body `{ "estado": "ENVIADO" }` → `200` `PedidoDTO`.

Transiciones válidas: `PENDIENTE → PAGADO | CANCELADO`, `PAGADO → ENVIADO | CANCELADO`, `ENVIADO → ENTREGADO`. `ENTREGADO` y `CANCELADO` son finales.
- REPARTIDOR: solo puede poner `ENVIADO` (otro → `403`).
- VENDEDOR: no puede poner `ENTREGADO` (`403`; se usa el PIN).
- ADMIN: puede forzar `ENTREGADO`.
- Transición inválida o mismo estado → `409`.
- Al pasar a `CANCELADO` se **devuelve al stock** cada prenda del pedido (`items`).

### POST `/api/admin/pedidos/{id}/entregar` — ADMIN, VENDEDOR, REPARTIDOR

Body `{ "pin": "1211" }` (4 dígitos que dicta el cliente). `ENVIADO → ENTREGADO`. `200` → `PedidoDTO`. Errores: `400` PIN incorrecto o mal formado, `404`, `409` si no está `ENVIADO`.

### GET `/api/admin/inventario` — ADMIN, VENDEDOR, ALMACENERO

Parámetros: `umbral` (default 25), `soloCriticos` (default false), `q` (SKU, producto, color o talla exacta), `productoId`.
`200` → lista ordenada de menor a mayor stock:
```json
[ { "detalleId": 303, "productoId": 16, "producto": "Pantalón Cargo Black", "sku": "PAN-CAR-ZA03",
    "nombreCompleto": "Pantalón Cargo Black Zara Hombre Negro", "talla": "32", "color": "Negro",
    "marca": "Zara", "stock": 2, "precio": 119.90, "critico": true } ]
```
`precio` = precio de venta de la variante. `critico` = `stock <= umbral`.

### POST `/api/admin/inventario/{detalleId}/reabastecer` — ADMIN, ALMACENERO

Body `{ "cantidad": 10, "proveedor": "Gamarra" }` (`cantidad` 1–10000, `proveedor` opcional) → `200` `InventarioItemDTO` actualizado. `400`, `404`, `409` (modificación simultánea).

### GET `/api/admin/reclamaciones` — ADMIN, VENDEDOR

`?estado=PENDIENTE` opcional. `200` → registros completos (más recientes primero):
```json
[ { "id": 1, "codigoReclamo": "REC-2026-00001", "tipo": "RECLAMO", "tipoDocumento": "DNI",
    "numeroDocumento": "72345678", "nombresApellidos": "Antonela Jaimes", "email": "cliente@email.com",
    "telefono": "933221100", "direccion": "Av Larco", "tipoBien": "PRODUCTO", "montoReclamado": 89.9,
    "descripcionBien": "Sudadera talla S", "detalleReclamo": "...", "pedidoConsumidor": "Cambio de prenda",
    "fechaRegistro": "2026-12-03T21:56:53.268363", "estado": "PENDIENTE", "respuestaProveedor": null } ]
```

### PATCH `/api/admin/reclamaciones/{id}` — ADMIN, VENDEDOR

Body `{ "estado": "ATENDIDO", "respuestaProveedor": "Coordinamos el cambio." }`. `estado`: `PENDIENTE` | `EN_REVISION` | `ATENDIDO` (para `ATENDIDO` la respuesta es obligatoria). `200` → registro completo. `400`, `404`.

### Cupones

- GET `/api/cupones` — ADMIN, VENDEDOR → `[ { "id": 1, "codigo": "LMLL10", "porcentajeDescuento": 10.00, "montoMinimo": 0.00, "activo": true, "fechaExpiracion": "2027-12-03", "usosMaximos": 1000, "usosActuales": 0 } ]` (solo activos).
- POST `/api/cupones` — ADMIN → body `{ "codigo": "navidad25", "porcentajeDescuento": 25, "montoMinimo": 50, "fechaExpiracion": "2027-01-31", "usosMaximos": 100 }` (`codigo` 3–40 letras/números/`-`/`_`, se guarda en mayúsculas; `porcentajeDescuento` 1–90; `fechaExpiracion` futura; `usosMaximos` ≥ 1; opcionales: `montoMinimo`, `fechaExpiracion`, `usosMaximos`). `201` → cupón. `409` si el código existe.

---

## 10. La SPA servida por Spring

- El build de Angular se copia a `proyectomdweb/src/main/resources/static/angular/` (con `<base href="/">`) y se publica en la raíz: `/main.js`, `/chunk-XXXX.js`, `/styles.css`, `/favicon.ico`.
- Las imágenes siguen en `static/img/` → `/img/logo.png`.
- Toda ruta **sin extensión** que no sea `/api/...` ni `/actuator/...` devuelve `index.html` (fallback): `/`, `/productos`, `/producto/5`, `/carrito`, `/auth/login`, `/admin/pedidos`, rutas profundas.
- Un archivo inexistente (`/noexiste.js`) → `404` JSON. Una ruta `/api/...` inexistente → `404` JSON (nunca el `index.html`), aun sin token.
- Los archivos se sirven con `Cache-Control: no-cache` (el navegador revalida; tras un nuevo build no queda un `main.js` viejo).
- `/sw.js` es un service worker que se **auto-elimina**: limpia el service worker que registraban las antiguas vistas Thymeleaf. La SPA no debe registrar uno propio.

---

## 11. Notas para el frontend

1. **IGV**: los precios ya incluyen IGV. El `CartService` actual suma 18% encima del subtotal: debe dejar de hacerlo y mostrar `subtotal/descuento/costoEnvio/total/igv` de `POST /api/checkout/cotizar`.
2. **Carrito**: guarda `varianteId` (= `producto.variantes[i].id`) en cada ítem; sin variante no se puede comprar. El precio del carrito es solo referencial.
3. **Pago**: reemplaza el formulario PayU (`/pago/procesar-local` ya no existe) y los endpoints viejos `/api/pagos/crear-intento|confirmar|{codigo}` (eliminados) por **una** llamada a `POST /api/checkout`. Muestra el aviso de `GET /api/pagos/config` ("modo de prueba") y los datos de prueba.
4. **Rutas eliminadas** (eran de Thymeleaf o inseguras): `/auth/login` (POST de formulario), `/pago/**`, `/comprobante/**`, `/mis-pedidos/**` del backend, `/admin/**` del backend, `/api/pedidos/procesar`, `/api/pagos/crear-intento|confirmar|{codigo}|webhook`, `/api/tracking/{codigo}` (→ `/api/seguimiento/{codigo}`), `?usuario=` en favoritos (→ el usuario sale del token), `/monitoreo`.
5. **`/api/pedidos`** sigue existiendo solo como **alias** de `/api/mis-pedidos` (`GET /api/pedidos`, `GET /api/pedidos/{id}`, `POST /api/pedidos/{id}/confirmar-recepcion`): devuelve los pedidos del usuario del token e **ignora** `?usuarioId=`. Usa `/api/mis-pedidos` en código nuevo.
6. **Factura**: el RUC y la razón social se validan pero aún no se guardan (falta columna), así que el PDF de una factura muestra los datos del cliente, no los de la empresa.
7. **Imágenes**: las fotos del catálogo son locales (`/img/productos/...`); úsalas tal cual vienen en `imagenUrl` (con `<base href="/">` funcionan desde cualquier ruta).
8. **Fechas** sin zona horaria (hora del servidor, Lima). `fechaRegistro` del usuario puede venir `null`.
9. **Token vencido**: ante un `401` en cualquier llamada con token, borra el token y redirige a `/auth/login`.

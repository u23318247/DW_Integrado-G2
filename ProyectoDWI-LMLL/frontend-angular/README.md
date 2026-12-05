# La Moda te Llama — Frontend (Angular 21)

SPA de la tienda **La Moda te Llama (LMLL)**. Es la única tienda del proyecto: Spring Boot
(`../proyectomdweb`) la sirve como archivos estáticos desde `src/main/resources/static/angular/`
y expone la API REST en `/api`.

- Angular 21 (componentes standalone, signals, control flow `@if/@for`), sin SSR.
- Bootstrap 5.3 + Bootstrap Icons por CDN (`src/index.html`): se usa su grilla (`.container`, `.row`, `.col-*`)
  y utilidades (`d-flex`, `gap-*`, `d-lg-none`…). **Los componentes visuales son propios** (prefijo `lm-`).
- Pruebas unitarias con Vitest (`@angular/build:unit-test`).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm ci` | Instala dependencias exactas (no necesita `--legacy-peer-deps`). |
| `npm start` | `ng serve` en http://localhost:4200 con `proxy.conf.json` (`/api` y `/img` → `http://localhost:8080`). |
| `npx ng build` | Build de producción en `dist/frontend-angular/browser/`. |
| `npm run build:spring` | Build de producción + copia a `../proyectomdweb/src/main/resources/static/angular/` (vacía solo esa carpeta). |
| `npx ng test --watch=false` | Pruebas unitarias (Vitest + jsdom). |

Usa siempre el CLI del proyecto (`npx ng …`). Otro puerto o backend: `npx ng serve --port 4201 --proxy-config <tu-proxy>.json`.

## Estructura

```
src/
  index.html            Fuentes, Bootstrap, script que aplica el tema guardado antes de pintar
  styles.scss           Punto de entrada de estilos globales (solo @use de src/styles)
  styles/               SISTEMA DE DISEÑO (tokens + componentes CSS) — ver abajo
  app/
    app.routes.ts       Rutas lazy (con `title`)
    models/             Interfaces de la API (Producto, CartItem, Pedido…)
    services/           Estado y acceso a la API (signals)
    interceptors/       authInterceptor (JWT en Authorization)
    shared/
      ui/               Componentes reutilizables (app-price, app-product-card…)
      utils/            Funciones puras (variantes, filtros del catálogo, colores, tallas)
      app-header/ app-footer/
    features/           Páginas (home, productos, producto-detalle, carrito, pago…)
    testing/            Datos de prueba para specs
public/
  assets/               Logo (fondo claro/oscuro), fotos del hero, imagen de respaldo
  favicon.svg
```

`/img/...` está reservado para Spring (fotos de productos en `static/img/productos/`).
Los recursos propios de la SPA van en `public/assets/`.

### Rutas

| Ruta | Estado |
| --- | --- |
| `/`, `/productos`, `/producto/:id`, `/carrito` | Fase 1 (hechas) |
| `/auth/login`, `/auth/registro` (`invitadoGuard`), `/auth/logout` | Fase 2: sesión JWT, `?volver=` |
| `/pago` → `/pago-resultado?pedido=<id>` (`authGuard`) | Fase 2: checkout en 2 pasos con la pasarela SIMULADA |
| `/mis-pedidos?pedido=<id>` (`authGuard`), `/seguimiento?codigo=LMLL-…`, `/reclamaciones` | Fase 2 |
| `/admin/*` (`rolGuard(...ROLES_PANEL)`) | Fase 2 (panel) |

### Sesión y compra (fase 2)

- `AuthService` guarda en `localStorage` el token (`jwt_token`) y el usuario (`auth_user`: id, nombre, rol, roles,
  `expiraEn`). Cierra la sesión sola al vencer el token. `primerNombre()`, `hasPanelAccess()`, `tieneRol()`.
- `authInterceptor` agrega `Authorization: Bearer …` a `/api` y, ante un **401** (salvo login/registro/Google),
  cierra la sesión local y lleva a `/auth/login?volver=<página actual>`.
- Login y registro vuelven a `?volver=` (solo rutas internas: `rutaSegura()`); sin `volver`, el personal va al panel
  y el cliente al inicio (`destinoTrasLogin()`). Google se muestra solo si `/api/auth/google/config` lo habilita.
- `/pago`: el resumen sale de `POST /api/checkout/cotizar` (precios, stock, cupón, envío e IGV oficiales) y la compra es
  una sola llamada a `POST /api/checkout` con `idempotencyKey`. La pantalla muestra los datos de prueba de
  `/api/pagos/config` con botones "Usar" (tarjeta `4111…` aprobada, `4000 0000 0000 0002` rechazada; Yape/Plin código
  `123456` aprobado y `000000` rechazado). La respuesta se guarda en `sessionStorage` (`lmll_ultima_compra`).
- Comprobante PDF: `OrderService.descargarComprobantePdf(ventaId)` (Blob con el token) + `guardarPdf()`.
- UI compartida: `<app-order-timeline [pasos]>` (línea de tiempo del pedido), pipes `soles` y `fechaLmll`.
- Utilidades puras con pruebas en `shared/utils/cuenta.utils.ts` (validadores de DNI/celular/RUC/tarjeta, códigos, fechas).

Catálogo filtrable por URL (el header, footer y home enlazan así):
`/productos?categoria=polos&genero=hombre&q=jean&min=50&max=150&orden=precio-asc&pagina=2&disponible=1&favoritos=1`
(`genero=hombre|mujer` incluye lo unisex; `orden=relevancia|novedades|precio-asc|precio-desc|nombre`).

---

## Sistema de diseño

Estética de tienda de moda limpia (referencia Zara/Mango): mucho blanco, tipografía editorial,
fotos grandes recortadas, rojo del logo para las acciones principales y dorado como acento.
Mobile-first, tema claro por defecto y tema oscuro.

### Reglas

1. **Nunca uses colores fijos** en componentes: usa `var(--lm-…)`. Así todo funciona en claro y oscuro.
2. Reutiliza las clases `lm-*` y los componentes de `shared/ui` antes de crear estilos nuevos.
3. Estilos de componente cortos (presupuesto 8 kB por archivo). En SCSS de componentes:
   `@use 'styles/mixins' as mx;` (breakpoints y helpers; la ruta `src` está en `includePaths`).
4. Accesibilidad: todo botón de solo icono lleva `aria-label`; imágenes con `alt` (decorativas `alt=""`);
   foco visible (ya global); paneles con `inert` cuando están cerrados y `appFocusTrap` cuando abren.
5. Textos de interfaz en español, tuteando ("Agrega", "Elige tu talla").

### Tokens (`src/styles/_tokens.scss`)

| Grupo | Variables |
| --- | --- |
| Marca | `--lm-brand` (rojo del logo #b81020, fondos/botones), `--lm-brand-hover`, `--lm-brand-text` (rojo legible como texto), `--lm-brand-soft`, `--lm-on-brand` (texto sobre rojo), `--lm-accent` (dorado), `--lm-accent-text`, `--lm-accent-soft` |
| Neutros | `--lm-bg`, `--lm-surface`, `--lm-surface-2`, `--lm-surface-inverse`, `--lm-border`, `--lm-border-strong`, `--lm-text`, `--lm-text-muted`, `--lm-text-subtle`, `--lm-text-inverse`, `--lm-focus` |
| Estados | `--lm-success`, `--lm-warning`, `--lm-danger`, `--lm-info` y sus `*-soft` (fondos) |
| Tipografía | `--lm-font-display` (Cormorant Garamond, títulos), `--lm-font-body` (DM Sans, texto); tamaños `--lm-text-2xs … --lm-text-4xl`, `--lm-text-display`; `--lm-tracking-caps` |
| Espaciado | `--lm-space-1` (4px) … `--lm-space-9` (96px) |
| Radios | `--lm-radius-xs` (2px, botones/inputs), `-sm` (4px, imágenes), `-md` (8px, paneles), `-lg`, `-pill` |
| Sombras | `--lm-shadow-sm`, `--lm-shadow-md`, `--lm-shadow-lg` |
| Capas | `--lm-z-header` < `--lm-z-overlay` < `--lm-z-sheet` < `--lm-z-modal` < `--lm-z-toast` |
| Movimiento | `--lm-ease`, `--lm-dur-fast`, `--lm-dur`, `--lm-dur-slow` (se anulan con *prefers-reduced-motion*) |

**Breakpoints** (`_breakpoints.scss`, iguales a Bootstrap): `sm 576`, `md 768`, `lg 992`, `xl 1200`, `xxl 1400`.
```scss
@use 'styles/mixins' as mx;
.x { padding: var(--lm-space-4); @include mx.up(lg) { padding: var(--lm-space-6); } }
```
Mixins: `mx.up(bp)`, `mx.down(bp)`, `mx.label-caps($size)`, `mx.line-clamp($n)`, `mx.transition(props…)`,
`mx.visually-hidden`, `mx.focus-ring`.

### Tema claro / oscuro

`ThemeService` (`services/theme.service.ts`) pone `data-theme="light|dark"` y `data-bs-theme` en `<html>`
y lo guarda en `localStorage` (`lmll_theme`).
```ts
theme = inject(ThemeService);
theme.alternar();        // o theme.establecer('dark')
theme.esOscuro();        // signal<boolean>
theme.logoUrl();         // logo correcto para el fondo actual
```
`_bootstrap-bridge.scss` conecta las variables de Bootstrap (`--bs-body-bg`, `--bs-border-color`,
`form-control`, `btn-primary`…) con los tokens, y mantiene clases heredadas (`.btn-brand`, `.text-brand`,
`.text-gold`, `.brand-font`, `--bs-brand`) para las páginas antiguas.

### Clases CSS (`src/styles/`)

**Layout y tipografía** (`_layout.scss`)
```html
<section class="lm-section">            <!-- --tight (menos aire) · --surface (fondo crema) -->
  <div class="container">
    <div class="lm-section-header">
      <div>
        <span class="lm-eyebrow">Recién llegados</span>
        <h2 class="lm-section-header__title">Novedades</h2>
        <p class="lm-section-header__text">Texto opcional</p>
      </div>
      <a class="lm-link lm-link--caps" routerLink="/productos">Ver todo</a>
    </div>
    <ul class="lm-product-grid">…</ul>   <!-- 2/3/4 columnas; --3 máximo 3 -->
  </div>
</section>

<header class="lm-page-header">
  <nav aria-label="Ruta de navegación"><ol class="lm-breadcrumb"><li><a routerLink="/">Inicio</a></li><li aria-current="page">Mis pedidos</li></ol></nav>
  <h1 class="lm-page-header__title">Mis pedidos</h1>
  <p class="lm-page-header__meta">Subtítulo</p>
</header>
```
Otras: `.lm-title-display`, `.lm-h1/.lm-h2/.lm-h3`, `.lm-lead`, `.lm-muted`, `.lm-divider`,
`.lm-card` (`--surface`, `__title`), `.lm-visually-hidden`.

**Botones** (`components/_buttons.scss`)
```html
<button class="lm-btn lm-btn--primary">Agregar a la bolsa</button>   <!-- acción principal (rojo) -->
<a class="lm-btn lm-btn--dark" routerLink="/productos">Ver colección</a>
<button class="lm-btn lm-btn--outline lm-btn--sm">Cancelar</button>
<button class="lm-btn lm-btn--ghost">Vaciar</button>
<button class="lm-btn lm-btn--link">Quitar</button>
<a class="lm-btn lm-btn--light lm-btn--lg">Sobre fotos</a>
<button class="lm-btn lm-btn--primary lm-btn--block" [disabled]="enviando()">
  @if (enviando()) { <span class="lm-spinner" aria-hidden="true"></span> } Pagar
</button>
<button class="lm-icon-btn" aria-label="Favoritos"><i class="bi bi-heart" aria-hidden="true"></i>
  <span class="lm-icon-btn__badge" aria-hidden="true">3</span></button>   <!-- --sm · --glass · .is-active -->
```
Una sola acción `--primary` por vista; el resto `--dark`/`--outline`.

**Formularios** (`components/_forms.scss`)
```html
<div class="lm-field">
  <label class="lm-label" for="email">Correo</label>
  <input class="lm-input" id="email" type="email" [attr.aria-invalid]="error() ? true : null" aria-describedby="email-error">
  <p class="lm-help">Te enviaremos la boleta.</p>
  @if (error()) { <p class="lm-error" id="email-error" role="alert">{{ error() }}</p> }
</div>
<select class="lm-select">…</select>   <textarea class="lm-textarea"></textarea>
<div class="lm-input-group"><input class="lm-input"><button class="lm-btn lm-btn--dark">Aplicar</button></div>
<div class="lm-input-icon"><i class="bi bi-search" aria-hidden="true"></i><input class="lm-input"></div>
<label class="lm-check"><input type="checkbox"> Acepto los términos <span class="lm-check__count">3</span></label>
```
Con Reactive Forms los inputs `.ng-invalid.ng-touched` se marcan en rojo automáticamente.

**Badges, chips y variantes** (`components/_badges.scss`)
```html
<span class="lm-badge lm-badge--success">Pagado</span>
<!-- --brand · --accent · --dark · --success · --warning · --danger · --outline · --glass -->
<button class="lm-chip" [class.is-selected]="activo">Hombre <i class="bi bi-x" aria-hidden="true"></i></button>
<span class="lm-size is-selected">M</span>  <span class="lm-swatch" [style.--swatch]="'#1c2541'"></span>
```
Sugerencia de estados de pedido: PENDIENTE → `--warning`, PAGADO → `--success`, ENVIADO → `--accent`,
ENTREGADO → `--dark`, CANCELADO → `--danger`.

**Avisos y carga** (`components/_feedback.scss`)
```html
<div class="lm-alert lm-alert--danger" role="alert"><i class="bi bi-exclamation-circle" aria-hidden="true"></i> Texto</div>
<!-- --success · --warning · --danger · (info por defecto) -->
<span class="lm-skeleton lm-skeleton--text" style="width: 60%"></span>   <!-- --title · --media · --circle -->
<span class="lm-spinner" role="status"><span class="lm-visually-hidden">Cargando</span></span>   <!-- --lg -->
```

**Paneles** (`components/_overlays.scss`): `.lm-overlay`, `.lm-sheet` (`--right`/`--left`, `__header`,
`__title`, `__body`, `__footer`, `.is-open`), `.lm-modal` (`__backdrop`, `__dialog`, `__close`),
`.lm-pagination`, `.lm-qty`. Un panel cerrado debe tener `[attr.inert]="abierto() ? null : ''"`.

### Componentes Angular (`src/app/shared/ui`, importar desde `'../../shared/ui'`)

| Componente | Uso |
| --- | --- |
| `PriceComponent` | `<app-price [monto]="89.9" />` · `tamano="sm|md|lg"` · `[anterior]="99.9"` · `desde` · `equivalente` (≈ US$). Formatea en la moneda activa (PEN/USD). |
| `ProductCardComponent` | `<app-product-card [producto]="p" (vistaRapida)="abrir($event)" />` · `etiqueta="Nuevo"` · `prioridad` · `[conVistaRapida]="false"`. Imagen 3:4 recortada, favorito, agotado, precio y colores. |
| `ProductCardSkeletonComponent` | `<app-product-card-skeleton />` mientras carga una grilla. |
| `EmptyStateComponent` | `<app-empty-state icono="bag" titulo="…" mensaje="…" rol="alert">acciones</app-empty-state>` (icono = nombre de Bootstrap Icons sin `bi-`). |
| `PaginationComponent` | `<app-pagination [pagina]="2" [totalPaginas]="5" (cambiar)="ir($event)" />` (1-based). |
| `QuantityStepperComponent` | `<app-quantity-stepper [(valor)]="cantidad" [max]="stock" />` · `tamano="sm"` · `etiqueta`. |
| `RatingComponent` | `<app-rating [valor]="4.5" [total]="12" />` (solo lectura). |
| `VariantPickerComponent` | `<app-variant-picker [producto]="p" [(color)]="color" [(talla)]="talla" />` (deshabilita lo sin stock). |
| `ToastsComponent` | Ya montado en `app.html`. Se usa vía `ToastService`. |
| `FocusTrapDirective` | `<aside [appFocusTrap]="abierto()">` mantiene el foco dentro y lo devuelve al cerrar (`data-autofocus` marca el primer foco). |
| `ImgFallbackDirective` | `<img [src]="url" appImgFallback alt="…">` muestra `assets/sin-imagen.svg` si la foto falla. |

La vista rápida (`features/product-modal`) y la bolsa lateral (`features/cart-drawer`) son globales/reutilizables.

### Servicios principales (`src/app/services`)

| Servicio | Para qué |
| --- | --- |
| `CartService` | **Única** bolsa (signals + `localStorage` `carritoLlama`). `items`, `totalItems`, `importeProductos`, `descuento`, `costoEnvio`, `total` (lo que se cobra, IGV incluido), `subtotal` + `igv` (desglose de boleta), `cupon`, `envio`, `abierta`. Métodos: `agregar(producto, variante, cantidad)`, `actualizarCantidad(clave, n)`, `eliminar(clave)`, `vaciar()`, `aplicarCupon(codigo)`, `estimarEnvio(distrito)`, `abrir()/cerrar()`, `agregarDesdePedido(items)`. |
| `CatalogoService` | Catálogo público cacheado: `cargarProductos()`, `productos`, `obtenerProducto(id)`, `buscar(texto)`, `resenas(id)`, `crearResena()`, `recomendaciones(id)`. |
| `CategoriaService` | Categorías con `slug` para URLs. |
| `ProductoService` | CRUD de productos para el **panel admin** (`listarPaginado`, `crearProducto`, `actualizarProducto`, `actualizarDisponibilidad`, `eliminarProducto`). |
| `MonedaService` | Moneda de visualización PEN/USD y tasa de `/api/tipo-cambio`. Usar `<app-price>`. |
| `WishlistService` | Favoritos (IDs en `localStorage`). |
| `ToastService` | `toast.exito('…', { accion: { texto: 'Ver bolsa', ejecutar: () => cart.abrir() } })`, `toast.error('…')`, `toast.info('…')`. |
| `ThemeService` · `ScrollLockService` | Tema y bloqueo de scroll del body con paneles abiertos. |
| `AuthService` · `GoogleIdentityService` | Sesión JWT (con vencimiento) y botón de Google (ver "Sesión y compra"). |
| `PaymentService` | `cotizar()`, `pagar()` (`POST /api/checkout`), `obtenerConfig()` (pasarela), última compra en `sessionStorage`. |
| `OrderService` | Mis pedidos, confirmar recepción, comprobante PDF, seguimiento público y libro de reclamaciones. |

Funciones puras útiles en `shared/utils`: `buscarVariante`, `seleccionInicial`, `stockDe`, `precioDesde`,
`estaDisponible`, `coloresDe`, `tallasDe`, `obtenerHexColor`, `slugify`, `leerFiltros`/`aQueryParams`/`filtrarProductos`.

### Plantilla de página nueva (fase 2)

```html
<div class="container">
  <header class="lm-page-header">
    <h1 class="lm-page-header__title">Rastrear pedido</h1>
    <p class="lm-page-header__meta">Ingresa tu código LMLL-XXXXXXXX</p>
  </header>
  <div class="row g-4">
    <div class="col-lg-7"><form class="lm-card">…campos lm-field…</form></div>
    <aside class="col-lg-5"><div class="lm-card lm-card--surface">…</div></aside>
  </div>
</div>
```

---

## Panel de administración (`/admin`)

Mismo sistema de diseño en "modo herramienta" (denso y legible). Al entrar a `/admin` se ocultan el
header, el footer y la bolsa de la tienda (`App.enPanel`); el panel usa su propio layout
(`features/admin/admin-layout`): barra lateral con las secciones del rol (panel deslizable en móvil),
cabecera con el usuario, tema claro/oscuro y "Volver a la tienda".

| Ruta | Sección | ADMIN | VENDEDOR | ALMACENERO | REPARTIDOR |
| --- | --- | :-: | :-: | :-: | :-: |
| `/admin/dashboard` | Inicio (indicadores para ADMIN/VENDEDOR; cola de trabajo para almacén y reparto) | ✔ | ✔ | ✔ | ✔ |
| `/admin/pedidos`, `/admin/pedidos/:id` | Pedidos: filtros, detalle, cambio de estado, PIN, comprobante PDF | ✔ | ✔ | solo ver | despachar y entregar con PIN |
| `/admin/productos`, `/nuevo`, `/:id` | Productos y variantes (eliminar solo ADMIN) | ✔ | ✔ | | |
| `/admin/inventario` | Stock por variante (reabastecer: ADMIN y ALMACENERO) | ✔ | solo ver | ✔ | |
| `/admin/reclamaciones` | Libro de reclamaciones: detalle y respuesta | ✔ | ✔ | | |
| `/admin/ingresos` | Ingresos por día/semana/mes, gráfico, tabla y CSV | ✔ | | | |

- **Permisos**: `features/admin/permisos.ts` refleja la tabla "Roles y permisos" de `docs/API.md`
  (`tienePermiso(roles, 'productos.eliminar')`, `seccionesPara(roles)`). El backend es quien autoriza
  de verdad (403); la SPA solo oculta lo que el rol no puede usar.
- **Guards**: `/admin` exige `rolGuard(...ROLES_PANEL)` y cada sección `permisoGuard(permiso)`
  (`features/admin/admin.guards.ts`): sin sesión → login; cliente → tienda; personal sin permiso → `/admin/dashboard`.
- **Transiciones de pedido** por rol: `features/admin/estado-pedido.ts` (`accionesPedido(estado, roles)`).
- **Servicios**: `AdminService` (dashboard, ingresos, pedidos, inventario, reclamaciones, PDF) y
  `ProductoService` (CRUD con `PaginaDTO`: `contenido`, `pagina`, `tamanio`, `totalElementos`…).
- **Piezas visuales** (`features/admin/admin-ui.scss`, se cargan solo en `/admin`): `.adm-page-header`,
  `.adm-panel`, `.adm-toolbar`/`.adm-field`, `.adm-table` (`--cards` = tarjetas en móvil con `td[data-label]`),
  `.adm-kpis`/`.adm-kpi`, `.adm-dl`, `.adm-switch`; diálogo `<app-confirmar-dialogo>`.

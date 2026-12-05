# La Moda te Llama (LMLL) — Tienda online de streetwear peruano

Proyecto final del curso **Desarrollo Web Integrado** (UTP) — Grupo 2.

Tienda de ropa completa: catálogo con filtros, detalle de producto con tallas y colores, bolsa de compras,
pago con una pasarela simulada (tarjeta, Yape y Plin), boleta o factura en PDF, seguimiento de pedidos,
Libro de Reclamaciones y un panel de administración por roles.

![Inicio de la tienda](docs/img/tienda-inicio.jpg)

| Catálogo con filtros | Detalle de producto |
|---|---|
| ![Catálogo](docs/img/tienda-catalogo.jpg) | ![Producto](docs/img/tienda-producto.jpg) |

| Compra aprobada | Panel de administración |
|---|---|
| ![Resultado del pago](docs/img/compra-resultado.jpg) | ![Panel](docs/img/panel-admin.jpg) |

---

## Cómo está construida

Una sola aplicación en **http://localhost:8080**: Spring Boot sirve la página Angular y la API REST.

```
Navegador ──► http://localhost:8080
                │
                ├── /, /productos, /pago, /admin, ...  → SPA Angular 21 (frontend-angular, ya compilada
                │                                        dentro de proyectomdweb/src/main/resources/static/angular)
                │
                └── /api/...                          → API REST Spring Boot 4 (proyectomdweb)
                                                         · Spring Security + JWT (y login con Google)
                                                         · Spring Data JPA / Hibernate
                                                         ▼
                                                      PostgreSQL (base LLAMABD)
```

| Carpeta | Qué contiene |
|---|---|
| `proyectomdweb/` | Backend Spring Boot: API REST, seguridad, pagos, comprobantes PDF y la SPA compilada |
| `frontend-angular/` | Código fuente del frontend Angular (sistema de diseño, tienda, cuenta y panel) |
| `docs/` | Documentación: [API](docs/API.md), [base de datos](docs/BASE_DE_DATOS.md) e imágenes |
| `dwi_lmll/` | Versión antigua del proyecto, se conserva solo como referencia |

---

## Requisitos

| Herramienta | Versión | Para qué |
|---|---|---|
| Java (JDK) | 17 o superior | Ejecutar el backend (Maven viene incluido con `mvnw`) |
| PostgreSQL | 14 o superior | Base de datos |
| Node.js | 22.22.3+ o 24.15+ | **Solo** si vas a modificar el frontend |

## Cómo ejecutarlo

1. **Crea la base de datos** (una sola vez), en pgAdmin o psql:
   ```sql
   CREATE DATABASE "LLAMABD";
   ```
   Las tablas, el catálogo (18 productos, 360 variantes), los cupones y los usuarios de prueba se crean solos
   al arrancar.

2. **Arranca la tienda.** Desde la carpeta raíz del repositorio, haz doble clic en **`ejecutar_proyecto.bat`**
   (te pide la contraseña de PostgreSQL y abre el navegador). O, en CMD:
   ```cmd
   cd ProyectoDWI-LMLL\proyectomdweb
   set DB_PASSWORD=tu_contraseña_de_postgres
   mvnw.cmd spring-boot:run
   ```
   En PowerShell usa `$env:DB_PASSWORD = "tu_contraseña_de_postgres"`.

3. Abre **http://localhost:8080**. El panel está en **http://localhost:8080/admin**.

> Si la consola muestra `Invalid method Code length 0`, son archivos compilados dañados (suele pasar cuando
> VS Code compila al mismo tiempo): ejecuta `mvnw.cmd clean spring-boot:run`.

### Usuarios de prueba (contraseña `admin123`)

| Correo | Rol | Qué puede hacer |
|---|---|---|
| `cliente@email.com` | Cliente | Comprar, ver sus pedidos, favoritos y reseñas |
| `admin@email.com` | Administrador | Todo el panel, incluidos ingresos |
| `vendedor@email.com` | Vendedor | Productos (sin eliminar), pedidos y reclamaciones |
| `almacen@email.com` | Almacenero | Stock y reabastecimiento; pedidos en modo lectura |
| `repartidor@email.com` | Repartidor | Despachar pedidos y entregarlos con el PIN del cliente |

Estos usuarios solo se crean en el perfil de desarrollo, nunca en producción.

### Pagos de prueba (pasarela SIMULADA: no se cobra dinero real)

| Método | Datos | Resultado |
|---|---|---|
| Tarjeta | `4111 1111 1111 1111` o `5555 5555 5555 4444`, vencimiento futuro, CVV `123` | Aprobado |
| Tarjeta | `4000 0000 0000 0002` | Rechazado (fondos insuficientes) |
| Yape / Plin | celular `987654321`, código `123456` | Aprobado |
| Yape / Plin | código `000000` | Rechazado |

Cupones: `LMLL10`, `BIENVENIDO15`, `VIP20`.

---

## Modificar el frontend

```bash
cd ProyectoDWI-LMLL/frontend-angular
npm ci
npm start               # desarrollo en http://localhost:4200 (usa la API del backend en el 8080)
npm run build:spring    # compila y copia el resultado dentro de Spring Boot (static/angular)
```

Después de `npm run build:spring`, reinicia el backend y **haz commit también de `static/angular`**: es lo que
ve quien solo ejecuta el backend. El script **`iniciar.ps1`** de la raíz hace las dos cosas (compila el
frontend y arranca el backend). El sistema de diseño y los componentes están explicados en
[`frontend-angular/README.md`](frontend-angular/README.md).

## Pruebas automáticas

Doble clic en **`ejecutar_pruebas.bat`**, o:

```bash
cd ProyectoDWI-LMLL/proyectomdweb && mvnw.cmd clean test          # 69 pruebas (H2 en memoria, sin PostgreSQL)
cd ProyectoDWI-LMLL/frontend-angular && npx ng test --watch=false # 98 pruebas (Vitest)
```

Además se verificó en el navegador (Playwright) el recorrido completo de un cliente (registro, compra
rechazada y aprobada, PDF, seguimiento, reclamación, móvil: 35 de 35 pasos) y del panel con cada rol
(52 de 52 verificaciones).

---

## Notas

- **Login con Google:** el botón aparece, pero Google solo lo acepta desde los orígenes autorizados del
  *client ID* en Google Cloud Console. Para usarlo en local hay que agregar `http://localhost:8080` (y
  `http://localhost:4200` si usas `npm start`). Sin eso, el resto del login funciona igual.
- **Una base existente** (de versiones anteriores del proyecto) se actualiza sola al arrancar; los detalles
  están en [docs/BASE_DE_DATOS.md](docs/BASE_DE_DATOS.md).
- **Variables de entorno:** `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`,
  `CORS_ALLOWED_ORIGINS`. En producción (`SPRING_PROFILES_ACTIVE=prod`) son obligatorias las de base de
  datos y JWT.

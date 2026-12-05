# Base de datos de La Moda te Llama (LMLL)

Guía para el equipo: qué tablas hay, cómo se relacionan, cómo crear la base desde cero y con qué usuarios probar la tienda.

- **Motor:** PostgreSQL (probado con la versión 18).
- **Acceso desde Java:** Spring Data JPA + Hibernate 7.
- **¿Quién crea las tablas?** Hibernate, a partir de las clases del paquete `model` (`spring.jpa.hibernate.ddl-auto=update`). **No hay que ejecutar ningún script SQL**: basta con crear una base vacía y arrancar la aplicación.
- **¿Quién carga los datos de ejemplo?** Los inicializadores de `config/` (usuarios, catálogo y cupones). Se ejecutan en cada arranque y solo crean lo que falta.

---

## 1. Diagrama entidad-relación

```mermaid
erDiagram
    USUARIOS ||--o{ PEDIDOS : "realiza"
    PEDIDOS ||--o{ PEDIDO_ITEMS : "contiene"
    PEDIDOS ||--o| VENTAS : "se factura en"
    CATEGORIAS ||--o{ PRODUCTOS : "agrupa"
    PRODUCTOS ||--o{ PRODUCTO_DETALLES : "tiene variantes"
    PRODUCTOS |o--o{ PEDIDO_ITEMS : "vendido como"
    PRODUCTO_DETALLES |o--o{ PEDIDO_ITEMS : "SKU vendido"
    PRODUCTOS ||--o{ RESENAS : "recibe"
    PRODUCTOS ||--o{ FAVORITOS : "marcado en"

    USUARIOS {
        bigint id PK
        varchar nombre
        varchar email UK
        varchar password "hash BCrypt"
        varchar dni
        varchar telefono
        text direccion
        timestamp fecha_registro
        varchar rol "ROLE_CLIENTE por defecto"
    }
    CATEGORIAS {
        bigint id PK
        varchar nombre UK
    }
    PRODUCTOS {
        bigint id PK
        bigint categoria_id FK
        varchar nombre
        varchar genero "Hombre, Mujer, Unisex"
        varchar imagen_url
        numeric precio_base
        boolean disponibilidad
    }
    PRODUCTO_DETALLES {
        bigint id PK
        bigint producto_id FK
        varchar codigo UK "SKU"
        varchar nombre_completo
        varchar marca
        varchar talla
        varchar color
        varchar descripcion
        varchar imagen_url
        int stock "mayor o igual a 0"
        numeric precio_base
        numeric precio_adicional "recargo talla grande"
        bigint version "bloqueo optimista"
    }
    PEDIDOS {
        bigint id PK
        bigint usuario_id FK
        numeric total
        varchar estado "EstadoPedido"
        varchar codigo_entrega "PIN de 4 digitos"
        varchar codigo_seguimiento UK "LMLL-XXXXXXXX"
        varchar direccion_envio
        varchar telefono_contacto
        timestamp fecha_creacion
    }
    PEDIDO_ITEMS {
        bigint id PK
        bigint pedido_id FK
        bigint producto_id FK "puede quedar NULL"
        bigint producto_detalle_id FK "puede quedar NULL"
        varchar sku
        varchar nombre
        varchar imagen
        varchar talla
        varchar color
        int cantidad "mayor a 0"
        numeric precio_unitario
        numeric subtotal
    }
    VENTAS {
        bigint id PK
        bigint pedido_id FK,UK
        varchar tipo_comprobante "BOLETA o FACTURA"
        varchar serie_correlativo UK "B001-000001"
        varchar metodo_pago "MetodoPago"
        timestamp fecha_emision
        numeric subtotal
        numeric igv
        numeric total
    }
    CUPONES {
        bigint id PK
        varchar codigo UK
        numeric porcentaje_descuento
        numeric monto_minimo
        boolean activo
        date fecha_expiracion
        int usos_maximos
        int usos_actuales
    }
    FAVORITOS {
        bigint id PK
        varchar usuario_clave "email o id del visitante"
        bigint producto_id FK
        timestamp fecha_agregado
    }
    RESENAS {
        bigint id PK
        bigint producto_id FK
        varchar autor
        int calificacion "1 a 5"
        varchar comentario
        timestamp fecha_creacion
    }
    RECLAMACIONES {
        bigint id PK
        varchar codigo_reclamo UK
        varchar tipo "RECLAMO o QUEJA"
        varchar numero_documento
        varchar nombres_apellidos
        varchar email
        text detalle_reclamo
        text pedido_consumidor
        varchar estado "PENDIENTE, EN_REVISION, ATENDIDO"
        timestamp fecha_registro
    }
```

> `RECLAMACIONES` (Libro de Reclamaciones) es independiente: guarda los datos del consumidor tal como los escribió, aunque no tenga cuenta.

---

## 2. Las tablas, una por una

| Tabla | Clase Java | Para qué sirve |
|---|---|---|
| `usuarios` | `Usuario` | Cuentas de clientes y del personal. El correo es único y sirve de usuario para iniciar sesión. La contraseña se guarda cifrada con BCrypt (nunca en texto plano). La columna `rol` decide los permisos (ver enum `Rol`). |
| `categorias` | `Categoria` | Secciones del catálogo: Polos, Pantalones, Calzado… El nombre no se puede repetir. |
| `productos` | `Producto` | La prenda "general" que se ve en el catálogo (nombre, género, foto, precio base). Siempre pertenece a una categoría. |
| `producto_detalles` | `ProductoDetalle` | Cada **variante vendible** (SKU) de un producto: talla + color + marca, con su propio stock. Ej.: `POL-OVE-NI02` = Polo Oversize Nike, talla M. `precio_adicional` es el recargo de las tallas grandes. `version` evita vender dos veces la última unidad (bloqueo optimista). |
| `pedidos` | `Pedido` | La compra de un cliente: total, estado, dirección y teléfono de entrega. `codigo_entrega` es el PIN que el cliente le da al repartidor. `codigo_seguimiento` (ej. `LMLL-7K3F9Q2M`) se genera solo y sirve para consultar el envío sin mostrar el id interno. |
| `pedido_items` | `PedidoItem` | Las líneas del pedido: qué SKU, cuántas unidades y a qué precio. Guarda una "foto" del nombre, talla, color e imagen para que el historial no cambie si luego se edita o borra el producto. |
| `ventas` | `Venta` | El comprobante electrónico de un pedido (boleta o factura): serie y correlativo únicos, método de pago, subtotal, IGV (18 %) y total. Un pedido tiene como máximo una venta. |
| `cupones` | `Cupon` | Códigos de descuento con porcentaje, monto mínimo de compra, fecha de vencimiento y límite de usos. |
| `favoritos` | `Favorito` | Lista de deseos: qué productos guardó cada usuario o visitante. No se repite el mismo producto para la misma persona. |
| `resenas` | `Resena` | Opiniones de los clientes sobre un producto, con calificación de 1 a 5 estrellas. |
| `reclamaciones` | `Reclamacion` | Libro de Reclamaciones virtual (Ley N.° 29571, INDECOPI). |

### Valores permitidos (enums)

| Columna | Enum Java | Valores |
|---|---|---|
| `pedidos.estado` | `EstadoPedido` | `PENDIENTE`, `PAGADO`, `ENVIADO`, `ENTREGADO`, `CANCELADO` |
| `ventas.metodo_pago` | `MetodoPago` | `EFECTIVO`, `TARJETA_DEBITO`, `TARJETA_CREDITO`, `YAPE`, `PAYPAL` |
| `ventas.tipo_comprobante` | `TipoComprobante` | `BOLETA`, `FACTURA` |
| `usuarios.rol` | `Rol` (texto) | `ROLE_CLIENTE`, `ROLE_VENDEDOR`, `ROLE_ADMIN`, `ROLE_ALMACENERO`, `ROLE_REPARTIDOR` |

Los enums se guardan como texto (`@Enumerated(EnumType.STRING)`) y la base tiene una regla `CHECK` con la lista de valores. Si agregas un valor nuevo a un enum, **no tienes que tocar la base**: al arrancar, `AjustesEsquemaInicializador` actualiza esa regla.

### Reglas que protegen los datos

| Regla | Dónde |
|---|---|
| Llaves primarias autoincrementales (`GENERATED BY DEFAULT AS IDENTITY`) | todas las tablas |
| Únicos: `usuarios.email`, `categorias.nombre`, `producto_detalles.codigo`, `pedidos.codigo_seguimiento`, `ventas.pedido_id`, `ventas.serie_correlativo`, `cupones.codigo`, `reclamaciones.codigo_reclamo`, `favoritos(usuario_clave, producto_id)` | |
| Llaves foráneas: `productos → categorias`, `producto_detalles → productos`, `pedido_items → pedidos`, `ventas → pedidos`, `pedidos → usuarios` | |
| Al eliminar un producto: se borran sus variantes (JPA en cascada), sus reseñas y favoritos (`ON DELETE CASCADE`); las líneas de pedidos antiguos se conservan con `producto_id = NULL` (`ON DELETE SET NULL`) | |
| `CHECK`: `stock >= 0`, `calificacion` entre 1 y 5, `cantidad > 0`, descuento de cupón entre 0 y 100 % | |
| Índices para búsquedas frecuentes: productos por categoría y por género, variantes por producto y por stock, pedidos por usuario y por estado, items por pedido, ventas por fecha, reseñas por producto, usuarios por DNI | `@Index` en las entidades |

Las que JPA no sabe expresar (llaves foráneas de columnas que en Java son `Long`, `CHECK`, `DEFAULT`/`NOT NULL` en columnas antiguas, únicos agregados después) las aplica `config/AjustesEsquemaInicializador.java` al arrancar. Es idempotente: si ya están, no hace nada (en el log verás `Esquema: ajustes verificados (0 cambios aplicados)`).

---

## 3. Crear la base de datos desde cero

### Paso 1. Crear una base vacía

Con **pgAdmin**: clic derecho en *Databases* → *Create* → *Database…* → nombre `LLAMABD` → *Save*.

O con **psql** (en Windows está en `C:\Program Files\PostgreSQL\18\bin\psql.exe`):

```sql
CREATE DATABASE "LLAMABD" ENCODING 'UTF8';
```

> Las comillas importan: sin ellas PostgreSQL crea `llamabd` en minúsculas. Puedes usar cualquier nombre (por ejemplo `llama_db`); solo debe coincidir con `DB_URL`.

### Paso 2. Configurar la conexión (variables de entorno)

| Variable | Para qué | Valor por defecto (perfil `dev`) |
|---|---|---|
| `DB_URL` | Dirección JDBC de la base | `jdbc:postgresql://localhost:5432/LLAMABD?currentSchema=public` |
| `DB_USERNAME` | Usuario de PostgreSQL | `postgres` |
| `DB_PASSWORD` | Contraseña de ese usuario | `1234` |
| `DDL_AUTO` | Qué hace Hibernate con las tablas | `update` en dev, `validate` en prod |
| `CATALOGO_INICIALIZAR` | Crear el catálogo de ejemplo | `true` |
| `ESQUEMA_AJUSTAR` | Ejecutar `AjustesEsquemaInicializador` | `true` |

En el perfil `prod` (`SPRING_PROFILES_ACTIVE=prod`) `DB_URL`, `DB_USERNAME` y `DB_PASSWORD` son **obligatorias** (no tienen valor por defecto).

### Paso 3. Arrancar la aplicación

Desde la carpeta `ProyectoDWI-LMLL/proyectomdweb`.

**PowerShell:**

```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/LLAMABD?currentSchema=public"
$env:DB_USERNAME = "postgres"
$env:DB_PASSWORD = "tu_contraseña"
mvn clean spring-boot:run
```

**Git Bash:**

```bash
DB_URL="jdbc:postgresql://localhost:5432/LLAMABD?currentSchema=public" DB_PASSWORD=tu_contraseña mvn clean spring-boot:run
```

> Usa siempre `mvn clean ...`: la compilación automática del editor a veces deja clases de Lombok corruptas (`Invalid method Code length 0`).

En el primer arranque Hibernate crea las 11 tablas y en el log aparece:

```
Usuario inicial asegurado: admin@email.com (ROLE_ADMIN) con DNI 70000001
...
Catálogo: creadas 9 categorías y 18 productos base
Catálogo: 360 variantes nuevas. Total en producto_detalles: 360
Cupones iniciales creados: 3
```

Si reinicias, no se duplica nada.

### Comprobar que quedó bien

```sql
SELECT 'usuarios' AS tabla, COUNT(*) FROM usuarios
UNION ALL SELECT 'categorias', COUNT(*) FROM categorias
UNION ALL SELECT 'productos', COUNT(*) FROM productos
UNION ALL SELECT 'producto_detalles', COUNT(*) FROM producto_detalles
UNION ALL SELECT 'cupones', COUNT(*) FROM cupones;
-- Esperado: 5, 9, 18, 360, 3
```

### Empezar de nuevo (borrar todo)

```sql
-- Conectado a la base que quieres vaciar (¡borra TODOS los datos!)
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
```

Al volver a arrancar la aplicación se crean otra vez las tablas y los datos de ejemplo.

---

## 4. Datos de ejemplo (semilla)

| Inicializador | Qué crea | Cómo evita duplicar |
|---|---|---|
| `AjustesEsquemaInicializador` (orden 0) | Reglas de la base (sección 2) y corrección de datos antiguos | Revisa el catálogo de PostgreSQL antes de cambiar algo |
| `UsuarioInicializador` (orden 1) | 5 usuarios de prueba, uno por rol | Busca por correo; si existe, solo corrige su rol y DNI |
| `CatalogoInicializador` (orden 2) | 9 categorías, 18 productos y 20 variantes por producto (360 SKU) | Solo crea productos si la tabla está vacía; las variantes se buscan por SKU |
| `CuponInicializador` (orden 3) | 3 cupones | Busca por código |

### Usuarios de prueba

Contraseña de laboratorio para todos: **`admin123`** (solo para desarrollo; cámbiala si publicas la tienda).

| Correo | Contraseña | Rol | Nombre | Qué puede hacer |
|---|---|---|---|---|
| `admin@email.com` | `admin123` | `ROLE_ADMIN` | Admin General | Todo el panel de administración: estadísticas e ingresos, productos (incluido eliminarlos), stock y pedidos. |
| `vendedor@email.com` | `admin123` | `ROLE_VENDEDOR` | Vendedor Oficial | Panel de productos y stock, y gestión de pedidos. No ve estadísticas ni puede eliminar productos. |
| `almacen@email.com` | `admin123` | `ROLE_ALMACENERO` | Almacenero Central | Productos y reabastecimiento de stock; prepara pedidos. No ve estadísticas. |
| `repartidor@email.com` | `admin123` | `ROLE_REPARTIDOR` | Repartidor Expreso | Panel de pedidos y entregas: confirma la entrega con el PIN del cliente. |
| `cliente@email.com` | `admin123` | `ROLE_CLIENTE` | Antonela Jaimes | Tienda: comprar, ver *Mis pedidos*, favoritos, reseñas y seguimiento del envío. |

Los permisos exactos de cada rol están en `config/SecurityConfig.java`.

### Catálogo

- **Categorías (9):** Superiores, Polos, Pantalones, Calzado, Accesorios, Abrigos, Gorras y Chullos, Medias, Joyería y Pines.
- **Productos (18):** Sudadera con Capucha, Camisa de lino, Polo Oversize, Polo Básico Premium (no disponible, para probar el filtro), Jean Recto Clásico, Jean Skinny Ajustado, Zapatilla Urbana, Zapatilla Running, Mochila Minimal, Casaca Impermeable, Chompa con diseño, Cangurera Streetwear, Casaca Denim Oversize, Gorra Trucker LMTL, Polo Graphic Anime, Pantalón Cargo Black, Medias Altas Flame, Cadena de Acero Cubana.
- **Variantes (360):** 20 por producto, con tallas de adulto y de niño/niña, marcas (Nike, Adidas, Zara, Levi's, Carter's…), colores, stock entre 30 y 120 unidades, y una variante por producto con stock crítico (25 o menos) para la alerta del panel.

### Cupones

| Código | Descuento | Compra mínima | Usos máximos | Vence |
|---|---|---|---|---|
| `LMLL10` | 10 % | S/ 0 | 1000 | 1 año después de crearse |
| `BIENVENIDO15` | 15 % | S/ 100 | 500 | 1 año después de crearse |
| `VIP20` | 20 % | S/ 250 | 200 | 1 año después de crearse |

### Imágenes del catálogo

Las fotos están dentro del proyecto, en `proyectomdweb/src/main/resources/static/img/productos/`, y la aplicación las sirve en `http://localhost:8080/img/productos/<archivo>.jpg`. Por eso el catálogo se ve aunque no haya internet o la red bloquee CDNs como Unsplash o Pexels (pasa en algunas redes: la conexión se corta y la imagen sale rota).

Si tu base es anterior a este cambio, tus productos conservan las URLs que tenían. Para pasar a las fotos locales los productos que todavía apuntan a Unsplash o Pexels (no toca las imágenes que cambiaste a otra web):

```sql
UPDATE productos p
SET imagen_url = '/img/productos/' || v.archivo
FROM (VALUES
    ('Sudadera con Capucha',   'sudadera-con-capucha.jpg'),
    ('Camisa de lino',         'camisa-de-lino.jpg'),
    ('Polo Oversize',          'polo-oversize.jpg'),
    ('Polo Básico Premium',    'polo-basico-premium.jpg'),
    ('Jean Recto Clásico',     'jean-recto-clasico.jpg'),
    ('Jean Skinny Ajustado',   'jean-skinny-ajustado.jpg'),
    ('Zapatilla Urbana',       'zapatilla-urbana.jpg'),
    ('Zapatilla Running',      'zapatilla-running.jpg'),
    ('Mochila Minimal',        'mochila-minimal.jpg'),
    ('Casaca Impermeable',     'casaca-impermeable.jpg'),
    ('Chompa con diseño',      'chompa-con-diseno.jpg'),
    ('Cangurera Streetwear',   'cangurera-streetwear.jpg'),
    ('Casaca Denim Oversize',  'casaca-denim-oversize.jpg'),
    ('Gorra Trucker LMTL',     'gorra-trucker.jpg'),
    ('Polo Graphic Anime',     'polo-graphic-anime.jpg'),
    ('Pantalón Cargo Black',   'pantalon-cargo.jpg'),
    ('Medias Altas Flame',     'medias-altas.jpg'),
    ('Cadena de Acero Cubana', 'cadena-de-acero.jpg')
) AS v(nombre, archivo)
WHERE p.nombre = v.nombre
  AND (p.imagen_url LIKE '%unsplash.com%' OR p.imagen_url LIKE '%pexels.com%');

-- Las variantes copian la imagen de su producto
UPDATE producto_detalles d
SET imagen_url = p.imagen_url
FROM productos p
WHERE d.producto_id = p.id
  AND (d.imagen_url LIKE '%unsplash.com%' OR d.imagen_url LIKE '%pexels.com%');
```

---

## 5. Actualizar una base existente

- **Desarrollo (`dev`)**: no hay que hacer nada. Con `ddl-auto=update` Hibernate agrega las tablas, columnas e índices nuevos (nunca borra columnas ni datos) y `AjustesEsquemaInicializador` completa el resto. Ejemplo de la última actualización: crea `pedido_items`, agrega `pedidos.fecha_creacion` y `pedidos.codigo_seguimiento` (y los completa para los pedidos antiguos), y pone `version = 0` en las variantes que lo tenían en `NULL`.
- **Producción (`prod`)**: ahí Hibernate solo **valida** (`ddl-auto=validate`) y no arranca si falta una tabla o columna. Cuando una versión nueva cambie el modelo:
  1. Haz una copia de seguridad (`pg_dump`).
  2. Arranca **una vez** con `DDL_AUTO=update`.
  3. Vuelve a arrancar normal (sin `DDL_AUTO`), que ya valida contra el esquema actualizado.

Para probar una migración sin arriesgar tus datos, trabaja sobre una copia:

```sql
CREATE DATABASE llama_copia TEMPLATE "LLAMABD";  -- falla si alguien está conectado a LLAMABD
-- ... arranca la app con DB_URL apuntando a llama_copia y revisa el log ...
DROP DATABASE llama_copia;
```

---

## 6. Pruebas automáticas

`mvn clean test` **no usa PostgreSQL**: las pruebas corren sobre H2 en memoria (perfil `test`, archivo `src/test/resources/application-test.properties`), así que no tocan tu `LLAMABD`.

- `CatalogoPersistenciaTest`: cascadas, `orphanRemoval`, carga LAZY, SKU único y las 360 variantes.
- `PedidoPersistenciaTest`: items del pedido en cascada, código de seguimiento único y valores por defecto.
- `SemillaDatosTest`: con la base vacía la app crea usuarios, catálogo y cupones; reiniciar no duplica; las imágenes existen.

---

## 7. Problemas comunes

| Mensaje | Causa y solución |
|---|---|
| `FATAL: la autentificación password falló para el usuario «postgres»` | `DB_PASSWORD` no coincide con tu PostgreSQL. |
| `FATAL: no existe la base de datos «LLAMABD»` | Falta el paso 1 (o la creaste sin comillas: `llamabd`). |
| `syntax error at or near "default"` al arrancar | Ya está corregido: venía de `columnDefinition = "... default ..."` en las entidades. Para valores por defecto usa `@ColumnDefault("0")` de Hibernate. |
| `Schema-validation: missing table [...]` (perfil prod) | La base no tiene el esquema nuevo: sigue la sección 5. |
| `CREATE DATABASE ... TEMPLATE` dice que la base origen está en uso | Cierra pgAdmin/DBeaver y detén la aplicación que usa esa base. |
| Las fotos de productos salen rotas | Si son de Unsplash/Pexels, tu red las bloquea: usa el `UPDATE` de la sección 4. |

---

## 8. Créditos de las imágenes

Fotos tomadas de Wikimedia Commons (redimensionadas a 900 px). Las licencias CC BY y CC BY-SA exigen mencionar al autor y la licencia, como se hace aquí.

| Archivo | Autor | Licencia | Fuente |
|---|---|---|---|
| `sudadera-con-capucha.jpg` | YoussefTahoun | CC0 | [Hoodie m7agar.jpg](https://commons.wikimedia.org/wiki/File:Hoodie_m7agar.jpg) |
| `camisa-de-lino.jpg` | Ashjini | CC BY-SA 3.0 | [Arnaud Rousseau Dress Shirt…](https://commons.wikimedia.org/wiki/File:Arnaud_Rousseau_Dress_Shirt_with_a_Modern_Spread_Collar.jpg) |
| `polo-oversize.jpg` | Juan de Vojníkov | CC BY-SA 3.0 | [Ironed black T-shirt (001).JPG](https://commons.wikimedia.org/wiki/File:Ironed_black_T-shirt_(001).JPG) |
| `polo-basico-premium.jpg` | Juan de Vojníkov | CC BY-SA 3.0 | [Ironed black T-shirt (003).JPG](https://commons.wikimedia.org/wiki/File:Ironed_black_T-shirt_(003).JPG) |
| `jean-recto-clasico.jpg` | Hadret | CC BY 2.0 | [Woman in red tea-shirt and blue jeans…](https://commons.wikimedia.org/wiki/File:Woman_in_red_tea-shirt_and_blue_jeans_in_Poland-17May2008.jpg) |
| `jean-skinny-ajustado.jpg` | Revers Jeans | CC BY-SA 3.0 | [Blauwe jeans, skinny jeans model…](https://commons.wikimedia.org/wiki/File:Blauwe_jeans,_skinny_jeans_model,_merk_Revers_Jeans,_maat_S36,_objectnr_86974-3(1).JPG) |
| `zapatilla-urbana.jpg` | Mizael Contreras | CC BY-SA 4.0 | [Converse Jack Purcell sneakers…](https://commons.wikimedia.org/wiki/File:Converse_Jack_Purcell_sneakers_on_white_canvas.jpg) |
| `zapatilla-running.jpg` | Petar Milošević | CC BY-SA 4.0 | [Asics Gel-Cumulus 22.jpg](https://commons.wikimedia.org/wiki/File:Asics_Gel-Cumulus_22.jpg) |
| `mochila-minimal.jpg` | Jjanhone | CC BY-SA 4.0 | [Arcteryx Alpha Fast light 40…](https://commons.wikimedia.org/wiki/File:Arcteryx_Alpha_Fast_light_40_black_backpack.jpg) |
| `casaca-impermeable.jpg` | Ingolfson | CC0 | [Windbreaker Jacket…](https://commons.wikimedia.org/wiki/File:Windbreaker_Jacket,_Hood_Outside_Transparency.png) |
| `chompa-con-diseno.jpg` | Kyle Cassidy | CC BY-SA 4.0 | [Knitted Sweater.jpg](https://commons.wikimedia.org/wiki/File:Knitted_Sweater.jpg) |
| `cangurera-streetwear.jpg` | Lusthunter78 | CC BY-SA 4.0 | [DSC09863 compress6.jpg](https://commons.wikimedia.org/wiki/File:DSC09863_compress6.jpg) |
| `casaca-denim-oversize.jpg` | NikosLikomitros | CC0 | [Jean jacket.jpg](https://commons.wikimedia.org/wiki/File:Jean_jacket.jpg) |
| `gorra-trucker.jpg` | Jonathan Schilling | CC BY-SA 4.0 | [DDC-I mesh cap.jpg](https://commons.wikimedia.org/wiki/File:DDC-I_mesh_cap.jpg) |
| `polo-graphic-anime.jpg` | Adien Gunarta y Naila Rahmah | CC0 | [Wikimania2023 Attendee T-Shirt Mockup.png](https://commons.wikimedia.org/wiki/File:Wikimania2023_Attendee_T-Shirt_Mockup.png) |
| `pantalon-cargo.jpg` | Ocdp | CC0 | [Cargo pants 001.jpg](https://commons.wikimedia.org/wiki/File:Cargo_pants_001.jpg) |
| `medias-altas.jpg` | SidewaysSarah | CC BY 2.0 | [Colorful Hose.jpg](https://commons.wikimedia.org/wiki/File:Colorful_Hose.jpg) |
| `cadena-de-acero.jpg` | Pogodin-vlad | Dominio público | [Silver necklace 875.JPG](https://commons.wikimedia.org/wiki/File:Silver_necklace_875.JPG) |

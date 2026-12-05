package com.proyectomdweb.proyectomdweb.config;

import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.MetodoPago;
import com.proyectomdweb.proyectomdweb.model.TipoComprobante;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/*
 * Ajustes de esquema que spring.jpa.hibernate.ddl-auto=update NO hace por sí solo.
 * Hibernate crea tablas, columnas e índices nuevos, pero nunca:
 *   1. corrige datos antiguos (p. ej. version NULL rompe el bloqueo optimista de producto_detalles),
 *   2. agrega DEFAULT / NOT NULL a columnas que ya existían,
 *   3. crea llaves foráneas para columnas mapeadas como Long (pedidos.usuario_id, resenas.producto_id...),
 *   4. agrega reglas CHECK (stock >= 0, calificación de 1 a 5...),
 *   5. actualiza el CHECK de un enum cuando se le agrega un valor (p. ej. un EstadoPedido nuevo),
 *   6. agrega UNIQUE a columnas que ya existían (Hibernate solo lo hace al crear la columna).
 * Todo es idempotente: se ejecuta en cada arranque y solo cambia lo que falta.
 * Solo aplica a PostgreSQL (con H2, usado en los tests, no hace nada).
 * Se puede desactivar con app.esquema.ajustar=false.
 */
@Slf4j
@Component
@Order(0) // Antes que los inicializadores de datos (usuarios, catálogo, cupones)
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.esquema.ajustar", havingValue = "true", matchIfMissing = true)
public class AjustesEsquemaInicializador implements CommandLineRunner {

    private static final Pattern VALOR_ENTRE_COMILLAS = Pattern.compile("'([^']*)'");

    private final JdbcTemplate jdbc;

    private int cambios;

    @Override
    public void run(String... args) {
        if (!esPostgres()) {
            log.info("Esquema: la base de datos no es PostgreSQL, se omiten los ajustes");
            return;
        }
        cambios = 0;
        corregirDatosAntiguos();
        asegurarDefaultsYNotNull();
        asegurarLlavesForaneas();
        asegurarChecks();
        sincronizarChecksDeEnums();
        asegurarUnicos();
        log.info("Esquema: ajustes verificados ({} cambios aplicados)", cambios);
    }

    //*-- 1. DATOS ANTIGUOS --*//

    private void corregirDatosAntiguos() {
        actualizar("producto_detalles", "version",
                "UPDATE producto_detalles SET version = 0 WHERE version IS NULL",
                "version NULL -> 0 (bloqueo optimista)");
        actualizar("producto_detalles", "stock",
                "UPDATE producto_detalles SET stock = 0 WHERE stock IS NULL", "stock NULL -> 0");
        actualizar("producto_detalles", "precio_adicional",
                "UPDATE producto_detalles SET precio_adicional = 0 WHERE precio_adicional IS NULL",
                "precio_adicional NULL -> 0");
        actualizar("productos", "disponibilidad",
                "UPDATE productos SET disponibilidad = TRUE WHERE disponibilidad IS NULL",
                "disponibilidad NULL -> true");
        actualizar("cupones", "usos_actuales",
                "UPDATE cupones SET usos_actuales = 0 WHERE usos_actuales IS NULL", "usos_actuales NULL -> 0");
        actualizar("pedidos", "estado",
                "UPDATE pedidos SET estado = 'PENDIENTE' WHERE estado IS NULL", "estado NULL -> PENDIENTE");
        actualizar("usuarios", "rol",
                "UPDATE usuarios SET rol = 'ROLE_CLIENTE' WHERE rol IS NULL OR TRIM(rol) = ''",
                "rol vacío -> ROLE_CLIENTE");
        // Los pedidos anteriores a la columna fecha_creacion toman la fecha de su comprobante
        actualizar("pedidos", "fecha_creacion",
                "UPDATE pedidos p SET fecha_creacion = v.fecha_emision FROM ventas v "
                        + "WHERE v.pedido_id = p.id AND p.fecha_creacion IS NULL AND v.fecha_emision IS NOT NULL",
                "fecha_creacion de pedidos antiguos");
        // Código de seguimiento para los pedidos creados antes de que existiera la columna
        actualizar("pedidos", "codigo_seguimiento",
                "UPDATE pedidos SET codigo_seguimiento = 'LMLL-' || UPPER(SUBSTR(MD5(id::text || clock_timestamp()::text), 1, 8)) "
                        + "WHERE codigo_seguimiento IS NULL",
                "codigo_seguimiento de pedidos antiguos");
    }

    //*-- 2. DEFAULT y NOT NULL en columnas existentes --*//

    private void asegurarDefaultsYNotNull() {
        asegurarDefault("producto_detalles", "stock", "0");
        asegurarDefault("producto_detalles", "precio_adicional", "0.00");
        asegurarDefault("producto_detalles", "version", "0");
        asegurarDefault("productos", "disponibilidad", "true");
        asegurarDefault("cupones", "usos_actuales", "0");
        asegurarDefault("pedidos", "estado", "'PENDIENTE'");
        asegurarDefault("pedidos", "fecha_creacion", "CURRENT_TIMESTAMP");
        asegurarDefault("usuarios", "rol", "'ROLE_CLIENTE'");
        asegurarDefault("usuarios", "fecha_registro", "CURRENT_TIMESTAMP");

        asegurarNotNull("producto_detalles", "stock");
        asegurarNotNull("producto_detalles", "precio_adicional");
        asegurarNotNull("producto_detalles", "version");
        asegurarNotNull("productos", "disponibilidad");
        asegurarNotNull("productos", "categoria_id");
        asegurarNotNull("pedidos", "estado");
        asegurarNotNull("usuarios", "rol");
    }

    //*-- 3. LLAVES FORÁNEAS de columnas que en Java son Long (no @ManyToOne) --*//

    private void asegurarLlavesForaneas() {
        // Un pedido siempre pertenece a un usuario existente (no se borran usuarios con pedidos)
        asegurarFk("pedidos", "usuario_id", "usuarios", "fk_pedidos_usuario", "NO ACTION");
        // Al eliminar un producto se eliminan sus reseñas y favoritos
        asegurarFk("resenas", "producto_id", "productos", "fk_resenas_producto", "CASCADE");
        asegurarFk("favoritos", "producto_id", "productos", "fk_favoritos_producto", "CASCADE");
        // El historial de compras se conserva aunque el producto se elimine del catálogo
        asegurarFk("pedido_items", "producto_id", "productos", "fk_pedido_items_producto", "SET NULL");
        asegurarFk("pedido_items", "producto_detalle_id", "producto_detalles", "fk_pedido_items_detalle", "SET NULL");
    }

    //*-- 4. REGLAS CHECK --*//

    private void asegurarChecks() {
        asegurarCheck("producto_detalles", "ck_producto_detalles_stock", "stock >= 0");
        asegurarCheck("resenas", "ck_resenas_calificacion", "calificacion BETWEEN 1 AND 5");
        asegurarCheck("pedido_items", "ck_pedido_items_cantidad", "cantidad > 0");
        asegurarCheck("cupones", "ck_cupones_porcentaje", "porcentaje_descuento > 0 AND porcentaje_descuento <= 100");
    }

    //*-- 5. CHECK de los enums guardados como texto (@Enumerated(EnumType.STRING)) --*//

    private void sincronizarChecksDeEnums() {
        sincronizarEnum("pedidos", "estado", EstadoPedido.class);
        sincronizarEnum("ventas", "tipo_comprobante", TipoComprobante.class);
        sincronizarEnum("ventas", "metodo_pago", MetodoPago.class);
    }

    private void sincronizarEnum(String tabla, String columna, Class<? extends Enum<?>> tipo) {
        if (!existeColumna(tabla, columna)) {
            return;
        }
        Set<String> esperados = Arrays.stream(tipo.getEnumConstants()).map(Enum::name)
                .collect(Collectors.toCollection(TreeSet::new));

        // CHECK actuales sobre esa columna (Hibernate los crea como <tabla>_<columna>_check)
        List<String[]> checks = jdbc.query("""
                SELECT c.conname, pg_get_constraintdef(c.oid)
                FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
                WHERE c.contype = 'c' AND n.nspname = current_schema()
                  AND t.relname = ? AND a.attname = ?
                """, (rs, i) -> new String[] {rs.getString(1), rs.getString(2)}, tabla, columna);

        if (checks.size() == 1 && valoresDe(checks.get(0)[1]).equals(esperados)) {
            return; // Ya está al día
        }

        String nombre = tabla + "_" + columna + "_check";
        String lista = esperados.stream().map(v -> "'" + v + "'").collect(Collectors.joining(", "));
        StringBuilder sql = new StringBuilder("ALTER TABLE ").append(tabla).append(' ');
        for (String[] check : checks) {
            sql.append("DROP CONSTRAINT ").append(check[0]).append(", ");
        }
        sql.append("ADD CONSTRAINT ").append(nombre)
                .append(" CHECK (").append(columna).append(" IN (").append(lista).append("))");
        // Una sola sentencia: si algún dato no cumple, PostgreSQL revierte todo y queda el CHECK anterior
        ddl(sql.toString(), "CHECK de " + tabla + "." + columna + " sincronizado con " + tipo.getSimpleName() + " " + esperados);
    }

    //*-- 6. UNIQUE en columnas existentes (en una BD nueva ya los crea Hibernate) --*//

    private void asegurarUnicos() {
        asegurarUnico("categorias", "nombre", "uk_categorias_nombre");
        asegurarUnico("ventas", "serie_correlativo", "uk_ventas_serie_correlativo");
    }

    private void asegurarUnico(String tabla, String columna, String nombre) {
        if (!existeColumna(tabla, columna)) {
            return;
        }
        // ¿Ya hay un índice/restricción UNIQUE solo sobre esa columna? (cualquier nombre)
        Integer existentes = jdbc.queryForObject("""
                SELECT COUNT(*) FROM pg_index i
                JOIN pg_class t ON t.oid = i.indrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = i.indkey[0]
                WHERE i.indisunique AND i.indnatts = 1 AND n.nspname = current_schema()
                  AND t.relname = ? AND a.attname = ?
                """, Integer.class, tabla, columna);
        if (existentes != null && existentes > 0) {
            return;
        }
        Long repetidos = jdbc.queryForObject("SELECT COUNT(*) FROM (SELECT " + columna + " FROM " + tabla
                + " GROUP BY " + columna + " HAVING COUNT(*) > 1) r", Long.class);
        if (repetidos != null && repetidos > 0) {
            log.warn("Esquema: {}.{} tiene {} valores repetidos; no se aplica UNIQUE (revisa esos datos)",
                    tabla, columna, repetidos);
            return;
        }
        ddl("ALTER TABLE " + tabla + " ADD CONSTRAINT " + nombre + " UNIQUE (" + columna + ")",
                "UNIQUE " + nombre + " (" + tabla + "." + columna + ")");
    }

    private Set<String> valoresDe(String definicion) {
        Set<String> valores = new TreeSet<>();
        Matcher m = VALOR_ENTRE_COMILLAS.matcher(definicion);
        while (m.find()) {
            valores.add(m.group(1));
        }
        return valores;
    }

    //*-- AYUDANTES --*//

    private void actualizar(String tabla, String columna, String sql, String descripcion) {
        if (!existeColumna(tabla, columna)) {
            return;
        }
        try {
            int filas = jdbc.update(sql);
            if (filas > 0) {
                cambios++;
                log.info("Esquema: {}.{}: {} ({} filas)", tabla, columna, descripcion, filas);
            }
        } catch (DataAccessException e) {
            log.warn("Esquema: no se pudo corregir {}.{} ({}): {}", tabla, columna, descripcion, causa(e));
        }
    }

    private void asegurarDefault(String tabla, String columna, String valor) {
        if (!existeColumna(tabla, columna)) {
            return;
        }
        String actual = jdbc.queryForObject("""
                SELECT column_default FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?
                """, String.class, tabla, columna);
        if (actual == null) {
            ddl("ALTER TABLE " + tabla + " ALTER COLUMN " + columna + " SET DEFAULT " + valor,
                    "DEFAULT " + valor + " en " + tabla + "." + columna);
        }
    }

    private void asegurarNotNull(String tabla, String columna) {
        if (!existeColumna(tabla, columna)) {
            return;
        }
        String nulable = jdbc.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?
                """, String.class, tabla, columna);
        if (!"YES".equals(nulable)) {
            return;
        }
        Long nulos = jdbc.queryForObject("SELECT COUNT(*) FROM " + tabla + " WHERE " + columna + " IS NULL", Long.class);
        if (nulos != null && nulos > 0) {
            log.warn("Esquema: {}.{} tiene {} filas en NULL; no se aplica NOT NULL (revisa esos datos)", tabla, columna, nulos);
            return;
        }
        ddl("ALTER TABLE " + tabla + " ALTER COLUMN " + columna + " SET NOT NULL", "NOT NULL en " + tabla + "." + columna);
    }

    private void asegurarFk(String tabla, String columna, String referencia, String nombre, String alBorrar) {
        if (!existeColumna(tabla, columna) || !existeColumna(referencia, "id")) {
            return;
        }
        Integer existentes = jdbc.queryForObject("""
                SELECT COUNT(*) FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
                WHERE c.contype = 'f' AND n.nspname = current_schema() AND t.relname = ? AND a.attname = ?
                """, Integer.class, tabla, columna);
        if (existentes != null && existentes > 0) {
            return;
        }
        // NOT VALID: protege los datos nuevos aunque existan filas antiguas huérfanas
        boolean creada = ddl("ALTER TABLE " + tabla + " ADD CONSTRAINT " + nombre + " FOREIGN KEY (" + columna
                        + ") REFERENCES " + referencia + "(id) ON DELETE " + alBorrar + " NOT VALID",
                "llave foránea " + nombre + " (" + tabla + "." + columna + " -> " + referencia + ".id)");
        if (creada) {
            validar(tabla, nombre);
        }
    }

    private void asegurarCheck(String tabla, String nombre, String condicion) {
        if (!existeTabla(tabla) || existeConstraint(tabla, nombre)) {
            return;
        }
        boolean creada = ddl("ALTER TABLE " + tabla + " ADD CONSTRAINT " + nombre + " CHECK (" + condicion + ") NOT VALID",
                "CHECK " + nombre + " (" + condicion + ")");
        if (creada) {
            validar(tabla, nombre);
        }
    }

    private void validar(String tabla, String nombre) {
        try {
            jdbc.execute("ALTER TABLE " + tabla + " VALIDATE CONSTRAINT " + nombre);
        } catch (DataAccessException e) {
            log.warn("Esquema: {} protege solo los datos nuevos; hay filas antiguas que no cumplen la regla: {}",
                    nombre, causa(e));
        }
    }

    private boolean ddl(String sql, String descripcion) {
        try {
            jdbc.execute(sql);
            cambios++;
            log.info("Esquema: aplicado {}", descripcion);
            return true;
        } catch (DataAccessException e) {
            log.warn("Esquema: no se pudo aplicar {}: {}", descripcion, causa(e));
            return false;
        }
    }

    private boolean existeTabla(String tabla) {
        Integer n = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = ?
                """, Integer.class, tabla);
        return n != null && n > 0;
    }

    private boolean existeColumna(String tabla, String columna) {
        Integer n = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?
                """, Integer.class, tabla, columna);
        return n != null && n > 0;
    }

    private boolean existeConstraint(String tabla, String nombre) {
        Integer n = jdbc.queryForObject("""
                SELECT COUNT(*) FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                WHERE n.nspname = current_schema() AND t.relname = ? AND c.conname = ?
                """, Integer.class, tabla, nombre);
        return n != null && n > 0;
    }

    private boolean esPostgres() {
        try {
            String producto = jdbc.execute((ConnectionCallback<String>) c -> c.getMetaData().getDatabaseProductName());
            return producto != null && producto.toLowerCase().contains("postgres");
        } catch (DataAccessException e) {
            log.warn("Esquema: no se pudo identificar la base de datos: {}", causa(e));
            return false;
        }
    }

    private static String causa(Throwable e) {
        Throwable raiz = e;
        while (raiz.getCause() != null && raiz.getCause() != raiz) {
            raiz = raiz.getCause();
        }
        return raiz.getMessage();
    }
}

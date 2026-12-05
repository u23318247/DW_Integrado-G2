package com.proyectomdweb.proyectomdweb.dtos;

/** Datos de contacto del comprador (solo en las vistas de administración de pedidos). */
public record ClienteResumenDTO(
        Long id,
        String nombre,
        String email,
        String telefono,
        String dni
) {}

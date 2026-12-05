package com.proyectomdweb.proyectomdweb.model;

import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.CreationTimestamp;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Data
@Entity
@Table(name = "usuarios", indexes = {
    // Autocompletado de datos por DNI (RENIEC) y búsqueda de clientes
    @Index(name = "idx_usuarios_dni", columnList = "dni")
})
public class Usuario implements UserDetails {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String nombre;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    @Column(nullable = false, length = 100)
    private String password;

    @Column(length = 20)
    private String dni;

    // 20 caracteres: admite formatos como "+51 987 654 321"
    @Column(length = 20)
    private String telefono;

    @Column(columnDefinition = "TEXT")
    private String direccion;

    // Antes era insertable = false y la columna no tenía DEFAULT: siempre quedaba en NULL
    @CreationTimestamp
    @ColumnDefault("CURRENT_TIMESTAMP")
    @Column(name = "fecha_registro", updatable = false)
    private LocalDateTime fechaRegistro;

    // Valores: ROLE_CLIENTE, ROLE_VENDEDOR, ROLE_ADMIN, ROLE_ALMACENERO, ROLE_REPARTIDOR (ver enum Rol)
    @ColumnDefault("'ROLE_CLIENTE'")
    @Column(nullable = false, length = 20)
    private String rol = Rol.ROLE_CLIENTE.name();

    //*-- MÉTODOS OBLIGATORIOS DE USERDETAILS (Spring Security) --*//

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        // El rol sale solo de la columna "rol" de la BD (no del email)
        Rol rolEnum = Rol.desdeTexto(this.rol);
        return List.of(new SimpleGrantedAuthority(rolEnum.name()), new SimpleGrantedAuthority("ROLE_USER"));
    }
    
    @Override
    public String getUsername() {
        return this.email; // Se usa el email como username para el Login
    }

    @Override
    public String getPassword() {
        return this.password;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true; // La cuenta no expira
    }

    @Override
    public boolean isAccountNonLocked() {
        return true; // La cuenta no está bloqueada
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true; // Las credenciales no expiran
    }

    @Override
    public boolean isEnabled() {
        return true; // El usuario está activo
    }
}

package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UsuarioRegistroDTO {

    @NotBlank(message = "El nombre es obligatorio.")
    @Size    (max = 60, message = "El nombre admite como máximo 60 caracteres.")
    private String nombre;

    @NotBlank(message = "El correo es obligatorio.")
    @Email   (message = "El formato del correo no es válido.")
    @Size    (max = 150, message = "El correo admite como máximo 150 caracteres.")
    private String email;

    @NotBlank(message = "La contraseña es obligatoria.")
    @Size    (min = 6, max = 72, message = "La contraseña debe tener entre 6 y 72 caracteres.")
    private String password;

    // Opcionales (vacíos o con el formato indicado)
    @Pattern(regexp = "^$|^\\d{8}$", message = "El DNI debe tener 8 dígitos.")
    private String dni;

    @Pattern(regexp = "^$|^9\\d{8}$", message = "El celular debe tener 9 dígitos y empezar con 9.")
    private String telefono;

    @Size(max = 255, message = "La dirección admite como máximo 255 caracteres.")
    private String direccion;
}

@echo off
chcp 65001 >nul
title La Moda te Llama - Servidor
echo ==========================================================
echo   La Moda te Llama - Tienda online (Angular + Spring Boot)
echo   Se abrira en: http://localhost:8080
echo ==========================================================
echo.

rem --- Java: usa JAVA_HOME si es valido; si no, busca un JDK 17 o superior instalado ---
if defined JAVA_HOME if exist "%JAVA_HOME%\bin\java.exe" goto java_ok
set "JAVA_HOME="
for /d %%J in ("C:\Program Files\Java\jdk-*" "C:\Program Files\Eclipse Adoptium\jdk-*" "C:\Program Files\Microsoft\jdk-*") do (
  if exist "%%~J\bin\java.exe" set "JAVA_HOME=%%~J"
)
if not defined JAVA_HOME (
  echo [ERROR] No se encontro Java. Instala un JDK 17 o superior y vuelve a intentar.
  pause
  exit /b 1
)
:java_ok
echo Java: %JAVA_HOME%

rem --- PostgreSQL: la base LLAMABD debe existir (CREATE DATABASE "LLAMABD";) ---
if not defined DB_PASSWORD set /p "DB_PASSWORD=Contrasena de PostgreSQL (usuario postgres): "
echo.
echo Iniciando... la primera vez puede tardar unos minutos mientras Maven descarga dependencias.
echo Para detener el servidor presiona Ctrl + C.
echo.

cd /d "%~dp0ProyectoDWI-LMLL\proyectomdweb"
rem Abre el navegador cuando el servidor ya este arriba.
start "" /min cmd /c "timeout /t 30 /nobreak >nul & start http://localhost:8080/"
call mvnw.cmd spring-boot:run
pause

@echo off
chcp 65001 >nul
title La Moda te Llama - Pruebas
echo ==========================================================
echo   La Moda te Llama - Pruebas automaticas
echo ==========================================================
echo.

rem --- Java: usa JAVA_HOME si es valido; si no, busca un JDK 17 o superior instalado ---
if defined JAVA_HOME if exist "%JAVA_HOME%\bin\java.exe" goto java_ok
set "JAVA_HOME="
for /d %%J in ("C:\Program Files\Java\jdk-*" "C:\Program Files\Eclipse Adoptium\jdk-*" "C:\Program Files\Microsoft\jdk-*") do (
  if exist "%%~J\bin\java.exe" set "JAVA_HOME=%%~J"
)
:java_ok

echo [1/2] Backend (Spring Boot, base H2 en memoria: no necesita PostgreSQL)
cd /d "%~dp0ProyectoDWI-LMLL\proyectomdweb"
call mvnw.cmd clean test

echo.
echo [2/2] Frontend (Angular + Vitest)
cd /d "%~dp0ProyectoDWI-LMLL\frontend-angular"
if not exist node_modules (
  echo Instalando dependencias de Node...
  call npm ci
)
call npx ng test --watch=false
pause

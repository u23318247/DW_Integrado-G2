# ============================================================
#  iniciar.ps1 - Compila el frontend Angular, lo copia dentro
#  de Spring Boot y levanta la tienda en http://localhost:8080
#  (úsalo cuando hayas cambiado algo del frontend; si no,
#   basta con ejecutar_proyecto.bat)
# ============================================================
$ErrorActionPreference = "Stop"

$ROOT     = Join-Path $PSScriptRoot "ProyectoDWI-LMLL"
$BACKEND  = Join-Path $ROOT "proyectomdweb"
$FRONTEND = Join-Path $ROOT "frontend-angular"

# --- Java: usa JAVA_HOME si es válido; si no, busca un JDK 17 o superior ---
if (-not ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\java.exe")))) {
    $jdk = Get-ChildItem "C:\Program Files\Java\jdk-*", "C:\Program Files\Eclipse Adoptium\jdk-*", "C:\Program Files\Microsoft\jdk-*" -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path (Join-Path $_.FullName "bin\java.exe") } |
        Select-Object -Last 1
    if (-not $jdk) { throw "No se encontró Java. Instala un JDK 17 o superior." }
    $env:JAVA_HOME = $jdk.FullName
}
Write-Host "Java: $env:JAVA_HOME"

# --- PostgreSQL: la base LLAMABD debe existir ---
if (-not $env:DB_PASSWORD) {
    $env:DB_PASSWORD = Read-Host "Contraseña de PostgreSQL (usuario postgres)"
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  1. Compilando el frontend Angular hacia Spring Boot..." -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Set-Location $FRONTEND
if (-not (Test-Path "node_modules")) { npm ci }
# Compila y copia el resultado a proyectomdweb/src/main/resources/static/angular
npm run build:spring

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  2. Levantando la tienda (Spring Boot + PostgreSQL)" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   -> Tienda:  http://localhost:8080" -ForegroundColor Yellow
Write-Host "   -> Panel:   http://localhost:8080/admin" -ForegroundColor Yellow
Write-Host "   (Ctrl + C para detener)" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan

Set-Location $BACKEND
.\mvnw.cmd spring-boot:run

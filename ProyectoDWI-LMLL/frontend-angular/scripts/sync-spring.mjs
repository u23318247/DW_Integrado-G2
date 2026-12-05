// Copia el build de producción de la SPA al backend Spring Boot.
//
// Origen:  dist/frontend-angular/browser/*
// Destino: ../proyectomdweb/src/main/resources/static/angular/  (se vacía antes de copiar)
//
// Uso: npm run build:spring   (hace `ng build` y luego ejecuta este script)
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origen = join(raiz, 'dist', 'frontend-angular', 'browser');
const destino = resolve(raiz, '..', 'proyectomdweb', 'src', 'main', 'resources', 'static', 'angular');

if (!existsSync(join(origen, 'index.html'))) {
  console.error(`[build:spring] No se encontró ${relative(raiz, origen)}/index.html. Ejecuta primero "ng build".`);
  process.exit(1);
}

// Protección: solo se borra una carpeta llamada "angular" dentro de static/.
if (!destino.replaceAll('\\', '/').endsWith('/src/main/resources/static/angular')) {
  console.error(`[build:spring] Destino inesperado: ${destino}`);
  process.exit(1);
}

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
cpSync(origen, destino, { recursive: true });

const archivos = readdirSync(destino, { recursive: true }).length;
console.log(`[build:spring] ${archivos} archivos copiados a ${relative(raiz, destino)}`);

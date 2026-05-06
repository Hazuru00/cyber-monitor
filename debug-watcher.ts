import { watch } from 'fs';
import { join } from 'path';
import { readdirSync, statSync } from 'fs';

const projectRoot = process.cwd();

function watchDir(dir: string) {
    console.log(`[DEBUG] Vigilando: ${dir}`);
    watch(dir, (event, filename) => {
        if (filename && !filename.startsWith('.') && !filename.includes('node_modules')) {
            console.log(`\n🚨 CAMBIO DETECTADO!`);
            console.log(`Evento: ${event}`);
            console.log(`Archivo: ${join(dir, filename)}`);
            console.log(`Hora: ${new Date().toLocaleTimeString()}\n`);
        }
    });

    const files = readdirSync(dir);
    for (const file of files) {
        const path = join(dir, file);
        if (statSync(path).isDirectory() && !file.startsWith('.') && file !== 'node_modules') {
            watchDir(path);
        }
    }
}

console.log('--- BUSCANDO FANTASMAS EN EL SISTEMA DE ARCHIVOS ---');
watchDir(projectRoot);

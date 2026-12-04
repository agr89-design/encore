// Revisión de vulnerabilidades: `npm audit` y falla con cualquier aviso moderado o superior,
// salvo los de audit-excepciones.json (cada uno con su motivo y fecha de revisión).
// Una excepción caducada también hace fallar: obliga a volver a mirarla.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const GRAVES = new Set(['moderate', 'high', 'critical']);
const hoy = new Date().toISOString().slice(0, 10);
const excepciones = JSON.parse(readFileSync(new URL('../audit-excepciones.json', import.meta.url), 'utf8'));

let salida;
try {
  // Orden fija, sin argumentos externos (execSync para que encuentre npm.cmd en Windows).
  salida = execSync('npm audit --json', { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
} catch (e) {
  salida = e.stdout; // npm audit sale con código ≠ 0 cuando hay avisos
}
const informe = JSON.parse(salida);

const avisos = new Map();
for (const v of Object.values(informe.vulnerabilities ?? {})) {
  for (const via of v.via) {
    if (typeof via !== 'object' || !GRAVES.has(via.severity)) continue;
    const ghsa = via.url?.split('/').pop() ?? String(via.source);
    avisos.set(ghsa, { paquete: via.name, gravedad: via.severity, titulo: via.title });
  }
}

const errores = [];
for (const [ghsa, a] of avisos) {
  const ex = excepciones.find((x) => x.aviso === ghsa);
  if (!ex) errores.push(`${a.gravedad} · ${a.paquete} · ${a.titulo} (${ghsa})`);
  else if (ex.revisarAntes < hoy) errores.push(`excepción caducada el ${ex.revisarAntes}: ${ghsa} (${a.paquete})`);
  else console.log(`aceptado hasta ${ex.revisarAntes}: ${ghsa} (${a.paquete}) — ${ex.motivo}`);
}
for (const ex of excepciones) {
  if (!avisos.has(ex.aviso)) console.log(`aviso: la excepción ${ex.aviso} ya no hace falta, quítala de audit-excepciones.json`);
}

if (errores.length) {
  console.error(`npm audit: ${errores.length} aviso(s) sin resolver:\n- ${errores.join('\n- ')}`);
  process.exit(1);
}
console.log('npm audit: sin vulnerabilidades moderadas o superiores pendientes.');

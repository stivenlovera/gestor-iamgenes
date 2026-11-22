import { makeZip } from 'client-zip';
import type { IImage } from '../smock/test';
import { getFormat, getZeroFill } from './nameFile';

// File System Access API: no está en lib.dom.d.ts de esta versión de TypeScript,
// así que se declara el mínimo que se usa aquí.
type ShowSaveFilePicker = (options: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable(): Promise<WritableStream<Uint8Array>> }>;

function getShowSaveFilePicker(): ShowSaveFilePicker | undefined {
    return (window as unknown as { showSaveFilePicker?: ShowSaveFilePicker }).showSaveFilePicker;
}

export type ExportProgress = (done: number, total: number) => void;

// Con rename, cada archivo se llama por su posición (01.png, 02.png…); sin él, conserva su nombre
// original. En ese caso, si dos archivos se llaman igual se añade un sufijo para no pisar uno con otro.
function buildNames(files: IImage[], rename: boolean): string[] {
    const used = new Set<string>();
    return files.map((image, index) => {
        const name = rename
            ? `${getZeroFill(index + 1, files.length)}.${getFormat(image.file!.type)}`
            : uniqueName(image.file!.name, used);
        used.add(name);
        return name;
    });
}

function uniqueName(name: string, used: Set<string>): string {
    if (!used.has(name)) return name;
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let i = 2;
    while (used.has(`${base}-${i}${ext}`)) i++;
    return `${base}-${i}${ext}`;
}

// Antes se usaba JSZip, que al añadir cada archivo lo lee entero a memoria con FileReader:
// con packs grandes (cientos de imágenes, GB en total) cargaba todo a la vez y, si una lectura
// fallaba con el stream pausado, la promesa quedaba colgada sin error. client-zip lee cada
// archivo solo cuando le toca y lo emite como stream, así que la memoria se mantiene baja.
// Cada archivo se lee primero (blob.arrayBuffer) para que un blob ilegible —p. ej. tras dejar
// la pestaña abierta mucho tiempo— falle con un error que diga qué archivo es.
async function* entries(files: IImage[], names: string[], onProgress?: ExportProgress) {
    for (let i = 0; i < files.length; i++) {
        const file = files[i].file!;
        let input: ArrayBuffer;
        if (i < 3) console.log(`[export] leyendo ${i + 1}/${files.length}: ${file.name} (${file.size} bytes)`);
        try {
            input = await file.arrayBuffer();
        } catch (err) {
            throw new Error(`No se pudo leer la imagen en la posición ${i + 1} (${file.name}): ${(err as Error).name} ${(err as Error).message}`);
        }
        if (i < 3) console.log(`[export] leída ${i + 1}, se entrega al zip como ${names[i]}`);
        onProgress?.(i + 1, files.length);
        yield { name: names[i], input, lastModified: new Date(file.lastModified || Date.now()) };
    }
}

// Devuelve true si el ZIP se exportó, o false si el usuario canceló el selector de guardado.
export async function exportFile(files: IImage[], nameFile: string, rename: boolean, onProgress?: ExportProgress): Promise<boolean> {
    if (files.length === 0) {
        throw new Error('No hay imágenes en PARA PUBLICAR.');
    }
    const sinArchivo = files.findIndex((image) => !image.file);
    if (sinArchivo !== -1) {
        throw new Error(`La imagen en la posición ${sinArchivo + 1} no tiene archivo asociado.`);
    }

    const names = buildNames(files, rename);
    const fileName = `${nameFile || 'pack'}.zip`;
    const showSaveFilePicker = getShowSaveFilePicker();
    console.log(`[export] ${files.length} imágenes → ${fileName} (${showSaveFilePicker ? 'directo a disco' : 'descarga en memoria'})`);

    if (showSaveFilePicker) {
        let handle;
        console.log('[export] abriendo diálogo "Guardar como"…');
        try {
            handle = await showSaveFilePicker({
                suggestedName: fileName,
                types: [{ description: 'Archivo ZIP', accept: { 'application/zip': ['.zip'] } }],
            });
        } catch (err) {
            // Chrome responde AbortError tanto si el usuario cancela como si rechaza la ubicación
            // elegida (se vio al reemplazar un archivo existente o al guardar en Documentos), y desde
            // la página no se pueden distinguir. Por eso se ofrece la descarga clásica en vez de rendirse.
            if (err instanceof DOMException && err.name === 'AbortError') {
                console.warn('[export] el diálogo "Guardar como" se cerró sin archivo:', err.message);
                if (!confirm('El navegador cerró el diálogo "Guardar como" sin archivo.\n\n¿Descargar el ZIP de forma clásica (a la carpeta de descargas, sin elegir ubicación)?\n\nAceptar = descargar · Cancelar = no exportar')) {
                    return false;
                }
                handle = null;
            } else {
                throw err;
            }
        }
        if (handle) {
            console.log('[export] archivo elegido, abriendo para escritura…');
            const writable = await handle.createWritable();
            console.log('[export] archivo abierto, empezando a escribir el ZIP');
            // pipeTo cierra el archivo al terminar y lo aborta (sin dejarlo a medias) si algo falla.
            await makeZip(entries(files, names, onProgress)).pipeTo(writable);
            console.log('[export] ZIP escrito en disco');
            return true;
        }
    }

    // Descarga clásica (navegadores sin File System Access API, o si falló "Guardar como"):
    // el ZIP completo se arma como Blob; Chrome lo respalda en disco si no cabe en memoria.
    console.log('[export] armando el ZIP para descarga clásica');
    const blob = await new Response(makeZip(entries(files, names, onProgress))).blob();
    const link = document.createElement('a');
    link.download = fileName;
    link.href = URL.createObjectURL(blob);
    link.click();
    // Revocar en el acto puede cancelar la descarga en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    console.log('[export] ZIP descargado');
    return true;
}

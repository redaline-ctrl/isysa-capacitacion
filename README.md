# ISYSA Capacitación

Sistema interno de seguimiento de capacitaciones para el coordinador de RH y practicantes. Primera entrega: prototipo navegable, analizador de los reportes reales y propuesta de base de datos.

## Estado real

**No es todavía el sistema de producción.** La interfaz usa cuatro personas ficticias y cambios temporales en memoria. Tiene navegación, búsqueda por nombre/clave, filtros de grupo/departamento, perfiles, consulta de ediciones, calificaciones 0–10, visualización temporal de PDF y exportación CSV. No hay login, backend, almacenamiento persistente, sincronización ni importación web. El logo oficial está pendiente de incorporar: el encabezado contiene una marca tipográfica provisional.

El analizador Python sí lee los formatos entregados, verifica encabezados y cruza CURP. No guarda en MySQL ni altera los Excel. La propuesta SQL no ha sido aplicada ni verificada con un servidor MySQL.

## Abrir en Laragon (Windows)

1. Copiar esta carpeta a `C:\laragon\www\ISYSA-Capacitacion`.
2. Iniciar Apache en Laragon.
3. Abrir `http://localhost/ISYSA-Capacitacion/public/` para probar la propuesta visual. También se puede abrir `public/index.html` directamente.
4. En VS Code: Archivo → Abrir carpeta → seleccionar `C:\laragon\www\ISYSA-Capacitacion`.
5. En Codex: agregar esa carpeta desde la sección **Proyectos**. La carpeta de este entorno cloud no está registrada como proyecto local de Windows.

No hace falta importar SQL para ver el prototipo. Para la aplicación final, configurar el servidor web con raíz en `public/`; los documentos privados deben quedar fuera de esa raíz.

## Tecnología prevista

Backend PHP 8.2+ con Laravel y MySQL/MariaDB para aprovechar Laragon; instalación del framework pendiente de confirmar versiones locales. Frontend servido localmente, con recursos incluidos y sin depender de CDN. Una sola base central en la red interna para ambos equipos. No requiere internet durante la operación; sí requiere que el servidor y la red interna estén encendidos. No se ha implementado trabajo aislado con sincronización posterior.

## Analizar reportes (opcional, requiere Python)

Instalar las dependencias de `requirements-analysis.txt`. Ejecutar desde la raíz:

```powershell
python scripts/analyze_sirce.py --colaboradores "ruta\Base de datos colaboradores.xlsx" --confianza "ruta\ISYSA PLANTA CONFIANZA 2026-2027 (1).xls" --sindicato "ruta\ISYSA PLANTA SINDICATO 2026-2027 (1).xls" --output "storage/private/revision"
```

Genera `resumen.json` y `revision.xlsx` con procedencia y observaciones. Por defecto las filas sin identidad quedan pendientes. Para explorar la hipótesis de que pertenecen al trabajador anterior, añadir `--simular-continuidad`. Esto no confirma la identidad: RH debe validarla antes de cualquier importación. Los resultados contienen datos personales y no deben colocarse en `public/` ni subirse a GitHub.

## GitHub

Repositorio privado: https://github.com/redaline-ctrl/isysa-capacitacion. Para trabajar en Windows, clonar el repositorio dentro de C:\laragon\www y agregar su carpeta a Proyectos de Codex. Nunca versionar colaboradores, constancias, credenciales, respaldos ni reportes de análisis.

```powershell
cd C:\laragon\www
git clone https://github.com/redaline-ctrl/isysa-capacitacion.git ISYSA-Capacitacion
```

Si ya existe una carpeta con ese nombre, conservarla y clonar en otra ubicación para evitar sobrescribir cambios. Git solicitará autenticación mediante el navegador o el gestor de credenciales de Windows; no pegar tokens en el chat.

## Siguientes entregas

1. Validar pantallas y formato real de las constancias digitales; incorporar logo oficial.
2. Instalar backend y acceso por cuentas con roles coordinador/capturista.
3. Importación revisable y transaccional desde SIRCE, sin duplicados ni sobreescritura de resultados.
4. Guardado de calificaciones, PDF privados con acceso autorizado y bitácora.
5. Reportes XLSX, filtros por periodo y configuración en red con respaldo y recuperación comprobada.

Ver `docs/ALCANCE.md` y `docs/VERIFICACION.md`.

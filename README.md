# ISYSA Capacitación

Aplicación interna de RH para consultar colaboradores, registrar capacitaciones y resguardar constancias. Laravel y MySQL guardan los cambios en una base central.

- **Coordinación** puede dar de alta y editar colaboradores y ediciones, gestionar el estado activo o de baja, registrar cursos y participaciones, capturar resultados, adjuntar constancias y consultar la bitácora.
- **Captura** puede consultar el historial y la matriz, registrar calificaciones y asistencia, y adjuntar o reemplazar constancias de las participaciones registradas.
- Las calificaciones van de 0 a 10 con hasta un decimal. La nota de aprobación es 6. El campo vacío conserva el estado «Sin capturar».
- En **Cursos → Abrir edición**, coordinación puede elegir **Sin calificación (solo asistencia)** y pulsar **Aplicar modalidad**. Se aplica a toda la edición y deja de contar notas pendientes. Si existen calificaciones guardadas, el cambio se bloquea para conservarlas. Captura registra la asistencia según la modalidad elegida.
- La **Matriz** muestra seis colaboradores por página y hasta tres ediciones por bloque, según el ancho de pantalla. Tiene búsqueda por persona y curso, filtros de grupo, departamento, año, estado y resultado, y una vista ampliada. Al ocultar filas y cursos sin participación, la búsqueda de una persona muestra sus ediciones. **Exportar filtros** incluye los resultados de todas las páginas de la selección.
- **Cursos y ediciones** permite buscar por curso o instructor y filtrar por modalidad y año. En esa pantalla, la búsqueda de la barra superior también consulta cursos; en las demás pantallas busca colaboradores.

## Instalación en Laragon

1. Coloca el proyecto en `C:\laragon\www\ISYSA-Capacitacion`. Inicia Apache y MySQL desde Laragon. Usa PHP 8.3 o posterior con las extensiones requeridas por Composer.
2. Desde la carpeta del proyecto, en la terminal de Laragon con PowerShell, ejecuta:

   ```powershell
   composer install
   Copy-Item .env.example .env
   php artisan key:generate
   php artisan isysa:prepare
   ```

   Conserva el `.env` y su clave en instalaciones existentes. Configura en ese archivo el usuario, contraseña y puerto de MySQL y la URL que vayas a usar. El ejemplo usa la cuenta `root` de una instalación local de Laragon. Para la operación en red, asigna una cuenta MySQL dedicada con permisos sobre esta base y usa HTTPS con `SESSION_SECURE_COOKIE=true`.

3. Crea la base e importa el esquema una sola vez en una base vacía. Estos comandos usan `root` para la instalación. Añade `-p` si tu servidor pide contraseña.

   ```powershell
   mysql --user=root --execute="CREATE DATABASE IF NOT EXISTS isysa_capacitacion CHARACTER SET utf8mb4"
   mysql --user=root --database=isysa_capacitacion --execute="source database/schema.sql"
   php artisan isysa:user coordinacion@example.com coordinador
   ```

   Cambia el correo de ejemplo por el de la primera cuenta. El comando solicita nombre y contraseña. Para una cuenta de captura, usa el argumento `capturista`.

4. Configura el host de Apache para que su `DocumentRoot` sea `C:/laragon/www/ISYSA-Capacitacion/public` y habilita `mod_rewrite` y `AllowOverride All` para esa ruta. Ajusta `APP_URL` a la dirección del host. Para una prueba local con la configuración estándar de Apache de Laragon, abre [la aplicación en localhost](http://localhost/ISYSA-Capacitacion/public/).
5. Inicia sesión. En **Catálogos**, crea el colaborador y el curso, registra una edición y agrega la participación. Captura resultados en **Cursos** y adjunta el PDF desde **Colaboradores → Ver perfil → Constancias**. El límite por PDF es 15 MB. PHP necesita `upload_max_filesize` de al menos 15 MB y `post_max_size` mayor que ese límite.

## Importar Excel y reportes SIRCE

La importación usa las tablas que ya existen en la base de ISYSA. En una instalación nueva, instala el lector con el Python de Laragon:

```powershell
$python = (Get-ChildItem C:/laragon/bin/python/*/python.exe | Select-Object -First 1).FullName
& $python -m pip install --target storage/private/sirce-python -r requirements-analysis.txt
```

Configura las rutas absolutas en `.env`. El valor de `SIRCE_PYTHON` debe coincidir con el ejecutable anterior:

```dotenv
SIRCE_PYTHON="C:/laragon/bin/python/python-3.13/python.exe"
SIRCE_PYTHONPATH="C:/laragon/www/ISYSA-Capacitacion/storage/private/sirce-python"
```

Si la configuración de Laravel estaba en caché, ejecuta `php artisan config:clear`. Para permitir tres archivos de hasta 10 MB, configura `upload_max_filesize` en al menos 10 MB y `post_max_size` en al menos 32 MB.

1. Entra con la cuenta de coordinación y abre **Importaciones**. Puedes cargar un solo reporte de Confianza o Sindicato, un padrón, o varios archivos en formato `.xls` o `.xlsx`. Se lee únicamente la primera hoja. Los encabezados identifican las columnas tanto en el formato SIRCE extendido como en una tabla compacta.
2. Revisa las altas del padrón y las observaciones de cada participación. Si un curso aparece en una fila consecutiva con CURP y nombre vacíos, se toma la identidad de quien inicia ese bloque del reporte. Puedes revisar o corregir la asignación. Una fila separadora o una identidad incompleta interrumpe el bloque.
3. Revisa el resumen de altas, participaciones listas y pendientes. El sistema reutiliza ediciones reconocidas y propone crear las nuevas con captura de calificación habilitada. En **Ver ediciones propuestas** puedes cambiar el destino o indicar que una edición nueva no se evalúa. Completa los casos ambiguos en **Ediciones por revisar** si quieres incluirlos en el lote.
4. Pulsa **Confirmar registros listos**. Una columna de **APROVECHAMIENTO** se interpreta en escala de 0 a 100, con valores enteros, y se convierte a 0–10. Los campos vacíos quedan sin capturar y no se deduce asistencia. Las notas inválidas se señalan para revisión. Los resultados y documentos existentes se conservan; una nota importada distinta de un resultado existente requiere resolver el conflicto. El sistema registra archivos, hashes, filas y decisiones. Repetir los mismos archivos en los mismos tipos de reporte reutiliza el lote. En un lote confirmado, usa **Revisar cursos excluidos** para retomar las participaciones pendientes.

El analizador local sigue disponible para generar un reporte de revisión:

```powershell
pip install -r requirements-analysis.txt
python scripts/analyze_sirce.py --colaboradores "ruta\Base de datos colaboradores.xlsx" --confianza "ruta\ISYSA PLANTA CONFIANZA 2026-2027 (1).xls" --sindicato "ruta\ISYSA PLANTA SINDICATO 2026-2027 (1).xls" --output "storage/private/revision"
```

La opción `--simular-continuidad` del analizador local permite explorar la continuidad de identidad. En la aplicación, la revisión muestra la fila que inicia cada bloque.

## GitHub y datos privados

El remoto privado es [redaline-ctrl/isysa-capacitacion](https://github.com/redaline-ctrl/isysa-capacitacion). Los archivos de configuración local, las constancias, los reportes con datos personales y las dependencias instaladas se excluyen del control de versiones. Los respaldos de la aplicación deben cubrir MySQL y `storage/private/certificates`.

Consulta [las reglas de capacitación](docs/ALCANCE.md) y [las verificaciones](docs/VERIFICACION.md).

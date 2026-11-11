# ISYSA Capacitación

Aplicación interna de RH para consultar colaboradores, registrar capacitaciones y resguardar constancias. Laravel y MySQL guardan los cambios en una base central.

- **Coordinación** puede dar de alta colaboradores, cursos, ediciones y participaciones, capturar resultados, adjuntar constancias y consultar la bitácora.
- **Captura** puede consultar el historial y la matriz, registrar calificaciones y asistencia, y adjuntar o reemplazar constancias de las participaciones registradas.
- Las calificaciones van de 0 a 10 con hasta un decimal. La nota de aprobación es 6. El campo vacío conserva el estado «Sin capturar».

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

## Analizar reportes SIRCE

La carga y confirmación desde la aplicación quedan pendientes. El analizador local revisa encabezados y cruza identidades por CURP. Genera un reporte sin escribir en MySQL ni modificar los Excel.

```powershell
pip install -r requirements-analysis.txt
python scripts/analyze_sirce.py --colaboradores "ruta\Base de datos colaboradores.xlsx" --confianza "ruta\ISYSA PLANTA CONFIANZA 2026-2027 (1).xls" --sindicato "ruta\ISYSA PLANTA SINDICATO 2026-2027 (1).xls" --output "storage/private/revision"
```

Las filas sin identidad quedan pendientes. La opción `--simular-continuidad` permite explorar si corresponden al trabajador anterior. RH debe validar esa hipótesis antes de importar.

## GitHub y datos privados

El remoto privado es [redaline-ctrl/isysa-capacitacion](https://github.com/redaline-ctrl/isysa-capacitacion). Los archivos de configuración local, las constancias, los reportes con datos personales y las dependencias instaladas se excluyen del control de versiones. Los respaldos de la aplicación deben cubrir MySQL y `storage/private/certificates`.

Consulta [las reglas de capacitación](docs/ALCANCE.md) y [las verificaciones](docs/VERIFICACION.md).

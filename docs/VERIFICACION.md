# Verificación de la primera entrega

- Sintaxis JavaScript: `node --check public/assets/app.js`, correcto.
- Analizador: 3 pruebas automáticas aprobadas. Verifican que la continuidad de identidad no se asuma por defecto, su simulación explícita y el rechazo de encabezados modificados.
- Análisis sobre los tres Excel originales: ejecutado en modo conservador y en modo de hipótesis de continuidad. Resultados solo en storage/private, excluidos de Git y del ZIP.
- Reporte de hipótesis: 563 participaciones, 518 coincidencias por CURP, 17 personas sin coincidencia y 4 participaciones con grupo diferente. No es confirmación humana de identidad.
- Navegador: no verificado. `sites-preview start` falló con `relay could not open browser port 4173: timed out waiting for relay readiness`; status devolvió `Sites preview stopped`. No se inició un servidor alternativo.
- PHP/Laravel/MySQL: no instalados ni ejecutados en esta entrega. Esquema SQL propuesto sin aplicar; no se afirma que el backend esté listo.
- Revisión manual recomendada en Laragon: búsqueda sin acentos, filtros, perfiles, captura de vacío/0/5.9/6/10, rechazo de notas fuera de rango, PDF temporal, descarga CSV, móvil y navegación por teclado.
- Sin despliegue de la aplicación. Código preparado para el repositorio privado redaline-ctrl/isysa-capacitacion. Datos ficticios en la interfaz.

## Backend en Laragon

- Entorno probado con Apache 2.4, PHP 8.3, Laravel 13 y MySQL 8.4. Se aplicó el esquema en una base aislada con datos ficticios.
- Las rutas de inicio, recursos estáticos y sesión respondieron bajo `/ISYSA-Capacitacion/public/` y con un host cuyo directorio raíz era `public/`. El acceso HTTP directo a la configuración, el esquema y el almacenamiento privado fue rechazado.
- Se comprobó inicio y cierre de sesión, rechazo de solicitudes sin token CSRF, rechazo de credenciales incorrectas y permisos distintos para coordinación y captura.
- Se registraron colaborador, curso, ediciones y participaciones. Se rechazó una participación duplicada.
- Se guardó asistencia, calificación cero, calificación aprobatoria y calificación vacía. Se rechazaron notas fuera de rango, con exceso de decimales y en ediciones sin evaluación. Un cambio con valores desactualizados devolvió un conflicto.
- Se rechazó un archivo con extensión PDF y contenido de texto. Se comprobó la descarga autenticada, la repetición de una carga, la sustitución y el acceso al archivo anterior desde coordinación. Los cambios quedaron registrados en la bitácora.
- Se comprobó la sintaxis de PHP y JavaScript. Las pruebas del backend se ejecutaron por HTTP con Apache de Laragon.

## Importación de SIRCE

- Se probaron un padrón `.xlsx`, reportes `.xls` y fechas nativas de Excel con archivos ficticios. El analizador pasó cuatro pruebas unitarias.
- En Apache y MySQL de Laragon se comprobó el acceso exclusivo de coordinación, el rechazo de encabezados incorrectos y la revisión de filas con identidad pendiente, grupo diferente, CURP sin coincidencia y fechas inválidas.
- Se asignó una CURP de forma explícita, se vinculó una edición existente, se creó una edición con evaluación definida y se consultaron las filas excluidas después de confirmar.
- Una confirmación incompleta revirtió las altas de la transacción. Repetir los mismos archivos reutilizó el lote. Un reporte revisado reutilizó las participaciones existentes y conservó la calificación, la asistencia y el PDF anteriores.
- Se comprobó que los cursos consecutivos con identidad vacía se vinculan al inicio de su bloque y que una fila separadora detiene esa asignación. Se recuperó un curso excluido de un lote confirmado y se verificaron el vínculo al colaborador original, la reutilización del lote de recuperación y la conservación de su constancia previa.
- Se verificó que una CURP coincidente acepta el mismo nombre con distinto orden o tildes, que dos ediciones candidatas quedan en revisión y que una edición propuesta puede importarse con la calificación vacía y capturarse después con la cuenta de capturista.

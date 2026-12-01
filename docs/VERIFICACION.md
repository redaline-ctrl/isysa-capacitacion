# Verificación de la primera entrega

- Sintaxis JavaScript: `node --check public/assets/app.js`, correcto.
- Analizador: 3 pruebas automáticas aprobadas. Verifican que la continuidad de identidad no se asuma por defecto, su simulación explícita y el rechazo de encabezados modificados.
- Análisis sobre los tres Excel originales: ejecutado en modo conservador y en modo de hipótesis de continuidad. Resultados solo en storage/private, excluidos de Git y del ZIP.
- Reporte de hipótesis: 563 participaciones, 518 coincidencias por CURP, 17 personas sin coincidencia y 4 participaciones con grupo diferente. No es confirmación humana de identidad.
- Navegador: no verificado. `sites-preview start` falló con `relay could not open browser port 4173: timed out waiting for relay readiness`; status devolvió `Sites preview stopped`. No se inició un servidor alternativo.
- PHP/Laravel/MySQL: no instalados ni ejecutados en esta entrega. Esquema SQL propuesto sin aplicar; no se afirma que el backend esté listo.
- Revisión manual recomendada en Laragon: búsqueda sin acentos, filtros, perfiles, captura de vacío/0/5.9/6/10, rechazo de notas fuera de rango, PDF temporal, descarga CSV, móvil y navegación por teclado.
- Sin despliegue de la aplicación. Código preparado para el repositorio privado redaline-ctrl/isysa-capacitacion. Datos ficticios en la interfaz.

## Matriz compacta y cursos sin calificación

- Se comprobó la búsqueda de cursos por texto desde la barra superior y desde el módulo, su combinación con el filtro de modalidad, los resultados vacíos, la limpieza de filtros y la búsqueda de colaboradores al cambiar de pantalla.

- `node tests/test_matrix.mjs` verifica filtros, ediciones de las personas seleccionadas, paginación, ajuste de páginas fuera de rango, exportación de todas las páginas, cero como nota, cursos sin calificación y exclusión de inactivos.
- En Apache y MySQL aislados se comprobó que una edición sin notas puede cambiar a solo asistencia conservando inscripciones y notas vacías. El servidor rechaza capturar notas en esa modalidad y sigue bloqueando la desactivación de evaluación cuando hay notas guardadas.
- Se verificaron en el navegador búsqueda de un colaborador con sus tres cursos, apertura directa de una edición, selector de modalidad, vista ampliada y una sola columna de curso en móvil sin desbordamiento horizontal. La revisión visual no alteró modalidades ni resultados reales.

## Backend en Laragon

- Entorno probado con Apache 2.4, PHP 8.3, Laravel 13 y MySQL 8.4. Se aplicó el esquema en una base aislada con datos ficticios.
- Las rutas de inicio, recursos estáticos y sesión respondieron bajo `/ISYSA-Capacitacion/public/` y con un host cuyo directorio raíz era `public/`. El acceso HTTP directo a la configuración, el esquema y el almacenamiento privado fue rechazado.
- Se comprobó inicio y cierre de sesión, rechazo de solicitudes sin token CSRF, rechazo de credenciales incorrectas y permisos distintos para coordinación y captura.
- Se registraron colaborador, curso, ediciones y participaciones. Se rechazó una participación duplicada.
- Se guardó asistencia, calificación cero, calificación aprobatoria y calificación vacía. Se rechazaron notas fuera de rango, con exceso de decimales y en ediciones sin evaluación. Un cambio con valores desactualizados devolvió un conflicto.
- Se rechazó un archivo con extensión PDF y contenido de texto. Se comprobó la descarga autenticada, la repetición de una carga, la sustitución y el acceso al archivo anterior desde coordinación. Los cambios quedaron registrados en la bitácora.
- Se comprobó la sintaxis de PHP y JavaScript. Las pruebas del backend se ejecutaron por HTTP con Apache de Laragon.

## Importación de SIRCE

- El analizador admite seleccionar una hoja por nombre para una carga revisada, conservando la primera como valor predeterminado. La prueba de dos hojas comprueba que la segunda puede incluir registros y notas adicionales sin mezclar ambas.
- El resumen del lote muestra la hoja de origen cuando se registró explícitamente, además del nombre del archivo.

### Tabla compacta y edición de registros

- Seis pruebas del analizador verifican encabezados por nombre, columnas reordenadas, primera hoja, fechas de Excel, aprovechamiento sobre 100 y distinción entre cero, vacío y notas inválidas.
- En una base MySQL aislada se comprobó la carga de un único reporte sin volver a subir el padrón. Se importaron notas 100, 95, 10 y 0 como 10, 9.5, 1 y 0; el campo vacío quedó sin capturar y 101 se excluyó para revisión. Repetir el archivo reutilizó el lote.
- Por HTTP se verificaron permisos de coordinación, conflictos al guardar revisiones desactualizadas, edición de instructor y duración, y rechazo de quitar la evaluación cuando ya hay calificaciones.
- Se probó la baja y reactivación de un colaborador sin perder su historial, el rechazo de nuevas inscripciones estando inactivo y el guardado de datos laborales pendientes.
- Se revisaron en la interfaz los perfiles y sus cursos, la edición de colaboradores y ediciones, los filtros de estado y datos pendientes y el resumen de importación confirmada. No se usaron cambios de prueba en los registros reales.

- Se probaron un padrón `.xlsx`, reportes `.xls` y fechas nativas de Excel con archivos ficticios. El analizador pasó cuatro pruebas unitarias.
- En Apache y MySQL de Laragon se comprobó el acceso exclusivo de coordinación, el rechazo de encabezados incorrectos y la revisión de filas con identidad pendiente, grupo diferente, CURP sin coincidencia y fechas inválidas.
- Se asignó una CURP de forma explícita, se vinculó una edición existente, se creó una edición con evaluación definida y se consultaron las filas excluidas después de confirmar.
- Una confirmación incompleta revirtió las altas de la transacción. Repetir los mismos archivos reutilizó el lote. Un reporte revisado reutilizó las participaciones existentes y conservó la calificación, la asistencia y el PDF anteriores.
- Se comprobó que los cursos consecutivos con identidad vacía se vinculan al inicio de su bloque y que una fila separadora detiene esa asignación. Se recuperó un curso excluido de un lote confirmado y se verificaron el vínculo al colaborador original, la reutilización del lote de recuperación y la conservación de su constancia previa.
- Se verificó que una CURP coincidente acepta el mismo nombre con distinto orden o tildes, que dos ediciones candidatas quedan en revisión y que una edición propuesta puede importarse con la calificación vacía y capturarse después con la cuenta de capturista.

## Registro cotidiano de capacitaciones

- Menú principal: Inicio, Colaboradores, Capacitaciones, Matriz y reportes. Coordinación accede a Importaciones e Historial de cambios desde Administración. Se conservan los registros anteriores.
- Formulario conjunto: curso existente o nuevo, fechas, instructor, duración total en horas, modalidad explícita, selección múltiple por nombre/grupo/departamento y resultados. La selección y las notas se conservan al filtrar participantes. Asistencia inicial pendiente; el botón Todos asistieron permite aplicarla expresamente y revisar excepciones.
- Agregar participantes reutiliza una capacitación existente y excluye a quienes ya están inscritos. El guardado es transaccional y rechaza duplicados, personas inactivas, notas fuera de rango y notas en modalidad sin calificación.
- Seguimiento del equipo calcula asistencia registrada por año de inicio, grupo y departamento sobre colaboradores activos. Sin capacitación registrada significa ausencia de asistencia en la selección, no ausencia de formación en toda su vida laboral.
- Se revisaron en navegador la selección persistente entre grupos, la asistencia en bloque sin guardar datos ficticios, los filtros de pendientes, Administración y el formulario en 390 px. Los perfiles suman únicamente horas registradas de capacitaciones con asistencia.
- La prueba HTTP en MySQL aislado verificó permisos, reversión completa ante notas inválidas, rechazo de duplicados y reintentos, incorporación a capacitación existente, notas 0 y 9.5 y conservación exacta de las participaciones previas. Pasaron también las seis pruebas del analizador y las pruebas de la matriz.

## Seguimiento visual del equipo

- Resumen de Inicio con proporción de cobertura y cantidades reales de colaboradores activos. Panel con filtros alineados, gráfica circular, barras por departamento seleccionables y tarjetas de personas paginadas de ocho en ocho.
- La cobertura considera personas únicas con asistencia confirmada. Periodo, grupo y departamento modifican el panorama; la búsqueda por nombre y las pestañas solo modifican la lista. Los departamentos se ordenan por cantidad de personas sin registro y pueden desplegarse todos.
- Pruebas del modelo verifican bajas, varias asistencias por persona, periodo, grupo, departamento pendiente, búsqueda sin tildes y selecciones vacías. Se comprobaron en navegador la selección de barras, la conservación de porcentajes al buscar, paginación y móvil sin desplazamiento horizontal.

## Matriz visual y navegación

- Cuadrícula con resultados coloreados, notas legibles, avatares y resumen por categoría. Vista Por persona conserva los mismos colaboradores, filtros, cursos visibles y paginación; cada resultado abre su capacitación. Un selector permite saltar directamente a otro grupo de cursos.
- Botón Agregar curso visible junto al selector activa la creación del nombre nuevo dentro del registro conjunto. Se verificó que el campo se habilita y es obligatorio; la creación sigue usando el guardado transaccional existente.
- Se retiraron Administración y sus pantallas de la navegación. Se conservan los registros históricos y los controles de acceso del servidor. Indicadores, accesos y menú incorporan colores, profundidad y efectos compatibles con pausa de animación y movimiento reducido.
- Se revisaron en navegador las dos vistas, salto de cursos, apertura de resultados, nuevo curso, cuatro entradas del menú y móvil sin desbordamiento horizontal. Las pruebas del modelo de matriz siguen pasando.

## Registro de capacitaciones por practicantes

- El rol capturista puede registrar capacitaciones (incluyendo cursos nuevos dentro del formulario conjunto) y agregar participantes a las existentes. La interfaz muestra estas acciones para ambos roles.
- Se mantienen exclusivos de coordinación el alta y edición del padrón, edición de datos de capacitaciones existentes, cambio de modalidad, importaciones e historial administrativo. El endpoint de registro continúa exigiendo sesión activa y CSRF.
- La prueba HTTP aislada registra una capacitación y participantes con la cuenta capturista, y conserva las comprobaciones que rechazan cambios de padrón y edición de capacitaciones para ese rol.

## Sugerencias y selectores con búsqueda

- Los buscadores de la matriz, cabecera, colaboradores, capacitaciones, seguimiento y participantes muestran listas al enfocar o escribir. Colaboradores incluyen clave y departamento; cursos e instructores aparecen agrupados. Seleccionar un curso aplica su nombre exacto y muestra todas sus fechas, sin incluir otro curso solo por contener el mismo texto.
- Cursos de registro y departamentos permiten buscar dentro del selector, conservando los valores originales y los eventos de filtrado. Los filtros cortos de grupo, año, estado y modalidad mantienen sus listas. El instructor de una nueva capacitación acepta sugerencias o texto nuevo.
- Flechas y Enter permiten elegir, Escape cierra la lista sin cerrar el formulario, y la cruz limpia el filtro. Las listas se posicionan dentro del diálogo o la pantalla sin recortarse por las tablas.
- Se verificaron selección de curso/instructor en matriz y cabecera, coincidencia por clave de colaborador, limpieza, curso existente y nuevo, departamento de seguimiento (27 personas sin registro en Molinos y Envasados), participante y móvil sin desbordamiento horizontal. No se guardaron datos ficticios.
- Pruebas de búsqueda verifican tildes, mayúsculas, palabras en distinto orden, claves y términos parciales. El modelo de matriz verifica coincidencia exacta de curso/instructor y conservación de búsqueda libre. Pasan también las pruebas previas de matriz y cobertura.

## Consulta de auditoría

- Matriz y reportes abre tres vistas: Por curso, Por colaborador y Comparar equipo. Por curso reúne fechas de impartición, padrón por departamento/grupo/estado actual, asistencias, notas y constancias. Permite precisar año, intervalo según fecha inicial y una fecha/instructor del curso.
- Los indicadores de asistencia por persona usan personas únicas; la gráfica se identifica como participaciones para distinguir múltiples fechas de un mismo colaborador. Sin asistencia registrada incluye personas sin inscripción, con inasistencia o pendientes de confirmar; no determina incumplimiento. Sin constancia adjunta solo incluye participaciones con asistencia confirmada y sin documento.
- El historial personal incluye personas dadas de baja y ordena sus capacitaciones de la más reciente a la más antigua. Las horas conocidas se suman aparte de las capacitaciones con duración pendiente. Cada resultado abre la capacitación y los documentos adjuntos mantienen la descarga autenticada existente.
- Modo presentación oculta navegación y filtros secundarios, conserva el contexto de la consulta y permite salir mediante un botón visible. Exportar consulta genera CSV de toda la selección, con filtros y datos actuales e históricos del padrón; no se limita a la página visible.
- Comparar equipo permite elegir varios cursos por nombre, mantener todas sus fechas y quitar cursos individuales. El contexto visible incluye departamento, grupo, año y estado.
- Pruebas del modelo verifican participantes únicos, asistencia frente a inscripción, notas cero/vacías, cursos sin evaluación, evidencias, departamento/grupo, bajas, periodos, fechas, historial y paginación. En navegador se probaron curso, departamento, listado sin asistencia, historial, comparación de dos cursos, presentación, limpieza y selección móvil. Una descarga CSV se verificó contra las 37 personas de la consulta completa frente a ocho filas visibles. No se modificaron registros reales.

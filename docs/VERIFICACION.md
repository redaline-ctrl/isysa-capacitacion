# Verificación de la primera entrega

- Sintaxis JavaScript: `node --check public/assets/app.js`, correcto.
- Analizador: 3 pruebas automáticas aprobadas. Verifican que la continuidad de identidad no se asuma por defecto, su simulación explícita y el rechazo de encabezados modificados.
- Análisis sobre los tres Excel originales: ejecutado en modo conservador y en modo de hipótesis de continuidad. Resultados solo en storage/private, excluidos de Git y del ZIP.
- Reporte de hipótesis: 563 participaciones, 518 coincidencias por CURP, 17 personas sin coincidencia y 4 participaciones con grupo diferente. No es confirmación humana de identidad.
- Navegador: no verificado. `sites-preview start` falló con `relay could not open browser port 4173: timed out waiting for relay readiness`; status devolvió `Sites preview stopped`. No se inició un servidor alternativo.
- PHP/Laravel/MySQL: no instalados ni ejecutados en esta entrega. Esquema SQL propuesto sin aplicar; no se afirma que el backend esté listo.
- Revisión manual recomendada en Laragon: búsqueda sin acentos, filtros, perfiles, captura de vacío/0/5.9/6/10, rechazo de notas fuera de rango, PDF temporal, descarga CSV, móvil y navegación por teclado.
- Sin despliegue de la aplicación. Código preparado para el repositorio privado redaline-ctrl/isysa-capacitacion. Datos ficticios en la interfaz.

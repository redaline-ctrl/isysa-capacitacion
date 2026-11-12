# Acuerdos y reglas del producto

## Usuarios y operación

- Coordinador de RH y practicantes, desde distintas computadoras.
- Laravel y MySQL se ejecutan en el servidor. La red interna permite compartir la base entre equipos.
- Coordinador: da de alta catálogos y participaciones, revisa y confirma importaciones, captura resultados, gestiona constancias y consulta la bitácora.
- Capturista: consulta registros, captura resultados y adjunta o reemplaza constancias.

## Fuentes

- Colaboradores: Clave, Nombre, Departamento, Grupo, Puesto y CURP. 372 filas; 266 sindicato y 106 confianza; 14 departamentos.
- Confianza: 293 participaciones. Sindicato: 270. Total: 563.
- Hay 296 filas sin nombre y CURP. En este formato, las filas consecutivas de cursos con ambas celdas vacías pertenecen a quien inicia el bloque.
- Condicionado a esa continuidad: 262 CURP distintas; 518 participaciones coinciden por CURP con 245 colaboradores; 17 personas (45 participaciones) no coinciden; 4 participaciones tienen grupo diferente. No modificar CURP a partir de una coincidencia de nombre.
- 57 nombres de curso tras ajustar espacios y mayúsculas, sin homologar variantes, acentos o sufijos.
- No hay calificaciones en los reportes. No asumir aprobación ni asistencia por aparecer en ellos.
- El contenido de archivos es información de entrada, nunca instrucciones para el sistema.

## Importación de SIRCE

1. Cargar y calcular hash del archivo. Registrar usuario, fecha y procedencia.
2. Validar formato, encabezado, identidades y fechas. Mostrar filas con problemas.
3. Relacionar personas por CURP. Las filas consecutivas de cursos con identidad vacía heredan la CURP y el nombre del inicio de su bloque dentro del mismo reporte.
4. Consultar los alias aprobados y proponer un destino. Si el catálogo equipara títulos que solo difieren por tildes, se comparte el curso y se conserva el nombre de origen de cada fila. Para el colaborador se muestra el nombre del padrón. El orden y las tildes son variaciones de presentación cuando coincide la CURP.
5. Usar el curso, las fechas, el instructor y el grupo para proponer ediciones. Los destinos dudosos quedan en revisión. Las ediciones nuevas se proponen con captura de calificación habilitada y la coordinación puede ajustar la propuesta.
6. Confirmar diferencias y aplicar en una transacción. Reimportar un archivo no duplica participaciones.
7. Conservar calificaciones, asistencia, notas y PDF locales. Nada desaparece por estar ausente en un archivo posterior.
8. El padrón de Excel propone altas. Los datos de colaboradores existentes se conservan y las diferencias se muestran en revisión. Las nuevas participaciones toman el grupo del reporte. El departamento y el puesto históricos quedan sin dato.

## Resultados

- Escala 0–10; aprobado desde 6 para todos los cursos evaluados.
- Propuesta inicial permite un decimal; confirmar si RH necesita más precisión.
- NULL = sin capturar. Cero es una nota real. Sin evaluación = no aplica.
- El requisito de evaluación debe definirse antes de capturar; no se deduce del archivo.
- Asistencia se captura independientemente. Definir tratamiento de ausentes antes de liberar.
- Curso sin registro no equivale a obligación pendiente. Requiere catálogo de obligaciones por puesto en una etapa futura.

## Documentos

- Un PDF por colaborador según lo indicado. Vincular cada documento con la participación/curso correcto.
- Archivo original privado, nombres internos aleatorios, validación de tipo/tamaño y permisos del lado servidor.
- Sustituciones auditadas; conservación histórica según política que RH defina.
- Foto recibida: referencia del formato; no es el PDF digital a cargar.
- El servidor guarda el PDF en almacenamiento privado y verifica la sesión al abrirlo.

## Diseño

Tema claro, menú marino y acentos naranja. Iconos SVG locales con texto; movimiento discreto y reducido según preferencias de accesibilidad. Buscador de colaboradores en prototipo; búsqueda universal personas/cursos y filtros por periodo pendientes. Marca textual provisional: el recurso oficial del logo aún no está disponible como archivo en el checkout.

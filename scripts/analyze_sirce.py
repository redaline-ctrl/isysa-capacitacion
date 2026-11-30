"""Analiza archivos SIRCE sin modificar originales ni importar a producción."""
import argparse
import json
import re
import unicodedata
from pathlib import Path
import pandas as pd

FIELDS = ['CURP', 'Nombre_SIRCE', 'Curso', 'Inicio', 'Fin', 'Instructor']

def clean(value):
    return re.sub(r'\s+', ' ', str(value).strip()).upper() if pd.notna(value) else ''

def employee_rows(path):
    frame = pd.read_excel(path, dtype=str).fillna('')
    required = ['Clave', 'Nombre', 'Departamento', 'Grupo', 'Puesto', 'CURP']
    if not set(required).issubset(frame.columns):
        raise ValueError('La base de colaboradores no tiene las seis columnas esperadas.')
    return frame[required].map(clean)

def employees(path):
    frame = employee_rows(path)
    for col in ['Clave', 'CURP']:
        if frame[col].eq('').any() or frame[col].duplicated().any():
            raise ValueError(f'Hay {col} vacías o duplicadas. Revisar antes de cruzar.')
    return frame

def dates(values):
    spanish = pd.to_datetime(values, format='%d/%m/%Y', errors='coerce')
    iso = values.str.extract(r'^(\d{4}-\d{2}-\d{2})(?: 00:00:00)?$', expand=False)
    return spanish.fillna(pd.to_datetime(iso, format='%Y-%m-%d', errors='coerce'))

def training(path, group, carry_forward=False, review=False, sheet_name=0):
    raw = pd.read_excel(path, sheet_name=sheet_name, header=None, dtype=str)
    key = lambda v: ''.join(c for c in unicodedata.normalize('NFD', clean(v)) if not unicodedata.combining(c))
    candidates = [i for i in range(len(raw)) if any(key(v) == 'CURP' for v in raw.iloc[i])]
    if len(candidates) != 1:
        raise ValueError('No se encontró un encabezado SIRCE único. Revisar formato.')
    header = candidates[0]
    labels = ['CURP', 'NOMBRE DEL TRABAJADOR', 'NOMBRE DEL CURSO', 'FECHA DE INICIO', 'FECHA DE TERMINO', 'NOMBRE DEL AGENTE CAPACITADOR']
    headers = [key(v) for v in raw.iloc[header]]
    if any(headers.count(label) != 1 for label in labels):
        raise ValueError('Faltan encabezados o hay columnas repetidas en el reporte.')
    data = raw.iloc[header + 1:, [headers.index(label) for label in labels]].copy()
    data.columns = FIELDS
    source_course = data['Curso'].fillna('').astype(str)
    data['Fila_Excel'] = data.index + 1
    data = data.map(clean)
    relevant = data[FIELDS].ne('').any(axis=1) if review else data['Curso'].ne('')
    data = data[relevant].copy()
    blank = data.CURP.eq('') & data.Nombre_SIRCE.eq('')
    data['Identidad_continuada'] = blank
    if not review and (data.CURP.eq('') != data.Nombre_SIRCE.eq('')).any():
        raise ValueError('Hay filas con nombre o CURP incompletos de forma asimétrica.')
    if carry_forward:
        data[['CURP', 'Nombre_SIRCE']] = data[['CURP', 'Nombre_SIRCE']].replace('', pd.NA).ffill().fillna('')
    data['Archivo'] = Path(path).name
    data['Grupo_archivo'] = group
    start = dates(data.Inicio)
    end = dates(data.Fin)
    data['Inicio_invalida'] = start.isna()
    data['Fin_invalida'] = end.isna()
    data['Orden_fechas_invalido'] = end < start
    if review:
        data['Curso_original'] = source_course
        data['Inicio_ISO'] = start.dt.strftime('%Y-%m-%d').fillna('')
        data['Fin_ISO'] = end.dt.strftime('%Y-%m-%d').fillna('')
        grade_cols = [i for i, label in enumerate(headers) if label.startswith('APROVECHAMIENTO')]
        if len(grade_cols) > 1:
            raise ValueError('Hay varias columnas de aprovechamiento. Conserva una sola columna de resultados.')
        original = raw.iloc[:, grade_cols[0]].reindex(data.index).fillna('').astype(str).str.strip() if grade_cols else pd.Series('', index=data.index)
        numeric = pd.to_numeric(original, errors='coerce')
        data['Calificacion_original'] = original
        data['Calificacion_invalida'] = original.ne('') & (numeric.isna() | numeric.lt(0) | numeric.gt(100) | numeric.mod(1).ne(0))
        data['Calificacion'] = numeric.div(10).where(~data.Calificacion_invalida).map(lambda n: None if pd.isna(n) else float(n)).astype(object)
        data.loc[numeric.isna() | data.Calificacion_invalida, 'Calificacion'] = None
    return data

def analyze(base, confidence, union, carry_forward=False):
    e = employees(base)
    t = pd.concat([training(confidence, 'CONFIANZA', carry_forward), training(union, 'SINDICATO', carry_forward)], ignore_index=True)
    m = t.merge(e, on='CURP', how='left', validate='many_to_one', indicator=True)
    known = m._merge.eq('both')
    identified = m.CURP.ne('')
    m['Revision'] = ''
    reasons = [
        (~identified, 'Identidad pendiente'),
        (identified & ~known, 'CURP sin coincidencia'),
        (known & m.Grupo.ne(m.Grupo_archivo), 'Grupo diferente'),
        (m.Inicio_invalida | m.Fin_invalida | m.Orden_fechas_invalido, 'Fecha inválida'),
        (m.Instructor.eq(''), 'Sin instructor'),
    ]
    for mask, label in reasons:
        m.loc[mask, 'Revision'] += label + '; '
    key = ['CURP', 'Curso', 'Inicio', 'Fin']
    report = {
        'modo': 'ANALISIS; NO IMPORTA NI MODIFICA DATOS',
        'continuidad_identidad_simulada_sin_confirmacion_RH': carry_forward,
        'colaboradores': len(e), 'grupos': e.Grupo.value_counts().to_dict(),
        'departamentos': e.Departamento.nunique(),
        'participaciones': len(t), 'nombres_de_curso_sin_homologar': t.Curso.nunique(),
        'filas_con_identidad_continuada_o_pendiente': int(t.Identidad_continuada.sum()),
        'participaciones_con_coincidencia_CURP': int(known.sum()),
        'personas_con_coincidencia_CURP': m.loc[known, 'CURP'].nunique(),
        'personas_identificadas_sin_coincidencia': m.loc[identified & ~known, 'CURP'].nunique(),
        'participaciones_con_grupo_diferente': int((known & m.Grupo.ne(m.Grupo_archivo)).sum()),
        'duplicados_clave_provisional_identificados': int(t.loc[t.CURP.ne('')].duplicated(key).sum()),
        'advertencia': 'No valida legalmente las CURP. No homologa nombres de cursos. No deduce asistencia, aprobación ni calificaciones.'
    }
    return report, m.drop(columns=['_merge'])

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--colaboradores', required=True)
    p.add_argument('--confianza', required=True)
    p.add_argument('--sindicato', required=True)
    p.add_argument('--output', required=True, help='Directorio privado; nunca public/')
    p.add_argument('--simular-continuidad', action='store_true', help='Analiza la hipótesis de continuidad del trabajador anterior; no confirma identidades ni autoriza importación')
    a = p.parse_args()
    out = Path(a.output).resolve()
    if 'public' in [part.lower() for part in out.parts]:
        p.error('El reporte contiene datos personales. Elige un directorio fuera de public/.')
    report, rows = analyze(a.colaboradores, a.confianza, a.sindicato, a.simular_continuidad)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'resumen.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    # XLSX avoids formula execution when opening a CSV report with untrusted input.
    with pd.ExcelWriter(out / 'revision.xlsx', engine='xlsxwriter', engine_kwargs={'options': {'strings_to_formulas': False, 'strings_to_urls': False}}) as writer:
        rows.to_excel(writer, index=False, sheet_name='Revision')
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()

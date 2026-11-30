import importlib.util
import unittest
from datetime import datetime
from pathlib import Path
import tempfile
import pandas as pd
spec = importlib.util.spec_from_file_location('analysis', Path(__file__).resolve().parents[1] / 'scripts/analyze_sirce.py')
a = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)

class AnalysisTests(unittest.TestCase):
    def report(self, directory):
        rows = [[None] * 15 for _ in range(4)]
        for col, val in {1:'CURP',3:'Nombre del trabajador',7:'Nombre del curso',10:'Fecha de inicio',11:'Fecha de término',14:'Nombre del agente capacitador'}.items():
            rows[1][col] = val
        for r in [2,3]:
            rows[r][7]='CURSO'; rows[r][10]='12/02/2026'; rows[r][11]='12/02/2026'
        rows[2][1]='CURP-DEMO'; rows[2][3]='PERSONA DEMO'
        path = Path(directory) / 'report.xlsx'
        pd.DataFrame(rows).to_excel(path, header=False, index=False)
        return path

    def test_identity_not_inferred_without_confirmation(self):
        with tempfile.TemporaryDirectory() as d:
            frame = a.training(self.report(d), 'CONFIANZA')
            self.assertEqual(frame.iloc[1].CURP, '')
            self.assertTrue(frame.iloc[1].Identidad_continuada)

    def test_identity_continuity_is_explicit(self):
        with tempfile.TemporaryDirectory() as d:
            frame = a.training(self.report(d), 'CONFIANZA', True)
            self.assertEqual(frame.iloc[1].CURP, 'CURP-DEMO')
            self.assertEqual(frame.iloc[1].Fila_Excel, '4')

    def test_changed_headers_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            path = self.report(d)
            raw = pd.read_excel(path, header=None)
            raw.iat[1,7]='OTRA COLUMNA'
            raw.to_excel(path, header=False, index=False)
            with self.assertRaises(ValueError): a.training(path,'CONFIANZA')

    def test_web_review_keeps_incomplete_rows_and_reads_excel_dates(self):
        with tempfile.TemporaryDirectory() as d:
            path = self.report(d)
            raw = pd.read_excel(path, header=None, dtype=object)
            raw.iat[2, 7] = 'Curso original'
            raw.iat[2, 10] = datetime(2026, 2, 12)
            raw.iat[3, 3] = 'NOMBRE SIN CURP'
            raw.iat[3, 7] = None
            raw.to_excel(path, header=False, index=False)
            review = a.training(path, 'CONFIANZA', review=True)
            self.assertEqual(review.iloc[0].Inicio_ISO, '2026-02-12')
            self.assertEqual(review.iloc[0].Curso_original, 'Curso original')
            self.assertEqual(review.iloc[1].CURP, '')
            self.assertEqual(review.iloc[1].Curso, '')
            self.assertEqual(review.iloc[1].Nombre_SIRCE, 'NOMBRE SIN CURP')

    def test_flat_report_reads_first_sheet_and_preserves_empty_grades(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'flat.xlsx'
            headers = ['CURP', 'Nombre del trabajador', 'Nombre del curso', 'Fecha de inicio',
                       'Fecha de término', 'Nombre del agente capacitador', 'APROVECHAMIENTO BPM´S']
            rows = [['AAAA000101HDFBBB01', 'PERSONA DEMO', 'BPM', '12/02/2026', '12/02/2026', '', n]
                    for n in [100, 95, 10, 0, None, 101, 'texto', 95.5]]
            with pd.ExcelWriter(path) as writer:
                pd.DataFrame(rows, columns=headers).to_excel(writer, index=False, sheet_name='Principal')
                extra = ['AAAA000101HDFBBB01', 'PERSONA DEMO', 'OTRO CURSO', '13/02/2026', '13/02/2026', '', 50]
                pd.DataFrame(rows + [extra], columns=headers).to_excel(writer, index=False, sheet_name='Copia')
            review = a.training(path, 'CONFIANZA', review=True)
            self.assertEqual(len(review), 8)
            self.assertEqual(review.Calificacion.iloc[:4].tolist(), [10, 9.5, 1, 0])
            self.assertIsNone(review.Calificacion.iloc[4])
            self.assertEqual(review.Calificacion_invalida.tolist(), [False] * 5 + [True] * 3)
            self.assertTrue(review.Instructor.eq('').all())
            self.assertEqual(review.iloc[0].Fila_Excel, '2')
            selected = a.training(path, 'CONFIANZA', review=True, sheet_name='Copia')
            self.assertEqual(len(selected), 9)
            self.assertEqual(selected.iloc[-1].Calificacion, 5)

    def test_reordered_columns_are_read_by_header(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / 'reordered.xlsx'
            pd.DataFrame([['CURSO', 'PERSONA DEMO', '12/02/2026', 'CURP-DEMO', '', '12/02/2026']],
                         columns=['Nombre del curso', 'Nombre del trabajador', 'Fecha de término',
                                  'CURP', 'Nombre del agente capacitador', 'Fecha de inicio']).to_excel(path, index=False)
            row = a.training(path, 'CONFIANZA', review=True).iloc[0]
            self.assertEqual(row.Curso, 'CURSO')
            self.assertEqual(row.CURP, 'CURP-DEMO')
            self.assertEqual(row.Inicio_ISO, '2026-02-12')
            self.assertIsNone(row.Calificacion)

if __name__ == '__main__': unittest.main()

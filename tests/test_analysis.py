import importlib.util
import unittest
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

if __name__ == '__main__': unittest.main()

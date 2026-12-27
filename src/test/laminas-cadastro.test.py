"""Regression check for the support reader: legacy rating is ignored, Awards preserved."""
import sys
import tempfile
import unittest
from pathlib import Path
import openpyxl
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts' / 'comum'))
from motor_lamina import carregar

class CadastroLaminas(unittest.TestCase):
    def test_ignora_coluna_antiga_e_preserva_awards(self):
        wb = openpyxl.Workbook()
        hist = wb.active
        hist.title = 'hist'
        hist.cell(4, 1, 'sem histórico neste teste')
        support = wb.create_sheet('support')
        support['S3'] = '00.066.670/0001-00'
        support['AJ3'] = 'Sim'
        support['AK3'] = 'Não'
        support['BO3'] = 'classificação antiga inválida'
        support['BP3'] = 'Prêmio preservado'
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'support.xlsx'
            wb.save(path)
            _, _, cadastro = carregar(path)
        self.assertEqual(len(cadastro), 1)
        self.assertEqual(cadastro[0]['premios'], 'Prêmio preservado')
        self.assertTrue(cadastro[0]['tem_lamina'])
        self.assertNotIn('estrelas', cadastro[0])

if __name__ == '__main__':
    unittest.main()

"""Devuelve filas para la revisión web sin modificar los archivos."""

import argparse
import json
import sys
from zipfile import BadZipFile, ZipFile, is_zipfile

from openpyxl.utils.exceptions import InvalidFileException
from xlrd.biffh import XLRDError

from analyze_sirce import employee_rows, training


def checked(path, read):
    if is_zipfile(path):
        with ZipFile(path) as workbook:
            entries = workbook.infolist()
            if len(entries) > 2000 or sum(item.file_size for item in entries) > 80 * 1024 * 1024:
                raise ValueError('El libro contiene demasiados datos descomprimidos.')
    result = read()
    if len(result) > 4000:
        raise ValueError('Cada archivo admite hasta 4,000 filas.')
    if any(isinstance(value, str) and len(value) > 1024 for row in result.itertuples(index=False, name=None) for value in row):
        raise ValueError('Hay una celda con más de 1,024 caracteres en los campos de importación.')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('employees')
    parser.add_argument('confidence')
    parser.add_argument('union')
    args = parser.parse_args()
    try:
        base = checked(args.employees, lambda: employee_rows(args.employees)) if args.employees != '-' else None
        if base is not None:
            base['Fila_Excel'] = base.index + 2
        reports = [
            checked(path, lambda: training(path, group, review=True)).to_dict('records') if path != '-' else []
            for path, group in [(args.confidence, 'CONFIANZA'), (args.union, 'SINDICATO')]
        ]
    except (ValueError, OSError, BadZipFile, InvalidFileException, XLRDError) as error:
        print(str(error), file=sys.stderr)
        return 2
    print(json.dumps([base.to_dict('records') if base is not None else [], *reports], ensure_ascii=False, allow_nan=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())

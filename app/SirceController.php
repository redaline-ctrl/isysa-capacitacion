<?php

namespace App;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Exception\ExceptionInterface;
use Symfony\Component\Process\Process;

final class SirceController
{
    private const FILES = ['employees', 'confidence', 'union'];

    public function index()
    {
        return DB::table('import_batches')->whereIn('status', ['revision', 'confirmado'])
            ->orderByDesc('id')->limit(30)->get(['id', 'status', 'created_at', 'confirmed_at']);
    }

    public function upload(Request $request, SirceImport $import)
    {
        $rules = array_fill_keys(self::FILES, 'bail|nullable|file|max:10240|extensions:xls,xlsx');
        $files = $request->validate($rules);
        abort_unless(collect(self::FILES)->contains(fn ($field) => $request->hasFile($field)), 422, 'Selecciona al menos un Excel.');
        $sources = [];
        $paths = [];
        foreach (self::FILES as $field) {
            $file = $files[$field] ?? null;
            if (!$file) {
                $paths[] = '-';
                continue;
            }
            $paths[] = $file->getPathname();
            $sources[$field] = [
                'filename' => mb_substr($file->getClientOriginalName(), 0, 255),
                'sha256' => hash_file('sha256', $file->getPathname()),
            ];
        }

        $hash = hash('sha256', json_encode(array_map(fn ($source) => $source['sha256'], $sources), JSON_THROW_ON_ERROR));
        $existing = $this->findBatch($hash);
        if ($existing) {
            return response()->json(['id' => $existing->id]);
        }

        $process = new Process(
            [config('sirce.python'), '-B', '-X', 'utf8', base_path('scripts/prepare_sirce.py'), ...$paths],
            base_path(),
            array_filter(['PYTHONPATH' => config('sirce.python_path')]),
            timeout: 60,
        );
        try {
            $process->run();
        } catch (ExceptionInterface) {
            abort(503, 'No se pudo ejecutar el analizador. Verifica la configuración de Python en Laragon.');
        }
        if ($process->getExitCode() === 2) {
            abort(422, mb_substr(trim($process->getErrorOutput()), 0, 240) ?: 'Revisa el formato de los archivos.');
        }
        abort_unless($process->isSuccessful(), 503, 'No se pudo leer el Excel. Verifica las dependencias de Python y que el libro abra correctamente.');
        $parsed = json_decode($process->getOutput(), true, flags: JSON_THROW_ON_ERROR);

        $id = $import->locked(function () use ($request, $hash, $sources, $parsed, $import) {
            $existing = $this->findBatch($hash);
            if ($existing) {
                return $existing->id;
            }
            $userId = $request->user()->id;
            $id = DB::table('import_batches')->insertGetId([
                'filename' => reset($sources)['filename'], 'sha256' => $hash,
                'status' => 'revision', 'uploaded_by' => $userId,
            ]);
            $rows = [[
                'batch_id' => $id, 'excel_row' => 0, 'review_status' => 'ignorado',
                'raw_data' => json_encode(['sources' => $sources], JSON_THROW_ON_ERROR),
            ]];
            foreach (self::FILES as $index => $source) {
                foreach ($parsed[$index] as $row) {
                    $data = ['source' => $source, 'row' => (int) $row['Fila_Excel'], 'values' => $row];
                    if ($source !== 'employees') {
                        $data['session_key'] = $import->sessionKey($row);
                    }
                    $rows[] = [
                        'batch_id' => $id, 'excel_row' => count($rows), 'review_status' => 'pendiente',
                        'raw_data' => json_encode($data, JSON_THROW_ON_ERROR),
                    ];
                }
            }
            foreach (array_chunk($rows, 200) as $chunk) {
                DB::table('import_rows')->insert($chunk);
            }
            Audit::record($userId, 'sirce.cargado', 'import_batch', $id, null, ['sha256' => $hash]);
            return $id;
        });

        return response()->json(['id' => $id], 201);
    }

    public function show(int $batch, SirceImport $import)
    {
        return response()->json(DB::transaction(fn () => $import->review($batch)))
            ->header('Cache-Control', 'no-store');
    }

    public function recover(Request $request, int $batch, SirceImport $import)
    {
        return ['id' => $import->locked(fn () => $import->recover($batch, $request->user()->id))];
    }

    public function confirm(Request $request, int $batch, SirceImport $import)
    {
        $decisions = $request->validate([
            'revision' => 'required|string|size:64',
            'rows' => 'present|array|max:8000',
            'rows.*' => 'integer|min:1|distinct',
            'identities' => 'present|array|max:8000',
            'identities.*' => 'string|size:18',
            'sessions' => 'present|array|max:8000',
            'sessions.*' => 'required|array:edition_id,course_id,evaluation',
            'sessions.*.edition_id' => 'nullable|integer|min:1',
            'sessions.*.course_id' => 'nullable|integer|min:1',
            'sessions.*.evaluation' => 'nullable|boolean',
        ]);

        try {
            return $import->locked(fn () => $import->confirm($batch, $decisions, $request->user()->id));
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Un registro coincide con datos existentes. Revisa el lote y vincula el curso o corrige las claves del Excel.');
        }
    }

    private function findBatch(string $hash): ?object
    {
        return DB::table('import_batches')->where('sha256', $hash)
            ->whereIn('status', ['revision', 'confirmado'])->orderBy('id')->first(['id']);
    }
}

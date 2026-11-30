<?php

namespace App;

use Illuminate\Support\Facades\DB;
use Normalizer;

final class SirceImport
{
    private const CURP = '/\A[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9][0-9]\z/';

    public function locked(callable $operation): mixed
    {
        $lock = 'sirce:'.substr(hash('sha256', DB::connection()->getDatabaseName()), 0, 48);
        $result = DB::selectOne('SELECT GET_LOCK(?, 5) AS acquired', [$lock], false);
        abort_unless((int) $result->acquired === 1, 409, 'Hay otra importación en curso. Intenta de nuevo.');
        try {
            return DB::transaction($operation);
        } finally {
            DB::selectOne('SELECT RELEASE_LOCK(?)', [$lock], false);
        }
    }

    public function sessionKey(array $values): string
    {
        return hash('sha256', $this->json([
            $values['Curso'], $values['Inicio_ISO'], $values['Fin_ISO'], $values['Instructor'], $values['Grupo_archivo'],
        ]));
    }

    public function review(int $id): array
    {
        $batch = DB::table('import_batches')->where('id', $id)->first(['id', 'status', 'created_at', 'confirmed_at']);
        abort_unless($batch && in_array($batch->status, ['revision', 'confirmado'], true), 404);
        $rows = DB::table('import_rows')->where('batch_id', $id)->orderBy('excel_row')
            ->get(['id', 'raw_data', 'review_status']);
        $metadata = json_decode($rows->first()->raw_data, true, flags: JSON_THROW_ON_ERROR);
        $review = (array) $batch + ['sources' => $metadata['sources'], 'parent_batch' => $metadata['parent_batch'] ?? null];
        if ($batch->status === 'confirmado') {
            $excluded = $rows->skip(1)->whereIn('review_status', ['ignorado', 'conflicto'])->map(function ($row) {
                $source = json_decode($row->raw_data, true, flags: JSON_THROW_ON_ERROR);
                $values = $source['values'];
                return [
                    'source' => $source['source'], 'row' => $source['row'], 'curp' => $values['CURP'],
                    'label' => $values['Curso_original'] ?? $values['Nombre'],
                    'status' => $row->review_status,
                    'reason' => $source['exclusion_reason'] ?? null,
                ];
            })->values()->all();
            return $review + ['summary' => $metadata['summary'], 'excluded' => $excluded];
        }
        $stored = collect($this->sourceRows($rows->skip(1)));

        $employees = DB::table('employees')->orderBy('id')
            ->get(['id', 'curp', 'employee_key', 'name', 'department', 'staff_group', 'job_title', 'active']);
        $identities = [];
        foreach ($employees->where('active', true) as $employee) {
            $identities[strtoupper($employee->curp)] = ['name' => $employee->name, 'group' => $employee->staff_group];
        }
        $base = $this->reviewEmployees($stored->where('source', 'employees')->all(), $employees);
        foreach ($base as $employee) {
            if ($employee['state'] === 'new') {
                $values = $employee['values'];
                $identities[$values['CURP']] = ['name' => $values['Nombre'], 'group' => $this->group($values['Grupo'])];
            }
        }

        $courses = DB::table('courses')->orderBy('name')->orderBy('id')->get(['id', 'name']);
        $courseIds = $courses->mapWithKeys(fn ($course) => [$this->nameKey($course->name) => $course->id])->all();
        $aliases = DB::table('course_aliases')->get(['source_name', 'course_id'])
            ->mapWithKeys(fn ($alias) => [$this->nameKey($alias->source_name) => $alias->course_id])->all();
        $editions = DB::table('course_editions')->orderByDesc('start_date')->orderBy('id')
            ->get(['id', 'course_id', 'start_date', 'end_date', 'instructor', 'requires_evaluation']);
        $existing = DB::table('participations as p')->join('employees as e', 'e.id', '=', 'p.employee_id')
            ->where('e.active', true)->orderBy('p.edition_id')->orderBy('e.curp')->get(['p.edition_id', 'e.curp'])
            ->groupBy('edition_id')->map(fn ($rows) => $rows->pluck('curp')->map(fn ($curp) => strtoupper($curp))->all())->all();
        $trainingRows = $stored->where('source', '!=', 'employees')->all();
        $prior = $this->priorEditions(array_unique(array_column($trainingRows, 'session_key')));
        $sessions = [];
        $training = [];
        $seen = [];
        foreach ($trainingRows as $rowId => $row) {
            $values = $row['values'];
            $session = $row['session_key'];
            $continuation = $row['continuation'];
            $inherited = $continuation['curp'] ?? '';
            $curp = $values['CURP'] ?: (isset($identities[$inherited]) ? $inherited : '');
            $known = $identities[$curp] ?? null;
            $issues = $this->trainingIssues($values, $known);
            if (!empty($row['exclusion_reason'])) {
                $issues[] = $row['exclusion_reason'];
            }
            $usable = $issues === [];
            if ($usable && $curp === '') {
                $issues[] = 'Identidad pendiente';
            }
            if ($usable && $known && strtoupper($known['group']) !== $values['Grupo_archivo']) {
                $issues[] = 'Grupo distinto al padrón';
            }
            $reportedName = $values['Nombre_SIRCE'] ?: ($continuation['name'] ?? '');
            if ($usable && $known && $this->nameParts($known['name']) !== $this->nameParts($reportedName)) {
                $issues[] = 'Nombre distinto al padrón para esta CURP';
            }
            if ($usable && $known) {
                $duplicateKey = $session.':'.$curp;
                if (isset($seen[$duplicateKey])) {
                    $issues[] = 'Participación repetida en los archivos';
                }
                $seen[$duplicateKey] = true;
            }
            if ($values['Instructor'] === '') {
                $issues[] = 'Instructor sin dato';
            }
            if ($usable && !isset($sessions[$session])) {
                $sessions[$session] = [
                    'name' => $values['Curso'], 'start' => $values['Inicio_ISO'], 'end' => $values['Fin_ISO'],
                    'instructor' => $values['Instructor'], 'group' => $values['Grupo_archivo'],
                    'course_id' => $aliases[$values['Curso']] ?? $courseIds[$values['Curso']] ?? null,
                    'prior_edition' => $prior[$session] ?? null,
                ];
            }
            $training[] = $row + [
                'id' => $rowId, 'issues' => $issues, 'usable' => $usable,
                'effective_curp' => $curp,
                'selected' => $usable && $known && !array_diff($issues, ['Instructor sin dato']),
            ];
        }

        $review += [
            'employees' => $base, 'training' => $training, 'identities' => $identities,
            'sessions' => $this->proposeDestinations($sessions, $courses, $editions, $prior),
            'courses' => $courses->all(), 'editions' => $editions->all(), 'existing' => $existing,
        ];
        $review['revision'] = hash('sha256', $this->json($review));
        return $review;
    }

    private function proposeDestinations(array $sessions, $courses, $editions, array $prior): array
    {
        if (!$sessions) {
            return [];
        }
        $catalog = $courses->keyBy('name');
        $titles = array_values(array_unique([...$catalog->keys()->all(), ...array_column($sessions, 'name')]));
        $column = DB::selectOne("SELECT COLLATION_NAME AS name FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'name'");
        $collation = $column->name;
        if (!preg_match('/\Autf8mb4_[a-z0-9_]+\z/', $collation)) {
            throw new \RuntimeException('Intercalación inesperada en el catálogo de cursos.');
        }
        $weights = collect(DB::select("SELECT titles.name, HEX(WEIGHT_STRING(titles.name COLLATE $collation)) AS weight
            FROM JSON_TABLE(?, '$[*]' COLUMNS (name VARCHAR(255) CHARACTER SET utf8mb4 PATH '$')) AS titles",
            [$this->json($titles)]));
        $byTitle = $weights->keyBy('name');
        $spellings = $weights->groupBy('weight');
        $byCourse = $editions->groupBy('course_id');
        $groups = DB::table('import_rows as r')->join('participations as p', 'p.id', '=', 'r.participation_id')
            ->join('import_batches as b', 'b.id', '=', 'r.batch_id')->where('b.status', 'confirmado')
            ->select('p.edition_id')->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(r.raw_data, '$.values.Grupo_archivo')) AS source_group")
            ->distinct()->get()->groupBy('edition_id');
        $claims = [];
        foreach ($sessions as $key => &$session) {
            $session['catalog_name'] = $session['name'];
            $session['proposal'] = null;
            $session['review_reason'] = null;
            if ($session['prior_edition']) {
                $claims[$session['prior_edition']][] = $key;
                continue;
            }
            if (array_key_exists($key, $prior)) {
                $session['review_reason'] = 'El reporte se vinculó antes a varias ediciones.';
                continue;
            }
            if (!$session['course_id']) {
                $family = $spellings[$byTitle[$session['name']]->weight]->pluck('name');
                if ($family->map(fn ($title) => $this->accentKey($title))->uniqueStrict()->count() > 1) {
                    $session['review_reason'] = 'El catálogo considera equivalentes nombres de curso diferentes.';
                    $session['requires_catalog_choice'] = true;
                    continue;
                }
                $session['catalog_name'] = $family->first();
                $session['course_id'] = $catalog->get($session['catalog_name'])?->id;
            }

            $candidates = $byCourse->get($session['course_id'], collect());
            $matching = $candidates->filter(function ($edition) use ($session, $groups) {
                $importedGroups = $groups->get($edition->id, collect())->pluck('source_group')->filter();
                return $edition->start_date === $session['start'] && $edition->end_date === $session['end']
                    && $this->accentKey($edition->instructor ?? '') === $this->accentKey($session['instructor'])
                    && $importedGroups->every(fn ($group) => $group === $session['group']);
            });
            if ($candidates->isEmpty()) {
                $session['proposal'] = ['edition_id' => null, 'evaluation' => true];
                $signature = $this->json([
                    $session['course_id'] ?? $session['catalog_name'], $session['start'], $session['end'],
                    $this->accentKey($session['instructor']), $session['group'],
                ]);
                $claims[$signature][] = $key;
            } elseif ($matching->count() === 1) {
                $edition = $matching->first();
                $session['proposal'] = ['edition_id' => $edition->id, 'evaluation' => null];
                $claims[$edition->id][] = $key;
            } else {
                $session['review_reason'] = 'El curso tiene ediciones registradas. Revisa las fechas, el instructor y el grupo.';
            }
        }
        unset($session);
        foreach ($claims as $keys) {
            if (count($keys) < 2) {
                continue;
            }
            foreach ($keys as $key) {
                if (!$sessions[$key]['prior_edition']) {
                    $sessions[$key]['proposal'] = null;
                    $sessions[$key]['review_reason'] = 'Más de un bloque coincide con el mismo destino.';
                }
            }
        }
        return $sessions;
    }

    private function sourceRows(iterable $records): array
    {
        $rows = [];
        $previous = [];
        $anchors = [];
        foreach ($records as $record) {
            $row = json_decode($record->raw_data, true, flags: JSON_THROW_ON_ERROR);
            $source = $row['source'];
            if ($source !== 'employees' && !array_key_exists('continuation', $row)) {
                $values = $row['values'];
                if (($previous[$source] ?? 0) + 1 !== $row['row'] || $values['Curso'] === '') {
                    unset($anchors[$source]);
                }
                $row['continuation'] = null;
                if ($values['Identidad_continuada'] && $values['Curso'] !== '') {
                    $row['continuation'] = $anchors[$source] ?? null;
                } else {
                    unset($anchors[$source]);
                    if ($values['Curso'] !== '' && $values['Nombre_SIRCE'] !== '' && preg_match(self::CURP, $values['CURP'])) {
                        $anchors[$source] = ['curp' => $values['CURP'], 'name' => $values['Nombre_SIRCE'], 'row' => $row['row']];
                    }
                }
                $previous[$source] = $row['row'];
            }
            $rows[$record->id] = $row;
        }
        return $rows;
    }

    public function recover(int $batch, int $user): int
    {
        $original = DB::table('import_batches')->where('id', $batch)->where('status', 'confirmado')->first();
        abort_unless($original, 404);
        $hash = hash('sha256', 'sirce-recovery:'.$batch.':'.$original->sha256);
        $existing = DB::table('import_batches')->where('sha256', $hash)->value('id');
        if ($existing) {
            return $existing;
        }
        $records = DB::table('import_rows')->where('batch_id', $batch)->orderBy('excel_row')->get();
        $metadata = json_decode($records->first()->raw_data, true, flags: JSON_THROW_ON_ERROR);
        $sourceRows = $this->sourceRows($records->skip(1));
        $excluded = $records->skip(1)->filter(
            fn ($record) => $record->review_status === 'ignorado' && $sourceRows[$record->id]['source'] !== 'employees'
        );
        abort_if($excluded->isEmpty(), 422, 'Este lote no tiene cursos excluidos.');
        $id = DB::table('import_batches')->insertGetId([
            'filename' => $original->filename, 'sha256' => $hash, 'status' => 'revision', 'uploaded_by' => $user,
        ]);
        $rows = [[
            'batch_id' => $id, 'excel_row' => 0, 'review_status' => 'ignorado',
            'raw_data' => $this->json(['sources' => $metadata['sources'], 'parent_batch' => $batch]),
        ]];
        foreach ($excluded as $record) {
            $rows[] = [
                'batch_id' => $id, 'excel_row' => $record->excel_row, 'review_status' => 'pendiente',
                'raw_data' => $this->json($sourceRows[$record->id]),
            ];
        }
        foreach (array_chunk($rows, 200) as $chunk) {
            DB::table('import_rows')->insert($chunk);
        }
        Audit::record($user, 'sirce.recuperacion', 'import_batch', $id, null, ['parent_batch' => $batch]);
        return $id;
    }

    private function reviewEmployees(array $rows, $employees): array
    {
        $byCurp = $employees->keyBy(fn ($employee) => strtoupper($employee->curp));
        $byKey = $employees->keyBy(fn ($employee) => $this->nameKey($employee->employee_key));
        $values = array_column($rows, 'values');
        $curpCounts = array_count_values(array_column($values, 'CURP'));
        $keyCounts = array_count_values(array_column($values, 'Clave'));
        $review = [];
        foreach ($rows as $id => $row) {
            $value = $row['values'];
            $curp = $value['CURP'];
            $key = $value['Clave'];
            $person = $byCurp->get($curp);
            $byEmployeeKey = $byKey->get($key);
            $issues = [];
            if (!preg_match(self::CURP, $curp)) {
                $issues[] = 'CURP vacía o con formato inválido';
            }
            if ($curpCounts[$curp] > 1 || $keyCounts[$key] > 1) {
                $issues[] = 'Clave o CURP repetida en el padrón';
            }
            foreach (['Clave' => 40, 'Nombre' => 200, 'Departamento' => 160, 'Puesto' => 200] as $field => $max) {
                if ($value[$field] === '' || mb_strlen($value[$field]) > $max) {
                    $issues[] = $field.' vacío o demasiado largo';
                }
            }
            if (!in_array($value['Grupo'], ['CONFIANZA', 'SINDICATO'], true)) {
                $issues[] = 'Grupo inválido';
            }
            if (($byEmployeeKey && $byEmployeeKey->id !== $person?->id) || ($person && !$byEmployeeKey)) {
                $issues[] = 'La clave y la CURP discrepan con los registros actuales';
            }
            $state = $issues ? 'conflict' : ($person ? 'existing' : 'new');
            if ($person && (
                $this->nameParts($person->name) !== $this->nameParts($value['Nombre']) ||
                $this->nameKey($person->department) !== $value['Departamento'] ||
                $this->nameKey($person->staff_group) !== $value['Grupo'] ||
                $this->nameKey($person->job_title) !== $value['Puesto']
            )) {
                $issues[] = 'Datos distintos. Se conserva el padrón actual';
            }
            if ($person && !$person->active) {
                $issues[] = 'Colaborador inactivo';
            }
            $review[] = $row + ['id' => $id, 'state' => $state, 'issues' => $issues];
        }
        return $review;
    }

    private function trainingIssues(array $values, ?array $known): array
    {
        $issues = [];
        if ($values['Inicio_invalida'] || $values['Fin_invalida'] || $values['Orden_fechas_invalido']) {
            $issues[] = 'Fechas inválidas';
        }
        if ($values['Curso'] === '') {
            $issues[] = 'Curso vacío';
        }
        if ($values['Calificacion_invalida'] ?? false) {
            $issues[] = 'Aprovechamiento inválido: usa un entero de 0 a 100';
        }
        if (mb_strlen($values['Curso']) > 255 || mb_strlen($values['Instructor']) > 200) {
            $issues[] = 'Curso o instructor demasiado largo';
        }
        $curp = $values['CURP'];
        if (($curp === '') !== ($values['Nombre_SIRCE'] === '')) {
            $issues[] = 'Nombre o CURP incompletos';
        }
        if ($curp !== '' && !preg_match(self::CURP, $curp)) {
            $issues[] = 'CURP con formato inválido';
        } elseif ($curp !== '' && !$known) {
            $issues[] = 'CURP sin colaborador activo';
        }
        return $issues;
    }

    private function priorEditions(array $keys): array
    {
        $prior = [];
        foreach (array_chunk($keys, 500) as $chunk) {
            $matches = DB::table('import_rows as r')
                ->join('import_batches as b', 'b.id', '=', 'r.batch_id')
                ->join('participations as p', 'p.id', '=', 'r.participation_id')
                ->where('b.status', 'confirmado')->whereIn('r.raw_data->session_key', $chunk)
                ->select('p.edition_id')->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(r.raw_data, '$.session_key')) AS session_key")
                ->distinct()->get();
            foreach ($matches->groupBy('session_key') as $key => $rows) {
                $prior[$key] = $rows->count() === 1 ? $rows->first()->edition_id : null;
            }
        }
        return $prior;
    }

    public function confirm(int $batch, array $decisions, int $user): array
    {
        $review = $this->review($batch);
        if ($review['status'] === 'confirmado') {
            return $review['summary'];
        }
        abort_unless(hash_equals($review['revision'], $decisions['revision']), 409, 'Los datos cambiaron. Vuelve a abrir el lote y revisa las coincidencias.');
        $byId = array_column($review['training'], null, 'id');
        $chosen = [];
        foreach ($decisions['rows'] as $id) {
            $row = $byId[$id] ?? null;
            abort_unless($row && $row['usable'], 422, 'Hay filas seleccionadas que requieren corregir el Excel.');
            $sourceCurp = $row['values']['CURP'];
            $curp = $sourceCurp !== '' ? $sourceCurp : strtoupper($decisions['identities'][$id] ?? $row['effective_curp']);
            abort_unless(isset($review['identities'][$curp]), 422, "Selecciona una CURP válida para la fila {$row['row']}.");
            $chosen[$row['session_key']][$id] = $curp;
        }
        $summary = [
            'employees_created' => 0, 'courses_created' => 0, 'editions_created' => 0,
            'participations_created' => 0, 'participations_existing' => 0,
            'training_excluded' => count($byId) - count($decisions['rows']),
            'employee_conflicts' => 0,
        ];
        $employeeData = DB::table('employees')->where('active', true)->get()->keyBy('id');
        $employeeIds = $employeeData->values()
            ->mapWithKeys(fn ($row) => [strtoupper($row->curp) => $row->id])->all();
        foreach ($review['employees'] as $row) {
            $value = $row['values'];
            $status = match ($row['state']) {
                'new' => 'nuevo',
                'existing' => 'existente',
                default => 'conflicto',
            };
            if ($status === 'nuevo') {
                $employeeIds[$value['CURP']] = DB::table('employees')->insertGetId([
                    'curp' => $value['CURP'], 'employee_key' => $value['Clave'], 'name' => $value['Nombre'],
                    'department' => $value['Departamento'], 'staff_group' => $this->group($value['Grupo']),
                    'job_title' => $value['Puesto'],
                ]);
                $summary['employees_created']++;
                $employeeData[$employeeIds[$value['CURP']]] = DB::table('employees')->where('id', $employeeIds[$value['CURP']])->first();
            }
            $summary['employee_conflicts'] += (int) ($status === 'conflicto');
            DB::table('import_rows')->where('id', $row['id'])->update(['review_status' => $status]);
        }
        $courses = array_column($review['courses'], null, 'id');
        $editions = array_column($review['editions'], null, 'id');
        $createdCourses = [];
        foreach ($chosen as $key => $participants) {
            $session = $review['sessions'][$key];
            $choice = $decisions['sessions'][$key] ?? [];
            $editionId = $this->destination($session, $choice, $courses, $editions, $createdCourses, $summary);
            DB::table('course_editions')->where('id', $editionId)->lockForUpdate()->first();
            foreach ($participants as $id => $curp) {
                $row = $byId[$id];
                $pair = ['employee_id' => $employeeIds[$curp], 'edition_id' => $editionId];
                $prior = DB::table('participations')->where($pair)->lockForUpdate()->first();
                $existing = $prior?->id;
                $grade = $row['values']['Calificacion'] ?? null;
                if ($grade !== null) {
                    abort_unless(is_numeric($grade) && $grade >= 0 && $grade <= 10, 422, 'Calificación importada inválida.');
                    abort_unless(DB::table('course_editions')->where('id', $editionId)->value('requires_evaluation'), 422,
                        'La edición contiene calificaciones y debe tener evaluación.');
                    abort_if($prior && ($prior->grade === null || (float) $prior->grade !== (float) $grade), 409,
                        'La participación ya existe con otro resultado. Revisa la calificación antes de importar.');
                }
                $employee = $employeeData[$pair['employee_id']];
                $participation = $existing ?? DB::table('participations')->insertGetId(
                    $pair + ['group_at_training' => $employee->staff_group,
                        'department_at_training' => $employee->department ?: null,
                        'job_at_training' => $employee->job_title ?: null, 'grade' => $grade]
                );
                $summary[$existing ? 'participations_existing' : 'participations_created']++;
                unset($row['id'], $row['issues'], $row['usable'], $row['selected'], $row['effective_curp'], $row['continuation']);
                DB::table('import_rows')->where('id', $id)->update([
                    'review_status' => $existing ? 'existente' : 'nuevo',
                    'participation_id' => $participation,
                    'raw_data' => $this->json($row + ['resolved_curp' => $curp]),
                ]);
            }
        }
        DB::table('import_rows')->where('batch_id', $batch)->where('review_status', 'pendiente')
            ->update(['review_status' => 'ignorado']);
        DB::table('import_rows')->where('batch_id', $batch)->where('excel_row', 0)
            ->update(['raw_data' => $this->json([
                'sources' => $review['sources'], 'parent_batch' => $review['parent_batch'], 'summary' => $summary,
            ])]);
        DB::table('import_batches')->where('id', $batch)->update(['status' => 'confirmado', 'confirmed_at' => now()]);
        Audit::record($user, 'sirce.confirmado', 'import_batch', $batch, null, $summary);
        return $summary;
    }

    private function destination(array $session, array $choice, array $courses, array $editions, array &$created, array &$summary): int
    {
        if ($session['prior_edition']) {
            return $session['prior_edition'];
        }
        $editionId = $choice['edition_id'] ?? null;
        $courseId = $choice['course_id'] ?? null;
        if ($editionId) {
            abort_unless(isset($editions[$editionId]) && (int) $editions[$editionId]->course_id === (int) $courseId,
                422, 'La edición seleccionada debe pertenecer al curso elegido.');
            return $editionId;
        }
        abort_unless(isset($choice['evaluation']), 422, 'Selecciona la edición de destino o indica si la edición nueva se evalúa.');
        $evaluation = (bool) $choice['evaluation'];
        if ($courseId) {
            abort_unless(isset($courses[$courseId]), 422, 'El curso seleccionado no existe.');
        } else {
            abort_if($session['course_id'] || ($session['requires_catalog_choice'] ?? false), 422,
                'Selecciona un curso existente para este reporte.');
            $name = $session['catalog_name'];
            if (!isset($created[$name])) {
                $created[$name] = DB::table('courses')->insertGetId([
                    'name' => $name, 'requires_evaluation' => $evaluation,
                ]);
                $summary['courses_created']++;
            }
            $courseId = $created[$name];
        }
        $summary['editions_created']++;
        return DB::table('course_editions')->insertGetId([
            'course_id' => $courseId, 'start_date' => $session['start'], 'end_date' => $session['end'],
            'instructor' => $session['instructor'] ?: null, 'requires_evaluation' => $evaluation,
        ]);
    }

    private function group(string $value): string
    {
        return ucfirst(strtolower($value));
    }

    private function nameKey(string $value): string
    {
        return mb_strtoupper(preg_replace('/\s+/u', ' ', trim($value)));
    }

    private function nameParts(string $name): array
    {
        $parts = explode(' ', $this->accentKey($name));
        sort($parts, SORT_STRING);
        return $parts;
    }

    private function accentKey(string $value): string
    {
        $decomposed = Normalizer::normalize($this->nameKey($value), Normalizer::FORM_D);
        return Normalizer::normalize(str_replace(["\u{0301}", "\u{0308}"], '', $decomposed));
    }

    private function json(array $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
}

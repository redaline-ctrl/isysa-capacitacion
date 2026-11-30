<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

final class TrainingController
{
    public function index()
    {
        // One MySQL snapshot keeps editions, participations and files consistent.
        return DB::transaction(function () {
            return [
                'people' => DB::table('employees')->orderBy('name')
                    ->get()->map(fn ($p) => [
                        'id' => $p->id, 'key' => $p->employee_key, 'name' => $p->name, 'dept' => $p->department,
                        'group' => $p->staff_group, 'role' => $p->job_title, 'curp' => $p->curp, 'active' => (bool) $p->active,
                        'revision' => CatalogController::revision($p, CatalogController::EMPLOYEE_FIELDS),
                    ]),
                'catalog' => DB::table('courses')->orderBy('name')->get(['id', 'name']),
                'courses' => DB::table('course_editions as e')->join('courses as c', 'c.id', '=', 'e.course_id')
                    ->orderByDesc('e.start_date')->orderBy('e.id')
                    ->get(['e.*', 'c.name'])->map(fn ($e) => [
                        'id' => $e->id, 'name' => $e->name, 'date' => $e->start_date, 'end' => $e->end_date,
                        'eval' => $e->requires_evaluation, 'instructor' => $e->instructor, 'hours' => $e->duration_hours,
                        'revision' => CatalogController::revision($e, CatalogController::EDITION_FIELDS),
                    ]),
                'records' => DB::table('participations as p')
                    ->leftJoin('certificates as f', function ($join) {
                        $join->on('f.participation_id', '=', 'p.id')->whereNull('f.superseded_at');
                    })->get([
                        'p.id', 'p.employee_id as p', 'p.edition_id as c', 'p.grade as g', 'p.attendance',
                        'p.department_at_training as dept', 'p.group_at_training as group',
                        'f.id as certificate_id', 'f.original_filename as certificate_name',
                    ]),
            ];
        });
    }

    public function results(Request $request, int $edition)
    {
        $attendance = 'required|in:sin_capturar,asistio,no_asistio';
        $grade = 'present|nullable|numeric|between:0,10|decimal:0,1';
        $results = $request->validate([
            'results' => 'required|array|max:1000',
            'results.*' => 'required|array:id,grade,attendance,previous_grade,previous_attendance',
            'results.*.id' => 'required|integer|min:1|distinct',
            'results.*.grade' => $grade,
            'results.*.previous_grade' => $grade,
            'results.*.attendance' => $attendance,
            'results.*.previous_attendance' => $attendance,
        ])['results'];

        DB::transaction(function () use ($request, $edition, $results) {
            $course = DB::table('course_editions')->where('id', $edition)->lockForUpdate()->first();
            abort_unless($course, 404);
            $rows = DB::table('participations')->where('edition_id', $edition)
                ->whereIn('id', array_column($results, 'id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            abort_unless($rows->count() === count($results), 422, 'Hay participantes que no corresponden a esta edición.');

            foreach ($results as $result) {
                $row = $rows[$result['id']];
                abort_if(!$course->requires_evaluation && $result['grade'] !== null, 422, 'Esta edición no requiere calificación.');
                $before = ['grade' => self::grade($row->grade), 'attendance' => $row->attendance];
                $after = ['grade' => self::grade($result['grade']), 'attendance' => $result['attendance']];
                if ($before === $after) {
                    continue;
                }
                abort_unless(
                    $before === ['grade' => self::grade($result['previous_grade']), 'attendance' => $result['previous_attendance']],
                    409,
                    'Otra persona actualizó estos resultados. Revisa los valores actuales y vuelve a capturar tus cambios.'
                );
                $userId = $request->user()->id;
                DB::table('participations')->where('id', $row->id)->update($after + ['updated_by' => $userId]);
                Audit::record($userId, 'resultado.actualizado', 'participation', $row->id, $before, $after);
            }
        }, 3);

        return response()->noContent();
    }

    private static function grade(mixed $grade): ?float
    {
        return $grade === null ? null : (float) $grade;
    }

    public function upload(Request $request, int $participation)
    {
        $file = $request->validate(['pdf' => 'required|file|mimetypes:application/pdf|max:15360'])['pdf'];
        abort_unless(file_get_contents($file->getPathname(), false, null, 0, 5) === '%PDF-', 422, 'Selecciona un PDF válido.');
        $filename = mb_substr($file->getClientOriginalName(), 0, 255);
        $hash = hash_file('sha256', $file->getPathname());
        $size = $file->getSize();
        $userId = $request->user()->id;
        $storedPath = null;

        try {
            DB::transaction(function () use ($participation, $file, $filename, $hash, $size, $userId, &$storedPath) {
                $row = DB::table('participations')->where('id', $participation)->lockForUpdate()->first();
                abort_unless($row, 404);
                $active = DB::table('certificates')->where('participation_id', $participation)->whereNull('superseded_at');
                $prior = $active->first();
                if ($prior && hash_equals($prior->sha256, $hash)) {
                    return;
                }

                $key = bin2hex(random_bytes(24)).'.pdf';
                $directory = storage_path('private/certificates');
                File::ensureDirectoryExists($directory);
                $storedPath = $file->move($directory, $key)->getPathname();
                $active->update(['superseded_at' => now()]);
                $id = DB::table('certificates')->insertGetId([
                    'participation_id' => $participation, 'private_path' => $key, 'original_filename' => $filename,
                    'sha256' => $hash, 'byte_size' => $size, 'uploaded_by' => $userId,
                ]);
                Audit::record($userId, 'constancia.guardada', 'participation', $participation,
                    $prior ? ['certificate_id' => $prior->id] : null, ['certificate_id' => $id]);
            });
        } catch (\Throwable $error) {
            if ($storedPath !== null) {
                File::delete($storedPath);
            }
            throw $error;
        }

        return response()->noContent();
    }

    public function download(Request $request, int $certificate)
    {
        $row = DB::table('certificates')->where('id', $certificate)->first();
        abort_unless($row && (!$row->superseded_at || $request->user()->role === 'coordinador'), 404);
        abort_unless(preg_match('/\A[a-f0-9]{48}\.pdf\z/', $row->private_path), 404);
        $path = storage_path('private/certificates/'.$row->private_path);
        abort_unless(is_file($path), 404);

        return response()->file($path, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="constancia.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'SAMEORIGIN',
        ]);
    }
}

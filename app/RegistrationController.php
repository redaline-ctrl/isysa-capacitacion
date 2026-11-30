<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\UniqueConstraintViolationException;

final class RegistrationController
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'edition_id' => 'nullable|integer|exists:course_editions,id',
            'course_id' => 'nullable|integer|exists:courses,id',
            'name' => 'nullable|string|max:255',
            'start_date' => 'required_without:edition_id|date_format:Y-m-d',
            'end_date' => 'required_without:edition_id|date_format:Y-m-d|after_or_equal:start_date',
            'instructor' => 'nullable|string|max:200',
            'duration_hours' => 'nullable|numeric|gt:0|max:99999.99|decimal:0,2',
            'requires_evaluation' => 'required_without:edition_id|boolean',
            'participants' => 'required|array|min:1|max:1000',
            'participants.*' => 'required|array:employee_id,attendance,grade',
            'participants.*.employee_id' => 'required|integer|distinct|exists:employees,id',
            'participants.*.attendance' => 'required|in:sin_capturar,asistio,no_asistio',
            'participants.*.grade' => 'present|nullable|numeric|between:0,10|decimal:0,1',
        ]);
        try {
            $id = DB::transaction(function () use ($data, $request) {
                $actor = $request->user()->id;
                if (!empty($data['edition_id'])) {
                    $edition = DB::table('course_editions')->where('id', $data['edition_id'])->lockForUpdate()->first();
                    abort_unless($edition, 422, 'La capacitación ya no está disponible.');
                    $id = $edition->id;
                    $evaluated = (bool) $edition->requires_evaluation;
                } else {
                    $courseId = $data['course_id'] ?? null;
                    if (!$courseId) {
                        $name = trim($data['name'] ?? '');
                        abort_if($name === '', 422, 'Selecciona un curso o escribe el nombre del nuevo curso.');
                        abort_if(DB::table('courses')->where('name', $name)->exists(), 422, 'Ese curso ya existe. Selecciónalo de la lista.');
                        $courseId = DB::table('courses')->insertGetId(['name' => $name, 'requires_evaluation' => $data['requires_evaluation']]);
                        Audit::record($actor, 'registro.creado', 'courses', $courseId, null, ['name' => $name]);
                    }
                    DB::table('courses')->where('id', $courseId)->lockForUpdate()->first();
                    abort_if(DB::table('course_editions')->where('course_id', $courseId)
                        ->where('start_date', $data['start_date'])->where('end_date', $data['end_date'])
                        ->whereRaw('COALESCE(instructor, ?) = ?', ['', $data['instructor'] ?? ''])->exists(), 409,
                        'Ya existe esa capacitación con las mismas fechas e instructor. Ábrela para agregar participantes.');
                    $fields = array_intersect_key($data, array_flip(CatalogController::EDITION_FIELDS));
                    $id = DB::table('course_editions')->insertGetId($fields + ['course_id' => $courseId]);
                    $evaluated = (bool) $data['requires_evaluation'];
                    Audit::record($actor, 'registro.creado', 'course_editions', $id, null, $fields);
                }
                $ids = array_column($data['participants'], 'employee_id');
                $employees = DB::table('employees')->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
                abort_if(DB::table('participations')->where('edition_id', $id)->whereIn('employee_id', $ids)->exists(), 409,
                    'Una persona seleccionada ya está registrada. Abre de nuevo la capacitación para actualizar la lista.');
                foreach ($data['participants'] as $person) {
                    $employee = $employees[$person['employee_id']] ?? null;
                    abort_unless($employee?->active, 422, 'Todos los participantes deben estar activos.');
                    abort_if(!$evaluated && $person['grade'] !== null, 422, 'Esta capacitación es sin calificación.');
                    $row = ['employee_id' => $employee->id, 'edition_id' => $id, 'attendance' => $person['attendance'],
                        'grade' => $person['grade'], 'updated_by' => $actor, 'department_at_training' => $employee->department,
                        'group_at_training' => $employee->staff_group, 'job_at_training' => $employee->job_title];
                    $participation = DB::table('participations')->insertGetId($row);
                    Audit::record($actor, 'registro.creado', 'participations', $participation, null, $row);
                }
                return $id;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Ya existe un registro con esos datos. Revisa la capacitación antes de volver a guardar.');
        }
        return response()->json(['id' => $id], 201);
    }
}

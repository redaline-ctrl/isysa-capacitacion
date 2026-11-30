<?php

namespace App;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class CatalogController
{
    public const EMPLOYEE_FIELDS = ['employee_key', 'name', 'department', 'staff_group', 'job_title', 'curp', 'active'];
    public const EDITION_FIELDS = ['start_date', 'end_date', 'instructor', 'duration_hours', 'requires_evaluation'];

    public static function revision(object $row, array $fields): string
    {
        return hash('sha256', json_encode(array_map(fn ($field) => $row->$field, $fields), JSON_THROW_ON_ERROR));
    }

    public function update(Request $request, string $catalog, int $id)
    {
        $request->validate(['revision' => 'required|string|size:64']);
        $employee = $catalog === 'employees';
        if ($employee) {
            $request->merge(['curp' => strtoupper(trim($request->string('curp')->toString()))]);
        }
        $data = $request->validate($employee ? [
            'employee_key' => ['required', 'string', 'max:40', Rule::unique('employees')->ignore($id)],
            'name' => 'required|string|max:200',
            'department' => 'present|nullable|string|max:160',
            'staff_group' => 'required|in:Confianza,Sindicato',
            'job_title' => 'present|nullable|string|max:200',
            'curp' => ['required', 'regex:/\A[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9][0-9]\z/', Rule::unique('employees')->ignore($id)],
            'active' => 'required|boolean',
        ] : [
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
            'instructor' => 'present|nullable|string|max:200',
            'duration_hours' => 'present|nullable|numeric|gt:0|max:99999.99|decimal:0,2',
            'requires_evaluation' => 'required|boolean',
        ]);
        if ($employee) {
            $data['department'] ??= '';
            $data['job_title'] ??= '';
        }
        $table = $employee ? 'employees' : 'course_editions';
        $fields = $employee ? self::EMPLOYEE_FIELDS : self::EDITION_FIELDS;
        try {
            DB::transaction(function () use ($request, $data, $table, $id, $fields, $employee) {
                $before = DB::table($table)->where('id', $id)->lockForUpdate()->first();
                abort_unless($before, 404);
                abort_unless(hash_equals(self::revision($before, $fields), $request->input('revision')), 409,
                    'El registro cambió mientras lo editabas. Vuelve a abrirlo antes de guardar.');
                if (!$employee && !$data['requires_evaluation']) {
                    abort_if(DB::table('participations')->where('edition_id', $id)->whereNotNull('grade')->exists(), 422,
                        'La edición tiene calificaciones; no se puede quitar la evaluación.');
                }
                DB::table($table)->where('id', $id)->update($data);
                Audit::record($request->user()->id, 'registro.editado', $table, $id,
                    array_intersect_key((array) $before, array_flip($fields)), $data);
            }, 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'La clave o CURP ya pertenece a otro colaborador.');
        }
        return response()->noContent();
    }

    public function store(Request $request, string $catalog)
    {
        if ($catalog === 'employees') {
            $request->merge(['curp' => strtoupper($request->string('curp')->trim()->toString())]);
        }
        $data = $request->validate(match ($catalog) {
            'employees' => [
                'employee_key' => 'required|string|max:40|unique:employees',
                'name' => 'required|string|max:200',
                'department' => 'required|string|max:160',
                'staff_group' => 'required|in:Confianza,Sindicato',
                'job_title' => 'required|string|max:200',
                'curp' => 'required|string|regex:/\A[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9][0-9]\z/|unique:employees',
            ],
            'courses' => ['name' => 'required|string|max:255|unique:courses', 'requires_evaluation' => 'required|boolean'],
            'editions' => [
                'course_id' => 'required|integer|exists:courses,id',
                'start_date' => 'required|date_format:Y-m-d',
                'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
                'instructor' => 'nullable|string|max:200',
                'duration_hours' => 'nullable|numeric|gt:0|max:99999.99|decimal:0,2',
                'requires_evaluation' => 'required|boolean',
            ],
            'participations' => [
                'employee_id' => 'required|integer|exists:employees,id',
                'edition_id' => 'required|integer|exists:course_editions,id',
            ],
        });
        $table = $catalog === 'editions' ? 'course_editions' : $catalog;

        try {
            $id = DB::transaction(function () use ($request, $catalog, $table, $data) {
                if ($catalog === 'participations') {
                    $employee = DB::table('employees')->where('id', $data['employee_id'])->lockForUpdate()->first();
                    abort_unless($employee?->active, 422, 'El colaborador debe estar activo.');
                    $data += [
                        'department_at_training' => $employee->department,
                        'group_at_training' => $employee->staff_group,
                        'job_at_training' => $employee->job_title,
                    ];
                }
                $id = DB::table($table)->insertGetId($data);
                Audit::record($request->user()->id, 'registro.creado', $table, $id,
                    null, $catalog === 'participations' ? $data : []);
                return $id;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Ya existe un registro con esos datos.');
        }

        return response()->json(['id' => $id], 201);
    }

    public function audit()
    {
        return DB::table('audit_events as e')->join('users as u', 'u.id', '=', 'e.user_id')
            ->orderByDesc('e.id')->paginate(50, [
                'e.id', 'u.name as user', 'e.action', 'e.entity_type', 'e.entity_id',
                'e.previous_data', 'e.new_data', 'e.created_at',
            ]);
    }
}

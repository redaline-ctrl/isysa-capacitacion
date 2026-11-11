<?php

namespace App;

use Illuminate\Support\Facades\DB;

final class Audit
{
    public static function record(int $userId, string $action, string $entity, int $id, ?array $before, array $after): void
    {
        DB::table('audit_events')->insert([
            'user_id' => $userId,
            'action' => $action,
            'entity_type' => $entity,
            'entity_id' => $id,
            'previous_data' => $before === null ? null : json_encode($before, JSON_THROW_ON_ERROR),
            'new_data' => json_encode($after, JSON_THROW_ON_ERROR),
        ]);
    }
}

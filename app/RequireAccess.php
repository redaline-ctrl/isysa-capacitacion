<?php

namespace App;

use Closure;
use Illuminate\Http\Request;

final class RequireAccess
{
    public function handle(Request $request, Closure $next, ?string $role = null)
    {
        $user = $request->user();
        abort_unless($user?->active, 401, 'Inicia sesión para continuar.');
        abort_if($role !== null && $user->role !== $role, 403, 'Tu cuenta no tiene acceso a esta operación.');
        return $next($request);
    }
}

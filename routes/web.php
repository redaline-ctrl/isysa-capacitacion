<?php

use App\CatalogController;
use App\RequireAccess;
use App\SirceController;
use App\TrainingController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->view('app')->header('Cache-Control', 'no-store'))->name('login');

Route::prefix('api')->group(function () {
    Route::get('session', function (Request $request) {
        $user = $request->user();
        return ['csrf' => csrf_token(), 'user' => $user?->active ? $user->only('name', 'role') : null];
    })->block(10, 10);

    Route::post('login', function (Request $request) {
        $credentials = $request->validate([
            'email' => 'required|email:rfc|max:190',
            'password' => 'required|string|max:72',
        ]);
        abort_unless(strlen($credentials['password']) <= 72, 422, 'Credenciales inválidas.');
        $credentials['email'] = strtolower($credentials['email']);
        abort_unless(Auth::attempt($credentials + ['active' => true]), 422, 'Credenciales inválidas.');
        $request->session()->regenerate();
        return ['csrf' => csrf_token(), 'user' => $request->user()->only('name', 'role')];
    })->middleware('throttle:8,1')->block(10, 10);

    Route::middleware(RequireAccess::class)->group(function () {
        Route::post('logout', function (Request $request) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            return ['csrf' => csrf_token(), 'user' => null];
        })->block(10, 10);

        Route::get('training', [TrainingController::class, 'index'])->block(15, 15);
        Route::put('editions/{edition}/results', [TrainingController::class, 'results'])->whereNumber('edition')->block(15, 15);
        Route::post('participations/{participation}/certificate', [TrainingController::class, 'upload'])->whereNumber('participation')->block(30, 30);
        Route::get('certificates/{certificate}', [TrainingController::class, 'download'])->whereNumber('certificate')->block(15, 15);

        Route::middleware(RequireAccess::class.':coordinador')->group(function () {
            Route::post('trainings', [\App\RegistrationController::class, 'store'])->block(20, 15);
            Route::put('catalog/{catalog}/{id}', [CatalogController::class, 'update'])
                ->whereIn('catalog', ['employees', 'editions'])->whereNumber('id')->block(15, 15);
            Route::post('catalog/{catalog}', [CatalogController::class, 'store'])
                ->whereIn('catalog', ['employees', 'courses', 'editions', 'participations'])->block(15, 15);
            Route::get('audit', [CatalogController::class, 'audit'])->block(15, 15);
            Route::get('imports', [SirceController::class, 'index'])->block(15, 15);
            Route::post('imports', [SirceController::class, 'upload'])->block(120, 15);
            Route::get('imports/{batch}', [SirceController::class, 'show'])->whereNumber('batch')->block(30, 15);
            Route::post('imports/{batch}/recover', [SirceController::class, 'recover'])->whereNumber('batch')->block(30, 15);
            Route::post('imports/{batch}/confirm', [SirceController::class, 'confirm'])->whereNumber('batch')->block(120, 15);
        });
    });
});

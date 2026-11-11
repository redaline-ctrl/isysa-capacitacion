<?php

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\File;

Artisan::command('isysa:prepare', function () {
    foreach (['framework/sessions', 'framework/cache/data', 'framework/views', 'logs', 'private/certificates'] as $path) {
        File::ensureDirectoryExists(storage_path($path));
    }
    $this->info('Directorios de trabajo preparados.');
})->purpose('Prepara los directorios de trabajo después de instalar dependencias');

Artisan::command('isysa:user {email} {role=coordinador}', function () {
    $email = strtolower($this->argument('email'));
    $role = $this->argument('role');
    $name = $this->ask('Nombre de la cuenta');
    $password = $this->secret('Contraseña (12 caracteres como mínimo)');
    $confirmation = $this->secret('Repite la contraseña');
    $input = Validator::make(compact('email', 'role', 'name', 'password'), [
        'email' => 'required|email:rfc|max:190|unique:users,email',
        'role' => 'required|in:coordinador,capturista',
        'name' => 'required|string|max:160',
        'password' => 'required|string|min:12|max:72',
    ]);
    if ($input->fails() || $password !== $confirmation || strlen($password ?? '') > 72) {
        $this->error('Revisa el nombre, correo, rol y contraseña. La cuenta debe ser nueva.');
        return 1;
    }
    DB::table('users')->insert(['email' => $email, 'name' => $name, 'role' => $role, 'password_hash' => Hash::make($password)]);
    $this->info('Cuenta creada.');
    return 0;
})->purpose('Crea una cuenta local con contraseña oculta');

<?php

namespace App;

use Illuminate\Foundation\Auth\User as Authenticatable;

final class User extends Authenticatable
{
    public const UPDATED_AT = null;
    protected $authPasswordName = 'password_hash';
    protected $hidden = ['password_hash'];
    protected $casts = ['active' => 'boolean'];
}

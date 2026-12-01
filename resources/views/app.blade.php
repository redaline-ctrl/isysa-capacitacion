<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="theme-color" content="#040b1c">
    <title>ISYSA NÉBULA · Capacitación y desarrollo</title>
    <link rel="preload" as="image" href="{{ asset('assets/images/salinas-cristalizadores.png') }}">
    <link rel="stylesheet" href="{{ asset('assets/app.css') }}?v={{ filemtime(public_path('assets/app.css')) }}">
    <script src="{{ asset('assets/imports.js') }}?v={{ filemtime(public_path('assets/imports.js')) }}" defer></script>
    <script src="{{ asset('assets/matrix.js') }}?v={{ filemtime(public_path('assets/matrix.js')) }}" defer></script>
    <script src="{{ asset('assets/coverage.js') }}?v={{ filemtime(public_path('assets/coverage.js')) }}" defer></script>
    <script src="{{ asset('assets/registration.js') }}?v={{ filemtime(public_path('assets/registration.js')) }}" defer></script>
    <script src="{{ asset('assets/search.js') }}?v={{ filemtime(public_path('assets/search.js')) }}" defer></script>
    <script src="{{ asset('assets/audit-model.js') }}?v={{ filemtime(public_path('assets/audit-model.js')) }}" defer></script>
    <script src="{{ asset('assets/audit.js') }}?v={{ filemtime(public_path('assets/audit.js')) }}" defer></script>
    <script src="{{ asset('assets/app.js') }}?v={{ filemtime(public_path('assets/app.js')) }}" defer></script>
</head>
<body data-api="{{ url('/api') }}">
    <div id="login-screen" class="login-screen">
        <div class="nebula-scene" aria-hidden="true"></div>
        <div class="nebula-haze" aria-hidden="true"></div>
        <div class="nebula-particles" aria-hidden="true"></div>
        <div class="salt-crystals" id="login-crystals" aria-hidden="true"></div>
        <header class="login-header">
            <a class="brand" href="{{ url('/') }}" aria-label="ISYSA Nébula, inicio">
                <img src="{{ asset('assets/images/isysa-white.png') }}" alt="ISYSA" width="120" height="48">
                <span>NÉBULA<small>CAPACITACIÓN Y DESARROLLO</small></span>
            </a>
            <span class="login-access">Acceso al equipo ISYSA</span>
        </header>
        <div class="login-layout">
            <section class="login-intro" aria-label="Bienvenida">
                <p class="eyebrow">GESTIÓN DE RECURSOS HUMANOS</p>
                <h1>Gestión de<br><em>capacitación ISYSA</em></h1>
                <p>Consulta la matriz, registra capacitaciones<br>y da seguimiento a los resultados de tu equipo.</p>
            </section>
            <form id="login" class="login-card" method="post" aria-label="Iniciar sesión">
                @csrf
                <span class="login-orbit" aria-hidden="true">✧</span>
                <h2>Bienvenido a Nébula</h2>
                <p>Accede a la matriz de capacitación.</p>
                <label for="login-email">Correo electrónico</label>
                <input class="field" id="login-email" type="email" name="email" autocomplete="username" placeholder="tu.correo@isysa.com.mx" required>
                <label for="login-password">Contraseña</label>
                <div class="password-field">
                    <input class="field" id="login-password" type="password" name="password" autocomplete="current-password" required>
                    <button id="password-toggle" class="password-toggle" type="button" aria-label="Mostrar contraseña" aria-pressed="false"></button>
                </div>
                <button class="btn primary" id="login-submit" type="submit" disabled><span>Entrar</span><span aria-hidden="true">→</span></button>
                <p id="login-status" role="status" aria-live="polite">Conectando con el servidor…</p>
            </form>
        </div>
        <footer class="login-footer"><span>ISYSA · Gestión y seguimiento de capacitación.</span><span>Sistema realizado por Jacqueline Reda</span></footer>
    </div>
    <div id="application" hidden>
        <aside id="sidebar">
            <a class="brand" href="#inicio" aria-label="ISYSA Nébula, inicio">
                <img src="{{ asset('assets/images/isysa-white.png') }}" alt="ISYSA" width="105" height="42">
                <span>NÉBULA<small>CAPACITACIÓN</small></span>
            </a>
            <div class="nav-label">ESPACIO DE RECURSOS HUMANOS</div>
            <nav aria-label="Navegación principal"></nav>
        </aside>
        <button type="button" id="menu-scrim" class="menu-scrim" aria-label="Cerrar menú" hidden></button>
        <div class="workspace">
            <header class="app-header">
                <button id="menu" class="icon-button" aria-label="Mostrar menú" aria-controls="sidebar" aria-expanded="false">☰</button>
                <span class="breadcrumb">Nébula <span>/</span> <b id="crumb">Inicio</b></span>
                <label class="search"><span class="search-icon" aria-hidden="true"></span><input id="global-search" placeholder="Buscar colaborador o clave…" aria-label="Buscar colaborador o clave"></label>
                <span id="account" class="avatar"></span>
                <button id="logout" class="btn" type="button">Salir</button>
            </header>
            <main id="main"></main>
            <footer><span>ISYSA · NÉBULA</span><span>Capacitación y desarrollo</span></footer>
        </div>
    </div>
    <dialog id="detail">
        <button class="close icon-button" aria-label="Cerrar detalle">×</button>
        <div id="detail-body"></div>
        <p id="detail-status" role="status"></p>
    </dialog>
    <div id="toast" role="status"></div>
    <button type="button" id="motion-toggle" class="motion-toggle" aria-pressed="true">Pausar animación</button>
</body>
</html>

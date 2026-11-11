<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>ISYSA · Capacitación</title>
    <link rel="stylesheet" href="{{ asset('assets/app.css') }}">
    <script src="{{ asset('assets/imports.js') }}" defer></script>
    <script src="{{ asset('assets/app.js') }}" defer></script>
</head>
<body data-api="{{ url('/api') }}">
    <div id="login-screen" class="login-screen">
        <form id="login" class="panel course" method="post">
            <p class="eyebrow">ISYSA / CAPACITACIÓN</p>
            <h1>Iniciar sesión</h1>
            <label>Correo <input class="field" type="email" name="email" autocomplete="username" required></label>
            <label>Contraseña <input class="field" type="password" name="password" autocomplete="current-password" required></label>
            <button class="btn primary" type="submit" disabled>Entrar</button>
            <p id="login-status" role="status">Conectando con el servidor…</p>
        </form>
    </div>
    <div id="application" hidden>
        <aside id="sidebar">
            <a class="brand" href="#inicio"><span class="brand-symbol" aria-hidden="true">≋</span><span>ISYSA<small>GESTIÓN DE CAPACITACIÓN</small></span></a>
            <div class="nav-label">ESPACIO DE RECURSOS HUMANOS</div>
            <nav aria-label="Navegación principal"></nav>
        </aside>
        <div class="workspace">
            <header>
                <button id="menu" class="icon-button" aria-label="Mostrar u ocultar menú">☰</button>
                <span class="breadcrumb">Recursos humanos <span>/</span> <b id="crumb">Inicio</b></span>
                <label class="search"><span aria-hidden="true">⌕</span><input id="global-search" placeholder="Buscar colaborador o clave…" aria-label="Buscar colaborador o clave"></label>
                <span id="account" class="avatar"></span>
                <button id="logout" class="btn" type="button">Salir</button>
            </header>
            <main id="main"></main>
            <footer>ISYSA · Desarrollo y capacitación</footer>
        </div>
    </div>
    <dialog id="detail">
        <button class="close icon-button" aria-label="Cerrar detalle">×</button>
        <div id="detail-body"></div>
        <p id="detail-status" role="status"></p>
    </dialog>
    <div id="toast" role="status"></div>
</body>
</html>

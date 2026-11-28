'use strict';

const icons={home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',book:'<path d="M12 5v16M3 3h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5v16h-5a4 4 0 0 0-4 2 4 4 0 0 0-4-2H3z"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6"/>',grid:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 13h8M8 17h5"/>',check:'<path d="m5 12 4 4L19 6"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.file}</svg>`;
const navigationIcons = {inicio: 'home', colaboradores: 'users', cursos: 'book', matriz: 'grid', catalogos: 'book', importaciones: 'upload', bitacora: 'file'};
Object.assign(icons, {
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="m3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.1 4M6.1 6.1A18 18 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.9-1.9"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
});

const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const initials = value => value.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('');
const formatDate = value => new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(value + 'T12:00:00Z'));
const editionDates = course => course.date === course.end
    ? formatDate(course.date) : `${formatDate(course.date)} al ${formatDate(course.end)}`;
const apiUrl = document.body.dataset.api;
const attendance = {sin_capturar: 'Sin capturar', asistio: 'Asistió', no_asistio: 'No asistió'};
const pages = {inicio: 'Inicio', colaboradores: 'Colaboradores', cursos: 'Cursos', matriz: 'Matriz y reportes'};
const adminPages = {catalogos: 'Catálogos', importaciones: 'Importaciones', bitacora: 'Bitácora'};
let user = null;
let csrf = '';
let route = 'inicio';
let people = [];
let courses = [];
let catalog = [];
let records = [];
let auditRequest = 0;

async function api(path, method = 'GET', payload) {
    const headers = {Accept: 'application/json'};
    let body = payload;
    if (payload && !(payload instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(payload);
    }
    if (method !== 'GET') headers['X-CSRF-TOKEN'] = csrf;

    const response = await fetch(`${apiUrl}/${path}`, {method, body, headers, cache: 'no-store'});
    if (response.status === 204) return;
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data;
    if (response.status === 401 || response.status === 419) {
        setSession(await api('session'));
        if (user) await loadTraining();
    }
    const message = Object.values(data.errors ?? {}).flat()[0] ?? data.message;
    const error = new Error(response.status >= 500 ? 'El servidor no pudo completar la operación.' :
        message ?? 'No se pudo completar la operación.');
    error.status = response.status;
    throw error;
}

function setSession(session) {
    ({user, csrf} = session);
    $('#application').hidden = !user;
    $('#login-screen').hidden = Boolean(user);
    $('#login-submit').disabled = false;
    $('#login-status').textContent = '';
    if (!user) {
        clearSirceReview();
        people = [];
        courses = [];
        catalog = [];
        records = [];
        $('#detail').close();
        $('#detail-body').replaceChildren();
        $('#main').replaceChildren();
        $('#global-search').value = '';
        $('#login-password').type = 'password';
        $('#password-toggle').innerHTML = icon('eye');
        $('#password-toggle').setAttribute('aria-label', 'Mostrar contraseña');
        $('#password-toggle').setAttribute('aria-pressed', 'false');
        return;
    }
    $('#account').textContent = initials(user.name);
    $('#account').title = `${user.name} · ${user.role}`;
    const navigation = user.role === 'coordinador' ? {...pages, ...adminPages} : pages;
    $('nav').innerHTML = Object.entries(navigation).map(([id, label]) =>
        `<a href="#${id}" data-nav="${id}">${icon(navigationIcons[id])}<span>${label}</span></a>`).join('');
}

async function loadTraining() {
    const data = await api('training');
    people = data.people;
    catalog = data.catalog;
    courses = data.courses;
    records = data.records.map(row => ({...row, g: row.g === null ? null : Number(row.g)}));
    render();
}

let toastTimer;
function toast(message) {
    if (user && $('#detail').open) {
        $('#detail-status').textContent = message;
        return;
    }
    const node = user ? $('#toast') : $('#login-status');
    node.textContent = message;
    if (!user) return;
    node.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.style.display = 'none'; }, 5000);
}

function head(title, description, action = '') {
    return `<div class="page-head"><div><p class="eyebrow">ISYSA NÉBULA</p>
        <h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function table(headers, rows, empty) {
    return `<div class="table-wrap"><table><thead><tr>${headers.map(label => `<th scope="col">${label}</th>`).join('')}
        </tr></thead><tbody>${rows.join('') || `<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}
        </tbody></table></div>`;
}

function badge(record, course) {
    if (!course.eval) return '<span class="badge">No aplica</span>';
    if (record.g === null) return '<span class="badge orange">Sin capturar</span>';
    return `<span class="badge ${record.g >= 6 ? 'green' : 'red'}">${record.g} · ${record.g >= 6 ? 'Aprobado' : 'No aprobado'}</span>`;
}

function personCell(person) {
    return `<div class="person"><span class="initials">${escapeHtml(initials(person.name))}</span>
        <div><strong>${escapeHtml(person.name)}</strong><small>${escapeHtml(person.key)}</small></div></div>`;
}

function peopleTable(list) {
    return table(['Colaborador', 'Departamento', 'Grupo', 'Perfil'], list.map(person =>
        `<tr><td>${personCell(person)}</td><td>${escapeHtml(person.dept)}</td><td>${escapeHtml(person.group)}</td>
            <td><button class="text-button" data-person="${person.id}">Ver perfil →</button></td></tr>`),
    'No se encontraron colaboradores.');
}

function home() {
    const evaluated = new Set(courses.filter(course => course.eval).map(course => course.id));
    const stats = [
        [people.length, 'Colaboradores', 'users', 'colaboradores'],
        [courses.length, 'Ediciones de cursos', 'book', 'cursos'],
        [records.filter(row => row.g === null && evaluated.has(row.c)).length, 'Calificaciones pendientes', 'check', 'cursos'],
        [records.filter(row => row.certificate_id).length, 'Constancias adjuntas', 'file', 'colaboradores'],
    ];
    const tasks = [
        ['cursos', 'check', 'Registrar resultados', 'Captura calificaciones y asistencia'],
        ['colaboradores', 'users', 'Consultar colaboradores', 'Explora el historial y sus constancias'],
        user.role === 'coordinador'
            ? ['importaciones', 'upload', 'Importar reportes', 'Actualiza el padrón y las capacitaciones']
            : ['matriz', 'grid', 'Consultar la matriz', 'Revisa resultados por persona y curso'],
    ];
    return `<section class="hero nebula-hero">
        <div class="nebula-scene" aria-hidden="true"></div><div class="nebula-haze" aria-hidden="true"></div>
        <div class="nebula-particles" aria-hidden="true"></div>
        <div class="hero-content"><p class="eyebrow">TU EQUIPO, MÁS LEJOS</p>
        <h1>El conocimiento<br><em>enciende el futuro.</em></h1>
        <a href="#cursos" class="btn primary">Capturar calificaciones ${icon('arrow')}</a></div>
        </section>
        <div class="stats">${stats.map(([count, label, symbol, destination]) =>
            `<a class="stat" href="#${destination}"><span class="stat-icon">${icon(symbol)}</span>
            <div><strong>${count}</strong><span class="stat-label">${label}</span></div>
            <span class="stat-arrow" aria-hidden="true">↗</span></a>`).join('')}</div>
        <section class="work-section"><div class="section-heading"><p class="eyebrow">CONTINÚA DESDE AQUÍ</p>
        <h2>Tu espacio de trabajo</h2></div><div class="quick-links">
        ${tasks.map(([path, symbol, label, description]) =>
            `<a class="quick-link" href="#${path}">${icon(symbol)}<div><strong>${label}</strong><small>${description}</small></div><span aria-hidden="true">→</span></a>`).join('')}
        </div></section>
        <section class="panel"><div class="panel-title"><h2>Colaboradores</h2><a href="#colaboradores">Ver todos →</a></div>
        ${peopleTable(people.slice(0, 3))}</section>`;
}

const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;

function collaborators() {
    const options = key => [...new Set(people.map(person => person[key]))].sort().map(value => option(value, value)).join('');
    return head('Colaboradores', 'Busca por nombre o clave y consulta el historial de cada persona.') +
        `<div class="toolbar"><input class="field" id="people-search" aria-label="Buscar en colaboradores" placeholder="Nombre o clave"
        value="${escapeHtml($('#global-search').value)}">
        <select id="group-filter" aria-label="Filtrar por grupo"><option value="">Todos los grupos</option>${options('group')}</select>
        <select id="dept-filter" aria-label="Filtrar por departamento"><option value="">Todos los departamentos</option>${options('dept')}</select>
        <span id="people-count" class="count"></span></div><section class="panel" id="people-table"></section>`;
}

function filterPeople() {
    const query = normalize($('#people-search').value.trim());
    const group = $('#group-filter').value;
    const department = $('#dept-filter').value;
    const filtered = people.filter(person => normalize(person.name + ' ' + person.key).includes(query) &&
        (!group || person.group === group) && (!department || person.dept === department));
    $('#people-table').innerHTML = peopleTable(filtered);
    $('#people-count').textContent = `${filtered.length} colaboradores`;
}

function coursePage() {
    return head('Cursos y ediciones', 'Abre una edición para registrar resultados.') +
        `<div class="course-list">${courses.map(course => `<section class="panel course">
        <p class="eyebrow">${course.eval ? 'CON EVALUACIÓN · MÍNIMO 6' : 'SIN EVALUACIÓN'}</p>
        <h2>${escapeHtml(course.name)}</h2><p>${editionDates(course)}</p><p>${escapeHtml(course.instructor)}</p>
        <div class="course-bottom"><span class="count">${records.filter(row => row.c === course.id).length} participantes</span>
        <button class="btn" data-course="${course.id}">Abrir edición →</button></div></section>`).join('') ||
        '<p class="notice">Aún no hay ediciones registradas.</p>'}</div>`;
}

function matrix() {
    const byPersonCourse = new Map(records.map(row => [`${row.p}-${row.c}`, row]));
    const columns = ['Colaborador', ...courses.map(course => `${escapeHtml(course.name)}<br><small>${editionDates(course)}</small>`)];
    const rows = people.map(person => `<tr><td><button class="text-button" data-person="${person.id}">${escapeHtml(person.name)}</button></td>
        ${courses.map(course => {
            const row = byPersonCourse.get(`${person.id}-${course.id}`);
            return `<td>${row ? badge(row, course) : '<span class="badge">Sin registro</span>'}</td>`;
        }).join('')}</tr>`);
    return head('Matriz de capacitación', 'Consulta los resultados por colaborador y edición.',
        '<button class="btn" id="export">Exportar CSV</button>') +
        `<section class="panel">${table(columns, rows, 'Aún no hay colaboradores registrados.')}</section>`;
}

function openDialog(markup) {
    $('#detail-status').textContent = '';
    $('#detail-body').innerHTML = markup;
    if (!$('#detail').open) $('#detail').showModal();
}

function profile(id, tab = 'courses') {
    const person = people.find(entry => entry.id === id);
    const rows = records.filter(row => row.p === id);
    const tabs = [['courses', 'Capacitaciones'], ['docs', 'Constancias']].map(([key, label]) =>
        `<button class="${key === tab ? 'active' : ''}" data-profile-tab="${key}" data-id="${id}">${label}</button>`).join('');
    const metadata = [['Clave', person.key], ['Departamento', person.dept], ['Grupo', person.group], ['Puesto', person.role]]
        .map(([label, value]) => `<div><span>${label}</span>${escapeHtml(value)}</div>`).join('');
    const content = tab === 'courses'
        ? table(['Curso', 'Fecha', 'Asistencia', 'Resultado'], rows.map(row => {
            const course = courses.find(entry => entry.id === row.c);
            return `<tr><td>${escapeHtml(course.name)}</td><td>${editionDates(course)}</td><td>${attendance[row.attendance]}</td><td>${badge(row, course)}</td></tr>`;
        }), 'Sin participaciones registradas.')
        : rows.map(row => {
            const course = courses.find(entry => entry.id === row.c);
            return `<div class="task"><div><strong>${escapeHtml(course.name)}</strong>
                <small>${editionDates(course)} · ${escapeHtml(row.certificate_name ?? 'Sin archivo adjunto')}</small></div>
                ${row.certificate_id ? `<a class="btn" target="_blank" rel="noopener" href="${escapeHtml(apiUrl)}/certificates/${row.certificate_id}">Ver PDF</a>` : ''}
                <label class="btn">${row.certificate_id ? 'Reemplazar' : 'Adjuntar PDF'}
                <input class="file-control" type="file" accept="application/pdf,.pdf" data-pdf="${row.id}" data-person-id="${id}"></label></div>`;
        }).join('') || '<p class="notice">Sin participaciones registradas.</p>';
    openDialog(`<p class="eyebrow">PERFIL DEL COLABORADOR</p><h1>${escapeHtml(person.name)}</h1>
        <div class="profile-meta">${metadata}</div><div class="tabs">${tabs}</div>${content}`);
}

function openCourse(id) {
    const course = courses.find(entry => entry.id === id);
    const rows = records.filter(row => row.c === id);
    const fields = rows.map(row => {
        const person = people.find(entry => entry.id === row.p);
        const name = escapeHtml(person.name);
        const grade = course.eval ? `<input class="grade" aria-label="Calificación de ${name}"
            name="grade-${row.id}" type="number" min="0" max="10" step="0.1" value="${row.g ?? ''}">` : 'No aplica';
        const options = Object.entries(attendance).map(([key, label]) =>
            `<option value="${key}" ${row.attendance === key ? 'selected' : ''}>${label}</option>`).join('');
        return `<tr><td>${personCell(person)}</td><td><select name="attendance-${row.id}" aria-label="Asistencia de ${name}">${options}</select></td>
            <td>${grade}</td><td>${badge(row, course)}</td></tr>`;
    });
    openDialog(`<p class="eyebrow">EDICIÓN DE CURSO</p><h1>${escapeHtml(course.name)}</h1>
        <p>${editionDates(course)} ${escapeHtml(course.instructor ?? '')}</p>
        <div class="notice">${course.eval ? 'Calificaciones de 0 a 10. Se aprueba desde 6. Deja el campo vacío si falta capturar la nota.' : 'Captura la asistencia de esta edición.'}</div>
        <form id="grades" data-edition="${id}">
        ${table(['Participante', 'Asistencia', 'Calificación', 'Resultado'], fields, 'Aún no hay participantes.')}
        ${rows.length ? '<p><button class="btn primary" type="submit">Guardar resultados</button></p>' : ''}</form>`);
}

function catalogPage() {
    const field = (name, label, attributes = 'required') => `<label>${label}<input class="field" name="${name}" ${attributes}></label>`;
    const select = (name, label, options) => `<label>${label}<select name="${name}" required>
        <option value="">Selecciona una opción</option>${options}</select></label>`;
    const evaluation = select('requires_evaluation', 'Requiere evaluación', option('1', 'Sí') + option('0', 'No'));
    const form = (type, title, fields) => `<section class="panel course"><h2>${title}</h2>
        <form class="catalog-form" data-catalog="${type}">${fields}<button class="btn primary" type="submit">Guardar</button></form></section>`;
    return head('Catálogos', 'Registra colaboradores, cursos, ediciones y participaciones.') + `<div class="course-list">
        ${form('employees', 'Nuevo colaborador',
            field('employee_key', 'Clave', 'required maxlength="40"') + field('name', 'Nombre', 'required maxlength="200"') +
            field('department', 'Departamento', 'required maxlength="160"') + field('job_title', 'Puesto', 'required maxlength="200"') +
            select('staff_group', 'Grupo', option('Confianza', 'Confianza') + option('Sindicato', 'Sindicato')) +
            field('curp', 'CURP', 'required minlength="18" maxlength="18"'))}
        ${form('courses', 'Nuevo curso', field('name', 'Nombre', 'required maxlength="255"') + evaluation)}
        ${form('editions', 'Nueva edición',
            select('course_id', 'Curso', catalog.map(course => option(course.id, course.name)).join('')) +
            field('start_date', 'Fecha inicial', 'required type="date"') + field('end_date', 'Fecha final', 'required type="date"') +
            field('instructor', 'Instructor', 'maxlength="200"') +
            field('duration_hours', 'Horas', 'type="number" min="0.01" step="0.01" max="99999.99"') + evaluation)}
        ${form('participations', 'Nueva participación',
            select('employee_id', 'Colaborador', people.map(person => option(person.id, person.name + ' · ' + person.key)).join('')) +
            select('edition_id', 'Edición', courses.map(course => option(course.id, course.name + ' · ' + editionDates(course))).join('')))}
        </div>`;
}

async function loadAudit(page = 1) {
    const request = ++auditRequest;
    try {
        const result = await api(`audit?page=${page}`);
        if (route !== 'bitacora' || request !== auditRequest || !user) return;
        const rows = result.data.map(row => `<tr><td>${escapeHtml(row.created_at)}</td><td>${escapeHtml(row.user)}</td>
            <td>${escapeHtml(row.action)}</td><td>${escapeHtml(row.entity_type)} · ${row.entity_id}</td></tr>`);
        $('#audit').innerHTML = table(['Fecha', 'Cuenta', 'Operación', 'Registro'], rows, 'Aún no hay eventos.') +
            `<div class="panel-title"><button class="btn" data-audit-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button>
            <span>Página ${result.current_page} de ${result.last_page}</span>
            <button class="btn" data-audit-page="${page + 1}" ${page >= result.last_page ? 'disabled' : ''}>Siguiente</button></div>`;
    } catch (error) {
        if (route === 'bitacora' && user && request === auditRequest) $('#audit').textContent = error.message;
    }
}

function render() {
    if (!user) return;
    const screens = {inicio: home, colaboradores: collaborators, cursos: coursePage, matriz: matrix};
    if (user.role === 'coordinador') {
        screens.catalogos = catalogPage;
        screens.importaciones = sircePage;
        screens.bitacora = () => head('Bitácora', 'Consulta las altas y los cambios de resultados y constancias.') +
            '<section class="panel" id="audit">Cargando bitácora…</section>';
    }
    const hash = location.hash.slice(1);
    route = Object.hasOwn(screens, hash) ? hash : 'inicio';
    $('#crumb').textContent = pages[route] ?? adminPages[route];
    for (const link of document.querySelectorAll('[data-nav]')) {
        link.classList.toggle('active', link.dataset.nav === route);
        if (link.dataset.nav === route) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    $('#main').innerHTML = screens[route]();
    if (route === 'colaboradores') filterPeople();
    if (route === 'bitacora') void loadAudit();
    if (route === 'importaciones') {
        updateSirceSelection();
        void loadSirceHistory();
    }
}

function exportCSV() {
    const peopleById = new Map(people.map(person => [person.id, person]));
    const coursesById = new Map(courses.map(course => [course.id, course]));
    const rows = [['Clave', 'Colaborador', 'Departamento histórico', 'Grupo histórico', 'Curso', 'Fecha inicial', 'Asistencia', 'Calificación', 'Resultado']];
    for (const row of records) {
        const person = peopleById.get(row.p);
        const course = coursesById.get(row.c);
        const result = !course.eval ? 'No aplica' : row.g === null ? 'Sin capturar' : row.g >= 6 ? 'Aprobado' : 'No aprobado';
        rows.push([person.key, person.name, row.dept ?? '', row.group ?? '', course.name, course.date, attendance[row.attendance], row.g ?? '', result]);
    }
    const csv = '\ufeff' + rows.map(row => row.map(value => {
        const text = String(value);
        const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
    }).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8;'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ISYSA-capacitacion.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('#login').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    event.submitter.disabled = true;
    form.setAttribute('aria-busy', 'true');
    $('#login-submit span').textContent = 'Ingresando…';
    $('#login-status').textContent = 'Validando tu acceso…';
    try {
        setSession(await api('login', 'POST', Object.fromEntries(new FormData(form))));
        form.reset();
        await loadTraining();
    } catch (error) {
        toast(error.message);
    } finally {
        event.submitter.disabled = false;
        form.removeAttribute('aria-busy');
        $('#login-submit span').textContent = 'Entrar';
    }
});

$('#logout').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        setSession(await api('logout', 'POST'));
    } catch (error) {
        toast(error.message);
    } finally {
        button.disabled = false;
    }
});

document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {person, course, profileTab, id, auditPage} = button.dataset;
    if (person) profile(Number(person));
    if (course) openCourse(Number(course));
    if (profileTab) profile(Number(id), profileTab);
    if (auditPage) void loadAudit(Number(auditPage));
    if (button.matches('.close')) $('#detail').close();
    if (button.id === 'menu') {
        const mobile = window.matchMedia('(max-width: 760px)').matches;
        document.body.classList.toggle(mobile ? 'nav-open' : 'nav-hidden');
        syncNavigation();
    }
    if (button.id === 'menu-scrim') closeMobileNavigation();
    if (button.id === 'export') exportCSV();
});

function syncNavigation() {
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    const open = mobile ? document.body.classList.contains('nav-open') : !document.body.classList.contains('nav-hidden');
    $('#menu').setAttribute('aria-expanded', String(open));
    $('#menu').setAttribute('aria-label', open ? 'Ocultar menú' : 'Mostrar menú');
    $('#sidebar').inert = !open;
    $('#menu-scrim').hidden = !mobile || !open;
}

function closeMobileNavigation() {
    document.body.classList.remove('nav-open');
    syncNavigation();
}

window.matchMedia('(max-width: 760px)').addEventListener('change', syncNavigation);
window.addEventListener('hashchange', closeMobileNavigation);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
        closeMobileNavigation();
        $('#menu').focus();
    }
});
syncNavigation();

$('#password-toggle').innerHTML = icon('eye');
$('.search-icon').innerHTML = icon('search');
$('#password-toggle').addEventListener('click', () => {
    const input = $('#login-password');
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    $('#password-toggle').setAttribute('aria-pressed', String(visible));
    $('#password-toggle').setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
    $('#password-toggle').innerHTML = icon(visible ? 'eyeOff' : 'eye');
});

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let pausedMotion = reducedMotion.matches;
try {
    pausedMotion = pausedMotion || localStorage.getItem('nebula-motion') === 'paused';
} catch {}
function syncMotion() {
    const paused = pausedMotion || reducedMotion.matches;
    document.body.classList.toggle('motion-paused', paused);
    $('#motion-toggle').setAttribute('aria-pressed', String(!paused));
    $('#motion-toggle').textContent = paused ? 'Activar animación' : 'Pausar animación';
    $('#motion-toggle').disabled = reducedMotion.matches;
    $('#motion-toggle').title = reducedMotion.matches ? 'Movimiento reducido por la configuración de tu equipo' : '';
}
$('#motion-toggle').addEventListener('click', () => {
    pausedMotion = !pausedMotion;
    try {
        localStorage.setItem('nebula-motion', pausedMotion ? 'paused' : 'playing');
    } catch {}
    syncMotion();
});
reducedMotion.addEventListener('change', syncMotion);
syncMotion();

document.addEventListener('input', event => {
    if (event.target.id === 'people-search') filterPeople();
    if (event.target.id !== 'global-search') return;
    if (route !== 'colaboradores') {
        location.hash = 'colaboradores';
        return;
    }
    $('#people-search').value = event.target.value;
    filterPeople();
});

document.addEventListener('change', async event => {
    const input = event.target;
    if (['group-filter', 'dept-filter'].includes(input.id)) filterPeople();
    if (!input.dataset.pdf || !input.files[0]) return;
    const file = input.files[0];
    if (file.size > 15 * 1024 * 1024) {
        input.value = '';
        toast('La constancia debe pesar como máximo 15 MB.');
        return;
    }
    input.disabled = true;
    const body = new FormData();
    body.append('pdf', file);
    try {
        await api(`participations/${input.dataset.pdf}/certificate`, 'POST', body);
        await loadTraining();
        if (input.isConnected && $('#detail').open) profile(Number(input.dataset.personId), 'docs');
        toast('Constancia guardada.');
    } catch (error) {
        toast(error.message);
    } finally {
        input.value = '';
        input.disabled = false;
    }
});

document.addEventListener('submit', async event => {
    const form = event.target;
    if (form.id !== 'grades' && !form.dataset.catalog) return;
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    const edition = Number(form.dataset.edition);
    try {
        if (form.dataset.catalog) {
            await api(`catalog/${form.dataset.catalog}`, 'POST', Object.fromEntries(new FormData(form)));
        } else {
            const results = records.filter(row => row.c === edition).map(row => {
                const raw = form.elements[`grade-${row.id}`]?.value;
                return {id: row.id, grade: raw ? Number(raw) : null, previous_grade: row.g,
                    attendance: form.elements[`attendance-${row.id}`].value, previous_attendance: row.attendance};
            }).filter(row => row.grade !== row.previous_grade || row.attendance !== row.previous_attendance);
            if (!results.length) {
                toast('No hay cambios para guardar.');
                return;
            }
            await api(`editions/${edition}/results`, 'PUT', {results});
        }
        await loadTraining();
        if (edition && form.isConnected && $('#detail').open) openCourse(edition);
        toast('Cambios guardados.');
    } catch (error) {
        if (error.status === 409 && edition) {
            try {
                await loadTraining();
                if (form.isConnected && $('#detail').open) openCourse(edition);
            } catch (refreshError) {
                toast(refreshError.message);
                return;
            }
        }
        toast(error.message);
    } finally {
        button.disabled = false;
    }
});

$('#detail').addEventListener('close', () => $('#detail-body').replaceChildren());
window.addEventListener('hashchange', render);
api('session').then(async session => {
    setSession(session);
    if (user) await loadTraining();
}).catch(error => toast(error.message));

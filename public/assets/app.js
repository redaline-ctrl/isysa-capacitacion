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
let matrixState = MatrixModel.initial();
let courseFilters = {query: '', mode: '', year: ''};
let globalPeopleQuery = '';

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
        matrixState = MatrixModel.initial();
        courseFilters = {query: '', mode: '', year: ''};
        globalPeopleQuery = '';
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
    if (!course.eval) return '<span class="badge">Sin calificación</span>';
    if (record.g === null) return '<span class="badge orange">Sin capturar</span>';
    return `<span class="badge ${record.g >= 6 ? 'green' : 'red'}">${record.g} · ${record.g >= 6 ? 'Aprobado' : 'No aprobado'}</span>`;
}

function personCell(person) {
    return `<div class="person"><span class="initials">${escapeHtml(initials(person.name))}</span>
        <div><strong>${escapeHtml(person.name)}</strong><small>${escapeHtml(person.key.startsWith('PENDIENTE-') ? 'Clave pendiente' : person.key)}</small>
        ${person.active === false ? '<small>Dado de baja</small>' : ''}
        ${personIssues(person).length ? '<small class="pending-data">Datos por completar</small>' : ''}</div></div>`;
}

function personIssues(person) {
    return [!person.key || person.key.startsWith('PENDIENTE-') ? 'Clave laboral' : '',
        !person.dept ? 'Departamento' : '', !person.role ? 'Puesto' : '', !person.curp ? 'CURP' : ''].filter(Boolean);
}

function editionIssues(course) {
    return [!course.instructor ? 'Instructor pendiente' : '', !course.hours ? 'Duración pendiente' : ''].filter(Boolean);
}

function peopleTable(list) {
    return table(['Colaborador', 'Departamento', 'Grupo', 'Perfil'], list.map(person =>
        `<tr><td>${personCell(person)}</td><td>${escapeHtml(person.dept)}</td><td>${escapeHtml(person.group)}</td>
            <td><button class="text-button" data-person="${person.id}">Ver perfil →</button></td></tr>`),
    'No se encontraron colaboradores.');
}

function saltCrystals() {
    const crystals = [
        [61, 16, 34, 9, -2, -12], [69, 28, 23, 11, -7, 16],
        [77, 12, 43, 12, -4, -18], [85, 23, 29, 10, -8, 15],
        [92, 9, 21, 13, -6, -10], [72, 7, 18, 10, -1, 12],
        [88, 8, 37, 14, -11, -14], [64, 31, 16, 12, -9, 9],
    ];
    return crystals.map(([x, origin, size, duration, delay, drift]) => `<span class="salt-cube"
        style="--x:${x}%;--origin:${origin}%;--size:${size}px;--duration:${duration}s;--delay:${delay}s;--drift:${drift}px">
        <svg viewBox="0 0 80 90" fill="none" aria-hidden="true" focusable="false">
            <path class="salt-top" d="M40 4 74 24 40 44 6 24Z"/>
            <path class="salt-left" d="m6 24 34 20v40L6 64Z"/>
            <path class="salt-right" d="M40 44 74 24v40L40 84Z"/>
            <path class="salt-grain" d="m19 22 21 12 21-12M18 39l12 7v20l-12-7m34-13 11-7v19l-11 7M40 10v17m-29-2 28 17 28-17"/>
        </svg></span>`).join('');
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
        <div class="salt-crystals" aria-hidden="true">${saltCrystals()}</div>
        <div class="hero-content"><p class="eyebrow">GESTIÓN Y SEGUIMIENTO</p>
        <h1>Matriz de<br><em>capacitación</em></h1>
        <p class="hero-description">Consulta cursos, resultados y avances de tu equipo.</p>
        <a href="#matriz" class="btn primary">${icon('grid')} Ver matriz</a></div>
        </section>
        <div class="stats">${stats.map(([count, label, symbol, destination]) =>
            `<a class="stat" href="#${destination}"><span class="stat-icon">${icon(symbol)}</span>
            <div><strong>${count}</strong><span class="stat-label">${label}</span></div>
            <span class="stat-arrow" aria-hidden="true">↗</span></a>`).join('')}</div>
        ${(people.some(p => personIssues(p).length) || courses.some(c => editionIssues(c).length)) ?
            `<p class="notice">Datos por completar: ${people.filter(p => personIssues(p).length).length} colaboradores y ${courses.filter(c => editionIssues(c).length).length} ediciones. Revisa sus perfiles para completar la información.</p>` : ''}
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
    return head('Colaboradores', 'Consulta el historial, el estado y los datos pendientes de cada persona.',
        user.role === 'coordinador' ? '<button class="btn primary" data-add-person>Agregar colaborador</button>' : '') +
        `<div class="toolbar"><input class="field" id="people-search" aria-label="Buscar en colaboradores" placeholder="Nombre o clave"
        value="${escapeHtml($('#global-search').value)}">
        <select id="group-filter" aria-label="Filtrar por grupo"><option value="">Todos los grupos</option>${options('group')}</select>
        <select id="dept-filter" aria-label="Filtrar por departamento"><option value="">Todos los departamentos</option>${options('dept')}</select>
        <select id="status-filter" aria-label="Filtrar por estado"><option value="active">Activos</option><option value="inactive">Dados de baja</option><option value="all">Todos</option></select>
        <select id="pending-filter" aria-label="Filtrar datos pendientes"><option value="all">Todos los datos</option><option value="pending">Datos por completar</option></select>
        <span id="people-count" class="count"></span></div><section class="panel" id="people-table"></section>`;
}

function filterPeople() {
    const query = normalize($('#people-search').value.trim());
    const group = $('#group-filter').value;
    const department = $('#dept-filter').value;
    const status = $('#status-filter').value;
    const pending = $('#pending-filter').value;
    const filtered = people.filter(person => normalize(person.name + ' ' + person.key).includes(query) &&
        (!group || person.group === group) && (!department || person.dept === department) &&
        (status === 'all' || (status === 'inactive' ? person.active === false : person.active !== false)) &&
        (pending !== 'pending' || personIssues(person).length));
    $('#people-table').innerHTML = peopleTable(filtered);
    $('#people-count').textContent = `${filtered.length} colaboradores`;
}

function coursePage() {
    return head('Cursos y ediciones', 'Busca una capacitación y abre su edición para consultar asistencia y resultados.') +
        `<div class="toolbar course-filters"><input class="field" id="course-search" aria-label="Buscar cursos o instructores" placeholder="Buscar curso o instructor…" value="${escapeHtml(courseFilters.query)}">
        <select id="course-mode" aria-label="Filtrar modalidad de cursos"><option value="">Todas las modalidades</option><option value="graded" ${courseFilters.mode === 'graded' ? 'selected' : ''}>Con calificación</option><option value="ungraded" ${courseFilters.mode === 'ungraded' ? 'selected' : ''}>Sin calificación</option></select>
        <select id="course-year" aria-label="Filtrar año de cursos"><option value="">Todos los años</option>${[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>`<option value="${y}" ${courseFilters.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
        <button class="btn" data-course-reset>Limpiar filtros</button><span id="course-count" class="count" role="status" aria-live="polite"></span></div>
        <div class="course-list" id="course-list"></div>`;
}

function filterCourses() {
    if (!$('#course-list')) return;
    const list = courses.filter(c => normalize(c.name + ' ' + (c.instructor ?? '')).includes(normalize(courseFilters.query.trim())) &&
        (!courseFilters.mode || (courseFilters.mode === 'graded' ? Boolean(c.eval) : !c.eval)) &&
        (!courseFilters.year || c.date.startsWith(courseFilters.year)));
    $('#course-count').textContent = `${list.length} de ${courses.length} ediciones`;
    $('#course-list').innerHTML = list.map(course => `<section class="panel course">
        <p class="eyebrow">${course.eval ? 'CON CALIFICACIÓN · MÍNIMO 6' : 'SIN CALIFICACIÓN · SOLO ASISTENCIA'}</p>
        <h2>${escapeHtml(course.name)}</h2><p>${editionDates(course)}</p><p>${escapeHtml(course.instructor || 'Instructor pendiente')}</p>
        ${editionIssues(course).length ? `<p class="pending-data">${editionIssues(course).join(' · ')}</p>` : ''}
        <div class="course-bottom"><span class="count">${records.filter(row => row.c === course.id).length} participantes</span>
        <button class="btn" data-course="${course.id}">Abrir edición →</button></div></section>`).join('') ||
        '<p class="notice">No hay ediciones que coincidan con la búsqueda y los filtros.</p>';
}

function matrix() {
    const field = (key, label, placeholder) => `<label>${label}<input class="field" data-matrix-filter="${key}" placeholder="${placeholder}" value="${escapeHtml(matrixState[key])}"></label>`;
    const choices = (key, label, items) => `<label>${label}<select data-matrix-filter="${key}">${items.map(([v,l]) => `<option value="${escapeHtml(v)}" ${String(matrixState[key]) === String(v) ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select></label>`;
    return head('Matriz de capacitación', 'Encuentra a tu equipo y revisa sus resultados sin recorrer toda la tabla.',
        '<button class="btn" id="export">Exportar filtros</button>') +
        `<section class="panel matrix-controls" aria-label="Filtros de la matriz"><div class="matrix-filters">
        ${field('person','Colaborador','Nombre o clave laboral')}${field('course','Curso o instructor','Buscar una capacitación')}
        ${choices('group','Grupo',[['','Todos los grupos'],['Confianza','Confianza'],['Sindicato','Sindicato']])}
        </div><details class="matrix-more"><summary>Más filtros</summary><div class="matrix-filters">
        ${choices('department','Departamento',[['','Todos los departamentos'],...[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>[d,d])])}
        ${choices('year','Año',[['','Todos los años'],...[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>[y,y])])}
        ${choices('status','Estado del colaborador',[['active','Activos'],['inactive','Dados de baja'],['all','Todos']])}
        </div></details><div class="matrix-filter-bottom"><label class="matrix-check"><input type="checkbox" data-matrix-filter="enrolled" ${matrixState.enrolled ? 'checked' : ''}> Solo colaboradores con cursos en la selección</label>
        <button class="text-button" data-matrix-reset>Restablecer filtros</button></div></section>
        <div class="matrix-chips" role="group" aria-label="Filtrar por resultado">${[['all','Todos'],['pending','Notas pendientes'],['passed','Aprobados'],['failed','No aprobados'],['ungraded','Sin calificación']].map(([v,l])=>`<button class="btn" data-matrix-result="${v}" aria-pressed="${matrixState.result === v}">${l}</button>`).join('')}</div>
        <div id="matrix-view"></div>`;
}

function matrixSelection() {
    matrixState.courseSize = window.matchMedia('(max-width: 600px)').matches ? 1 : window.matchMedia('(max-width: 1100px)').matches ? 2 : 3;
    return MatrixModel.select({people, courses, records}, matrixState);
}

function updateMatrix() {
    if (route !== 'matriz' || !$('#matrix-view')) return;
    const data = matrixSelection();
    matrixState.peoplePage = data.peoplePage;
    matrixState.coursePage = data.coursePage;
    $('#main').classList.toggle('matrix-focused', matrixState.focused);
    const start = data.coursePage * matrixState.courseSize;
    const personStart = data.peoplePage * matrixState.pageSize;
    const pager = (type, page, pages, label) => `<div class="matrix-pager"><button class="btn" data-matrix-page="${type}" data-step="-1" aria-label="${label} anteriores" ${page === 0 ? 'disabled' : ''}>Anterior</button><span>${label} <b>${page + 1}</b> de ${pages}</span><button class="btn" data-matrix-page="${type}" data-step="1" aria-label="${label} siguientes" ${page + 1 >= pages ? 'disabled' : ''}>Siguiente</button></div>`;
    const columns = ['Colaborador', ...data.visibleCourses.map(c=>`<button class="matrix-course" data-course="${c.id}" title="Abrir edición de ${escapeHtml(c.name)}">${escapeHtml(c.name)}</button><small>${editionDates(c)}</small><small>${c.eval ? 'Con calificación' : 'Solo asistencia'}</small>`)];
    const rows = data.visiblePeople.map(p=>`<tr><th scope="row"><button class="matrix-person" data-person="${p.id}">${escapeHtml(p.name)}<small>${escapeHtml(p.key.startsWith('PENDIENTE-') ? 'Clave pendiente' : p.key)} · ${escapeHtml(p.group)}</small></button></th>${data.visibleCourses.map(c=>{
        const r = data.byPair.get(`${p.id}-${c.id}`);
        if (!r) return '<td><span class="matrix-empty" title="Sin inscripción en esta edición">—</span></td>';
        const content = c.eval ? badge(r,c) : `<span class="badge ${r.attendance === 'asistio' ? 'green' : r.attendance === 'no_asistio' ? 'red' : 'orange'}">${attendance[r.attendance]}</span><small>Sin calificación</small>`;
        return `<td><button class="matrix-cell ${MatrixModel.matches(r,c,matrixState.result) ? '' : 'matrix-muted'}" data-course="${c.id}" aria-label="Abrir ${escapeHtml(c.name)} para consultar a ${escapeHtml(p.name)}">${content}</button></td>`;
    }).join('')}</tr>`);
    $('#matrix-view').innerHTML = `<div class="matrix-summary" role="status" aria-live="polite"><span><b>${data.filteredPeople.length}</b> colaboradores</span><span><b>${data.total}</b> participaciones</span><span><b>${data.pending}</b> notas pendientes</span><span><b>${data.ungraded}</b> sin calificación</span></div>
        <section class="panel matrix-panel"><div class="matrix-section-head"><p>Ediciones ${data.filteredCourses.length ? start + 1 : 0}–${Math.min(start+matrixState.courseSize,data.filteredCourses.length)} de ${data.filteredCourses.length}<small>Selecciona un curso o un resultado para abrir su edición.</small></p><button class="btn" data-matrix-focus>${matrixState.focused ? 'Mostrar filtros' : 'Ampliar vista'}</button>${pager('course',data.coursePage,data.coursePages,'Grupo de cursos')}</div>
        ${!data.filteredCourses.length ? '<p class="empty">No hay cursos que coincidan con los filtros.</p>' : `<div class="matrix-scroll"><table class="compact-matrix" style="--matrix-columns:${data.visibleCourses.length}"><thead><tr>${columns.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${columns.length}" class="empty">No hay colaboradores que coincidan. Puedes restablecer los filtros o desactivar “Solo colaboradores con cursos”.</td></tr>`}</tbody></table></div>`}
        <div class="matrix-section-head matrix-footer"><p>Colaboradores ${data.filteredPeople.length ? personStart+1 : 0}–${Math.min(personStart+matrixState.pageSize,data.filteredPeople.length)} de ${data.filteredPeople.length}</p>
        <label>Filas<select id="matrix-page-size" aria-label="Colaboradores por página">${[6,12,24].map(n=>`<option ${matrixState.pageSize === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Página<select id="matrix-person-page" aria-label="Ir a página de colaboradores">${Array.from({length:data.peoplePages},(_,i)=>`<option value="${i}" ${data.peoplePage === i ? 'selected' : ''}>${i+1}</option>`).join('')}</select></label>${pager('people',data.peoplePage,data.peoplePages,'Página')}</div></section><p class="matrix-legend">— Sin inscripción · Las notas vacías siguen pendientes. Los cursos sin calificación se controlan por asistencia. La exportación incluye todos los resultados de los filtros, sin limitarse a la página visible.</p>`;
    for (const button of document.querySelectorAll('[data-matrix-result]')) button.setAttribute('aria-pressed', String(button.dataset.matrixResult === matrixState.result));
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
    const metadata = [['Clave', person.key.startsWith('PENDIENTE-') ? '' : person.key], ['CURP', person.curp], ['Departamento', person.dept], ['Grupo', person.group], ['Puesto', person.role], ['Estado', person.active === false ? 'Dado de baja' : 'Activo']]
        .map(([label, value]) => `<div><span>${label}</span>${escapeHtml(value || 'Pendiente de completar')}</div>`).join('');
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
        ${user.role === 'coordinador' ? `<p><button class="btn" data-edit-person="${id}">Editar colaborador</button></p>` : ''}
        ${personIssues(person).length ? `<p class="notice">Falta completar: ${personIssues(person).join(', ')}.</p>` : ''}
        <div class="profile-meta">${metadata}</div><div class="tabs">${tabs}</div>${content}`);
}

function editPerson(id) {
    const p = people.find(item => item.id === id);
    const input = (name, label, value, attrs = '') => `<label>${label}<input class="field" name="${name}" value="${escapeHtml(value ?? '')}" ${attrs}></label>`;
    openDialog(`<h1>${p ? 'Editar' : 'Agregar'} colaborador</h1>
        <form class="catalog-form" ${p ? `data-edit-catalog="employees" data-record="${id}" data-revision="${p.revision}"` : 'data-catalog="employees"'}>
        ${input('employee_key', 'Clave laboral', p?.key, 'required maxlength="40"')}
        ${p?.key.startsWith('PENDIENTE-') ? '<p class="notice">La clave actual es provisional. Reemplázala por la clave laboral cuando la tengas.</p>' : ''}
        ${input('name', 'Nombre completo', p?.name, 'required maxlength="200"')}
        ${input('curp', 'CURP', p?.curp, 'required minlength="18" maxlength="18"')}
        ${input('department', 'Departamento', p?.dept, `${p ? '' : 'required'} maxlength="160"`)}
        ${input('job_title', 'Puesto', p?.role, `${p ? '' : 'required'} maxlength="200"`)}
        <label>Grupo<select name="staff_group" required>${['Confianza','Sindicato'].map(g => `<option ${p?.group === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
        ${p ? `<label>Estado<select name="active"><option value="1" ${p.active ? 'selected' : ''}>Activo</option><option value="0" ${!p.active ? 'selected' : ''}>Dado de baja</option></select></label><p>La baja conserva el historial de capacitación y las constancias.</p>` : ''}
        <button class="btn primary" type="submit">Guardar colaborador</button><button class="btn ${p ? '' : 'close'}" type="button" ${p ? `data-person="${id}"` : ''}>Cancelar</button></form>`);
}

function editEdition(id) {
    const c = courses.find(item => item.id === id);
    openDialog(`<h1>Editar edición</h1><h2>${escapeHtml(c.name)}</h2>
        <form class="catalog-form" data-edit-catalog="editions" data-record="${id}" data-revision="${c.revision}">
        <label>Fecha inicial<input class="field" name="start_date" type="date" required value="${c.date}"></label>
        <label>Fecha final<input class="field" name="end_date" type="date" required value="${c.end}"></label>
        <label>Instructor<input class="field" name="instructor" maxlength="200" value="${escapeHtml(c.instructor ?? '')}"></label>
        <label>Duración en horas<input class="field" name="duration_hours" type="number" min="0.01" max="99999.99" step="0.01" value="${c.hours ?? ''}"></label>
        <label>Modalidad de registro<select name="requires_evaluation"><option value="1" ${c.eval ? 'selected' : ''}>Con calificación (0 a 10)</option><option value="0" ${!c.eval ? 'selected' : ''}>Sin calificación (solo asistencia)</option></select></label>
        <p>Las fechas y el instructor corresponden a todos los participantes de esta edición.</p>
        <button class="btn primary" type="submit">Guardar edición</button><button class="btn" type="button" data-course="${id}">Cancelar</button></form>`);
}

function openCourse(id) {
    const course = courses.find(entry => entry.id === id);
    const rows = records.filter(row => row.c === id);
    const hasGrades = rows.some(row => row.g !== null);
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
        ${user.role === 'coordinador' ? `<div class="course-actions"><button class="btn" data-edit-edition="${id}">Editar edición</button>
        <form id="edition-evaluation" class="evaluation-mode" data-record="${id}"><label>Modalidad de registro<select name="evaluation" aria-label="Modalidad de registro"><option value="1" ${course.eval ? 'selected' : ''}>Con calificación (0 a 10)</option><option value="0" ${!course.eval ? 'selected' : ''} ${hasGrades ? 'disabled' : ''}>Sin calificación (solo asistencia)</option></select></label><button class="btn" type="submit">Aplicar modalidad</button></form></div>
        <p class="evaluation-hint">${hasGrades ? 'Ya hay notas guardadas en esta edición. Se conservan sus calificaciones.' : 'La modalidad se aplica a todos los participantes de esta edición. Sin calificación, solo se registra asistencia.'}</p>` : `<p class="notice">${course.eval ? 'Con calificación de 0 a 10.' : 'Sin calificación: registra únicamente la asistencia.'} El coordinador puede cambiar la modalidad.</p>`}
        ${editionIssues(course).length ? `<p class="notice">${editionIssues(course).join(' · ')}. ${user.role === 'coordinador' ? 'Puedes completarlo en Editar edición.' : 'Solicita al coordinador completar los datos.'}</p>` : ''}
        <p>${rows.filter(r => r.attendance === 'sin_capturar').length} asistencias pendientes${course.eval ? ` · ${rows.filter(r => r.g === null).length} calificaciones pendientes` : ''}.</p>
        <div class="notice">${course.eval ? 'Calificaciones de 0 a 10. Se aprueba desde 6. Deja el campo vacío si falta capturar la nota.' : 'Captura la asistencia de esta edición.'}</div>
        <form id="grades" data-edition="${id}">
        ${table(['Participante', 'Asistencia', 'Calificación', 'Resultado'], fields, 'Aún no hay participantes.')}
        ${rows.length ? '<p><button class="btn primary" type="submit">Guardar resultados</button></p>' : ''}</form>`);
}

function catalogPage() {
    const field = (name, label, attributes = 'required') => `<label>${label}<input class="field" name="${name}" ${attributes}></label>`;
    const select = (name, label, options) => `<label>${label}<select name="${name}" required>
        <option value="">Selecciona una opción</option>${options}</select></label>`;
    const evaluation = select('requires_evaluation', 'Modalidad de registro', option('1', 'Con calificación (0 a 10)') + option('0', 'Sin calificación (solo asistencia)'));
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
            select('employee_id', 'Colaborador', people.filter(person => person.active !== false).map(person => option(person.id, person.name + ' · ' + person.key)).join('')) +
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
    $('#main').classList.toggle('matrix-page', route === 'matriz');
    $('#main').classList.toggle('matrix-focused', route === 'matriz' && matrixState.focused);
    $('#crumb').textContent = pages[route] ?? adminPages[route];
    $('#global-search').placeholder = route === 'cursos' ? 'Buscar curso o instructor…' : 'Buscar colaborador o clave…';
    $('#global-search').setAttribute('aria-label', route === 'cursos' ? 'Buscar curso o instructor' : 'Buscar colaborador o clave');
    $('#global-search').value = route === 'cursos' ? courseFilters.query : globalPeopleQuery;
    for (const link of document.querySelectorAll('[data-nav]')) {
        link.classList.toggle('active', link.dataset.nav === route);
        if (link.dataset.nav === route) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    $('#main').innerHTML = screens[route]();
    if (route === 'matriz') updateMatrix();
    if (route === 'colaboradores') filterPeople();
    if (route === 'cursos') filterCourses();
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
    const exportedRecords = route === 'matriz' ? matrixSelection().exportRecords : records;
    for (const row of exportedRecords) {
        const person = peopleById.get(row.p);
        const course = coursesById.get(row.c);
        const result = !course.eval ? 'Sin calificación' : row.g === null ? 'Sin capturar' : row.g >= 6 ? 'Aprobado' : 'No aprobado';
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
    if (button.hasAttribute('data-add-person')) editPerson(null);
    if (button.dataset.editPerson) editPerson(Number(button.dataset.editPerson));
    if (button.dataset.editEdition) editEdition(Number(button.dataset.editEdition));
    if (button.hasAttribute('data-course-reset')) {
        courseFilters = {query: '', mode: '', year: ''};
        render();
        $('#course-search').focus();
    }
    if (button.dataset.matrixPage) {
        const field = button.dataset.matrixPage === 'course' ? 'coursePage' : 'peoplePage';
        matrixState[field] += Number(button.dataset.step);
        updateMatrix();
        document.querySelector(`[data-matrix-page="${button.dataset.matrixPage}"][data-step="${button.dataset.step}"]`)?.focus();
    }
    if (button.dataset.matrixResult) {
        matrixState.result = button.dataset.matrixResult;
        matrixState.peoplePage = 0;
        updateMatrix();
    }
    if (button.hasAttribute('data-matrix-reset')) {
        matrixState = MatrixModel.initial();
        render();
        document.querySelector('[data-matrix-filter="person"]')?.focus();
    }
    if (button.hasAttribute('data-matrix-focus')) {
        matrixState.focused = !matrixState.focused;
        updateMatrix();
        document.querySelector('[data-matrix-focus]')?.focus();
    }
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
$('#login-crystals').innerHTML = saltCrystals();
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
    if (event.target.dataset.matrixFilter && event.target.type !== 'checkbox' && event.target.tagName === 'INPUT') {
        matrixState[event.target.dataset.matrixFilter] = event.target.value.trim();
        matrixState.peoplePage = 0;
        matrixState.coursePage = 0;
        updateMatrix();
    }
    if (event.target.id === 'course-search') {
        courseFilters.query = event.target.value;
        $('#global-search').value = event.target.value;
        filterCourses();
    }
    if (event.target.id === 'people-search') {
        globalPeopleQuery = event.target.value;
        $('#global-search').value = event.target.value;
        filterPeople();
    }
    if (event.target.id !== 'global-search') return;
    if (route === 'cursos') {
        courseFilters.query = event.target.value;
        $('#course-search').value = event.target.value;
        filterCourses();
        return;
    }
    globalPeopleQuery = event.target.value;
    if (route !== 'colaboradores') {
        location.hash = 'colaboradores';
        return;
    }
    $('#people-search').value = event.target.value;
    filterPeople();
});

document.addEventListener('change', async event => {
    const input = event.target;
    if (input.dataset.matrixFilter && (input.tagName === 'SELECT' || input.type === 'checkbox')) {
        matrixState[input.dataset.matrixFilter] = input.type === 'checkbox' ? input.checked : input.value;
        matrixState.peoplePage = 0;
        matrixState.coursePage = 0;
        updateMatrix();
    }
    if (input.id === 'matrix-page-size' || input.id === 'matrix-person-page') {
        if (input.id === 'matrix-page-size') {
            matrixState.pageSize = Number(input.value);
            matrixState.peoplePage = 0;
        } else matrixState.peoplePage = Number(input.value);
        updateMatrix();
        document.querySelector(`#${input.id}`)?.focus();
    }
    if (['group-filter', 'dept-filter', 'status-filter', 'pending-filter'].includes(input.id)) filterPeople();
    if (input.id === 'course-mode' || input.id === 'course-year') {
        courseFilters[input.id === 'course-mode' ? 'mode' : 'year'] = input.value;
        filterCourses();
    }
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
    if (form.id === 'edition-evaluation') {
        event.preventDefault();
        const course = courses.find(c => c.id === Number(form.dataset.record));
        const gradesForm = $('#grades');
        const unsaved = records.filter(r => r.c === course.id).some(r => {
            const raw = gradesForm.elements[`grade-${r.id}`]?.value;
            return (raw ? Number(raw) : null) !== r.g || gradesForm.elements[`attendance-${r.id}`].value !== r.attendance;
        });
        if (unsaved) { toast('Guarda los resultados pendientes antes de cambiar la modalidad.'); return; }
        const button = event.submitter;
        button.disabled = true;
        try {
            await api(`catalog/editions/${course.id}`, 'PUT', {revision: course.revision, start_date: course.date,
                end_date: course.end, instructor: course.instructor, duration_hours: course.hours,
                requires_evaluation: form.elements.evaluation.value});
            await loadTraining();
            if (form.isConnected && $('#detail').open) openCourse(course.id);
            toast('Modalidad guardada.');
        } catch (error) {
            if (error.status === 409) {
                try {
                    await loadTraining();
                    if (form.isConnected && $('#detail').open) openCourse(course.id);
                } catch (refreshError) {
                    toast(refreshError.message);
                    return;
                }
            }
            toast(error.message);
        } finally { button.disabled = false; }
        return;
    }
    if (form.id !== 'grades' && !form.dataset.catalog && !form.dataset.editCatalog) return;
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    const edition = Number(form.dataset.edition);
    let savedPerson = null;
    try {
        if (form.dataset.editCatalog) {
            await api(`catalog/${form.dataset.editCatalog}/${form.dataset.record}`, 'PUT',
                {...Object.fromEntries(new FormData(form)), revision: form.dataset.revision});
            if (form.dataset.editCatalog === 'employees') savedPerson = Number(form.dataset.record);
        } else if (form.dataset.catalog) {
            const saved = await api(`catalog/${form.dataset.catalog}`, 'POST', Object.fromEntries(new FormData(form)));
            if (form.dataset.catalog === 'employees' && $('#detail').open) savedPerson = saved.id;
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
        if (savedPerson && $('#detail').open) profile(savedPerson);
        if (form.dataset.editCatalog === 'editions' && $('#detail').open) openCourse(Number(form.dataset.record));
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
window.matchMedia('(max-width: 600px)').addEventListener('change', updateMatrix);
window.matchMedia('(max-width: 1100px)').addEventListener('change', updateMatrix);
api('session').then(async session => {
    setSession(session);
    if (user) await loadTraining();
}).catch(error => toast(error.message));

'use strict';

const icons={home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',book:'<path d="M12 5v16M3 3h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5v16h-5a4 4 0 0 0-4 2 4 4 0 0 0-4-2H3z"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6"/>',grid:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 13h8M8 17h5"/>',check:'<path d="m5 12 4 4L19 6"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.file}</svg>`;
const navigationIcons = {inicio: 'home', colaboradores: 'users', cursos: 'book', matriz: 'grid', administracion: 'file', importaciones: 'upload', bitacora: 'file'};
Object.assign(icons, {
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="m3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.1 4M6.1 6.1A18 18 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.9-1.9"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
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
const pages = {inicio: 'Inicio', colaboradores: 'Colaboradores', cursos: 'Capacitaciones', matriz: 'Matriz y reportes'};
const adminPages = {};
const secondaryPages = {importaciones: 'Importaciones', bitacora: 'Historial de cambios'};
let user = null;
let csrf = '';
let route = 'inicio';
let people = [];
let courses = [];
let catalog = [];
let records = [];
let auditRequest = 0;
let matrixState = MatrixModel.initial();
let matrixLayout = 'grid';
let courseFilters = {query: '', mode: '', year: '', pending: ''};
let globalPeopleQuery = '';
let openPendingPeople = false;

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
    SearchUI.close();
    ({user, csrf} = session);
    $('#application').hidden = !user;
    $('#login-screen').hidden = Boolean(user);
    $('#login-submit').disabled = false;
    $('#login-status').textContent = '';
    if (!user) {
        document.body.classList.remove('audit-presenting');
        auditState={mode:'course',course:'',person:'',year:'',from:'',to:'',edition:'',department:'',group:'',status:'active',result:'all',page:0,presentation:false};
        clearSirceReview();
        people = [];
        courses = [];
        catalog = [];
        records = [];
        matrixState = MatrixModel.initial();
        coverageState = {year:'',group:'',department:'',query:'',result:'without',page:0,departments:false};
        courseFilters = {query: '', mode: '', year: '', pending: ''};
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
    const navigation = pages;
    $('nav').innerHTML = Object.entries(navigation).map(([id, label]) =>
        `<a href="#${id}" data-nav="${id}"><span class="nav-glyph">${icon(navigationIcons[id])}</span><span class="nav-copy">${label}<small>${({inicio:'Tu panorama de hoy',colaboradores:'Personas e historiales',cursos:'Cursos y resultados',matriz:'Explora y compara'})[id]}</small></span><span class="nav-chevron" aria-hidden="true">›</span></a>`).join('');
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
    return [!course.instructor ? 'Instructor pendiente' : '', !course.hours ? 'Horas pendientes' : ''].filter(Boolean);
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

function pendingOverview() {
    const items = [
        {key:'people', title:'Datos del colaborador', count:people.filter(p=>personIssues(p).length).length, total:people.length, symbol:'users', description:'Clave, CURP, departamento o puesto.', action:'Completar perfiles'},
        {key:'hours', title:'Duración en horas', count:courses.filter(c=>!c.hours).length, total:courses.length, symbol:'clock', description:'Registra las horas de cada capacitación.', action:'Revisar duración'},
        {key:'instructor', title:'Instructor', count:courses.filter(c=>!c.instructor).length, total:courses.length, symbol:'book', description:'Identifica quién impartió el curso.', action:'Completar instructor'},
        {key:'attendance', title:'Asistencia', count:records.filter(r=>r.attendance==='sin_capturar').length, total:records.length, symbol:'check', description:'Confirma la asistencia de los participantes.', action:'Capturar asistencia'},
        {key:'grade', title:'Calificaciones', count:records.filter(r=>r.g===null && courses.some(c=>c.id===r.c && c.eval)).length, total:records.filter(r=>courses.some(c=>c.id===r.c && c.eval)).length, symbol:'file', description:'Completa las notas de cursos con evaluación.', action:'Capturar notas'},
    ];
    const pending=items.filter(i=>i.count), complete=items.filter(i=>!i.count);
    return `<section class="pending-hub" aria-label="Datos por completar"><div class="pending-hub-heading"><div><p class="eyebrow">TU SIGUIENTE PASO</p><h2>${pending.length?'Completa los registros':'Registros al día'}</h2><p>${pending.length?'Cada dato completo mejora el seguimiento de tu equipo.':'No hay datos pendientes en las categorías revisadas.'}</p></div><span class="pending-hub-total">${pending.length?`${pending.length} categorías pendientes`:icon('check')+' Sin pendientes'}</span></div>
        ${pending.length?`<div class="pending-card-grid">${pending.map(item=>{
            const done=item.total-item.count, percent=item.total?Math.round(done*100/item.total):0;
            return `<button class="pending-card" ${item.key==='people'?'data-pending-people':`data-pending-courses="${item.key}"`}><span class="pending-card-top"><span class="pending-card-icon">${icon(item.symbol)}</span><span class="pending-card-number">${item.count}<small>pendiente${item.count===1?'':'s'}</small></span></span><strong>${item.title}</strong><span class="pending-card-description">${item.description}</span><span class="pending-card-track"><span style="width:${percent}%"></span></span><span class="pending-card-progress">${done} de ${item.total} ${item.key==='people'?'perfiles completos':'registros completos'}</span><span class="pending-card-action">${item.action} ${icon('arrow')}</span></button>`;
        }).join('')}</div>`:''}
        ${complete.length?`<div class="pending-complete"><span>Al día</span>${complete.map(i=>`<span>${icon('check')} ${i.title}<small>Sin pendientes</small></span>`).join('')}</div>`:''}</section>`;
}

function home() {
    const evaluated = new Set(courses.filter(course => course.eval).map(course => course.id));
    const stats = [
        [people.length, 'Colaboradores', 'users', 'colaboradores'],
        [courses.length, 'Capacitaciones registradas', 'book', 'cursos'],
        [records.filter(row => row.g === null && evaluated.has(row.c)).length, 'Calificaciones pendientes', 'check', 'cursos'],
        [records.filter(row => row.certificate_id).length, 'Constancias adjuntas', 'file', 'colaboradores'],
    ];
    const tasks = [
        ['cursos', 'check', 'Registrar resultados', 'Captura calificaciones y asistencia'],
        ['colaboradores', 'users', 'Consultar colaboradores', 'Explora el historial y sus constancias'],
        ['cursos', 'book', 'Registrar capacitación', 'Agrega el curso y sus participantes desde Capacitaciones'],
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
            `<a class="stat dashboard-stat stat-${symbol}" href="#${destination}"><span class="stat-icon">${icon(symbol)}</span>
            <div><strong>${count}</strong><span class="stat-label">${label}</span></div>
            <span class="stat-arrow" aria-hidden="true">↗</span></a>`).join('')}</div>
        ${pendingOverview()}
        <section class="work-section"><div class="section-heading"><p class="eyebrow">CONTINÚA DESDE AQUÍ</p>
        <h2>Tu espacio de trabajo</h2></div><div class="quick-links">
        ${tasks.map(([path, symbol, label, description]) =>
            `<a class="quick-link action-card action-${symbol}" href="#${path}"><span class="action-card-icon">${icon(symbol)}</span><div><strong>${label}</strong><small>${description}</small></div><span class="action-card-arrow" aria-hidden="true">↗</span></a>`).join('')}
        </div></section>
        ${coveragePreview()}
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
        <select id="training-filter" aria-label="Filtrar capacitación registrada"><option value="all">Toda la capacitación</option><option value="without">Sin capacitación registrada</option><option value="with">Con asistencia registrada</option></select>
        <select id="training-year" aria-label="Año de capacitación"><option value="">Todo el historial</option>${[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>option(y,y)).join('')}</select>
        <span id="people-count" class="count"></span></div><section class="panel" id="people-table"></section>`;
}

function filterPeople() {
    const query = normalize($('#people-search').value.trim());
    const group = $('#group-filter').value;
    const department = $('#dept-filter').value;
    const status = $('#status-filter').value;
    const pending = $('#pending-filter').value;
    const attended = attendedPeople($('#training-year').value);
    const training = $('#training-filter').value;
    const filtered = people.filter(person => normalize(person.name + ' ' + person.key).includes(query) &&
        (!group || person.group === group) && (!department || person.dept === department) &&
        (status === 'all' || (status === 'inactive' ? person.active === false : person.active !== false)) &&
        (pending !== 'pending' || personIssues(person).length) &&
        (training === 'all' || (training === 'with' ? attended.has(person.id) : !attended.has(person.id))));
    $('#people-table').innerHTML = peopleTable(filtered);
    $('#people-count').textContent = `${filtered.length} colaboradores`;
}

function coursePage() {
    return head('Capacitaciones', 'Registra cada fecha de un curso con sus participantes, asistencia y resultados.', '<button class="btn primary" data-register-training>Registrar capacitación</button>') +
        `<div class="toolbar course-filters"><input class="field" id="course-search" aria-label="Buscar cursos o instructores" placeholder="Buscar curso o instructor…" value="${escapeHtml(courseFilters.query)}">
        <select id="course-mode" aria-label="Filtrar modalidad de cursos"><option value="">Todas las modalidades</option><option value="graded" ${courseFilters.mode === 'graded' ? 'selected' : ''}>Con calificación</option><option value="ungraded" ${courseFilters.mode === 'ungraded' ? 'selected' : ''}>Sin calificación</option></select>
        <select id="course-year" aria-label="Filtrar año de cursos"><option value="">Todos los años</option>${[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>`<option value="${y}" ${courseFilters.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
        <select id="course-pending" aria-label="Filtrar datos pendientes"><option value="">Todos los datos</option>${[['grade','Notas pendientes'],['attendance','Asistencias pendientes'],['hours','Horas pendientes'],['instructor','Instructor pendiente']].map(([v,l])=>`<option value="${v}" ${courseFilters.pending === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="btn" data-course-reset>Limpiar filtros</button><span id="course-count" class="count" role="status" aria-live="polite"></span></div>
        <div class="course-list" id="course-list"></div>`;
}

function filterCourses() {
    if (!$('#course-list')) return;
    const list = courses.filter(c => (courseFilters.kind === 'course' ? normalize(c.name) === normalize(courseFilters.query.trim()) :
        courseFilters.kind === 'instructor' ? normalize(c.instructor ?? '') === normalize(courseFilters.query.trim()) :
        normalize(c.name + ' ' + (c.instructor ?? '')).includes(normalize(courseFilters.query.trim()))) &&
        (!courseFilters.mode || (courseFilters.mode === 'graded' ? Boolean(c.eval) : !c.eval)) &&
        (!courseFilters.year || c.date.startsWith(courseFilters.year)) && (!courseFilters.pending ||
        (courseFilters.pending === 'hours' ? !c.hours : courseFilters.pending === 'instructor' ? !c.instructor :
        records.some(r=>r.c===c.id && (courseFilters.pending === 'grade' ? c.eval && r.g===null : r.attendance==='sin_capturar')))));
    $('#course-count').textContent = `${list.length} de ${courses.length} capacitaciones`;
    $('#course-list').innerHTML = list.map(course => `<section class="panel course">
        <p class="eyebrow">${course.eval ? 'CON CALIFICACIÓN · MÍNIMO 6' : 'SIN CALIFICACIÓN · SOLO ASISTENCIA'}</p>
        <h2>${escapeHtml(course.name)}</h2><p>${editionDates(course)}</p><p>${escapeHtml(course.instructor || 'Instructor pendiente')}</p>
        ${editionIssues(course).length ? `<p class="pending-data">${editionIssues(course).join(' · ')}</p>` : ''}
        <div class="course-bottom"><span class="count">${records.filter(row => row.c === course.id).length} participantes</span>
        <button class="btn" data-course="${course.id}">Ver capacitación →</button></div></section>`).join('') ||
        '<p class="notice">No hay ediciones que coincidan con la búsqueda y los filtros.</p>';
}

function comparisonMatrix() {
    const field = (key, label, placeholder) => `<label>${label}<input class="field" data-matrix-filter="${key}" placeholder="${placeholder}" value="${escapeHtml(matrixState[key])}"></label>`;
    const choices = (key, label, items) => `<label>${label}<select data-matrix-filter="${key}">${items.map(([v,l]) => `<option value="${escapeHtml(v)}" ${String(matrixState[key]) === String(v) ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select></label>`;
    return head('Matriz de capacitación', 'Encuentra a tu equipo y revisa sus resultados sin recorrer toda la tabla.',
        '<button class="btn" id="export">Exportar filtros</button>') +
        `<section class="panel matrix-controls" aria-label="Filtros de la matriz"><div class="audit-compare-courses"><label>Cursos que quieres comparar<select id="compare-course"><option value="">Añadir un curso a la comparación</option>${[...new Set(courses.map(c=>c.name))].sort().filter(n=>!(matrixState.courseNames||[]).includes(n)).map(n=>option(n,n)).join('')}</select></label><div class="audit-compare-chips">${(matrixState.courseNames||[]).map(n=>`<button class="btn" data-compare-remove="${escapeHtml(n)}" aria-label="Quitar ${escapeHtml(n)} de la comparación">${escapeHtml(n)} ×</button>`).join('') || '<small>Sin selección específica: se muestran todos los cursos que coincidan con los filtros.</small>'}</div></div><p id="compare-selection-context" class="audit-note"></p><div class="matrix-filters">
        ${field('person','Colaborador','Nombre o clave laboral')}${field('course','Curso o instructor','Buscar una capacitación')}
        ${choices('group','Grupo',[['','Todos los grupos'],['Confianza','Confianza'],['Sindicato','Sindicato']])}
        </div><details class="matrix-more"><summary>Más filtros</summary><div class="matrix-filters">
        ${choices('department','Departamento',[['','Todos los departamentos'],...[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>[d,d])])}
        ${choices('year','Año',[['','Todos los años'],...[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>[y,y])])}
        ${choices('status','Estado del colaborador',[['active','Activos'],['inactive','Dados de baja'],['all','Todos']])}
        </div></details><div class="matrix-filter-bottom"><label class="matrix-check"><input type="checkbox" data-matrix-filter="enrolled" ${matrixState.enrolled ? 'checked' : ''}> Solo colaboradores con cursos en la selección</label>
        <button class="text-button" data-matrix-reset>Restablecer filtros</button></div></section>
        <div class="matrix-display-bar"><div class="matrix-layout" role="group" aria-label="Visualización de la matriz"><button class="btn" data-matrix-layout="grid" aria-pressed="${matrixLayout==='grid'}">${icon('grid')} Matriz visual</button><button class="btn" data-matrix-layout="people" aria-pressed="${matrixLayout==='people'}">${icon('users')} Por persona</button></div><span>Selecciona un resultado para consultar la capacitación</span></div>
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
    if ($('#compare-selection-context')) $('#compare-selection-context').textContent=[matrixState.department||'Todos los departamentos',matrixState.group||'Todos los grupos',matrixState.year||'Todo el historial',({active:'Activos',inactive:'Dados de baja',all:'Todos los estados'})[matrixState.status],matrixState.courseNames?.length?matrixState.courseNames.length+(matrixState.courseNames.length===1?' curso elegido':' cursos elegidos'):'Todos los cursos del filtro'].join(' · ');
    matrixState.peoplePage = data.peoplePage;
    matrixState.coursePage = data.coursePage;
    $('#main').classList.toggle('matrix-focused', matrixState.focused);
    const start = data.coursePage * matrixState.courseSize;
    const personStart = data.peoplePage * matrixState.pageSize;
    const pager = (type, page, pages, label) => `<div class="matrix-pager"><button class="btn" data-matrix-page="${type}" data-step="-1" aria-label="${label} anteriores" ${page === 0 ? 'disabled' : ''}>Anterior</button><span>${label} <b>${page + 1}</b> de ${pages}</span><button class="btn" data-matrix-page="${type}" data-step="1" aria-label="${label} siguientes" ${page + 1 >= pages ? 'disabled' : ''}>Siguiente</button></div>`;
    const columns = ['Colaborador', ...data.visibleCourses.map((c,index)=>`<span class="matrix-course-index">CURSO ${String(start+index+1).padStart(2,'0')}</span><button class="matrix-course" data-course="${c.id}" title="Abrir edición de ${escapeHtml(c.name)}">${escapeHtml(c.name)}</button><small>${editionDates(c)}</small><small>${c.eval ? 'Con calificación' : 'Solo asistencia'}</small>`)];
    const rows = data.visiblePeople.map(p=>`<tr><th scope="row"><button class="matrix-person" data-person="${p.id}"><span class="matrix-avatar">${escapeHtml(initials(p.name))}</span><span>${escapeHtml(p.name)}<small>${escapeHtml(p.key.startsWith('PENDIENTE-') ? 'Clave pendiente' : p.key)} · ${escapeHtml(p.group)}</small></span></button></th>${data.visibleCourses.map(c=>{
        const r = data.byPair.get(`${p.id}-${c.id}`);
        if (!r) return '<td><span class="matrix-empty" title="Sin inscripción en esta edición">—</span></td>';
        const tone = c.eval ? r.g===null?'pending':r.g>=6?'passed':'failed' : r.attendance==='asistio'?'attendance':r.attendance==='no_asistio'?'failed':'pending';
        const content = c.eval ? `<strong class="matrix-score">${r.g===null?'…':r.g}<small>${r.g===null?'Por capturar':'/ 10'}</small></strong><span>${r.g===null?'Nota pendiente':r.g>=6?'Aprobado':'No aprobado'}</span>` : `${icon(r.attendance==='asistio'?'check':'clock')}<span>${attendance[r.attendance]}</span><small>Solo asistencia</small>`;
        return `<td><button class="matrix-cell matrix-tone-${tone} ${MatrixModel.matches(r,c,matrixState.result) ? '' : 'matrix-muted'}" data-course="${c.id}" aria-label="Abrir ${escapeHtml(c.name)} para consultar a ${escapeHtml(p.name)}">${content}</button></td>`;
    }).join('')}</tr>`);
    const personCards = data.visiblePeople.map(p=>`<article class="matrix-person-panel"><button class="matrix-person" data-person="${p.id}"><span class="matrix-avatar">${escapeHtml(initials(p.name))}</span><span>${escapeHtml(p.name)}<small>${escapeHtml(p.group)} · ${escapeHtml(p.key.startsWith('PENDIENTE-')?'Clave pendiente':p.key)}</small></span><span class="matrix-profile-arrow">↗</span></button><div class="matrix-person-results">${data.visibleCourses.map(c=>{
        const row=data.byPair.get(`${p.id}-${c.id}`);
        const tone=!row?'empty':c.eval?(row.g===null?'pending':row.g>=6?'passed':'failed'):row.attendance==='asistio'?'attendance':row.attendance==='no_asistio'?'failed':'pending';
        return `<${row?'button':'div'} ${row?`data-course="${c.id}"`:''} class="matrix-person-result matrix-tone-${tone}"><span>${escapeHtml(c.name)}<small>${editionDates(c)}</small></span><b>${!row?'Sin inscripción':c.eval?(row.g===null?'Nota pendiente':row.g+' / 10'):attendance[row.attendance]}</b></${row?'button':'div'}>`;
    }).join('')}</div></article>`).join('');
    $('#matrix-view').innerHTML = `<div class="matrix-insights" role="status" aria-live="polite">${[[data.filteredPeople.length,'Colaboradores','users','cyan'],[data.total,'Participaciones','book','violet'],[data.pending,'Notas pendientes','clock','amber'],[data.ungraded,'Solo asistencia','check','mint']].map(([n,l,i,t])=>`<div class="matrix-insight ${t}"><span>${icon(i)}</span><div><strong>${n}</strong><small>${l}</small></div></div>`).join('')}</div>
        <section class="panel matrix-panel"><div class="matrix-section-head"><p>Ediciones ${data.filteredCourses.length ? start + 1 : 0}–${Math.min(start+matrixState.courseSize,data.filteredCourses.length)} de ${data.filteredCourses.length}<small>Selecciona un curso o un resultado para abrir su edición.</small></p><button class="btn" data-matrix-focus>${matrixState.focused ? 'Mostrar filtros' : 'Ampliar vista'}</button><label class="matrix-course-jump">Saltar a cursos<select id="matrix-course-jump" aria-label="Saltar a grupo de cursos">${Array.from({length:data.coursePages},(_,i)=>`<option value="${i}" ${i===data.coursePage?'selected':''}>${i*matrixState.courseSize+1}–${Math.min((i+1)*matrixState.courseSize,data.filteredCourses.length)} de ${data.filteredCourses.length}</option>`).join('')}</select></label>${pager('course',data.coursePage,data.coursePages,'Grupo de cursos')}</div>
        ${!data.filteredCourses.length ? '<p class="empty">No hay cursos que coincidan con los filtros.</p>' : matrixLayout==='people' ? `<div class="matrix-person-panels">${personCards || '<p class="empty">No hay colaboradores en la selección.</p>'}</div>` : `<div class="matrix-scroll"><table class="compact-matrix" style="--matrix-columns:${data.visibleCourses.length}"><thead><tr>${columns.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${columns.length}" class="empty">No hay colaboradores que coincidan. Puedes restablecer los filtros o desactivar “Solo colaboradores con cursos”.</td></tr>`}</tbody></table></div>`}
        <div class="matrix-section-head matrix-footer"><p>Colaboradores ${data.filteredPeople.length ? personStart+1 : 0}–${Math.min(personStart+matrixState.pageSize,data.filteredPeople.length)} de ${data.filteredPeople.length}</p>
        <label>Filas<select id="matrix-page-size" aria-label="Colaboradores por página">${[6,12,24].map(n=>`<option ${matrixState.pageSize === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Página<select id="matrix-person-page" aria-label="Ir a página de colaboradores">${Array.from({length:data.peoplePages},(_,i)=>`<option value="${i}" ${data.peoplePage === i ? 'selected' : ''}>${i+1}</option>`).join('')}</select></label>${pager('people',data.peoplePage,data.peoplePages,'Página')}</div></section><p class="matrix-legend">— Sin inscripción · Las notas vacías siguen pendientes. Los cursos sin calificación se controlan por asistencia. La exportación incluye todos los resultados de los filtros, sin limitarse a la página visible.</p>`;
    for (const button of document.querySelectorAll('[data-matrix-result]')) button.setAttribute('aria-pressed', String(button.dataset.matrixResult === matrixState.result));
}

function openDialog(markup) {
    SearchUI.close();
    $('#detail-status').textContent = '';
    $('#detail-body').innerHTML = markup;
    if (!$('#detail').open) $('#detail').showModal();
    SearchUI.refresh();
}

function profile(id, tab = 'courses') {
    const person = people.find(entry => entry.id === id);
    const rows = records.filter(row => row.p === id);
    const tabs = [['courses', 'Capacitaciones'], ['docs', 'Constancias']].map(([key, label]) =>
        `<button class="${key === tab ? 'active' : ''}" data-profile-tab="${key}" data-id="${id}">${label}</button>`).join('');
    const metadata = [['Clave', person.key.startsWith('PENDIENTE-') ? '' : person.key], ['CURP', person.curp], ['Departamento', person.dept], ['Grupo', person.group], ['Puesto', person.role], ['Estado', person.active === false ? 'Dado de baja' : 'Activo']]
        .map(([label, value]) => `<div><span>${label}</span>${escapeHtml(value || 'Pendiente de completar')}</div>`).join('');
    const content = tab === 'courses'
        ? table(['Curso', 'Fecha', 'Horas', 'Asistencia', 'Resultado'], rows.map(row => {
            const course = courses.find(entry => entry.id === row.c);
            return `<tr><td>${escapeHtml(course.name)}</td><td>${editionDates(course)}</td><td>${escapeHtml(course.hours ?? 'Pendientes')}</td><td>${attendance[row.attendance]}</td><td>${badge(row, course)}</td></tr>`;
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
        <div class="profile-meta">${metadata}</div><p>${rows.filter(r=>r.attendance==='asistio').length} asistencias registradas · ${rows.filter(r=>r.attendance==='asistio').reduce((sum,r)=>sum+Number(courses.find(c=>c.id===r.c)?.hours || 0),0)} horas registradas. Las horas pendientes no se incluyen.</p><div class="tabs">${tabs}</div>${content}`);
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
    openDialog(`<h1>Editar capacitación</h1><h2>${escapeHtml(c.name)}</h2>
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
    openDialog(`<p class="eyebrow">CAPACITACIÓN REGISTRADA</p><h1>${escapeHtml(course.name)}</h1>
        <p>${editionDates(course)} ${escapeHtml(course.instructor ?? '')}</p>
        <p><button class="btn" data-enroll-training="${id}">Agregar participantes</button></p>
        ${user.role === 'coordinador' ? `<div class="course-actions"><button class="btn" data-edit-edition="${id}">Editar capacitación</button>
        <form id="edition-evaluation" class="evaluation-mode" data-record="${id}"><label>Modalidad de registro<select name="evaluation" aria-label="Modalidad de registro"><option value="1" ${course.eval ? 'selected' : ''}>Con calificación (0 a 10)</option><option value="0" ${!course.eval ? 'selected' : ''} ${hasGrades ? 'disabled' : ''}>Sin calificación (solo asistencia)</option></select></label><button class="btn" type="submit">Aplicar modalidad</button></form></div>
        <p class="evaluation-hint">${hasGrades ? 'Ya hay notas guardadas en esta edición. Se conservan sus calificaciones.' : 'La modalidad se aplica a todos los participantes de esta edición. Sin calificación, solo se registra asistencia.'}</p>` : `<p class="notice">${course.eval ? 'Con calificación de 0 a 10.' : 'Sin calificación: registra únicamente la asistencia.'} El coordinador puede cambiar la modalidad.</p>`}
        ${editionIssues(course).length ? `<p class="notice">${editionIssues(course).join(' · ')}. ${user.role === 'coordinador' ? 'Puedes completar las horas y el instructor en Editar capacitación.' : 'Solicita al coordinador completar los datos.'}</p>` : ''}
        <p>${rows.filter(r => r.attendance === 'sin_capturar').length} asistencias pendientes${course.eval ? ` · ${rows.filter(r => r.g === null).length} calificaciones pendientes` : ''}.</p>
        <div class="notice">${course.eval ? 'Calificaciones de 0 a 10. Se aprueba desde 6. Deja el campo vacío si falta capturar la nota.' : 'Captura la asistencia de esta edición.'}</div>
        <form id="grades" data-edition="${id}"><p><button class="btn" type="button" data-all-attended>Marcar todos como asistieron</button> <small>Revisa las excepciones antes de guardar.</small></p>
        ${table(['Participante', 'Asistencia', 'Calificación', 'Resultado'], fields, 'Aún no hay participantes.')}
        ${rows.length ? '<p><button class="btn primary" type="submit">Guardar resultados</button></p>' : ''}</form>`);
}

function administration() {
    return head('Administración', 'Herramientas de apoyo para el coordinador.') + `<div class="course-list">
        <section class="panel course"><h2>Historial de cambios</h2><p>Consulta quién creó o modificó los registros. Se conserva la trazabilidad.</p><a class="btn" href="#bitacora">Ver historial</a></section>
        <section class="panel course"><h2>Importaciones</h2><p>Consulta las cargas anteriores o utiliza una carga masiva cuando sea necesario. Para el registro cotidiano usa Capacitaciones.</p><a class="btn" href="#importaciones">Abrir importaciones</a></section></div>`;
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
    SearchUI.close();
    if (!user) return;
    const screens = {inicio: home, colaboradores: collaborators, cursos: coursePage, matriz: matrix, 'sin-capacitacion': coveragePage};
    const hash = location.hash.slice(1);
    route = Object.hasOwn(screens, hash) ? hash : 'inicio';
    $('#main').classList.toggle('matrix-page', route === 'matriz');
    $('#main').classList.toggle('matrix-focused', route === 'matriz' && auditState.mode === 'compare' && matrixState.focused);
    $('#crumb').textContent = pages[route] ?? adminPages[route] ?? secondaryPages[route] ?? (route === 'sin-capacitacion' ? 'Seguimiento del equipo' : 'Administración');
    $('#global-search').placeholder = route === 'cursos' ? 'Buscar curso o instructor…' : 'Buscar colaborador o clave…';
    $('#global-search').setAttribute('aria-label', route === 'cursos' ? 'Buscar curso o instructor' : 'Buscar colaborador o clave');
    $('#global-search').value = route === 'cursos' ? courseFilters.query : globalPeopleQuery;
    for (const link of document.querySelectorAll('[data-nav]')) {
        link.classList.toggle('active', link.dataset.nav === (['bitacora', 'importaciones', 'catalogos'].includes(route) ? 'administracion' : route));
        if (link.dataset.nav === (['bitacora', 'importaciones', 'catalogos'].includes(route) ? 'administracion' : route)) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    $('#main').innerHTML = screens[route]();
    document.body.classList.toggle('audit-presenting',route==='matriz'&&auditState.mode!=='compare'&&auditState.presentation);
    if (route === 'matriz') { updateMatrix(); updateAudit(); }
    if (route === 'colaboradores') {
        if (openPendingPeople) { $('#pending-filter').value='pending'; $('#status-filter').value='all'; openPendingPeople=false; }
        filterPeople();
    }
    if (route === 'sin-capacitacion') filterCoverage();
    if (route === 'cursos') filterCourses();
    SearchUI.refresh();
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
    if (button.hasAttribute('data-pending-people')) { openPendingPeople=true; globalPeopleQuery=''; if (location.hash==='#colaboradores') render(); else location.hash='colaboradores'; }
    if (button.dataset.pendingCourses) { courseFilters={query:'',mode:'',year:'',pending:button.dataset.pendingCourses}; if (location.hash==='#cursos') render(); else location.hash='cursos'; }
    if (button.hasAttribute('data-register-training')) registerTraining();
    if (button.dataset.enrollTraining) registerTraining(Number(button.dataset.enrollTraining));
    if (button.hasAttribute('data-all-attended')) $('#grades').querySelectorAll('select[name^="attendance-"]').forEach(s => { s.value = 'asistio'; });
    if (button.hasAttribute('data-add-person')) editPerson(null);
    if (button.dataset.editPerson) editPerson(Number(button.dataset.editPerson));
    if (button.dataset.editEdition) editEdition(Number(button.dataset.editEdition));
    if (button.hasAttribute('data-course-reset')) {
        courseFilters = {query: '', mode: '', year: '', pending: ''};
        render();
        $('#course-search').focus();
    }
    if (button.dataset.matrixLayout) { matrixLayout=button.dataset.matrixLayout; render(); document.querySelector(`[data-matrix-layout="${matrixLayout}"]`)?.focus(); }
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
        if (event.target.dataset.matrixFilter === 'course') matrixState.courseKind=SearchUI.choice(event.target)?.kind;
        matrixState.peoplePage = 0;
        matrixState.coursePage = 0;
        updateMatrix();
    }
    if (event.target.id === 'course-search') {
        courseFilters.query = event.target.value;
        courseFilters.kind = SearchUI.choice(event.target)?.kind;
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
        courseFilters.kind = SearchUI.choice(event.target)?.kind;
        $('#course-search').value = event.target.value;
        filterCourses();
        return;
    }
    globalPeopleQuery = event.target.value;
    if (route !== 'colaboradores') {
        if (!SearchUI.choice(event.target)) return;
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
    if (input.id === 'matrix-course-jump') { matrixState.coursePage=Number(input.value);updateMatrix();$('#matrix-course-jump').focus(); }
    if (input.id === 'matrix-page-size' || input.id === 'matrix-person-page') {
        if (input.id === 'matrix-page-size') {
            matrixState.pageSize = Number(input.value);
            matrixState.peoplePage = 0;
        } else matrixState.peoplePage = Number(input.value);
        updateMatrix();
        document.querySelector(`#${input.id}`)?.focus();
    }
    if (['group-filter', 'dept-filter', 'status-filter', 'pending-filter', 'training-filter', 'training-year'].includes(input.id)) filterPeople();
    if (['course-mode', 'course-year', 'course-pending'].includes(input.id)) {
        courseFilters[{'course-mode':'mode','course-year':'year','course-pending':'pending'}[input.id]] = input.value;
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

$('#detail').addEventListener('close', () => { SearchUI.close(); $('#detail-body').replaceChildren(); });
window.addEventListener('hashchange', render);
window.matchMedia('(max-width: 600px)').addEventListener('change', updateMatrix);
window.matchMedia('(max-width: 1100px)').addEventListener('change', updateMatrix);
api('session').then(async session => {
    setSession(session);
    if (user) await loadTraining();
}).catch(error => toast(error.message));

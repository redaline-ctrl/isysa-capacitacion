'use strict';

let sirceReview = null;
let sirceChoices = null;
let sirceRequest = 0;
const sirceSources = {employees: 'Padrón', confidence: 'Confianza', union: 'Sindicato'};

function clearSirceReview() {
    sirceReview = null;
    sirceChoices = null;
    sirceRequest++;
}

function sircePage() {
    return head('Importaciones SIRCE', 'Carga uno o varios Excel. Los cursos se vinculan al padrón existente por CURP.') + `
        <section class="panel course sirce-panel">
            <form class="catalog-form" id="sirce-upload">
                <p>Se lee únicamente la primera hoja. El aprovechamiento se interpreta sobre 100 y se convierte a la escala de 0 a 10. Las celdas vacías quedan pendientes.</p>
                <label>Base de colaboradores (opcional)<input type="file" name="employees" accept=".xls,.xlsx"></label>
                <label>Reporte de Confianza<input type="file" name="confidence" accept=".xls,.xlsx"></label>
                <label>Reporte de Sindicato<input type="file" name="union" accept=".xls,.xlsx"></label>
                <button class="btn primary" type="submit">Preparar revisión</button>
                <span role="status" id="sirce-status"></span>
            </form>
        </section>
        <section class="panel course sirce-panel">
            <label for="sirce-history">Lotes recientes</label>
            <select id="sirce-history"><option value="">Selecciona un lote</option></select>
            <button class="btn" id="sirce-open" type="button">Abrir lote</button>
        </section>
        <div id="sirce-review">${sirceReview ? sirceReviewMarkup() : ''}</div>`;
}

async function loadSirceHistory() {
    try {
        const batches = await api('imports');
        const select = $('#sirce-history');
        if (!select) return;
        select.innerHTML = '<option value="">Selecciona un lote</option>' + batches.map(batch =>
            option(batch.id, `#${batch.id} · ${batch.created_at} · ${batch.status === 'confirmado' ? 'Confirmado' : 'En revisión'}`)).join('');
        select.value = sirceReview?.id ?? '';
    } catch (error) {
        if ($('#sirce-status')) $('#sirce-status').textContent = error.message;
    }
}

async function openSirceBatch(id) {
    const request = ++sirceRequest;
    const review = await api(`imports/${id}`);
    if (request !== sirceRequest || user?.role !== 'coordinador') return;
    sirceReview = review;
    sirceChoices = {
        rows: new Set(review.training?.filter(row => row.selected).map(row => row.id)),
        identities: Object.fromEntries((review.training ?? [])
            .filter(row => !row.values.CURP && row.effective_curp)
            .map(row => [row.id, row.effective_curp])),
        sessions: Object.fromEntries(Object.entries(review.sessions ?? {}).map(([key, item]) => [key, {
            course: item.course_id ? String(item.course_id) : item.requires_catalog_choice ? '' : 'new',
            edition: item.proposal ? String(item.proposal.edition_id ?? 'new') : '',
            evaluation: item.proposal?.evaluation ? '1' : '',
        }])),
        filter: 'pending',
    };
    if ($('#sirce-review')) {
        $('#sirce-review').innerHTML = sirceReviewMarkup();
        updateSirceSelection();
    }
}

function sirceReviewMarkup() {
    const review = sirceReview;
    const files = Object.entries(review.sources).map(([key, source]) =>
        `<small class="sirce-source">${sirceSources[key]} · ${escapeHtml(source.filename)}${source.sheet ? ' · ' + escapeHtml(source.sheet) : ''}</small>`).join('');
    const header = `<section class="panel course sirce-panel"><h2>Lote #${review.id}</h2>
        ${review.parent_batch ? `<p>Recuperación de cursos del lote #${review.parent_batch}</p>` : ''}${files}</section>`;
    if (review.status === 'confirmado') {
        const total = review.summary;
        const excluded = review.excluded.map(row => `<tr>
            <td>${sirceSources[row.source]} · ${row.row}</td><td>${escapeHtml(row.label)}</td>
            <td>${escapeHtml(row.curp)}</td><td>${escapeHtml(row.reason || (row.status === 'conflicto' ? 'Conflicto' : 'Excluida'))}</td></tr>`);
        return header + `<section class="panel course sirce-panel"><h2>Importación confirmada</h2>
            <p>${total.employees_created + (total.padron_additions ?? 0)} colaboradores, ${total.courses_created} cursos y ${total.editions_created} ediciones creados.</p>
            <p>${total.participations_created} participaciones nuevas y ${total.participations_existing} vinculadas a registros existentes.</p>
            <p>${total.training_excluded} filas de capacitación excluidas y ${total.employee_conflicts} conflictos en el padrón.</p>
            ${total.training_excluded ? '<button class="btn primary" id="sirce-recover" type="button">Revisar cursos excluidos</button><p id="sirce-recover-status" role="status"></p>' : ''}
            </section>
            <details class="panel course sirce-panel"><summary>Filas excluidas o con conflicto</summary>
            ${table(['Reporte y fila', 'Registro', 'CURP', 'Estado'], excluded, 'Todas las filas válidas quedaron vinculadas.')}
            </details>`;
    }
    const newEmployees = review.employees.filter(row => row.state === 'new').length;
    const employeeRows = review.employees.map(row => `<tr>
        <td>${row.row}</td><td>${escapeHtml(row.values.Clave)}</td><td>${escapeHtml(row.values.Nombre)}</td>
        <td>${escapeHtml(row.values.CURP)}</td><td>${escapeHtml(row.values.Grupo)} · ${escapeHtml(row.values.Departamento)}</td>
        <td>${({new: 'Alta', existing: 'Existe', conflict: 'Conflicto'})[row.state]}</td>
        <td>${escapeHtml(row.issues.join(' · '))}</td></tr>`);
    const sessions = Object.entries(review.sessions);
    const sessionCard = ([key, session]) => `<section class="panel course sirce-panel"
        data-sirce-session="${key}">
        <div><strong>${escapeHtml(session.name)}</strong>
        <p>${session.start} al ${session.end} · ${escapeHtml(session.group)}${session.instructor ? ' · ' + escapeHtml(session.instructor) : ''}</p></div>
        ${session.review_reason ? `<p>${escapeHtml(session.review_reason)}</p>` : ''}
        <div class="sirce-session" data-sirce-controls="${key}">${sirceDestination(key)}</div>
        </section>`;
    const known = Object.entries(review.identities).map(([curp, person]) => option(curp, `${person.name} · ${person.group}`)).join('');
    const trainingRows = review.training.map(sirceTrainingRow);
    return header + `
        <form id="sirce-confirm" class="panel course sirce-panel">
            <h2>Resumen de la importación</h2>
            <p id="sirce-count" role="status"></p>
            <p id="sirce-edition-count"></p>
            <button class="btn primary" type="submit">Confirmar registros listos</button>
            <p id="sirce-confirm-status" role="status"></p>
        </form>
        <details class="panel course sirce-panel">
            <summary>Padrón · ${newEmployees} altas propuestas · ${review.employees.filter(row => row.state === 'conflict').length} conflictos</summary>
            ${table(['Fila', 'Clave', 'Nombre', 'CURP', 'Grupo y departamento', 'Estado', 'Observaciones'], employeeRows, 'Sin filas en el padrón.')}
        </details>
        <section class="panel course sirce-panel sirce-table">
            <h2>Participaciones</h2>
            <p>La revisión muestra las filas pendientes. Los registros listos quedan seleccionados para la confirmación.</p>
            <label>Mostrar <select id="sirce-filter">
                ${[['pending', 'Pendientes'], ['all', 'Todas'], ['issues', 'Con observaciones'], ['included', 'Listas']]
                    .map(([value, label]) => `<option value="${value}" ${sirceChoices.filter === value ? 'selected' : ''}>${label}</option>`).join('')}
            </select></label>
            <datalist id="sirce-identities">${known}</datalist>
            ${table(['Incluir', 'Reporte y fila', 'Curso y fechas', 'Colaborador', 'Observaciones'], trainingRows, 'Sin participaciones en los reportes.')}
        </section>
        <section id="sirce-edition-review" class="panel course sirce-panel" hidden>
            <h2>Ediciones por revisar</h2>
            <p>Elige el destino de estos grupos si quieres incluirlos en esta confirmación.</p>
            ${sessions.filter(([, item]) => item.review_reason).map(sessionCard).join('')}
        </section>
        <details id="sirce-edition-proposals" class="panel course sirce-panel" hidden>
            <summary>Ver ediciones propuestas</summary>
            <p>Las ediciones nuevas se preparan para capturar calificaciones. Puedes indicar aquí si alguna no se evalúa.</p>
            ${sessions.filter(([, item]) => !item.review_reason).map(sessionCard).join('')}
        </details>`;
}

function sirceTrainingRow(row) {
    const value = row.values;
    const identified = sirceReview.identities[value.CURP];
    const continuation = row.continuation;
    const inherited = continuation ? `<small class="sirce-source">Colaborador del bloque · fila ${continuation.row}</small>` : '';
    const manual = sirceChoices.identities[row.id] ?? '';
    const differentName = row.issues.includes('Nombre distinto al padrón para esta CURP');
    const reportedName = differentName
        ? `<small class="sirce-source">Reporte: ${escapeHtml(value.Nombre_SIRCE || continuation?.name)}</small>` : '';
    const identity = value.CURP || !row.usable
        ? `${escapeHtml(identified?.name ?? value.Nombre_SIRCE)}<small class="sirce-source">${escapeHtml(value.CURP)}</small>${reportedName}`
        : `<input class="field" type="text" maxlength="18" list="sirce-identities" data-sirce-curp="${row.id}"
            aria-label="CURP de ${sirceSources[row.source]}, fila ${row.row}" placeholder="Selecciona CURP" value="${escapeHtml(manual)}">
            <small class="sirce-source" data-sirce-person="${row.id}"></small>
            ${inherited}${reportedName}`;
    return `<tr data-sirce-row="${row.id}">
        <td><input type="checkbox" data-sirce-include="${row.id}" aria-label="Incluir ${sirceSources[row.source]}, fila ${row.row}"
            ${sirceChoices.rows.has(row.id) ? 'checked' : ''} ${!row.usable || (!value.CURP && !sirceReview.identities[manual]) ? 'disabled' : ''}></td>
        <td>${sirceSources[row.source]} · ${row.row}</td>
        <td>${escapeHtml(value.Curso_original)}<small class="sirce-source">${escapeHtml(value.Inicio)} al ${escapeHtml(value.Fin)}</small></td>
        <td>${identity}</td><td><small class="sirce-issues">${escapeHtml(row.issues.join(' · ')) || (continuation ? 'Curso del mismo colaborador' : 'Coincidencia por CURP')}</small>
        ${value.Calificacion != null ? `<small class="sirce-source">Calificación: ${escapeHtml(value.Calificacion)} / 10 (origen: ${escapeHtml(value.Calificacion_original)} / 100)</small>` : ''}
        <small class="sirce-source" data-sirce-existing></small></td>
        </tr>`;
}

function sirceOption(value, label, selected) {
    return `<option value="${escapeHtml(value)}" ${String(value) === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
}

function sirceDestination(key) {
    const session = sirceReview.sessions[key];
    const choice = sirceChoices.sessions[key];
    if (session.prior_edition) {
        const edition = sirceReview.editions.find(item => item.id === session.prior_edition);
        return `<p>Edición vinculada en una importación anterior · #${session.prior_edition} · ${escapeHtml(edition?.start_date)}</p>`;
    }
    const courseOptions = sirceReview.courses.map(course => sirceOption(course.id, course.name, choice.course)).join('');
    const editions = sirceReview.editions.filter(item => String(item.course_id) === choice.course);
    const editionOptions = editions.map(item => {
        const instructor = item.instructor ? ' · ' + item.instructor : '';
        const match = item.start_date === session.start && item.end_date === session.end ? ' · mismas fechas' : '';
        return sirceOption(item.id, `#${item.id} · ${item.start_date} a ${item.end_date}${instructor}${match}`, choice.edition);
    }).join('');
    return `<label>Curso del catálogo<select data-sirce-course="${key}">
        ${session.requires_catalog_choice ? sirceOption('', 'Elige un curso existente', choice.course) :
            session.course_id ? '' : sirceOption('new', 'Crear ' + session.catalog_name, choice.course)}${courseOptions}
        </select></label>
        <label>Edición de destino<select data-sirce-edition="${key}">
        ${sirceOption('', 'Elige una opción', choice.edition)}${editionOptions}${sirceOption('new', 'Crear edición con las fechas del reporte', choice.edition)}
        </select></label>
        ${choice.edition === 'new' ? `<label>¿Requiere evaluación?<select data-sirce-eval="${key}">
        ${sirceOption('', 'Elige una opción', choice.evaluation)}${sirceOption('1', 'Sí', choice.evaluation)}
        ${sirceOption('0', 'No', choice.evaluation)}</select></label>` : ''}`;
}

function sirceReady(key) {
    if (sirceReview.sessions[key]?.prior_edition) return true;
    const choice = sirceChoices.sessions[key];
    return Boolean(choice?.course && choice.edition && (choice.edition !== 'new' || choice.evaluation !== ''));
}

function updateSirceSelection() {
    if (!sirceReview?.training || !$('#sirce-count')) return;
    const included = new Set();
    const readySessions = new Set();
    const planned = new Set();
    let ready = 0;
    let existing = 0;
    for (const row of sirceReview.training) {
        const node = document.querySelector(`[data-sirce-row="${row.id}"]`);
        const checked = sirceChoices.rows.has(row.id);
        if (checked) included.add(row.session_key);
        const rowReady = checked && sirceReady(row.session_key);
        if (rowReady) {
            ready++;
            readySessions.add(row.session_key);
        }
        const session = sirceReview.sessions[row.session_key];
        const edition = session?.prior_edition ?? sirceChoices.sessions[row.session_key]?.edition;
        const curp = row.values.CURP || sirceChoices.identities[row.id];
        const destination = edition && edition !== 'new' ? edition : row.session_key;
        const enrollment = `${destination}:${curp}`;
        const enrolled = sirceReview.existing[edition]?.includes(curp) || planned.has(enrollment);
        if (rowReady) planned.add(enrollment);
        if (rowReady && enrolled) existing++;
        node.querySelector('[data-sirce-existing]').textContent = checked && !rowReady ? 'Edición pendiente' :
            enrolled ? 'Ya inscrito en la edición elegida' : '';
        const filter = sirceChoices.filter;
        node.hidden = (filter === 'pending' && rowReady) || (filter === 'issues' && !row.issues.length) ||
            (filter === 'included' && !rowReady);
        const identity = node.querySelector('[data-sirce-person]');
        if (identity) {
            const curp = sirceChoices.identities[row.id];
            const known = sirceReview.identities[curp];
            const mismatch = known && known.group.toUpperCase() !== row.values.Grupo_archivo;
            identity.textContent = known
                ? `${known.name} · ${known.group}${mismatch ? ' · Grupo distinto al reporte' : ''}`
                : (curp ? 'CURP sin coincidencia' : '');
        }
    }
    for (const node of document.querySelectorAll('[data-sirce-session]')) {
        node.hidden = !included.has(node.dataset.sirceSession);
    }
    $('#sirce-edition-review').hidden = ![...included].some(key => sirceReview.sessions[key].review_reason);
    $('#sirce-edition-proposals').hidden = ![...included].some(key => !sirceReview.sessions[key].review_reason);
    const newEmployees = sirceReview.employees.filter(row => row.state === 'new').length;
    $('#sirce-count').textContent = `${newEmployees} altas de colaboradores · ${ready - existing} participaciones nuevas · ${existing} ya inscritas · ${sirceReview.training.length - ready} pendientes`;
    const newEditions = [...readySessions].filter(key => sirceChoices.sessions[key].edition === 'new').length;
    $('#sirce-edition-count').textContent = newEditions ? `Se crearán ${newEditions} ediciones.` : '';
    $('#sirce-confirm button').disabled = !newEmployees && !ready;
}

function setSirceIdentity(input) {
    const id = Number(input.dataset.sirceCurp);
    const curp = input.value.trim().toUpperCase();
    sirceChoices.identities[id] = curp;
    const check = document.querySelector(`[data-sirce-include="${id}"]`);
    check.disabled = !Object.hasOwn(sirceReview.identities, curp);
    if (check.disabled) {
        check.checked = false;
        sirceChoices.rows.delete(id);
    }
    updateSirceSelection();
}

document.addEventListener('input', event => {
    if (event.target.dataset.sirceCurp) setSirceIdentity(event.target);
});

document.addEventListener('change', event => {
    if (!sirceChoices) return;
    const field = event.target;
    const {sirceInclude, sirceCourse, sirceEdition, sirceEval} = field.dataset;
    if (field.id === 'sirce-filter') sirceChoices.filter = field.value;
    if (sirceInclude) {
        const id = Number(sirceInclude);
        if (field.checked) sirceChoices.rows.add(id);
        else sirceChoices.rows.delete(id);
    }
    if (sirceCourse) sirceChoices.sessions[sirceCourse] = {course: field.value, edition: '', evaluation: ''};
    if (sirceEdition) {
        sirceChoices.sessions[sirceEdition].edition = field.value;
        sirceChoices.sessions[sirceEdition].evaluation = '';
    }
    if (sirceEval) sirceChoices.sessions[sirceEval].evaluation = field.value;
    const key = sirceCourse || sirceEdition;
    if (key) {
        const controls = document.querySelector(`[data-sirce-controls="${key}"]`);
        controls.innerHTML = sirceDestination(key);
        controls.querySelector(sirceCourse ? '[data-sirce-course]' : '[data-sirce-edition]').focus();
    }
    if (field.id === 'sirce-filter' || sirceInclude || key || sirceEval) updateSirceSelection();
});

document.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (button?.id === 'sirce-recover') {
        button.disabled = true;
        const status = $('#sirce-recover-status');
        status.textContent = 'Preparando la revisión…';
        try {
            const result = await api(`imports/${sirceReview.id}/recover`, 'POST');
            await openSirceBatch(result.id);
            await loadSirceHistory();
        } catch (error) {
            status.textContent = error.message;
        } finally {
            button.disabled = false;
        }
        return;
    }
    if (button?.id !== 'sirce-open' || !$('#sirce-history').value) return;
    button.disabled = true;
    try {
        $('#sirce-status').textContent = 'Cargando lote…';
        await openSirceBatch(Number($('#sirce-history').value));
        if ($('#sirce-status')) $('#sirce-status').textContent = '';
    } catch (error) {
        if ($('#sirce-status')) $('#sirce-status').textContent = error.message;
    } finally {
        button.disabled = false;
    }
});

document.addEventListener('submit', async event => {
    const form = event.target;
    if (form.id !== 'sirce-upload' && form.id !== 'sirce-confirm') return;
    event.preventDefault();
    const button = event.submitter;
    if (form.id === 'sirce-upload') {
        button.disabled = true;
        try {
            $('#sirce-status').textContent = 'Leyendo los archivos…';
            const result = await api('imports', 'POST', new FormData(form));
            await openSirceBatch(result.id);
            await loadSirceHistory();
            if ($('#sirce-status')) $('#sirce-status').textContent = 'Lote disponible.';
            form.reset();
        } catch (error) {
            if ($('#sirce-status')) {
                $('#sirce-status').textContent = error.status === 503
                    ? 'No se pudo ejecutar el lector de Excel. Revisa la configuración de Python indicada en la guía de Laragon.'
                    : error.message;
            }
        } finally {
            button.disabled = false;
        }
        return;
    }
    const status = $('#sirce-confirm-status');
    const selected = sirceReview.training.filter(row => sirceChoices.rows.has(row.id) && sirceReady(row.session_key));
    const identities = Object.fromEntries(selected.filter(row => !row.values.CURP)
        .map(row => [row.id, sirceChoices.identities[row.id]]));
    const sessions = {};
    for (const key of new Set(selected.map(row => row.session_key))) {
        const session = sirceReview.sessions[key];
        if (session.prior_edition) continue;
        const choice = sirceChoices.sessions[key];
        sessions[key] = {
            course_id: choice.course === 'new' ? null : Number(choice.course),
            edition_id: choice.edition === 'new' ? null : Number(choice.edition),
            evaluation: choice.edition === 'new' ? choice.evaluation === '1' : null,
        };
    }
    if (!window.confirm(`${$('#sirce-count').textContent}. ¿Confirmas guardar este lote?`)) return;
    button.disabled = true;
    status.textContent = 'Guardando importación…';
    try {
        const id = sirceReview.id;
        await api(`imports/${id}/confirm`, 'POST', {
            revision: sirceReview.revision, rows: selected.map(row => row.id), identities, sessions,
        });
        await openSirceBatch(id);
        await loadTraining();
        toast('Importación confirmada.');
    } catch (error) {
        status.textContent = error.message;
    } finally {
        button.disabled = false;
    }
});

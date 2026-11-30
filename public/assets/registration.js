'use strict';

function attendedPeople(year = '') {
    const eligible = new Set(courses.filter(c => !year || c.date.startsWith(year)).map(c => c.id));
    return new Set(records.filter(r => r.attendance === 'asistio' && eligible.has(r.c)).map(r => r.p));
}

function coveragePage() {
    return head('Seguimiento del equipo', 'Identifica colaboradores sin asistencia registrada en el periodo seleccionado.', '<a class="btn" href="#colaboradores">Ver colaboradores</a>') +
        `<div class="toolbar"><label>Año<select id="coverage-year"><option value="">Todo el historial</option>${[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>option(y,y)).join('')}</select></label>
        <label>Grupo<select id="coverage-group"><option value="">Todos los grupos</option>${option('Confianza','Confianza')}${option('Sindicato','Sindicato')}</select></label>
        <label>Departamento<select id="coverage-dept"><option value="">Todos los departamentos</option>${[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>option(d,d)).join('')}</select></label>
        <label>Buscar colaborador<input class="field" id="coverage-query" placeholder="Nombre o clave"></label></div>
        <p class="notice">Se consideran colaboradores activos y asistencias registradas. La ausencia de registros no demuestra que la persona nunca se haya capacitado.</p>
        <div id="coverage-summary"></div><section class="panel coverage-panel"><h2>Cobertura por departamento</h2><div id="coverage-departments"></div></section>
        <section class="panel coverage-panel"><h2>Sin capacitación registrada</h2><div id="coverage-people"></div></section>`;
}

function filterCoverage() {
    if (!$('#coverage-year')) return;
    const attended = attendedPeople($('#coverage-year').value);
    const group = $('#coverage-group').value, dept = $('#coverage-dept').value;
    const query = normalize($('#coverage-query').value.trim());
    const list = people.filter(p=>p.active !== false && (!group || p.group === group) && (!dept || p.dept === dept) && normalize(p.name+' '+p.key).includes(query));
    const trained = list.filter(p=>attended.has(p.id)).length;
    $('#coverage-summary').innerHTML = `<div class="stats"><div class="stat"><div><strong>${list.length-trained}</strong><span>Sin capacitación registrada</span></div></div><div class="stat"><div><strong>${trained} / ${list.length}</strong><span>Con asistencia registrada · ${list.length ? Math.round(100*trained/list.length) : 0}% de cobertura</span></div></div></div>`;
    const depts = [...new Set(list.map(p=>p.dept))].sort();
    $('#coverage-departments').innerHTML = table(['Departamento','Activos','Con asistencia','Sin registro','Cobertura'], depts.map(d=>{
        const members=list.filter(p=>p.dept===d), count=members.filter(p=>attended.has(p.id)).length;
        return `<tr><td>${escapeHtml(d || 'Departamento pendiente')}</td><td>${members.length}</td><td>${count}</td><td>${members.length-count}</td><td>${Math.round(100*count/members.length)}%</td></tr>`;
    }), 'No hay colaboradores en esta selección.');
    $('#coverage-people').innerHTML = peopleTable(list.filter(p=>!attended.has(p.id)));
}

let registration = null;
function registerTraining(editionId = null) {
    const existing = courses.find(c=>c.id===editionId);
    registration = {edition: existing, participants: new Map()};
    openDialog(`<p class="eyebrow">REGISTRO DE RH</p><h1>${existing ? 'Agregar participantes' : 'Registrar capacitación'}</h1>
        <p>${existing ? escapeHtml(existing.name)+' · '+editionDates(existing) : 'Registra el curso y a todo el grupo en un solo paso.'}</p>
        <form id="training-registration">
        ${!existing ? `<fieldset class="registration-section"><legend>1. Curso y fecha</legend><div class="registration-fields">
        <label>Curso<select id="registration-course" name="course_id" required><option value="">Selecciona un curso</option>${catalog.map(c=>option(c.id,c.name)).join('')}<option value="new">+ Crear un nuevo curso</option></select></label>
        <label id="registration-name-label" hidden>Nombre del nuevo curso<input class="field" name="name" maxlength="255" disabled></label>
        <label>Fecha inicial<input class="field" name="start_date" type="date" required></label><label>Fecha final<input class="field" name="end_date" type="date" required></label>
        <label>Instructor<input class="field" name="instructor" maxlength="200" placeholder="Se puede completar después"></label>
        <label>Duración total en horas<input class="field" name="duration_hours" type="number" min="0.01" max="99999.99" step="0.01" placeholder="Ej. 2.5"></label>
        <label>Modalidad<select name="requires_evaluation" id="registration-mode"><option value="">Selecciona la modalidad</option><option value="1">Con calificación (0 a 10)</option><option value="0">Sin calificación · solo asistencia</option></select></label></div>
        <p class="count">El mismo curso puede impartirse varias veces. Si ya registraste esta fecha, abre la capacitación y elige Agregar participantes.</p></fieldset>` : ''}
        <fieldset class="registration-section"><legend>${existing ? '1' : '2'}. Seleccionar colaboradores</legend>
        <div class="toolbar"><input class="field" id="registration-search" aria-label="Buscar participantes" placeholder="Nombre o clave">
        <select id="registration-group" aria-label="Grupo de participantes"><option value="">Todos los grupos</option>${option('Confianza','Confianza')}${option('Sindicato','Sindicato')}</select>
        <select id="registration-dept" aria-label="Departamento de participantes"><option value="">Todos los departamentos</option>${[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>option(d,d)).join('')}</select>
        <button type="button" class="btn" data-registration-select>Seleccionar los visibles</button></div>
        <p class="count" id="registration-selection-count" role="status"></p><div id="registration-people" class="registration-people"></div></fieldset>
        <fieldset class="registration-section"><legend>${existing ? '2' : '3'}. Asistencia y resultados</legend><p>Selecciona la asistencia de cada persona. Puedes aplicar la asistencia a todo el grupo y ajustar las excepciones.</p>
        <div class="toolbar"><button type="button" class="btn" data-registration-attended>Todos asistieron</button><button type="button" class="btn" data-registration-pending>Dejar asistencia pendiente</button></div>
        <p class="count">Las notas se capturan de 0 a 10. Una nota vacía queda pendiente en cursos con calificación.</p><div id="registration-results"></div></fieldset>
        <div class="registration-footer"><button class="btn primary" type="submit">${existing ? 'Guardar participantes' : 'Guardar capacitación'}</button><button class="btn" data-registration-cancel type="button">Cancelar</button></div></form>`);
    if (!existing) $('#registration-mode').required = true;
    renderRegistrationPeople();
    renderRegistrationResults();
}

function registrationPeople() {
    const excluded = new Set(registration.edition ? records.filter(r=>r.c===registration.edition.id).map(r=>r.p) : []);
    const q = normalize($('#registration-search').value.trim()), group=$('#registration-group').value, dept=$('#registration-dept').value;
    return people.filter(p=>p.active !== false && !excluded.has(p.id) && (!group || p.group===group) && (!dept || p.dept===dept) && normalize(p.name+' '+p.key).includes(q));
}
function renderRegistrationPeople() {
    const list = registrationPeople();
    $('#registration-selection-count').textContent = `${registration.participants.size} seleccionados · ${list.length} disponibles en el filtro. La selección se conserva al cambiar los filtros.`;
    $('#registration-people').innerHTML = list.map(p=>`<label class="registration-person"><input type="checkbox" data-registration-person="${p.id}" ${registration.participants.has(p.id)?'checked':''}><span>${escapeHtml(p.name)}<small>${escapeHtml(p.key.startsWith('PENDIENTE-') ? 'Clave pendiente' : p.key)} · ${escapeHtml(p.group)} · ${escapeHtml(p.dept || 'Departamento pendiente')}</small></span></label>`).join('') || '<p>No hay colaboradores disponibles. Los ya inscritos en esta capacitación no se muestran.</p>';
}
function registrationEvaluated() {
    return registration.edition ? Boolean(registration.edition.eval) : $('#registration-mode').value === '1';
}
function renderRegistrationResults() {
    const evaluated = registrationEvaluated();
    $('#registration-results').innerHTML = table(['Colaborador','Asistencia','Calificación',''], [...registration.participants].map(([id,row])=>{
        const p=people.find(p=>p.id===id);
        return `<tr><td>${escapeHtml(p.name)}</td><td><select data-registration-attendance="${id}" aria-label="Asistencia de ${escapeHtml(p.name)}">${Object.entries(attendance).map(([v,l])=>`<option value="${v}" ${row.attendance===v?'selected':''}>${l}</option>`).join('')}</select></td><td>${evaluated ? `<input class="grade" data-registration-grade="${id}" type="number" min="0" max="10" step="0.1" value="${row.grade ?? ''}" aria-label="Calificación de ${escapeHtml(p.name)}">` : 'No aplica'}</td><td><button class="text-button" type="button" data-registration-remove="${id}">Quitar</button></td></tr>`;
    }), 'Selecciona los colaboradores en el paso anterior.');
}

document.addEventListener('input', event=>{
    const el=event.target;
    if (el.id==='coverage-query') filterCoverage();
    if (el.id==='registration-search') renderRegistrationPeople();
    if (el.dataset.registrationGrade) registration.participants.get(Number(el.dataset.registrationGrade)).grade=el.value===''?null:Number(el.value);
});
document.addEventListener('change', event=>{
    const el=event.target;
    if (['coverage-year','coverage-group','coverage-dept'].includes(el.id)) filterCoverage();
    if (['registration-group','registration-dept'].includes(el.id)) renderRegistrationPeople();
    if (el.id==='registration-course') {
        const isNew=el.value==='new';
        $('#registration-name-label').hidden=!isNew;
        const input=$('#registration-name-label input');input.disabled=!isNew;input.required=isNew;
    }
    if (el.name==='start_date' && el.closest('#training-registration')) {
        const end=$('#training-registration [name="end_date"]');end.min=el.value;if (!end.value) end.value=el.value;
    }
    if (el.id==='registration-mode') renderRegistrationResults();
    if (el.dataset.registrationPerson) {
        const id=Number(el.dataset.registrationPerson);
        if (el.checked) registration.participants.set(id,{attendance:'sin_capturar',grade:null});else registration.participants.delete(id);
        renderRegistrationPeople();renderRegistrationResults();
    }
    if (el.dataset.registrationAttendance) registration.participants.get(Number(el.dataset.registrationAttendance)).attendance=el.value;
});
document.addEventListener('click',event=>{
    const button=event.target.closest('button');if (!button || !registration || !$('#training-registration')) return;
    if (button.hasAttribute('data-registration-cancel')) { $('#detail').close(); return; }
    if (button.hasAttribute('data-registration-select')) {
        registrationPeople().forEach(p=>{if (!registration.participants.has(p.id)) registration.participants.set(p.id,{attendance:'sin_capturar',grade:null});});
        renderRegistrationPeople();renderRegistrationResults();
    }
    if (button.dataset.registrationRemove) {
        registration.participants.delete(Number(button.dataset.registrationRemove));renderRegistrationPeople();renderRegistrationResults();
    }
    if (button.hasAttribute('data-registration-attended') || button.hasAttribute('data-registration-pending')) {
        for (const row of registration.participants.values()) row.attendance=button.hasAttribute('data-registration-attended')?'asistio':'sin_capturar';
        renderRegistrationResults();
    }
});
document.addEventListener('submit',async event=>{
    if (event.target.id!=='training-registration') return;
    event.preventDefault();
    const form=event.target, state=registration;
    if (!state.participants.size) {toast('Selecciona al menos un colaborador.');return;}
    const evaluated=registrationEvaluated();
    if (!evaluated && [...state.participants.values()].some(p=>p.grade!==null)) {toast('Hay notas capturadas. Selecciona Con calificación o borra las notas antes de cambiar la modalidad.');return;}
    const payload=state.edition?{edition_id:state.edition.id}:Object.fromEntries(new FormData(form));
    if (!state.edition) {
        if (payload.course_id==='new') delete payload.course_id;
        else delete payload.name;
        if (!payload.duration_hours) payload.duration_hours=null;
    }
    payload.participants=[...state.participants].map(([employee_id,r])=>({employee_id,attendance:r.attendance,grade:r.grade}));
    const button=event.submitter;button.disabled=true;
    try {
        const result=await api('trainings','POST',payload);
        await loadTraining();
        if (form.isConnected && $('#detail').open) openCourse(result.id);
        toast('Capacitación guardada con sus participantes.');
    } catch(error) {toast(error.message);} finally {button.disabled=false;}
});

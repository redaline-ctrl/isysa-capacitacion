'use strict';

let coverageState = {year:'', group:'', department:'', query:'', result:'without', page:0, departments:false};
function attendedPeople(year = '') {
    const eligible = new Set(courses.filter(c => !year || c.date.startsWith(year)).map(c => c.id));
    return new Set(records.filter(r => r.attendance === 'asistio' && eligible.has(r.c)).map(r => r.p));
}
function coverageData(state = coverageState) {
    const attended = attendedPeople(state.year);
    const population = people.filter(p=>p.active !== false && (!state.group || p.group===state.group));
    const scoped = population.filter(p=>!state.department || (p.dept || '__pending')===state.department);
    const trained = scoped.filter(p=>attended.has(p.id)).length;
    const departments = [...new Set(population.map(p=>p.dept))].map(name=>{
        const members=population.filter(p=>p.dept===name), count=members.filter(p=>attended.has(p.id)).length;
        return {name, key:name || '__pending', total:members.length, trained:count, missing:members.length-count, rate:Math.round(100*count/members.length)};
    }).sort((a,b)=>b.missing-a.missing || a.name.localeCompare(b.name));
    const filtered = scoped.filter(p=>(state.result==='all' || (state.result==='with' ? attended.has(p.id) : !attended.has(p.id))) && normalize(p.name+' '+p.key).includes(normalize(state.query.trim())));
    return {attended, scoped, trained, missing:scoped.length-trained, rate:scoped.length?Math.round(100*trained/scoped.length):0, departments, filtered};
}
function coverageRing(rate, label) {
    return `<div class="coverage-ring" style="--coverage:${rate}%" role="img" aria-label="${rate}% ${escapeHtml(label)}"><div><strong>${rate}<small>%</small></strong><span>${label}</span></div></div>`;
}
function coveragePreview() {
    const d=coverageData({year:'',group:'',department:'',query:'',result:'all'});
    return `<section class="coverage-preview"><div class="coverage-preview-copy"><p class="eyebrow">EL PANORAMA DE TU EQUIPO</p><h2>Cada capacitación cuenta.</h2><p>Descubre a quiénes ya alcanzamos y dónde enfocar el siguiente curso.</p><a href="#sin-capacitacion" class="btn primary">Explorar seguimiento ${icon('arrow')}</a></div>
        <div class="coverage-preview-metrics">${coverageRing(d.rate,'con asistencia')}<div class="coverage-preview-numbers"><div><i class="coverage-dot"></i><strong>${d.trained}</strong><span>Con asistencia registrada</span></div><div><i class="coverage-dot violet"></i><strong>${d.missing}</strong><span>Sin capacitación registrada</span></div><small>Todo el historial · ${d.scoped.length} colaboradores activos</small></div></div></section>`;
}
function coveragePage() {
    const s=coverageState;
    const select=(id,label,items,value)=>`<label>${label}<select id="${id}">${items.map(([v,l])=>`<option value="${escapeHtml(v)}" ${v===value?'selected':''}>${escapeHtml(l)}</option>`).join('')}</select></label>`;
    return `<div class="coverage-heading"><div><p class="eyebrow">PERSONAS · PARTICIPACIÓN · COBERTURA</p><h1>El alcance de la capacitación</h1><p>Un panorama de tu equipo. Encuentra dónde dar el siguiente paso.</p></div><a class="btn" href="#colaboradores">${icon('users')} Colaboradores</a></div>
        <section class="coverage-filter-panel" aria-label="Filtros de seguimiento"><div class="coverage-filter-title">${icon('grid')} <span>Define tu panorama</span><button class="text-button" data-coverage-reset>Restablecer</button></div><div class="coverage-filters">
        ${select('coverage-year','Periodo',[['','Todo el historial'],...[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>[y,y])],s.year)}
        ${select('coverage-group','Grupo',[['','Todo el equipo'],['Confianza','Confianza'],['Sindicato','Sindicato']],s.group)}
        ${select('coverage-dept','Departamento',[['','Todos los departamentos'],...[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>[d,d]),...people.some(p=>!p.dept)?[['__pending','Departamento pendiente']]:[]],s.department)}</div></section>
        <div id="coverage-context" class="coverage-context" aria-live="polite"></div>
        <div class="coverage-dashboard"><section id="coverage-summary" class="coverage-overview" aria-label="Resumen de cobertura"></section>
        <section class="coverage-chart-panel"><div class="coverage-section-heading"><div><p class="eyebrow">DÓNDE ENFOCARNOS</p><h2>Por departamento</h2></div><button class="text-button" data-coverage-departments>${s.departments?'Ver principales':'Ver todos'}</button></div><p class="coverage-chart-hint">Ordenados por personas sin registro. Selecciona una barra para explorar.</p><div id="coverage-departments"></div><div class="coverage-legend"><span><i class="coverage-dot"></i> Con asistencia</span><span><i class="coverage-dot violet"></i> Sin registro</span></div></section></div>
        <section class="coverage-roster"><div class="coverage-section-heading"><div><p class="eyebrow">DEL PANORAMA A LAS PERSONAS</p><h2>Explora a tu equipo</h2></div><span id="coverage-roster-count" role="status"></span></div>
        <div class="coverage-roster-toolbar"><div class="coverage-tabs" role="group" aria-label="Filtrar colaboradores por capacitación">${[['without','Sin registro'],['with','Con asistencia'],['all','Todos']].map(([v,l])=>`<button type="button" data-coverage-result="${v}" aria-pressed="${s.result===v}">${l}</button>`).join('')}</div><label class="coverage-search">${icon('search')}<input id="coverage-query" aria-label="Buscar en el seguimiento" placeholder="Buscar nombre o clave…" value="${escapeHtml(s.query)}"></label></div>
        <div id="coverage-people" class="coverage-people-grid"></div><div id="coverage-pagination" class="coverage-pagination"></div></section>
        <p class="coverage-footnote">${icon('file')} Cobertura = colaboradores activos con al menos una asistencia registrada en el periodo, según la fecha inicial del curso. “Sin registro” no significa que la persona nunca se haya capacitado. La búsqueda por nombre solo filtra la lista de personas.</p>`;
}
function filterCoverage() {
    if (!$('#coverage-year')) return;
    const d=coverageData(), s=coverageState;
    $('#coverage-context').innerHTML=`<span class="coverage-live-dot"></span> ${escapeHtml(s.year || 'Todo el historial')} <span> / </span> ${escapeHtml(s.group || 'Todo el equipo')} ${s.department?`<button class="coverage-active-filter" data-coverage-clear-dept>${escapeHtml(s.department==='__pending'?'Departamento pendiente':s.department)} ×</button>`:''}`;
    $('#coverage-summary').innerHTML=`<div class="coverage-overview-title"><p class="eyebrow">COBERTURA REGISTRADA</p><span>${d.scoped.length} activos</span></div>${coverageRing(d.rate,'de tu equipo')}<div class="coverage-summary-caption">${d.trained} de ${d.scoped.length} colaboradores<br><span>con al menos una asistencia</span></div><div class="coverage-summary-counts"><button data-coverage-result="with" class="coverage-metric"><span><i class="coverage-dot"></i> Con asistencia</span><strong>${d.trained}</strong></button><button data-coverage-result="without" class="coverage-metric"><span><i class="coverage-dot violet"></i> Sin registro</span><strong>${d.missing}</strong></button></div>`;
    const shown=s.departments?d.departments:d.departments.slice(0,5);
    $('#coverage-departments').innerHTML=shown.map(dept=>`<button class="coverage-dept-row" data-coverage-dept="${escapeHtml(dept.key)}" aria-pressed="${s.department===dept.key}" aria-label="${escapeHtml(dept.name || 'Departamento pendiente')}: ${dept.rate}% con asistencia, ${dept.missing} sin registro. Filtrar departamento"><span class="coverage-dept-name">${escapeHtml(dept.name || 'Departamento pendiente')}<b>${dept.rate}%</b></span><span class="coverage-track"><span style="width:${dept.rate}%"></span></span><span class="coverage-dept-detail"><span>${dept.trained} de ${dept.total} con asistencia</span><em>${dept.missing} sin registro</em></span></button>`).join('') || '<p class="empty">No hay departamentos en esta selección.</p>';
    document.querySelector('[data-coverage-departments]').textContent=s.departments?'Ver principales':`Ver todos (${d.departments.length})`;
    const pages=Math.max(1,Math.ceil(d.filtered.length/8));s.page=Math.max(0,Math.min(s.page,pages-1));
    $('#coverage-roster-count').textContent=`${d.filtered.length} colaboradores`;
    $('#coverage-people').innerHTML=d.filtered.slice(s.page*8,s.page*8+8).map(p=>`<button class="coverage-person-card" data-person="${p.id}"><span class="initials">${escapeHtml(initials(p.name))}</span><span class="coverage-person-info"><strong>${escapeHtml(p.name)}</strong><small>${escapeHtml(p.key.startsWith('PENDIENTE-')?'Clave pendiente':p.key)} · ${escapeHtml(p.group)}</small><small>${escapeHtml(p.dept || 'Departamento pendiente')}</small><span class="coverage-person-status ${d.attended.has(p.id)?'attended':''}">${d.attended.has(p.id)?'Con asistencia registrada':'Sin capacitación registrada'}</span></span><span class="coverage-person-arrow" aria-hidden="true">↗</span></button>`).join('') || '<div class="coverage-empty">'+icon('check')+'<h3>No hay colaboradores en esta selección</h3><p>Prueba otra búsqueda o cambia los filtros.</p></div>';
    $('#coverage-pagination').innerHTML=`<span>${d.filtered.length?s.page*8+1:0}–${Math.min(s.page*8+8,d.filtered.length)} de ${d.filtered.length}</span><div><button class="btn" data-coverage-page="-1" ${s.page===0?'disabled':''} aria-label="Página anterior de colaboradores">←</button><span>Página ${s.page+1} de ${pages}</span><button class="btn" data-coverage-page="1" ${s.page===pages-1?'disabled':''} aria-label="Página siguiente de colaboradores">→</button></div>`;
    document.querySelectorAll('.coverage-tabs [data-coverage-result]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.coverageResult===s.result)));
}
document.addEventListener('change',e=>{
    const key={'coverage-year':'year','coverage-group':'group','coverage-dept':'department'}[e.target.id];
    if (key) {coverageState[key]=e.target.value;coverageState.page=0;filterCoverage();}
});
document.addEventListener('input',e=>{
    if (e.target.id==='coverage-query') {coverageState.query=e.target.value;coverageState.page=0;filterCoverage();}
});
document.addEventListener('click',e=>{
    const b=e.target.closest('button');if (!b || !$('#coverage-year')) return;
    if (b.hasAttribute('data-coverage-reset')) {coverageState={year:'',group:'',department:'',query:'',result:'without',page:0,departments:false};render();return;}
    if (b.dataset.coverageResult) {
        const result=b.dataset.coverageResult;coverageState.result=result;coverageState.page=0;filterCoverage();
        document.querySelector(`.coverage-tabs [data-coverage-result="${result}"]`)?.focus({preventScroll:true});
        if (b.classList.contains('coverage-metric')) $('.coverage-roster').scrollIntoView({behavior:document.body.classList.contains('motion-paused')?'instant':'smooth',block:'start'});
    }
    if (b.dataset.coverageDept || b.hasAttribute('data-coverage-clear-dept')) {
        coverageState.department=b.dataset.coverageDept===coverageState.department?'':(b.dataset.coverageDept || '');coverageState.page=0;
        $('#coverage-dept').value=coverageState.department;SearchUI.syncSelect($('#coverage-dept'));filterCoverage();
    }
    if (b.hasAttribute('data-coverage-departments')) {coverageState.departments=!coverageState.departments;filterCoverage();b.focus({preventScroll:true});}
    if (b.dataset.coveragePage) {const step=b.dataset.coveragePage;coverageState.page+=Number(step);filterCoverage();document.querySelector(`[data-coverage-page="${step}"]:not(:disabled)`)?.focus({preventScroll:true});}
});

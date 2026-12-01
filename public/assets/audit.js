'use strict';
let auditState={mode:'course',course:'',person:'',year:'',from:'',to:'',edition:'',department:'',group:'',status:'active',result:'all',page:0,presentation:false};
const auditLabels={all:'Todos los registros',attended:'Con asistencia',without:'Sin asistencia registrada',pending:'Notas pendientes',evidence:'Con constancia', 'missing-evidence':'Asistió · sin constancia adjunta'};
function auditNavigation(){
    return `<div class="audit-navigation" role="group" aria-label="Forma de consultar la matriz">${[['course','book','Por curso'],['person','users','Por colaborador'],['compare','grid','Comparar equipo']].map(([id,symbol,label])=>`<button class="btn" data-audit-mode="${id}" aria-pressed="${auditState.mode===id}">${icon(symbol)} ${label}</button>`).join('')}</div>`;
}
function matrix(){
    if(auditState.mode==='compare')return auditNavigation()+comparisonMatrix();
    const s=auditState;
    if(s.mode==='person' && s.person && !people.some(p=>p.id===Number(s.person)&&(!s.group||p.group===s.group)))s.person='';
    const select=(key,label,options)=>`<label>${label}<select id="audit-${key}" data-audit-filter="${key}">${options.map(([v,l])=>`<option value="${escapeHtml(v)}" ${String(s[key])===String(v)?'selected':''}>${escapeHtml(l)}</option>`).join('')}</select></label>`;
    const names=[...new Set(courses.map(c=>c.name))].sort();
    return head('Matriz de capacitación','Encuentra participantes, resultados y evidencias en una misma consulta.',`<div class="audit-head-actions"><button class="btn" data-audit-reset>Limpiar consulta</button><button class="btn" data-audit-present>${icon('grid')} ${s.presentation?'Salir de presentación':'Modo presentación'}</button><button class="btn primary" data-audit-export>${icon('file')} Exportar consulta</button></div>`)+auditNavigation()+
        `<section class="audit-controls"><div class="audit-control-title"><span>${icon(s.mode==='person'?'users':'book')} ${s.mode==='person'?'¿A quién vamos a revisar?':'¿Qué capacitación necesitas revisar?'}</span><small>Selecciona o escribe para buscar</small></div><div class="audit-filters">
        ${s.mode==='course'?select('course','Curso',[['','Selecciona un curso'],...names.map(n=>[n,n])]):select('person','Colaborador',[['','Selecciona un colaborador'],...people.filter(p=>!s.group||p.group===s.group).map(p=>[p.id,p.name+' · '+(p.key.startsWith('PENDIENTE-')?'Clave pendiente':p.key)+' · '+p.group])])}
        ${select('year','Periodo',[['','Todo el historial'],...[...new Set(courses.map(c=>c.date.slice(0,4)))].sort().reverse().map(y=>[y,y])])}
        ${s.mode==='course'?select('department','Departamento actual',[['','Todos los departamentos'],...[...new Set(people.map(p=>p.dept).filter(Boolean))].sort().map(d=>[d,d])]):select('group','Grupo actual',[['','Todos los grupos'],['Confianza','Confianza'],['Sindicato','Sindicato']])}
        </div><details class="audit-extra"><summary>Precisar consulta: fechas${s.mode==='course'?', grupo y estado':''}</summary><div class="audit-filters">
        <label>Fecha inicial del curso · desde<input class="field" type="date" data-audit-filter="from" value="${s.from}"></label><label>Hasta<input class="field" type="date" data-audit-filter="to" value="${s.to}"></label>
        ${s.mode==='course'?select('group','Grupo actual',[['','Todos los grupos'],['Confianza','Confianza'],['Sindicato','Sindicato']])+select('status','Estado del colaborador',[['active','Activos'],['inactive','Dados de baja'],['all','Todos']])+select('edition','Fecha e instructor',[['','Todas las fechas del curso']]):''}
        </div></details></section><div id="audit-results"></div>`;
}
function auditSelection(){return AuditModel.select({people,courses,records},auditState);}
function auditEvidence(r){
    return r.certificate_id?`<a class="btn audit-pdf" href="${escapeHtml(apiUrl)}/certificates/${r.certificate_id}" target="_blank" rel="noopener">${icon('file')} Ver constancia</a>`:`<span class="audit-no-file">Sin archivo adjunto</span><button class="text-button" data-audit-docs="${r.p}">Abrir constancias →</button>`;
}
function auditNoAttendance(item){
    if(!item.history?.length)return 'Sin inscripción en la selección';
    return item.history.some(r=>r.attendance==='sin_capturar')?'Asistencia pendiente de confirmar':'No asistió en los registros de la selección';
}
function auditTable(rows){
    return table(['Colaborador','Fecha e instructor','Asistencia','Resultado','Evidencia'],rows.map(x=>{
        const {person:p,course:c,record:r}=x;
        return `<tr><td data-label="Colaborador"><button class="audit-person-link" data-person="${p.id}">${personCell(p)}</button><small class="audit-current-dept">${escapeHtml(p.dept||'Departamento pendiente')} · ${escapeHtml(p.group)}</small></td><td data-label="Fecha e instructor">${c?`<button class="text-button" data-course="${c.id}">${editionDates(c)}</button><small class="audit-table-instructor">${escapeHtml(c.instructor||'Instructor pendiente')}</small>${r.dept&&r.dept!==p.dept?`<small class="audit-table-instructor">Departamento al capacitarse: ${escapeHtml(r.dept)}</small>`:''}`:'—'}</td><td data-label="Asistencia">${r?`<span class="badge ${r.attendance==='asistio'?'green':r.attendance==='no_asistio'?'red':'orange'}">${attendance[r.attendance]}</span>`:`<span class="audit-no-attendance">${auditNoAttendance(x)}</span>`}</td><td data-label="Resultado">${r?badge(r,c):'—'}</td><td data-label="Evidencia">${r?auditEvidence(r):'<span class="audit-no-file">Sin participación que consultar</span>'}</td></tr>`;
    }),'No hay resultados para esta selección.');
}
function auditTimeline(rows){
    return `<div class="audit-timeline">${rows.map(({record:r,course:c})=>`<article class="audit-timeline-item"><div class="audit-timeline-date"><strong>${formatDate(c.date)}</strong><span>${c.hours?escapeHtml(c.hours)+' h':'Horas pendientes'}</span></div><div class="audit-timeline-card"><p class="eyebrow">${c.eval?'CON CALIFICACIÓN':'SOLO ASISTENCIA'}</p><h3><button class="text-button" data-course="${c.id}">${escapeHtml(c.name)}</button></h3><p>${editionDates(c)} · ${escapeHtml(c.instructor||'Instructor pendiente')}</p><div class="audit-timeline-outcome"><span class="badge ${r.attendance==='asistio'?'green':r.attendance==='no_asistio'?'red':'orange'}">${attendance[r.attendance]}</span>${badge(r,c)}</div><div class="audit-timeline-evidence">${auditEvidence(r)}</div></div></article>`).join('')||'<div class="empty">No hay capacitaciones que coincidan con esta consulta.</div>'}</div>`;
}
function updateAudit(){
    if(route!=='matriz'||auditState.mode==='compare'||!$('#audit-results'))return;
    const s=auditState;
    document.body.classList.toggle('audit-presenting',s.presentation);
    if(s.from&&s.to&&s.from>s.to){$('#audit-results').innerHTML='<p class="notice">La fecha Hasta debe ser igual o posterior a Desde.</p>';return;}
    if(s.mode==='course'&&$('#audit-edition')){
        const list=courses.filter(c=>c.name===s.course&&(!s.year||c.date.startsWith(s.year))&&(!s.from||c.date>=s.from)&&(!s.to||c.date<=s.to));
        if(s.edition&&!list.some(c=>c.id===Number(s.edition)))s.edition='';
        $('#audit-edition').innerHTML=option('','Todas las fechas del curso')+list.map(c=>`<option value="${c.id}" ${Number(s.edition)===c.id?'selected':''}>${escapeHtml(editionDates(c)+' · '+(c.instructor||'Instructor pendiente'))}</option>`).join('');
    }
    const ready=s.mode==='person'?Boolean(s.person):Boolean(s.course);
    document.querySelector('[data-audit-export]').disabled=!ready;
    if(!ready){
        const top=[...new Set(courses.map(c=>c.name))].map(name=>({name,count:records.filter(r=>courses.some(c=>c.id===r.c&&c.name===name)).length})).sort((a,b)=>b.count-a.count).slice(0,4);
        $('#audit-results').innerHTML=`<section class="audit-welcome"><span class="audit-welcome-icon">${icon(s.mode==='person'?'users':'grid')}</span><p class="eyebrow">LISTO PARA LA SIGUIENTE PREGUNTA</p><h2>${s.mode==='person'?'Todo el historial de una persona.':'De una pregunta a la evidencia.'}</h2><p>${s.mode==='person'?'Selecciona un colaborador para recorrer sus cursos, resultados y constancias disponibles.':'Elige un curso y revisa quién asistió, quién no tiene asistencia registrada y qué documentos están adjuntos.'}</p>${s.mode==='course'?`<div class="audit-starters">${top.map(t=>`<button data-audit-start="${escapeHtml(t.name)}"><span>${icon('book')}${escapeHtml(t.name)}</span><small>${t.count} participaciones registradas ↗</small></button>`).join('')}</div>`:''}</section>`;return;
    }
    const d=auditSelection();s.page=d.page;
    const person=d.person;
    const context=[s.year||'Todo el historial',s.from?'Desde '+formatDate(s.from):'',s.to?'Hasta '+formatDate(s.to):'',s.mode==='course'?s.department||'Todos los departamentos':'',s.mode==='course'?s.group||'Todos los grupos':'',s.mode==='course'?({active:'Colaboradores activos',inactive:'Colaboradores dados de baja',all:'Todos los estados'})[s.status]:'',s.edition&&s.mode==='course'?d.editions.map(c=>editionDates(c)+' · '+(c.instructor||'Instructor pendiente')).join(' / '):''].filter(Boolean);
    const metrics=s.mode==='course'?[[d.attendedIds.size,'Personas con asistencia','attended','check','mint'],[d.without.length,'Sin asistencia registrada','without','users','violet'],[d.pending.length,'Notas pendientes','pending','clock','amber'],[d.evidence.length,'Constancias adjuntas','evidence','file','cyan']]:[[d.participating.length,'Capacitaciones registradas','all','book','violet'],[d.attendance.asistio,'Asistencias confirmadas','attended','check','mint'],[d.pending.length,'Notas pendientes','pending','clock','amber'],[d.evidence.length,'Constancias adjuntas','evidence','file','cyan']];
    const total=d.participating.length;
    $('#audit-results').innerHTML=`<section class="audit-context"><div><p class="eyebrow">${s.mode==='course'?'CURSO EN REVISIÓN':'HISTORIAL DEL COLABORADOR'}</p><h2>${escapeHtml(s.mode==='course'?s.course:person?.name||'Colaborador no disponible')}</h2><div class="audit-context-tags">${context.map(t=>`<span>${escapeHtml(t)}</span>`).join('')}</div>${person?`<p>${escapeHtml(person.key.startsWith('PENDIENTE-')?'Clave pendiente':person.key)} · ${escapeHtml(person.dept||'Departamento pendiente')} · ${escapeHtml(person.group)} · ${person.active?'Activo':'Dado de baja'}</p><p>${d.hours} horas registradas con asistencia${d.missingHours?` · ${d.missingHours} capacitaciones con horas pendientes`:''}</p>`:`<p>${d.editions.length} fechas de capacitación · ${d.population.length} colaboradores en el padrón seleccionado</p>`}</div><span class="audit-context-icon">${icon(s.mode==='person'?'users':'book')}</span></section>
        <div class="audit-metrics">${metrics.map(([n,label,result,symbol,tone])=>`<button class="audit-metric ${tone}" data-audit-result="${result}" aria-pressed="${s.result===result}"><span>${icon(symbol)}<small>${label}</small></span><strong>${n}</strong><em>Ver detalle →</em></button>`).join('')}</div>
        <section class="audit-attendance"><div><strong>Participaciones por asistencia</strong><small>${total} ${total===1?'registro':'registros'} · una persona puede participar en varias fechas</small></div><div class="audit-attendance-graph" role="img" aria-label="${d.attendance.asistio} asistencias, ${d.attendance.no_asistio} inasistencias y ${d.attendance.sin_capturar} sin capturar">${[['asistio','mint'],['no_asistio','rose'],['sin_capturar','amber']].map(([k,t])=>`<span class="${t}" style="width:${total?100*d.attendance[k]/total:0}%"></span>`).join('')}</div><div class="audit-attendance-legend">${Object.entries(d.attendance).map(([key,n])=>`<span>${attendance[key]} <b>${n}</b></span>`).join('')}</div></section>
        <section class="audit-detail"><div class="audit-detail-head"><div><p class="eyebrow">${s.mode==='person'?'RECORRIDO DE CAPACITACIÓN':'PARTICIPANTES Y EVIDENCIAS'}</p><h2>${auditLabels[s.result]}</h2></div><span>${d.rows.length} ${s.result==='without'&&s.mode==='course'?'personas':'registros'}</span></div>
        <div class="audit-result-tabs" role="group" aria-label="Resultados de la consulta">${Object.entries(auditLabels).map(([v,l])=>`<button data-audit-result="${v}" aria-pressed="${v===s.result}">${l}</button>`).join('')}</div>
        ${s.result==='without'&&s.mode==='course'?'<p class="audit-note">Personas del padrón seleccionado sin asistencia confirmada a este curso en el periodo. Incluye personas sin inscripción, con inasistencia o con asistencia pendiente. No determina incumplimiento.</p>':''}
        ${s.mode==='person'?auditTimeline(d.visible):auditTable(d.visible)}
        <div class="audit-pagination"><span>${d.rows.length?d.page*d.pageSize+1:0}–${Math.min((d.page+1)*d.pageSize,d.rows.length)} de ${d.rows.length}</span><div><button class="btn" data-audit-page="-1" ${d.page===0?'disabled':''}>Anterior</button><span>Página ${d.page+1} de ${d.pages}</span><button class="btn" data-audit-page="1" ${d.page===d.pages-1?'disabled':''}>Siguiente</button></div></div></section>
        <p class="audit-note">${icon('file')} La asistencia registrada y la constancia adjunta se muestran por separado. Los filtros de departamento y grupo usan el padrón actual; la exportación incluye también los datos laborales registrados al capacitarse. El periodo se aplica a la fecha inicial del curso. La consulta no evalúa cursos obligatorios ni vigencias.</p>`;
}
function exportAudit(){
    const s=auditState,d=auditSelection();if(!(s.mode==='person'?s.person:s.course)||s.from&&s.to&&s.from>s.to)return;
    const rows=[['ISYSA · Consulta de capacitación'],['Vista',s.mode==='person'?'Por colaborador':'Por curso'],['Selección',s.mode==='person'?d.person?.name:s.course],['Año',s.year||'Todo el historial'],['Desde',s.from||''],['Hasta',s.to||''],['Departamento actual',s.mode==='course'?s.department||'Todos':'No aplica'],['Grupo actual',s.group||d.person?.group||'Todos'],['Estado del padrón',s.mode==='course'?({active:'Activos',inactive:'Dados de baja',all:'Todos'})[s.status]:'Historial de la persona seleccionada'],['Resultado',auditLabels[s.result]],['Fecha específica',s.mode==='course'&&s.edition?d.editions.map(c=>editionDates(c)+' · '+(c.instructor||'Instructor pendiente')).join(' / '):'Todas'],[],['Clave','Colaborador','Estado actual','Departamento actual','Grupo actual','Departamento al capacitarse','Grupo al capacitarse','Curso','Fecha inicial','Fecha final','Instructor','Horas','Asistencia','Calificación sobre 10','Resultado','Constancia adjunta']];
    for(const x of d.rows){const p=x.person,r=x.record,c=x.course;rows.push([p.key.startsWith('PENDIENTE-')?'Clave pendiente':p.key,p.name,p.active?'Activo':'Dado de baja',p.dept,p.group,r?.dept??'',r?.group??'',c?.name??s.course,c?.date??'',c?.end??'',c?.instructor??'',c?.hours??'',r?attendance[r.attendance]:auditNoAttendance(x),r?.g??'',r?(!c.eval?'Sin calificación':r.g===null?'Sin capturar':r.g>=6?'Aprobado':'No aprobado'):'',r?.certificate_id?r.certificate_name||'Adjunta':'Sin archivo adjunto']);}
    const csv='\ufeff'+rows.map(row=>row.map(v=>{let t=String(v??'');if(/^[\s]*[=+@-]|^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='ISYSA-consulta-auditoria.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('change',e=>{
    if(e.target.id==='compare-course'){
        if(e.target.value){matrixState.courseNames=[...new Set([...(matrixState.courseNames||[]),e.target.value])];matrixState.course='';matrixState.courseKind=undefined;matrixState.coursePage=0;render();$('#compare-course-search')?.focus();}return;
    }
    const key=e.target.dataset.auditFilter;if(!key)return;
    auditState[key]=e.target.value;auditState.result='all';auditState.page=0;
    if(key==='group'&&auditState.mode==='person'){render();$('#audit-group')?.focus();return;}
    if(['course','year','from','to'].includes(key))auditState.edition='';updateAudit();
});
document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.compareRemove){matrixState.courseNames=(matrixState.courseNames||[]).filter(n=>n!==b.dataset.compareRemove);matrixState.coursePage=0;render();}
    if(b.dataset.auditMode){auditState.mode=b.dataset.auditMode;auditState.presentation=false;auditState.result='all';auditState.page=0;render();document.querySelector(`[data-audit-mode="${auditState.mode}"]`)?.focus();}
    if(b.hasAttribute('data-audit-reset')){auditState={mode:auditState.mode,course:'',person:'',year:'',from:'',to:'',edition:'',department:'',group:'',status:'active',result:'all',page:0,presentation:false};render();}
    if(b.dataset.auditStart){auditState.course=b.dataset.auditStart;auditState.page=0;$('#audit-course').value=auditState.course;SearchUI.syncSelect($('#audit-course'));updateAudit();}
    if(b.hasAttribute('data-audit-present')){auditState.presentation=!auditState.presentation;render();}
    if(b.dataset.auditResult){auditState.result=b.dataset.auditResult;auditState.page=0;updateAudit();document.querySelector(`.audit-result-tabs [data-audit-result="${auditState.result}"]`)?.focus({preventScroll:true});}
    if(b.dataset.auditPage){const step=b.dataset.auditPage;auditState.page+=Number(step);updateAudit();document.querySelector(`[data-audit-page="${step}"]:not(:disabled)`)?.focus({preventScroll:true});}
    if(b.dataset.auditDocs)profile(Number(b.dataset.auditDocs),'docs');
    if(b.hasAttribute('data-audit-export'))exportAudit();
});

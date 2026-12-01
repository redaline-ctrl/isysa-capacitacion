'use strict';
const SearchUI = (()=>{
    const selected=new WeakMap();let active=null,popup=null,items=[],highlight=-1,limit=30,choosing=false,serial=0;
    const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const unique=values=>[...new Map(values.filter(Boolean).map(v=>[norm(v),v])).values()].sort();
    function match(label,query){const tokens=norm(query).trim().split(/\s+/).filter(Boolean);return tokens.every(t=>norm(label).includes(t));}
    function peopleOptions(list=people){return list.map(p=>({kind:'person',label:p.name,value:p.name+' '+p.key,detail:(p.key.startsWith('PENDIENTE-')?'Clave pendiente':p.key)+' · '+p.group+' · '+(p.dept||'Departamento pendiente'),group:'Colaboradores'}));}
    function options(input){
        if(input._sourceSelect)return [...input._sourceSelect.options].filter(o=>!o.disabled).map(o=>({kind:'option',label:o.textContent,value:o.value,detail:'',group:'Opciones'}));
        const type=input.dataset.suggest;
        if(type==='instructors')return unique(courses.map(c=>c.instructor)).map(n=>({kind:'instructor',label:n,value:n,detail:'Instructor registrado',group:'Instructores'}));
        if(type==='courses' || type==='combined' || type==='global'&&route==='cursos'){
            const names=unique(courses.map(c=>c.name));
            return [...names.map(n=>({kind:'course',label:n,value:n,detail:`${courses.filter(c=>norm(c.name)===norm(n)).length} fecha(s) registrada(s)`,group:'Cursos'})),...optionsForInstructors()];
        }
        if(type==='participants'){
            const excluded=new Set(registration?.edition?records.filter(r=>r.c===registration.edition.id).map(r=>r.p):[]);
            return peopleOptions(people.filter(p=>p.active!==false&&!excluded.has(p.id)&&(!$('#registration-group').value||p.group===$('#registration-group').value)&&(!$('#registration-dept').value||p.dept===$('#registration-dept').value)));
        }
        if(type==='coverage'){
            const s=coverageState;
            return peopleOptions(people.filter(p=>p.active!==false&&(!s.group||p.group===s.group)&&(!s.department||(p.dept||'__pending')===s.department)));
        }
        return peopleOptions(people);
    }
    function optionsForInstructors(){return unique(courses.map(c=>c.instructor)).map(n=>({kind:'instructor',label:n,value:n,detail:'Ver cursos de este instructor',group:'Instructores'}));}
    function close(restore=true){
        if(active){active.setAttribute('aria-expanded','false');active.removeAttribute('aria-activedescendant');if(restore&&active._sourceSelect){sync(active);active.setCustomValidity('');}}
        popup?.remove();popup=null;active=null;items=[];highlight=-1;
    }
    function sync(input){const select=input._sourceSelect;if(select){input.value=select.value?select.selectedOptions[0]?.textContent||'':'';input.setCustomValidity('');}updateClear(input);}
    function updateClear(input){const clear=input.parentElement.querySelector('.suggest-clear');if(clear)clear.hidden=!input.value;}
    function position(){
        if(!popup||!active?.isConnected){close();return;}
        const r=active.parentElement.getBoundingClientRect(), viewport=window.visualViewport;
        const vh=viewport?.height||innerHeight,vw=viewport?.width||innerWidth;
        const width=Math.min(Math.max(r.width,300),vw-24), left=Math.max(12,Math.min(r.left,vw-width-12));
        const below=vh-r.bottom-12,above=r.top-12,up=below<180&&above>below;
        popup.style.width=width+'px';popup.style.left=left+'px';popup.style.maxHeight=Math.max(100,Math.min(330,up?above:below))+'px';
        popup.style.top=up?'auto':(r.bottom+6)+'px';popup.style.bottom=up?(vh-r.top+6)+'px':'auto';
    }
    function draw(){
        if(!active)return;
        const input=active,q=input._sourceSelect&&input.value===input._sourceSelect.selectedOptions[0]?.textContent?'':input.value;
        const candidates=options(input).filter(o=>match(o.label+' '+o.detail,q));items=candidates.slice(0,limit);highlight=-1;
        popup?.remove();popup=document.createElement('div');popup.className='suggest-popup';popup.id='suggest-list';popup.setAttribute('role','listbox');popup.setAttribute('aria-label','Sugerencias de búsqueda');
        let group='';popup.innerHTML=`<div class="suggest-count" role="presentation">${candidates.length} opciones · Escribe para filtrar</div>`+items.map((item,i)=>{
            const heading=group!==item.group?`<div class="suggest-group" role="presentation">${escapeHtml(item.group)}</div>`:'';group=item.group;
            return heading+`<div role="option" id="suggest-option-${i}" data-suggestion="${i}" aria-selected="false" class="suggest-option"><span class="suggest-symbol" aria-hidden="true">${icon(item.kind==='person'?'users':item.kind==='instructor'?'users':'book')}</span><span><strong>${escapeHtml(item.label)}</strong>${item.detail?`<small>${escapeHtml(item.detail)}</small>`:''}</span></div>`;
        }).join('')+(!items.length?'<div class="suggest-empty">No hay coincidencias. Prueba con una parte del nombre.</div>':'')+(candidates.length>limit?`<button type="button" class="suggest-more">Mostrar más (${candidates.length-limit})</button>`:'');
        (input.closest('dialog')||document.body).append(popup);input.setAttribute('aria-expanded','true');input.setAttribute('aria-controls',popup.id);input.removeAttribute('aria-activedescendant');position();
    }
    function open(input){if(active!==input){close();limit=30;}active=input;draw();}
    function pick(index){
        const item=items[index],input=active;if(!item||!input)return;
        const select=input._sourceSelect;selected.set(input,item);input.value=item.value;choosing=true;
        if(select){select.value=item.value;sync(input);input.setCustomValidity('');close(false);select.dispatchEvent(new Event('change',{bubbles:true}));}
        else{close(false);input.dispatchEvent(new Event('input',{bubbles:true}));}
        choosing=false;updateClear(input);input.focus({preventScroll:true});close(false);
    }
    function enhance(input){
        if(input.dataset.suggestReady)return;input.dataset.suggestReady='1';
        const wrapper=document.createElement('span');wrapper.className='suggest-control';input.before(wrapper);wrapper.append(input);
        input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('autocomplete','off');
        const label=input.getAttribute('aria-label')||input.closest('label')?.childNodes[0]?.textContent?.trim()||input.placeholder||'Buscar';
        input.setAttribute('aria-label',label);
        const clear=document.createElement('button');clear.type='button';clear.className='suggest-clear';clear.setAttribute('aria-label','Limpiar '+label);clear.textContent='×';
        const toggle=document.createElement('button');toggle.type='button';toggle.className='suggest-toggle';toggle.setAttribute('aria-label','Mostrar opciones de '+label);toggle.innerHTML='<span aria-hidden="true">⌄</span>';
        wrapper.append(clear,toggle);updateClear(input);
        clear.addEventListener('click',()=>{
            selected.delete(input);choosing=true;input.value='';
            if(input._sourceSelect){input._sourceSelect.value='';input._sourceSelect.dispatchEvent(new Event('change',{bubbles:true}));sync(input);input.setCustomValidity('');}
            else input.dispatchEvent(new Event('input',{bubbles:true}));choosing=false;
            input.focus();updateClear(input);open(input);
        });
        toggle.addEventListener('click',()=>{if(active===input){close();return;}input.focus();open(input);});
        input.addEventListener('focus',()=>{open(input);});input.addEventListener('click',()=>{if(active!==input)open(input);});
        input.addEventListener('input',()=>{
            if(!choosing)selected.delete(input);if(input._sourceSelect)input.setCustomValidity('Selecciona una opción de la lista.');
            updateClear(input);if(!choosing){limit=30;active=input;draw();}
        });
        input.addEventListener('keydown',e=>{
            if(e.key==='Escape'){if(active===input){e.preventDefault();e.stopPropagation();close();}return;}
            if(e.key==='Tab'){close();return;}
            if(e.key==='ArrowDown'||e.key==='ArrowUp'){
                e.preventDefault();if(active!==input)open(input);if(!items.length)return;
                highlight=highlight<0?(e.key==='ArrowDown'?0:items.length-1):(highlight+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
                popup.querySelectorAll('[role="option"]').forEach((el,i)=>{el.setAttribute('aria-selected',String(i===highlight));if(i===highlight)el.scrollIntoView({block:'nearest'});});
                input.setAttribute('aria-activedescendant','suggest-option-'+highlight);
            }
            if(e.key==='Enter'&&active===input){e.preventDefault();if(highlight>=0)pick(highlight);else if(items.length===1)pick(0);else if(input.id==='global-search'){close();if(route!=='cursos')location.hash='colaboradores';}}
        });
        input.addEventListener('blur',()=>setTimeout(()=>{if(active===input&&!wrapper.contains(document.activeElement)&&!popup?.contains(document.activeElement))close();},0));
    }
    function refresh(){
        const map={'global-search':'global','people-search':'people','course-search':'courses','coverage-query':'coverage','registration-search':'participants'};
        for(const [id,type]of Object.entries(map)){const input=document.getElementById(id);if(input){input.dataset.suggest=type;enhance(input);updateClear(input);}}
        document.querySelectorAll('[data-matrix-filter="person"], [data-matrix-filter="course"], #training-registration input[name="instructor"], [data-edit-catalog="editions"] input[name="instructor"]').forEach(input=>{
            input.dataset.suggest=input.name==='instructor'?'instructors':input.dataset.matrixFilter==='person'?'people':'combined';enhance(input);
        });
        document.querySelectorAll('#compare-course, #audit-course, #audit-person, #audit-department, #registration-course, #dept-filter, #registration-dept, #coverage-dept, [data-matrix-filter="department"]').forEach(select=>{
            if(select._searchProxy){sync(select._searchProxy);return;}
            const input=document.createElement('input');input.type='text';input.className='field';input.placeholder=select.options[0]?.textContent||'Selecciona una opción';input.dataset.suggest='select';
            input.required=select.required;input._sourceSelect=select;select._searchProxy=input;
            if(!select.id)select.id='search-select-'+(++serial);
            input.id=select.id+'-search';input.setAttribute('aria-label',select.getAttribute('aria-label')||select.closest('label')?.childNodes[0]?.textContent?.trim()||'Buscar opciones');
            select.classList.add('suggest-native');select.setAttribute('tabindex','-1');select.setAttribute('aria-hidden','true');select.before(input);enhance(input);sync(input);
            select.addEventListener('change',()=>sync(input));
            select.addEventListener('invalid',e=>{e.preventDefault();input.setCustomValidity('Selecciona una opción de la lista.');input.reportValidity();input.focus();});
        });
    }
    document.addEventListener('pointerdown',e=>{
        if(popup?.contains(e.target)){if(e.pointerType!=='touch')e.preventDefault();return;}
        if(active&&!active.parentElement.contains(e.target))close();
    });
    document.addEventListener('click',e=>{
        if(!popup?.contains(e.target))return;
        e.preventDefault();e.stopImmediatePropagation();
        const option=e.target.closest('[data-suggestion]');
        if(option)pick(Number(option.dataset.suggestion));
        else if(e.target.closest('.suggest-more')){limit+=30;draw();}
    });
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&popup){e.preventDefault();e.stopPropagation();close();}},true);
    document.addEventListener('scroll',()=>{if(popup)position();},true);window.addEventListener('resize',position);
    return {refresh,close,choice:input=>selected.get(input),syncSelect:select=>{if(select?._searchProxy)sync(select._searchProxy);},match};
})();

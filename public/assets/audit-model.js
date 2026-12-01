'use strict';
const AuditModel=(()=>{
    const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    function select({people,courses,records},s){
        const byPerson=new Map(people.map(p=>[p.id,p])),byCourse=new Map(courses.map(c=>[c.id,c]));
        const candidate=s.mode==='person'?byPerson.get(Number(s.person)):null;
        const person=candidate&&(!s.group||candidate.group===s.group)?candidate:null;
        const population=s.mode==='person'?(person?[person]:[]):people.filter(p=>(s.status==='all'||(s.status==='inactive'?p.active===false:p.active!==false))&&(!s.group||p.group===s.group)&&(!s.department||p.dept===s.department));
        const ids=new Set(population.map(p=>p.id));
        const editions=courses.filter(c=>(!s.year||c.date.startsWith(s.year))&&(!s.from||c.date>=s.from)&&(!s.to||c.date<=s.to)&&
            (s.mode==='person'||norm(c.name)===norm(s.course))&&(!s.edition||s.mode==='person'||c.id===Number(s.edition)));
        const editionIds=new Set(editions.map(c=>c.id));
        const participating=records.filter(r=>ids.has(r.p)&&editionIds.has(r.c));
        const attendedIds=new Set(participating.filter(r=>r.attendance==='asistio').map(r=>r.p));
        const without=population.filter(p=>!attendedIds.has(p.id));
        const pending=participating.filter(r=>byCourse.get(r.c).eval&&r.g===null);
        const evidence=participating.filter(r=>r.certificate_id);
        const missingEvidence=participating.filter(r=>r.attendance==='asistio'&&!r.certificate_id);
        let rows=participating.map(record=>({record,course:byCourse.get(record.c),person:byPerson.get(record.p)}));
        if(s.result==='without'&&s.mode!=='person')rows=without.map(person=>({person,record:null,course:null,history:participating.filter(r=>r.p===person.id)}));
        else if(s.result==='without')rows=rows.filter(x=>x.record.attendance!=='asistio');
        else if(s.result==='attended')rows=rows.filter(x=>x.record.attendance==='asistio');
        else if(s.result==='pending')rows=rows.filter(x=>x.course.eval&&x.record.g===null);
        else if(s.result==='evidence')rows=rows.filter(x=>x.record.certificate_id);
        else if(s.result==='missing-evidence')rows=rows.filter(x=>x.record.attendance==='asistio'&&!x.record.certificate_id);
        rows.sort((a,b)=>s.mode==='person'?(b.course?.date??'').localeCompare(a.course?.date??'')||(b.record?.id??0)-(a.record?.id??0):a.person.name.localeCompare(b.person.name)||(b.course?.date??'').localeCompare(a.course?.date??''));
        const pageSize=8,pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.max(0,Math.min(Number(s.page)||0,pages-1));
        const rawHours=participating.filter(r=>r.attendance==='asistio').reduce((sum,r)=>sum+Number(byCourse.get(r.c).hours||0),0);
        const hours=Math.round(rawHours*100)/100;
        return {person,population,editions,participating,attendedIds,without,pending,evidence,missingEvidence,rows,pages,page,pageSize,visible:rows.slice(page*pageSize,(page+1)*pageSize),hours,
            missingHours:participating.filter(r=>r.attendance==='asistio'&&!byCourse.get(r.c).hours).length,
            attendance:{asistio:participating.filter(r=>r.attendance==='asistio').length,no_asistio:participating.filter(r=>r.attendance==='no_asistio').length,sin_capturar:participating.filter(r=>r.attendance==='sin_capturar').length}};
    }
    return {select};
})();

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Run against an isolated database with authenticated QA clients from the HTTP smoke suite.
export async function checkCatalogAndFlatImport({admin, staff, person, edition}) {
    const training = () => admin.send('training', 200);
    const edit = (client, kind, id, payload, status) => client.send(`catalog/${kind}/${id}`, status, {method: 'PUT', payload});
    let data = await training();
    const p = data.people.find(p => p.id === person.id);
    const change = {employee_key: p.key, name: p.name, curp: p.curp, department: '', job_title: '', staff_group: p.group, active: '0', revision: p.revision};
    await edit(staff, 'employees', p.id, change, 403);
    await edit(admin, 'employees', p.id, change, 204);
    await edit(admin, 'employees', p.id, {...change, active: '1'}, 409);
    data = await training();
    const inactive = data.people.find(x => x.id === p.id);
    assert.equal(inactive.active, false);
    assert.equal(inactive.dept, '');
    assert.ok(data.records.some(r => r.p === p.id), 'A deactivated employee keeps the training history');
    await admin.post('catalog/participations', 422, {employee_id: p.id, edition_id: edition.id});
    await edit(admin, 'employees', p.id, {...change, department: 'Pruebas', job_title: 'Analista', active: '1', revision: inactive.revision}, 204);
    data = await training();
    const e = data.courses.find(e => e.id === edition.id);
    const editionData = {start_date: e.date, end_date: e.end, instructor: 'Instructor editado', duration_hours: '3.5', requires_evaluation: '1', revision: e.revision};
    await edit(staff, 'editions', e.id, editionData, 403);
    await edit(admin, 'editions', e.id, {...editionData, requires_evaluation: '0'}, 422);
    await edit(admin, 'editions', e.id, editionData, 204);
    await edit(admin, 'editions', e.id, editionData, 409);
    assert.equal((await training()).courses.find(x => x.id === e.id).instructor, 'Instructor editado');

    const bytes = readFileSync(new URL('../storage/private/sirce-fixtures/flat-grades.xlsx', import.meta.url));
    const upload = () => {
        const form = new FormData();
        form.append('confidence', new Blob([bytes]), 'flat-grades.xlsx');
        return form;
    };
    await admin.post('imports', 422, new FormData());
    const staged = await admin.post('imports', 201, upload());
    const review = await admin.send(`imports/${staged.id}`, 200);
    assert.equal(review.employees.length, 0);
    assert.equal(review.training.length, 6);
    assert.equal(review.training.filter(r => r.selected).length, 5);
    assert.ok(review.training.find(r => r.values.Calificacion_invalida).issues.some(s => s.includes('Aprovechamiento inválido')));
    const summary = await admin.post(`imports/${staged.id}/confirm`, 200, {
        revision: review.revision, rows: review.training.filter(r => r.selected).map(r => r.id), identities: {},
        sessions: Object.fromEntries(Object.keys(review.sessions).map(key => [key, {course_id: null, edition_id: null, evaluation: true}])),
    });
    assert.equal(summary.courses_created, 1);
    assert.equal(summary.editions_created, 5);
    assert.equal(summary.participations_created, 5);
    data = await training();
    const importedIds = new Set(data.courses.filter(c => c.name === 'BPM PRUEBA PLANA').map(c => c.id));
    const imported = data.records.filter(r => importedIds.has(r.c));
    assert.deepEqual(imported.map(r => r.g === null ? null : Number(r.g)).sort((a, b) => (a ?? -1) - (b ?? -1)), [null, 0, 1, 9.5, 10]);
    assert.ok(imported.every(r => r.attendance === 'sin_capturar'));
    assert.ok(data.courses.filter(c => importedIds.has(c.id)).every(c => c.instructor === null));
    assert.equal((await admin.post('imports', 200, upload())).id, staged.id);
    assert.equal((await training()).records.length, data.records.length);
    const emptyGrade = imported.find(r => r.g === null);
    const optional = data.courses.find(c => c.id === emptyGrade.c);
    await edit(admin,'editions',optional.id,{revision:optional.revision,start_date:optional.date,end_date:optional.end,
        instructor:null,duration_hours:null,requires_evaluation:'0'},204);
    let refreshed = await training();
    assert.equal(Boolean(refreshed.courses.find(c => c.id === optional.id).eval),false);
    assert.equal(refreshed.records.find(r => r.id === emptyGrade.id).g,null);
    assert.equal(refreshed.records.length,data.records.length,'Sin calificación conserva las inscripciones');
    await staff.send(`editions/${optional.id}/results`,422,{method:'PUT',payload:{results:[{id:emptyGrade.id,grade:8,attendance:'asistio',previous_grade:null,previous_attendance:'sin_capturar'}]}});
    console.log('Edición con permisos y concurrencia, bajas sin pérdida de historial e importación plana sobre 100 verificadas.');
}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const model = vm.runInNewContext(readFileSync(new URL('../public/assets/matrix.js', import.meta.url), 'utf8') + '\nMatrixModel;');
const people = Array.from({length: 20}, (_, i) => ({id: i+1, name: `Persona ${i+1}`, key: String(i+1), group: i < 10 ? 'Confianza' : 'Sindicato', dept: 'Campo', active: i !== 19}));
const courses = Array.from({length: 7}, (_, i) => ({id: i+1, name: i === 0 ? 'Protección ambiental' : `Curso ${i+1}`, date: i === 6 ? '2025-01-01' : '2026-01-01', eval: i !== 1}));
const records = [{p:1,c:1,g:null},{p:2,c:1,g:0},{p:3,c:1,g:9.5},{p:4,c:2,g:null},{p:20,c:1,g:7}];
const data = {people,courses,records};
let state = model.initial();
let result = model.select(data,state);
assert.equal(result.filteredPeople.length,4, 'Default hides people without enrollments and inactive people');
assert.equal(result.visibleCourses.length,2,'Only editions of people in the selection are shown by default');
assert.equal(result.pending,1);
assert.equal(result.ungraded,1);
assert.equal(result.graded,2);
state = {...state, enrolled:false, peoplePage:1,coursePage:2};
result = model.select(data,state);
assert.equal(result.visiblePeople[0].id,7);
assert.equal(result.visiblePeople.length,6);
assert.equal(result.visibleCourses.length,1);
assert.equal(result.filteredPeople.length,19);
assert.equal(result.exportRecords.length,4,'Export includes matching records across all pages');
result = model.select(data,{...state,person:'PERSONA 1',peoplePage:99});
assert.ok(result.visiblePeople.length > 0, 'Out of range page is clamped after filtering');
assert.ok(result.visiblePeople.every(p=>p.name.includes('1')));
assert.equal(model.select(data,{...state,course:'proteccion',result:'passed'}).filteredPeople[0].id,3);
assert.equal(model.select(data,{...state,result:'failed'}).filteredPeople[0].id,2,'Zero is a grade, not a missing result');
assert.equal(model.select(data,{...state,result:'ungraded'}).filteredPeople[0].id,4);
assert.equal(model.select(data,{...state,result:'pending'}).filteredPeople[0].id,1);
assert.equal(model.select(data,{...state,year:'2025'}).exportRecords.length,0);
assert.equal(model.select(data,{...state,group:'Sindicato',status:'all',result:'passed'}).filteredPeople[0].id,20);
assert.equal(model.select(data,{...state,course:'no existe'}).visibleCourses.length,0);
assert.equal(model.select(data,{...state,courseSize:1}).visibleCourses.length,1);
console.log('Matriz: filtros, paginación, cero, sin calificación, activos y exportación verificados.');

const exactData={people,courses:[
 {id:101,name:'BPM',instructor:'ANA',date:'2026-01-01',eval:true},
 {id:102,name:'INDUCCION BPM',instructor:'ANA MARIA',date:'2026-02-01',eval:true},
 {id:103,name:'BPM',instructor:'ANA',date:'2026-03-01',eval:true}],
 records:[{p:1,c:101,g:9},{p:1,c:102,g:10},{p:1,c:103,g:8}]};
assert.equal(model.select(exactData,{...model.initial(),course:'BPM',courseKind:'course'}).filteredCourses.length,2,'Course suggestion matches every edition of the exact course');
assert.equal(model.select(exactData,{...model.initial(),course:'ANA',courseKind:'instructor'}).filteredCourses.length,2,'Instructor suggestion does not include names containing the same prefix');
assert.equal(model.select(exactData,{...model.initial(),course:'BPM'}).filteredCourses.length,3,'Free text still permits partial search');

assert.equal(model.select(exactData,{...model.initial(),courseNames:['BPM']}).filteredCourses.length,2,'Comparison can select multiple named courses');
assert.equal(model.select(exactData,{...model.initial(),courseNames:['BPM','INDUCCION BPM']}).filteredCourses.length,3);

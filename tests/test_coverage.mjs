import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({document:{addEventListener(){}},people:[
    {id:1,name:'Ana Pérez',key:'1',group:'Confianza',dept:'A',active:true},
    {id:2,name:'Beto',key:'2',group:'Confianza',dept:'B',active:true},
    {id:3,name:'Carlos',key:'3',group:'Sindicato',dept:'A',active:true},
    {id:4,name:'Baja',key:'4',group:'Confianza',dept:'A',active:false},
    {id:5,name:'Diana',key:'5',group:'Sindicato',dept:'',active:true}],
    courses:[{id:1,date:'2025-01-01'},{id:2,date:'2026-03-01'}],records:[
    {p:1,c:1,attendance:'asistio'},{p:1,c:2,attendance:'asistio'},
    {p:2,c:2,attendance:'no_asistio'},{p:3,c:2,attendance:'sin_capturar'},
    {p:4,c:2,attendance:'asistio'},{p:5,c:1,attendance:'asistio'}],
    normalize:v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()});
vm.runInContext(readFileSync(new URL('../public/assets/coverage.js',import.meta.url),'utf8'),context);
const base={year:'',group:'',department:'',query:'',result:'without'};
const select=(extra={})=>context.coverageData({...base,...extra});
assert.equal(select().scoped.length,4,'Bajas excluidas');
assert.equal(select().trained,2,'Varias asistencias de una persona cuentan una sola vez');
assert.equal(select().missing,2);
assert.equal(select().rate,50);
assert.equal(select({year:'2026'}).trained,1,'Filtro anual usa fecha de inicio y solo asistencia confirmada');
assert.equal(select({query:'perez',result:'all'}).filtered.length,1,'Búsqueda sin tildes');
assert.equal(select({query:'perez',result:'all'}).rate,50,'La búsqueda de personas no altera el panorama');
assert.equal(select({department:'A'}).missing,1);
assert.equal(select({department:'__pending'}).scoped.length,1,'Departamento pendiente seleccionable');
assert.equal(select({group:'Confianza'}).scoped.length,2);
assert.equal(select({group:'Confianza'}).departments.reduce((n,d)=>n+d.total,0),2);
assert.equal(select({year:'1900',result:'with'}).filtered.length,0);
assert.equal(select({department:'No existe'}).rate,0,'Selecciones vacías no generan NaN');
console.log('Seguimiento: cobertura única, activos, periodo, grupos, departamentos, búsqueda y vacíos verificados.');

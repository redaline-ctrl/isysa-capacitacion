'use strict';

const MatrixModel = (() => {
    const normalize = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const initial = () => ({person: '', course: '', group: '', department: '', year: '', status: 'active',
        courseNames: [], enrolled: true, result: 'all', peoplePage: 0, coursePage: 0, pageSize: 6, courseSize: 3, focused: false});
    function matches(row, course, result) {
        if (!row) return false;
        if (result === 'pending') return Boolean(course.eval) && row.g === null;
        if (result === 'passed') return Boolean(course.eval) && row.g !== null && row.g >= 6;
        if (result === 'failed') return Boolean(course.eval) && row.g !== null && row.g < 6;
        if (result === 'ungraded') return !course.eval;
        return true;
    }
    function select({people, courses, records}, state) {
        let filteredCourses = courses.filter(c => (!state.courseNames?.length || state.courseNames.some(name=>normalize(name)===normalize(c.name))) && (state.courseKind === 'course' ? normalize(c.name) === normalize(state.course) :
            state.courseKind === 'instructor' ? normalize(c.instructor) === normalize(state.course) :
            normalize(c.name + ' ' + (c.instructor ?? '')).includes(normalize(state.course))) &&
            (!state.year || c.date.startsWith(state.year)));
        if (state.result !== 'all') filteredCourses = filteredCourses.filter(c => records.some(r => r.c === c.id && matches(r,c,state.result)));
        const courseMap = new Map(filteredCourses.map(c => [c.id, c]));
        const matchingRecords = records.filter(r => courseMap.has(r.c) && matches(r, courseMap.get(r.c), state.result));
        const matchingPeople = new Set(matchingRecords.map(r => r.p));
        const filteredPeople = people.filter(p => normalize(p.name + ' ' + p.key).includes(normalize(state.person)) &&
            (!state.group || p.group === state.group) && (!state.department || p.dept === state.department) &&
            (state.status === 'all' || (state.status === 'inactive' ? p.active === false : p.active !== false)) &&
            ((!state.enrolled && state.result === 'all') || matchingPeople.has(p.id)));
        const peopleIds = new Set(filteredPeople.map(p => p.id));
        if (state.enrolled || state.result !== 'all') filteredCourses = filteredCourses.filter(c => matchingRecords.some(r => r.c === c.id && peopleIds.has(r.p)));
        const courseIds = new Set(filteredCourses.map(c => c.id));
        const peoplePages = Math.max(1, Math.ceil(filteredPeople.length / state.pageSize));
        const coursePages = Math.max(1, Math.ceil(filteredCourses.length / state.courseSize));
        const peoplePage = Math.max(0, Math.min(peoplePages - 1, state.peoplePage));
        const coursePage = Math.max(0, Math.min(coursePages - 1, state.coursePage));
        const scoped = records.filter(r => peopleIds.has(r.p) && courseIds.has(r.c));
        return {filteredPeople, filteredCourses, peoplePages, coursePages, peoplePage, coursePage,
            visiblePeople: filteredPeople.slice(peoplePage * state.pageSize, (peoplePage + 1) * state.pageSize),
            visibleCourses: filteredCourses.slice(coursePage * state.courseSize, (coursePage + 1) * state.courseSize),
            byPair: new Map(scoped.map(r => [`${r.p}-${r.c}`, r])),
            exportRecords: matchingRecords.filter(r => peopleIds.has(r.p)),
            total: scoped.length, pending: scoped.filter(r => courseMap.get(r.c).eval && r.g === null).length,
            graded: scoped.filter(r => courseMap.get(r.c).eval && r.g !== null).length,
            ungraded: scoped.filter(r => !courseMap.get(r.c).eval).length};
    }
    return {initial, select, matches};
})();

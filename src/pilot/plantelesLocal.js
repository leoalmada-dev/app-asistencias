import Dexie, { liveQuery } from 'dexie';

const db = new Dexie('miPlantel-ASIS10');
db.version(1).stores({ planteles: 'cuentaId' });
db.version(2).stores({ operaciones: '++orden, cuentaId, [cuentaId+practicaId], &id' });

function ordenar(practicas) {
  return Array.from(practicas.values()).sort((a, b) =>
    b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora) || a.id.localeCompare(b.id));
}

function practicaProyectada(operacion) {
  return { ...operacion.practica, revision: (operacion.practica.revision ?? 0) + 1 };
}

export function leerOperaciones(cuentaId) {
  return db.operaciones.where('cuentaId').equals(cuentaId).sortBy('orden');
}

export function observarCopia(cuentaId) {
  return liveQuery(() => db.transaction('r', db.planteles, db.operaciones, async () => {
    const copia = await db.planteles.get(cuentaId);
    if (!copia) return null;
    const operaciones = await leerOperaciones(cuentaId);
    const bloqueadas = new Set(operaciones.filter(operacion => operacion.bloqueada).map(operacion => operacion.practicaId));

    return copia.equipos.map(equipo => {
      if (!equipo.practicas) return equipo;
      const practicas = new Map(equipo.practicas.map(practica => [practica.id, practica]));
      for (const operacion of operaciones.filter(item => item.equipoId === equipo.id)) {
        practicas.set(operacion.practicaId, {
          ...practicaProyectada(operacion),
          sincronizacion: bloqueadas.has(operacion.practicaId) ? 'bloqueada' : 'pendiente',
        });
      }
      return { ...equipo, practicas: ordenar(practicas) };
    });
  }));
}

export function guardarDescarga(cuentaId, equipos, signal) {
  return db.transaction('rw', db.planteles, async () => {
    const anterior = await db.planteles.get(cuentaId);
    const equiposAnteriores = new Map(anterior?.equipos.map(equipo => [equipo.id, equipo]));
    // A read sent before a write can return later. There are no remote deletions in this pilot.
    const nuevosEquipos = equipos.map(equipo => {
      const copia = equiposAnteriores.get(equipo.id)?.practicas ?? [];
      const practicas = new Map(copia.map(practica => [practica.id, practica]));
      for (const practica of equipo.practicas) {
        if (practica.revision >= (practicas.get(practica.id)?.revision ?? 0)) practicas.set(practica.id, practica);
      }
      return { ...equipo, practicas: ordenar(practicas) };
    });
    signal.throwIfAborted();
    await db.planteles.put({ cuentaId, equipos: nuevosEquipos });
  });
}

export function guardarLocal(cuentaId, equipoId, practica, signal) {
  return db.transaction('rw', db.planteles, db.operaciones, async () => {
    const copia = await db.planteles.get(cuentaId);
    const equipo = copia?.equipos.find(item => item.id === equipoId);
    if (!Array.isArray(equipo?.practicas)) throw new Error('Primero descargá el plantel.');

    const operaciones = await db.operaciones.where('[cuentaId+practicaId]').equals([cuentaId, practica.id]).sortBy('orden');
    const ultima = operaciones.at(-1);
    const actual = ultima ? practicaProyectada(ultima) : equipo.practicas.find(item => item.id === practica.id);
    if (actual?.revision !== practica.revision || operaciones.some(item => item.bloqueada || item.equipoId !== equipoId)) {
      throw Object.assign(new Error('La práctica cambió.'), { code: 'PT409' });
    }

    // One durable row holds the complete local practice and the immutable operation to send.
    signal.throwIfAborted();
    await db.operaciones.add({ id: crypto.randomUUID(), cuentaId, equipoId, practicaId: practica.id, practica });
    return practica.id;
  });
}

export function marcarBloqueada(orden) {
  return db.operaciones.update(orden, { bloqueada: true });
}

export function confirmarLocal(operacion, revision, signal) {
  return db.transaction('rw', db.planteles, db.operaciones, async () => {
    const actual = await db.operaciones.get(operacion.orden);
    if (!actual) return;
    const copia = await db.planteles.get(actual.cuentaId);
    const equipo = copia?.equipos.find(item => item.id === actual.equipoId);
    if (!equipo) throw new Error('Falta la copia del plantel.');

    const practicas = new Map(equipo.practicas.map(item => [item.id, item]));
    if (revision >= (practicas.get(actual.practicaId)?.revision ?? 0)) {
      practicas.set(actual.practicaId, { ...actual.practica, revision });
      equipo.practicas = ordenar(practicas);
    }

    signal.throwIfAborted();
    await db.planteles.put(copia);
    await db.operaciones.delete(actual.orden);
  });
}

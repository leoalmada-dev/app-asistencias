import Dexie, { liveQuery } from 'dexie';
import { espacio } from './entorno';

const db = new Dexie(espacio);
db.version(1).stores({ planteles: 'cuentaId' });
db.version(2).stores({ operaciones: '++orden, cuentaId, [cuentaId+practicaId], &id' });
// Reassess operations that the previous version could only stop on a stale revision.
db.version(3).stores({}).upgrade(tx => tx.table('operaciones').toCollection().modify(operacion => {
  delete operacion.bloqueada;
}));

function ordenar(practicas) {
  return Array.from(practicas.values()).sort((a, b) =>
    b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora) || a.id.localeCompare(b.id));
}

function practicaProyectada(operacion) {
  const practica = { ...operacion.practica, revision: (operacion.practica.revision ?? 0) + 1 };
  delete practica.base;
  return practica;
}

export function idEnvio(operacion) {
  return operacion.resolucion?.id ?? operacion.id;
}

export function requiereEleccion(operacion) {
  return Boolean(operacion.conflicto && !operacion.resolucion);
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
    const conflictos = new Map(operaciones.filter(operacion => operacion.conflicto).map(operacion => [operacion.practicaId, operacion]));

    return copia.equipos.map(equipo => {
      if (!equipo.practicas) return equipo;
      const practicas = new Map(equipo.practicas.map(practica => [practica.id, practica]));
      for (const operacion of operaciones.filter(item => item.equipoId === equipo.id)) {
        const conflicto = conflictos.get(operacion.practicaId);
        practicas.set(operacion.practicaId, {
          ...practicaProyectada(operacion),
          conflicto: conflicto?.conflicto,
          resolucion: conflicto?.resolucion,
          sincronizacion: bloqueadas.has(operacion.practicaId) ? 'bloqueada' : conflicto ? 'conflicto' : 'pendiente',
        });
      }
      return { ...equipo, practicas: ordenar(practicas) };
    });
  }));
}

function porNombre(a, b) {
  return a.nombre.localeCompare(b.nombre, 'es') || a.id.localeCompare(b.id);
}

export function guardarDescarga(cuentaId, equipos, signal) {
  return db.transaction('rw', db.planteles, async () => {
    const anterior = await db.planteles.get(cuentaId);
    const equiposAnteriores = new Map(anterior?.equipos.map(equipo => [equipo.id, equipo]));
    // A read sent before a write can return later. There are no remote deletions in the account API.
    for (const equipo of equipos) {
      const previo = equiposAnteriores.get(equipo.id);
      const jugadores = new Map(previo?.jugadores.map(jugador => [jugador.id, jugador]));
      for (const jugador of equipo.jugadores) {
        if ((jugador.revision ?? 0) >= (jugadores.get(jugador.id)?.revision ?? 0)) jugadores.set(jugador.id, jugador);
      }
      const copia = previo?.practicas ?? [];
      const practicas = new Map(copia.map(practica => [practica.id, practica]));
      for (const practica of equipo.practicas) {
        if (practica.revision >= (practicas.get(practica.id)?.revision ?? 0)) practicas.set(practica.id, practica);
      }
      // The team, each player and each practice advance independently.
      const ficha = (previo?.revision ?? 0) > (equipo.revision ?? 0) ? previo : equipo;
      equiposAnteriores.set(equipo.id, { ...ficha, jugadores: [...jugadores.values()].sort(porNombre), practicas: ordenar(practicas) });
    }
    const nuevosEquipos = [...equiposAnteriores.values()].sort(porNombre);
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
    if (Boolean(actual) !== Boolean(practica.revision) || operaciones.some(item => item.bloqueada || item.conflicto || item.equipoId !== equipoId)) {
      throw Object.assign(new Error('La práctica cambió.'), { code: 'PT409' });
    }

    // One durable row holds the complete local practice and the immutable operation to send.
    signal.throwIfAborted();
    await db.operaciones.add({ id: crypto.randomUUID(), cuentaId, equipoId, practicaId: practica.id, practica });
    return practica.id;
  });
}

function actualizarOperacion(operacion, cambios) {
  return db.operaciones.where('orden').equals(operacion.orden)
    .filter(actual => idEnvio(actual) === idEnvio(operacion) && !requiereEleccion(actual))
    .modify(cambios);
}

export function marcarBloqueada(operacion) {
  return actualizarOperacion(operacion, { bloqueada: true });
}

export function conservarConflicto(operacion, conflicto) {
  return actualizarOperacion(operacion, { conflicto, resolucion: null });
}

export function elegirVersion(cuentaId, practicaId, reciboId, elegir, signal) {
  return db.transaction('rw', db.operaciones, async () => {
    const cola = await db.operaciones.where('[cuentaId+practicaId]').equals([cuentaId, practicaId]).toArray();
    const operacion = cola.find(item => requiereEleccion(item) && item.conflicto.operacion_id === reciboId);
    if (!operacion || operacion.bloqueada || !['local', 'servidor'].includes(elegir)) {
      throw new Error('La revisión disponible cambió. Volvé a revisar las versiones.');
    }
    signal.throwIfAborted();
    await db.operaciones.update(operacion.orden, { resolucion: { id: crypto.randomUUID(), resolver: reciboId, elegir } });
  });
}

export function confirmarLocal(operacion, resultado, signal) {
  return db.transaction('rw', db.planteles, db.operaciones, async () => {
    const actual = await db.operaciones.get(operacion.orden);
    if (!actual || idEnvio(actual) !== idEnvio(operacion) || requiereEleccion(actual)) return;
    const copia = await db.planteles.get(actual.cuentaId);
    const equipo = copia?.equipos.find(item => item.id === actual.equipoId);
    if (!equipo) throw new Error('Falta la copia del plantel.');

    const practicas = new Map(equipo.practicas.map(item => [item.id, item]));
    if (resultado.revision >= (practicas.get(actual.practicaId)?.revision ?? 0)) {
      const confirmada = resultado.practica ?? { ...practicaProyectada(actual), revision: resultado.revision };
      practicas.set(actual.practicaId, confirmada);
      equipo.practicas = ordenar(practicas);
    }

    signal.throwIfAborted();
    await db.planteles.put(copia);
    await db.operaciones.delete(actual.orden);
  });
}

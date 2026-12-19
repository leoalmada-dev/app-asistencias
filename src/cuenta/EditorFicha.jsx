import { useEffect, useRef, useState } from 'react';
import { CATEGORIAS_POSICION } from '../data/posiciones';
import { getPosData } from '../utils/posiciones';
import { descargarPlanteles, enviarEdicion } from './data';
import { compararFicha, datosFicha } from './fichas';

const etiquetas = {
  nombre: 'Nombre', modalidad: 'Modalidad', numero: 'Número',
  posicion: 'Posición principal', posicion_secundaria: 'Posición secundaria',
};

function valorVisible(campo, valor) {
  if (valor == null) return 'Sin asignar';
  if (campo === 'modalidad') return 'Fútbol ' + valor;
  return campo.startsWith('posicion') ? getPosData(valor)?.label ?? valor : valor;
}

function Posicion({ campo, valor, principal, onChange }) {
  return <div className="col-sm-6">
    <label className="form-label" htmlFor={campo}>{etiquetas[campo]}</label>
    <select className="form-select" id={campo} disabled={principal === null} value={valor ?? ''}
      onChange={event => onChange(event.target.value || null)}>
      <option value="">Sin asignar</option>
      {CATEGORIAS_POSICION.map(grupo => <optgroup label={grupo.categoria} key={grupo.categoria}>
        {grupo.posiciones.filter(pos => pos.value !== principal).map(pos =>
          <option key={pos.value} value={pos.value}>{pos.label}</option>)}
      </optgroup>)}
    </select>
  </div>;
}

export default function EditorFicha({ cuentaId, edicion, equipo, habilitado, obtenerToken, clave, terminar }) {
  const { base, jugadorId, equipoId } = edicion;
  const [datos, setDatos] = useState(edicion.datos ?? base);
  const [conflicto, setConflicto] = useState(edicion.conflicto);
  const [guardada, setGuardada] = useState(edicion.guardada);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const envio = useRef(null);
  useEffect(() => () => envio.current?.abort(), []);

  function cambiar(cambios) {
    setDatos({ ...datos, ...cambios });
    setError('');
  }

  function buscar(plantel) {
    return jugadorId ? plantel.jugadores.find(j => j.id === jugadorId) : plantel;
  }

  async function guardar(eleccion) {
    const token = obtenerToken(cuentaId);
    if (!habilitado || !token || envio.current) return;
    const local = { ...datos, nombre: datos.nombre.trim() };
    if (!local.nombre) return setError('Ingresá un nombre.');
    if (jugadorId) local.numero = datos.numero ? Number(datos.numero) : null;
    const intento = { equipoId, jugadorId, base, datos: local };
    const controller = new AbortController();
    const { signal } = controller;
    envio.current = controller;
    setEnviando(true);
    setError('');
    let revision = guardada;
    try {
      let actual = buscar(equipo);
      const actualizar = async () => {
        const equipos = await descargarPlanteles(cuentaId, token, signal);
        return buscar(equipos.find(item => item.id === equipoId));
      };
      // A lost response is safe to retry against the same snapshot. Once the
      // server confirms, only refresh the copy, even after reloading this tab.
      sessionStorage.setItem(clave, JSON.stringify({ ...intento, conflicto, guardada }));
      for (let paso = 0; !revision && paso < 2; paso++) {
        const comparacion = compararFicha(base, local, datosFicha(actual));
        const mismaVersion = eleccion && conflicto.revision === actual.revision;
        if (comparacion.diferencias.length && !mismaVersion) {
          const revisar = { ...comparacion, revision: actual.revision };
          setConflicto(revisar);
          sessionStorage.setItem(clave, JSON.stringify({ ...intento, conflicto: revisar }));
          if (eleccion) setError('La ficha volvió a cambiar. Revisá los nuevos valores.');
          return;
        }
        if (eleccion && !mismaVersion) {
          setConflicto(null);
          sessionStorage.setItem(clave, JSON.stringify(intento));
          setError('La ficha volvió a cambiar. Revisá los datos antes de guardar.');
          return;
        }
        try {
          revision = await enviarEdicion(token, equipoId, jugadorId, actual.revision,
            comparacion[eleccion ?? 'propia'], signal);
        } catch (fallo) {
          if (fallo.code !== 'PT409' || paso > 0) throw fallo;
          actual = await actualizar();
        }
      }
      setGuardada(revision);
      sessionStorage.setItem(clave, JSON.stringify({ ...intento, guardada: revision }));
      const confirmada = await actualizar();
      if (confirmada.revision < revision) throw new Error();
      if (!signal.aborted) terminar(confirmada.revision === revision
        ? 'Cambios guardados en tu cuenta.' : 'Cambios guardados. Ya hay una versión más reciente.');
    } catch (fallo) {
      if (signal.aborted) return;
      if (revision) setError('Cambios guardados. Actualizá la lista para verlos.');
      else if (fallo.code === '23505') setError('Ese número ya está en uso en este plantel. Elegí otro o dejalo vacío.');
      else if (fallo.code === 'PT409') setError('La ficha volvió a cambiar. Volvé a revisar los datos.');
      else if (['22023', '42501', '22P02', '22003'].includes(fallo.code)) setError('Revisá los datos y el plantel elegido.');
      else setError('No pudimos confirmar los cambios. Revisá la conexión y volvé a intentar.');
    } finally {
      envio.current = null;
      setEnviando(false);
    }
  }

  const bloqueado = !habilitado || enviando;
  return <form onSubmit={event => { event.preventDefault(); if (!conflicto || guardada) guardar(); }}>
    <h2 className="h5">{jugadorId ? 'Editar jugador' : 'Editar plantel'}</h2>
    <p className="small text-body-secondary text-break">{equipo.nombre} · Fútbol {equipo.modalidad}</p>
    <fieldset disabled={bloqueado || !!conflicto || !!guardada}>
      <div className="row g-3 mb-3">
        <div className="col-sm-8">
          <label className="form-label" htmlFor="editar-nombre">{jugadorId ? 'Nombre del jugador' : 'Nombre del plantel'}</label>
          <input className="form-control" id="editar-nombre" required maxLength={120} autoFocus
            value={datos.nombre} onChange={event => cambiar({ nombre: event.target.value })} />
        </div>
        {jugadorId ? <>
          <div className="col-sm-4">
            <label className="form-label" htmlFor="numero">Número</label>
            <input className="form-control" id="numero" type="number" min="1" max="2147483647"
              placeholder="Opcional" value={datos.numero ?? ''} onChange={event => cambiar({ numero: event.target.value })} />
          </div>
          <Posicion campo="posicion" valor={datos.posicion} onChange={posicion => cambiar({
            posicion, posicion_secundaria: !posicion || posicion === datos.posicion_secundaria ? null : datos.posicion_secundaria,
          })} />
          <Posicion campo="posicion_secundaria" valor={datos.posicion_secundaria} principal={datos.posicion}
            onChange={posicion_secundaria => cambiar({ posicion_secundaria })} />
        </> : <div className="col-sm-4">
          <label className="form-label" htmlFor="editar-modalidad">Modalidad</label>
          <select className="form-select" id="editar-modalidad" value={datos.modalidad}
            onChange={event => cambiar({ modalidad: Number(event.target.value) })}>
            <option value="7">Fútbol 7</option>
            <option value="11">Fútbol 11</option>
          </select>
        </div>}
      </div>
    </fieldset>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {conflicto && !guardada ? <section className="border rounded p-3 mb-2">
      <h3 className="h6">La ficha cambió en otro dispositivo</h3>
      <p className="small">Elegí qué conservar para estas diferencias. Los demás cambios se combinan.</p>
      <table className="table table-sm small text-break">
        <thead><tr><th>Dato</th><th>Tu versión</th><th>En la cuenta</th></tr></thead>
        <tbody>{conflicto.diferencias.map(campo => <tr key={campo}>
          <th scope="row">{etiquetas[campo]}</th>
          <td>{valorVisible(campo, conflicto.propia[campo])}</td>
          <td>{valorVisible(campo, conflicto.remota[campo])}</td>
        </tr>)}</tbody>
      </table>
      <div className="d-flex flex-wrap gap-2">
        <button className="btn btn-primary" type="button" disabled={bloqueado} onClick={() => guardar('propia')}>Usar mi versión</button>
        <button className="btn btn-outline-primary" type="button" disabled={bloqueado} onClick={() => guardar('remota')}>Usar la de la cuenta</button>
        <button className="btn btn-link" type="button" disabled={enviando} onClick={() => {
          setConflicto(null);
          setError('');
          sessionStorage.setItem(clave, JSON.stringify({ equipoId, jugadorId, base, datos }));
        }}>Volver a editar</button>
      </div>
    </section> : <button className="btn btn-primary" type="submit" disabled={bloqueado}>
      {enviando ? 'Guardando…' : guardada ? 'Actualizar lista' : 'Guardar cambios'}
    </button>}
    <button type="button" className="btn btn-link" disabled={enviando} onClick={() => terminar('')}>{guardada ? 'Cerrar' : 'Cancelar'}</button>
  </form>;
}

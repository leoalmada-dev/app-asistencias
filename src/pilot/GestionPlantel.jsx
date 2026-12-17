import { useEffect, useRef, useState } from 'react';
import { ListaPracticas } from './Practicas';
import { descargarPlanteles, enviarAlta } from './data';

export default function GestionPlantel({ cuentaId, equipos, equipo, seleccionar, habilitado, obtenerToken, puedeGuardar }) {
  // Keep only the current online attempt in this tab. A reload must not mint another UUID.
  const clave = 'miplantel-alta-' + cuentaId;
  const [pendiente, setPendiente] = useState(() => JSON.parse(sessionStorage.getItem(clave)));
  const [nuevo, setNuevo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [entrada, setEntrada] = useState(pendiente?.nombre ?? '');
  const envio = useRef(null);
  const crear = pendiente ? !pendiente.equipoId : nuevo || !equipo;
  const destino = pendiente?.equipoId ?? equipo?.id;
  const plantel = equipos.find(item => item.id === destino);
  const confirmado = pendiente && (crear
    ? equipos.some(item => item.id === pendiente.id)
    : plantel?.jugadores.some(item => item.id === pendiente.id));

  useEffect(() => () => envio.current?.abort(), []);

  // A periodic download may confirm the write even if its HTTP response was lost.
  useEffect(() => {
    if (!confirmado) return;
    envio.current?.abort();
    sessionStorage.removeItem(clave);
    setEntrada('');
    seleccionar(pendiente.equipoId ?? pendiente.id);
    setAviso(pendiente.nombre + (pendiente.equipoId ? ' se incorporó al plantel.' : ' se creó correctamente.'));
    setError('');
    setNuevo(false);
    setPendiente(null);
  }, [clave, confirmado, pendiente, seleccionar]);

  async function guardar(event) {
    event.preventDefault();
    const token = obtenerToken(cuentaId);
    if (!habilitado || !token || envio.current) return;
    const form = new FormData(event.currentTarget);
    const nombre = pendiente?.nombre ?? entrada.trim();
    setAviso('');
    if (!nombre) {
      setError('Ingresá un nombre.');
      return;
    }
    const alta = pendiente ?? {
      id: crypto.randomUUID(), nombre,
      ...(crear ? { modalidad: Number(form.get('modalidad')) } : { equipoId: equipo.id }),
    };
    const controller = new AbortController();
    const { signal } = controller;
    envio.current = controller;
    setEnviando(true);
    setError('');
    let guardada = false;
    try {
      sessionStorage.setItem(clave, JSON.stringify(alta));
      setPendiente(alta);
      await enviarAlta(token, alta, signal);
      guardada = true;
      await descargarPlanteles(cuentaId, token, signal);
    } catch (fallo) {
      if (signal.aborted) return;
      if (!guardada && ['22023', '42501', 'PT409'].includes(fallo.code)) {
        sessionStorage.removeItem(clave);
        setPendiente(null);
        setError('No se pudo guardar. Revisá los datos y el plantel elegido.');
      } else {
        setError(guardada ? 'Alta guardada. Reintentá para actualizar la lista.'
          : 'No pudimos confirmar el alta. Reintentá con los mismos datos.');
      }
    } finally {
      envio.current = null;
      setEnviando(false);
    }
  }

  function cambiar(id) {
    setError('');
    setAviso('');
    setEntrada('');
    setNuevo(!id);
    if (id) seleccionar(id);
  }

  return <>
    {habilitado && <p className="small text-body-secondary">Crear planteles y agregar jugadores requiere conexión.</p>}
    {!habilitado && <p className="text-body-secondary">Para crear planteles o agregar jugadores necesitás conexión y una sesión activa.</p>}
    {!equipo && <p>Esta cuenta no tiene planteles. Creá el primero para empezar.</p>}
    {plantel && !crear && <>
      <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
        <label className="form-label mb-0" htmlFor="plantel">Elegí un plantel</label>
        <button className="btn btn-outline-primary btn-sm" disabled={!habilitado || !!pendiente}
          onClick={() => cambiar(null)}>Nuevo plantel</button>
      </div>
      <select id="plantel" className="form-select" value={destino} disabled={!!pendiente}
        onChange={event => cambiar(event.target.value)}>
        {equipos.map(item => <option value={item.id} key={item.id}>{item.nombre} · Fútbol {item.modalidad}</option>)}
      </select>
      <h2 className="h5 mt-4">Jugadores ({plantel.jugadores.length})</h2>
      {plantel.jugadores.length ? <ul aria-label="Jugadores" className="list-group list-group-flush">
        {plantel.jugadores.map(jugador => <li className="list-group-item text-break px-0" key={jugador.id}>{jugador.nombre}</li>)}
      </ul> : <p>Agregá jugadores para tomar asistencia en la primera práctica.</p>}
    </>}
    {crear && <h2 className="h5">Nuevo plantel</h2>}
    {aviso && <p role="status" className="text-success text-break mt-2">{aviso}</p>}
    <form className="mt-3" onSubmit={guardar} key={crear ? 'nuevo' : destino}>
      <fieldset disabled={!habilitado || enviando}>
        <div className="row g-2 align-items-end">
          <div className="col-sm">
            <label className="form-label" htmlFor="nombre-alta">{crear ? 'Nombre del plantel' : 'Nombre del jugador'}</label>
            <input className="form-control" id="nombre-alta" name="nombre" required maxLength={120} readOnly={!!pendiente}
              value={entrada} autoComplete="off" onChange={event => {
                // Pin the destination even if another session adds a team earlier in the list.
                if (equipo) seleccionar(equipo.id);
                else setNuevo(true);
                setEntrada(event.target.value);
                setAviso('');
                setError('');
              }} />
          </div>
          {crear && <div className="col-sm-4">
            <label className="form-label" htmlFor="modalidad">Modalidad</label>
            <select className="form-select" name="modalidad" id="modalidad" defaultValue={pendiente?.modalidad ?? 7} disabled={!!pendiente} onChange={() => setNuevo(true)}>
              <option value="7">Fútbol 7</option>
              <option value="11">Fútbol 11</option>
            </select>
          </div>}
          <div className={crear ? 'col-12 mt-3' : 'col-sm-auto'}>
            <button type="submit" className="btn btn-primary">
              {enviando ? 'Guardando…' : pendiente ? 'Reintentar alta' : crear ? 'Crear plantel' : 'Agregar jugador'}
            </button>
            {crear && equipo && !pendiente && <button type="button" className="btn btn-link" onClick={() => cambiar(equipo.id)}>Cancelar</button>}
          </div>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-danger mt-2">{error}</p>}
      {pendiente && !enviando && !error && <p role="status">Verificando el alta. Podés reintentar sin duplicarla.</p>}
    </form>
    {!crear && plantel && <ListaPracticas equipo={plantel} puedeGuardar={puedeGuardar && plantel.jugadores.length > 0} />}
  </>;
}

import { useState } from 'react';
import { nombreJugador } from './fichas';

function valorVisible(campo, valor) {
  if (campo === 'notas') return valor || 'Sin notas';
  if (valor.presente) return 'Presente';
  return valor.motivo ? `Ausente · ${valor.motivo}` : 'Ausente';
}

export default function ConflictoPractica({ equipo, practica, onElegir }) {
  const { conflicto, resolucion } = practica;
  const [elegir, setElegir] = useState('');
  const [esperando, setEsperando] = useState(false);
  const [error, setError] = useState('');

  async function confirmar(event) {
    event.preventDefault();
    if (!elegir || esperando || resolucion) return;
    setEsperando(true);
    setError('');
    try {
      await onElegir(practica.id, conflicto.operacion_id, elegir);
    } catch (error) {
      setError(error.message);
    } finally {
      setEsperando(false);
    }
  }

  return (
    <section className="border rounded p-3 mb-4" aria-labelledby="conflicto-titulo">
      <h2 className="h5" id="conflicto-titulo">Revisar cambios incompatibles</h2>
      <p>Guardaste estos cambios mientras otro dispositivo editaba la práctica. Elegí qué versión conservar para las diferencias. Los cambios compatibles se mantienen.</p>
      {conflicto.operacion_id !== conflicto.conflicto_id && (
        <p role="status" className="text-danger">La versión sincronizada cambió. Revisá la nueva comparación antes de confirmar.</p>
      )}
      <div className="table-responsive">
        <table className="table table-sm" aria-label="Valores en conflicto">
          <thead>
            <tr><th scope="col">Dato</th><th scope="col">En este dispositivo</th><th scope="col">Versión sincronizada</th></tr>
          </thead>
          <tbody className="text-break" style={{ whiteSpace: 'pre-wrap' }}>
            {conflicto.campos.map(campo => (
              <tr key={campo}>
                <th scope="row">{campo === 'notas' ? 'Notas' : nombreJugador(equipo.jugadores.find(jugador => jugador.id === campo) ?? { nombre: 'Asistencia' })}</th>
                <td>{valorVisible(campo, conflicto.local[campo])}</td>
                <td>{valorVisible(campo, conflicto.servidor[campo])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {resolucion && <p role="status">La elección está guardada en este dispositivo y se enviará cuando haya conexión.</p>}
      {!resolucion && practica.sincronizacion !== 'bloqueada' && (
        <form onSubmit={confirmar}>
          <fieldset className="mb-3" disabled={esperando}>
            <legend className="h6">Versión para conservar</legend>
            <div className="form-check">
              <input type="radio" id="elegir-local" name="version-practica" className="form-check-input"
                checked={elegir === 'local'} onChange={() => setElegir('local')} required />
              <label className="form-check-label" htmlFor="elegir-local">Conservar lo de este dispositivo</label>
            </div>
            <div className="form-check">
              <input type="radio" id="elegir-servidor" name="version-practica" className="form-check-input"
                checked={elegir === 'servidor'} onChange={() => setElegir('servidor')} />
              <label className="form-check-label" htmlFor="elegir-servidor">Conservar la versión sincronizada</label>
            </div>
          </fieldset>
          <button type="submit" className="btn btn-primary" disabled={esperando || !elegir}>Confirmar versión</button>
        </form>
      )}
    </section>
  );
}

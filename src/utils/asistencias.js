// Ambas fuentes conservan sus identificadores originales. Una falta requiere
// registro explícito, pero el porcentaje histórico incluye todas las prácticas.
export function resumirAsistencias(jugadores, entrenamientos, { anio, mes }) {
  const periodo = entrenamientos.filter(({ fecha = '' }) =>
    (!anio || fecha?.startsWith(anio)) && (!mes || fecha?.slice(5, 7) === mes));

  return jugadores.map(jugador => {
    let asistencias = 0;
    let faltas = 0;
    const motivos = [];
    for (const practica of periodo) {
      const marca = practica.asistencias?.find(a => (a.jugadorId ?? a.jugador_id) === jugador.id);
      if (!marca) continue;
      if (marca.presente) asistencias++;
      else {
        faltas++;
        if (marca.motivo) motivos.push(marca.motivo);
      }
    }
    return {
      id: jugador.id, nombre: jugador.nombre, numero: jugador.numero, posicion: jugador.posicion,
      posicionSecundaria: jugador.posicionSecundaria ?? jugador.posicion_secundaria,
      asistencias, faltas, motivos,
      porcentaje: periodo.length ? Math.round(asistencias * 100 / periodo.length) : 0,
    };
  });
}

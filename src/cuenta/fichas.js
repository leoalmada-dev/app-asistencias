export function nombreJugador(jugador) {
  return jugador.numero ? `#${jugador.numero} · ${jugador.nombre}` : jugador.nombre;
}

export function datosFicha(ficha) {
  const { nombre, modalidad, numero, posicion, posicion_secundaria } = ficha;
  return modalidad ? { nombre, modalidad } : { nombre, numero, posicion, posicion_secundaria };
}

function posicionesValidas(datos) {
  return !datos.posicion_secundaria || (datos.posicion && datos.posicion !== datos.posicion_secundaria);
}

// Both choices retain independent changes. Only ask about positions as a pair
// when applying either choice separately would leave an invalid combination.
export function compararFicha(base, local, servidor) {
  const propia = { ...servidor };
  const remota = { ...servidor };
  const diferencias = [];
  for (const campo of Object.keys(base)) {
    if (local[campo] === base[campo] || local[campo] === servidor[campo]) continue;
    propia[campo] = local[campo];
    if (servidor[campo] === base[campo]) remota[campo] = local[campo];
    else diferencias.push(campo);
  }
  if (!posicionesValidas(propia) || !posicionesValidas(remota)) {
    for (const campo of ['posicion', 'posicion_secundaria']) {
      propia[campo] = local[campo];
      remota[campo] = servidor[campo];
      if (propia[campo] !== remota[campo] && !diferencias.includes(campo)) diferencias.push(campo);
    }
  }
  return { propia, remota, diferencias };
}

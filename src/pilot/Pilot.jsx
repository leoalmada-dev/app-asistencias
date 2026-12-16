import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ResetPassword, SignIn } from './AccountForms';
import { cambiarPausa, useConexion } from './conexion';
import Planteles from './Planteles';
import { recoveryPath, sessionKey, signedOutKey, supabase } from './data';

const isRecovery = window.location.pathname === recoveryPath;
const token = isRecovery ? new URLSearchParams(window.location.search).get('token_hash') : null;
if (token) window.history.replaceState(null, '', recoveryPath);
const cuentaLocalKey = 'miplantel-asis10-cuenta-local';

function leerCuentaLocal() {
  if (localStorage.getItem(signedOutKey)) return null;
  try {
    return JSON.parse(localStorage.getItem(cuentaLocalKey));
  } catch {
    return null;
  }
}

function recordarCuenta({ id, email }) {
  const cuenta = { id, email };
  const serialized = JSON.stringify(cuenta);
  if (localStorage.getItem(cuentaLocalKey) !== serialized) localStorage.setItem(cuentaLocalKey, serialized);
  return cuenta;
}

function PilotAccount({ conexion }) {
  const sesion = useRef(null);
  const [comprobando, setComprobando] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [cuenta, setCuenta] = useState(leerCuentaLocal);
  const [conSesion, setConSesion] = useState(false);
  const [requiereAcceso, setRequiereAcceso] = useState(false);
  const [mostrarAcceso, setMostrarAcceso] = useState(false);
  const actualizarSesion = useCallback(current => {
    const autorizada = localStorage.getItem(signedOutKey) ? null : current;
    sesion.current = autorizada;
    setConSesion(Boolean(autorizada));
    if (autorizada) {
      const conocida = recordarCuenta(autorizada.user);
      setCuenta(anterior => anterior?.id === conocida.id && anterior.email === conocida.email ? anterior : conocida);
      setRequiereAcceso(false);
    }
    setComprobando(false);
  }, []);
  const obtenerToken = useCallback(cuentaId => {
    const actual = sesion.current;
    return actual?.user.id === cuentaId ? actual.access_token : null;
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => actualizarSesion(current));
    function syncSignOut(event) {
      if (event.key === signedOutKey && event.newValue) {
        setCuenta(null);
        setMostrarAcceso(false);
        actualizarSesion(null);
      }
    }
    window.addEventListener('storage', syncSignOut);
    return () => {
      window.removeEventListener('storage', syncSignOut);
      subscription.unsubscribe();
    };
  }, [actualizarSesion]);

  const cuentaId = cuenta?.id;
  useEffect(() => {
    if (conexion !== 'online' || !cuentaId || comprobando || mostrarAcceso) return;
    let activa = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!activa || localStorage.getItem(signedOutKey)) return;
      if (data.session?.user.id === cuentaId) actualizarSesion(data.session);
      else if (!sesion.current && (!error || (error.status >= 400 && error.status < 500 && error.status !== 429))) setRequiereAcceso(true);
    }).catch(() => {});

    return () => { activa = false; };
  }, [actualizarSesion, comprobando, conSesion, conexion, cuentaId, mostrarAcceso]);

  function completeSignIn(current) {
    localStorage.removeItem(signedOutKey);
    actualizarSesion(current);
    setMostrarAcceso(false);
  }

  async function signOut() {
    localStorage.setItem(signedOutKey, '1');
    localStorage.removeItem(cuentaLocalKey);
    setCuenta(null);
    setMostrarAcceso(false);
    actualizarSesion(null);
    setSigningOut(true);
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } finally {
      // Auth may keep its stored session when the network drops during sign-out.
      localStorage.removeItem(sessionKey);
      setSigningOut(false);
    }
  }

  if (!cuenta && comprobando) return <p role="status" className="text-center">Comprobando sesión…</p>;
  if (!cuenta) return <SignIn onSignIn={completeSignIn} signingOut={signingOut} />;
  if (mostrarAcceso) return <>
    <SignIn onSignIn={completeSignIn} signingOut={signingOut} />
    <div className="text-center mt-2">
      <button type="button" className="btn btn-link" onClick={() => setMostrarAcceso(false)}>Volver a los datos guardados</button>
    </div>
  </>;

  return (
    <>
      <div className="mx-auto mb-3 d-flex flex-wrap gap-2 align-items-center justify-content-between" style={{ maxWidth: 680 }}>
        <span className="text-break">{cuenta.email}</span>
        <div className="d-flex flex-wrap gap-2">
          {requiereAcceso && !conSesion && conexion === 'online' && (
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMostrarAcceso(true)}>Volver a iniciar sesión</button>
          )}
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={signOut}>Cerrar sesión</button>
        </div>
      </div>
      <BrowserRouter>
        <Planteles key={cuenta.id} cuentaId={cuenta.id} {...{ conexion, conSesion, obtenerToken }} />
      </BrowserRouter>
    </>
  );
}

export default function Pilot() {
  const conexion = useConexion();
  return (
    <div className="bg-body-tertiary min-vh-100">
      <header className="bg-white border-bottom">
        <div className="container py-3 d-flex align-items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}002-negocio-1.svg`} alt="" width="32" height="32" />
          <span className="fw-semibold">miPlantel</span>
          <span className="text-body-secondary ms-auto small">Prueba local</span>
          <button type="button" className="btn btn-outline-secondary btn-sm" aria-pressed={conexion === 'pausada'}
            onClick={() => cambiarPausa(conexion !== 'pausada')}>
            {conexion === 'pausada' ? 'Terminar simulación' : 'Simular desconexión'}
          </button>
        </div>
      </header>
      <main className="container py-5">
        {!supabase ? <p role="alert" className="alert alert-danger">Falta configurar Supabase local para esta prueba.</p>
          : isRecovery ? <ResetPassword token={token} /> : <PilotAccount conexion={conexion} />}
      </main>
    </div>
  );
}

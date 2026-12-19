import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { espacio } from './entorno';
import { ResetPassword, SignIn } from './AccountForms';
import { useConexion } from './conexion';
import Planteles from './Planteles';
import { recoveryPath, sessionKey, signedOutKey, supabase } from './data';

const token = window.location.pathname === recoveryPath ? new URLSearchParams(window.location.search).get('token_hash') : null;
if (token) window.history.replaceState(window.history.state, '', recoveryPath);
const cuentaLocalKey = espacio + ':cuenta';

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

function Cuenta({ conexion }) {
  const navigate = useNavigate();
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
    navigate('/', { replace: true });
    setSigningOut(true);
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } finally {
      // Auth may keep its stored session when the network drops during sign-out.
      localStorage.removeItem(sessionKey);
      setSigningOut(false);
    }
  }

  if (!cuenta && comprobando) return <Layout><p role="status" className="text-center">Comprobando sesión…</p></Layout>;
  if (!cuenta || mostrarAcceso) return <Layout>
    <SignIn onSignIn={completeSignIn} signingOut={signingOut} />
    {mostrarAcceso && <div className="text-center mt-2">
      <button type="button" className="btn btn-link" onClick={() => setMostrarAcceso(false)}>Volver a los datos guardados</button>
    </div>}
  </Layout>;

  return (
    <Layout cuenta={{ email: cuenta.email, salir: signOut }}>
      {requiereAcceso && !conSesion && conexion === 'online' && (
        <button type="button" className="btn btn-outline-primary mb-3" onClick={() => setMostrarAcceso(true)}>Volver a iniciar sesión</button>
      )}
      <Planteles key={cuenta.id} cuentaId={cuenta.id} {...{ conexion, conSesion, obtenerToken }} />
    </Layout>
  );
}

export default function Sesion() {
  const conexion = useConexion();
  const { pathname } = useLocation();
  if (!supabase) return <Layout>
    <p role="alert" className="alert alert-warning">Falta configurar la URL y la clave publicable de Supabase para este entorno.</p>
  </Layout>;
  if (pathname === recoveryPath) return <Layout><ResetPassword token={token} /></Layout>;
  return <Cuenta conexion={conexion} />;
}

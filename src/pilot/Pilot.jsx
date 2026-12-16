import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ResetPassword, SignIn } from './AccountForms';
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
  localStorage.setItem(cuentaLocalKey, JSON.stringify(cuenta));
  return cuenta;
}

function PilotAccount() {
  const [session, setSession] = useState(undefined);
  const [signingOut, setSigningOut] = useState(false);
  const [cuentaLocal, setCuentaLocal] = useState(leerCuentaLocal);
  const [conectado, setConectado] = useState(navigator.onLine);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      const autorizada = localStorage.getItem(signedOutKey) ? null : current;
      if (autorizada) setCuentaLocal(recordarCuenta(autorizada.user));
      setSession(autorizada);
    });
    function syncSignOut(event) {
      if (event.key === signedOutKey && event.newValue) {
        setCuentaLocal(null);
        setSession(null);
      }
    }
    const actualizarConexion = () => setConectado(navigator.onLine);
    window.addEventListener('storage', syncSignOut);
    window.addEventListener('online', actualizarConexion);
    window.addEventListener('offline', actualizarConexion);
    return () => {
      window.removeEventListener('storage', syncSignOut);
      window.removeEventListener('online', actualizarConexion);
      window.removeEventListener('offline', actualizarConexion);
      subscription.unsubscribe();
    };
  }, []);

  function completeSignIn(current) {
    localStorage.removeItem(signedOutKey);
    setCuentaLocal(recordarCuenta(current.user));
    setSession(current);
  }

  async function signOut() {
    localStorage.setItem(signedOutKey, '1');
    localStorage.removeItem(cuentaLocalKey);
    setCuentaLocal(null);
    setSession(null);
    setSigningOut(true);
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } finally {
      // Auth may keep its stored session when the network drops during sign-out.
      localStorage.removeItem(sessionKey);
      setSigningOut(false);
    }
  }

  const cuenta = session?.user ?? (!conectado ? cuentaLocal : null);
  if (!cuenta && session === undefined) return <p role="status" className="text-center">Comprobando sesión…</p>;
  if (!cuenta) return <SignIn onSignIn={completeSignIn} signingOut={signingOut} />;

  return (
    <>
      <div className="mx-auto mb-3 d-flex flex-wrap gap-2 align-items-center justify-content-between" style={{ maxWidth: 680 }}>
        <span className="text-break">{cuenta.email}</span>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={signOut}>Cerrar sesión</button>
      </div>
      <BrowserRouter>
        <Planteles key={cuenta.id} cuentaId={cuenta.id} accessToken={session?.access_token} />
      </BrowserRouter>
    </>
  );
}

export default function Pilot() {
  return (
    <div className="bg-body-tertiary min-vh-100">
      <header className="bg-white border-bottom">
        <div className="container py-3 d-flex align-items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}002-negocio-1.svg`} alt="" width="32" height="32" />
          <span className="fw-semibold">miPlantel</span>
          <span className="text-body-secondary ms-auto small">Prueba local</span>
        </div>
      </header>
      <main className="container py-5">
        {!supabase ? <p role="alert" className="alert alert-danger">Falta configurar Supabase local para esta prueba.</p>
          : isRecovery ? <ResetPassword token={token} /> : <PilotAccount />}
      </main>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ResetPassword, SignIn } from './AccountForms';
import Planteles from './Planteles';
import { recoveryPath, sessionKey, signedOutKey, supabase } from './data';

const isRecovery = window.location.pathname === recoveryPath;
const token = isRecovery ? new URLSearchParams(window.location.search).get('token_hash') : null;
if (token) window.history.replaceState(null, '', recoveryPath);

function PilotAccount() {
  const [session, setSession] = useState(undefined);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(localStorage.getItem(signedOutKey) ? null : current);
    });
    function syncSignOut(event) {
      if (event.key === signedOutKey && event.newValue) setSession(null);
    }
    window.addEventListener('storage', syncSignOut);
    return () => {
      window.removeEventListener('storage', syncSignOut);
      subscription.unsubscribe();
    };
  }, []);

  function completeSignIn(current) {
    localStorage.removeItem(signedOutKey);
    setSession(current);
  }

  async function signOut() {
    localStorage.setItem(signedOutKey, '1');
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

  if (session === undefined) return <p role="status" className="text-center">Comprobando sesión…</p>;
  if (!session) return <SignIn onSignIn={completeSignIn} signingOut={signingOut} />;

  return (
    <>
      <div className="mx-auto mb-3 d-flex flex-wrap gap-2 align-items-center justify-content-between" style={{ maxWidth: 680 }}>
        <span className="text-break">{session.user.email}</span>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={signOut}>Cerrar sesión</button>
      </div>
      <BrowserRouter>
        <Planteles key={session.user.id} cuentaId={session.user.id} accessToken={session.access_token} />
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

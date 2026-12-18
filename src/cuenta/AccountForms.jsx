import { useState } from 'react';
import { createRecoveryClient, recoveryPath, supabase } from './data';

export function SignIn({ onSignIn, signingOut }) {
  const [recovering, setRecovering] = useState(false);
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  function changeForm() {
    setResult(null);
    setRecovering(!recovering);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || signingOut) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setResult(null);
    try {
      if (recovering) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: new URL(recoveryPath, window.location.origin).href,
        });
        if (error) throw error;
        setResult({ message: 'Si existe una cuenta con ese correo, vas a recibir un enlace para restablecer la contraseña.' });
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: form.get('password') });
        if (error) throw error;
        onSignIn(data.session);
      }
    } catch (error) {
      const message = error.code === 'invalid_credentials'
        ? 'Revisá el correo y la contraseña.'
        : 'No pudimos completar la solicitud. Revisá la conexión y volvé a intentar.';
      setResult({ error: message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card shadow-sm border-0 mx-auto p-4" style={{ maxWidth: 440 }}>
      <h1 className="h3 mb-3">{recovering ? 'Recuperar acceso' : 'Iniciar sesión'}</h1>
      {recovering && <p>Te enviaremos un enlace para elegir una contraseña nueva.</p>}
      {result?.error && <div role="alert" className="alert alert-danger">{result.error}</div>}
      {result?.message && <div role="status" className="alert alert-success">{result.message}</div>}
      <form onSubmit={handleSubmit}>
        <fieldset disabled={busy || signingOut}>
          <label htmlFor="email" className="form-label">Correo electrónico</label>
          <input autoComplete="username" type="email" className="form-control mb-3" id="email"
            value={email} onChange={event => setEmail(event.target.value)} required />
          {!recovering && <>
            <label htmlFor="password" className="form-label">Contraseña</label>
            <input autoComplete="current-password" type="password" name="password" id="password" className="form-control mb-3" required />
          </>}
          <button className="btn btn-primary w-100" type="submit">
            {recovering ? 'Enviar enlace' : 'Entrar'}
          </button>
          <button type="button" onClick={changeForm} className="btn btn-link mt-2 px-0">
            {recovering ? 'Volver al inicio de sesión' : 'Olvidé mi contraseña'}
          </button>
        </fieldset>
      </form>
      {busy && <span role="status">Procesando…</span>}
    </section>
  );
}

export function ResetPassword({ token }) {
  const [client] = useState(createRecoveryClient);
  const [verified, setVerified] = useState(false);
  const [invalid, setInvalid] = useState(!token);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || invalid || finished) return;
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) {
      setErrorMessage('Las contraseñas deben coincidir.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      if (!verified) {
        const { error } = await client.auth.verifyOtp({ token_hash: token, type: 'recovery' });
        if (error?.status >= 400 && error.status < 500 && error.status !== 429) {
          setInvalid(true);
          return;
        }
        if (error) throw error;
        setVerified(true);
      }
      const { error } = await client.auth.updateUser({ password: form.get('password') });
      if (error) {
        setErrorMessage(error.code === 'same_password'
          ? 'Elegí una contraseña distinta de la anterior.'
          : 'No pudimos cambiar la contraseña. Revisá la conexión y volvé a intentar.');
        return;
      }
      setFinished(true);
      await client.auth.signOut({ scope: 'local' });
    } catch {
      setErrorMessage('No pudimos comprobar el enlace. Revisá la conexión y volvé a intentar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card shadow-sm border-0 mx-auto p-4" style={{ maxWidth: 440 }}>
      <h1 className="h3 mb-3">Restablecer contraseña</h1>
      {invalid && <p role="alert" className="alert alert-danger">El enlace no es válido o venció. Pedí uno nuevo desde el inicio de sesión.</p>}
      {finished && <p role="status" className="alert alert-success">Contraseña actualizada. Iniciá sesión con tu contraseña nueva.</p>}
      {errorMessage && !finished && <p role="alert" className="alert alert-danger">{errorMessage}</p>}
      {!invalid && !finished && (
        <form onSubmit={handleSubmit}>
          <fieldset disabled={busy}>
            <label htmlFor="new-password" className="form-label">Contraseña nueva</label>
            <input id="new-password" name="password" type="password" minLength={8} autoComplete="new-password" className="form-control mb-3" required />
            <label htmlFor="confirm" className="form-label">Confirmar contraseña</label>
            <input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" className="form-control mb-3" required />
            <button type="submit" className="btn btn-primary w-100">Cambiar contraseña</button>
          </fieldset>
        </form>
      )}
      <a href="/" className="mt-3">Volver al inicio de sesión</a>
    </section>
  );
}

import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

function AuthModal({ isOpen, onClose }) {
  const [mode, setMode] = useState('login'); // 'login' ou 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();

  if (!isOpen) return null;

  function resetForm() {
    setEmail('');
    setPassword('');
    setName('');
    setError('');
  }

  function switchMode() {
    setMode(mode === 'login' ? 'register' : 'login');
    resetForm();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      resetForm();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{mode === 'login' ? 'Connexion' : 'Créer un compte'}</h2>
          <button aria-label="Fermer" className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <div className="form-field">
              <label>Nom</label>
              <input
                type="text"
                autoComplete="name"
                maxLength={255}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-field">
            <label>Email</label>
            <input
              type="email"
              autoComplete="email"
              maxLength={255}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label>Mot de passe</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={
                mode === 'register' ? 'new-password' : 'current-password'
              }
              minLength={mode === 'register' ? 12 : 6}
            />
          </div>

          {mode === 'register' && (
            <small>
              Mot de passe de 12 caractères minimum, 72 octets maximum. Certains
              caractères accentués et émojis occupent plusieurs octets.
            </small>
          )}
          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}

          <button type="submit" className="submit-btn" disabled={submitting}>
            {submitting
              ? 'Chargement...'
              : mode === 'login'
                ? 'Se connecter'
                : "S'inscrire"}
          </button>
        </form>

        <p className="switch-mode">
          {mode === 'login' ? (
            <>
              Pas encore de compte ?{' '}
              <button onClick={switchMode}>S'inscrire</button>
            </>
          ) : (
            <>
              Déjà un compte ?{' '}
              <button onClick={switchMode}>Se connecter</button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export default AuthModal;

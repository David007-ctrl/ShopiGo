import { createContext, useContext, useEffect, useState } from 'react';
import { API_ORIGIN } from '../config';
import { useAuth } from '../context/AuthContext';
import './Reviews.css';

const url = API_ORIGIN + '/api/reviews';
const Context = createContext(null);

export function ReviewProvider({ children }) {
  const [stats, setStats] = useState(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((rows) => {
        if (!controller.signal.aborted)
          setStats(Object.fromEntries(rows.map((r) => [r.product_id, r])));
      })
      .catch(() => {
        if (!controller.signal.aborted) setStats(null);
      });
    return () => controller.abort();
  }, [version]);
  return (
    <Context.Provider
      value={{ stats, refresh: () => setVersion((n) => n + 1) }}
    >
      {children}
    </Context.Provider>
  );
}

export function Rating({ id }) {
  const { stats } = useContext(Context);
  if (!stats) return null;
  const item = stats[id];
  return (
    <div className="rvRating">
      {item ? (
        <>
          <span aria-hidden="true">★</span>{' '}
          {item.average.toFixed(1).replace('.', ',')} / 5 · {item.total} avis
        </>
      ) : (
        'Aucun avis'
      )}
    </div>
  );
}

export function Reviews({ id, onLogin }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return (
    <Panel key={id + '-' + (user?.id ?? 'visitor')} id={id} onLogin={onLogin} />
  );
}

function Panel({ id, onLogin }) {
  const { user, getAuthHeader } = useAuth();
  const { refresh } = useContext(Context);
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState('');
  const endpoint = url + '/' + id;
  const token = user ? getAuthHeader().Authorization : null;
  function headers() {
    if (!user) return {};
    if (!token || getAuthHeader().Authorization !== token)
      throw new Error('Recharge la page pour vérifier ta session.');
    return { Authorization: token, 'X-Account-Id': String(user.id) };
  }
  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    setData(null);
    setError('');
    async function load() {
      try {
        const response = await fetch(endpoint + '?page=' + page, {
          headers: headers(),
          signal: ctrl.signal,
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (
          !Array.isArray(result?.items) ||
          !result.items.every(
            (row) =>
              Number.isInteger(row?.rating) &&
              row.rating >= 1 &&
              row.rating <= 5 &&
              typeof row.comment === 'string',
          )
        )
          throw new Error('Avis invalides');
        if (active) setData(result);
      } catch {
        if (active)
          setError(
            'Chargement impossible. Vérifie ta connexion et ta session.',
          );
      }
    }
    load();
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [endpoint, page, tick, token]);
  const mine = data?.items.find((row) => row.mine);
  async function save(method) {
    if (
      busy ||
      (method === 'DELETE' && !window.confirm('Supprimer ton avis ?'))
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await fetch(endpoint, {
        method,
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify(draft) : undefined,
      });
      if (!result.ok) throw new Error();
      setDraft(null);
      setData(null);
      setPage(1);
      setTick((t) => t + 1);
      refresh();
      setNotice(method === 'PUT' ? 'Avis enregistré.' : 'Avis supprimé.');
    } catch {
      setError('Action non confirmée. Vérifie ta connexion et réessaie.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rvPanel">
      <div className="rvLine">
        <h2>Avis clients</h2>
        <Rating id={id} />
      </div>
      {notice && <strong role="status">{notice}</strong>}
      {error && (
        <div role="alert">
          {error}{' '}
          {!data && (
            <button
              onClick={() => {
                setTick((t) => t + 1);
                refresh();
              }}
            >
              Réessayer
            </button>
          )}
        </div>
      )}
      {!data && !error && <div role="status">Chargement des avis…</div>}
      {data && (
        <>
          {!user ? (
            <button onClick={onLogin}>Se connecter pour donner son avis</button>
          ) : (
            page === 1 &&
            !draft && (
              <div className="rvLine">
                <button
                  disabled={busy}
                  onClick={() => {
                    setNotice('');
                    setDraft({
                      rating: mine?.rating ?? 0,
                      comment: mine?.comment ?? '',
                    });
                  }}
                >
                  {mine ? 'Modifier mon avis' : 'Donner mon avis'}
                </button>
                {mine && (
                  <button disabled={busy} onClick={() => save('DELETE')}>
                    Supprimer mon avis
                  </button>
                )}
              </div>
            )
          )}
          {draft && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save('PUT');
              }}
            >
              <fieldset disabled={busy}>
                <legend>Ta note sur 5</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={n + ' sur 5'}
                    aria-pressed={draft.rating === n}
                    className={draft.rating >= n ? 'rvOn' : ''}
                    onClick={() => setDraft({ ...draft, rating: n })}
                  >
                    ★
                  </button>
                ))}
                <span>{draft.rating || '–'} / 5</span>
              </fieldset>
              <label>
                Ton commentaire public
                <textarea
                  required
                  disabled={busy}
                  maxLength={1000}
                  rows={4}
                  placeholder="Qu’as-tu apprécié ? Évite les informations personnelles."
                  value={draft.comment}
                  onChange={(e) =>
                    setDraft({ ...draft, comment: e.target.value })
                  }
                />
              </label>
              <div className="rvLine">
                <small>{draft.comment.length} / 1 000</small>
                <button
                  disabled={busy || !draft.rating || !draft.comment.trim()}
                  type="submit"
                >
                  {busy ? 'Enregistrement…' : 'Publier mon avis'}
                </button>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setError('');
                  }}
                >
                  Annuler
                </button>
              </div>
            </form>
          )}
          {!data.items.length && (
            <div>Il n’y a pas encore d’avis sur cette page.</div>
          )}
          {data.items.map((r) => (
            <article key={r.id}>
              <div className="rvLine">
                <strong>{r.mine ? 'Mon avis' : 'Membre ShopiGo'}</strong>
                <span className="rvStars" aria-label={r.rating + ' sur 5'}>
                  {'★'.repeat(r.rating)}
                  {'☆'.repeat(5 - r.rating)}
                </span>
                {r.purchased && <small>Achat vérifié · test</small>}
                <time>
                  {new Date(r.updated_at).toLocaleDateString('fr-CA')}
                </time>
              </div>
              <p>{r.comment}</p>
            </article>
          ))}
          {!draft && (
            <div className="rvLine">
              {page > 1 && (
                <button disabled={busy} onClick={() => setPage(page - 1)}>
                  Précédent
                </button>
              )}
              {data.more && (
                <button disabled={busy} onClick={() => setPage(page + 1)}>
                  Avis suivants
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

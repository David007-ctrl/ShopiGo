import { useState, useEffect, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import { API_ORIGIN } from './config';

const key = 'shopigo_favorites';
function guestList() {
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(ids)) return ids.filter(Number.isInteger);
  } catch {
    /* Stockage indisponible */
  }
  return [];
}

export default function useFavorites() {
  const { user, loading, getAuthHeader } = useAuth();
  const owner = loading ? null : (user?.id ?? 'guest');
  const [state, set] = useState({});
  const session = useRef(null);

  useEffect(() => {
    if (owner === null) return;
    let active = true;
    let busy = false;
    let ids = [];
    let ready = false;
    function publish(message = '') {
      if (active) set({ owner, ids, busy, message, ready });
    }
    async function request(method = 'GET', path = '') {
      if (busy || !active) return;
      busy = true;
      publish();
      let message = '';
      try {
        const response = await fetch(API_ORIGIN + '/api/favorites' + path, {
          method,
          headers: { ...getAuthHeader(), 'X-Account-Id': String(owner) },
          signal: AbortSignal.timeout(90000),
        });
        if ([401, 403, 409].includes(response.status)) {
          message = 'Session modifiée. Recharge la page et reconnecte-toi.';
          ready = false;
          return;
        }
        if (!response.ok) throw new Error();
        const list = await response.json();
        if (!Array.isArray(list) || !list.every(Number.isInteger))
          throw new Error();
        ids = list;
        ready = true;
      } catch {
        ready = false;
        message =
          'Synchronisation des favoris impossible. Vérifie ta connexion et réessaie.';
      } finally {
        busy = false;
        publish(message);
      }
    }
    function reload() {
      if (owner === 'guest') {
        ids = guestList();
        ready = true;
        publish();
      } else request();
    }
    function toggle(id) {
      if (!ready || busy || !active) return;
      const remove = ids.includes(id);
      if (owner !== 'guest')
        return request(remove ? 'DELETE' : 'PUT', '/' + id);
      ids = remove ? ids.filter((x) => x !== id) : [...ids, id];
      try {
        localStorage.setItem(key, JSON.stringify(ids));
        publish();
      } catch {
        publish('Stockage bloqué. Ces favoris sont temporaires.');
      }
    }
    session.current = { toggle, reload };
    reload();
    function storage(event) {
      if (event.key === 'ecommerce_token' || event.key === null)
        window.location.reload();
      else if (owner === 'guest' && event.key === key) reload();
    }
    window.addEventListener('storage', storage);
    return () => {
      active = false;
      session.current = null;
      window.removeEventListener('storage', storage);
    };
    // getAuthHeader lit le jeton courant et change de référence à chaque rendu.
  }, [owner]);
  const current = owner !== null && state.owner === owner;
  return {
    ids: current ? state.ids : [],
    disabled: !current || state.busy || !state.ready,
    message: current ? state.message : '',
    busy: !current || state.busy,
    toggle: (id) => session.current?.toggle(id),
    reload: () => session.current?.reload(),
  };
}

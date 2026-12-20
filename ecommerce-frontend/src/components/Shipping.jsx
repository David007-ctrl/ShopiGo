import { useState } from 'react';
import { API_ORIGIN } from '../config';
import { useAuth } from '../context/AuthContext';
import './Shipping.css';

const steps = {
  preparing: 'En préparation',
  shipped: 'Expédiée',
  delivered: 'Livrée',
};
export default function Shipping({ order, onSaved }) {
  const { getAuthHeader } = useAuth();
  const [tracking, setTracking] = useState(order.shipping_tracking || '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const a = order.shipping_address;
  const status = order.shipping_status;
  if (!a)
    return (
      <p className="ca-legacy">
        Adresse de livraison non enregistrée pour cette commande.
      </p>
    );
  const next = { preparing: 'shipped', shipped: 'delivered' }[status];
  async function save(target) {
    if (
      target !== status &&
      !window.confirm(
        'Passer la commande n° ' +
          order.id +
          ' au statut « ' +
          steps[target] +
          ' » ?',
      )
    )
      return;
    setBusy(true);
    setNote('');
    try {
      const res = await fetch(
        API_ORIGIN + '/api/admin/orders/' + order.id + '/shipping',
        {
          method: 'PATCH',
          headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ previous: status, status: target, tracking }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Modification refusée');
      onSaved(data);
      setNote('Suivi enregistré.');
    } catch (err) {
      setNote(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ca-address">
      <div>
        <strong>{steps[status]}</strong>
        <span>
          Livraison ·{' '}
          {order.shipping_cents
            ? (order.shipping_cents / 100).toLocaleString('fr-CA', {
                style: 'currency',
                currency: 'CAD',
              })
            : 'Gratuite'}
        </span>
      </div>
      <address>
        {a.name}
        <br />
        {a.line1}
        {a.line2 && (
          <>
            <br />
            {a.line2}
          </>
        )}
        <br />
        {a.city} ({a.state}) {a.postal_code}
        <br />
        Canada
      </address>
      {order.shipping_tracking && (
        <p>
          Numéro de suivi · <strong>{order.shipping_tracking}</strong>
        </p>
      )}
      {onSaved && (
        <fieldset disabled={busy}>
          <label>
            Numéro de suivi (facultatif)
            <input
              maxLength={100}
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
            />
          </label>
          <button onClick={() => save(status)}>Enregistrer le numéro</button>
          {next && (
            <button className="ca-next" onClick={() => save(next)}>
              Marquer comme {steps[next].toLowerCase()}
            </button>
          )}
          <p role="status">{note}</p>
        </fieldset>
      )}
    </section>
  );
}

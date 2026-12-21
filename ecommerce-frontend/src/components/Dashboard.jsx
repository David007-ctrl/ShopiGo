import { useState } from 'react';
import './Dashboard.css';

const cad = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
});
const money = (cents) => cad.format(cents / 100);
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const labelFormat = new Intl.DateTimeFormat('fr-CA', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});
// Les dates de l'API représentent la création des commandes.
export function summary(orders, days, now = new Date()) {
  const today = dayFormat.format(now);
  const midnight = Date.parse(today + 'T00:00:00Z');
  const rows = Array.from({ length: days }, (_, i) => {
    const day = new Date(midnight - (days - 1 - i) * 86400000);
    return {
      key: day.toISOString().slice(0, 10),
      label: labelFormat.format(day),
      value: 0,
      count: 0,
    };
  });
  const lookup = new Map(rows.map((r) => [r.key, r]));
  const sales = new Map();
  let total = 0,
    count = 0,
    units = 0;
  for (const o of orders) {
    if (o.status !== 'paid') continue;
    const created = new Date(o.created_at);
    if (!Number.isFinite(+created) || created > now) continue;
    const row = lookup.get(dayFormat.format(created));
    if (!row) continue;
    const amount = Math.round(Number(o.total) * 100);
    total += amount;
    count++;
    row.value += amount;
    row.count++;
    for (const item of o.items || []) {
      const n = Number(item.quantity);
      units += n;
      sales.set(item.name, (sales.get(item.name) || 0) + n);
    }
  }
  return {
    rows,
    total,
    count,
    units,
    top: [...sales].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}
export default function Dashboard({ orders, products, refresh, openOrders }) {
  const [days, setDays] = useState(7);
  const [focus, setFocus] = useState(null);
  const { rows, total, count, units, top } = summary(orders, days);
  const max = Math.max(1, ...rows.map((d) => d.value));
  const low = products
    .filter((p) => p.stock <= 5)
    .sort((a, b) => a.stock - b.stock);
  const selected = rows[focus] || rows.at(-1);
  const pending = orders.filter(
    (o) => o.status === 'paid' && o.shipping_status === 'preparing',
  ).length;
  return (
    <section className="sgStats">
      <div className="sgHeading">
        <div>
          <h3>Ventes</h3>
          <small>
            {rows[0].label} – {rows.at(-1).label} · Heure de Toronto
          </small>
        </div>
        <div>
          <select
            aria-label="Période"
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
              setFocus(null);
            }}
          >
            {[7, 14, 30].map((n) => (
              <option value={n} key={n}>
                {n} jours
              </option>
            ))}
          </select>
          {refresh && <button onClick={refresh}>Actualiser</button>}
        </div>
      </div>
      <div className="sgNumbers">
        {[
          ['Total payé', money(total)],
          ['Commandes', count],
          ['Panier moyen', money(count ? Math.round(total / count) : 0)],
          ['Articles vendus', units],
        ].map(([title, v]) => (
          <div key={title}>
            <span>{title}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="sgBox">
        <div className="sgHeading">
          <h4>Montants par jour</h4>
          <span aria-live="polite">
            {selected.label} · {money(selected.value)} · {selected.count} cmd.
          </span>
        </div>
        <div className="sgBars">
          {rows.map((d, i) => (
            <button
              key={d.key}
              aria-label={d.label + ' – ' + money(d.value)}
              aria-pressed={selected === d}
              onClick={() => setFocus(i)}
              onMouseEnter={() => setFocus(i)}
              onFocus={() => setFocus(i)}
            >
              <i style={{ height: Math.max(2, (100 * d.value) / max) + '%' }} />
            </button>
          ))}
        </div>
        <div className="sgAxis">
          <span>{rows[0].label}</span>
          <span>{rows[Math.floor(days / 2)].label}</span>
          <span>{rows.at(-1).label}</span>
        </div>
      </div>
      <small>
        Commandes payées par date de création, livraison et taxes incluses le
        cas échéant. Les commandes de test enregistrées sont comptées.
      </small>
      <div className="sgSplit">
        <div className="sgBox">
          <h4>Meilleures ventes · {days} jours</h4>
          {!top.length && <p>Aucune vente sur cette période.</p>}
          {top.map(([name, n]) => (
            <div className="sgRow" key={name}>
              <span>{name}</span>
              <b>
                {n} vendu{n > 1 ? 's' : ''}
              </b>
            </div>
          ))}
        </div>
        <div className="sgBox">
          <h4>Stock actuel · 5 unités ou moins</h4>
          {!low.length && <p>Aucun stock faible.</p>}
          {low.map((p) => (
            <div className="sgRow" key={p.id}>
              <span>{p.name}</span>
              <b className={p.stock ? 'sgLow' : 'sgOut'}>
                {p.stock || 'Rupture'}
              </b>
            </div>
          ))}
        </div>
      </div>
      <div className="sgQueue">
        <strong>
          À préparer · {pending} commande{pending > 1 ? 's' : ''}
        </strong>
        {openOrders && <button onClick={openOrders}>Voir la liste →</button>}
      </div>
    </section>
  );
}

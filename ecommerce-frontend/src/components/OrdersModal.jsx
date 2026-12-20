import Shipping from './Shipping';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { API_ORIGIN } from '../config';

const ORDERS_URL = `${API_ORIGIN}/api/orders`;

function OrdersModal({ isOpen, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { getAuthHeader } = useAuth();

  // On recharge les commandes chaque fois que la fenêtre s'ouvre
  useEffect(() => {
    if (!isOpen) {
      setOrders([]);
      return;
    }
    const controller = new AbortController();

    async function loadOrders() {
      try {
        setLoading(true);
        setError('');

        // Le token JWT est envoyé dans le header : c'est lui qui prouve qui tu es
        const response = await fetch(ORDERS_URL, {
          headers: getAuthHeader(),
          signal: controller.signal,
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Impossible de charger tes commandes');
        }

        if (!controller.signal.aborted) setOrders(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadOrders();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('fr-CA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel orders-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Mes commandes</h2>
          <button aria-label="Fermer" className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        {loading && <p className="cart-empty">Chargement...</p>}
        {error && <p className="auth-error">{error}</p>}

        {!loading && !error && orders.length === 0 && (
          <p className="cart-empty">Tu n'as pas encore de commande.</p>
        )}

        <div className="orders-list">
          {orders.map((order) => (
            <div key={order.id} className="order-card">
              <div className="order-head">
                <strong>Commande #{order.id}</strong>
                <span>{formatDate(order.created_at)}</span>
              </div>

              <Shipping order={order} />
              <ul className="order-items">
                {order.items.map((item, index) => (
                  <li key={index}>
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <span>
                      {(Number(item.price) * item.quantity).toFixed(2)} $
                    </span>
                  </li>
                ))}
              </ul>

              <div className="order-total">
                <span>Total</span>
                <span>{Number(order.total).toFixed(2)} $</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default OrdersModal;

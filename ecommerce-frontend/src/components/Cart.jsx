import './Shipping.css';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { API_ORIGIN, TAXES_ENABLED } from '../config';

const CHECKOUT_URL = `${API_ORIGIN}/api/checkout/create-session`;

function Cart({ products, refresh, isOpen, onClose, onRequireLogin }) {
  const {
    items: stored,
    removeFromCart,
    updateQuantity,
    clearCart,
  } = useCart();
  const { isAuthenticated, getAuthHeader } = useAuth();
  const [paying, setPaying] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  if (!isOpen) return null;

  const items = stored.map((item) => {
    const live = products.find((p) => p.id === item.id);
    return live ? { ...live, quantity: item.quantity } : { ...item, stock: 0 };
  });
  const invalid = items.some((i) => i.quantity > Math.min(i.stock, 99));
  const totalPrice =
    items.reduce(
      (sum, i) => sum + Math.round(Number(i.price) * 100) * i.quantity,
      0,
    ) / 100;
  const cents = Math.round(totalPrice * 100);
  const postage = cents >= 7500 ? 0 : 999;
  const money = (n) =>
    (n / 100).toLocaleString('fr-CA', { style: 'currency', currency: 'CAD' });
  const tps = TAXES_ENABLED ? Math.round(cents * 0.05) : 0;
  const tvq = TAXES_ENABLED ? Math.round(cents * 0.09975) : 0;
  const grandTotal = cents + postage + tps + tvq;

  async function handleCheckout() {
    setCheckoutError('');

    // Il faut être connecté pour payer
    if (!isAuthenticated) {
      onClose();
      onRequireLogin();
      return;
    }

    try {
      setPaying(true);

      // On envoie le prix affiché en cents pour détecter les changements : le backend relit les vrais prix dans la DB
      const response = await fetch(CHECKOUT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          expectedTotalCents: grandTotal,
          items: items.map((item) => ({
            id: item.id,
            expectedCents: Math.round(Number(item.price) * 100),
            quantity: item.quantity,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 409) refresh();
        throw new Error(data.error || 'Erreur lors du paiement');
      }

      // Rediriger vers la page de paiement hébergée par Stripe
      window.location.href = data.url;
    } catch (err) {
      setCheckoutError(err.message);
      setPaying(false);
    }
  }

  return (
    <div className="cart-overlay" onClick={onClose}>
      <div className="cart-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cart-header">
          <h2>Mon panier</h2>
          <button aria-label="Fermer" className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        {items.length === 0 ? (
          <p className="cart-empty">Ton panier est vide.</p>
        ) : (
          <>
            <div className="cart-items">
              {items.map((item) => (
                <div key={item.id} className="cart-item">
                  <div className="cart-item-info">
                    <h4>{item.name}</h4>
                    {item.quantity > Math.min(item.stock, 99) && (
                      <small>
                        Quantité indisponible. Réduis-la ou retire cet article.
                      </small>
                    )}
                    <span className="cart-item-price">
                      {Number(item.price).toFixed(2)} $
                    </span>
                  </div>

                  <div className="cart-item-controls">
                    <button
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      disabled={item.quantity >= Math.min(99, item.stock)}
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <button
                    className="remove-btn"
                    onClick={() => removeFromCart(item.id)}
                  >
                    Retirer
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-footer">
              <section className="ca-meter">
                <strong>Livraison au Canada uniquement</strong>
                <progress
                  aria-label="Seuil de livraison gratuite"
                  max="7500"
                  value={Math.min(7500, cents)}
                />
                <span aria-live="polite">
                  {postage
                    ? 'Encore ' +
                      money(7500 - cents) +
                      ' pour la livraison gratuite.'
                    : 'Livraison gratuite obtenue !'}
                </span>
                <small>
                  Gratuite dès 75 $ après remises, avant taxes. Adresse à saisir
                  sur Stripe.
                </small>
              </section>
              <div className="cart-total">
                <span>Articles</span>
                <span>{money(cents)}</span>
              </div>
              <div className="cart-total">
                <span>Livraison</span>
                <span>{postage ? money(postage) : 'Gratuite'}</span>
              </div>
              {TAXES_ENABLED && (
                <>
                  <div className="cart-total">
                    <span>TPS (5 %)</span>
                    <span>{money(tps)}</span>
                  </div>
                  <div className="cart-total">
                    <span>TVQ (9,975 %)</span>
                    <span>{money(tvq)}</span>
                  </div>
                </>
              )}
              <div className="cart-total ca-total">
                <strong>Total (CAD)</strong>
                <strong>{money(grandTotal)}</strong>
              </div>
              <button className="clear-btn" onClick={clearCart}>
                Vider le panier
              </button>
              {checkoutError && <p className="auth-error">{checkoutError}</p>}
              <button
                className="checkout-btn"
                onClick={handleCheckout}
                disabled={paying || invalid}
              >
                {paying
                  ? 'Redirection vers Stripe...'
                  : isAuthenticated
                    ? 'Passer à la caisse'
                    : 'Connecte-toi pour payer'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default Cart;

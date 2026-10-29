import { useState, useEffect, useRef } from 'react';
import ProductCard from './components/ProductCard';
import Cart from './components/Cart';
import AuthModal from './components/AuthModal';
import OrdersModal from './components/OrdersModal';
import AdminPanel from './components/AdminPanel';
import { useCart } from './context/CartContext';
import { useAuth } from './context/AuthContext';
import { API_ORIGIN } from './config';
import './App.css';

// L'URL de ton backend Express (celui qu'on a construit avant)
const API_URL = `${API_ORIGIN}/api/products`;
const CONFIRM_URL = `${API_ORIGIN}/api/checkout/confirm`;

function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [banner, setBanner] = useState(null); // { type: 'success' | 'error' | 'info', text }
  const { totalItems, clearCart } = useCart();
  const { user, isAuthenticated, logout, getAuthHeader } = useAuth();
  const checkoutHandled = useRef(false);

  // useEffect avec [] vide = s'exécute une seule fois, au chargement de la page
  useEffect(() => {
    fetchProducts();
  }, []);

  // Quand Stripe nous renvoie sur le site, l'URL contient ?checkout=success&session_id=...
  useEffect(() => {
    if (checkoutHandled.current) return; // évite de traiter deux fois (mode développement de React)
    checkoutHandled.current = true;

    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout');
    const sessionId = params.get('session_id');

    if (!checkout) return;

    // Nettoyer l'URL pour qu'un rafraîchissement ne refasse pas tout
    window.history.replaceState({}, '', window.location.pathname);

    if (checkout === 'cancel') {
      setBanner({ type: 'info', text: 'Paiement annulé. Ton panier a été conservé.' });
      return;
    }

    if (checkout === 'success' && sessionId) {
      confirmPayment(sessionId);
    }
  }, []);

  async function confirmPayment(sessionId) {
    try {
      const response = await fetch(`${CONFIRM_URL}?session_id=${encodeURIComponent(sessionId)}`, {
        headers: getAuthHeader(),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erreur de confirmation');
      }

      if (data.status === 'paid') {
        clearCart();
        fetchProducts(); // le stock a changé
        setBanner({ type: 'success', text: `Paiement réussi ! Merci pour ta commande #${data.orderId}.` });
      } else {
        setBanner({ type: 'error', text: "Le paiement n'a pas été confirmé. Ton panier a été conservé." });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: `Impossible de confirmer le paiement (${err.message}). Vérifie « Mes commandes » ou reconnecte-toi.`,
      });
    }
  }

  async function fetchProducts() {
    try {
      setLoading(true);
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error('Erreur lors du chargement des produits');
      }

      const data = await response.json();
      setProducts(data);
      setError(null);
    } catch (err) {
      // Cas le plus fréquent : le backend n'est pas lancé
      setError('Impossible de charger les produits. Vérifie que ton backend tourne sur le port 3000.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-top">
          <h1>Ma Boutique</h1>
          <div className="header-actions">
            {isAuthenticated ? (
              <div className="user-menu">
                <span>Salut, {user.name}</span>
                {user.role === 'admin' && (
                  <button className="admin-btn" onClick={() => setAdminOpen(true)}>Admin</button>
                )}
                <button className="logout-btn" onClick={() => setOrdersOpen(true)}>Mes commandes</button>
                <button className="logout-btn" onClick={logout}>Déconnexion</button>
              </div>
            ) : (
              <button className="login-btn" onClick={() => setAuthOpen(true)}>
                Connexion
              </button>
            )}
            <button className="cart-btn" onClick={() => setCartOpen(true)}>
              🛒 Panier {totalItems > 0 && <span className="cart-badge">{totalItems}</span>}
            </button>
          </div>
        </div>
        <p>{products.length} produit{products.length !== 1 ? 's' : ''}</p>
      </header>

      {banner && (
        <div className={`banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)}>×</button>
        </div>
      )}

      <Cart
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        onRequireLogin={() => setAuthOpen(true)}
      />
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
      <OrdersModal isOpen={ordersOpen} onClose={() => setOrdersOpen(false)} />
      {user?.role === 'admin' && (
        <AdminPanel
          isOpen={adminOpen}
          onClose={() => setAdminOpen(false)}
          onProductsChanged={fetchProducts}
        />
      )}

      {loading && <p className="status">Chargement des produits...</p>}

      {error && (
        <div className="status error">
          <p>{error}</p>
          <button onClick={fetchProducts}>Réessayer</button>
        </div>
      )}

      {!loading && !error && products.length === 0 && (
        <p className="status">Aucun produit pour l'instant.</p>
      )}

      {!loading && !error && products.length > 0 && (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

export default App;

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
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [inStockOnly, setInStockOnly] = useState(false);
  const { totalItems, clearCart } = useCart();
  const { user, isAuthenticated, logout, getAuthHeader } = useAuth();
  const checkoutHandled = useRef(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  // Quand Stripe nous renvoie sur le site, l'URL contient ?checkout=success&session_id=...
  useEffect(() => {
    if (checkoutHandled.current) return;
    checkoutHandled.current = true;

    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout');
    const sessionId = params.get('session_id');

    if (!checkout) return;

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
        fetchProducts();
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
      setError('Impossible de charger les produits. Le serveur démarre peut-être : réessaie dans quelques secondes.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Recherche + filtre + tri (tout se fait dans le navigateur)
  const query = search.trim().toLowerCase();
  let visibleProducts = products.filter((p) =>
    `${p.name} ${p.description || ''}`.toLowerCase().includes(query)
  );
  if (inStockOnly) {
    visibleProducts = visibleProducts.filter((p) => p.stock > 0);
  }
  visibleProducts = [...visibleProducts].sort((a, b) => {
    if (sort === 'price-asc') return Number(a.price) - Number(b.price);
    if (sort === 'price-desc') return Number(b.price) - Number(a.price);
    if (sort === 'name') return a.name.localeCompare(b.name, 'fr');
    return 0; // 'new' : on garde l'ordre du serveur (plus récents d'abord)
  });

  return (
    <div className="app">
      <div className="announce">Paiement 100 % sécurisé avec Stripe</div>

      <header className="header">
        <div className="container header-top">
          <a className="brand" href="/">
            <span className="brand-logo">S</span>
            <span className="brand-name">Shopi<span>Go</span></span>
          </a>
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
      </header>

      <section className="hero">
        <div className="container hero-inner">
          <span className="hero-tag">Nouveautés</span>
          <h2>Les accessoires tech qui font la différence</h2>
          <p>
            Chargeurs, écouteurs, supports et autres accessoires choisis avec soin pour ton téléphone et ton quotidien.
          </p>
          <a href="#produits" className="hero-btn">Découvrir la boutique</a>
        </div>
      </section>

      <section className="container perks">
        <div className="perk">
          <span className="perk-icon">🔒</span>
          <div>
            <strong>Paiement sécurisé</strong>
            <span>Traité par Stripe, jamais stocké chez nous</span>
          </div>
        </div>
        <div className="perk">
          <span className="perk-icon">📦</span>
          <div>
            <strong>Suivi de commandes</strong>
            <span>Retrouve tes achats dans « Mes commandes »</span>
          </div>
        </div>
        <div className="perk">
          <span className="perk-icon">✨</span>
          <div>
            <strong>Sélection soignée</strong>
            <span>Des produits choisis un par un</span>
          </div>
        </div>
      </section>

      <main className="container">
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
          <>
            <div className="section-title" id="produits">
              <h2>Tous les produits</h2>
              <span className="result-count">
                {visibleProducts.length} produit{visibleProducts.length !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="toolbar">
              <input
                className="search-input"
                type="search"
                placeholder="Rechercher un produit..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="new">Nouveautés</option>
                <option value="price-asc">Prix croissant</option>
                <option value="price-desc">Prix décroissant</option>
                <option value="name">Nom (A à Z)</option>
              </select>
              <label className="stock-filter">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                En stock seulement
              </label>
            </div>

            {visibleProducts.length === 0 ? (
              <p className="status">Aucun produit ne correspond à ta recherche.</p>
            ) : (
              <div className="product-grid">
                {visibleProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <span className="brand-name footer-brand">Shopi<span>Go</span></span>
            <p>Des accessoires tech choisis avec soin.</p>
          </div>
          <div className="footer-links">
            <a href="#produits">Produits</a>
            <a href="/">Haut de la page</a>
          </div>
          <p className="footer-copy">© {new Date().getFullYear()} ShopiGo. Tous droits réservés.</p>
        </div>
      </footer>
    </div>
  );
}

export default App;
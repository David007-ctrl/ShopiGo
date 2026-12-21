import { ReviewProvider } from './components/Reviews';
import useFavorites from './useFavorites';
import Icon from './components/Icon';
import { Component, lazy, Suspense, useState, useEffect, useRef } from 'react';
import ProductCard, {
  ProductImage,
  Heart,
  Detail,
} from './components/ProductCard';
import Cart from './components/Cart';
import AuthModal from './components/AuthModal';
import { useCart } from './context/CartContext';
import { useAuth } from './context/AuthContext';
import { API_ORIGIN } from './config';
import './App.css';
import './Catalogue.css';

import './Mobile.css';

const AdminPanel = lazy(() => import('./components/AdminPanel'));
const OrdersModal = lazy(() => import('./components/OrdersModal'));

class PanelLoader extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const message = (error) =>
      this.props.hidden ? null : (
        <div className="modal-overlay">
          <div className="modal-panel" role="status">
            <p>
              {error
                ? 'Impossible d’ouvrir cette section. Recharge la page pour réessayer.'
                : 'Chargement…'}
            </p>
            <button className="primary" onClick={this.props.close}>
              Fermer
            </button>
          </div>
        </div>
      );
    return this.state.failed ? (
      message(true)
    ) : (
      <Suspense fallback={message(false)}>{this.props.children}</Suspense>
    );
  }
}

const API_URL = `${API_ORIGIN}/api/products`;
const CONFIRM_URL = `${API_ORIGIN}/api/checkout/confirm`;

function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [adminLoaded, setAdminLoaded] = useState(false);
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
      setBanner({
        type: 'info',
        text: 'Paiement annulé. Ton panier a été conservé.',
      });
      return;
    }

    if (checkout === 'success' && sessionId) {
      confirmPayment(sessionId);
    }
  }, []);

  async function confirmPayment(sessionId) {
    try {
      const response = await fetch(
        `${CONFIRM_URL}?session_id=${encodeURIComponent(sessionId)}`,
        {
          headers: getAuthHeader(),
        },
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erreur de confirmation');
      }

      if (data.status === 'paid') {
        clearCart();
        fetchProducts();
        setBanner({
          type: 'success',
          text: `Paiement réussi ! Merci pour ta commande #${data.orderId}.`,
        });
      } else {
        setBanner({
          type: 'error',
          text: "Le paiement n'a pas été confirmé. Ton panier a été conservé.",
        });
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
      setError(
        'Impossible de charger les produits. Le serveur démarre peut-être : réessaie dans quelques secondes.',
      );
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Recherche + filtre + tri (tout se fait dans le navigateur)
  const normalize = (text) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const query = normalize(search.trim());
  // Les anciens articles sans catégorie restent classés par nom.
  const [hash, setHash] = useState(location.hash);
  const [mode, setMode] = useState('');
  const saved = useFavorites();
  const favorites = saved.ids;
  const detailId = hash.match(/^#produit\/(\d+)$/)?.[1];
  const selected = products.find((p) => String(p.id) === detailId);
  useEffect(() => {
    function follow() {
      setHash(location.hash);
      if (location.hash.startsWith('#produit/')) window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  function catalogue() {
    if (detailId) {
      location.hash = 'produits';
      setHash('#produits');
    }
    requestAnimationFrame(() =>
      document.getElementById('produits')?.scrollIntoView(),
    );
  }
  const [category, setCategory] = useState('');
  const [budget, setBudget] = useState('');
  function group(p) {
    if (p.category && typeof p.category === 'string') return p.category;
    const n = normalize(p.name);
    if (/voiture|auto(mobile)?\b|vehicule/.test(n)) return 'Auto';
    if (/ecouteur|casque|audio|enceinte|haut-parleur/.test(n)) return 'Audio';
    if (/charg|cable|batterie|adaptateur/.test(n)) return 'Charge et câbles';
    if (/clavier|souris|ordinateur|moniteur/.test(n)) return 'Informatique';
    return 'Accessoires';
  }
  const categories = [...new Set(products.map(group))];
  // Un article disponible par rayon, en commençant par l’audio.
  const slides = ['Audio', ...categories.filter((c) => c !== 'Audio')]
    .map((name) => ({
      name,
      product: products.find((p) => p.stock > 0 && group(p) === name),
    }))
    .filter((slide) => slide.product);
  const browse = (value) => {
    setMode('');
    setCategory(value);
    setSearch('');
    setBudget('');
    catalogue();
  };
  const ranges = [
    'Tous les prix',
    'Moins de 20 $',
    '20 $ à moins de 50 $',
    '50 $ et plus',
  ];
  let visibleProducts = products.filter((p) =>
    normalize(`${p.name} ${p.description || ''}`).includes(query),
  );
  visibleProducts = visibleProducts.filter((p) => {
    if (mode === 'Favoris' && !favorites.includes(p.id)) return false;
    if (mode === 'Promotions' && !(Number(p.compare_at) > Number(p.price)))
      return false;
    if (category && group(p) !== category) return false;
    const price = Number(p.price);
    if (budget === '1') return price < 20;
    if (budget === '2') return price >= 20 && price < 50;
    if (budget === '3') return price >= 50;
    return true;
  });
  if (inStockOnly) {
    visibleProducts = visibleProducts.filter((p) => p.stock > 0);
  }
  visibleProducts = [...visibleProducts].sort((a, b) => {
    if (sort === 'price-asc') return Number(a.price) - Number(b.price);
    if (sort === 'price-desc') return Number(b.price) - Number(a.price);
    if (sort === 'name') return a.name.localeCompare(b.name, 'fr');
    return 0; // 'new' : on garde l'ordre du serveur (plus récents d'abord)
  });

  function reset() {
    setMode('');
    setSearch('');
    setSort('new');
    setCategory('');
    setBudget('');
    setInStockOnly(false);
  }

  const overlay = authOpen || cartOpen || adminOpen || ordersOpen;
  useEffect(() => {
    if (!overlay) return;
    function escape(e) {
      if (e.key === 'Escape') {
        setCartOpen(false);
        setAuthOpen(false);
        setOrdersOpen(false);
        setAdminOpen(false);
      }
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [overlay]);

  return (
    <div id="haut">
      <header>
        <div className="wrap top">
          <a className="brand" href="#haut" onClick={reset}>
            <img src="/favicon.svg" alt="" width="38" />
            <span>
              Shopi<b>Go</b>
            </span>
          </a>
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              catalogue();
            }}
          >
            <input
              type="search"
              aria-label="Rechercher un produit"
              placeholder="Rechercher sur ShopiGo"
              value={search}
              onChange={(e) => {
                if (detailId) {
                  reset();
                  catalogue();
                }
                setSearch(e.target.value);
              }}
            />
            <button aria-label="Voir les résultats">
              <Icon name="search" />
            </button>
          </form>
          {isAuthenticated ? (
            <details
              className="account"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  e.currentTarget.open = false;
              }}
            >
              <summary aria-label="Mon compte">
                <Icon name="user" />
                <span>Mon compte</span>
              </summary>
              <div
                onClick={(e) => (e.currentTarget.parentElement.open = false)}
              >
                <strong>{user.name}</strong>
                {user.role === 'admin' && (
                  <button
                    onClick={() => {
                      setAdminLoaded(true);
                      setAdminOpen(true);
                    }}
                  >
                    Admin
                  </button>
                )}
                <button onClick={() => setOrdersOpen(true)}>
                  Mes commandes
                </button>
                <button onClick={logout}>Déconnexion</button>
              </div>
            </details>
          ) : (
            <button
              className="login"
              aria-label="Connexion"
              onClick={() => setAuthOpen(true)}
            >
              <Icon name="user" />
              <span>Connexion</span>
            </button>
          )}
          <button
            className="favMenu"
            aria-label="Mes favoris"
            aria-pressed={mode === 'Favoris' && !detailId}
            onClick={() => {
              reset();
              setMode(mode === 'Favoris' && !detailId ? '' : 'Favoris');
              catalogue();
            }}
          >
            <Heart filled={mode === 'Favoris'} />
            {products.filter((p) => favorites.includes(p.id)).length}
          </button>
          <button
            className="bag"
            aria-label={'Panier, ' + totalItems + ' articles'}
            onClick={() => setCartOpen(true)}
          >
            <Icon name="bag" />
            <span>Panier</span>
            <b aria-live="polite">{totalItems}</b>
          </button>
        </div>
        <nav aria-label="Rayons">
          <div className="wrap departments">
            <button
              aria-pressed={!category && !mode}
              onClick={() => browse('')}
            >
              <span aria-hidden="true">☰</span> Tout le catalogue
            </button>
            <button
              aria-pressed={mode === 'Promotions'}
              onClick={() => {
                reset();
                setMode('Promotions');
                catalogue();
              }}
            >
              Promotions
            </button>
            {categories.map((c) => (
              <button
                key={c}
                aria-pressed={category === c}
                onClick={() => browse(c)}
              >
                {c}
              </button>
            ))}
            <button
              className="deals"
              onClick={() => {
                browse('');
                setBudget('1');
              }}
            >
              Moins de 20 $
            </button>
          </div>
        </nav>
      </header>
      <main className="wrap">
        {saved.message && (
          <div role="alert" className="banner error">
            <span>{saved.message}</span>
            {user && <button onClick={saved.reload}>Réessayer</button>}
          </div>
        )}
        {banner && (
          <div className={`banner ${banner.type}`}>
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        <Cart
          products={products}
          refresh={fetchProducts}
          isOpen={cartOpen}
          onClose={() => setCartOpen(false)}
          onRequireLogin={() => setAuthOpen(true)}
        />
        <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
        {ordersOpen && (
          <PanelLoader close={() => setOrdersOpen(false)}>
            <OrdersModal isOpen onClose={() => setOrdersOpen(false)} />
          </PanelLoader>
        )}
        {adminLoaded && user?.role === 'admin' && (
          <PanelLoader hidden={!adminOpen} close={() => setAdminOpen(false)}>
            <AdminPanel
              isOpen={adminOpen}
              onClose={() => setAdminOpen(false)}
              onProductsChanged={fetchProducts}
            />
          </PanelLoader>
        )}

        {detailId ? (
          loading ? (
            <p className="status">Chargement…</p>
          ) : error ? (
            <p className="status">
              {error} <button onClick={fetchProducts}>Réessayer</button>
            </p>
          ) : selected ? (
            <Detail
              onLogin={() => setAuthOpen(true)}
              key={selected.id}
              product={selected}
              group={group}
              products={products}
              saved={saved}
              back={catalogue}
              browse={browse}
              openCart={() => setCartOpen(true)}
            />
          ) : (
            <p className="status">
              Ce produit est introuvable.{' '}
              <button onClick={catalogue}>Retour au catalogue</button>
            </p>
          )
        ) : (
          <>
            {!mode &&
              !query &&
              !category &&
              !budget &&
              slides.length > 0 &&
              !error && (
                <Discovery slides={slides} browse={browse} blocked={overlay} />
              )}
            <div className="layout" id="produits">
              <aside>
                <div className="filterHeading">
                  <strong>Filtres</strong>
                  <button onClick={reset}>Réinitialiser</button>
                </div>
                <div className="categoryList">
                  <h3>Rayons</h3>
                  {['', ...categories].map((c) => (
                    <button
                      key={c}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                    >
                      {c || 'Tous'}{' '}
                      <span>
                        {products.filter((p) => !c || group(p) === c).length}
                      </span>
                    </button>
                  ))}
                </div>
                <fieldset>
                  <legend>Budget</legend>
                  {ranges.map((label, i) => (
                    <label key={label}>
                      <input
                        type="radio"
                        name="budget"
                        value={i}
                        checked={Number(budget) === i}
                        onChange={() => setBudget(i ? String(i) : '')}
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <select
                  className="mobileBudget"
                  aria-label="Budget"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                >
                  {ranges.map((label, i) => (
                    <option key={label} value={i || ''}>
                      {label}
                    </option>
                  ))}
                </select>
              </aside>
              <section className="results">
                {mode === 'Favoris' && (
                  <div
                    role="status"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 12,
                      background: '#ddfaef',
                      color: '#12362c',
                      padding: 14,
                      borderRadius: 12,
                      marginBottom: 16,
                    }}
                  >
                    <span style={{ flex: '1 1 180px' }}>
                      {saved.busy
                        ? 'Mise à jour…'
                        : saved.message ||
                          (user
                            ? 'Favoris de mon compte'
                            : 'Favoris de ce navigateur · Liste séparée de ton compte')}
                    </span>
                    {user && (
                      <button
                        type="button"
                        disabled={saved.busy}
                        onClick={saved.reload}
                      >
                        Actualiser
                      </button>
                    )}
                  </div>
                )}
                <div className="tools">
                  <h2>
                    {mode ||
                      (query
                        ? 'Résultats'
                        : category || 'Tous les produits')}{' '}
                    <small aria-live="polite">
                      {!loading && !error && visibleProducts.length}
                    </small>
                  </h2>
                  <label>
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                    />{' '}
                    En stock
                  </label>
                  <select
                    aria-label="Trier les produits"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="new">Nouveautés</option>
                    <option value="price-asc">Prix croissant</option>
                    <option value="price-desc">Prix décroissant</option>
                    <option value="name">Nom (A à Z)</option>
                  </select>
                </div>
                {(mode || category || budget || query) && (
                  <div className="chips">
                    {mode && (
                      <button onClick={() => setMode('')}>{mode} ×</button>
                    )}
                    {category && (
                      <button onClick={() => setCategory('')}>
                        {category} ×
                      </button>
                    )}
                    {budget && (
                      <button onClick={() => setBudget('')}>
                        {ranges[budget]} ×
                      </button>
                    )}
                    {query && (
                      <button onClick={() => setSearch('')}>
                        « {search} » ×
                      </button>
                    )}
                  </div>
                )}
                {loading ? (
                  <p className="status">Chargement des produits…</p>
                ) : error ? (
                  <div className="status error">
                    {error} <button onClick={fetchProducts}>Réessayer</button>
                  </div>
                ) : !products.length ? (
                  <p className="status">
                    Le catalogue est vide pour le moment.
                  </p>
                ) : !visibleProducts.length ? (
                  <div className="status">
                    {mode === 'Favoris' && saved.disabled
                      ? 'Liste en attente de synchronisation.'
                      : mode === 'Favoris' && !favorites.length
                        ? 'Clique sur un cœur pour ajouter un produit à tes favoris.'
                        : mode === 'Promotions'
                          ? 'Aucune promotion pour cette sélection.'
                          : 'Aucun produit trouvé.'}{' '}
                    <button onClick={reset}>Tout afficher</button>
                  </div>
                ) : (
                  <div className="grid">
                    {visibleProducts.map((product) => (
                      <ProductCard
                        saved={saved}
                        key={product.id}
                        product={product}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
      <footer>
        <div className="wrap foot">
          <strong>© {new Date().getFullYear()} ShopiGo</strong>
          <span>Prix en dollars canadiens · Paiement par Stripe</span>
          <button
            onClick={() =>
              isAuthenticated ? setOrdersOpen(true) : setAuthOpen(true)
            }
          >
            Mes commandes
          </button>
          <a href="#haut">Retour en haut ↑</a>
        </div>
      </footer>
    </div>
  );
}
export default function Shop() {
  return (
    <ReviewProvider>
      <App />
    </ReviewProvider>
  );
}

function Discovery({ slides, browse, blocked }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const start = useRef(null);
  const active = index % count;
  const running = count > 1 && !paused && !hover && !hidden && !blocked;

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setIndex((active + 1) % count), 5000);
    return () => clearTimeout(timer);
  }, [running, count, active]);

  function go(to) {
    setIndex((to + count) % count);
  }
  return (
    <section
      className="discovery"
      aria-label="À découvrir"
      aria-roledescription="carrousel"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setHover(true);
      }}
      onPointerLeave={() => setHover(false)}
      onFocus={(e) => {
        if (
          e.target.matches(':focus-visible') &&
          !e.currentTarget.contains(e.relatedTarget)
        )
          setPaused(true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          go(active + (e.key === 'ArrowLeft' ? -1 : 1));
        }
      }}
      onTouchStart={(e) => {
        start.current = e.touches.length === 1 ? e.touches[0] : null;
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.clientX;
        const dy = e.changedTouches[0].clientY - start.current.clientY;
        start.current = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5)
          go(active + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="slides" aria-live={running ? 'off' : 'polite'}>
        {slides.map(({ name, product }, i) => (
          <div
            key={name}
            className={'feature tone' + (i % 3)}
            inert={i !== active}
            aria-hidden={i !== active}
          >
            <div>
              <div className="kicker">À découvrir · {name}</div>
              <h1>{product.name}</h1>
              <div className="featurePrice">
                <strong>
                  {Number(product.price).toLocaleString('fr-CA', {
                    style: 'currency',
                    currency: 'CAD',
                  })}
                </strong>
                <button onClick={() => browse(name)}>
                  Voir le rayon <Icon name="arrow" />
                </button>
              </div>
            </div>
            <div className="spot">
              <ProductImage
                product={product}
                priority={i === active}
                sizes="(max-width: 720px) 28vw, 300px"
              />
            </div>
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="rotation">
          <button
            aria-label="Rayon précédent"
            className="prev"
            onClick={() => go(active - 1)}
          >
            <Icon name="arrow" />
          </button>
          {slides.map(({ name }, i) => (
            <button
              key={name}
              className="dot"
              aria-label={'Afficher le rayon ' + name}
              aria-pressed={i === active}
              onClick={() => go(i)}
            />
          ))}
          <button aria-label="Rayon suivant" onClick={() => go(active + 1)}>
            <Icon name="arrow" />
          </button>
          <button
            className="play"
            aria-label={
              paused ? 'Reprendre le défilement' : 'Suspendre le défilement'
            }
            onClick={() => {
              setPaused(!paused);
              setHover(false);
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                d={paused ? 'M4 2L14 8L4 14Z' : 'M3 2h3v12H3zM10 2h3v12h-3z'}
              />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}

import Dashboard from './Dashboard';
import Shipping from './Shipping';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { API_ORIGIN, imageSrc } from '../config';

const PRODUCTS_URL = `${API_ORIGIN}/api/products`;
const ADMIN_ORDERS_URL = `${API_ORIGIN}/api/admin/orders`;

const UPLOAD_URL = `${API_ORIGIN}/api/uploads`;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 Mo (le backend vérifie aussi)
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const EMPTY_FORM = {
  category: '',
  gallery: [],
  compare_at: '',
  name: '',
  description: '',
  price: '',
  stock: '',
  image_url: '',
};

function AdminPanel({ isOpen, onClose, onProductsChanged }) {
  const [tab, setTab] = useState('stats');
  const [busy, setBusy] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null); // null = on ajoute, sinon l'id du produit modifié
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { getAuthHeader } = useAuth();

  // Chaque fois que le panneau s'ouvre, on recharge les données fraîches
  useEffect(() => {
    if (isOpen) {
      setTab('stats');
      reload();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  async function reload() {
    setBusy(true);
    setFailed(false);
    setMessage(null);
    await Promise.all([loadOrders(), loadProducts()]);
    setBusy(false);
  }
  async function loadProducts() {
    try {
      const response = await fetch(PRODUCTS_URL);
      if (!response.ok) throw new Error();
      setProducts(await response.json());
    } catch {
      setFailed(true);
      setMessage({ type: 'error', text: 'Impossible de charger les produits' });
    }
  }

  async function loadOrders() {
    try {
      // Cette route exige un token ET le rôle admin (le backend refuse sinon avec une erreur 403)
      const response = await fetch(ADMIN_ORDERS_URL, {
        headers: getAuthHeader(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setOrders(data);
    } catch (err) {
      setFailed(true);
      setMessage({
        type: 'error',
        text: err.message || 'Impossible de charger les commandes',
      });
    }
  }

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleImageChange(e, extra = false) {
    const file = e.target.files[0];
    e.target.value = ''; // permet de re-choisir le même fichier plus tard
    if (!file) return;

    // Vérifications rapides côté navigateur (le backend refait les vraies vérifications)
    if (!ALLOWED_TYPES.includes(file.type)) {
      setMessage({
        type: 'error',
        text: 'Format non accepté (JPG, PNG, GIF ou WEBP seulement)',
      });
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setMessage({ type: 'error', text: 'Image trop lourde (5 Mo maximum)' });
      return;
    }

    try {
      setUploading(true);
      setMessage(null);

      // Un fichier s'envoie avec FormData. On ne met PAS de Content-Type : le navigateur le fait lui-même.
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch(UPLOAD_URL, {
        method: 'POST',
        headers: getAuthHeader(),
        body: formData,
      });
      const data = await response.json();

      if (!response.ok)
        throw new Error(data.error || "Erreur lors de l'envoi de l'image");

      // On garde l'adresse de l'image dans le formulaire : elle sera enregistrée avec le produit
      setForm((current) =>
        extra
          ? { ...current, gallery: [...current.gallery, data.url] }
          : { ...current, image_url: data.url },
      );
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  }

  function startEdit(product) {
    setEditingId(product.id);
    document.querySelector('.admin-form')?.scrollIntoView({ block: 'start' });
    setForm({
      name: product.name,
      category: product.category || '',
      gallery: product.gallery || [],
      compare_at: product.compare_at ?? '',
      description: product.description || '',
      price: String(product.price),
      stock: String(product.stock),
      image_url: product.image_url || '',
    });
    setMessage(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setMessage(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    setSaving(true);

    try {
      const isEditing = editingId !== null;
      const response = await fetch(
        isEditing ? `${PRODUCTS_URL}/${editingId}` : PRODUCTS_URL,
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body: JSON.stringify({
            ...form,
            category: form.category.trim(),
            image_url: form.image_url || form.gallery[0] || '',
            gallery: form.image_url ? form.gallery : form.gallery.slice(1),
          }),
        },
      );
      const data = await response.json();

      if (!response.ok)
        throw new Error(data.error || 'Erreur lors de la sauvegarde');

      setMessage({
        type: 'success',
        text: isEditing ? 'Produit modifié ✓' : 'Produit ajouté ✓',
      });
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadProducts();
      onProductsChanged(); // rafraîchit aussi la vitrine du site
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product) {
    // confirm() affiche une boîte "OK / Annuler" : on évite de supprimer par accident
    if (
      !window.confirm(
        `Supprimer « ${product.name} » ? Cette action est définitive.`,
      )
    )
      return;

    try {
      const response = await fetch(`${PRODUCTS_URL}/${product.id}`, {
        method: 'DELETE',
        headers: getAuthHeader(),
      });
      const data = await response.json();

      if (!response.ok)
        throw new Error(data.error || 'Erreur lors de la suppression');

      setMessage({ type: 'success', text: 'Produit supprimé ✓' });
      if (editingId === product.id) cancelEdit();
      await loadProducts();
      onProductsChanged();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('fr-CA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  const filtered = preparing
    ? orders.filter((o) => o.shipping_status === 'preparing')
    : orders;
  const revenue = filtered.reduce((sum, order) => sum + Number(order.total), 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel admin-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Administration</h2>
          <button className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="admin-tabs">
          <button
            className={tab === 'stats' ? 'active' : ''}
            onClick={() => setTab('stats')}
          >
            Tableau de bord
          </button>
          <button
            className={tab === 'products' ? 'active' : ''}
            onClick={() => setTab('products')}
          >
            Produits ({products.length})
          </button>
          <button
            className={tab === 'orders' ? 'active' : ''}
            onClick={() => {
              setPreparing(false);
              setTab('orders');
            }}
          >
            Commandes ({orders.length})
          </button>
        </div>

        {message && (
          <p
            className={
              message.type === 'error' ? 'auth-error' : 'admin-success'
            }
          >
            {message.text}
          </p>
        )}

        {tab === 'stats' &&
          (busy ? (
            <p>Chargement…</p>
          ) : failed ? (
            <button onClick={reload}>Réessayer</button>
          ) : (
            <Dashboard
              orders={orders}
              products={products}
              refresh={reload}
              openOrders={() => {
                setPreparing(true);
                setTab('orders');
                document.querySelector('.admin-panel')?.scrollTo(0, 0);
              }}
            />
          ))}
        {tab === 'products' && (
          <>
            <form className="admin-form" onSubmit={handleSubmit}>
              <h3>
                {editingId !== null
                  ? 'Modifier le produit'
                  : 'Ajouter un produit'}
              </h3>

              <div className="form-field">
                <label>Nom</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  maxLength={255}
                />
              </div>

              <div className="form-field">
                <label>Description</label>
                <textarea
                  name="description"
                  rows={4}
                  aria-label="Description"
                  value={form.description}
                  onChange={handleChange}
                />
              </div>
              <div className="form-field">
                <label htmlFor="category">Catégorie · choisir ou créer</label>
                <input
                  id="category"
                  name="category"
                  list="categories"
                  maxLength={60}
                  value={form.category}
                  placeholder="Automatique si vide"
                  onChange={handleChange}
                />
                <datalist id="categories">
                  {[
                    ...new Set([
                      'Audio',
                      'Charge et câbles',
                      'Auto',
                      'Accessoires',
                      'Informatique',
                      ...products.map((p) => p.category).filter(Boolean),
                    ]),
                  ].map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="form-field">
                <label htmlFor="reference">
                  Prix de référence en $ (facultatif, affiché barré)
                </label>
                <input
                  id="reference"
                  type="number"
                  min="0.01"
                  step="0.01"
                  name="compare_at"
                  value={form.compare_at}
                  onChange={handleChange}
                />
                <small>
                  Indique uniquement un prix antérieur réel. Pour terminer une
                  promotion, rétablis le prix de vente et vide ce champ.
                </small>
              </div>

              <div className="admin-form-row">
                <div className="form-field">
                  <label>Prix de vente ($)</label>
                  <input
                    name="price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.price}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Stock</label>
                  <input
                    name="stock"
                    type="number"
                    step="1"
                    min="0"
                    value={form.stock}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <label>Image du produit (optionnel)</label>

                {form.image_url && (
                  <div className="image-preview">
                    <img src={imageSrc(form.image_url)} alt="Aperçu" />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, image_url: '' })}
                    >
                      Retirer l'image
                    </button>
                  </div>
                )}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleImageChange}
                  disabled={uploading}
                />
                {uploading && (
                  <span className="upload-hint">Envoi de l'image...</span>
                )}
                <span className="upload-hint">
                  JPG, PNG, GIF ou WEBP, 5 Mo maximum. Tu peux aussi coller une
                  adresse web :
                </span>
                <input
                  name="image_url"
                  value={form.image_url}
                  onChange={handleChange}
                  placeholder="https://..."
                />
              </div>

              <div className="form-field">
                <label htmlFor="extra">
                  Photos supplémentaires ({form.gallery.length}/5)
                </label>
                <input
                  id="extra"
                  type="file"
                  disabled={uploading || saving || form.gallery.length >= 5}
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={(e) => handleImageChange(e, true)}
                />
                {form.gallery.map((url, i) => (
                  <div className="image-preview" key={i}>
                    <img alt={'Photo ' + (i + 2)} src={imageSrc(url)} />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() =>
                        setForm({
                          ...form,
                          gallery: form.gallery.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Retirer
                    </button>
                  </div>
                ))}
              </div>
              <div className="admin-form-actions">
                <button
                  type="submit"
                  className="submit-btn"
                  disabled={saving || uploading}
                >
                  {saving
                    ? 'Sauvegarde...'
                    : editingId !== null
                      ? 'Enregistrer'
                      : 'Ajouter'}
                </button>
                {editingId !== null && (
                  <button
                    type="button"
                    className="clear-btn"
                    disabled={uploading || saving}
                    onClick={cancelEdit}
                  >
                    Annuler
                  </button>
                )}
              </div>
            </form>

            <table className="admin-table">
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Prix</th>
                  <th>Stock</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr
                    key={product.id}
                    className={editingId === product.id ? 'editing' : ''}
                  >
                    <td>
                      <div className="admin-product-cell">
                        {product.image_url ? (
                          <img
                            src={imageSrc(product.image_url)}
                            alt=""
                            className="admin-thumb"
                          />
                        ) : (
                          <div className="admin-thumb empty" />
                        )}
                        <span>{product.name}</span>
                      </div>
                    </td>
                    <td>{Number(product.price).toFixed(2)} $</td>
                    <td className={product.stock === 0 ? 'low-stock' : ''}>
                      {product.stock}
                    </td>
                    <td className="admin-row-actions">
                      <button
                        disabled={uploading || saving}
                        onClick={() => startEdit(product)}
                      >
                        Modifier
                      </button>
                      <button
                        className="danger"
                        onClick={() => handleDelete(product)}
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {tab === 'orders' && (
          <>
            <label>
              <input
                type="checkbox"
                checked={preparing}
                onChange={(e) => setPreparing(e.target.checked)}
              />{' '}
              En préparation uniquement
            </label>
            <p className="admin-summary">
              {filtered.length} commande{filtered.length !== 1 ? 's' : ''} payée
              {filtered.length !== 1 ? 's' : ''}
              {' · '}Total payé <strong>{revenue.toFixed(2)} $</strong>
            </p>

            {filtered.length === 0 && (
              <p className="cart-empty">Aucune commande pour l'instant.</p>
            )}

            <div className="orders-list">
              {filtered.map((order) => (
                <div key={order.id} className="order-card">
                  <div className="order-head">
                    <strong>Commande #{order.id}</strong>
                    <span>{formatDate(order.created_at)}</span>
                  </div>
                  <p className="order-customer">
                    {order.customer_name} · {order.customer_email}
                  </p>
                  <Shipping
                    order={order}
                    onSaved={(patch) =>
                      setOrders((old) =>
                        old.map((o) =>
                          o.id === patch.id ? { ...o, ...patch } : o,
                        ),
                      )
                    }
                  />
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
          </>
        )}
      </div>
    </div>
  );
}

export default AdminPanel;

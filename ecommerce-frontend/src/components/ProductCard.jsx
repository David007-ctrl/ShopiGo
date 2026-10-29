import { useCart } from '../context/CartContext';
import { imageSrc } from '../config';

// Un composant reçoit des données via "props" — ici, on reçoit un objet "product"
function ProductCard({ product }) {
  const { name, description, price, image_url, stock } = product;
  const { addToCart } = useCart();

  return (
    <div className="product-card">
      <div className="product-image">
        {image_url ? (
          <img src={imageSrc(image_url)} alt={name} />
        ) : (
          <div className="placeholder-image">Pas d'image</div>
        )}
      </div>

      <div className="product-info">
        <h3>{name}</h3>
        {description && <p className="description">{description}</p>}
        <div className="product-footer">
          <span className="price">{Number(price).toFixed(2)} $</span>
          <span className={`stock ${stock === 0 ? 'out' : ''}`}>
            {stock > 0 ? `${stock} en stock` : 'Rupture de stock'}
          </span>
        </div>
        <button
          className="add-to-cart-btn"
          onClick={() => addToCart(product)}
          disabled={stock === 0}
        >
          {stock === 0 ? 'Indisponible' : 'Ajouter au panier'}
        </button>
      </div>
    </div>
  );
}

export default ProductCard;

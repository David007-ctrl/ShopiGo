import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { imageSrc } from '../config';
import Icon from './Icon';

const examples = [
  'Écouteurs sans fil',
  'Chargeur rapide USB-C',
  'Support téléphone voiture',
];
const currency = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
});

export default function ProductCard({ product }) {
  const { name, description, price, stock, id } = product;
  const { items, addToCart } = useCart();

  const quantity = items.find((item) => item.id === id)?.quantity || 0;

  return (
    <article className="card">
      <div className="photo">
        <ProductImage product={product} />
        <small className={stock > 0 ? 'available' : 'sold'}>
          {stock > 0 ? 'En stock' : 'Épuisé'}
        </small>
      </div>
      <h3>{name}</h3>
      <p>{description}</p>
      <div className="buy">
        <strong>{currency.format(price)}</strong>
        <button
          className="primary"
          disabled={!(stock > quantity)}
          onClick={() => addToCart(product)}
          aria-label={'Ajouter au panier — ' + name}
        >
          {stock <= 0 ? (
            'Indisponible'
          ) : quantity >= stock ? (
            'Maximum atteint'
          ) : (
            <>
              <Icon name="plus" />
              {quantity ? 'Ajouter (' + quantity + ')' : 'Ajouter au panier'}
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export function ProductImage({ product }) {
  const { name, image_url } = product;
  const [failed, setFailed] = useState(null);
  const example = examples.indexOf(name);
  return (
    <>
      {image_url && failed !== image_url ? (
        <img
          src={imageSrc(image_url)}
          alt={name}
          loading="lazy"
          onError={() => setFailed(image_url)}
        />
      ) : !image_url && example >= 0 ? (
        <div
          className="example"
          style={{ backgroundPositionX: example * 50 + '%' }}
          role="img"
          aria-label={'Illustration de démonstration — ' + name}
        />
      ) : (
        <span>
          <Icon name="photo" /> Photo à venir
        </span>
      )}
    </>
  );
}

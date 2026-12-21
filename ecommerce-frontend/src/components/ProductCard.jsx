import { Rating, Reviews } from './Reviews';
import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { imageSrc } from '../config';
import Icon from './Icon';
import './ProductPhotos.css';

const examples = [
  'Écouteurs sans fil',
  'Chargeur rapide USB-C',
  'Support téléphone voiture',
];
const currency = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
});

export default function ProductCard({ product, saved }) {
  const { name, description, stock, id } = product;
  const { items, addToCart } = useCart();

  const quantity = items.find((item) => item.id === id)?.quantity || 0;

  return (
    <article className="card">
      <Favorite product={product} saved={saved} />
      <a
        href={'#produit/' + id}
        className="photo"
        aria-label={'Ouvrir ' + name}
      >
        <ProductImage product={product} />
        <small className={stock > 0 ? 'available' : 'sold'}>
          {stock > 0 ? 'En stock' : 'Épuisé'}
        </small>
      </a>
      <h3>
        <a href={'#produit/' + id}>{name}</a>
      </h3>
      <Rating id={id} />
      <p>{description}</p>
      <div className="buy">
        <Price product={product} />
        <button
          className="primary"
          disabled={!(Math.min(stock, 99) > quantity)}
          onClick={() => addToCart(product)}
          aria-label={'Ajouter au panier — ' + name}
        >
          {stock <= 0 ? (
            'Indisponible'
          ) : quantity >= Math.min(stock, 99) ? (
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

// Seules les images Cloudinary publiques et versionnées de ShopiGo sont adaptées.
function AdaptiveImage({ url, priority = false, sizes, ...props }) {
  const [fallback, setFallback] = useState(false);
  const original = imageSrc(url);
  const eligible =
    /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\/shopigo\/[^?#]+$/i.test(
      original,
    );
  const srcSet =
    eligible && !fallback
      ? [120, 240, 400, 640, 900, 1280]
          .map(
            (w) =>
              original.replace(
                '/upload/',
                '/upload/f_auto,q_auto,c_limit,w_' + w + '/',
              ) +
              ' ' +
              w +
              'w',
          )
          .join(', ')
      : undefined;
  return (
    <img
      {...props}
      sizes={srcSet ? sizes : undefined}
      srcSet={srcSet}
      src={original}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={(e) => (srcSet ? setFallback(true) : props.onError?.(e))}
    />
  );
}

function PhotoPair({
  primary,
  alternatives,
  name,
  sizes,
  priority,
  onFailure,
}) {
  const [hover, setHover] = useState(false);
  const [requested, setRequested] = useState(false);
  const [invalid, setInvalid] = useState([]);
  const [loaded, setLoaded] = useState(null);
  const next = alternatives.find((url) => !invalid.includes(url));
  const show = Boolean(hover && next && loaded === next);

  function enter(event) {
    if (event.pointerType !== 'mouse' || !next) return;
    setRequested(true);
    setHover(true);
  }

  return (
    <div
      className="sg-views"
      data-preview={show}
      onPointerEnter={enter}
      onPointerCancel={() => setHover(false)}
      onPointerLeave={() => setHover(false)}
    >
      <AdaptiveImage
        url={primary}
        sizes={sizes}
        priority={priority}
        className="sg-first"
        alt={name}
        onError={onFailure}
      />
      {requested && next && (
        <AdaptiveImage
          key={next}
          url={next}
          sizes={sizes}
          className="sg-next"
          aria-hidden="true"
          alt=""
          onLoad={() => setLoaded(next)}
          onError={() => setInvalid((old) => [...old, next])}
        />
      )}
    </div>
  );
}

export function ProductImage({
  product,
  priority,
  preview = true,
  sizes = '(max-width:590px) 34vw, (max-width:920px) 44vw, 360px',
}) {
  const { name, image_url, gallery } = product;
  const [failed, setFailed] = useState([]);
  const photos = [
    ...new Set(
      [image_url, ...(Array.isArray(gallery) ? gallery : [])]
        .filter((url) => typeof url === 'string' && url.trim())
        .map((url) => url.trim()),
    ),
  ].filter((url) => !failed.includes(url));
  const [primary, ...more] = photos;
  const example = examples.indexOf(name);
  if (primary)
    return (
      <PhotoPair
        key={primary}
        primary={primary}
        alternatives={preview ? more : []}
        name={name}
        priority={priority}
        sizes={sizes}
        onFailure={() => setFailed((old) => [...old, primary])}
      />
    );
  if (!image_url && example >= 0)
    return (
      <div
        className="example"
        style={{ backgroundPositionX: example * 50 + '%' }}
        role="img"
        aria-label={'Illustration de démonstration — ' + name}
      />
    );
  return (
    <span>
      <Icon name="photo" /> Photo à venir
    </span>
  );
}

export function Heart({ filled }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M12 21 3 12C-3 5 6-1 12 6 18-1 27 5 21 12Z" />
    </svg>
  );
}
function Favorite({ saved, product }) {
  const active = saved.ids.includes(product.id);
  return (
    <button
      className="favorite"
      disabled={saved.disabled}
      aria-label={'Favori — ' + product.name}
      aria-pressed={active}
      onClick={() => saved.toggle(product.id)}
    >
      <Heart filled={active} />
    </button>
  );
}
function Price({ product }) {
  const sale = Number(product.compare_at) > Number(product.price);
  return (
    <div className="pricing">
      <strong>{currency.format(product.price)}</strong>
      {sale && (
        <>
          <del>{currency.format(product.compare_at)}</del>
          <small>Promo</small>
        </>
      )}
    </div>
  );
}
export function Detail({
  product,
  products,
  group,
  saved,
  back,
  browse,
  openCart,
  onLogin,
}) {
  const [image, setImage] = useState(0);
  const [amount, setAmount] = useState(1);
  const { items, addToCart } = useCart();
  const { name, stock, id, description } = product;
  const photos = [
    ...new Set([product.image_url, ...(product.gallery || [])].filter(Boolean)),
  ];
  const left = Math.max(
    0,
    Math.min(99, stock) - (items.find((p) => p.id === id)?.quantity || 0),
  );
  const related = products.filter((p) => p.id !== id && p.stock > 0);
  const same = related.filter((p) => group(p) === group(product));
  const picks = (same.length ? same : related)
    .sort(
      (a, b) =>
        Math.abs(a.price - product.price) - Math.abs(b.price - product.price),
    )
    .slice(0, 3);
  const qty = Math.min(amount, left);
  return (
    <section className="detail">
      <div className="crumb">
        <button onClick={back}>← Retour au catalogue</button> /{' '}
        <button onClick={() => browse(group(product))}>{group(product)}</button>
      </div>
      <article className="sheet">
        <div>
          <div className="photo">
            <ProductImage
              priority
              preview={image === 0}
              sizes="(max-width:740px) 90vw, 48vw"
              product={{ ...product, image_url: photos[image] || photos[0] }}
            />
          </div>
          {photos.length > 1 && (
            <div className="thumbs">
              {photos.map((url, i) => (
                <button
                  key={url}
                  aria-label={'Photo ' + (i + 1)}
                  aria-pressed={i === image}
                  onClick={() => setImage(i)}
                >
                  <AdaptiveImage url={url} sizes="64px" alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="details">
          <Favorite product={product} saved={saved} />
          <span className="ref">
            {group(product)} · Réf. {id}
          </span>
          <h1>{name}</h1>
          <Rating id={id} />
          <Price product={product} />
          <p>{description}</p>
          <strong>
            {stock > 0 ? stock + ' en stock' : 'Rupture de stock'}
          </strong>
          <div className="actions">
            {left > 0 && (
              <div className="stepper">
                <button
                  aria-label="Réduire la quantité"
                  disabled={qty <= 1}
                  onClick={() => setAmount(qty - 1)}
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  aria-label="Augmenter la quantité"
                  disabled={qty >= left}
                  onClick={() => setAmount(qty + 1)}
                >
                  +
                </button>
              </div>
            )}
            <button
              className="purchase"
              disabled={!left}
              onClick={() => {
                addToCart(product, qty);
                setAmount(1);
                openCart();
              }}
            >
              {left
                ? 'Ajouter au panier · ' + currency.format(qty * product.price)
                : stock
                  ? 'Maximum atteint'
                  : 'Indisponible'}
            </button>
          </div>
        </div>
      </article>
      <Reviews id={id} onLogin={onLogin} />
      {picks.length > 0 && (
        <>
          <h2>{same.length ? 'Dans le même rayon' : 'À découvrir aussi'}</h2>
          <div className="grid">
            {picks.map((p) => (
              <ProductCard key={p.id} product={p} saved={saved} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

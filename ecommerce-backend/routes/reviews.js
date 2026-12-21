import express from 'express';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();
const run = (fn) => (req, res, next) => fn(req, res).catch(next);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.method === 'GET' && !req.get('Authorization')) return next();
  authenticateToken(req, res, () => {
    if (
      !req.user?.userId ||
      String(req.user.userId) !== req.get('X-Account-Id')
    )
      return res
        .status(409)
        .json({ error: 'Compte modifié. Recharge la page.' });
    next();
  });
});

router.get(
  '/',
  run(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT product_id, count(*)::int AS total, round(avg(rating),1)::float AS average FROM reviews GROUP BY product_id',
    );
    res.json(rows);
  }),
);

router.param('product', (req, res, next, id) => {
  if (!/^[1-9][0-9]{0,9}$/.test(id) || Number(id) > 2147483647)
    return res.status(400).json({ error: 'Produit invalide.' });
  next();
});

router.get(
  '/:product',
  run(async (req, res) => {
    const page = String(req.query.page ?? '1');
    if (!/^[1-9][0-9]{0,5}$/.test(page)) return res.sendStatus(400);
    // Ne jamais exposer les coordonnées du client ni les identifiants Stripe.
    const { rows } = await pool.query(
      `
 SELECT r.id,r.rating,r.comment,r.updated_at,
   (r.user_id=$2) IS TRUE AS mine,
   EXISTS (SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id=o.id
     WHERE o.user_id=r.user_id AND oi.product_id=r.product_id
       AND o.status='paid' AND oi.quantity>0) AS purchased
 FROM reviews r WHERE r.product_id=$1
 ORDER BY mine DESC,r.updated_at DESC,r.id DESC LIMIT 11 OFFSET $3`,
      [req.params.product, req.user?.userId ?? null, (Number(page) - 1) * 10],
    );
    res.json({ items: rows.slice(0, 10), more: rows.length > 10 });
  }),
);

router.put(
  '/:product',
  run(async (req, res) => {
    const { rating, comment } = req.body ?? {};
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      typeof comment !== 'string' ||
      !comment.trim() ||
      comment.trim().length > 1000 ||
      comment.includes('\0')
    )
      return res
        .status(400)
        .json({
          error: 'Choisis une note et écris entre 1 et 1 000 caractères.',
        });
    await pool.query(
      `INSERT INTO reviews(product_id,user_id,rating,comment) VALUES ($1,$2,$3,$4)
 ON CONFLICT (product_id,user_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,updated_at=now()`,
      [req.params.product, req.user.userId, rating, comment.trim()],
    );
    res.sendStatus(204);
  }),
);
router.delete(
  '/:product',
  run(async (req, res) => {
    await pool.query('DELETE FROM reviews WHERE product_id=$1 AND user_id=$2', [
      req.params.product,
      req.user.userId,
    ]);
    res.sendStatus(204);
  }),
);
router.use((err, req, res, next) => {
  if (err.code === '23503')
    return res.status(404).json({ error: 'Produit ou compte introuvable.' });
  console.error('Avis', err.code);
  res.status(500).json({ error: 'Avis indisponibles.' });
});
export default router;

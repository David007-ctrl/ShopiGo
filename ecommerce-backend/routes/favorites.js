import express from 'express';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  // Refuser un autre compte ouvert dans le même navigateur entre deux actions.
  if (req.get('X-Account-Id') !== String(req.user.userId))
    return res.status(409).json({ error: 'Compte modifié. Recharge la page.' });
  next();
});

async function list(req, res, next) {
  try {
    const { rows } = await pool.query(
      'SELECT product_id FROM favorites WHERE user_id=$1 ORDER BY created_at DESC',
      [req.user.userId],
    );
    res.json(rows.map((row) => row.product_id));
  } catch (err) {
    next(err);
  }
}
router.get('/', list);
router.param('id', (req, res, next, id) => {
  if (!/^[1-9][0-9]{0,9}$/.test(id) || Number(id) > 2147483647)
    return res.status(400).json({ error: 'Produit invalide.' });
  next();
});
router.put(
  '/:id',
  async (req, res, next) => {
    try {
      await pool.query(
        'INSERT INTO favorites(user_id,product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [req.user.userId, req.params.id],
      );
      next();
    } catch (err) {
      if (err.code === '23503')
        return res
          .status(404)
          .json({ error: 'Compte ou produit introuvable.' });
      next(err);
    }
  },
  list,
);
router.delete(
  '/:id',
  async (req, res, next) => {
    try {
      await pool.query(
        'DELETE FROM favorites WHERE user_id=$1 AND product_id=$2',
        [req.user.userId, req.params.id],
      );
      next();
    } catch (err) {
      next(err);
    }
  },
  list,
);
router.use((err, req, res, next) => {
  console.error('Favoris', err.code);
  res.status(500).json({ error: 'Favoris indisponibles.' });
});
export default router;

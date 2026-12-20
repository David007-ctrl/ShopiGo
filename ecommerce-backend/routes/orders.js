import express from 'express';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();

// GET /api/orders - Historique des commandes PAYÉES de l'utilisateur connecté
// Important : on filtre par req.user.userId (qui vient du token), pas par un id envoyé par le client.
// Sinon un utilisateur pourrait lire les commandes des autres.
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.id, o.status, o.total, o.created_at, o.shipping_address, o.shipping_cents, o.shipping_status, o.shipping_tracking,
              COALESCE(
                json_agg(
                  json_build_object('name', oi.name, 'price', oi.price, 'quantity', oi.quantity)
                  ORDER BY oi.id
                ) FILTER (WHERE oi.id IS NOT NULL),
                '[]'
              ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1 AND o.status = 'paid'
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.userId],
    );

    res.set('Cache-Control', 'no-store').json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;

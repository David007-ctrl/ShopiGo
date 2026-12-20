import express from 'express';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté ET admin.
// router.use() applique les deux middlewares à toutes les routes définies après.
router.use(authenticateToken, requireAdmin);

// GET /api/admin/orders - TOUTES les commandes payées de la boutique (avec le client)
router.get('/orders', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.id, o.status, o.total, o.created_at, o.shipping_address, o.shipping_cents, o.shipping_status, o.shipping_tracking,
              u.email AS customer_email, u.name AS customer_name,
              COALESCE(
                json_agg(
                  json_build_object('name', oi.name, 'price', oi.price, 'quantity', oi.quantity)
                  ORDER BY oi.id
                ) FILTER (WHERE oi.id IS NOT NULL),
                '[]'
              ) AS items
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'paid'
       GROUP BY o.id, u.email, u.name
       ORDER BY o.created_at DESC`,
    );

    res.set('Cache-Control', 'no-store').json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.patch('/orders/:id/shipping', async (req, res) => {
  const { status, previous, tracking = '' } = req.body || {};
  const transitions = {
    preparing: ['preparing', 'shipped'],
    shipped: ['shipped', 'delivered'],
    delivered: ['delivered'],
  };
  if (
    !/^\d+$/.test(req.params.id) ||
    !Object.hasOwn(transitions, previous) ||
    !transitions[previous].includes(status) ||
    typeof tracking !== 'string' ||
    tracking.length > 100
  )
    return res.status(400).json({ error: 'Suivi ou transition invalide' });
  try {
    const result = await pool.query(
      `UPDATE orders SET shipping_status=$1,shipping_tracking=$2 WHERE id=$3 AND status='paid' AND shipping_address IS NOT NULL AND shipping_status=$4 RETURNING id,shipping_status,shipping_tracking`,
      [status, tracking.trim() || null, req.params.id, previous],
    );
    if (!result.rows.length)
      return res
        .status(409)
        .json({
          error: 'Commande indisponible ou déjà modifiée. Rouvre le panneau.',
        });
    res.json(result.rows[0]);
  } catch {
    res.status(500).json({ error: 'Enregistrement impossible' });
  }
});
export default router;

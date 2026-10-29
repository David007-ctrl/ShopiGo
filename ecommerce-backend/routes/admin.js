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
      `SELECT o.id, o.status, o.total, o.created_at,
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
       ORDER BY o.created_at DESC`
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;

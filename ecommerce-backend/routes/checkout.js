import 'dotenv/config'; // charge le .env avant de lire STRIPE_SECRET_KEY
import express from 'express';
import Stripe from 'stripe';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();

if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_SECRET_KEY.startsWith('sk_')) {
  console.error('❌ STRIPE_SECRET_KEY manquante ou invalide dans ton fichier .env (elle doit commencer par sk_test_)');
  process.exit(1);
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const TAXES_ENABLED = process.env.TAXES_ENABLED === 'true';
const TPS_RATE = 0.05;
const TVQ_RATE = 0.09975;

// POST /api/checkout/create-session
// Le frontend peut aussi indiquer expectedCents pour vérifier le prix de chaque ligne. Format minimal { items: [{ id, quantity }] }.
// Les PRIX sont relus dans la base de données : on ne fait jamais confiance au prix envoyé par le navigateur.
router.post('/create-session', authenticateToken, async (req, res) => {
  try {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Ton panier est vide' });
    }

    // Valider chaque ligne (id entier, quantité entre 1 et 99)
    for (const item of items) {
      if (!Number.isInteger(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
        return res.status(400).json({ error: 'Panier invalide' });
      }
    }

    // Aller chercher les vrais produits dans la DB
    const ids = items.map((i) => i.id);
    const result = await pool.query('SELECT id, name, price, stock FROM products WHERE id = ANY($1)', [ids]);
    const productsById = new Map(result.rows.map((p) => [p.id, p]));

    const lineItems = [];
    const orderLines = [];
    let total = 0;

    for (const item of items) {
      const product = productsById.get(item.id);

      if (!product) {
        return res.status(400).json({ error: 'Un produit de ton panier n\'existe plus' });
      }
      if (product.stock < item.quantity) {
        return res.status(400).json({ error: `Stock insuffisant pour "${product.name}"` });
      }

      const unitPrice = Number(product.price);
      // Un changement de prix nécessite une nouvelle validation par le client.
      if (item.expectedCents !== undefined && item.expectedCents !== Math.round(unitPrice*100)) {
        return res.status(409).json({error:'Le prix a changé. Vérifie le nouveau total avant de continuer.'});
      }
      total += unitPrice * item.quantity;

      lineItems.push({
        quantity: item.quantity,
        price_data: {
          currency: 'cad',
          product_data: { name: product.name },
          unit_amount: Math.round(unitPrice * 100), // Stripe travaille en cents
        },
      });

      orderLines.push({ productId: product.id, name: product.name, price: unitPrice, quantity: item.quantity });
    }

        // Taxes (TPS + TVQ), calculées sur le sous-total avant taxes
    let orderTotal = total;
    if (TAXES_ENABLED) {
      const subtotalCents = Math.round(total * 100);
      const tpsCents = Math.round(subtotalCents * TPS_RATE);
      const tvqCents = Math.round(subtotalCents * TVQ_RATE);

      lineItems.push(
        {
          quantity: 1,
          price_data: {
            currency: 'cad',
            product_data: { name: 'TPS (5 %)' },
            unit_amount: tpsCents,
          },
        },
        {
          quantity: 1,
          price_data: {
            currency: 'cad',
            product_data: { name: 'TVQ (9,975 %)' },
            unit_amount: tvqCents,
          },
        }
      );

      orderTotal = (subtotalCents + tpsCents + tvqCents) / 100;
    }

    // Créer la session de paiement chez Stripe (page de paiement hébergée par Stripe)
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      client_reference_id: String(req.user.userId),
      success_url: `${FRONTEND_URL}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_URL}/?checkout=cancel`,
    });

    // Enregistrer la commande en statut "pending" (elle passera à "paid" une fois le paiement confirmé)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const orderResult = await client.query(
        `INSERT INTO orders (user_id, stripe_session_id, status, total)
         VALUES ($1, $2, 'pending', $3) RETURNING id`,
                [req.user.userId, session.id, orderTotal.toFixed(2)]
      );
      const orderId = orderResult.rows[0].id;

      for (const line of orderLines) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, line.productId, line.name, line.price, line.quantity]
        );
      }

      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK');
      throw dbErr;
    } finally {
      client.release();
    }

    // Le frontend redirige l'utilisateur vers cette URL (page de paiement Stripe)
    res.json({ url: session.url });
  } catch (err) {
    console.error('Erreur create-session:', err.message);
    res.status(500).json({ error: 'Impossible de démarrer le paiement' });
  }
});

// GET /api/checkout/confirm?session_id=...
// Appelé par le frontend quand l'utilisateur revient de Stripe.
// On demande directement à Stripe si le paiement est réussi (on ne croit pas l'URL aveuglément).
router.get('/confirm', authenticateToken, async (req, res) => {
  try {
    const { session_id: sessionId } = req.query;

    if (!sessionId) {
      return res.status(400).json({ error: 'session_id manquant' });
    }

    // La commande doit appartenir à l'utilisateur connecté
    const orderResult = await pool.query(
      'SELECT * FROM orders WHERE stripe_session_id = $1 AND user_id = $2',
      [sessionId, req.user.userId]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }

    const order = orderResult.rows[0];

    // Déjà confirmée (ex: l'utilisateur rafraîchit la page) : on ne refait rien
    if (order.status === 'paid') {
      return res.json({ status: 'paid', orderId: order.id });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return res.json({ status: 'unpaid', orderId: order.id });
    }

    // Paiement confirmé : marquer la commande payée + diminuer le stock (dans une transaction)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // "AND status = 'pending'" évite de diminuer le stock deux fois
      const updated = await client.query(
        "UPDATE orders SET status = 'paid' WHERE id = $1 AND status = 'pending' RETURNING id",
        [order.id]
      );

      if (updated.rows.length > 0) {
        await client.query(
          `UPDATE products p
           SET stock = GREATEST(p.stock - oi.quantity, 0)
           FROM order_items oi
           WHERE oi.order_id = $1 AND oi.product_id = p.id`,
          [order.id]
        );
      }

      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK');
      throw dbErr;
    } finally {
      client.release();
    }

    res.json({ status: 'paid', orderId: order.id });
  } catch (err) {
    console.error('Erreur confirm:', err.message);
    res.status(500).json({ error: 'Impossible de confirmer le paiement' });
  }
});

export default router;

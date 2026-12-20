import 'dotenv/config'; // charge le .env avant de lire STRIPE_SECRET_KEY
import express from 'express';
import Stripe from 'stripe';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();

if (
  !process.env.STRIPE_SECRET_KEY ||
  !process.env.STRIPE_SECRET_KEY.startsWith('sk_')
) {
  console.error(
    '❌ STRIPE_SECRET_KEY manquante ou invalide dans ton fichier .env (elle doit commencer par sk_test_)',
  );
  process.exit(1);
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')[0]
  .trim()
  .replace(/\/$/, '');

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
      if (
        !item ||
        !Number.isInteger(item.id) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        return res.status(400).json({ error: 'Panier invalide' });
      }
    }

    // Aller chercher les vrais produits dans la DB
    const ids = items.map((i) => i.id);
    if (new Set(ids).size !== ids.length)
      return res.status(400).json({ error: 'Lignes en double' });
    const result = await pool.query(
      'SELECT id, name, price, stock FROM products WHERE id = ANY($1)',
      [ids],
    );
    const productsById = new Map(result.rows.map((p) => [p.id, p]));

    const lineItems = [];
    const orderLines = [];
    let subtotalCents = 0;

    for (const item of items) {
      const product = productsById.get(item.id);

      if (!product) {
        return res
          .status(400)
          .json({ error: "Un produit de ton panier n'existe plus" });
      }
      if (product.stock < item.quantity) {
        return res
          .status(400)
          .json({ error: `Stock insuffisant pour "${product.name}"` });
      }

      const unitPrice = Number(product.price);
      // Un changement de prix nécessite une nouvelle validation par le client.
      if (
        item.expectedCents !== undefined &&
        item.expectedCents !== Math.round(unitPrice * 100)
      ) {
        return res
          .status(409)
          .json({
            error:
              'Le prix a changé. Vérifie le nouveau total avant de continuer.',
          });
      }
      subtotalCents += Math.round(unitPrice * 100) * item.quantity;

      lineItems.push({
        quantity: item.quantity,
        price_data: {
          currency: 'cad',
          product_data: { name: product.name },
          unit_amount: Math.round(unitPrice * 100), // Stripe travaille en cents
        },
      });

      orderLines.push({
        productId: product.id,
        name: product.name,
        price: unitPrice,
        quantity: item.quantity,
      });
    }

    // Taxes (TPS + TVQ), calculées sur le sous-total avant taxes
    const shippingCents = subtotalCents >= 7500 ? 0 : 999;
    let totalCents = subtotalCents + shippingCents;
    if (TAXES_ENABLED) {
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
        },
      );

      totalCents += tpsCents + tvqCents;
    }

    if (req.body.expectedTotalCents !== totalCents) {
      return res
        .status(409)
        .json({
          error:
            'Vérifie le total et les frais de livraison. Actualise la page avant de réessayer.',
        });
    }
    // Créer la session de paiement chez Stripe (page de paiement hébergée par Stripe)
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      metadata: { shopigo_shipping: 'ca_v1' },
      shipping_address_collection: { allowed_countries: ['CA'] },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: shippingCents, currency: 'cad' },
            display_name: shippingCents
              ? 'Livraison au Canada'
              : 'Livraison gratuite au Canada',
          },
        },
      ],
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
        `INSERT INTO orders (user_id, stripe_session_id, status, total, shipping_cents)
         VALUES ($1, $2, 'pending', $3,$4) RETURNING id`,
        [
          req.user.userId,
          session.id,
          (totalCents / 100).toFixed(2),
          shippingCents,
        ],
      );
      const orderId = orderResult.rows[0].id;

      for (const line of orderLines) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, line.productId, line.name, line.price, line.quantity],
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

// Le retour client et le webhook signé utilisent la même transaction.
async function confirmOrder(order) {
  if (order.status === 'paid') return { status: 'paid', orderId: order.id };
  const session = await stripe.checkout.sessions.retrieve(
    order.stripe_session_id,
  );
  if (
    session.payment_status !== 'paid' &&
    !(
      session.payment_status === 'no_payment_required' &&
      Number(order.total) === 0
    )
  )
    return { status: 'unpaid', orderId: order.id };
  if (
    session.currency !== 'cad' ||
    session.amount_total !== Math.round(Number(order.total) * 100) ||
    session.client_reference_id !== String(order.user_id)
  )
    throw new Error('Montant ou client incohérent');
  let address = null;
  if (order.shipping_cents != null) {
    const info =
      session.collected_information?.shipping_details ??
      session.shipping_details;
    const a = info?.address;
    if (
      a?.country !== 'CA' ||
      !a.line1 ||
      !a.city ||
      !a.postal_code ||
      !a.state ||
      !info.name
    )
      throw new Error('Adresse canadienne à vérifier');
    address = {
      name: info.name,
      line1: a.line1,
      line2: a.line2 || '',
      city: a.city,
      state: a.state,
      postal_code: a.postal_code,
      country: 'CA',
    };
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE orders SET status='paid', shipping_address=$2::jsonb,
      shipping_status=CASE WHEN shipping_cents IS NOT NULL THEN 'preparing' ELSE NULL END
      WHERE id=$1 AND status='pending' RETURNING id`,
      [order.id, address ? JSON.stringify(address) : null],
    );
    if (result.rows.length) {
      await client.query(
        `UPDATE products p SET stock=GREATEST(p.stock-oi.quantity,0)
       FROM order_items oi WHERE oi.order_id=$1 AND oi.product_id=p.id`,
        [order.id],
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  return { status: 'paid', orderId: order.id };
}
router.get('/confirm', authenticateToken, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (typeof req.query.session_id !== 'string')
    return res.status(400).json({ error: 'Session manquante' });
  try {
    const result = await pool.query(
      'SELECT * FROM orders WHERE stripe_session_id=$1 AND user_id=$2',
      [req.query.session_id, req.user.userId],
    );
    if (!result.rows[0])
      return res.status(404).json({ error: 'Commande introuvable' });
    res.json(await confirmOrder(result.rows[0]));
  } catch {
    res
      .status(500)
      .json({
        error:
          'Confirmation en attente. Vérifie tes commandes avant de réessayer.',
      });
  }
});

export async function stripeWebhook(req, res) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) return res.sendStatus(503);
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return res.sendStatus(400);
  }
  if (
    ![
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded',
    ].includes(event.type)
  )
    return res.sendStatus(200);
  const session = event.data.object;
  if (session.metadata?.shopigo_shipping !== 'ca_v1')
    return res.sendStatus(200);
  try {
    const result = await pool.query(
      'SELECT * FROM orders WHERE stripe_session_id=$1',
      [session.id],
    );
    if (!result.rows[0]) return res.sendStatus(503);
    await confirmOrder(result.rows[0]);
    res.sendStatus(200);
  } catch {
    res.sendStatus(500);
  }
}
export default router;

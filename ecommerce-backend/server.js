import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import productsRouter from './routes/products.js';
import authRouter from './routes/auth.js';
import favoritesRouter from './routes/favorites.js';
import reviewsRouter from './routes/reviews.js';
import checkoutRouter, { stripeWebhook } from './routes/checkout.js';
import ordersRouter from './routes/orders.js';
import adminRouter from './routes/admin.js';
import uploadsRouter, { UPLOAD_DIR } from './routes/uploads.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
// N'autorise que ton site (adresse(s) séparée(s) par des virgules dans FRONTEND_URL)
const allowedOrigins = (
  process.env.FRONTEND_URL || 'http://localhost:5173'
).split(',');
app.use(cors({ origin: allowedOrigins }));
app.post(
  '/api/checkout/webhook',
  express.raw({ type: 'application/json' }),
  stripeWebhook,
);
app.use(express.json()); // Parse le JSON envoyé dans le body des requêtes

// Route de test pour vérifier que le serveur tourne
app.get('/', (req, res) => {
  res.json({ message: 'API e-commerce en ligne 🚀' });
});

// Routes des produits (publiques - pas besoin d'être connecté)
app.use('/api/products', productsRouter);

// Routes d'authentification (register/login publiques, /me protégée)
app.use('/api/auth', authRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/api/reviews', reviewsRouter);

// Paiement Stripe (protégé : il faut être connecté)
app.use('/api/checkout', checkoutRouter);

// Historique des commandes (protégé : chaque route utilise authenticateToken)
app.use('/api/orders', ordersRouter);

// Administration (protégé : connecté ET admin)
app.use('/api/admin', adminRouter);

// Envoi d'images (protégé : connecté ET admin)
app.use('/api/uploads', uploadsRouter);

// Les images envoyées sont publiques : n'importe qui peut les voir sur http://localhost:3000/uploads/xxx.jpg
// "nosniff" empêche le navigateur de deviner un autre type que celui annoncé (sécurité)
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }),
);

app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`);
});

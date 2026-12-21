import { createGuard } from '../middleware/authGuard.js';
import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const SALT_ROUNDS = 10; // Plus c'est haut, plus c'est sécuritaire mais lent (10 est un bon standard)

// POST /api/auth/register - Créer un compte
router.post('/register', createGuard(true), async (req, res) => {
  try {
    const { email, password, name } = req.body;

    // Vérifier si l'email existe déjà
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [
      email,
    ]);
    if (existing.rows.length > 0) {
      return res
        .status(409)
        .json({ error: 'Un compte existe déjà avec cet email' });
    }

    // JAMAIS stocker le mot de passe en clair — on le hache avec bcrypt
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await pool.query(
      `INSERT INTO users (email, password_hash, name) 
       VALUES ($1, $2, $3) RETURNING id, email, name, role, created_at`,
      [email, passwordHash, name],
    );

    const user = result.rows[0];

    // On génère un token JWT tout de suite pour connecter l'utilisateur automatiquement après inscription
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }, // Le token expire après 7 jours
    );

    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === '23505')
      return res
        .status(409)
        .json({ error: 'Un compte existe déjà avec cet email' });
    console.error('Erreur authentification', err.code || err.name);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/auth/login - Se connecter
router.post('/login', createGuard(false), async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe requis' });
    }

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [
      email,
    ]);

    if (result.rows.length === 0) {
      // Message volontairement vague — ne pas dire "email inexistant" (facilite les attaques)
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }

    const user = result.rows[0];

    // Compare le mot de passe fourni avec le hash stocké
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' },
    );

    // On ne renvoie jamais le password_hash au frontend
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      token,
    });
  } catch (err) {
    console.error('Erreur authentification', err.code || err.name);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/auth/me - Récupérer les infos de l'utilisateur connecté (route protégée)
router.get('/me', authenticateToken, async (req, res) => {
  try {
    // req.user est ajouté par le middleware authenticateToken (voir middleware/auth.js)
    const result = await pool.query(
      'SELECT id, email, name, role, created_at FROM users WHERE id = $1',
      [req.user.userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur non trouvé' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur authentification', err.code || err.name);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;

import pool from '../db.js';

// À utiliser APRÈS authenticateToken : cette fonction suppose que req.user existe déjà.
// Exemple : router.post('/', authenticateToken, requireAdmin, handler)
//
// On relit le rôle dans la base de données (et pas dans le token JWT) pour que
// retirer les droits à quelqu'un prenne effet immédiatement, même s'il a encore un token valide.
async function requireAdmin(req, res, next) {
  try {
    const result = await pool.query('SELECT role FROM users WHERE id = $1', [req.user.userId]);

    if (result.rows.length === 0 || result.rows[0].role !== 'admin') {
      // 403 = "je sais qui tu es, mais tu n'as pas le droit" (différent de 401 = "je ne sais pas qui tu es")
      return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    }

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
}

export default requireAdmin;

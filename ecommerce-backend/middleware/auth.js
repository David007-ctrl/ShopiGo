import jwt from 'jsonwebtoken';

// Un "middleware" est une fonction qui s'exécute AVANT la route elle-même
// Elle peut bloquer la requête (si pas de token valide) ou la laisser continuer
function authenticateToken(req, res, next) {
  // Le token est envoyé dans le header "Authorization: Bearer <token>"
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Récupère juste le token, sans "Bearer "

  if (!token) {
    return res.status(401).json({ error: 'Aucun token fourni. Connexion requise.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Token invalide ou expiré. Reconnecte-toi.' });
    }

    // On attache les infos de l'utilisateur à la requête pour que les routes suivantes puissent l'utiliser
    req.user = decoded; // { userId, email }
    next(); // On laisse passer la requête vers la vraie route
  });
}

export default authenticateToken;

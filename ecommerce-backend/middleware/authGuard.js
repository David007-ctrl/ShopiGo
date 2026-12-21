// Limites en mémoire, propres à chaque processus. Aucun mot de passe conservé.
export function createGuard(register, now = Date.now) {
  const attempts = new Map();
  const delay = register ? 600000 : 60000;
  const limit = register ? 3 : 5;
  let nextSweep = 0;

  return function guard(req, res, next) {
    const { email, password, name } = req.body ?? {};
    const invalid = (error) => res.status(400).json({ error });
    if (
      typeof email !== 'string' ||
      !email.trim() ||
      email.length > 255 ||
      typeof password !== 'string' ||
      !password ||
      email.includes('\0')
    )
      return invalid('Courriel ou mot de passe invalide.');
    if (register) {
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 255 ||
        name.includes('\0')
      )
        return invalid('Indique un nom de 1 à 255 caractères.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
        return invalid('Vérifie ton adresse courriel.');
      if (
        [...password].length < 12 ||
        !password.trim() ||
        password.includes('\0') ||
        Buffer.byteLength(password) > 72
      )
        return invalid(
          'Utilise au moins 12 caractères et au maximum 72 octets pour ton mot de passe.',
        );
      req.body.name = name.trim();
      req.body.email = email.trim();
    }

    const key = email.trim().toLowerCase();
    const time = now();
    if (time >= nextSweep) {
      for (const [id, item] of attempts)
        if (item.until <= time) attempts.delete(id);
      nextSweep = time + 30000;
    }
    let item = attempts.get(key);
    if (!item || item.until <= time) {
      if (!item && attempts.size >= 10000)
        return res
          .status(429)
          .set('Retry-After', '30')
          .json({ error: 'Service occupé. Réessaie dans 30 secondes.' });
      item = { count: 0, until: time + delay };
      attempts.set(key, item);
    }
    if (item.count >= limit) {
      const wait = Math.ceil((item.until - time) / 1000);
      return res
        .status(429)
        .set('Retry-After', String(wait))
        .json({ error: 'Trop de tentatives. Réessaie dans ' + wait + ' s.' });
    }
    // Réserver une place avant le traitement asynchrone pour compter les requêtes simultanées.
    item.count++;
    res.once('finish', () => {
      if (!register && res.statusCode === 200 && attempts.get(key) === item)
        attempts.delete(key);
      else if (res.statusCode >= 500) item.count--;
    });
    next();
  };
}

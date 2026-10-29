import express from 'express';
import pool from '../db.js';
import authenticateToken from '../middleware/auth.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// Vérifie et nettoie les données d'un produit. Retourne { error } ou { data }.
function validateProduct(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const imageUrl = typeof body.image_url === 'string' ? body.image_url.trim() : '';
  const price = Number(body.price);
  const stock = body.stock === undefined || body.stock === '' ? 0 : Number(body.stock);

  // L'image doit être soit vide, soit une adresse http(s), soit une image envoyée sur notre serveur (/uploads/...)
  if (imageUrl && !/^(https?:\/\/|\/uploads\/|\/images\/)/i.test(imageUrl)) {
    return { error: "L'adresse de l'image doit commencer par http://, https:// ou /uploads/" };
  }
  if (imageUrl.length > 2000) return { error: "L'adresse de l'image est trop longue" };

  if (!name) return { error: 'Le nom est obligatoire' };
  if (name.length > 255) return { error: 'Le nom est trop long (255 caractères maximum)' };
  if (body.price === undefined || body.price === '' || !Number.isFinite(price) || price < 0) {
    return { error: 'Le prix doit être un nombre positif' };
  }
  if (price > 99999999.99) return { error: 'Le prix est trop élevé' };
  if (!Number.isInteger(stock) || stock < 0) {
    return { error: 'Le stock doit être un nombre entier positif' };
  }

  return { data: { name, description, imageUrl, price: price.toFixed(2), stock } };
}

// GET /api/products - Récupérer tous les produits
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/products/:id - Récupérer un seul produit
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit non trouvé' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/products - Créer un nouveau produit (ADMIN seulement)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { error, data } = validateProduct(req.body);
    if (error) return res.status(400).json({ error });

    const result = await pool.query(
      `INSERT INTO products (name, description, price, image_url, stock) 
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.name, data.description, data.price, data.imageUrl, data.stock]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/products/:id - Modifier un produit existant (ADMIN seulement)
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { error, data } = validateProduct(req.body);
    if (error) return res.status(400).json({ error });

    const result = await pool.query(
      `UPDATE products 
       SET name = $1, description = $2, price = $3, image_url = $4, stock = $5
       WHERE id = $6 RETURNING *`,
      [data.name, data.description, data.price, data.imageUrl, data.stock, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit non trouvé' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /api/products/:id - Supprimer un produit (ADMIN seulement)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING *', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit non trouvé' });
    }

    res.json({ message: 'Produit supprimé', product: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;

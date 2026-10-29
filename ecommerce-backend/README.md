# E-commerce Backend

API REST simple (Express + PostgreSQL) pour gérer un catalogue de produits.
Projet d'apprentissage — étape 1 du développement d'un site de vente en ligne.

## Installation

### 1. Prérequis
- Node.js installé ([nodejs.org](https://nodejs.org))
- PostgreSQL installé et lancé ([postgresql.org](https://www.postgresql.org/download/))

### 2. Installer les dépendances
```bash
npm install
```

### 3. Configurer la base de données
Crée une base de données PostgreSQL :
```bash
psql -U postgres
CREATE DATABASE ecommerce_db;
\q
```

Puis lance le script pour créer la table produits :
```bash
psql -U postgres -d ecommerce_db -f schema.sql
```

### 4. Configurer les variables d'environnement
Copie `.env.example` en `.env` et remplis avec tes vraies informations (mot de passe PostgreSQL, etc.) :
```bash
cp .env.example .env
```

### 5. Lancer le serveur
```bash
npm run dev
```

Le serveur démarre sur `http://localhost:3000`

## Tester l'API

Avec Postman, Insomnia, ou simplement ton navigateur :

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/api/products` | Liste tous les produits |
| GET | `/api/products/:id` | Récupère un produit |
| POST | `/api/products` | Crée un produit |
| PUT | `/api/products/:id` | Modifie un produit |
| DELETE | `/api/products/:id` | Supprime un produit |

### Exemple POST (créer un produit)
Envoie ce JSON dans le body de ta requête :
```json
{
  "name": "Casque gaming",
  "description": "Son surround 7.1",
  "price": 79.99,
  "image_url": "",
  "stock": 30
}
```

## Structure du projet
```
ecommerce-backend/
├── server.js          # Point d'entrée, config Express
├── db.js               # Connexion PostgreSQL
├── schema.sql           # Script de création de la table
├── routes/
│   └── products.js      # Toutes les routes CRUD produits
├── .env.example          # Modèle des variables d'environnement
└── package.json
```

## Prochaines étapes
1. ✅ Backend CRUD produits (fait)
2. Frontend React pour afficher les produits
3. Panier d'achat
4. Authentification utilisateurs (JWT)
5. Paiement avec Stripe
6. Panel admin

## Administration (étape 6)

Les routes d'écriture des produits (`POST`, `PUT`, `DELETE /api/products`) et `GET /api/admin/orders`
sont réservées aux utilisateurs ayant le rôle `admin`. Un utilisateur normal reçoit une erreur 403.

Pour te donner le rôle admin, une seule fois, dans psql :

```sql
UPDATE users SET role = 'admin' WHERE email = 'ton-email@exemple.com';
```

Il n'existe volontairement AUCUNE route pour devenir admin depuis le site : c'est une décision manuelle en base de données.
Après la commande, rafraîchis le site (F5) pour que le bouton « Admin » apparaisse.

## Images des produits

L'admin peut envoyer une image (JPG, PNG, GIF, WEBP, 5 Mo max) depuis le panneau Admin.
Les fichiers sont enregistrés dans le dossier `uploads/` et servis sur `/uploads/...`.
Le type réel du fichier est vérifié côté serveur (pas seulement son extension).

Attention : sur un hébergeur comme Railway, le disque est effacé à chaque redéploiement.
Pour la mise en ligne, il faudra stocker les images sur un service externe (Cloudinary par exemple).

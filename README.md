# ShopiGo

[Boutique de démonstration](https://shopi-go-nu.vercel.app/) · [Catalogue JSON](https://shopigo-p71l.onrender.com/api/products) · [Installation locale](#installation-locale)

ShopiGo est une boutique d’accessoires électroniques développée en React, Node.js et PostgreSQL. Le projet couvre le parcours d’une commande, de la recherche d’un produit jusqu’au suivi de sa livraison au Canada.

> **Projet personnel en mode test.** Les paiements Stripe sont simulés. Aucune commande n’est expédiée. Pour essayer la boutique, utilisez des données fictives. Les avis publiés sont visibles par tous.

![Catalogue ShopiGo sur grand écran avec quatre produits de démonstration, filtres et carrousel](docs/images/catalogue.png)

## Essayer la boutique

1. Recherchez un accessoire, filtrez par budget et ouvrez sa fiche pour consulter les photos et les avis.
2. Ajoutez un article aux favoris. Sans connexion, la sélection reste dans le navigateur. Avec un compte, elle est enregistrée dans PostgreSQL et accessible depuis un autre appareil. Les deux listes sont distinctes.
3. Modifiez les quantités du panier. La livraison coûte **9,99 $ CA** et devient gratuite dès **75 $ CA** de marchandises.
4. Avec un compte, retrouvez vos commandes et publiez un avis par produit. Vous pouvez modifier ou supprimer votre avis.

Le catalogue en ligne peut différer des captures. Le premier chargement de l’API peut prendre un peu de temps après une période d’inactivité.

## Administration

Les administrateurs gèrent le catalogue, les images, les promotions et les stocks. Ils suivent les commandes de la préparation à la livraison. Le tableau de bord présente les montants payés, le panier moyen, les meilleures ventes et les produits dont le stock est inférieur ou égal à cinq unités.

<details>
<summary>Voir le tableau de bord avec des commandes de test</summary>

![Statistiques sur sept jours, ventes par produit et commandes à préparer](docs/images/administration.webp)

Les indicateurs incluent les paiements de test. Les ventes sont regroupées par date de création de la commande, à l’heure de Toronto.

</details>

## Architecture

| Composant | Technologies | Responsabilité |
| --- | --- | --- |
| Interface | React, Vite, CSS, Vercel | Catalogue adaptatif, panier, espace client et administration |
| API REST | Node.js, Express, Render | Authentification, contrôles de rôle et traitement des commandes |
| Données | PostgreSQL, Neon | Produits, comptes, favoris, avis, commandes et lignes de commande |
| Services | Stripe Checkout, Cloudinary | Paiements simulés et gestion des images |

### Comment éviter une double mise à jour du stock

Le retour de Stripe et le webhook peuvent tous les deux confirmer la même commande. L’API vérifie le montant, la devise et la référence du client. Dans une transaction PostgreSQL, elle fait passer la commande de `pending` à `paid` seulement si elle est encore en attente. Elle décrémente le stock uniquement si cette transition a eu lieu. Une deuxième confirmation de la même commande ne retire donc pas les articles une seconde fois.

### Comptes et accès

- Les mots de passe sont hachés avec bcrypt. L’API utilise des jetons JWT et relit le rôle dans la base pour les opérations administratives.
- Les favoris et les avis sont associés au compte authentifié. Une contrainte d’unicité limite les avis à un par compte et par produit.
- Les tentatives de connexion et d’inscription sont limitées par courriel. Les compteurs sont locaux à chaque processus et disparaissent au redémarrage.

## Installation locale

Environnement de développement utilisé pour le projet — Node.js 24, npm, PostgreSQL et PowerShell. Prévoir un environnement Stripe de test. Cloudinary est nécessaire pour téléverser de nouvelles images.

### 1. Récupérer le dépôt

```powershell
git clone https://github.com/David007-ctrl/ShopiGo.git
Set-Location ShopiGo
npm ci --prefix ecommerce-backend
npm ci --prefix ecommerce-frontend
```

### 2. Initialiser une base vide

Dans une base PostgreSQL de développement, exécuter les fichiers suivants dans l’ordre depuis l’éditeur SQL. Les chemins sont relatifs à `ecommerce-backend/`.

| Ordre | Fichier | Contenu |
| --- | --- | --- |
| 1 | `schema.sql` | Tables initiales et exemples de produits |
| 2 | `migrations/002_catalogue.sql` | Catégories, galeries et promotions |
| 3 | `migrations/003_livraison_ca.sql` | Livraison et suivi |
| 4 | `migrations/05-favorites.sql` | Favoris |
| 5 | `migrations/06-reviews.sql` | Notes et commentaires |

Sur une base existante, appliquer uniquement les migrations manquantes. Réexécuter `schema.sql` ajouterait à nouveau les produits de démonstration.

### 3. Configurer les variables locales

Créer `ecommerce-backend/.env` et remplacer les valeurs d’exemple. Conserver les secrets hors de Git.

```dotenv
PORT=3000
FRONTEND_URL=http://localhost:5173
DATABASE_URL=URL_POSTGRES_DE_DEVELOPPEMENT
JWT_SECRET=SECRET_ALEATOIRE_LOCAL
STRIPE_SECRET_KEY=sk_test_A_REMPLACER
STRIPE_WEBHOOK_SECRET=whsec_A_REMPLACER
TAXES_ENABLED=false
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Pour générer une valeur locale pour `JWT_SECRET`, exécuter cette commande puis copier le résultat dans le fichier du backend.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Créer `ecommerce-frontend/.env` avec les seules valeurs publiques utilisées par Vite.

```dotenv
VITE_API_URL=http://localhost:3000
VITE_TAXES_ENABLED=false
```

### 4. Démarrer les deux applications

Dans deux terminaux ouverts à la racine, lancer une commande par terminal.

```powershell
npm run dev --prefix ecommerce-backend
```

```powershell
npm run dev --prefix ecommerce-frontend
```

Ouvrir [la boutique locale](http://localhost:5173) et vérifier [la réponse de l’API](http://localhost:3000/api/products). Si Vite utilise un autre port, adapter `FRONTEND_URL` et redémarrer le backend.

### 5. Tester les notifications Stripe

Avec Stripe CLI connecté à l’environnement de test, lancer la commande suivante dans un troisième terminal.

```powershell
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to localhost:3000/api/checkout/webhook
```

Reporter le secret de signature affiché dans `STRIPE_WEBHOOK_SECRET` du backend local, redémarrer celui-ci et laisser le terminal Stripe ouvert. La destination hébergée sur Render utilise son propre secret de signature.

## Vérifications

Depuis la racine du dépôt, exécuter les tests du module de limitation des tentatives et compiler le frontend.

```powershell
node --test ecommerce-backend/tests/authGuard.test.js
npm run build --prefix ecommerce-frontend
```

Pour vérifier le parcours complet, ajouter un article aux favoris, actualiser la page, publier puis modifier un avis et passer une commande en mode test. Vérifier ensuite la commande dans l’historique et le changement de stock dans l’administration avec un compte autorisé.

## Périmètre de la démonstration

La boutique est conçue pour un portfolio. La livraison est limitée au Canada, les taxes sont désactivées dans la configuration locale proposée et les statistiques incluent les commandes fictives. Le catalogue et les avis sont partagés entre les visiteurs de la démo publique.

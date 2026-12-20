import { createContext, useContext, useState, useEffect } from 'react';

// Le Context, c'est une "boîte" partagée que n'importe quel composant peut lire/modifier
// sans avoir à passer les données manuellement de composant en composant (props drilling)
const CartContext = createContext();

const STORAGE_KEY = 'ecommerce_cart';

export function CartProvider({ children }) {
  // Au premier chargement, on essaie de récupérer le panier sauvegardé dans localStorage
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Chaque fois que "items" change, on sauvegarde automatiquement dans localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  function addToCart(product, amount = 1) {
    const limit = Math.min(99, Number(product.stock));
    if (!Number.isInteger(amount) || amount < 1 || !(limit > 0)) return;
    setItems((current) => {
      const existing = current.find((item) => item.id === product.id);

      if (existing) {
        // Si le produit est déjà dans le panier, on augmente juste la quantité
        return current.map((item) =>
          item.id === product.id
            ? { ...product, quantity: Math.min(limit, item.quantity + amount) }
            : item,
        );
      }

      // Sinon on l'ajoute avec quantité 1
      return [...current, { ...product, quantity: Math.min(limit, amount) }];
    });
  }

  function removeFromCart(productId) {
    setItems((current) => current.filter((item) => item.id !== productId));
  }

  function updateQuantity(productId, quantity) {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }

    setItems((current) =>
      current.map((item) =>
        item.id === productId ? { ...item, quantity } : item,
      ),
    );
  }

  function clearCart() {
    setItems([]);
  }

  // Valeurs dérivées, calculées à chaque rendu (pas besoin de les stocker séparément)
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = items.reduce(
    (sum, item) => sum + Number(item.price) * item.quantity,
    0,
  );

  const value = {
    items,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    totalItems,
    totalPrice,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Hook personnalisé pour utiliser le panier facilement dans n'importe quel composant
export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error(
      "useCart doit être utilisé à l'intérieur d'un CartProvider",
    );
  }
  return context;
}

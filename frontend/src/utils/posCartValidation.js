import { getProductInventory } from "../api/inventory.api";

export const fetchCartInventory = async (items) =>
  Promise.all(
    items.map(async (item) => {
      try {
        const response = await getProductInventory(item.productId);
        return response.data;
      } catch (error) {
        if ((error.status ?? error.response?.status) === 404) return null;
        throw error;
      }
    })
  );

export const getCartValidationIssues = (items) =>
  items.filter(
    (item) =>
      !item.inventoryConsistent ||
      !item.isActive ||
      item.quantity > item.availableStock
  );

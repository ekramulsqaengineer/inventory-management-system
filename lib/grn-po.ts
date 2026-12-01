export interface PoItemLike {
  productId?: string | null;
  quantity?: number | string | null;
  receivedQuantity?: number | string | null;
  unitPrice?: number | string | null;
}

export interface GrnPoLine {
  productId: string;
  quantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  damagedQuantity: number;
  batchNumber: string;
  expiryDate: string;
  unitPrice: number;
}

/**
 * Maps PO detail items to GRN receivable lines using existing business rules:
 * remaining = max(0, ordered - previouslyReceived). Only items with remaining > 0 and productId are receivable.
 */
export function mapPoItemsToGrnLines(items: PoItemLike[] | null | undefined): GrnPoLine[] {
  const poItems = Array.isArray(items) ? items : [];
  return poItems
    .map((item) => {
      const orderedQty = Number(item?.quantity ?? 0);
      const previouslyReceived = Number(item?.receivedQuantity ?? 0);
      const remaining = Math.max(0, orderedQty - previouslyReceived);
      return {
        productId: String(item?.productId ?? ""),
        quantity: remaining,
        receivedQuantity: remaining,
        acceptedQuantity: remaining,
        damagedQuantity: 0,
        batchNumber: "",
        expiryDate: "",
        unitPrice: Number(item?.unitPrice ?? 0),
      };
    })
    .filter((item) => item.quantity > 0 && Boolean(item.productId));
}

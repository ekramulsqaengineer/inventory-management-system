"use client";

import {
  Box,
  Package,
  Truck,
  Users,
  Folder,
  Palette,
  Shield,
  TrendingUp,
  TrendingDown,
  Calendar,
  Search,
  Plus,
  Edit,
  Delete,
  FileText,
  Image,
  LogOut,
} from "lucide-react";

import { ProductFormSchema, ProductSearchSchema } from "@/lib/validations";
import AppShell from "@/components/layout/AppShell";
import { formatCurrency } from "@/lib/format";
import { useState, useEffect } from "react";
import { NextResponse } from "next/server";

interface ProductTableRow {
  id: string;
  name: string;
  sku: string;
  category: string;
  brand: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  isActive: boolean;
  actions?: React.ReactNode;
  description?: string | null;
  minimumStock?: number;
  maximumStock?: number | null;
  taxRate?: number;
  reorderPoint?: number;
  barcode?: string | null;
  qrCode?: string | null;
  trackBatch?: boolean;
  trackSerial?: boolean;
  trackExpiry?: boolean;
}

/** Blank product used to seed form state in "Add" mode so inputs stay controlled. */
const emptyProduct: ProductTableRow = {
  id: "",
  name: "",
  sku: "",
  category: "",
  brand: "",
  unit: "",
  purchasePrice: 0,
  sellingPrice: 0,
  stock: 0,
  isActive: true,
  description: null,
  minimumStock: 0,
  maximumStock: null,
  taxRate: 0,
  reorderPoint: 0,
  barcode: null,
  qrCode: null,
  trackBatch: false,
  trackSerial: false,
  trackExpiry: false,
};

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductTableRow[]>([]);
  const [search, setSearch] = useState({
    query: "",
    categoryId: "",
    brandId: "",
    unitId: "",
    minPrice: 0,
    maxPrice: 999999,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [currentProduct, setCurrentProduct] = useState<ProductTableRow | null>(null);

  /** Merge a field update into the product being edited/created (controlled form state). */
  const updateField = <K extends keyof ProductTableRow>(field: K, value: ProductTableRow[K]) =>
    setCurrentProduct((prev) => ({ ...(prev ?? emptyProduct), [field]: value }));

  // Fetch products
  useEffect(() => {
    fetchProducts();
  }, [search]);

  const fetchProducts = async () => {
    try {
      const response = await fetch(`/api/products?query=${search.query}`, {
        cache: "no-store",
      });
      const result = await response.json();
      setProducts(result.products || []);
    } catch (error) {
      console.error("Failed to fetch products", error);
    }
  };

  // Handle form submission
  const handleSubmit = async (data: any) => {
    try {
      if (editing && currentProduct) {
        await fetch(`/api/products/${currentProduct.id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        });
      } else {
        await fetch("/api/products", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        });
      }
      setModalOpen(false);
      setEditing(false);
      setCurrentProduct(null);
      fetchProducts();
    } catch (error) {
      console.error("Failed to save product", error);
    }
  };

  // Handle delete
  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to deactivate this product?")) {
      try {
        await fetch(`/api/products/${id}`, {
          method: "DELETE",
        });
        fetchProducts();
      } catch (error) {
        console.error("Failed to delete product", error);
      }
    }
  };

  return (
    <AppShell>
      <div className="bg-background">
        <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Product Management</h1>
          <button
            onClick={() => {
              setEditing(false);
              setCurrentProduct(null);
              setModalOpen(true);
            }}
            className="bg-primary text-white px-4 py-2 rounded hover:bg-primary-dark transition-colors"
          >
            <Plus className="mr-2 h-4 w-4" /> Add Product
          </button>
        </div>

        {/* Search and Filters */}
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm mb-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const target: any = e.currentTarget;
              setSearch({
                ...search,
                query: target.query.value || "",
              });
            }}
            className="grid grid-cols-1 md:grid-cols-6 gap-4"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Search by name, SKU, or barcode
              </label>
              <input
                type="text"
                name="query"
                value={search.query}
                onChange={(e) => setSearch({ ...search, query: e.target.value })}
                className="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Enter product name, SKU, or barcode..."
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Category
              </label>
              <select
                name="categoryId"
                value={search.categoryId}
                onChange={(e) => setSearch({ ...search, categoryId: e.target.value })}
                className="w-full px-3 py-2 border rounded"
              >
                <option value="">All Categories</option>
                <option value="cat-1">Electronics</option>
                <option value="cat-2">Clothing</option>
                <option value="cat-3">Food</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Brand
              </label>
              <select
                name="brandId"
                value={search.brandId}
                onChange={(e) => setSearch({ ...search, brandId: e.target.value })}
                className="w-full px-3 py-2 border rounded"
              >
                <option value="">All Brands</option>
                <option value="brand-1">Apple</option>
                <option value="brand-2">Samsung</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Min Price
              </label>
              <input
                type="number"
                name="minPrice"
                value={search.minPrice}
                onChange={(e) =>
                  setSearch({ ...search, minPrice: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 border rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Max Price
              </label>
              <input
                type="number"
                name="maxPrice"
                value={search.maxPrice}
                onChange={(e) =>
                  setSearch({ ...search, maxPrice: parseFloat(e.target.value) || 999999 })
                }
                className="w-full px-3 py-2 border rounded"
              />
            </div>
            <div className="col-span-2">
              <button
                type="submit"
                className="bg-primary text-white px-4 py-2 rounded hover:bg-primary-dark transition-colors w-full"
              >
                Apply Filters
              </button>
            </div>
          </form>
        </div>

        {/* Products Table */}
        <div className="bg-white rounded-xl overflow-hidden border border-gray-200 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Name</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">SKU</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Category</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Brand</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Unit</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Purchase Price</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Selling Price</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Stock</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Status</th>
                  <th className="text-left p-3 text-xs font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="p-3">{product.name}</td>
                    <td className="p-3 font-medium text-gray-900">{product.sku}</td>
                    <td className="p-3">{product.category || "-"}</td>
                    <td className="p-3">{product.brand || "-"}</td>
                    <td className="p-3">{product.unit || "-"}</td>
                    <td className="p-3">{formatCurrency(product.purchasePrice)}</td>
                    <td className="p-3">{formatCurrency(product.sellingPrice)}</td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-2">
                        <Box className="h-3 w-3 text-green-500" />
                        {product.stock}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center gap-2 px-2 py-1 rounded text-xs ${
                        product.isActive
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-200 text-gray-500"
                      }`}
                      >
                        {product.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <Edit
                          className="h-4 w-4 text-primary hover:text-primary-dark transition-colors"
                          onClick={() => {
                            setEditing(true);
                            setCurrentProduct(product);
                            setModalOpen(true);
                          }}
                        />
                        <Delete
                          className="h-4 w-4 text-red-500 hover:text-red-600 transition-colors"
                          onClick={() => handleDelete(product.id)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
                {!products.length && (
                  <tr>
                    <td colSpan={10} className="p-6 text-center text-gray-500">
                      No products found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Product Modal */}
        <div
          id="product-modal"
          className={`fixed inset-0 bg-black/50 backdrop-blur-sm z-50 items-center justify-center ${
            modalOpen ? "flex" : "hidden"
          }`}
          aria-hidden={!modalOpen}
          onClick={e => (e.target as HTMLElement)?.classList.contains("fixed") && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-lg p-8 w-full max-w-2xl shadow-2xl transform transition-transform duration-300"
            onClick={e => e.stopPropagation()}
          >
            <h2 className="text-2xl font-bold text-gray-900 mb-6">
              {editing && currentProduct ? "Edit Product" : "Add Product"}
            </h2>
            
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target: any = e.target;
                const data = {
                  name: target.name.value,
                  description: target.description.value,
                  categoryId: target.categoryId.value || undefined,
                  brandId: target.brandId.value || undefined,
                  unitId: target.unitId.value,
                  purchasePrice: parseFloat(
                    target.purchasePrice.value
                  ),
                  sellingPrice: parseFloat(
                    target.sellingPrice.value
                  ),
                  minimumStock: parseInt(
                    target.minimumStock.value
                  ),
                  maximumStock: parseInt(
                    target.maximumStock.value
                  ) || null,
                  taxRate: parseFloat(
                    target.taxRate.value
                  ),
                  isActive: target.isActive.checked,
                  trackBatch: target.trackBatch.checked,
                  trackSerial: target.trackSerial.checked,
                  trackExpiry: target.trackExpiry.checked,
                  reorderPoint: parseInt(
                    target.reorderPoint.value
                  ),
                  sku: target.sku.value,
                  barcode: target.barcode.value || null,
                  qrCode: target.qrCode.value || null,
                };
                handleSubmit(data);
              }}
            >
              <input
                type="hidden"
                name="id"
                value={currentProduct?.id || ""}
              />
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={currentProduct?.name || ""}
                    onChange={(e) => updateField("name", e.target.value)}
                    required
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    placeholder="Enter product name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    SKU
                  </label>
                  <input
                    type="text"
                    name="sku"
                    value={currentProduct?.sku || ""}
                    onChange={(e) => updateField("sku", e.target.value)}
                    required
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    placeholder="Enter SKU"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Category
                  </label>
                  <select
                    name="categoryId"
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="">Select Category</option>
                    <option value="cat-1">Electronics</option>
                    <option value="cat-2">Clothing</option>
                    <option value="cat-3">Food</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Brand
                  </label>
                  <select
                    name="brandId"
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <option value="">Select Brand</option>
                    <option value="brand-1">Apple</option>
                    <option value="brand-2">Samsung</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Unit
                </label>
                <select
                  name="unitId"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <option value="">Select Unit</option>
                  <option value="unit-1">PCS</option>
                  <option value="unit-2">KG</option>
                  <option value="unit-3">Gram</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Purchase Price
                </label>
                <input
                  type="number"
                  name="purchasePrice"
                  value={currentProduct?.purchasePrice || 0}
                  onChange={(e) => updateField("purchasePrice", parseFloat(e.target.value) || 0)}
                  step="0.01"
                  min="0"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Selling Price
                </label>
                <input
                  type="number"
                  name="sellingPrice"
                  value={currentProduct?.sellingPrice || 0}
                  onChange={(e) => updateField("sellingPrice", parseFloat(e.target.value) || 0)}
                  step="0.01"
                  min="0"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Minimum Stock
                </label>
                <input
                  type="number"
                  name="minimumStock"
                  value={currentProduct?.minimumStock || 0}
                  onChange={(e) => updateField("minimumStock", parseInt(e.target.value, 10) || 0)}
                  min="0"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Maximum Stock
                </label>
                <input
                  type="number"
                  name="maximumStock"
                  value={currentProduct?.maximumStock ?? ""}
                  onChange={(e) =>
                    updateField("maximumStock", e.target.value === "" ? null : parseInt(e.target.value, 10) || 0)
                  }
                  min="0"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  name="taxRate"
                  value={currentProduct?.taxRate || 0}
                  onChange={(e) => updateField("taxRate", parseFloat(e.target.value) || 0)}
                  step="0.01"
                  min="0"
                  max="100"
                  className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  placeholder="0.00"
                />
              </div>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Reorder Point
                  </label>
                  <input
                    type="number"
                    name="reorderPoint"
                    value={currentProduct?.reorderPoint || 0}
                    onChange={(e) => updateField("reorderPoint", parseInt(e.target.value, 10) || 0)}
                    min="0"
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Barcode
                  </label>
                  <input
                    type="text"
                    name="barcode"
                    value={currentProduct?.barcode || ""}
                    onChange={(e) => updateField("barcode", e.target.value)}
                    className="w-full px-3 py-2 border rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    placeholder="Enter barcode (optional)"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Track Batch
                  </label>
                  <input
                    type="checkbox"
                    name="trackBatch"
                    checked={currentProduct?.trackBatch || false}
                    onChange={(e) => updateField("trackBatch", e.target.checked)}
                    className="w-4 h-4 rounded border-gray-500 focus-visible:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Track Serial
                  </label>
                  <input
                    type="checkbox"
                    name="trackSerial"
                    checked={currentProduct?.trackSerial || false}
                    onChange={(e) => updateField("trackSerial", e.target.checked)}
                    className="w-4 h-4 rounded border-gray-500 focus-visible:ring-primary"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Track Expiry
                  </label>
                  <input
                    type="checkbox"
                    name="trackExpiry"
                    checked={currentProduct?.trackExpiry || false}
                    onChange={(e) => updateField("trackExpiry", e.target.checked)}
                    className="w-4 h-4 rounded border-gray-500 focus-visible:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Is Active
                  </label>
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={currentProduct?.isActive !== false}
                    onChange={(e) => updateField("isActive", e.target.checked)}
                    className="w-4 h-4 rounded border-gray-500 focus-visible:ring-primary"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 bg-gray-200 text-gray-700 px-4 py-2 rounded hover:bg-gray-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-primary text-white px-4 py-2 rounded hover:bg-primary-dark transition-colors"
                >
                  {editing && currentProduct ? "Update" : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
        </div>
      </div>
    </AppShell>
  );
}
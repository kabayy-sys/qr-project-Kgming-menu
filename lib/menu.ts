import {
  DEFAULT_CATEGORIES,
  INITIAL_PRODUCTS,
  MenuCategory,
  Product,
  WA_NUMBER,
} from '@/app/data';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

interface DbCategoryRow {
  id: string;
  name: string;
  order_index: number;
}

interface DbProductRow {
  id: string;
  category_id: string;
  name: string;
  price: number | string;
  sold_count: number;
  is_available: boolean;
  image_url: string | null;
  emoji: string | null;
  tint: string | null;
}

interface DbSettingsRow {
  id: number;
  is_kitchen_open: boolean;
  wa_number: string;
}

export interface StoreSettings {
  isKitchenOpen: boolean;
  waNumber: string;
}

export interface ProductInput {
  categoryId: string;
  name: string;
  price: number;
  isAvailable: boolean;
  imageUrl?: string | null;
  emoji?: string;
  tint?: string;
}

const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
const STORAGE_BUCKET = 'menu-images';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  isKitchenOpen: true,
  waNumber: WA_NUMBER,
};

function mapCategory(row: DbCategoryRow): MenuCategory {
  return {
    id: row.id,
    name: row.name,
    orderIndex: row.order_index ?? 0,
  };
}

function mapProduct(row: DbProductRow): Product {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    price: Number(row.price) || 0,
    soldCount: row.sold_count ?? 0,
    isAvailable: Boolean(row.is_available),
    imageUrl: row.image_url || '',
    emoji: row.emoji || '🍽️',
    tint: row.tint || '#E6E9F5',
  };
}

function extractStoragePath(imageUrl?: string | null): string | null {
  if (!imageUrl) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = imageUrl.slice(idx + marker.length).split('?')[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

export async function deleteMenuImageByUrl(imageUrl?: string | null): Promise<void> {
  if (!supabase) return;
  const storagePath = extractStoragePath(imageUrl);
  if (!storagePath) return;

  // Abaikan error hapus storage agar tidak menggagalkan operasi utama
  await supabase.storage
    .from(STORAGE_BUCKET)
    .remove([storagePath])
    .catch(() => {});
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return DEFAULT_STORE_SETTINGS;
  }

  const { data, error } = await supabase
    .from('menu_settings')
    .select('id, is_kitchen_open, wa_number')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_STORE_SETTINGS;
  }

  const row = data as DbSettingsRow;
  return {
    isKitchenOpen: Boolean(row.is_kitchen_open),
    waNumber: row.wa_number?.replace(/\D/g, '') || WA_NUMBER,
  };
}

export async function updateStoreSettings(
  next: Partial<StoreSettings>
): Promise<StoreSettings> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const payload: Record<string, unknown> = {
    id: 1,
    updated_at: new Date().toISOString(),
  };

  if (typeof next.isKitchenOpen === 'boolean') {
    payload.is_kitchen_open = next.isKitchenOpen;
  }
  if (typeof next.waNumber === 'string') {
    const cleanWa = next.waNumber.replace(/\D/g, '');
    if (cleanWa.length < 8) {
      throw new Error('Nomor WhatsApp tidak valid (gunakan awalan 62, mis. 62821xxxx).');
    }
    payload.wa_number = cleanWa;
  }

  const { data, error } = await supabase
    .from('menu_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('id, is_kitchen_open, wa_number')
    .single();

  if (error) throw new Error(error.message);
  const row = data as DbSettingsRow;
  return {
    isKitchenOpen: Boolean(row.is_kitchen_open),
    waNumber: row.wa_number?.replace(/\D/g, '') || WA_NUMBER,
  };
}

export async function fetchMenuData(): Promise<{
  categories: MenuCategory[];
  products: Product[];
  settings: StoreSettings;
  isDemo: boolean;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      categories: DEFAULT_CATEGORIES,
      products: INITIAL_PRODUCTS,
      settings: DEFAULT_STORE_SETTINGS,
      isDemo: true,
    };
  }

  const [catRes, prodRes, settings] = await Promise.all([
    supabase
      .from('menu_categories')
      .select('id, name, order_index')
      .order('order_index', { ascending: true }),
    supabase
      .from('menu_products')
      .select('id, category_id, name, price, sold_count, is_available, image_url, emoji, tint')
      .order('sold_count', { ascending: false }),
    fetchStoreSettings(),
  ]);

  if (catRes.error) throw new Error(catRes.error.message);
  if (prodRes.error) throw new Error(prodRes.error.message);

  const categories =
    catRes.data && catRes.data.length > 0
      ? (catRes.data as DbCategoryRow[]).map(mapCategory)
      : DEFAULT_CATEGORIES;

  const products = ((prodRes.data || []) as DbProductRow[]).map(mapProduct);

  return {
    categories,
    products,
    settings,
    isDemo: false,
  };
}

export async function createMenuProduct(input: ProductInput): Promise<Product> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const { data, error } = await supabase
    .from('menu_products')
    .insert({
      category_id: input.categoryId,
      name: input.name.trim(),
      price: input.price,
      is_available: input.isAvailable,
      image_url: input.imageUrl || null,
      emoji: input.emoji || '🍽️',
      tint: input.tint || '#E6E9F5',
    })
    .select('id, category_id, name, price, sold_count, is_available, image_url, emoji, tint')
    .single();

  if (error) throw new Error(error.message);
  return mapProduct(data as DbProductRow);
}

export async function updateMenuProduct(
  id: string,
  input: ProductInput,
  previousImageUrl?: string | null
): Promise<Product> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const { data, error } = await supabase
    .from('menu_products')
    .update({
      category_id: input.categoryId,
      name: input.name.trim(),
      price: input.price,
      is_available: input.isAvailable,
      image_url: input.imageUrl || null,
    })
    .eq('id', id)
    .select('id, category_id, name, price, sold_count, is_available, image_url, emoji, tint')
    .single();

  if (error) throw new Error(error.message);

  // Hapus foto lama di Storage jika diganti atau dihapus
  if (previousImageUrl && previousImageUrl !== (input.imageUrl || '')) {
    await deleteMenuImageByUrl(previousImageUrl);
  }

  return mapProduct(data as DbProductRow);
}

export async function toggleMenuProductAvailability(
  id: string,
  isAvailable: boolean
): Promise<Product> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const { data, error } = await supabase
    .from('menu_products')
    .update({ is_available: isAvailable })
    .eq('id', id)
    .select('id, category_id, name, price, sold_count, is_available, image_url, emoji, tint')
    .single();

  if (error) throw new Error(error.message);
  return mapProduct(data as DbProductRow);
}

export async function deleteMenuProduct(
  id: string,
  imageUrl?: string | null
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const { error } = await supabase.from('menu_products').delete().eq('id', id);
  if (error) throw new Error(error.message);

  // Bersihkan file foto dari Storage
  if (imageUrl) {
    await deleteMenuImageByUrl(imageUrl);
  }
}

export async function uploadMenuImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, WebP).');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Ukuran gambar maksimal 3 MB.');
  }

  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(`Gagal upload foto: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

-- =====================================================
-- K GAMING F&B ORDERING SYSTEM - SUPABASE SCHEMA MIGRATION
-- Jalankan script ini di SQL Editor Supabase project K Gaming Booking
-- =====================================================

-- 1. Tabel Kategori Menu (Makanan, Minuman, Snack)
CREATE TABLE IF NOT EXISTS menu_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Seed kategori default
INSERT INTO menu_categories (id, name, order_index) VALUES
    ('00000000-0000-0000-0000-000000000001', 'Makanan', 1),
    ('00000000-0000-0000-0000-000000000002', 'Minuman', 2),
    ('00000000-0000-0000-0000-000000000003', 'Snack', 3)
ON CONFLICT (id) DO NOTHING;

-- 2. Tabel Produk Menu F&B
CREATE TABLE IF NOT EXISTS menu_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    sold_count INTEGER NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    image_url TEXT,
    emoji TEXT DEFAULT '🍽️',
    tint TEXT DEFAULT '#E6E9F5',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Composite index untuk filter kategori + sorting popularitas
CREATE INDEX IF NOT EXISTS idx_menu_products_category_sold
    ON menu_products(category_id, sold_count DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_products ENABLE ROW LEVEL SECURITY;

-- Hapus policy lama jika ada (termasuk policy lama yang terbuka untuk publik)
DROP POLICY IF EXISTS "Public read categories" ON menu_categories;
DROP POLICY IF EXISTS "Public read products" ON menu_products;
DROP POLICY IF EXISTS "Admin all categories" ON menu_categories;
DROP POLICY IF EXISTS "Admin all products" ON menu_products;
DROP POLICY IF EXISTS "Authenticated insert categories" ON menu_categories;
DROP POLICY IF EXISTS "Authenticated update categories" ON menu_categories;
DROP POLICY IF EXISTS "Authenticated delete categories" ON menu_categories;
DROP POLICY IF EXISTS "Authenticated insert products" ON menu_products;
DROP POLICY IF EXISTS "Authenticated update products" ON menu_products;
DROP POLICY IF EXISTS "Authenticated delete products" ON menu_products;

-- Public read access (pelanggan bisa melihat daftar kategori & menu)
CREATE POLICY "Public read categories"
    ON menu_categories
    FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Public read products"
    ON menu_products
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Write access hanya untuk staff/admin yang sudah login (Supabase Auth)
CREATE POLICY "Authenticated insert categories"
    ON menu_categories
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Authenticated update categories"
    ON menu_categories
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Authenticated delete categories"
    ON menu_categories
    FOR DELETE
    TO authenticated
    USING (true);

CREATE POLICY "Authenticated insert products"
    ON menu_products
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Authenticated update products"
    ON menu_products
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Authenticated delete products"
    ON menu_products
    FOR DELETE
    TO authenticated
    USING (true);

-- =====================================================
-- 3. Supabase Storage Bucket untuk Foto Menu
-- =====================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('menu-images', 'menu-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read menu images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload menu images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update menu images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete menu images" ON storage.objects;

CREATE POLICY "Public read menu images"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'menu-images');

CREATE POLICY "Authenticated upload menu images"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'menu-images');

CREATE POLICY "Authenticated update menu images"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (bucket_id = 'menu-images')
    WITH CHECK (bucket_id = 'menu-images');

CREATE POLICY "Authenticated delete menu images"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (bucket_id = 'menu-images');

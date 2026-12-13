# K Gaming F&B Ordering System 🎮🍜

A lightweight, high-performance web-based F&B ordering system built specifically for **K Gaming** (PS Rental). Customers scan a table QR code to open a mobile-friendly menu web app, customize items with notes, and seamlessly checkout via WhatsApp. Staff manage live inventory, photos, and stock availability through an authenticated admin dashboard.

---

## ✨ Key Features

1. **Strict QR Code Table Routing**
   - Access restricted strictly to authorized table IDs (`REG-1` through `REG-5`, `VIP-1A`, `VIP-1B`, `VIP-2`). Opening the root URL without a valid `?table=` parameter is blocked.
2. **Live Supabase Menu & Real-Time Stock Sync**
   - Customer menu fetches live data from Supabase and automatically syncs when staff toggle item availability or edit products.
3. **Floating Cart & Special Requests**
   - Instant cart updates with free-text notes for custom customer requests, auto-closing when emptied.
4. **Instant WhatsApp Checkout**
   - Automatically compiles clean, structured order texts containing the exact table number, item list, and total pricing sent directly to the admin WhatsApp.
5. **Protected Admin Dashboard & PWA Shortcut**
   - Protected by Supabase Auth (Email/Password login), with full CRUD product management, Supabase Storage image uploads (`menu-images`), 1-click **Sold Out** toggle, and delete confirmation.

---

## 🛠️ Tech Stack

- **Framework:** Next.js 14 (App Router) / React
- **Styling:** Tailwind CSS
- **Database, Auth & Storage:** Supabase
- **Deployment:** Vercel

---

## 🚀 Quick Setup & Deployment

### 1. Database & Storage Migration
Run the contents of `supabase_schema.sql` inside your Supabase project's **SQL Editor** to provision `menu_categories`, `menu_products`, RLS policies, and the `menu-images` Storage bucket.

### 2. Create Admin Staff Account
In your Supabase Dashboard, go to **Authentication → Users → Add user** and create an email/password account for staff to log into `/admin/menu`.

### 3. Environment Variables
Copy `.env.example` to `.env.local` (or configure in Vercel):
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_WA_NUMBER=6282152425391
```

### 4. Generate Table QR Codes
Generate QR codes pointing to your deployed domain with the table parameter:
- `https://your-domain.vercel.app/?table=REG-1`
- `https://your-domain.vercel.app/?table=VIP-1A`

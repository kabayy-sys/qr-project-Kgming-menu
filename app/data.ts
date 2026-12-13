export const WA_NUMBER = process.env.NEXT_PUBLIC_WA_NUMBER || '6282152425391';

export const VALID_TABLES = [
  'REG-1',
  'REG-2',
  'REG-3',
  'REG-4',
  'REG-5',
  'VIP-1A',
  'VIP-1B',
  'VIP-2',
] as const;

export interface MenuCategory {
  id: string;
  name: string;
  orderIndex: number;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  soldCount: number;
  emoji: string;
  tint: string;
  isAvailable: boolean;
  imageUrl?: string | null;
}

export const CATEGORY_IDS = {
  MAKANAN: '00000000-0000-0000-0000-000000000001',
  MINUMAN: '00000000-0000-0000-0000-000000000002',
  SNACK: '00000000-0000-0000-0000-000000000003',
} as const;

export const DEFAULT_CATEGORIES: MenuCategory[] = [
  { id: CATEGORY_IDS.MAKANAN, name: 'Makanan', orderIndex: 1 },
  { id: CATEGORY_IDS.MINUMAN, name: 'Minuman', orderIndex: 2 },
  { id: CATEGORY_IDS.SNACK, name: 'Snack', orderIndex: 3 },
];

export const INITIAL_PRODUCTS: Product[] = [
  { id: 'p0', categoryId: CATEGORY_IDS.MAKANAN, name: 'Nasi Goreng Sosis', price: 18000, soldCount: 142, emoji: '🍳', tint: '#FFE9C7', isAvailable: true, imageUrl: '' },
  { id: 'p1', categoryId: CATEGORY_IDS.MAKANAN, name: 'Mie Goreng Telur', price: 16000, soldCount: 120, emoji: '🍜', tint: '#FFDDCF', isAvailable: true, imageUrl: '' },
  { id: 'p2', categoryId: CATEGORY_IDS.MAKANAN, name: 'Ayam Geprek', price: 20000, soldCount: 98, emoji: '🍗', tint: '#FFEFB8', isAvailable: true, imageUrl: '' },
  { id: 'p3', categoryId: CATEGORY_IDS.MAKANAN, name: 'Indomie Kuah Telur', price: 13000, soldCount: 87, emoji: '🍲', tint: '#FFD6D6', isAvailable: true, imageUrl: '' },
  { id: 'p4', categoryId: CATEGORY_IDS.MAKANAN, name: 'Nasi Ayam Teriyaki', price: 22000, soldCount: 40, emoji: '🍱', tint: '#DCE6FF', isAvailable: false, imageUrl: '' },
  { id: 'p5', categoryId: CATEGORY_IDS.MINUMAN, name: 'Es Teh Manis', price: 5000, soldCount: 210, emoji: '🧋', tint: '#FFE8D0', isAvailable: true, imageUrl: '' },
  { id: 'p6', categoryId: CATEGORY_IDS.MINUMAN, name: 'Kopi Susu Gula Aren', price: 14000, soldCount: 133, emoji: '☕', tint: '#EBDDCF', isAvailable: true, imageUrl: '' },
  { id: 'p7', categoryId: CATEGORY_IDS.MINUMAN, name: 'Es Jeruk', price: 8000, soldCount: 76, emoji: '🍊', tint: '#FFE0B5', isAvailable: true, imageUrl: '' },
  { id: 'p8', categoryId: CATEGORY_IDS.MINUMAN, name: 'Thai Tea', price: 12000, soldCount: 55, emoji: '🥤', tint: '#FFDAC4', isAvailable: true, imageUrl: '' },
  { id: 'p9', categoryId: CATEGORY_IDS.MINUMAN, name: 'Air Mineral', price: 4000, soldCount: 60, emoji: '💧', tint: '#D6EAFF', isAvailable: true, imageUrl: '' },
  { id: 'p10', categoryId: CATEGORY_IDS.SNACK, name: 'Kentang Goreng', price: 12000, soldCount: 160, emoji: '🍟', tint: '#FFF0B8', isAvailable: true, imageUrl: '' },
  { id: 'p11', categoryId: CATEGORY_IDS.SNACK, name: 'Sosis Bakar', price: 10000, soldCount: 90, emoji: '🌭', tint: '#FFD9CF', isAvailable: true, imageUrl: '' },
  { id: 'p12', categoryId: CATEGORY_IDS.SNACK, name: 'Tahu Crispy', price: 8000, soldCount: 70, emoji: '🧆', tint: '#F5E8C0', isAvailable: true, imageUrl: '' },
  { id: 'p13', categoryId: CATEGORY_IDS.SNACK, name: 'Pisang Coklat', price: 10000, soldCount: 45, emoji: '🍌', tint: '#FFEBA8', isAvailable: true, imageUrl: '' },
];

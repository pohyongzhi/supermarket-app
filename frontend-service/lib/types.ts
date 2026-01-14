export type InventoryItem = {
	itemId: string;
	itemName: string;
	price: number;
	quantity: number;
	imageUrl: string;
};

export type CartItem = {
	itemId: string;
	itemName: string;
	price: number;
	quantity: number;
	imageUrl: string;
};

export type AccountUser = {
  userId: string;
  username: string;
  address: string;
  email?: string;
};

export type OrderItem = {
  itemId: number;
  itemName: string;
  quantity: number;
  price: number;
};

export type Order = {
  orderId: string;
  userId: string;
  items: OrderItem[];
  totalAmount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
};



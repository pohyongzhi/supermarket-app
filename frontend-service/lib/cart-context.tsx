'use client';
import React, { createContext, useContext, useMemo } from 'react';
import type { CartItem } from './types';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCart, addItem, removeItem } from './api/cart';
import { useAuth } from './auth-context';

type CartContextValue = {
	cart: CartItem[];
	subtotal: number;
	add: (itemId: string, qty: number) => Promise<void>;
	update: (itemId: string, qty: number) => Promise<void>;
	remove: (itemId: string) => Promise<void>;
	isLoading: boolean;
	isError: boolean;
	errorMsg?: string;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
    const queryClient = useQueryClient();
    const { user } = useAuth();
    const userId = user?.userId || (typeof window !== 'undefined' ? (localStorage.getItem('userId') || 'demo-user') : 'demo-user');

	const { data, isLoading, isError, error } = useQuery({
		queryKey: ['cart', userId],
		queryFn: () => getCart(userId)
	});

	const addMutation = useMutation({
		mutationFn: ({ id, qty }: { id: string; qty: number }) => addItem(userId, id, qty),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart', userId] })
	});

	// Backend API does not have a dedicated update endpoint; emulate via add/remove
	const updateMutation = useMutation({
		mutationFn: async ({ id, qty }: { id: string; qty: number }) => {
			// Strategy: remove item then add with desired quantity if qty > 0
			try {
				await removeItem(userId, id);
			} catch (e) {
				// Ignore 404 when the item isn't in the cart
				const msg = (e as Error)?.message || '';
				if (!/404/.test(msg)) throw e;
			}
			if (qty > 0) {
				return await addItem(userId, id, qty);
			}
			return [] as unknown as CartItem[];
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart', userId] })
	});

	const removeMutation = useMutation({
		mutationFn: (id: string) => removeItem(userId, id),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart', userId] })
	});

	const cart = data ?? [];
	const subtotal = useMemo(() => cart.reduce((s, i) => s + i.price * i.quantity, 0), [cart]);

	const value: CartContextValue = {
		cart,
		subtotal,
		add: async (itemId, qty) => {
			await addMutation.mutateAsync({ id: itemId, qty });
		},
		update: async (itemId, qty) => {
			await updateMutation.mutateAsync({ id: itemId, qty });
		},
		remove: async (itemId) => {
			await removeMutation.mutateAsync(itemId);
		},
		isLoading,
		isError,
		errorMsg: (error as Error | undefined)?.message
	};

	return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
	const ctx = useContext(CartContext);
	if (!ctx) throw new Error('useCart must be used within CartProvider');
	return ctx;
}



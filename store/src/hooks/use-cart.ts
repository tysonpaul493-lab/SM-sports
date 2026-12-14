'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, extractStoreErrorMessage } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

export interface CartSummaryResponse {
  id?: string;
  items: Array<{
    id: string;
    variantId: string;
    quantity: number;
    lineTotalPaise: number;
    availableStock: number;
    variant: {
      id: string;
      sku: string;
      title: string;
      size: string | null;
      color: string | null;
      pricePaise: number;
      mrpPaise: number;
      imageUrl: string | null;
    };
    product: {
      id: string;
      name: string;
      slug: string;
      brand: { name: string };
    };
  }>;
  itemCount: number;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  freeShippingRemainingPaise: number;
  coupon: { code: string; title: string; type: string } | null;
}

export function useCart() {
  const queryClient = useQueryClient();
  const user = useCommerceStore((s) => s.user);
  const guestSessionId = useCommerceStore((s) => s.guestSessionId);
  const setCartOpen = useCommerceStore((s) => s.setCartOpen);

  const queryKey = ['cart', user?.id ?? guestSessionId];

  const cartQuery = useQuery<CartSummaryResponse>({
    queryKey,
    queryFn: async () => {
      const { data } = await api.get<CartSummaryResponse>('/cart');
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async (payload: { variantId: string; quantity?: number }) => {
      const { data } = await api.post<CartSummaryResponse>('/cart/items', payload);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setCartOpen(true);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: { itemId: string; quantity: number }) => {
      const { data } = await api.patch<CartSummaryResponse>(
        `/cart/items/${payload.itemId}`,
        { quantity: payload.quantity },
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { data } = await api.delete<CartSummaryResponse>(`/cart/items/${itemId}`);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
    },
  });

  const applyCouponMutation = useMutation({
    mutationFn: async (code: string) => {
      const { data } = await api.post<CartSummaryResponse>('/cart/coupon', { code });
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
    },
  });

  const removeCouponMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.delete<CartSummaryResponse>('/cart/coupon');
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
    },
  });

  const rawCartError =
    addMutation.error ?? updateMutation.error ?? removeMutation.error ?? removeCouponMutation.error;

  return {
    cart: cartQuery.data,
    isLoading: cartQuery.isLoading,
    addItem: addMutation.mutateAsync,
    isAdding: addMutation.isPending,
    updateItem: updateMutation.mutateAsync,
    removeItem: removeMutation.mutateAsync,
    applyCoupon: applyCouponMutation.mutateAsync,
    removeCoupon: removeCouponMutation.mutateAsync,
    couponError: applyCouponMutation.error
      ? extractStoreErrorMessage(applyCouponMutation.error, 'Could not apply promo code.')
      : null,
    cartError: rawCartError
      ? extractStoreErrorMessage(rawCartError, 'Could not update your shopping bag.')
      : null,
    refetch: cartQuery.refetch,
  };
}

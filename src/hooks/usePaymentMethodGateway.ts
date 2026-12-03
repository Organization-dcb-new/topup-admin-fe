import { api } from '@/api/axios'
import i18n from '@/i18n'
import { apiErrorMessage } from '@/hooks/useIntegrationLog'
import type { PaymentMethodGateways, PaymentMethodGatewaysPayload } from '@/types/payment-method-gateway'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'

const gatewaysKey = (methodId: string) => ['payment-method-gateways', methodId] as const

/** The gateways offering a method, their weights, and the share each takes now. */
export const useGetPaymentMethodGateways = (methodId: string | undefined) =>
  useQuery({
    queryKey: gatewaysKey(methodId ?? ''),
    queryFn: async (): Promise<PaymentMethodGateways> => {
      const res = await api.get(`/payment-methods/${methodId}/gateways`)
      return res.data.data
    },
    enabled: !!methodId,
  })

/** Saves a method's gateways and weights; the backend's reason is shown when it refuses them. */
export function useSetPaymentMethodGateways(methodId: string, onDone?: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: PaymentMethodGatewaysPayload): Promise<PaymentMethodGateways> => {
      const res = await api.put(`/payment-methods/${methodId}/gateways`, payload)
      return res.data.data
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(gatewaysKey(methodId), saved)
      toast.success(i18n.t('paymentMethodPage.gateways.saved'))
      onDone?.()
    },
    onError: (err) => toast.error(apiErrorMessage(err) ?? i18n.t('paymentMethodPage.gateways.saveError')),
  })
}

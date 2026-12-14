import { useCallback, useEffect, useState } from 'react';
import { billingService, type BillingStatus } from '@/services/billingService';

export function useBillingStatus() {
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setBilling(await billingService.status());
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível consultar sua assinatura.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { billing, error, loading, refresh };
}

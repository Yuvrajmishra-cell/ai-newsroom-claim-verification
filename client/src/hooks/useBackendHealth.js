import { useCallback, useEffect, useState } from 'react';
import { fetchBackendHealth } from '../services/healthService.js';

/**
 * Minimal hook to check backend API reachability during project initialization.
 */
export function useBackendHealth() {
  const [status, setStatus] = useState({
    loading: true,
    error: null,
    data: null,
  });

  const refresh = useCallback(async () => {
    setStatus((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const payload = await fetchBackendHealth();
      setStatus({
        loading: false,
        error: null,
        data: payload.data,
      });
    } catch (err) {
      setStatus({
        loading: false,
        error: err.response?.data?.error?.message || err.message || 'Unable to reach API server',
        data: null,
      });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...status, refresh };
}

import { useEffect, useState } from 'react';
import api from '../api/axiosClient.js';

export default function useProductSearch(params = {}) {
  const { q = '', category = '', status = '', page = 1, limit = 8 } = params;
  const [result, setResult] = useState({
    key: null,
    data: [],
    total: 0,
    error: null,
    loading: true,
  });
  const [requestNumber, setRequestNumber] = useState(0);
  const key = JSON.stringify([q, category, status, page, limit]);

  useEffect(() => {
    const controller = new AbortController();

    setResult({ key, data: [], total: 0, error: null, loading: true });

    async function load() {
      try {
        const res = await api.get('/products', {
          params: { q, category, status, page, limit },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setResult({
          key,
          data: res.data.data,
          total: res.data.total,
          error: null,
          loading: false,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setResult({
          key,
          data: [],
          total: 0,
          error: err.response?.data?.message || err.message,
          loading: false,
        });
      }
    }

    load();
    return () => controller.abort();
  }, [key, q, category, status, page, limit, requestNumber]);

  const matchesCurrentRequest = result.key === key;

  return {
    data: matchesCurrentRequest ? result.data : [],
    total: matchesCurrentRequest ? result.total : 0,
    loading: !matchesCurrentRequest || result.loading,
    error: matchesCurrentRequest ? result.error : null,
    reload: () => setRequestNumber((number) => number + 1),
  };
}

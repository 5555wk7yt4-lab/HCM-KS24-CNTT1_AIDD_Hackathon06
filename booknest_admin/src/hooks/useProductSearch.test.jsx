import { act, renderHook, waitFor } from '@testing-library/react';
import api from '../api/axiosClient.js';
import useProductSearch from './useProductSearch.js';

vi.mock('../api/axiosClient.js', () => ({
  default: { get: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useProductSearch', () => {
  it('aborts the previous request and ignores its late response', async () => {
    let resolveOldRequest;
    const oldRequest = new Promise((resolve) => {
      resolveOldRequest = resolve;
    });
    api.get
      .mockReturnValueOnce(oldRequest)
      .mockResolvedValueOnce({ data: { data: [{ id: 2 }], total: 1 } });

    const { result, rerender } = renderHook(
      ({ params }) => useProductSearch(params),
      { initialProps: { params: { q: 'tieu', category: '', status: '', page: 1 } } },
    );
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    const oldSignal = api.get.mock.calls[0][1].signal;

    rerender({ params: { q: 'kham', category: '', status: '', page: 1 } });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 2 }]));
    expect(oldSignal.aborted).toBe(true);

    await act(async () => {
      resolveOldRequest({ data: { data: [{ id: 1 }], total: 1 } });
      await oldRequest;
    });

    expect(result.current.data).toEqual([{ id: 2 }]);
  });

  it('exposes API errors and retries on request', async () => {
    api.get
      .mockRejectedValueOnce({ response: { data: { message: 'API không khả dụng' } } })
      .mockResolvedValueOnce({ data: { data: [{ id: 3 }], total: 1 } });

    const { result } = renderHook(() => useProductSearch({ page: 1 }));

    await waitFor(() => expect(result.current.error).toBe('API không khả dụng'));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toEqual([{ id: 3 }]));
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});

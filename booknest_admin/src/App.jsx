import { useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import api from './api/axiosClient.js';
import ProductForm from './components/ProductForm.jsx';
import ProductTable from './components/ProductTable.jsx';
import useProductSearch from './hooks/useProductSearch.js';
import { ToastContext } from './context/ToastContext.jsx';

function Toast({ message }) {
  useEffect(() => {
    const timer = window.setTimeout(message.onClose, 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  return (
    <div className="toast" data-testid="toast" role="status">
      {message.text}
    </div>
  );
}

function ProductsPage({ showToast }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const status = searchParams.get('status') || '';
  const requestedPage = Number(searchParams.get('page') || 1);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [searchInput, setSearchInput] = useState(q);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const { data, total, loading, error, reload } = useProductSearch({
    q,
    category,
    status,
    page,
    limit: 8,
  });

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQuery = searchInput.trim();
      if (nextQuery === q) return;
      const next = new URLSearchParams(searchParams);
      if (nextQuery) next.set('q', nextQuery);
      else next.delete('q');
      next.delete('page');
      setSearchParams(next);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [searchInput, q, searchParams, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCategories() {
      try {
        const response = await api.get('/categories', { signal: controller.signal });
        if (!controller.signal.aborted) {
          setCategories(response.data);
          setCategoryError('');
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setCategoryError(err.response?.data?.message || err.message);
        }
      }
    }
    loadCategories();
    return () => controller.abort();
  }, []);

  const pageCount = Math.max(1, Math.ceil(total / 8));

  useEffect(() => {
    if (loading) return;
    if (page > pageCount) {
      const next = new URLSearchParams(searchParams);
      if (pageCount === 1) next.delete('page');
      else next.set('page', String(pageCount));
      setSearchParams(next, { replace: true });
    } else if (searchParams.has('page') && page === 1) {
      const next = new URLSearchParams(searchParams);
      next.delete('page');
      setSearchParams(next, { replace: true });
    }
  }, [loading, page, pageCount, searchParams, setSearchParams]);

  function updateFilters(changes) {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    next.delete('page');
    setSearchParams(next);
  }

  function changePage(nextPage) {
    const next = new URLSearchParams(searchParams);
    if (nextPage === 1) next.delete('page');
    else next.set('page', String(nextPage));
    setSearchParams(next);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      setDeleteTarget(null);
      reload();
      showToast(`Đã xoá "${deleteTarget.name}"`);
    } catch (err) {
      setDeleteError(err.response?.data?.message || err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="page-content">
      <div className="page-heading">
        <h1>Sản phẩm</h1>
        <Link className="button button-primary" data-testid="add-button" to="/products/new">
          Thêm sản phẩm
        </Link>
      </div>

      <section className="filters" aria-label="Tìm kiếm và lọc sản phẩm">
        <label className="search-control">
          <span>Tìm kiếm</span>
          <input
            data-testid="search-input"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Tên sản phẩm hoặc SKU"
          />
        </label>
        <label>
          <span>Danh mục</span>
          <select
            data-testid="category-filter"
            value={category}
            onChange={(event) => updateFilters({ category: event.target.value })}
          >
            <option value="">Tất cả</option>
            {categories.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Trạng thái</span>
          <select
            data-testid="status-filter"
            value={status}
            onChange={(event) => updateFilters({ status: event.target.value })}
          >
            <option value="">Tất cả</option>
            <option value="active">Đang phát hành</option>
            <option value="inactive">Ngừng phát hành</option>
          </select>
        </label>
      </section>
      {categoryError && <p className="inline-error" role="alert">{categoryError}</p>}

      {loading ? (
        <p className="state-message" data-testid="loading">Đang tải sản phẩm...</p>
      ) : error ? (
        <div className="state-message error-panel" data-testid="error-message" role="alert">
          <p>{error}</p>
          <button className="button button-outline" data-testid="retry-button" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : total === 0 ? (
        <p className="state-message" data-testid="empty-state">Không có sản phẩm nào.</p>
      ) : (
        <>
          <ProductTable
            products={data}
            onEdit={(product) => navigate(`/products/${product.id}/edit`)}
            onDelete={(product) => {
              setDeleteError('');
              setDeleteTarget(product);
            }}
          />
          <nav className="pagination" data-testid="pagination" aria-label="Phân trang">
            <button
              className="button button-outline"
              data-testid="page-prev"
              disabled={page <= 1}
              onClick={() => changePage(page - 1)}
            >
              Trước
            </button>
            <span data-testid="page-current">{page} / {pageCount}</span>
            <button
              className="button button-outline"
              data-testid="page-next"
              disabled={page >= pageCount}
              onClick={() => changePage(page + 1)}
            >
              Sau
            </button>
          </nav>
        </>
      )}

      {deleteTarget && (
        <div className="dialog-backdrop">
          <section
            className="confirm-dialog"
            data-testid="confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <h2 id="confirm-title">Xoá sản phẩm?</h2>
            <p>Bạn có chắc muốn xoá “{deleteTarget.name}” không?</p>
            {deleteError && <p className="inline-error" role="alert">{deleteError}</p>}
            <div className="dialog-actions">
              <button
                className="button button-outline"
                data-testid="confirm-no"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Huỷ
              </button>
              <button
                className="button button-danger"
                data-testid="confirm-yes"
                disabled={deleting}
                onClick={confirmDelete}
              >
                {deleting ? 'Đang xoá...' : 'Xoá'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function ToastHost({ toast, setToast }) {
  if (!toast) return null;
  return <Toast message={{ text: toast.text, onClose: () => setToast(null) }} />;
}

export default function App() {
  const [toast, setToast] = useState(null);
  const showToast = (text) => setToast({ text, id: Date.now() });

  return (
    <ToastContext.Provider value={showToast}>
      <div className="app-shell">
        <header className="topbar">
          <Link to="/products">BookNest Admin</Link>
        </header>
        <Routes>
          <Route path="/" element={<Navigate to="/products" replace />} />
          <Route path="/products" element={<ProductsPage showToast={showToast} />} />
          <Route path="/products/new" element={<ProductForm />} />
          <Route path="/products/:id/edit" element={<ProductForm />} />
          <Route path="*" element={<Navigate to="/products" replace />} />
        </Routes>
        <ToastHost toast={toast} setToast={setToast} />
      </div>
    </ToastContext.Provider>
  );
}

import { useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/axiosClient.js';
import { ToastContext } from '../context/ToastContext.jsx';

const emptyProduct = {
  name: '',
  sku: '',
  category: '',
  price: '',
  stock: '',
  status: 'active',
};

function validateProduct(product) {
  const errors = {};
  const name = product.name.trim();

  if (name.length < 3 || name.length > 100) {
    errors.name = 'Tên sản phẩm phải có từ 3 đến 100 ký tự.';
  }
  if (!/^[A-Z]{2}-\d{5}$/.test(product.sku)) {
    errors.sku = 'SKU phải có dạng AB-12345 (2 chữ in hoa và 5 chữ số).';
  }
  if (!product.category) errors.category = 'Vui lòng chọn danh mục.';

  const price = Number(product.price);
  if (product.price === '' || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Giá phải là số lớn hơn 0.';
  }

  const stock = Number(product.stock);
  if (
    product.stock === '' ||
    !Number.isInteger(stock) ||
    stock < 0
  ) {
    errors.stock = 'Tồn kho phải là số nguyên không âm.';
  }

  return errors;
}

export default function ProductForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const showToast = useContext(ToastContext);
  const [product, setProduct] = useState(emptyProduct);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFormError('');
    setLoadError('');

    async function loadFormData() {
      try {
        const categoryResponse = await api.get('/categories', {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setCategories(categoryResponse.data);

        if (isEditing) {
          const productResponse = await api.get(`/products/${id}`, {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          const item = productResponse.data;
          setProduct({
            name: item.name,
            sku: item.sku,
            category: item.category,
            price: String(item.price),
            stock: String(item.stock),
            status: item.status,
          });
        } else {
          setProduct(emptyProduct);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(
            err.response?.status === 404
              ? 'Không tìm thấy sản phẩm.'
              : err.response?.data?.message || err.message,
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadFormData();
    return () => controller.abort();
  }, [id, isEditing, loadAttempt]);

  function updateField(event) {
    const { name, value } = event.target;
    setProduct((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
    setFormError('');
  }

  async function submitForm(event) {
    event.preventDefault();
    if (saving) return;

    const errors = validateProduct(product);
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    const payload = {
      ...product,
      name: product.name.trim(),
      price: Number(product.price),
      stock: Number(product.stock),
    };

    setSaving(true);
    try {
      if (isEditing) {
        await api.put(`/products/${id}`, payload);
        showToast('Đã cập nhật sản phẩm');
      } else {
        await api.post('/products', payload);
        showToast('Đã thêm sản phẩm');
      }
      navigate('/products');
    } catch (err) {
      const message = err.response?.data?.message || err.message;
      const field = err.response?.data?.field;
      if (field && Object.prototype.hasOwnProperty.call(emptyProduct, field)) {
        setFieldErrors((current) => ({ ...current, [field]: message }));
      } else if (err.response?.status === 404) {
        setFormError('Không tìm thấy sản phẩm.');
      } else {
        setFormError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-content form-page">
      <div className="page-heading">
        <h1>{isEditing ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}</h1>
      </div>

      {loading ? (
        <p className="state-message" data-testid="loading">Đang tải...</p>
      ) : (
        <>
          {(loadError || formError) && (
            <p className="inline-error form-error" role="alert">{loadError || formError}</p>
          )}
          {loadError && (
            <button
              className="button button-outline"
              data-testid="retry-button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Thử lại
            </button>
          )}
          {categories.length > 0 && !loadError && (
            <form
              className="product-form"
              data-testid="product-form"
              onSubmit={submitForm}
              noValidate
            >
              <Field
                label="Tên sản phẩm"
                name="name"
                value={product.name}
                error={fieldErrors.name}
                onChange={updateField}
              />
              <Field
                label="SKU"
                name="sku"
                value={product.sku}
                error={fieldErrors.sku}
                onChange={updateField}
                placeholder="AB-12345"
              />
              <label className="form-field">
                <span>Danh mục</span>
                <select
                  name="category"
                  value={product.category}
                  onChange={updateField}
                  aria-invalid={Boolean(fieldErrors.category)}
                  aria-describedby={fieldErrors.category ? 'field-error-category' : undefined}
                >
                  <option value="">Chọn danh mục</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                {fieldErrors.category && (
                  <span className="field-error" data-testid="field-error-category" id="field-error-category">
                    {fieldErrors.category}
                  </span>
                )}
              </label>
              <Field
                label="Giá"
                name="price"
                type="number"
                min="0"
                step="any"
                value={product.price}
                error={fieldErrors.price}
                onChange={updateField}
              />
              <Field
                label="Tồn kho"
                name="stock"
                type="number"
                min="0"
                step="1"
                value={product.stock}
                error={fieldErrors.stock}
                onChange={updateField}
              />
              <label className="form-field">
                <span>Trạng thái</span>
                <select name="status" value={product.status} onChange={updateField}>
                  <option value="active">Đang phát hành</option>
                  <option value="inactive">Ngừng phát hành</option>
                </select>
              </label>
              <div className="form-actions">
                <Link className="button button-outline" to="/products">Huỷ</Link>
                <button
                  className="button button-primary"
                  data-testid="submit-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </main>
  );
}

function Field({
  label,
  name,
  value,
  error,
  onChange,
  type = 'text',
  ...inputProps
}) {
  const errorId = `field-error-${name}`;
  return (
    <label className="form-field">
      <span>{label}</span>
      <input
        {...inputProps}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <span className="field-error" data-testid={errorId} id={errorId}>
          {error}
        </span>
      )}
    </label>
  );
}

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../api/axiosClient.js';
import { ToastContext } from '../context/ToastContext.jsx';
import ProductForm from '../components/ProductForm.jsx';

vi.mock('../api/axiosClient.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

const categories = [
  { id: 'novel', name: 'Văn học' },
  { id: 'comic', name: 'Truyện tranh' },
];

function renderNewProductForm() {
  const showToast = vi.fn();
  render(
    <MemoryRouter initialEntries={['/products/new']}>
      <ToastContext.Provider value={showToast}>
        <Routes>
          <Route path="/products/new" element={<ProductForm />} />
          <Route path="/products" element={<p>Danh sách sản phẩm</p>} />
        </Routes>
      </ToastContext.Provider>
    </MemoryRouter>,
  );
  return showToast;
}

describe('ProductForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: categories });
  });

  it('shows field validation errors without sending an invalid form', async () => {
    renderNewProductForm();
    await screen.findByTestId('product-form');
    fireEvent.click(screen.getByTestId('submit-button'));

    expect(await screen.findByTestId('field-error-name')).toBeInTheDocument();
    expect(screen.getByTestId('field-error-sku')).toBeInTheDocument();
    expect(screen.getByTestId('field-error-category')).toBeInTheDocument();
    expect(screen.getByTestId('field-error-price')).toBeInTheDocument();
    expect(screen.getByTestId('field-error-stock')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('sends only one POST while saving and reports success', async () => {
    let resolvePost;
    api.post.mockReturnValue(new Promise((resolve) => {
      resolvePost = resolve;
    }));
    const showToast = renderNewProductForm();
    await screen.findByTestId('product-form');
    fireEvent.change(screen.getByLabelText('Tên sản phẩm'), {
      target: { value: 'Sách kiểm thử' },
    });
    fireEvent.change(screen.getByLabelText('SKU'), {
      target: { value: 'AB-12345' },
    });
    fireEvent.change(screen.getByLabelText('Danh mục'), {
      target: { value: 'novel' },
    });
    fireEvent.change(screen.getByLabelText('Giá'), {
      target: { value: '50000' },
    });
    fireEvent.change(screen.getByLabelText('Tồn kho'), {
      target: { value: '2' },
    });

    fireEvent.click(screen.getByTestId('submit-button'));
    fireEvent.click(screen.getByTestId('submit-button'));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('submit-button')).toBeDisabled();
    expect(api.post).toHaveBeenCalledWith('/products', {
      name: 'Sách kiểm thử',
      sku: 'AB-12345',
      category: 'novel',
      price: 50000,
      stock: 2,
      status: 'active',
    });

    resolvePost({ data: { id: 121 } });
    expect(await screen.findByText('Danh sách sản phẩm')).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith('Đã thêm sản phẩm');
  });
});

import { categoryNames } from '../data/sample.js';

const formatPrice = (price) => `${new Intl.NumberFormat('vi-VN').format(price)} đ`;

export default function ProductRow({ product, onEdit, onDelete }) {
  const isActive = product.status === 'active';

  return (
    <tr data-testid="product-row">
      <td data-label="Tên" className="product-name">{product.name}</td>
      <td data-label="SKU">{product.sku}</td>
      <td data-label="Danh mục">{categoryNames[product.category] || product.category}</td>
      <td data-label="Giá">{formatPrice(product.price)}</td>
      <td data-label="Tồn kho">
        {product.stock === 0 ? <span className="out-of-stock">Hết sách</span> : product.stock}
      </td>
      <td data-label="Trạng thái">
        <span
          className={`status-badge ${isActive ? 'status-active' : 'status-inactive'}`}
          data-testid="product-status"
        >
          {isActive ? 'Đang phát hành' : 'Ngừng phát hành'}
        </span>
      </td>
      <td data-label="Thao tác">
        <div className="row-actions">
          <button
            className="button button-outline button-small"
            data-testid="edit-button"
            type="button"
            onClick={() => onEdit?.(product)}
          >
            Sửa
          </button>
          <button
            className="button button-danger button-small"
            data-testid="delete-button"
            type="button"
            onClick={() => onDelete?.(product)}
          >
            Xoá
          </button>
        </div>
      </td>
    </tr>
  );
}

import { Minus, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getDisplayColorName, isPreOrderItem, resolveCanonicalProductSlug } from '../../lib/productUtils'

function formatPrice(n) {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ'
}

export default function CartItemRow({ item, onUpdateQuantity, onRemove, compact = false }) {
  const canonicalSlug = resolveCanonicalProductSlug(item.slug || item.productId)
  const displayColor = getDisplayColorName(item.color)

  return (
    <div className={`flex gap-3.5 ${compact ? 'py-3.5' : 'py-4'} border-b border-[#E8DFD5] last:border-0`}>
      {/* Image */}
      <Link to={`/san-pham/${canonicalSlug}`} className="shrink-0">
        <img
          src={item.image}
          alt={item.name}
          className="w-20 h-24 sm:w-24 sm:h-28 object-cover rounded-[2px] border border-[#E8DFD5] bg-white shadow-xs"
        />
      </Link>

      {/* Info */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div>
          <Link to={`/san-pham/${canonicalSlug}`}>
            <p className="font-sans font-bold text-sm sm:text-base text-[#1A1614] leading-tight hover:text-[#631521] transition-colors">
              {item.name}
            </p>
          </Link>
          <p className="font-sans text-[0.8rem] sm:text-[0.85rem] font-normal text-[#8C7E74] mt-0.5">
            {displayColor} | Size <span className="font-semibold text-[#1A1614]">{item.size}</span>
          </p>
          {isPreOrderItem(item) && (
            <p className="font-sans text-[0.7rem] font-bold text-[#631521] bg-[#FAF5F0] border border-[#D4AF37]/60 px-1.5 py-0.5 rounded-[2px] w-fit mt-1 flex items-center gap-1">
              <span>⏱</span> Đặt trước — giao trong 7-10 ngày
            </p>
          )}
          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="font-serif font-bold text-[1.15rem] sm:text-xl text-[#631521]">
              {formatPrice(item.price * item.quantity)}
            </span>
            {item.originalPrice > item.price && (
              <span className="font-sans text-[11px] text-[#8C7E74] line-through font-normal">
                {formatPrice(item.originalPrice * item.quantity)}
              </span>
            )}
          </div>
        </div>

        {/* Qty + Remove */}
        <div className="flex items-center justify-between mt-2.5">
          <div className="inline-flex items-center border border-[#E8DFD5] bg-white rounded-[2px]">
            <button
              onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
              aria-label="Giảm số lượng"
              disabled={item.quantity <= 1}
              className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center text-[#4A3F38] hover:bg-[#F5F0EB] hover:text-[#631521] disabled:opacity-30 transition-colors"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-8 h-9 md:h-7 flex items-center justify-center font-sans font-bold text-xs text-[#1A1614] border-x border-[#E8DFD5]">
              {item.quantity}
            </span>
            <button
              onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
              aria-label="Tăng số lượng"
              className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center text-[#4A3F38] hover:bg-[#F5F0EB] hover:text-[#631521] transition-colors"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <button
            onClick={() => onRemove(item.id)}
            aria-label={`Xóa ${item.name}`}
            className="flex items-center gap-1 font-sans text-[0.75rem] font-medium text-[#8C7E74] hover:text-[#631521] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa
          </button>
        </div>
      </div>
    </div>
  )
}

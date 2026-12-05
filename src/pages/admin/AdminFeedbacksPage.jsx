import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RefreshCw, Search, MessageSquare, CheckCircle2, Clock } from 'lucide-react'

const TYPE_LABELS = {
  suggestion: 'Góp ý',
  complaint: 'Khiếu nại',
  request: 'Yêu cầu riêng',
  other: 'Khác',
}

const STATUS_BADGES = {
  pending: { label: 'Chờ xử lý', bg: '#FEF3C7', color: '#B45309', border: '#FDE68A' },
  reviewed: { label: 'Đã xem', bg: '#E0F2FE', color: '#0369A1', border: '#BAE6FD' },
  resolved: { label: 'Đã xử lý', bg: '#DCFCE7', color: '#15803D', border: '#BBF7D0' },
}

const getAdminHeaders = () => {
  const token = sessionStorage.getItem('qns_admin_token') || ''
  return {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  }
}

const handleUnauthorized = () => {
  sessionStorage.removeItem('qns_admin_session')
  sessionStorage.removeItem('qns_admin_token')
  window.location.reload()
}

export default function AdminFeedbacksPage() {
  const [feedbacks, setFeedbacks] = useState([])
  const [counts, setCounts] = useState({ total: 0, pending: 0, reviewed: 0, resolved: 0 })
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250)
    return () => clearTimeout(t)
  }, [search])

  const fetchFeedbacks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const q = new URLSearchParams({
        status: statusFilter,
        type: typeFilter,
        search: debouncedSearch.trim(),
      })
      const res = await fetch(`/api/admin/feedbacks?${q.toString()}`, {
        credentials: 'include',
        headers: getAdminHeaders(),
      })
      if (res.status === 401) {
        handleUnauthorized()
        return
      }
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Không thể tải danh sách góp ý')
      }
      setFeedbacks(data.feedbacks || [])
      setCounts(data.counts || { total: 0, pending: 0, reviewed: 0, resolved: 0 })
    } catch (err) {
      setError(err.message || 'Lỗi tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, typeFilter, debouncedSearch])

  useEffect(() => {
    fetchFeedbacks()
  }, [fetchFeedbacks])

  const handleStatusChange = async (id, nextStatus) => {
    setUpdatingId(id)
    setError('')
    try {
      const res = await fetch(`/api/admin/feedbacks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: getAdminHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus }),
      })
      if (res.status === 401) {
        handleUnauthorized()
        return
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setError(data.error || 'Không thể cập nhật trạng thái góp ý')
      } else {
        fetchFeedbacks()
      }
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật trạng thái góp ý')
    } finally {
      setUpdatingId('')
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#FAF8F5', color: '#1A1614', padding: '24px 16px' }}>
      <div style={{ maxWidth: '1120px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <div>
            <Link
              to="/admin/orders"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#631521', fontSize: '12px', fontWeight: 600, textDecoration: 'none', marginBottom: '6px' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại Quản lý Đơn hàng
            </Link>
            <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#631521', margin: 0 }}>
              Góp Ý &amp; Khiếu Nại Khách Hàng
            </h1>
            <p style={{ fontSize: '13px', color: '#7A6E6E', marginTop: '4px' }}>
              Tổng số: <strong>{counts.total}</strong> · Chờ xử lý: <strong style={{ color: '#B45309' }}>{counts.pending}</strong> · Đã xem: <strong style={{ color: '#0369A1' }}>{counts.reviewed || 0}</strong> · Đã xử lý: <strong style={{ color: '#15803D' }}>{counts.resolved}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={fetchFeedbacks}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#631521',
              color: '#FAF8F5',
              border: 'none',
              padding: '10px 16px',
              borderRadius: '3px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
        </div>

        {/* Bộ lọc */}
        <div style={{ background: '#fff', border: '1px solid #E8DFD5', borderRadius: '4px', padding: '14px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search className="w-4 h-4 text-[#8C7E74]" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã tham chiếu, SĐT, email, mã đơn, nội dung..."
              style={{ width: '100%', padding: '8px 10px 8px 34px', border: '1px solid #E8DFD5', borderRadius: '3px', fontSize: '13px' }}
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            style={{ padding: '8px 12px', border: '1px solid #E8DFD5', borderRadius: '3px', fontSize: '13px', background: '#FAF8F5' }}
          >
            <option value="ALL">Tất cả phân loại</option>
            <option value="suggestion">Góp ý</option>
            <option value="complaint">Khiếu nại</option>
            <option value="request">Yêu cầu riêng</option>
            <option value="other">Khác</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '8px 12px', border: '1px solid #E8DFD5', borderRadius: '3px', fontSize: '13px', background: '#FAF8F5' }}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="pending">Chờ xử lý</option>
            <option value="reviewed">Đã xem</option>
            <option value="resolved">Đã xử lý</option>
          </select>
        </div>

        {error && (
          <div style={{ background: '#FFEBEE', color: '#C62828', border: '1px solid #FFCDD2', padding: '12px', borderRadius: '4px', marginBottom: '16px', fontSize: '13px' }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ background: '#fff', border: '1px solid #E8DFD5', borderRadius: '4px', padding: '40px', textAlign: 'center', color: '#8C7E74', fontSize: '13px' }}>
            Đang tải danh sách góp ý...
          </div>
        ) : feedbacks.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #E8DFD5', borderRadius: '4px', padding: '40px', textAlign: 'center', color: '#8C7E74', fontSize: '13px' }}>
            <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
            Chưa có góp ý hoặc khiếu nại nào khớp bộ lọc.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {feedbacks.map((fb) => {
              const badge = STATUS_BADGES[fb.status] || STATUS_BADGES.pending
              return (
                <div
                  key={fb.id}
                  style={{ background: '#fff', border: '1px solid #E8DFD5', borderRadius: '4px', padding: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #F0EAE1', paddingBottom: '10px', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#631521', fontSize: '13px' }}>
                        {fb.id}
                      </span>
                      <span style={{ background: '#FAF5F0', border: '1px solid #E8DFD5', padding: '2px 8px', borderRadius: '2px', fontSize: '11px', fontWeight: 600 }}>
                        {TYPE_LABELS[fb.feedback_type] || fb.feedback_type}
                      </span>
                      <span style={{ background: badge.bg, color: badge.color, border: `1px solid ${badge.border}`, padding: '2px 8px', borderRadius: '2px', fontSize: '11px', fontWeight: 700 }}>
                        {badge.label}
                      </span>
                    </div>
                    <span style={{ fontSize: '12px', color: '#8C7E74', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(fb.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </span>
                  </div>

                  <div style={{ fontSize: '13px', color: '#4A3F38', marginBottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                    <span><strong>Khách hàng:</strong> {fb.customer_name || 'Ẩn danh'}</span>
                    {fb.phone && <span><strong>SĐT:</strong> {fb.phone}</span>}
                    {fb.email && <span><strong>Email:</strong> {fb.email}</span>}
                    {fb.order_id && <span><strong>Mã đơn:</strong> {fb.order_id}</span>}
                  </div>

                  <div style={{ background: '#FAF8F5', borderLeft: '3px solid #D4AF37', padding: '12px 14px', fontSize: '13.5px', lineHeight: 1.6, whiteSpace: 'pre-wrap', color: '#1A1614', marginBottom: '12px' }}>
                    {fb.content}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    {fb.status !== 'reviewed' && (
                      <button
                        type="button"
                        disabled={updatingId === fb.id}
                        onClick={() => handleStatusChange(fb.id, 'reviewed')}
                        style={{ padding: '6px 12px', fontSize: '12px', fontWeight: 600, background: '#E0F2FE', color: '#0369A1', border: '1px solid #BAE6FD', borderRadius: '3px', cursor: 'pointer' }}
                      >
                        Đánh dấu Đã xem
                      </button>
                    )}
                    {fb.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={updatingId === fb.id}
                        onClick={() => handleStatusChange(fb.id, 'resolved')}
                        style={{ padding: '6px 12px', fontSize: '12px', fontWeight: 600, background: '#DCFCE7', color: '#15803D', border: '1px solid #BBF7D0', borderRadius: '3px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đánh dấu Đã xử lý
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

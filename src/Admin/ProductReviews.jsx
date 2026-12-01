
import { useEffect, useMemo, useState } from 'react';

import AdminNavbar from '../Components/AdminNavbar';
import AdminSidebar from '../Components/AdminSidebar';

import {
  listenToAllProductReviews,
  moderateProductReview,
} from '../services/reviews';

import { useAuth } from '../context/AuthContextValue';

import './ProductReviews.css';

const reviewStatuses = [
  'Pending',
  'Approved',
  'Rejected',
];

const ProductReviews = () => {
  const { role } = useAuth();

  const isSuperAdmin = role === 'admin';

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [updatingReview, setUpdatingReview] = useState('');

  // ==========================================
  // FETCH ALL PRODUCT REVIEWS
  // ==========================================

  useEffect(() => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    const unsubscribe = listenToAllProductReviews(
      (data) => {
        setReviews(data);
        setLoading(false);
        setError('');
      },
      (snapshotError) => {
        console.error('Product reviews loading error:', snapshotError);

        setError(
          `Could not load product reviews: ${snapshotError.message}`
        );

        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [isSuperAdmin]);

  // ==========================================
  // SUMMARY CARDS
  // ==========================================

  const summary = useMemo(() => ({
    total: reviews.length,

    pending: reviews.filter(
      (review) => review.status === 'Pending'
    ).length,

    approved: reviews.filter(
      (review) => review.status === 'Approved'
    ).length,

    rejected: reviews.filter(
      (review) => review.status === 'Rejected'
    ).length,
  }), [reviews]);

  // ==========================================
  // SEARCH AND STATUS FILTER
  // ==========================================

  const visibleReviews = useMemo(() => {
    const term = search.trim().toLowerCase();

    return reviews.filter((review) => {
      const matchesStatus =
        statusFilter === 'All' ||
        review.status === statusFilter;

      const matchesSearch =
        !term ||
        [
          review.productName,
          review.productId,
          review.customerName,
          review.customerEmail,
          review.reviewText,
          review.id,
        ].some((value) =>
          String(value || '').toLowerCase().includes(term)
        );

      return matchesStatus && matchesSearch;
    });
  }, [reviews, search, statusFilter]);

  // ==========================================
  // APPROVE / REJECT REVIEW
  // ==========================================

  const handleModeration = async (reviewId, status) => {
    setError('');
    setUpdatingReview(reviewId);

    try {
      await moderateProductReview(reviewId, status);
    } catch (moderationError) {
      console.error('Review moderation error:', moderationError);

      setError(
        `Could not update review: ${moderationError.message}`
      );
    } finally {
      setUpdatingReview('');
    }
  };

  // ==========================================
  // DATE FORMAT
  // ==========================================

  const formatDate = (timestamp) => {
    if (timestamp?.toDate) {
      return timestamp.toDate().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }

    if (timestamp instanceof Date) {
      return timestamp.toLocaleDateString('en-GB');
    }

    return '—';
  };

  // ==========================================
  // STATUS CLASS
  // ==========================================

  const getStatusClass = (status) => {
    const normalizedStatus = String(status || 'pending').toLowerCase();

    return `product-review-status status-${normalizedStatus}`;
  };

  // ==========================================
  // ACCESS PROTECTION
  // ==========================================

  if (!isSuperAdmin) {
    return (
      <div className="admin-shell">
        <AdminSidebar />

        <main className="admin-main-panel">
          <AdminNavbar />

          <div className="admin-panel-content product-reviews-content">
            <div className="product-reviews-error">
              You do not have permission to access Product Reviews.
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-shell">

      <AdminSidebar />

      <main className="admin-main-panel">

        <AdminNavbar />

        <div className="admin-panel-content product-reviews-content">

          {/* ==================================
              PAGE HEADING
          ================================== */}

          <div className="product-reviews-page-heading">

            <div>
              <p className="eyebrow">CUSTOMER EXPERIENCE</p>

              <h2>Product Reviews</h2>

              <p className="product-reviews-subtitle">
                Review customer feedback and manage product review approvals.
              </p>
            </div>

            <div className="product-reviews-live-label">
              <span className="product-reviews-live-dot"></span>
              Live review updates
            </div>

          </div>

          {/* ==================================
              SUMMARY CARDS
          ================================== */}

          <div className="product-review-summary-grid">

            <div className="product-review-summary-card">

              <div className="product-review-summary-top">
                <span className="product-review-summary-icon total">
                  ▤
                </span>

                <span className="product-review-summary-label">
                  TOTAL REVIEWS
                </span>
              </div>

              <strong>
                {loading ? '—' : summary.total}
              </strong>

              <p>All customer reviews</p>

            </div>

            <div className="product-review-summary-card">

              <div className="product-review-summary-top">
                <span className="product-review-summary-icon pending">
                  ◷
                </span>

                <span className="product-review-summary-label">
                  PENDING
                </span>
              </div>

              <strong>
                {loading ? '—' : summary.pending}
              </strong>

              <p>Waiting for approval</p>

            </div>

            <div className="product-review-summary-card">

              <div className="product-review-summary-top">
                <span className="product-review-summary-icon approved">
                  ✓
                </span>

                <span className="product-review-summary-label">
                  APPROVED
                </span>
              </div>

              <strong>
                {loading ? '—' : summary.approved}
              </strong>

              <p>Visible to customers</p>

            </div>

            <div className="product-review-summary-card">

              <div className="product-review-summary-top">
                <span className="product-review-summary-icon rejected">
                  ×
                </span>

                <span className="product-review-summary-label">
                  REJECTED
                </span>
              </div>

              <strong>
                {loading ? '—' : summary.rejected}
              </strong>

              <p>Not visible publicly</p>

            </div>

          </div>

          {/* ==================================
              REVIEWS SECTION
          ================================== */}

          <section className="product-reviews-section">

            <div className="product-reviews-section-heading">

              <div>
                <h3>All Customer Reviews</h3>

                <p>
                  Manage, review and moderate customer feedback.
                </p>
              </div>

              <span className="product-reviews-count">
                {loading
                  ? 'Loading...'
                  : `${visibleReviews.length} reviews`}
              </span>

            </div>

            {/* SEARCH AND FILTER */}

            <div className="product-reviews-toolbar">

              <div className="product-reviews-search">

                <span className="product-reviews-search-icon">
                  ⌕
                </span>

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search product, customer or review..."
                  aria-label="Search product reviews"
                />

              </div>

              <select
                className="product-reviews-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter reviews by status"
              >
                <option value="All">All statuses</option>

                {reviewStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}

              </select>

            </div>

            {/* ERROR MESSAGE */}

            {error && (
              <div className="product-reviews-error" role="alert">
                {error}
              </div>
            )}

            {/* ==================================
                REVIEWS TABLE
            ================================== */}

            <div className="admin-table-wrap product-reviews-table-wrap">

              <table className="admin-products-table product-reviews-table">

                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>CUSTOMER</th>
                    <th>RATING</th>
                    <th>REVIEW</th>
                    <th>DATE</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>

                <tbody>

                  {loading && (
                    <tr>
                      <td colSpan="7" className="product-reviews-empty">

                        <span className="product-reviews-loader"></span>

                        Loading customer reviews...

                      </td>
                    </tr>
                  )}

                  {!loading && !error && visibleReviews.length === 0 && (
                    <tr>
                      <td colSpan="7" className="product-reviews-empty">

                        <span className="product-reviews-empty-icon">
                          ☆
                        </span>

                        <strong>No reviews found</strong>

                        <p>
                          {reviews.length
                            ? 'Try changing your search or status filter.'
                            : 'Customer product reviews will appear here.'}
                        </p>

                      </td>
                    </tr>
                  )}

                  {!loading && visibleReviews.map((review) => (

                    <tr key={review.id}>

                      {/* PRODUCT */}

                      <td>
                        <div className="product-review-product-cell">

                          <strong>
                            {review.productName || 'Unknown Product'}
                          </strong>

                          <span>
                            ID: {review.productId || '—'}
                          </span>

                        </div>
                      </td>

                      {/* CUSTOMER */}

                      <td>
                        <div className="product-review-customer-cell">

                          <strong>
                            {review.customerName || 'Customer'}
                          </strong>

                          <span>
                            {review.customerEmail || '—'}
                          </span>

                        </div>
                      </td>

                      {/* RATING */}

                      <td>
                        <div className="product-review-rating">

                          <span>
                            {'★'.repeat(
                              Math.max(0, Math.min(5, Number(review.rating) || 0))
                            )}
                            {'☆'.repeat(
                              5 - Math.max(0, Math.min(5, Number(review.rating) || 0))
                            )}
                          </span>

                          <strong>
                            {review.rating || 0}/5
                          </strong>

                        </div>
                      </td>

                      {/* REVIEW TEXT */}

                      <td>
                        <div
                          className="product-review-text-cell"
                          title={review.reviewText || ''}
                        >
                          {review.reviewText || '—'}
                        </div>
                      </td>

                      {/* DATE */}

                      <td className="product-review-date">
                        {formatDate(review.createdAt)}
                      </td>

                      {/* STATUS */}

                      <td>
                        <span className={getStatusClass(review.status)}>
                          {review.status || 'Pending'}
                        </span>
                      </td>

                      {/* ACTIONS */}

                      <td>

                        <div className="product-review-actions">

                          {review.status !== 'Approved' && (
                            <button
                              type="button"
                              className="product-review-approve"
                              onClick={() =>
                                handleModeration(review.id, 'Approved')
                              }
                              disabled={updatingReview === review.id}
                            >
                              {updatingReview === review.id
                                ? 'Updating...'
                                : 'Approve'}
                            </button>
                          )}

                          {review.status !== 'Rejected' && (
                            <button
                              type="button"
                              className="product-review-reject"
                              onClick={() =>
                                handleModeration(review.id, 'Rejected')
                              }
                              disabled={updatingReview === review.id}
                            >
                              {updatingReview === review.id
                                ? 'Updating...'
                                : 'Reject'}
                            </button>
                          )}

                          {review.status === 'Approved' && (
                            <span className="product-review-action-note">
                              Published
                            </span>
                          )}

                          {review.status === 'Rejected' && (
                            <span className="product-review-action-note">
                              Rejected
                            </span>
                          )}

                        </div>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          </section>

        </div>

      </main>

    </div>
  );
};

export default ProductReviews;

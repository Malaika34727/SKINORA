
import { useEffect, useMemo, useState } from 'react';

import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';

import { superAdminDb, secondaryDb } from '../firebase';
import { updateOrderStatus } from '../services/orders';
import { sendOrderStatusUpdate } from '../services/email';
import { useAuth } from '../context/AuthContextValue';

import AdminNavbar from '../Components/AdminNavbar';
import AdminSidebar from '../Components/AdminSidebar';
import './Orders.css';

const statuses = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const timelineStatuses = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
];

const getDisplayOrderId = (order) => {
  const possibleIds = [
    order?.displayOrderId,
    order?.orderNumber,
    order?.trackingId,
  ];

  for (const value of possibleIds) {
    const candidate = String(value || '').trim();

    if (!candidate || candidate === order?.id) continue;

    if (/^[A-Za-z0-9]{20,}_[A-Za-z0-9-]{8,}$/.test(candidate)) {
      continue;
    }

    return candidate;
  }

  return 'Order reference unavailable';
};

const getCourierTrackingUrl = (company) => {
  switch (company) {
    case 'Leopard Courier':
      return 'https://pk.leopardscourier.com/shipment_tracking_view';

    case 'DHL':
      return 'https://www.dhl.com/pk-en/home/tracking.html';

    default:
      return '';
  }
};

const getStatusIndex = (status) =>
  timelineStatuses.indexOf(status);

const getDateValue = (value) => {
  if (!value) return null;

  if (typeof value?.toDate === 'function') {
    return value.toDate();
  }

  if (value instanceof Date) {
    return value;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
};

const formatDate = (value) => {
  const date = getDateValue(value);

  if (!date) return '—';

  return date.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (value) => {
  const date = getDateValue(value);

  if (!date) return 'Date not available';

  return date.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getStatusDate = (order, status) => {
  const history = Array.isArray(order.statusHistory)
    ? order.statusHistory
    : [];

  const matchingEntry = [...history].reverse().find(
    (entry) => entry.status === status
  );

  if (matchingEntry) {
    return matchingEntry.timestamp || matchingEntry.updatedAt || null;
  }

  if (status === 'Pending') {
    return order.createdAt || order.orderDate || null;
  }

  return null;
};

const getPaymentStatus = (order) => {
  const rawStatus = String(
    order.paymentStatus ||
    order.payment?.status ||
    order.payment?.paymentStatus ||
    ''
  ).trim().toLowerCase();

  if (
    ['paid', 'completed', 'success', 'successful', 'verified'].includes(rawStatus)
  ) {
    return {
      label: 'Paid',
      className: 'payment-paid',
    };
  }

  if (
    ['failed', 'declined', 'rejected'].includes(rawStatus)
  ) {
    return {
      label: 'Failed',
      className: 'payment-failed',
    };
  }

  if (
    ['refunded', 'refund'].includes(rawStatus)
  ) {
    return {
      label: 'Refunded',
      className: 'payment-refunded',
    };
  }

  if (
    ['pending', 'unpaid', 'unverified', 'awaiting'].includes(rawStatus)
  ) {
    return {
      label: 'Pending',
      className: 'payment-pending',
    };
  }

  const paymentMethod = String(
    order.paymentMethod ||
    order.payment?.method ||
    ''
  ).toLowerCase();

  if (
    paymentMethod.includes('cash on delivery') ||
    paymentMethod === 'cod'
  ) {
    return {
      label: 'Pay on delivery',
      className: 'payment-pending',
    };
  }

  return {
    label: 'Not specified',
    className: 'payment-unknown',
  };
};

const getPaymentMethod = (order) =>
  order.paymentMethod ||
  order.payment?.method ||
  'Not specified';

const formatAmount = (amount) =>
  Number(amount || 0).toLocaleString('en-PK');

const Orders = () => {
  const { role, selectedPanel, permissions = {} } = useAuth();

  const isSuperAdmin = role === 'admin';

  const isOrderManager =
    !isSuperAdmin &&
    (
      selectedPanel === 'orderManager' ||
      role === 'orderManager' ||
      (
        permissions.viewOrders === true &&
        permissions.viewProducts !== true
      )
    );

  const orderDb = isSuperAdmin ? superAdminDb : secondaryDb;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [emailNotice, setEmailNotice] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [courierForms, setCourierForms] = useState({});
  const [courierSavingId, setCourierSavingId] = useState('');
  const [courierNotice, setCourierNotice] = useState('');
  const [statusSavingId, setStatusSavingId] = useState('');

  // ================================================
  // LIVE FIRESTORE ORDERS
  // ================================================

  useEffect(() => {
    setLoading(true);
    setError('');

    const ordersQuery = query(
      collection(orderDb, 'SKINORA_ORDERS'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const fetchedOrders = snapshot.docs.map((orderDocument) => {
          const order = {
            ...orderDocument.data(),
            id: orderDocument.id,
          };

          return {
            ...order,
            status: order.status || order.orderStatus || 'Pending',
          };
        });

        setOrders(fetchedOrders);
        setError('');
        setLoading(false);
      },
      (snapshotError) => {
        console.error('Orders Firestore error:', snapshotError);
        setError(`Could not load orders: ${snapshotError.message}`);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [orderDb]);

  // ================================================
  // SUMMARY
  // ================================================

  const summary = useMemo(() => ({
    total: orders.length,

    pending: orders.filter(
      (order) => order.status === 'Pending'
    ).length,

    processing: orders.filter(
      (order) => order.status === 'Processing'
    ).length,

    delivered: orders.filter(
      (order) => order.status === 'Delivered'
    ).length,
  }), [orders]);

  // ================================================
  // SEARCH AND FILTER
  // ================================================

  const visibleOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === 'All' || order.status === statusFilter;

      const displayOrderId = getDisplayOrderId(order);

      const matchesSearch =
        !term ||
        [
          displayOrderId,
          order.customerName,
          order.customer?.name,
          order.customerEmail,
          order.customer?.email,
          order.customerPhone,
          order.customer?.phone,
          order.courierCompany,
          order.courierTrackingId,
        ].some((value) =>
          String(value || '').toLowerCase().includes(term)
        );

      return matchesStatus && matchesSearch;
    });
  }, [orders, search, statusFilter]);

  // ================================================
  // COURIER FORM
  // ================================================

  const updateCourierForm = (orderId, field, value) => {
    setCourierForms((current) => ({
      ...current,
      [orderId]: {
        ...(current[orderId] || {}),
        [field]: value,
      },
    }));
  };

  // ================================================
  // SAVE COURIER DETAILS
  // ================================================

  const saveCourierDetails = async (orderId, order) => {
    const form = courierForms[orderId] || {};

    const courierCompany = String(
      form.courierCompany ?? order.courierCompany ?? ''
    ).trim();

    const courierTrackingId = String(
      form.courierTrackingId ?? order.courierTrackingId ?? ''
    ).trim();

    if (!courierCompany || !courierTrackingId) {
      setError('Please select a courier company and enter its tracking ID.');
      return;
    }

    const courierTrackingLink = getCourierTrackingUrl(courierCompany);

    if (!courierTrackingLink) {
      setError('Please select a valid courier company.');
      return;
    }

    setError('');
    setCourierNotice('');
    setCourierSavingId(orderId);

    try {
      await updateDoc(
        doc(orderDb, 'SKINORA_ORDERS', orderId),
        {
          courierCompany,
          courierTrackingId,
          courierTrackingLink,
          courierUpdatedAt: serverTimestamp(),
        }
      );

      setCourierForms((current) => {
        const updated = { ...current };
        delete updated[orderId];
        return updated;
      });

      setCourierNotice(
        `Courier details saved for ${getDisplayOrderId(order)}.`
      );
    } catch (saveError) {
      console.error('Courier details save error:', saveError);
      setError(`Could not save courier details: ${saveError.message}`);
    } finally {
      setCourierSavingId('');
    }
  };

  // ================================================
  // COPY TRACKING ID
  // ================================================

  const copyCourierTrackingId = async (trackingId) => {
    try {
      await navigator.clipboard.writeText(trackingId);
      setCourierNotice('Courier tracking ID copied successfully.');
      setError('');
    } catch (copyError) {
      console.error('Copy tracking ID error:', copyError);
      setError('Could not copy tracking ID. Please copy it manually.');
    }
  };

  // ================================================
  // UPDATE STATUS + EMAIL NOTIFICATION
  // ================================================

  const changeStatus = async (orderId, status, order) => {
    if (!order || order.status === status) return;

    if (
      status === 'Shipped' &&
      (!order.courierCompany || !order.courierTrackingId)
    ) {
      setError(
        'Save the courier company and tracking ID before marking this order as Shipped.'
      );
      return;
    }

    setError('');
    setEmailNotice('');
    setCourierNotice('');
    setStatusSavingId(orderId);

    try {
      await updateOrderStatus(orderId, status, '', orderDb);

      try {
        await sendOrderStatusUpdate(order, status);

        setEmailNotice(
          `Order ${getDisplayOrderId(order)} updated successfully. Customer notification email sent.`
        );
      } catch (emailError) {
        console.error('Customer status email error:', emailError);

        setEmailNotice(
          `Order ${getDisplayOrderId(order)} was updated, but the notification email could not be sent: ${emailError.message}`
        );
      }
    } catch (updateError) {
      console.error('Order status update error:', updateError);
      setError(`Could not update order status: ${updateError.message}`);
    } finally {
      setStatusSavingId('');
    }
  };

  const getStatusClass = (status) =>
    `status-${String(status || 'pending').toLowerCase()}`;

  // ================================================
  // RENDER ORDER TIMELINE
  // ================================================

  const renderTimeline = (order) => {
    const isCancelled = order.status === 'Cancelled';
    const currentStep = getStatusIndex(order.status);

    if (isCancelled) {
      return (
        <div className="admin-cancelled-message">
          <span className="cancelled-symbol">!</span>
          <div>
            <strong>Order cancelled</strong>
            <p>This order is no longer moving through the delivery process.</p>
          </div>
        </div>
      );
    }

    return (
      <div className="admin-order-timeline">
        <div className="admin-timeline-track" aria-label="Order progress">
          {timelineStatuses.map((status, index) => {
            const isCompleted =
              currentStep >= 0 && index <= currentStep;

            const isCurrent = index === currentStep;
            const stepDate = getStatusDate(order, status);

            return (
              <div
                className={[
                  'admin-timeline-step',
                  isCompleted ? 'completed' : '',
                  isCurrent ? 'current' : '',
                ].filter(Boolean).join(' ')}
                key={status}
              >
                <div className="admin-timeline-marker">
                  {isCompleted ? '✓' : index + 1}
                </div>

                <div className="admin-timeline-label">
                  <strong>{status}</strong>

                  {isCurrent && (
                    <span className="timeline-current-label">CURRENT</span>
                  )}

                  <small>
                    {stepDate ? formatDate(stepDate) : ' '}
                  </small>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ================================================
  // UI
  // ================================================

  return (
    <div className={`admin-shell ${isOrderManager ? 'order-manager-shell' : ''}`}>
      {!isOrderManager && <AdminSidebar />}

      <main className={`admin-main-panel ${isOrderManager ? 'order-manager-main' : ''}`}>
        <AdminNavbar />

        <div className="admin-panel-content order-page-content">

          <div className="order-page-heading">
            <div>
              <p className="eyebrow">
                {isOrderManager ? 'ORDER MANAGEMENT' : 'SALES MANAGEMENT'}
              </p>

              <h2>Orders overview</h2>

              <p className="order-page-subtitle">
                Manage customer purchases and follow every delivery stage.
              </p>
            </div>

            <div className="orders-live-label">
              <span className="live-dot"></span>
              Live order updates
            </div>
          </div>

          {/* SUMMARY CARDS */}

          <div className="order-summary-grid">
            <div className="order-summary-card">
              <div className="summary-card-top">
                <span className="summary-icon total-icon">▤</span>
                <span className="summary-label">ALL ORDERS</span>
              </div>
              <strong>{loading ? '—' : summary.total}</strong>
              <p>Total orders received</p>
            </div>

            <div className="order-summary-card">
              <div className="summary-card-top">
                <span className="summary-icon pending-icon">◷</span>
                <span className="summary-label">PENDING</span>
              </div>
              <strong>{loading ? '—' : summary.pending}</strong>
              <p>Waiting for confirmation</p>
            </div>

            <div className="order-summary-card">
              <div className="summary-card-top">
                <span className="summary-icon processing-icon">↻</span>
                <span className="summary-label">PROCESSING</span>
              </div>
              <strong>{loading ? '—' : summary.processing}</strong>
              <p>Orders being prepared</p>
            </div>

            <div className="order-summary-card">
              <div className="summary-card-top">
                <span className="summary-icon delivered-icon">✓</span>
                <span className="summary-label">DELIVERED</span>
              </div>
              <strong>{loading ? '—' : summary.delivered}</strong>
              <p>Successfully delivered</p>
            </div>
          </div>

          {/* ORDER LIST */}

          <section className="orders-content-section">
            <div className="orders-section-heading">
              <div>
                <h3>Customer orders</h3>
                <p>Review order details, delivery progress and payment information.</p>
              </div>

              <span className="orders-count">
                {loading ? 'Loading…' : `${visibleOrders.length} orders`}
              </span>
            </div>

            {/* SEARCH + FILTER */}

            <div className="orders-toolbar">
              <div className="orders-search-box">
                <span className="search-icon">⌕</span>

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search order number, customer or courier..."
                  aria-label="Search orders"
                />
              </div>

              <select
                className="orders-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter orders by status"
              >
                <option value="All">All statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="orders-error" role="alert">
                {error}
              </div>
            )}

            {emailNotice && (
              <div className="orders-notice" role="status">
                {emailNotice}
              </div>
            )}

            {courierNotice && (
              <div className="orders-success" role="status">
                {courierNotice}
              </div>
            )}

            {loading && (
              <div className="orders-loading-state">
                <span className="orders-loader"></span>
                Loading customer orders...
              </div>
            )}

            {!loading && !error && visibleOrders.length === 0 && (
              <div className="orders-empty-card">
                <span className="empty-order-icon">▤</span>
                <strong>No orders found</strong>
                <p>
                  {orders.length
                    ? 'Try changing your search or status filter.'
                    : 'Customer orders will appear here.'}
                </p>
              </div>
            )}

            <div className="admin-order-cards">
              {visibleOrders.map((order) => {
                const displayOrderId = getDisplayOrderId(order);
                const payment = getPaymentStatus(order);

                const customerName =
                  order.customerName ||
                  order.customer?.name ||
                  'Customer';

                const customerEmail =
                  order.customerEmail ||
                  order.customer?.email ||
                  '—';

                const customerPhone =
                  order.customerPhone ||
                  order.customer?.phone ||
                  '—';

                const courierLink =
                  order.courierTrackingLink ||
                  getCourierTrackingUrl(order.courierCompany);

                return (
                  <article className="admin-order-card" key={order.id}>

                    {/* CARD HEADER */}

                    <div className="admin-order-card-header">
                      <div className="admin-order-reference">
                        <span className="order-reference-label">ORDER NUMBER</span>
                        <h3>{displayOrderId}</h3>
                        <p>Placed on {formatDate(order.createdAt || order.orderDate)}</p>
                      </div>

                      <span className={`admin-order-status-badge ${getStatusClass(order.status)}`}>
                        {order.status}
                      </span>
                    </div>

                    {/* ORDER OVERVIEW */}

                    <div className="admin-order-overview">
                      <div className="order-overview-item customer-overview">
                        <span className="overview-label">CUSTOMER</span>
                        <strong>{customerName}</strong>
                        <small>{customerEmail}</small>
                        <small>{customerPhone}</small>
                      </div>

                      <div className="order-overview-item">
                        <span className="overview-label">ORDER DATE</span>
                        <strong>{formatDate(order.createdAt || order.orderDate)}</strong>
                      </div>

                      <div className="order-overview-item">
                        <span className="overview-label">TOTAL AMOUNT</span>
                        <strong className="overview-total">
                          PKR {formatAmount(order.totalAmount)}
                        </strong>
                      </div>

                      <div className="order-overview-item">
                        <span className="overview-label">PAYMENT STATUS</span>
                        <span className={`payment-status-badge ${payment.className}`}>
                          {payment.label}
                        </span>
                        <small>{getPaymentMethod(order)}</small>
                      </div>
                    </div>

                    {/* PRODUCT SUMMARY */}

                    <div className="admin-order-products">
                      <div className="admin-order-section-title">
                        <h4>Order items</h4>
                        <span>
                          {order.items?.length || 0} item types
                        </span>
                      </div>

                      {order.items?.length > 0 ? (
                        <div className="admin-order-product-list">
                          {order.items.map((item, index) => (
                            <div
                              className="admin-order-product"
                              key={item.productId || index}
                            >
                              <span className="product-name">
                                {item.name || 'Product'}
                              </span>

                              <span className="product-quantity">
                                × {item.quantity || 1}
                              </span>

                              <strong>
                                PKR {formatAmount(
                                  item.lineTotal ??
                                  item.itemTotal ??
                                  (
                                    Number(item.unitPrice ?? item.price ?? 0) *
                                    Number(item.quantity || 1)
                                  )
                                )}
                              </strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="admin-order-muted">No item details available.</p>
                      )}
                    </div>

                    {/* HORIZONTAL TIMELINE */}

                    <div className="admin-order-progress-section">
                      <div className="admin-order-section-title">
                        <div>
                          <h4>Order journey</h4>
                          <p>Current delivery progress</p>
                        </div>
                      </div>

                      {renderTimeline(order)}
                    </div>

                    {/* COURIER DETAILS */}

                    <div className="admin-courier-section">
                      <div className="admin-order-section-title">
                        <div>
                          <h4>Courier details</h4>
                          <p>Manage shipment information for this order.</p>
                        </div>

                        <span className={`courier-state ${order.courierTrackingId ? 'courier-added' : 'courier-pending'}`}>
                          {order.courierTrackingId ? 'Tracking added' : 'Awaiting details'}
                        </span>
                      </div>

                      <div className="admin-courier-grid">
                        <div className="courier-field">
                          <label htmlFor={`courier-company-${order.id}`}>
                            Courier company
                          </label>

                          <select
                            id={`courier-company-${order.id}`}
                            value={
                              courierForms[order.id]?.courierCompany ??
                              order.courierCompany ??
                              ''
                            }
                            onChange={(event) =>
                              updateCourierForm(
                                order.id,
                                'courierCompany',
                                event.target.value
                              )
                            }
                          >
                            <option value="">Select courier</option>
                            <option value="Leopard Courier">Leopard Courier</option>
                            <option value="DHL">DHL</option>
                          </select>
                        </div>

                        <div className="courier-field">
                          <label htmlFor={`courier-id-${order.id}`}>
                            Courier tracking ID
                          </label>

                          <input
                            id={`courier-id-${order.id}`}
                            type="text"
                            value={
                              courierForms[order.id]?.courierTrackingId ??
                              order.courierTrackingId ??
                              ''
                            }
                            onChange={(event) =>
                              updateCourierForm(
                                order.id,
                                'courierTrackingId',
                                event.target.value
                              )
                            }
                            placeholder="Enter tracking ID"
                          />
                        </div>
                      </div>

                      {order.courierTrackingId && (
                        <div className="admin-courier-saved-info">
                          <div>
                            <span>Saved tracking ID</span>
                            <strong>{order.courierTrackingId}</strong>
                          </div>

                          <button
                            type="button"
                            className="courier-copy-button"
                            onClick={() =>
                              copyCourierTrackingId(order.courierTrackingId)
                            }
                          >
                            Copy ID
                          </button>
                        </div>
                      )}

                      <div className="admin-courier-actions">
                        <button
                          type="button"
                          className="courier-save-button"
                          onClick={() => saveCourierDetails(order.id, order)}
                          disabled={courierSavingId === order.id}
                        >
                          {courierSavingId === order.id
                            ? 'Saving details...'
                            : 'Save courier details'}
                        </button>

                        {order.courierTrackingId && courierLink && (
                          <a
                            className="courier-preview-link"
                            href={courierLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open courier tracking page ↗
                          </a>
                        )}
                      </div>
                    </div>

                    {/* STATUS MANAGEMENT */}

                    <div className="admin-order-footer">
                      <div className="admin-status-control">
                        <label htmlFor={`order-status-${order.id}`}>
                          Update order status
                        </label>

                        <select
                          id={`order-status-${order.id}`}
                          className={`order-status-select ${getStatusClass(order.status)}`}
                          value={order.status}
                          disabled={statusSavingId === order.id}
                          onChange={(event) =>
                            changeStatus(order.id, event.target.value, order)
                          }
                        >
                          {statuses.map((status) => (
                            <option
                              key={status}
                              value={status}
                              disabled={
                                (order.status === 'Cancelled' &&
                                  status !== 'Cancelled') ||
                                (status === 'Cancelled' &&
                                  ['Shipped', 'Delivered'].includes(order.status))
                              }
                            >
                              {status}
                            </option>
                          ))}
                        </select>

                        {statusSavingId === order.id && (
                          <small className="status-saving-label">
                            Updating order...
                          </small>
                        )}
                      </div>

                      <details className="admin-order-more-details">
                        <summary>More order details <span>⌄</span></summary>

                        <div className="admin-order-extra-details">
                          <div>
                            <span>Customer email</span>
                            <strong>{customerEmail}</strong>
                          </div>

                          <div>
                            <span>Customer phone</span>
                            <strong>{customerPhone}</strong>
                          </div>

                          <div>
                            <span>Payment method</span>
                            <strong>{getPaymentMethod(order)}</strong>
                          </div>

                          <div>
                            <span>Courier company</span>
                            <strong>{order.courierCompany || 'Not assigned'}</strong>
                          </div>

                          <div>
                            <span>Courier tracking ID</span>
                            <strong>{order.courierTrackingId || 'Not added'}</strong>
                          </div>

                          {order.statusHistory?.length > 0 && (
                            <div className="admin-status-history">
                              <span>Status history</span>

                              <ul>
                                {order.statusHistory.map((entry, index) => (
                                  <li key={`${entry.status}-${index}`}>
                                    <strong>{entry.status}</strong>
                                    <small>
                                      {formatDateTime(
                                        entry.timestamp || entry.updatedAt
                                      )}
                                    </small>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </details>
                    </div>

                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Orders;

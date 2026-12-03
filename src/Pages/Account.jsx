
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';

import Button from '../Components/Button';
import { useAuth } from '../context/AuthContextValue';

import {
  getCustomerProfile,
  updateCustomerProfile,
} from '../services/authService';

import {
  listenToCustomerOrders,
  hideCustomerOrderFromAccount,
} from '../services/orders';

import './Account.css';

// ==========================================
// DATE FORMAT
// ==========================================

const formatDate = (timestamp) => {
  const date = timestamp?.toDate?.();
  return date ? date.toLocaleDateString() : '—';
};

// ==========================================
// COURIER TRACKING URL
// ==========================================

const getCourierTrackingUrl = (order) => {
  if (order.courierTrackingLink) {
    return order.courierTrackingLink;
  }

  switch (order.courierCompany) {
    case 'Leopard Courier':
      return 'https://pk.leopardscourier.com/shipment_tracking_view';

    case 'DHL':
      return 'https://www.dhl.com/pk-en/home/tracking.html';

    default:
      return '';
  }
};

// ==========================================
// ORDER TRACKING STEPS
// ==========================================

const ORDER_STEPS = [
  {
    status: 'Pending',
    title: 'Order placed',
    description: 'We have received your order.',
  },
  {
    status: 'Confirmed',
    title: 'Order confirmed',
    description: 'Your order has been confirmed.',
  },
  {
    status: 'Processing',
    title: 'Preparing your order',
    description: 'Your items are being prepared.',
  },
  {
    status: 'Shipped',
    title: 'On its way',
    description: 'Your parcel has been handed to the courier.',
  },
  {
    status: 'Delivered',
    title: 'Delivered',
    description: 'Your order has reached its destination.',
  },
];

// ==========================================
// GET CURRENT TRACKING STEP
// ==========================================

const getOrderStepIndex = (status) => {
  const normalizedStatus = String(status || 'Pending')
    .trim()
    .toLowerCase();

  return ORDER_STEPS.findIndex(
    (step) => step.status.toLowerCase() === normalizedStatus
  );
};

// ==========================================
// GET STATUS DATE
// ==========================================

const getOrderStepDate = (order, status) => {
  const history = order.statusHistory || [];

  const matchingEntry = [...history]
    .reverse()
    .find(
      (entry) =>
        String(entry.status || '').toLowerCase() ===
        status.toLowerCase()
    );

  if (matchingEntry) {
    return formatDate(
      matchingEntry.timestamp || matchingEntry.updatedAt
    );
  }

  if (status === 'Pending') {
    return formatDate(order.createdAt || order.orderDate);
  }

  return '';
};

// ==========================================
// ACCOUNT COMPONENT
// ==========================================

const Account = () => {
  const { customerUser, loading: authLoading } = useAuth();

  const user = customerUser;
  const location = useLocation();

  const [profile, setProfile] = useState({
    name: '',
    phone: '',
  });

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState(
    location.state?.success || ''
  );

  const [copiedOrderId, setCopiedOrderId] = useState('');
  const [deletingOrderId, setDeletingOrderId] = useState('');

  // REMOVE ORDER MODAL STATES

  const [orderToRemove, setOrderToRemove] = useState(null);
  const [removeError, setRemoveError] = useState('');

  // ==========================================
  // LOAD CUSTOMER PROFILE
  // ==========================================

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setLoading(false);
      setOrdersLoading(false);
      setError('Please sign in to view your account.');
      return;
    }

    let active = true;

    setLoading(true);
    setError('');

    setProfile({
      name: user.displayName || '',
      phone: '',
    });

    getCustomerProfile(user.uid)
      .then((customer) => {
        if (!active) return;

        if (customer) {
          setProfile({
            name: customer.name || user.displayName || '',
            phone: customer.phone || '',
          });
        } else {
          setError(
            'Your customer profile has not been created yet. Sign out and sign in again, or contact support.'
          );
        }
      })
      .catch((profileError) => {
        if (active) {
          setError(
            `Could not load your profile: ${profileError.message}`
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  // ==========================================
  // LOAD CUSTOMER ORDER HISTORY
  // ==========================================

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);

    const unsubscribe = listenToCustomerOrders(
      user.uid,
      (nextOrders) => {
        setOrders(nextOrders);
        setOrdersLoading(false);
      },
      (ordersError) => {
        setError(
          `Could not load your order history: ${ordersError.message}`
        );

        setOrdersLoading(false);
      }
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [user, authLoading]);

  // ==========================================
  // SAVE CUSTOMER PROFILE
  // ==========================================

  const handleProfileSave = async (event) => {
    event.preventDefault();

    if (!user) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await updateCustomerProfile(user.uid, profile);
      setSuccess('Your profile was updated.');
    } catch (saveError) {
      setError(
        `Could not update your profile: ${saveError.message}`
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // OPEN REMOVE ORDER MODAL
  // ==========================================

  const handleDeleteOrder = (order) => {
    if (!user || !order.id) return;

    setOrderToRemove(order);
    setRemoveError('');
    setError('');
    setSuccess('');
  };

  // ==========================================
  // CLOSE REMOVE ORDER MODAL
  // ==========================================

  const closeRemoveModal = () => {
    if (deletingOrderId) return;

    setOrderToRemove(null);
    setRemoveError('');
  };

  // ==========================================
  // CONFIRM REMOVE ORDER
  // ==========================================

  const confirmRemoveOrder = async () => {
    if (!user || !orderToRemove?.id || deletingOrderId) {
      return;
    }

    const order = orderToRemove;

    setDeletingOrderId(order.id);
    setRemoveError('');

    try {
      await hideCustomerOrderFromAccount(
        order.id,
        user.uid
      );

      setOrders((currentOrders) =>
        currentOrders.filter(
          (currentOrder) => currentOrder.id !== order.id
        )
      );

      setOrderToRemove(null);

      // PROFESSIONAL SUCCESS MESSAGE
      // No Firebase document ID or order number displayed.

      setSuccess(
        'Your order has been successfully removed from your account.'
      );
    } catch (deleteError) {
      console.error('Remove order error:', deleteError);

      setRemoveError(
        `Could not remove this order: ${deleteError.message}`
      );
    } finally {
      setDeletingOrderId('');
    }
  };

  // ==========================================
  // COPY COURIER TRACKING ID
  // ==========================================

  const handleCopyTrackingId = async (order) => {
    if (!order.courierTrackingId) return;

    try {
      await navigator.clipboard.writeText(
        order.courierTrackingId
      );

      setCopiedOrderId(order.id);

      setTimeout(() => {
        setCopiedOrderId('');
      }, 2500);
    } catch (copyError) {
      console.error('Copy tracking ID error:', copyError);

      setError(
        'Could not copy tracking ID. Please copy it manually.'
      );
    }
  };

  // ==========================================
  // AUTH LOADING
  // ==========================================

  if (authLoading) {
    return (
      <div className="page-shell account-page">
        <div className="container account-shell">
          <p>Loading your account...</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // NOT LOGGED IN
  // ==========================================

  if (!user) {
    return (
      <div className="page-shell account-page">
        <div className="container account-shell">
          <p>Please sign in to view your account.</p>
          <Link to="/login">Go to login</Link>
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <div className="page-shell account-page">

      <div className="container account-shell">

        <div className="section-heading">
          <div>
            <p className="eyebrow">Your SKINORA account</p>
            <h1>My account</h1>
          </div>
        </div>

        {error && <p role="alert">{error}</p>}
        {success && <p role="status">{success}</p>}

        <div className="account-grid">

          {/* CUSTOMER PROFILE */}

          <section className="account-panel">
            <h2>Profile</h2>

            <p>{user.email}</p>

            <form
              className="account-form"
              onSubmit={handleProfileSave}
            >
              <label>
                <span>Full name</span>

                <input
                  type="text"
                  value={profile.name}
                  onChange={(event) =>
                    setProfile((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  autoComplete="name"
                  minLength="2"
                  maxLength="120"
                  required
                />
              </label>

              <label>
                <span>Phone number</span>

                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(event) =>
                    setProfile((current) => ({
                      ...current,
                      phone: event.target.value,
                    }))
                  }
                  autoComplete="tel"
                  maxLength="30"
                />
              </label>

              <Button
                type="submit"
                variant="primary"
                disabled={saving || loading}
              >
                {saving ? 'Saving…' : 'Save profile'}
              </Button>
            </form>
          </section>

          {/* CUSTOMER ORDER HISTORY */}

          <section className="account-panel">
            <h2>Order history</h2>

            {ordersLoading && (
              <p>Loading your order history…</p>
            )}

            {!ordersLoading && orders.length === 0 && (
              <p>You have not placed any orders yet.</p>
            )}

            {orders.length > 0 && (
              <div className="account-orders">

                {orders.map((order) => {
                  const courierUrl = getCourierTrackingUrl(order);

                  const hasCourierDetails = Boolean(
                    order.courierCompany &&
                    order.courierTrackingId
                  );

                  const displayOrderId =
                    order.displayOrderId ||
                    order.orderNumber ||
                    order.trackingId;

                  const currentStep = getOrderStepIndex(order.status);

                  const isCancelled =
                    String(order.status || '').toLowerCase() ===
                    'cancelled';

                  return (
                    <article
                      className="account-order"
                      key={order.id}
                    >

                      {/* ORDER HEADER */}

                      <div className="account-order-header">
                        <div>
                          <span className="account-order-label">
                            SKINORA ORDER ID
                          </span>

                          <strong className="account-order-number">
                            {displayOrderId || '—'}
                          </strong>
                        </div>

                        <span className="account-order-date">
                          {formatDate(
                            order.createdAt || order.orderDate
                          )}
                        </span>
                      </div>

                      {/* ORDER STATUS */}

                      <div className="account-order-status">
                        <span>Order status</span>

                        <strong
                          className={`account-status-badge status-${String(
                            order.status || 'Pending'
                          ).toLowerCase()}`}
                        >
                          {order.status || 'Pending'}
                        </strong>
                      </div>

                      {/* ORDER TOTAL */}

                      <p className="account-order-total">
                        Total amount:{' '}
                        <strong>
                          PKR {order.totalAmount ?? 0}
                        </strong>
                      </p>

                      {/* ORDER ITEMS */}

                      <div className="account-order-items">
                        <h4>Ordered products</h4>

                        <ul>
                          {order.items?.map((item, index) => (
                            <li
                              key={
                                item.productId ||
                                item.id ||
                                `${item.name}-${index}`
                              }
                            >
                              {item.name} × {item.quantity}
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* FRIENDLY ORDER TRACKING */}

                      <div className="customer-delivery-card">

                        <div className="customer-delivery-header">
                          <div>
                            <span className="customer-courier-eyebrow">
                              YOUR DELIVERY JOURNEY
                            </span>

                            <h3>Track your order</h3>

                            <p>
                              Stay updated on every step of your delivery.
                            </p>
                          </div>

                          <div className="customer-delivery-icon">
                            <span>↗</span>
                          </div>
                        </div>

                        {isCancelled ? (
                          <div className="customer-delivery-cancelled">
                            <span className="customer-delivery-cancelled-icon">
                              !
                            </span>

                            <div>
                              <strong>
                                This order has been cancelled
                              </strong>

                              <p>
                                Your order is no longer being processed.
                                Please contact SKINORA support if you need assistance.
                              </p>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* DELIVERY PROGRESS */}

                            <div className="customer-delivery-progress">

                              <div className="customer-delivery-progress-heading">
                                <span>Delivery progress</span>

                                <strong>
                                  {order.status || 'Pending'}
                                </strong>
                              </div>

                              <div className="customer-delivery-timeline">

                                {ORDER_STEPS.map((step, index) => {
                                  const isCompleted =
                                    currentStep >= 0 &&
                                    index <= currentStep;

                                  const isCurrent =
                                    index === currentStep;

                                  const stepDate = getOrderStepDate(
                                    order,
                                    step.status
                                  );

                                  return (
                                    <div
                                      className={`customer-timeline-step ${
                                        isCompleted ? 'is-completed' : ''
                                      } ${
                                        isCurrent ? 'is-current' : ''
                                      }`}
                                      key={step.status}
                                    >

                                      <div className="customer-timeline-marker">
                                        <span>
                                          {isCompleted ? '✓' : index + 1}
                                        </span>
                                      </div>

                                      <div className="customer-timeline-content">

                                        <div className="customer-timeline-title-row">
                                          <strong>{step.title}</strong>

                                          {isCurrent && (
                                            <span className="customer-timeline-current">
                                              CURRENT
                                            </span>
                                          )}
                                        </div>

                                        <p>{step.description}</p>

                                        {stepDate && (
                                          <span className="customer-timeline-date">
                                            {stepDate}
                                          </span>
                                        )}

                                      </div>
                                    </div>
                                  );
                                })}

                              </div>
                            </div>

                            {/* COURIER INFORMATION */}

                            {hasCourierDetails ? (
                              <div className="customer-delivery-courier">

                                <div className="customer-delivery-courier-heading">
                                  <div>
                                    <span>YOUR DELIVERY PARTNER</span>
                                    <strong>{order.courierCompany}</strong>
                                  </div>

                                  <span className="customer-delivery-courier-icon">
                                    📦
                                  </span>
                                </div>

                                <div className="customer-delivery-tracking-row">

                                  <div>
                                    <span>Tracking number</span>
                                    <strong>
                                      {order.courierTrackingId}
                                    </strong>
                                  </div>

                                  <button
                                    type="button"
                                    className="customer-copy-tracking"
                                    onClick={() =>
                                      handleCopyTrackingId(order)
                                    }
                                  >
                                    {copiedOrderId === order.id
                                      ? '✓ Copied'
                                      : 'Copy ID'}
                                  </button>

                                </div>

                                {courierUrl && (
                                  <a
                                    href={courierUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="customer-track-parcel-button"
                                  >
                                    Track parcel on courier website
                                    <span>↗</span>
                                  </a>
                                )}

                                <p className="customer-courier-note">
                                  Your courier tracking number can be used
                                  on the courier's official website for
                                  shipment updates.
                                </p>

                              </div>
                            ) : (
                              <div className="customer-delivery-waiting">

                                <span className="customer-delivery-waiting-icon">
                                  📦
                                </span>

                                <div>
                                  <strong>
                                    Courier details coming soon
                                  </strong>

                                  <p>
                                    Your courier information and tracking
                                    number will appear here once your parcel
                                    is dispatched.
                                  </p>
                                </div>

                              </div>
                            )}
                          </>
                        )}

                      </div>

                      {/* ORDER STATUS HISTORY */}

                      {order.statusHistory?.length > 0 && (
                        <details className="account-order-history">
                          <summary>View complete status history</summary>

                          <ul>
                            {order.statusHistory.map(
                              (entry, index) => (
                                <li
                                  key={`${entry.status}-${index}`}
                                >
                                  <strong>{entry.status}</strong>

                                  <span>
                                    {formatDate(
                                      entry.timestamp ||
                                      entry.updatedAt
                                    )}
                                  </span>
                                </li>
                              )
                            )}
                          </ul>
                        </details>
                      )}

                      {/* REMOVE ORDER BUTTON */}

                      <div className="account-order-delete-area">
                        <button
                          type="button"
                          className="account-delete-order-button"
                          onClick={() => handleDeleteOrder(order)}
                          disabled={Boolean(deletingOrderId)}
                        >
                          Remove Order
                        </button>
                      </div>

                    </article>
                  );
                })}

              </div>
            )}

            <Link
              to="/products"
              className="account-shop-link"
            >
              Continue shopping
            </Link>

          </section>

        </div>
      </div>

      {/* REMOVE ORDER CONFIRMATION MODAL */}

      {orderToRemove &&
        createPortal(
          <div
            className="account-confirm-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                closeRemoveModal();
              }
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 2147483647,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              boxSizing: 'border-box',
              background: 'rgba(35, 27, 24, 0.76)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
            }}
          >

            <div
              className="account-confirm-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="remove-order-title"
              onClick={(event) => event.stopPropagation()}
              style={{
                position: 'relative',
                zIndex: 2147483647,
                display: 'block',
                visibility: 'visible',
                opacity: 1,
                width: '100%',
                maxWidth: '455px',
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto',
                boxSizing: 'border-box',
                padding: '38px 34px 28px',
                background: '#faf7f1',
                color: '#352a26',
                border: '1px solid #c5a46d',
                borderRadius: '16px',
                boxShadow: '0 24px 80px rgba(0,0,0,0.35)',
                textAlign: 'center',
              }}
            >

              <div className="account-confirm-icon">
                <span>!</span>
              </div>

              <p className="account-confirm-eyebrow">
                SKINORA ORDER MANAGEMENT
              </p>

              <h2 id="remove-order-title">
                Remove this order?
              </h2>

              <p className="account-confirm-description">
                Are you sure you want to remove this order from your account?
              </p>

              <div className="account-confirm-notice">
                <span>ⓘ</span>

                <p>
                  This order will disappear from your order history.
                  Its record will remain securely stored with SKINORA
                  for administration and delivery purposes.
                </p>
              </div>

              {removeError && (
                <p
                  role="alert"
                  className="account-confirm-error"
                >
                  {removeError}
                </p>
              )}

              <div className="account-confirm-actions">

                <button
                  type="button"
                  className="account-confirm-cancel"
                  onClick={closeRemoveModal}
                  disabled={Boolean(deletingOrderId)}
                >
                  Keep Order
                </button>

                <button
                  type="button"
                  className="account-confirm-remove"
                  onClick={confirmRemoveOrder}
                  disabled={Boolean(deletingOrderId)}
                >
                  {deletingOrderId
                    ? 'Removing...'
                    : 'Yes, Remove Order'}
                </button>

              </div>

              <p className="account-confirm-footer">
                This action only hides the order from your account.
              </p>

            </div>
          </div>,
          document.body
        )}

    </div>
  );
};

export default Account;


import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import Button from '../Components/Button';
import ProductCard from '../Components/ProductCard';
import { useStore } from '../context/StoreContextValue';
import { useAuth } from '../context/AuthContextValue';
import { getProductPrice } from '../services/products';
import { getCustomerProfile } from '../services/authService';

import {
  submitProductReview,
  listenToApprovedReviews,
} from '../services/reviews';

import './ProductDetails.css';

const ProductDetails = () => {
  const { id } = useParams();

  const { products, productsLoading, productsError, addToCart } = useStore();
  const { customerUser } = useAuth();

  const [quantity, setQuantity] = useState(1);

  // REVIEW STATES
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');

  const [customerProfile, setCustomerProfile] = useState(null);

  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewError, setReviewError] = useState('');

  // FIND PRODUCT
  const product = useMemo(
    () => products.find(
      (item) => item.id === id && item.status !== 'inactive'
    ),
    [id, products]
  );

  // LOAD CUSTOMER PROFILE
  useEffect(() => {
    let active = true;

    if (!customerUser) {
      setCustomerProfile(null);
      return () => {
        active = false;
      };
    }

    const loadProfile = async () => {
      try {
        const profile = await getCustomerProfile(customerUser.uid);

        if (active) {
          setCustomerProfile(profile);
        }
      } catch (error) {
        console.error('Customer profile loading error:', error);

        if (active) {
          setCustomerProfile(null);
        }
      }
    };

    loadProfile();

    return () => {
      active = false;
    };
  }, [customerUser]);

  // LISTEN TO APPROVED REVIEWS
  useEffect(() => {
    if (!id) return;

    setReviewsLoading(true);
    setReviewsError('');

    const unsubscribe = listenToApprovedReviews(
      id,
      (data) => {
        setReviews(data);
        setReviewsLoading(false);
      },
      (error) => {
        console.error('Reviews loading error:', error);
        setReviewsError('Unable to load reviews right now.');
        setReviewsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [id]);

  // SUBMIT REVIEW
  const handleReviewSubmit = async (event) => {
    event.preventDefault();

    setReviewMessage('');
    setReviewError('');

    if (!customerUser) {
      setReviewError('Please log in to submit a review.');
      return;
    }

    const customerName =
      customerProfile?.name ||
      customerUser.displayName ||
      customerUser.email?.split('@')[0] ||
      'Customer';

    try {
      setReviewSubmitting(true);

      await submitProductReview({
        productId: product.id,
        productName: product.name,
        customerName,
        rating,
        reviewText,
      });

      setReviewText('');
      setRating(5);

      setReviewMessage(
        'Thank you! Your review has been submitted and is waiting for approval.'
      );
    } catch (error) {
      console.error('Review submission error:', error);

      setReviewError(
        error.message || 'Unable to submit your review. Please try again.'
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  // AVERAGE RATING
  const averageRating = reviews.length
    ? (
        reviews.reduce((total, review) => total + review.rating, 0) /
        reviews.length
      ).toFixed(1)
    : '0.0';

  // RELATED PRODUCTS
  const relatedProducts = product
    ? products
        .filter(
          (item) =>
            item.category === product.category &&
            item.id !== product.id
        )
        .slice(0, 3)
    : [];

  // DATE FORMAT
  const formatReviewDate = (timestamp) => {
    if (!timestamp?.toDate) return 'Recently';

    return timestamp.toDate().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // LOADING
  if (productsLoading) {
    return (
      <main className="page-shell">
        <p className="container">Loading product…</p>
      </main>
    );
  }

  // PRODUCT NOT FOUND
  if (!product) {
    return (
      <div className="page-shell empty-product-state">
        <div className="container">
          <h2>{productsError || 'Product not found.'}</h2>
          <Link to="/products" className="back-link">
            Return to products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell product-details-page">

      {/* PRODUCT DETAILS */}
      <div className="container product-details-shell">

        <div className="product-visual-card">
          <img
            src={product.imageUrl}
            alt={product.name}
            className="product-visual"
          />
        </div>

        <div className="product-info-card">

          <p className="eyebrow">{product.category}</p>

          <h1>{product.name}</h1>

          <p className="product-price-detail">
            PKR {getProductPrice(product)}

            {getProductPrice(product) < product.price && (
              <del> PKR {product.price}</del>
            )}
          </p>

          <p className="product-description-detail">
            {product.description}
          </p>

          {/* PRODUCT RATING SUMMARY */}
          <div className="product-rating-summary">
            <div className="rating-summary-stars">
              {'★'.repeat(Math.round(Number(averageRating)))}
              {'☆'.repeat(5 - Math.round(Number(averageRating)))}
            </div>

            <strong>{averageRating}/5</strong>

            <span>
              ({reviews.length}{' '}
              {reviews.length === 1 ? 'review' : 'reviews'})
            </span>
          </div>

          {/* QUANTITY */}
          <div className="quantity-row">
            <label htmlFor="quantity">Quantity</label>

            <div className="quantity-box">
              <button
                type="button"
                onClick={() =>
                  setQuantity((current) => Math.max(1, current - 1))
                }
              >
                -
              </button>

              <span id="quantity">{quantity}</span>

              <button
                type="button"
                onClick={() =>
                  setQuantity((current) =>
                    Math.min(current + 1, product.stock, 99)
                  )
                }
                disabled={quantity >= product.stock}
              >
                +
              </button>
            </div>
          </div>

          {/* ACTIONS */}
          <div className="details-actions">
            <Button
              onClick={() => addToCart(product, quantity)}
              variant="primary"
              disabled={product.stock <= 0}
            >
              {product.stock <= 0 ? 'Out of stock' : 'Add to Cart'}
            </Button>

            <Link to="/products">
              <Button variant="secondary">
                Continue Shopping
              </Button>
            </Link>
          </div>

          {/* PRODUCT META */}
          <div className="product-meta-list">
            <div>
              <span>Product ID</span>
              <strong>{product.id}</strong>
            </div>

            <div>
              <span>In Stock</span>
              <strong>{product.stock}</strong>
            </div>
          </div>

        </div>
      </div>

      {/* CUSTOMER REVIEWS SECTION */}
      <section className="section product-reviews-section">
        <div className="container">

          <div className="section-heading">
            <div>
              <p className="eyebrow">Customer Feedback</p>
              <h2>Customer Reviews</h2>
              <p className="reviews-subtitle">
                Discover what customers think about this product.
              </p>
            </div>
          </div>

          {/* RATING OVERVIEW */}
          <div className="reviews-overview">

            <div className="reviews-average-box">
              <strong>{averageRating}</strong>

              <div className="rating-summary-stars">
                {'★'.repeat(Math.round(Number(averageRating)))}
                {'☆'.repeat(5 - Math.round(Number(averageRating)))}
              </div>

              <span>
                Based on {reviews.length}{' '}
                {reviews.length === 1 ? 'review' : 'reviews'}
              </span>
            </div>

            <div className="reviews-overview-text">
              <h3>Real experiences, honest opinions</h3>
              <p>
                Read feedback from customers who have shared their
                experience with this product.
              </p>
            </div>

          </div>

          {/* REVIEW FORM */}
          <div className="review-form-card">

            <div className="review-form-heading">
              <p className="eyebrow">Share Your Experience</p>
              <h3>Write a Review</h3>
            </div>

            {customerUser ? (
              <form onSubmit={handleReviewSubmit}>

                <div className="review-rating-input">
                  <label>Your Rating</label>

                  <div className="review-select-stars">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={
                          star <= rating
                            ? 'review-star active'
                            : 'review-star'
                        }
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                      >
                        ★
                      </button>
                    ))}
                  </div>

                  <span className="selected-rating-text">
                    {rating} out of 5 stars
                  </span>
                </div>

                <div className="review-text-input">
                  <label htmlFor="reviewText">
                    Your Review
                  </label>

                  <textarea
                    id="reviewText"
                    value={reviewText}
                    onChange={(event) =>
                      setReviewText(event.target.value)
                    }
                    placeholder="Share your experience with this product..."
                    rows="5"
                    minLength="3"
                    maxLength="1000"
                    required
                  />

                  <span className="review-character-count">
                    {reviewText.length}/1000 characters
                  </span>
                </div>

                {reviewError && (
                  <p className="review-error-message">
                    {reviewError}
                  </p>
                )}

                {reviewMessage && (
                  <p className="review-success-message">
                    {reviewMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className="review-submit-button"
                  disabled={reviewSubmitting || reviewText.trim().length < 3}
                >
                  {reviewSubmitting
                    ? 'Submitting Review...'
                    : 'Submit Review'}
                </button>

              </form>
            ) : (
              <div className="review-login-message">
                <p>Please log in to share your experience.</p>

                <Link to="/login" className="review-login-link">
                  Login to Write a Review
                </Link>
              </div>
            )}

          </div>

          {/* APPROVED REVIEWS */}
          <div className="approved-reviews-container">

            <div className="approved-reviews-heading">
              <h3>What Our Customers Say</h3>
              <span>{reviews.length} Reviews</span>
            </div>

            {reviewsLoading ? (
              <p className="reviews-loading">
                Loading customer reviews...
              </p>
            ) : reviewsError ? (
              <p className="review-error-message">
                {reviewsError}
              </p>
            ) : reviews.length > 0 ? (

              <div className="approved-reviews-list">

                {reviews.map((review) => (
                  <article
                    className="customer-review-card"
                    key={review.id}
                  >

                    <div className="customer-review-top">

                      <div className="customer-review-avatar">
                        {review.customerName?.charAt(0)?.toUpperCase() || 'C'}
                      </div>

                      <div className="customer-review-customer">
                        <h4>{review.customerName}</h4>

                        <span>
                          {formatReviewDate(review.createdAt)}
                        </span>
                      </div>

                      <div className="customer-review-stars">
                        {'★'.repeat(review.rating)}
                        {'☆'.repeat(5 - review.rating)}
                      </div>

                    </div>

                    <p className="customer-review-text">
                      {review.reviewText}
                    </p>

                  </article>
                ))}

              </div>

            ) : (
              <div className="no-reviews-message">
                <div className="no-reviews-icon">☆</div>
                <h3>No Reviews Yet</h3>
                <p>
                  Be the first customer to share your experience
                  with this product.
                </p>
              </div>
            )}

          </div>

        </div>
      </section>

      {/* RELATED PRODUCTS */}
      <section className="section related-products">
        <div className="container">

          <div className="section-heading">
            <div>
              <p className="eyebrow">You may also like</p>
              <h2>Related products</h2>
            </div>
          </div>

          {relatedProducts.length > 0 ? (
            <div className="product-grid product-grid-3">
              {relatedProducts.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                />
              ))}
            </div>
          ) : (
            <p className="muted-copy">
              More product recommendations coming soon.
            </p>
          )}

        </div>
      </section>

    </div>
  );
};

export default ProductDetails;

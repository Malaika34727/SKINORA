
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  doc,
  where,
} from 'firebase/firestore';

import {
  auth,
  db,
  superAdminAuth,
  superAdminDb,
} from '../firebase';

// ==========================================
// CUSTOMER: SUBMIT PRODUCT REVIEW
// ==========================================

export const submitProductReview = async ({
  productId,
  productName,
  customerName,
  rating,
  reviewText,
}) => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error('Please log in to submit a review.');
  }

  const name = customerName.trim();
  const text = reviewText.trim();

  if (!productId || !productName) {
    throw new Error('Product information is missing.');
  }

  if (name.length < 2 || name.length > 120) {
    throw new Error('Name must be between 2 and 120 characters.');
  }

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Please select a rating between 1 and 5.');
  }

  if (text.length < 3 || text.length > 1000) {
    throw new Error('Review must contain 3 to 1000 characters.');
  }

  await addDoc(collection(db, 'PRODUCT_REVIEWS'), {
    productId,
    productName,
    customerUid: user.uid,
    customerName: name,
    customerEmail: user.email,
    rating,
    reviewText: text,
    status: 'Pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

// ==========================================
// CUSTOMER: LIST APPROVED REVIEWS
// ==========================================

export const listenToApprovedReviews = (
  productId,
  onNext,
  onError
) => {
  const reviewsQuery = query(
    collection(db, 'PRODUCT_REVIEWS'),
    where('productId', '==', productId),
    where('status', '==', 'Approved')
  );

  return onSnapshot(
    reviewsQuery,
    (snapshot) => {
      const reviews = snapshot.docs.map((reviewDoc) => ({
        id: reviewDoc.id,
        ...reviewDoc.data(),
      }));

      // Sort reviews by latest date first
      reviews.sort((a, b) => {
        const dateA = a.createdAt?.toMillis?.() || 0;
        const dateB = b.createdAt?.toMillis?.() || 0;

        return dateB - dateA;
      });

      onNext(reviews);
    },
    (error) => {
      console.error(
        'Approved reviews Firestore error:',
        error.code,
        error.message
      );

      if (onError) {
        onError(error);
      }
    }
  );
};

// ==========================================
// CUSTOMER: LIST OWN REVIEWS
// ==========================================

export const listenToMyReviews = (
  customerUid,
  onNext,
  onError
) => {
  const reviewsQuery = query(
    collection(db, 'PRODUCT_REVIEWS'),
    where('customerUid', '==', customerUid),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    reviewsQuery,
    (snapshot) => {
      const reviews = snapshot.docs.map((reviewDoc) => ({
        id: reviewDoc.id,
        ...reviewDoc.data(),
      }));

      onNext(reviews);
    },
    onError
  );
};

// ==========================================
// ADMIN: LIST ALL PRODUCT REVIEWS
// ==========================================

export const listenToAllProductReviews = (
  onNext,
  onError
) => {
  const reviewsQuery = query(
    collection(superAdminDb, 'PRODUCT_REVIEWS'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    reviewsQuery,
    (snapshot) => {
      const reviews = snapshot.docs.map((reviewDoc) => ({
        id: reviewDoc.id,
        ...reviewDoc.data(),
      }));

      onNext(reviews);
    },
    onError
  );
};

// ==========================================
// ADMIN: APPROVE OR REJECT REVIEW
// ==========================================

export const moderateProductReview = async (
  reviewId,
  status
) => {
  if (!reviewId) {
    throw new Error('Review ID is missing.');
  }

  if (!['Approved', 'Rejected'].includes(status)) {
    throw new Error('Invalid review status.');
  }

  const superAdmin = superAdminAuth.currentUser;

  if (
    !superAdmin ||
    superAdmin.uid !== 'sDbSHVhgrmcPfLv0PJP2QDfLKFp1'
  ) {
    throw new Error('Super Admin authentication is required.');
  }

  await updateDoc(
    doc(superAdminDb, 'PRODUCT_REVIEWS', reviewId),
    {
      status,
      moderatedAt: serverTimestamp(),
      moderatedBy: superAdmin.uid,
      updatedAt: serverTimestamp(),
    }
  );
};

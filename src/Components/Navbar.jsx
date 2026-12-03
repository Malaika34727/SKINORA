
import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';

import { useAuth } from '../context/AuthContextValue';
import { useStore } from '../context/StoreContextValue';
import { logoImage } from '../data/products';
import { signOutCustomer } from '../services/authService';

import './Navbar.css';

const navItems = [
  { label: 'Home', to: '/' },
  { label: 'Products', to: '/products' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

const Navbar = () => {
  const { cartItems } = useStore();

  // Customer and admin sessions are separate.
  const { user, customerUser, isAdmin } = useAuth();

  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  // Only show customer account for an authenticated customer.
  const isCustomerLoggedIn = Boolean(customerUser) && !isAdmin;

  const closeMenu = () => setMenuOpen(false);

  // CUSTOMER LOGOUT
  const handleLogout = async () => {
    setLogoutError('');

    try {
      await signOutCustomer();

      closeMenu();

      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(
        `Could not sign out: ${error.message}`
      );
    }
  };

  // SCROLL EFFECT
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };

    window.addEventListener('scroll', handleScroll, {
      passive: true,
    });

    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // NAVIGATION LINKS
  const renderLinks = () =>
    navItems.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={closeMenu}
        className={({ isActive }) =>
          `nav-link ${isActive ? 'active' : ''}`
        }
      >
        {item.label}
      </NavLink>
    ));

  return (
    <header
      className={`site-header ${
        isScrolled ? 'is-scrolled' : ''
      }`}
    >
      <div className="container navbar-shell">

        {/* BRAND LOGO */}
        <Link
          to="/"
          className="brand"
          aria-label="SKINORA homepage"
          onClick={closeMenu}
        >
          <img
            src={logoImage}
            alt="SKINORA logo"
            className="brand-logo"
          />

          <div className="brand-copy">
            <span className="brand-name">SKINORA</span>
            <span className="brand-tag">
              YOUR SKIN, YOUR GLOW
            </span>
          </div>
        </Link>

        {/* DESKTOP NAVIGATION */}
        <nav
          className="main-nav"
          aria-label="Main navigation"
        >
          {renderLinks()}
        </nav>

        {/* DESKTOP ACTIONS */}
        <div className="nav-actions">

          {isCustomerLoggedIn ? (
            <>
              <Link
                to="/account"
                className="nav-button ghost-button"
              >
                My Account
              </Link>

              <button
                type="button"
                className="nav-button ghost-button"
                onClick={handleLogout}
              >
                Log out
              </button>
            </>
          ) : !user && !isAdmin ? (
            <Link
              to="/login"
              className="nav-button ghost-button"
            >
              Login
            </Link>
          ) : null}

          {/* CART */}
          <Link
            to="/cart"
            className="cart-pill"
            aria-label="View cart"
          >
            <ShoppingBag
              size={17}
              strokeWidth={1.7}
              aria-hidden="true"
            />

            <span>Cart</span>

            <strong>{cartItems}</strong>
          </Link>

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={
              menuOpen
                ? 'Close navigation menu'
                : 'Open navigation menu'
            }
            aria-expanded={menuOpen}
            onClick={() =>
              setMenuOpen((open) => !open)
            }
          >
            {menuOpen ? (
              <X size={21} />
            ) : (
              <Menu size={21} />
            )}
          </button>

        </div>
      </div>

      {/* MOBILE NAVIGATION */}
      <nav
        className={`mobile-nav ${
          menuOpen ? 'open' : ''
        }`}
        aria-label="Mobile navigation"
      >
        {renderLinks()}

        {isCustomerLoggedIn ? (
          <>
            <Link
              to="/account"
              className="mobile-nav-link"
              onClick={closeMenu}
            >
              My Account
            </Link>

            <button
              type="button"
              className="mobile-nav-link"
              onClick={handleLogout}
            >
              Log out
            </button>
          </>
        ) : !user && !isAdmin ? (
          <Link
            to="/login"
            className="mobile-nav-link"
            onClick={closeMenu}
          >
            Login
          </Link>
        ) : null}
      </nav>

      {/* LOGOUT ERROR */}
      {logoutError && (
        <p className="container" role="alert">
          {logoutError}
        </p>
      )}

    </header>
  );
};

export default Navbar;

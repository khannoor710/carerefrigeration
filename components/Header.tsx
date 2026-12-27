import { useState, useEffect } from 'react';
import { Menu, X, Phone, Snowflake } from 'lucide-react';
import { APP_CONFIG } from '../config/app.config';
export const phone = APP_CONFIG.company.phone;
export const tel = 'tel:' + phone.replaceAll(' ', '');
export const links = [
  ['home', 'Home'],
  ['services', 'Services'],
  ['booking', 'Book'],
  ['amc', 'AMC'],
  ['gallery', 'Gallery'],
  ['testimonials', 'Reviews'],
  ['contact', 'Contact'],
];
export function Brand({ close }: { close?: () => void }) {
  return (
    <a onClick={close} href="/" className="brand">
      <Snowflake size={44} strokeWidth={2.3} />
      <span>
        Care<small>Refrigeration</small>
      </span>
    </a>
  );
}
export default function Header() {
  const [open, toggle] = useState(false);
  const close = () => toggle(false);
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  return (
    <header>
      <div className="wrap bar">
        <Brand close={close} />
        <nav className={open ? 'opened' : ''}>
          {links.map(([id, label]) => (
            <a
              onClick={close}
              key={id}
              href={id === 'home' ? '/' : id === 'amc' ? '/annual-maintenance-contract' : '#' + id}
            >
              {label}
            </a>
          ))}
        </nav>
        <a onClick={close} aria-label={'Call ' + phone} className="btn contact" href={tel}>
          <Phone size={18} />
          {phone}
        </a>
        <button
          className="burger"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

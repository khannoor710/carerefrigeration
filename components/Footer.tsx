import { whatsapp } from '../config/links';
import { Brand, links, tel, phone } from './Header';
import { APP_CONFIG } from '../config/app.config';
import { Phone, CalendarDays } from 'lucide-react';
const email = APP_CONFIG.company.email;
export default function Footer({ service, area }: { service: string; area: string }) {
  return (
    <>
      <footer>
        <div className="wrap">
          <Brand />
          <div>
            {links.slice(1).map(([id, label]) => (
              <a key={id} href={id === 'amc' ? '/annual-maintenance-contract' : '#' + id}>
                {label}
              </a>
            ))}
          </div>
          <div>
            <a href={tel}>{phone}</a>
            <a href={'mailto:' + email}>{email}</a>Mumbai, India
          </div>
        </div>
      </footer>
      <a
        className="chat"
        aria-label="Chat on WhatsApp"
        target="_blank"
        rel="noreferrer"
        href={whatsapp(service, area)}
      >
        <svg width="32" viewBox="0 0 32 32" fill="white">
          <path fill="none" stroke="white" strokeWidth="2.3" d="M5 23A13 13 0 1 1 10 28L3 30Z" />
          <path d="M10 9q2-1 3 2l1 2-2 2q1 3 5 5l2-2 4 2q1 4-4 4-9-2-11-11 0-3 2-4" />
        </svg>
      </a>
      <div className="dock">
        <a href={tel}>
          <Phone />
          Call Now
        </a>
        <a href="#booking">
          <CalendarDays />
          Request a call
        </a>
      </div>
    </>
  );
}

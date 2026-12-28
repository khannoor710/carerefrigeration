import { ArrowUpRight } from 'lucide-react';
import { BUSINESS } from '../config/business';
export default function Testimonials() {
  return (
    <section className="tint" id="testimonials">
      <div className="wrap blockspace feedback">
        <div>
          <div className="eyebrow">Customer reviews</div>
          <h2>See what Mumbai customers say</h2>
          <p>Read reviews or share your experience on our Google Business Profile.</p>
        </div>
        <a className="btn" href={BUSINESS.mapHref} target="_blank" rel="noreferrer">
          Reviews on Google
          <ArrowUpRight />
        </a>
      </div>
    </section>
  );
}

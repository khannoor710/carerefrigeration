import { TESTIMONIALS } from '../constants';
export default function Testimonials() {
  return (
    <section className="tint" id="testimonials">
      <div className="wrap blockspace">
        <div className="eyebrow">Reviews</div>
        <h2>What our customers say</h2>
        <div className="quotes">
          {TESTIMONIALS.map(t => (
            <blockquote key={t.name}>
              <p>“{t.quote}”</p>
              <strong>{t.name}</strong>
              {t.location}
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  );
}

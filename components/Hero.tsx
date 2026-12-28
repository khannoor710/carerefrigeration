import { CalendarDays, Phone, MapPin, BadgeCheck, Clock3, ShieldCheck } from 'lucide-react';
import { tel } from './Header';
export default function Hero() {
  return (
    <section id="home">
      <img
        src="/technician.webp"
        fetchPriority="high"
        alt="Technician servicing a split air conditioner"
      />
      <div className="wrap lead">
        <div className="location">
          <MapPin size={16} />
          Serving Mumbai
        </div>
        <h1>
          Expert appliance
          <br />
          repair <span>at home.</span>
        </h1>
        <p>
          Fast, reliable repairs for ACs, refrigerators, washing machines and more across Mumbai.
        </p>
        <div className="actions">
          <a href="#booking" className="btn">
            <CalendarDays />
            Book a Repair
          </a>
          <a className="btn outline" href={tel}>
            <Phone />
            Call Now
          </a>
        </div>
        <div className="trust">
          <span>
            <Clock3 />
            Same-day service
          </span>
          <span>
            <BadgeCheck />
            Expert technicians
          </span>
          <span>
            <ShieldCheck />
            Genuine parts
          </span>
        </div>
      </div>
    </section>
  );
}

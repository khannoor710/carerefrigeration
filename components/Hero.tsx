import {
  CalendarDays,
  MapPin,
  MessageCircle,
  Clock3,
  ClipboardCheck,
  House,
  ChevronRight,
} from 'lucide-react';
import { catalog } from '../config/catalog';
import { whatsapp } from '../config/links';
export default function Hero({
  service,
  area,
}: {
  service?: (typeof catalog)[number];
  area: string;
}) {
  return (
    <section id="home" className={service ? 'specific' : ''}>
      {!service && (
        <img
          src="/technician.webp"
          fetchPriority="high"
          alt="Technician servicing a split air conditioner"
        />
      )}
      <div className="wrap lead">
        <div>
          {service ? (
            <a className="crumb" href="/#services">
              All services <ChevronRight size={16} /> {area}
            </a>
          ) : (
            <div className="location">
              <MapPin size={16} /> Serving Mumbai
            </div>
          )}
          <h1>
            {service ? (
              <>
                {service.heading} <span>in {area}</span>
              </>
            ) : (
              <>
                Expert appliance
                <br />
                repair <span>at home.</span>
              </>
            )}
          </h1>
          <p>
            {service?.intro ||
              'AC, refrigerator and washing machine repairs across Mumbai. Tell us what’s wrong and we’ll call to arrange a visit.'}
          </p>
          <div className="actions">
            <a href="#booking" className="btn">
              <CalendarDays />
              Request a call
            </a>
            <a
              className="btn messageBtn"
              href={whatsapp(service?.name, area)}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle />
              WhatsApp
            </a>
          </div>
          {!service && (
            <div className="trust">
              <span>
                <Clock3 />
                Open Sundays
              </span>
              <span>
                <House />
                Home visits
              </span>
              <span>
                <ClipboardCheck />
                Estimate first
              </span>
            </div>
          )}
        </div>
        {service && (
          <aside className="serviceAside">
            <div className="eyebrow">Before you call</div>
            <h2>{service.short === 'Maintenance' ? 'Choose a plan type' : 'Common issues'}</h2>
            <ul>
              {service.issues.map(issue => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
            <p>{service.tip}</p>
          </aside>
        )}
      </div>
    </section>
  );
}

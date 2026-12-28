import { BUSINESS } from '../config/business';
import { MapPin, Clock, ArrowUpRight, MessagesSquare } from 'lucide-react';
import { whatsapp } from '../config/links';
export default function Contact({ service }: { service: string }) {
  return (
    <section className="tint" id="contact">
      <div className="wrap blockspace split">
        <div>
          <div className="eyebrow">Visit planning</div>
          <h2>How much will it cost?</h2>
          <p>
            Ask for the inspection charge for your locality before arranging a visit. Repair costs
            depend on the fault, labour and parts.
          </p>
          <p>
            Request an itemised estimate and confirm any warranty on parts and labour before you
            approve the work.
          </p>
          <a className="textlink" href={whatsapp(service)} target="_blank" rel="noreferrer">
            <MessagesSquare size={18} />
            Ask about charges
          </a>
        </div>
        <div className="contactBox">
          <h3>Care Refrigeration</h3>
          <div>
            <MapPin />
            <p>{BUSINESS.address}</p>
          </div>
          <div>
            <Clock />
            <p>
              Mon–Sat &nbsp; {BUSINESS.weekdayHours}
              <br />
              Sunday &nbsp; {BUSINESS.sundayHours}
            </p>
          </div>
          <a href={BUSINESS.mapHref} className="textlink" target="_blank" rel="noreferrer">
            Find us on Google <ArrowUpRight size={17} />
          </a>
        </div>
      </div>
    </section>
  );
}

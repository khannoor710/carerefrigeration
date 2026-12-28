import {
  AirVent,
  Refrigerator,
  WashingMachine,
  Microwave,
  Heater,
  GlassWater,
  ArrowUpRight,
  CalendarDays,
} from 'lucide-react';
import { catalog } from '../config/catalog';
export const icons = [
  AirVent,
  Refrigerator,
  WashingMachine,
  Microwave,
  Heater,
  GlassWater,
  CalendarDays,
];
export default function Services() {
  return (
    <section id="services" className="wrap blockspace">
      <div className="eyebrow">Our services</div>
      <h2>What needs fixing?</h2>
      <div className="tiles">
        {catalog.slice(0, 6).map(({ slug, short }, i) => {
          const Icon = icons[i];
          return (
            <a href={'/' + slug} key={slug}>
              <Icon size={45} strokeWidth={1.55} />
              {short}
              <ArrowUpRight size={17} />
            </a>
          );
        })}
      </div>
      <p className="nearby">
        In Andheri West? <a href="/ac-repair-andheri-west">AC repair</a> ·{' '}
        <a href="/washing-machine-repair-andheri-west">Washing machine repair</a>
      </p>
    </section>
  );
}

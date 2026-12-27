import {
  AirVent,
  Refrigerator,
  WashingMachine,
  Microwave,
  Heater,
  GlassWater,
  ArrowUpRight,
} from 'lucide-react';
import { SERVICES } from '../constants';
const items = [
  ['Air Conditioner', AirVent, 2],
  ['Refrigerator', Refrigerator, 0],
  ['Washing Machine', WashingMachine, 1],
  ['Microwave', Microwave, 3],
  ['Geyser', Heater, 4],
  ['Water Purifier', GlassWater, 5],
] as const;
export default function Services({ choose }: { choose: (value: string) => void }) {
  return (
    <section id="services" className="wrap blockspace">
      <div className="eyebrow">Our services</div>
      <h2>What needs fixing?</h2>
      <div className="tiles">
        {items.map(([name, Icon, i]) => (
          <a href="#booking" key={name} onClick={() => choose(SERVICES[i].title)}>
            <Icon size={48} strokeWidth={1.55} />
            {name}
            <ArrowUpRight size={17} />
          </a>
        ))}
      </div>
    </section>
  );
}

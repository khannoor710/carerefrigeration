import { WHY_CHOOSE_US_POINTS } from '../constants';
export default function WhyChooseUs() {
  return (
    <section id="why-us" className="tint">
      <div className="wrap blockspace split">
        <div>
          <div className="eyebrow">Why choose us</div>
          <h2>Local experts for your home</h2>
          {WHY_CHOOSE_US_POINTS.map(({ title, description }) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <div className="steps">
          <h3>How it works</h3>
          {[
            'Choose your appliance and describe the issue.',
            'We call you to arrange a home visit.',
            'A technician checks the appliance, explains the issue and carries out the agreed repair.',
          ].map((s, i) => (
            <p key={i}>
              <b>{i + 1}</b>
              {s}
            </p>
          ))}
          <a className="btn" href="#booking">
            Request a visit
          </a>
        </div>
      </div>
    </section>
  );
}

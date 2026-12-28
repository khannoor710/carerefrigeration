export default function Amc({ choose }: { choose: (value: string) => void }) {
  return (
    <section id="amc">
      <div className="wrap blockspace">
        <h2>Annual maintenance plans</h2>
        <p>Get scheduled check-ups, priority service and discounts on repairs and parts.</p>
        <a className="btn" href="#booking" onClick={() => choose('Annual maintenance plan')}>
          Enquire about AMC
        </a>
      </div>
    </section>
  );
}

import Header from './components/Header';
import Hero from './components/Hero';
import Services from './components/Services';
import WhyChooseUs from './components/WhyChooseUs';
import Testimonials from './components/Testimonials';
import BookingForm from './components/BookingForm';
import Gallery from './components/Gallery';
import Footer from './components/Footer';
import Amc from './components/Amc';
import AdminPage from './components/AdminPage';
import ErrorBoundary from './components/ErrorBoundary';
import Contact from './components/Contact';
import { pages } from './config/catalog';
export default function App({ path }: { path: string }) {
  const slug = path.replace(/^\/|\/$/g, '');
  if (slug === 'admin')
    return (
      <ErrorBoundary>
        <AdminPage />
      </ErrorBoundary>
    );
  const service = pages.find(item => item.slug === slug);
  const area = service && 'area' in service ? String(service.area) : 'Mumbai';
  const form = <BookingForm service={service?.name || ''} area={area === 'Mumbai' ? '' : area} />;
  return (
    <ErrorBoundary>
      <div className="site">
        <Header />
        <main>
          <Hero service={service} area={area} />
          {!service && <Services />}
          {form}
          <Contact service={service?.name || ''} />
          {service && <Services />}
          <WhyChooseUs />
          {service?.short !== 'Maintenance' && <Amc />}
          <Gallery />
          <Testimonials />
          <section className="wrap blockspace faq" id="faq">
            <div className="eyebrow">Before you book</div>
            <h2>Frequently asked questions</h2>
            {service && (
              <details open>
                <summary>{service.question}</summary>
                {service.answer}
              </details>
            )}
            <details>
              <summary>Which areas do you cover?</summary>We serve Mumbai, including Andheri, Bandra
              and Juhu. Send your locality or PIN code to check coverage.
            </details>
            <details>
              <summary>Can I get a visit today?</summary>Call to check availability. We aim to
              return callback requests within 2–3 business hours. Your visit is confirmed by phone.
            </details>
            <details>
              <summary>Which brands do you repair?</summary>Send us the brand and model number so we
              can confirm service and parts availability for your appliance.
            </details>
            <details>
              <summary>How are my details used?</summary>
              Your contact details and optional appliance photo go to our team to arrange service.
              We count page views and contact clicks and keep a traffic source label with each
              enquiry to understand which channels bring in work.
            </details>
          </section>
        </main>
        <Footer service={service?.name || ''} area={area} />
      </div>
    </ErrorBoundary>
  );
}

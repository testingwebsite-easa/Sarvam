import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useFestivalData } from '../context/FestivalDataContext';
import { festivalConfig } from '../config/festivalConfig';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import MagneticButton from '../components/common/MagneticButton';

export default function EventDetailsPage() {
  const { slug } = useParams();
  const { events } = useFestivalData();
  const event = events.find((e) => e.slug === slug || e.id === slug);

  if (!event) {
    return (
      <PageTransition>
        <RouteMeta title="Event Not Found" />
        <div className="relative z-10 flex min-h-[75vh] flex-col items-center justify-center px-4 pt-24 text-center">
          <span className="font-mono-tech text-xs tracking-widest text-[#FF287B] uppercase">
            Unknown Competition Slug
          </span>
          <h1 className="font-display mt-3 text-4xl font-extrabold text-[#FFF4E4] sm:text-5xl">
            Event Not Found
          </h1>
          <p className="mt-3 max-w-md text-sm text-[#B6AEBD]">
            The requested competition slug does not match an active SARVAM 2027 track.
          </p>
          <Link
            to="/events"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-6 py-3 font-display text-xs font-extrabold text-[#09090F] uppercase"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to All Events</span>
          </Link>
        </div>
      </PageTransition>
    );
  }

  const related = events
    .filter((e) => e.id !== event.id && e.category === event.category)
    .slice(0, 3);

  const eventSchema = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: `${event.title} — SARVAM 2027 Coimbatore`,
    description: event.description,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    organizer: {
      '@type': 'CollegeOrUniversity',
      name: festivalConfig.brand.institution,
      url: festivalConfig.contact.officialWebsite,
    },
    location: {
      '@type': 'Place',
      name: `${event.venue} — EASA College of Engineering and Technology (Autonomous)`,
      address: {
        '@type': 'PostalAddress',
        streetAddress: festivalConfig.seo.geo.streetAddress,
        addressLocality: festivalConfig.seo.geo.locality,
        addressRegion: festivalConfig.seo.geo.state,
        postalCode: festivalConfig.seo.geo.postalCode,
        addressCountry: festivalConfig.seo.geo.country,
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: festivalConfig.seo.geo.latitude,
        longitude: festivalConfig.seo.geo.longitude,
      },
    },
  };

  return (
    <PageTransition>
      <RouteMeta
        title={`${event.title} · Coimbatore`}
        description={`${event.title} at SARVAM 2027, EASA College of Engineering and Technology (Autonomous), Navakkarai, Coimbatore — ${event.description}`}
        keywords={[
          `${event.title} Coimbatore`,
          `${event.title} college competition Tamil Nadu`,
          `${event.category} SARVAM 2027`,
          'EASA College Coimbatore',
        ]}
        schema={eventSchema}
      />

      <article className="relative z-10 pt-20 pb-24">
        {/* Full-Width Event-Specific Banner */}
        <div className="relative h-[46vh] min-h-[360px] w-full overflow-hidden border-b border-[#FFF4E4]/15 bg-[#09090F] sm:h-[56vh]">
          <img
            src={event.image}
            alt={event.title}
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090F] via-[#09090F]/55 to-[#09090F]/35" />

          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-[1440px] px-4 pb-10 sm:px-8 lg:px-14">
            <Link
              to="/events"
              className="mb-5 inline-flex min-h-[40px] items-center gap-2 border border-[#FFF4E4]/25 bg-[#09090F]/80 px-4 py-1.5 font-mono-tech text-xs text-[#FFF4E4] uppercase transition-colors hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Events</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className="px-3 py-1 font-mono-tech text-[11px] font-bold tracking-widest text-[#09090F] uppercase"
                style={{ backgroundColor: event.accent }}
              >
                {event.category}
              </span>
              <span className="border border-[#FFF4E4]/25 bg-[#09090F]/80 px-3 py-1 font-mono-tech text-[11px] text-[#FFF4E4] uppercase">
                {event.participationType}
              </span>
            </div>

            <h1 className="font-display mt-3 text-4xl leading-[0.98] font-extrabold tracking-tight text-[#FFF4E4] uppercase sm:text-6xl lg:text-7xl">
              {event.title}
            </h1>
            <p className="font-editorial mt-2 text-2xl italic" style={{ color: event.accent }}>
              {event.tagline}
            </p>
          </div>
        </div>

        {/* Main Detail Columns */}
        <div className="mx-auto mt-12 max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left Detail Story & Rules */}
            <div className="space-y-10 lg:col-span-8">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                  Overview & Stage Concept
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#FFF4E4]/85">
                  {event.description}
                </p>
              </div>

              {/* Eligibility Block */}
              <div className="border-l-2 border-[#D7FF3F] bg-[#11111B] p-6">
                <div className="flex items-center gap-2 text-[#D7FF3F]">
                  <UserCheck className="h-4 w-4" />
                  <h2 className="font-mono-tech text-xs font-bold tracking-widest uppercase">
                    Eligibility
                  </h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#FFF4E4]/90 sm:text-base">
                  {event.eligibility}
                </p>
              </div>

              {/* Rules & Regulations */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                    Rules & Regulations
                  </h2>
                  <Link
                    to="/rules"
                    className="inline-flex items-center gap-1.5 font-mono-tech text-xs text-[#D7FF3F] uppercase hover:underline"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>General Rules</span>
                  </Link>
                </div>

                <ul className="mt-5 space-y-3">
                  {event.rules.map((rule, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 border border-[#FFF4E4]/10 bg-[#11111B] p-4 text-sm leading-relaxed text-[#B6AEBD]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FF287B]" />
                      <span className="text-[#FFF4E4]/90">{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Sticky Registration & Info Sidebar */}
            <aside className="space-y-5 lg:col-span-4">
              <div className="poster-card p-6 sm:p-7">
                <span className="font-mono-tech text-[11px] font-semibold tracking-widest text-[#D7FF3F] uppercase">
                  Event Specifications
                </span>

                <dl className="mt-5 space-y-4 divide-y divide-[#FFF4E4]/10 text-sm">
                  <div className="flex items-center justify-between pt-1">
                    <dt className="flex items-center gap-2 text-[#B6AEBD]">
                      <Users className="h-4 w-4 text-[#7938FF]" />
                      Participation
                    </dt>
                    <dd className="font-semibold text-[#FFF4E4]">{event.participationType}</dd>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <dt className="flex items-center gap-2 text-[#B6AEBD]">
                      <Sparkles className="h-4 w-4 text-[#D7FF3F]" />
                      Registration Fee
                    </dt>
                    <dd className="font-mono-tech font-bold text-[#D7FF3F]">{event.feeDisplay}</dd>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <dt className="flex items-center gap-2 text-[#B6AEBD]">
                      <Clock className="h-4 w-4 text-[#FF641E]" />
                      Timing & Duration
                    </dt>
                    <dd className="text-right font-semibold text-[#FFF4E4]">
                      {event.scheduleDay}
                      <span className="block font-mono-tech text-[11px] font-normal text-[#B6AEBD]">
                        {event.timeSlot} ({event.duration})
                      </span>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <dt className="flex items-center gap-2 text-[#B6AEBD]">
                      <MapPin className="h-4 w-4 text-[#FF287B]" />
                      Venue
                    </dt>
                    <dd className="text-right font-semibold text-[#FFF4E4]">{event.venue}</dd>
                  </div>
                </dl>

                {/* Coordinator Desk */}
                <div className="mt-6 border-t border-[#FFF4E4]/15 pt-5">
                  <span className="font-mono-tech text-[10px] tracking-widest text-[#B6AEBD] uppercase">
                    Coordinator Desk
                  </span>
                  <p className="font-display mt-1 text-base font-bold text-[#FFF4E4]">
                    {event.coordinator.name}
                  </p>
                  <a
                    href={`mailto:${event.coordinator.contact}`}
                    className="mt-1 inline-flex items-center gap-1.5 font-mono-tech text-xs text-[#D7FF3F] hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{event.coordinator.contact}</span>
                  </a>
                </div>

                {/* Direct Registration CTA */}
                <MagneticButton
                  as={Link}
                  to={`/registration?event=${event.slug}`}
                  data-cursor="REGISTER"
                  className="mt-7 flex min-h-[52px] w-full items-center justify-center gap-2 bg-[#D7FF3F] px-6 py-3.5 font-display text-sm font-extrabold tracking-wider text-[#09090F] uppercase transition-colors hover:bg-[#FFF4E4]"
                >
                  <span>Register For {event.title}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </MagneticButton>
              </div>
            </aside>
          </div>

          {/* Related Events */}
          {related.length > 0 && (
            <div className="mt-20 border-t border-[#FFF4E4]/12 pt-12">
              <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                More in {event.category}
              </h2>
              <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
                {related.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/events/${rel.slug}`}
                    className="poster-card group flex items-center justify-between p-5 transition-colors hover:border-[#D7FF3F]"
                  >
                    <div>
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        {rel.participationType}
                      </span>
                      <h3 className="font-display mt-1 text-lg font-bold text-[#FFF4E4] group-hover:text-[#D7FF3F]">
                        {rel.title}
                      </h3>
                    </div>
                    <ArrowUpRight className="h-5 w-5 text-[#D7FF3F]" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </article>
    </PageTransition>
  );
}

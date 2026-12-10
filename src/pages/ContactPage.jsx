import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Send,
  Users,
} from 'lucide-react';
import { festivalConfig } from '../config/festivalConfig';
import { submitInquiry } from '../utils/api';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import MagneticButton from '../components/common/MagneticButton';

const TOPICS = ['General Query', 'Event Rules', 'Sponsorship & Partners', 'Group Contingent'];

export default function ContactPage() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    organization: '',
    topic: 'General Query',
    message: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setServerError('');

    try {
      const res = await submitInquiry(form);
      setSubmittedRef(res.referenceCode);
      setForm({
        name: '',
        email: '',
        organization: '',
        topic: 'General Query',
        message: '',
      });
    } catch (err) {
      if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      setServerError(err.message || 'Unable to submit message.');
    } finally {
      setSubmitting(false);
    }
  };

  const contactSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: festivalConfig.contact.collegeFull,
    url: festivalConfig.contact.officialWebsite,
    email: festivalConfig.contact.generalEmail,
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
    hasMap: festivalConfig.contact.mapQueryUrl,
  };

  return (
    <PageTransition>
      <RouteMeta
        title="Contact & Navakkarai Campus Map"
        description="Visit or contact the SARVAM 2027 organizing desk at EASA College of Engineering and Technology (Autonomous), NH-47, Palakkad Main Road, Navakkarai, Coimbatore - 641105, Tamil Nadu."
        keywords={[
          'EASA College Navakkarai address',
          'NH-47 Palakkad Main Road Coimbatore',
          'SARVAM 2027 contact Coimbatore',
        ]}
        schema={contactSchema}
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="border-b border-[#FFF4E4]/15 pb-10">
            <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#D7FF3F] uppercase">
              Coordinators & Campus Locator
            </span>
            <SplitText
              text="Reach The Organizing Desk."
              as="h1"
              className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
            />
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: College Location, Coordinators & Stylized Campus Map */}
            <div className="space-y-6 lg:col-span-6">
              <div className="poster-card p-6 sm:p-8">
                <span className="font-mono-tech text-xs tracking-[0.18em] text-[#FF287B] uppercase">
                  Host Institution
                </span>
                <h2 className="font-display mt-2 text-2xl font-bold text-[#FFF4E4]">
                  {festivalConfig.contact.collegeFull}
                </h2>

                <div className="mt-5 space-y-3.5 text-sm text-[#B6AEBD]">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#D7FF3F]" />
                    <div>
                      <p className="font-semibold text-[#FFF4E4]">{festivalConfig.contact.addressLine1}</p>
                      <p>{festivalConfig.contact.addressLine2}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 shrink-0 text-[#FF287B]" />
                    <a
                      href={`mailto:${festivalConfig.contact.generalEmail}`}
                      className="text-[#FFF4E4] hover:text-[#D7FF3F]"
                    >
                      {festivalConfig.contact.generalEmail}
                    </a>
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 shrink-0 text-[#FF641E]" />
                    <span>{festivalConfig.contact.officeHours}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Globe className="h-5 w-5 shrink-0 text-[#7938FF]" />
                    <a
                      href={festivalConfig.contact.officialWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#FFF4E4] hover:text-[#D7FF3F]"
                    >
                      <span>easacollege.com</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Architectural Campus Locator Map Card */}
              <div className="border border-[#FFF4E4]/15 bg-[#11111B] p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-mono-tech text-xs font-bold text-[#D7FF3F] uppercase">
                    Campus Transit & Venues Map
                  </span>
                  <a
                    href={festivalConfig.contact.mapQueryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono-tech text-xs text-[#FFF4E4] underline hover:text-[#D7FF3F]"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="relative overflow-hidden border border-[#FFF4E4]/12 bg-[#09090F] p-4">
                  <svg viewBox="0 0 560 220" className="w-full" aria-label="Campus route diagram along NH-47 Navakkarai">
                    <line x1="0" y1="175" x2="560" y2="175" stroke="#FF641E" strokeWidth="3" strokeDasharray="10 6" />
                    <text x="16" y="198" fill="#B6AEBD" fontSize="11" fontFamily="monospace">
                      NH-47 PALAKKAD MAIN ROAD · NAVAKKARAI, COIMBATORE
                    </text>

                    <rect x="64" y="42" width="128" height="72" fill="#11111B" stroke="#7938FF" strokeWidth="1.5" />
                    <text x="78" y="75" fill="#FFF4E4" fontSize="11" fontWeight="bold">MAIN AUDITORIUM</text>
                    <text x="78" y="93" fill="#B6AEBD" fontSize="9">Dance · Runway · Drama</text>

                    <rect x="218" y="34" width="140" height="80" fill="#11111B" stroke="#D7FF3F" strokeWidth="1.5" />
                    <text x="232" y="68" fill="#D7FF3F" fontSize="11" fontWeight="bold">AMPHITHEATRE</text>
                    <text x="232" y="86" fill="#B6AEBD" fontSize="9">Bands · Pro-Show · Valedictory</text>

                    <rect x="382" y="42" width="132" height="72" fill="#11111B" stroke="#FF287B" strokeWidth="1.5" />
                    <text x="396" y="75" fill="#FFF4E4" fontSize="11" fontWeight="bold">TECH & ESPORTS</text>
                    <text x="396" y="93" fill="#B6AEBD" fontSize="9">Gaming · Tech Sprints</text>

                    <circle cx="288" cy="175" r="7" fill="#D7FF3F" />
                    <line x1="288" y1="168" x2="288" y2="114" stroke="#FFF4E4" strokeWidth="1.5" />
                  </svg>
                </div>
              </div>

              {/* Coordinator Cards */}
              <div className="space-y-3">
                {festivalConfig.contact.coordinators.map((coord) => (
                  <div
                    key={coord.role}
                    className="flex flex-col justify-between gap-2 border border-[#FFF4E4]/12 bg-[#11111B] p-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-[#FF287B]" />
                        <span className="font-mono-tech text-[11px] font-bold text-[#D7FF3F] uppercase">
                          {coord.role}
                        </span>
                      </div>
                      <h3 className="font-display mt-1 text-base font-bold text-[#FFF4E4]">
                        {coord.name}
                      </h3>
                      <p className="text-xs text-[#B6AEBD]">{coord.department}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <a
                        href={`mailto:${coord.email}`}
                        className="font-mono-tech text-xs text-[#FFF4E4] hover:text-[#D7FF3F]"
                      >
                        {coord.email}
                      </a>
                      <span className="mt-1 block text-[11px] text-[#B6AEBD]">{coord.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Direct Contact Form */}
            <div className="lg:col-span-6">
              <div className="poster-card p-6 sm:p-8">
                <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                  Send a Direct Message
                </h2>
                <p className="mt-1 text-sm text-[#B6AEBD]">
                  Connect directly with our cultural coordination and contingent helpdesk.
                </p>

                {submittedRef ? (
                  <div className="mt-8 border border-[#D7FF3F] bg-[#D7FF3F]/10 p-6">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-6 w-6 text-[#D7FF3F]" />
                      <h3 className="font-display text-xl font-bold text-[#FFF4E4]">
                        Inquiry Received
                      </h3>
                    </div>
                    <p className="mt-2 text-sm text-[#FFF4E4]/85">
                      Your message has been saved with the SARVAM 2027 organizing committee.
                    </p>
                    <p className="mt-3 inline-block bg-[#09090F] px-3.5 py-1.5 font-mono-tech text-xs text-[#D7FF3F]">
                      Reference: {submittedRef}
                    </p>
                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => setSubmittedRef('')}
                        className="min-h-[44px] border border-[#FFF4E4]/20 px-4 py-2 text-xs font-semibold text-[#FFF4E4] uppercase"
                      >
                        Send Another Message
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                    {serverError && (
                      <div role="alert" className="flex items-center gap-2 border border-[#FF287B] bg-[#FF287B]/12 px-4 py-3 text-sm text-[#FFF4E4]">
                        <AlertCircle className="h-4 w-4 shrink-0 text-[#FF287B]" />
                        <span>{serverError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="c-name" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          Your Name *
                        </label>
                        <input
                          id="c-name"
                          type="text"
                          value={form.name}
                          onChange={(e) => handleChange('name', e.target.value)}
                          placeholder="Full name"
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {fieldErrors.name && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.name}</p>}
                      </div>
                      <div>
                        <label htmlFor="c-email" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          Email Address *
                        </label>
                        <input
                          id="c-email"
                          type="email"
                          value={form.email}
                          onChange={(e) => handleChange('email', e.target.value)}
                          placeholder="you@college.edu"
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {fieldErrors.email && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.email}</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="c-org" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          College / Brand (Optional)
                        </label>
                        <input
                          id="c-org"
                          type="text"
                          value={form.organization}
                          onChange={(e) => handleChange('organization', e.target.value)}
                          placeholder="Institution or Company"
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="c-topic" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          Topic *
                        </label>
                        <select
                          id="c-topic"
                          value={form.topic}
                          onChange={(e) => handleChange('topic', e.target.value)}
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          {TOPICS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="c-msg" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Message *
                      </label>
                      <textarea
                        id="c-msg"
                        rows={5}
                        value={form.message}
                        onChange={(e) => handleChange('message', e.target.value)}
                        placeholder="Write your inquiry or contingent logistics question..."
                        className="w-full border border-[#FFF4E4]/20 bg-[#09090F] p-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {fieldErrors.message && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.message}</p>}
                    </div>

                    <MagneticButton
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 bg-[#D7FF3F] px-6 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" />
                      <span>{submitting ? 'Sending Message...' : 'Submit Inquiry'}</span>
                    </MagneticButton>
                  </form>
                )}

                {/* Social Channels Row */}
                <div className="mt-8 border-t border-[#FFF4E4]/12 pt-5">
                  <span className="font-mono-tech text-[10px] tracking-widest text-[#B6AEBD] uppercase">
                    Official Social Channels
                  </span>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {festivalConfig.contact.socials.map((soc) => (
                      <a
                        key={soc.label}
                        href={soc.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 border border-[#FFF4E4]/15 bg-[#09090F] px-3.5 py-1.5 font-mono-tech text-xs text-[#FFF4E4] hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
                      >
                        <span>{soc.label}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

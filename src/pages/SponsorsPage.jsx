import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Handshake, Send, Sparkles } from 'lucide-react';
import { festivalConfig } from '../config/festivalConfig';
import { submitInquiry } from '../utils/api';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import TiltCard from '../components/common/TiltCard';
import MagneticButton from '../components/common/MagneticButton';

export default function SponsorsPage() {
  const prefersReduced = useReducedMotion();
  const marqueeList = festivalConfig.sponsors.marqueeItems;
  const doubled = [...marqueeList, ...marqueeList];

  const [form, setForm] = useState({
    name: '',
    email: '',
    organization: '',
    topic: 'Sponsorship & Partners',
    message: '',
  });
  const [selectedTier, setSelectedTier] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  const selectTierForEnquiry = (tierName) => {
    setSelectedTier(tierName);
    setForm((prev) => ({
      ...prev,
      message: prev.message || `Interested in collaborating under the ${tierName} package for SARVAM 2027.`,
    }));
    document.getElementById('sponsor-enquiry')?.scrollIntoView({ behavior: 'smooth' });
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
        topic: 'Sponsorship & Partners',
        message: '',
      });
    } catch (err) {
      if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      setServerError(err.message || 'Unable to submit partnership enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <RouteMeta
        title="Sponsors & Partners"
        description="Explore sponsorship tiers, partner opportunities, and brand showcases at SARVAM 2027 — EASA College of Engineering and Technology."
      />

      <div className="relative z-10 overflow-hidden pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="border-b border-[#FFF4E4]/15 pb-10">
            <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF641E] uppercase">
              Patronage & Brand Collaborations
            </span>
            <SplitText
              text="Fuel Creativity Across Every Stage."
              as="h1"
              className="font-display mt-3 max-w-4xl text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
            />
            <p className="mt-3 max-w-2xl text-sm text-[#B6AEBD] sm:text-base">
              Configurable sponsorship ecosystem welcoming 2027 title partners, youth tech brands,
              hospitality leaders, and media collaborators.
            </p>
          </div>
        </div>

        {/* Animated Sponsor Logo Marquee */}
        <div className="marquee-wrapper my-12 space-y-4 border-y border-[#FFF4E4]/12 bg-[#11111B] py-6">
          <div className="overflow-hidden">
            <div className="marquee-track gap-4 pr-4">
              {doubled.map((item, idx) => (
                <div
                  key={`m1-${idx}`}
                  className="flex shrink-0 items-center gap-4 border border-[#FFF4E4]/12 bg-[#09090F] px-6 py-3.5"
                >
                  <Sparkles className="h-4 w-4 text-[#D7FF3F]" />
                  <span className="font-display text-base font-bold whitespace-nowrap text-[#FFF4E4] sm:text-lg">
                    {item.name}
                  </span>
                  <span className="bg-[#FF287B]/20 px-2.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#FF287B] uppercase">
                    {item.tag}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden">
            <div className="marquee-track-reverse gap-4 pr-4">
              {[...doubled].reverse().map((item, idx) => (
                <div
                  key={`m2-${idx}`}
                  className="flex shrink-0 items-center gap-4 border border-[#FFF4E4]/10 bg-[#09090F]/70 px-6 py-3"
                >
                  <span className="h-2 w-2 rounded-full bg-[#D7FF3F]" />
                  <span className="font-mono-tech text-xs tracking-[0.18em] whitespace-nowrap text-[#B6AEBD] uppercase">
                    SARVAM 2027 · {item.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sponsorship Categories */}
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <h2 className="font-display text-2xl font-bold text-[#FFF4E4] sm:text-3xl">
            Sponsorship Categories
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {festivalConfig.sponsors.tiers.map((tier, idx) => (
              <motion.div
                key={tier.tier}
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.06 }}
              >
                <TiltCard className="poster-card flex h-full flex-col justify-between p-6" maxTilt={4.5}>
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="h-3 w-3" style={{ backgroundColor: tier.accent }} />
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        Tier 0{idx + 1}
                      </span>
                    </div>
                    <h3 className="font-display mt-5 text-xl font-bold text-[#FFF4E4]">
                      {tier.tier}
                    </h3>
                    <div className="mt-3 border border-dashed border-[#FFF4E4]/20 bg-[#09090F] px-3 py-2">
                      <span className="font-mono-tech text-xs font-semibold text-[#D7FF3F]">
                        {tier.partnerName || tier.status}
                      </span>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[#B6AEBD]">{tier.perks}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => selectTierForEnquiry(tier.tier)}
                    className="mt-6 inline-flex min-h-[44px] items-center justify-between border-t border-[#FFF4E4]/12 pt-3 font-mono-tech text-xs font-bold text-[#FFF4E4] uppercase hover:text-[#D7FF3F]"
                  >
                    <span>Enquire Tier</span>
                    <Handshake className="h-4 w-4 text-[#FF287B]" />
                  </button>
                </TiltCard>
              </motion.div>
            ))}
          </div>

          {/* Sponsorship Enquiry Section */}
          <div id="sponsor-enquiry" className="mt-20 border border-[#FFF4E4]/15 bg-[#11111B] p-6 sm:p-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <span className="font-mono-tech text-xs font-semibold tracking-widest text-[#D7FF3F] uppercase">
                  Partner With Us
                </span>
                <h2 className="font-display mt-2 text-3xl font-extrabold text-[#FFF4E4]">
                  Sponsorship Enquiry Desk
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#B6AEBD]">
                  Interested in naming a flagship stage or supporting student creators at EASA
                  College of Engineering and Technology? Submit your brief and receive our
                  configurable 2027 partnership deck.
                </p>
                {selectedTier && (
                  <p className="mt-4 inline-block bg-[#D7FF3F]/15 px-3 py-1 font-mono-tech text-xs text-[#D7FF3F]">
                    Selected Interest: {selectedTier}
                  </p>
                )}
              </div>

              <div className="lg:col-span-7">
                {submittedRef ? (
                  <div className="border border-[#D7FF3F] bg-[#D7FF3F]/10 p-6">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-6 w-6 text-[#D7FF3F]" />
                      <h3 className="font-display text-xl font-bold text-[#FFF4E4]">
                        Partnership Enquiry Logged
                      </h3>
                    </div>
                    <p className="mt-2 text-sm text-[#FFF4E4]/85">
                      Reference Code: <strong className="font-mono-tech text-[#D7FF3F]">{submittedRef}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmittedRef('')}
                      className="mt-4 min-h-[44px] border border-[#FFF4E4]/25 px-4 py-2 text-xs font-semibold text-[#FFF4E4] uppercase"
                    >
                      Submit Another Enquiry
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    {serverError && (
                      <div className="flex items-center gap-2 border border-[#FF287B] bg-[#FF287B]/12 px-4 py-3 text-sm text-[#FFF4E4]">
                        <AlertCircle className="h-4 w-4 text-[#FF287B]" />
                        <span>{serverError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="sp-name" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          Contact Name *
                        </label>
                        <input
                          id="sp-name"
                          type="text"
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          placeholder="Full name"
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {fieldErrors.name && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.name}</p>}
                      </div>
                      <div>
                        <label htmlFor="sp-email" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                          Work Email *
                        </label>
                        <input
                          id="sp-email"
                          type="email"
                          value={form.email}
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                          placeholder="brand@company.com"
                          className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {fieldErrors.email && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.email}</p>}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="sp-org" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Brand / Organization *
                      </label>
                      <input
                        id="sp-org"
                        type="text"
                        value={form.organization}
                        onChange={(e) => setForm({ ...form, organization: e.target.value })}
                        placeholder="Company or Agency"
                        className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="sp-msg" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Partnership Message *
                      </label>
                      <textarea
                        id="sp-msg"
                        rows={3}
                        value={form.message}
                        onChange={(e) => setForm({ ...form, message: e.target.value })}
                        placeholder="Tell us about your sponsorship goals..."
                        className="w-full border border-[#FFF4E4]/20 bg-[#09090F] p-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {fieldErrors.message && <p className="mt-1 text-xs text-[#FF287B]">{fieldErrors.message}</p>}
                    </div>

                    <MagneticButton
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-7 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
                    >
                      <Send className="h-4 w-4" />
                      <span>{submitting ? 'Submitting...' : 'Request Sponsorship Deck'}</span>
                    </MagneticButton>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

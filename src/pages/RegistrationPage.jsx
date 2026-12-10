import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  UserCheck,
  Sparkles,
  ShieldCheck,
  CreditCard,
  Ticket,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Download,
  RefreshCw,
  Clock,
  Copy,
  Check,
  QrCode,
  Building2,
  Landmark,
  X,
} from 'lucide-react';
import { useFestivalData } from '../context/FestivalDataContext';
import { festivalConfig } from '../config/festivalConfig';
import { checkRegistrationDuplicate, submitRegistration } from '../utils/api';
import {
  downloadAllFestivalPassesPdf,
  downloadFestivalPassPdf,
  generatePassQrDataUrl,
  generateUpiQrDataUrl,
} from '../utils/passPdf';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import MagneticButton from '../components/common/MagneticButton';

const YEARS = ['I Year', 'II Year', 'III Year', 'IV Year', 'V Year', 'PG / Masters'];

const STEPS = [
  { id: 1, title: 'Participant', icon: UserCheck },
  { id: 2, title: 'Events & Squads', icon: Sparkles },
  { id: 3, title: 'Verify Details', icon: ShieldCheck },
  { id: 4, title: 'Payment Session', icon: CreditCard },
  { id: 5, title: 'Event Passes', icon: Ticket },
];

const PAYMENT_MODES = [
  {
    id: 'UPI',
    label: 'UPI / QR Pay',
    sub: 'Scan QR or enter UTR ID',
    icon: QrCode,
  },
  {
    id: 'Card',
    label: 'Debit / Credit Card',
    sub: 'Gateway session checkout',
    icon: CreditCard,
  },
  {
    id: 'NetBanking',
    label: 'NetBanking',
    sub: 'Bank transfer session',
    icon: Landmark,
  },
  {
    id: 'Desk Verification',
    label: 'On-Campus Desk',
    sub: 'Verify / pay at atrium counter',
    icon: Building2,
  },
];

function createPaymentSessionId() {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PAY27-${rand}`;
}

function formatCountdown(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function buildInitialTeamEntry(ev, existing) {
  if (!ev?.isTeam) return { teamName: '', teamMembers: [] };
  const minExtra = Math.max(0, ev.minTeamSize - 1);
  const maxExtra = Math.max(0, ev.maxTeamSize - 1);
  const existingMembers = Array.isArray(existing?.teamMembers) ? existing.teamMembers : [];
  const sliced = existingMembers.slice(0, maxExtra);
  while (sliced.length < minExtra) {
    sliced.push({ name: '', department: '' });
  }
  return {
    teamName: existing?.teamName || '',
    teamMembers: sliced,
  };
}

export default function RegistrationPage() {
  const prefersReduced = useReducedMotion();
  const { events: eventsList, eventsById } = useFestivalData();
  const [searchParams] = useSearchParams();
  const queryEvent = searchParams.get('event');

  const initialEventId =
    queryEvent && eventsById.has(queryEvent) ? queryEvent : eventsList[0].id;

  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => {
    const ev = eventsById.get(initialEventId) || eventsList[0];
    return {
      studentName: '',
      collegeName: '',
      department: '',
      yearOfStudy: 'II Year',
      email: '',
      mobile: '',
      eventIds: [ev.id],
      teamByEvent: ev.isTeam ? { [ev.id]: buildInitialTeamEntry(ev) } : {},
      paymentMethod: ev.paymentRequired ? 'UPI' : 'Desk Verification',
      paymentReference: '',
      acceptedGuidelines: false,
    };
  });

  const [errors, setErrors] = useState({});
  const [teamErrors, setTeamErrors] = useState({});
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Confirmed multi-event passes (separate pass & QR per event)
  const [confirmedPasses, setConfirmedPasses] = useState([]);
  const [confirmedBundleCode, setConfirmedBundleCode] = useState(null);
  const [passQrMap, setPassQrMap] = useState({});
  const [downloadingKey, setDownloadingKey] = useState('');

  // Payment session state
  const [paymentSessionId, setPaymentSessionId] = useState(() => createPaymentSessionId());
  const [sessionSecondsLeft, setSessionSecondsLeft] = useState(
    festivalConfig.payment.sessionDurationSeconds
  );
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [selectedBank, setSelectedBank] = useState('SBI / Nationalized Bank');
  const [gatewayAuthorized, setGatewayAuthorized] = useState(false);

  const selectedEvents = useMemo(
    () => form.eventIds.map((id) => eventsById.get(id)).filter(Boolean),
    [form.eventIds, eventsById]
  );

  // One-time fee calculation across all selected events
  const oneTimeFeeAmount = useMemo(
    () => Math.max(0, ...selectedEvents.map((ev) => Number(ev.feeAmount || 0))),
    [selectedEvents]
  );

  const isPaidFeeActive = useMemo(
    () => selectedEvents.some((ev) => ev.paymentRequired && Number(ev.feeAmount) > 0),
    [selectedEvents]
  );

  const feeDisplayLabel = useMemo(() => {
    if (oneTimeFeeAmount > 0) return `₹${oneTimeFeeAmount}`;
    return (
      selectedEvents.find((ev) => ev.feeDisplay && ev.feeDisplay !== 'To Be Announced')
        ?.feeDisplay || 'To Be Announced'
    );
  }, [oneTimeFeeAmount, selectedEvents]);

  // Sync URL query param if user arrives from Event Details CTA
  useEffect(() => {
    if (queryEvent && eventsById.has(queryEvent)) {
      const targetEv = eventsById.get(queryEvent);
      setForm((prev) => {
        const nextIds = prev.eventIds.includes(queryEvent)
          ? prev.eventIds
          : [...prev.eventIds, queryEvent];
        return {
          ...prev,
          eventIds: nextIds,
          teamByEvent: {
            ...prev.teamByEvent,
            ...(targetEv.isTeam
              ? { [queryEvent]: buildInitialTeamEntry(targetEv, prev.teamByEvent[queryEvent]) }
              : {}),
          },
          paymentMethod: targetEv.paymentRequired ? 'UPI' : prev.paymentMethod,
        };
      });
    }
  }, [queryEvent, eventsById]);

  // Live backend duplicate prevention pre-check across all selected events
  useEffect(() => {
    const emailClean = form.email.trim();
    const digits = form.mobile.replace(/\D/g, '');
    if (form.eventIds.length === 0 || (!emailClean.includes('@') && digits.length < 10)) {
      setDuplicateAlert(null);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingDup(true);
      try {
        const res = await checkRegistrationDuplicate({
          eventIds: form.eventIds,
          email: emailClean.includes('@') ? emailClean : '',
          mobile: digits.length >= 10 ? form.mobile : '',
        });
        setDuplicateAlert(res.duplicate ? res.message : null);
      } catch {
        // Authoritative backend constraint remains enforced on submit
      } finally {
        setCheckingDup(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [step, form.eventIds, form.email, form.mobile]);

  // Payment session countdown timer while on Step 4
  useEffect(() => {
    if (step !== 4) return undefined;
    const interval = setInterval(() => {
      setSessionSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [step]);

  // Generate UPI QR code when entering Payment Session
  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    generateUpiQrDataUrl({
      upiId: festivalConfig.payment.upiId,
      payeeName: festivalConfig.payment.payeeName,
      amount: oneTimeFeeAmount,
      note: `SARVAM27 ${selectedEvents.length} Event(s) (${paymentSessionId})`,
    })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [step, oneTimeFeeAmount, selectedEvents.length, paymentSessionId]);

  // Generate a SEPARATE scannable QR code for each confirmed event pass
  useEffect(() => {
    if (!confirmedPasses.length) {
      setPassQrMap({});
      return;
    }
    let active = true;
    Promise.all(
      confirmedPasses.map(async (pass) => {
        const url = await generatePassQrDataUrl(pass, 240);
        return [pass.registrationCode, url];
      })
    )
      .then((entries) => {
        if (active) setPassQrMap(Object.fromEntries(entries));
      })
      .catch(() => {
        if (active) setPassQrMap({});
      });
    return () => {
      active = false;
    };
  }, [confirmedPasses]);

  const startFreshPaymentSession = () => {
    setPaymentSessionId(createPaymentSessionId());
    setSessionSecondsLeft(festivalConfig.payment.sessionDurationSeconds);
    setGatewayAuthorized(false);
    setSubmitError('');
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
    setSubmitError('');
  };

  const toggleSelectEvent = (eventId) => {
    const ev = eventsById.get(eventId);
    if (!ev) return;

    setForm((prev) => {
      const exists = prev.eventIds.includes(eventId);
      const nextIds = exists
        ? prev.eventIds.filter((id) => id !== eventId)
        : [...prev.eventIds, eventId];

      const nextTeamByEvent = { ...prev.teamByEvent };
      if (!exists && ev.isTeam && !nextTeamByEvent[eventId]) {
        nextTeamByEvent[eventId] = buildInitialTeamEntry(ev);
      }

      const nextPaid = nextIds.some((id) => {
        const item = eventsById.get(id);
        return item?.paymentRequired && Number(item?.feeAmount) > 0;
      });

      return {
        ...prev,
        eventIds: nextIds,
        teamByEvent: nextTeamByEvent,
        paymentMethod: nextPaid ? 'UPI' : prev.paymentMethod,
      };
    });

    setErrors((prev) => ({ ...prev, eventId: '' }));
    setTeamErrors((prev) => {
      const copy = { ...prev };
      delete copy[eventId];
      return copy;
    });
    setSubmitError('');
  };

  const updateEventTeamName = (eventId, value) => {
    setForm((prev) => ({
      ...prev,
      teamByEvent: {
        ...prev.teamByEvent,
        [eventId]: {
          ...(prev.teamByEvent[eventId] || { teamMembers: [] }),
          teamName: value,
        },
      },
    }));
    setTeamErrors((prev) => ({
      ...prev,
      [eventId]: { ...(prev[eventId] || {}), teamName: '' },
    }));
  };

  const addTeamMemberForEvent = (ev) => {
    const maxExtra = Math.max(0, ev.maxTeamSize - 1);
    const current = form.teamByEvent[ev.id] || buildInitialTeamEntry(ev);
    if (current.teamMembers.length >= maxExtra) return;
    setForm((prev) => ({
      ...prev,
      teamByEvent: {
        ...prev.teamByEvent,
        [ev.id]: {
          ...current,
          teamMembers: [...current.teamMembers, { name: '', department: '' }],
        },
      },
    }));
  };

  const updateTeamMemberForEvent = (eventId, idx, key, val) => {
    setForm((prev) => {
      const current = prev.teamByEvent[eventId] || { teamName: '', teamMembers: [] };
      return {
        ...prev,
        teamByEvent: {
          ...prev.teamByEvent,
          [eventId]: {
            ...current,
            teamMembers: current.teamMembers.map((member, i) =>
              i === idx ? { ...member, [key]: val } : member
            ),
          },
        },
      };
    });
    setTeamErrors((prev) => ({
      ...prev,
      [eventId]: { ...(prev[eventId] || {}), teamMembers: '' },
    }));
  };

  const removeTeamMemberForEvent = (ev, idx) => {
    const minExtra = Math.max(0, ev.minTeamSize - 1);
    const current = form.teamByEvent[ev.id] || buildInitialTeamEntry(ev);
    if (current.teamMembers.length <= minExtra) return;
    setForm((prev) => ({
      ...prev,
      teamByEvent: {
        ...prev.teamByEvent,
        [ev.id]: {
          ...current,
          teamMembers: current.teamMembers.filter((_, i) => i !== idx),
        },
      },
    }));
  };

  const validateStep1 = () => {
    const nextErrors = {};
    if (form.studentName.trim().length < 2) {
      nextErrors.studentName = 'Enter your full name (at least 2 characters).';
    }
    if (form.collegeName.trim().length < 3) {
      nextErrors.collegeName = 'Enter your college or institution name.';
    }
    if (form.department.trim().length < 2) {
      nextErrors.department = 'Enter your department.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    const digits = form.mobile.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      nextErrors.mobile = 'Enter a valid 10-digit mobile number.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStep2 = () => {
    const nextErrors = {};
    const nextTeamErrors = {};

    if (selectedEvents.length === 0) {
      nextErrors.eventId = 'Select at least one event to continue.';
    } else {
      for (const ev of selectedEvents) {
        if (!ev.isTeam) continue;
        const entry = form.teamByEvent[ev.id] || { teamName: '', teamMembers: [] };
        const filledMembers = (entry.teamMembers || []).filter((m) => m.name.trim().length >= 2);
        const totalParticipants = 1 + filledMembers.length;
        const evErr = {};

        if (ev.minTeamSize > 1 && (entry.teamName || '').trim().length < 2) {
          evErr.teamName = `Enter a team name for ${ev.title}.`;
        }
        if (totalParticipants < ev.minTeamSize) {
          evErr.teamMembers = `${ev.title} requires at least ${ev.minTeamSize} participants (you + ${
            ev.minTeamSize - 1
          } team member${ev.minTeamSize - 1 === 1 ? '' : 's'}).`;
        } else if (totalParticipants > ev.maxTeamSize) {
          evErr.teamMembers = `Maximum allowed squad size for ${ev.title} is ${ev.maxTeamSize}.`;
        }

        if (Object.keys(evErr).length > 0) {
          nextTeamErrors[ev.id] = evErr;
        }
      }
    }

    if (duplicateAlert) {
      nextErrors.eventId = duplicateAlert;
    }

    setErrors(nextErrors);
    setTeamErrors(nextTeamErrors);
    return Object.keys(nextErrors).length === 0 && Object.keys(nextTeamErrors).length === 0;
  };

  const validateStep3 = () => {
    const nextErrors = {};
    if (!form.acceptedGuidelines) {
      nextErrors.acceptedGuidelines = 'Please confirm acceptance of the festival guidelines.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
    else if (step === 3 && validateStep3()) {
      startFreshPaymentSession();
      setStep(4);
    }
  };

  const handleSelectPaymentMode = (modeId) => {
    updateField('paymentMethod', modeId);
    setGatewayAuthorized(false);
    setErrors((prev) => ({ ...prev, paymentReference: '' }));
    if (modeId === 'Desk Verification') {
      updateField('paymentReference', '');
    }
  };

  const handleAuthorizeCheckoutSession = () => {
    const prefix = form.paymentMethod === 'Card' ? 'CARD' : 'NB';
    const token = `${prefix}-${paymentSessionId.replace('PAY27-', '')}`;
    updateField('paymentReference', token);
    setGatewayAuthorized(true);
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(festivalConfig.payment.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};

    if (sessionSecondsLeft <= 0) {
      setSubmitError('Payment session expired. Refresh the payment session to continue.');
      return;
    }

    const electronicModeSelected = ['UPI', 'Card', 'NetBanking'].includes(form.paymentMethod);

    if ((isPaidFeeActive || electronicModeSelected) && form.paymentReference.trim().length < 6) {
      nextErrors.paymentReference =
        form.paymentMethod === 'UPI'
          ? 'Enter your UPI / UTR transaction reference ID (min 6 characters).'
          : form.paymentMethod === 'Desk Verification'
          ? 'Enter your On-Campus Desk receipt reference ID (min 6 characters).'
          : 'Complete checkout authorization or enter your transaction reference ID (min 6 characters).';
    }

    if (!form.acceptedGuidelines) {
      nextErrors.acceptedGuidelines = 'Please confirm acceptance of the festival guidelines.';
      setStep(3);
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const payload = {
        studentName: form.studentName,
        collegeName: form.collegeName,
        department: form.department,
        yearOfStudy: form.yearOfStudy,
        email: form.email,
        mobile: form.mobile,
        events: selectedEvents.map((ev) => {
          const team = form.teamByEvent[ev.id] || { teamName: '', teamMembers: [] };
          return {
            eventId: ev.id,
            teamName: ev.isTeam ? team.teamName : '',
            teamMembers: ev.isTeam
              ? (team.teamMembers || []).filter((m) => m.name.trim().length > 0)
              : [],
          };
        }),
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentReference,
        acceptedGuidelines: form.acceptedGuidelines,
      };

      const res = await submitRegistration(payload);
      const passes =
        Array.isArray(res.registrations) && res.registrations.length > 0
          ? res.registrations
          : res.registration
          ? [res.registration]
          : [];
      setConfirmedPasses(passes);
      setConfirmedBundleCode(res.bundleCode || null);
      setStep(5);
    } catch (err) {
      if (err.fieldErrors) {
        setErrors(err.fieldErrors);
        if (
          err.fieldErrors.studentName ||
          err.fieldErrors.collegeName ||
          err.fieldErrors.department ||
          err.fieldErrors.email ||
          err.fieldErrors.mobile
        ) {
          setStep(1);
        } else if (
          err.fieldErrors.eventId ||
          err.fieldErrors.events ||
          err.fieldErrors.teamName ||
          err.fieldErrors.teamMembers
        ) {
          setStep(2);
        } else if (err.fieldErrors.acceptedGuidelines) {
          setStep(3);
        }
      }
      if (err.code === 'DUPLICATE_REGISTRATION') {
        setDuplicateAlert(err.message);
      }
      setSubmitError(err.message || 'Registration failed. Please inspect your inputs.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSinglePdf = async (pass) => {
    if (!pass || downloadingKey) return;
    setDownloadingKey(pass.registrationCode);
    try {
      await downloadFestivalPassPdf(pass);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate PDF pass. Please try again.');
    } finally {
      setDownloadingKey('');
    }
  };

  const handleDownloadAllPdf = async () => {
    if (!confirmedPasses.length || downloadingKey) return;
    setDownloadingKey('ALL');
    try {
      await downloadAllFestivalPassesPdf(confirmedPasses, confirmedBundleCode);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate combined PDF passes. Please try again.');
    } finally {
      setDownloadingKey('');
    }
  };

  const registerMoreEvents = () => {
    setConfirmedPasses([]);
    setConfirmedBundleCode(null);
    setPassQrMap({});
    setSubmitError('');
    setErrors({});
    setTeamErrors({});
    setGatewayAuthorized(false);
    setForm((prev) => ({
      ...prev,
      eventIds: [],
      teamByEvent: {},
      paymentMethod: 'Desk Verification',
      paymentReference: '',
      acceptedGuidelines: false,
    }));
    setStep(2);
  };

  return (
    <PageTransition>
      <RouteMeta
        title="Online Registration & PDF Stage Pass"
        description="Register for one or multiple SARVAM 2027 events at EASA College of Engineering and Technology (Autonomous), Coimbatore with a single one-time fee and separate QR check-in passes."
        keywords={[
          'SARVAM 2027 registration',
          'Coimbatore college fest multi-event pass',
          'EASA College event pass download',
        ]}
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
          <div className="mb-10 flex flex-col gap-4 border-b border-[#FFF4E4]/15 pb-8 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#D7FF3F] uppercase">
                Multi-Event Pass Portal · Pay Once · Separate QR Per Event
              </span>
              <SplitText
                text="Claim Your Stage Passes."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
            </div>

            <Link
              to="/rules"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#FFF4E4]/20 bg-[#11111B] px-4 py-2 font-mono-tech text-xs font-semibold text-[#FFF4E4] uppercase hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
            >
              <ShieldCheck className="h-4 w-4 text-[#D7FF3F]" />
              <span>Read General Rules</span>
            </Link>
          </div>

          {/* Stepper Bar */}
          <div
            aria-label="Registration progress"
            className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-3"
          >
            {STEPS.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              const completed = step > s.id;
              return (
                <div
                  key={s.id}
                  className={`flex flex-col items-center gap-1.5 border p-3 text-center transition-colors ${
                    active
                      ? 'border-[#D7FF3F] bg-[#D7FF3F]/15 text-[#FFF4E4]'
                      : completed
                      ? 'border-[#7938FF] bg-[#7938FF]/15 text-[#FFF4E4]'
                      : 'border-[#FFF4E4]/12 bg-[#11111B] text-[#B6AEBD]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-mono-tech text-[10px] font-bold tracking-wider uppercase sm:text-[11px]">
                    {s.id}. {s.title}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Registration Container */}
          <div className="poster-card p-6 sm:p-10">
            {submitError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 border border-[#FF287B] bg-[#FF287B]/12 px-4 py-3.5 text-sm text-[#FFF4E4]"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF287B]" />
                <div>
                  <p className="font-bold">Registration Notice</p>
                  <p className="mt-0.5 text-[#FFF4E4]/85">{submitError}</p>
                </div>
              </div>
            )}

            {duplicateAlert && step < 5 && (
              <div
                role="status"
                className="mb-6 flex items-start gap-3 border border-[#FF641E] bg-[#FF641E]/15 px-4 py-3.5 text-sm text-[#FFF4E4]"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF641E]" />
                <div>
                  <p className="font-bold">Duplicate Entry Prevented</p>
                  <p className="mt-0.5 text-[#FFF4E4]/85">{duplicateAlert}</p>
                </div>
              </div>
            )}

            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="step-1"
                  initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-6"
                >
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                      Step 01 · Participant Identity
                    </h2>
                    <p className="mt-1 text-sm text-[#B6AEBD]">
                      Enter your academic details matching your institutional student ID card.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Student Full Name *
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={form.studentName}
                        onChange={(e) => updateField('studentName', e.target.value)}
                        placeholder="e.g., Arjun Karthik"
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {errors.studentName && (
                        <p className="mt-1.5 text-xs text-[#FF287B]">{errors.studentName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="reg-college" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        College / Institution Name *
                      </label>
                      <input
                        id="reg-college"
                        type="text"
                        value={form.collegeName}
                        onChange={(e) => updateField('collegeName', e.target.value)}
                        placeholder="e.g., EASA College of Engineering and Technology"
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {errors.collegeName && (
                        <p className="mt-1.5 text-xs text-[#FF287B]">{errors.collegeName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="reg-dept" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Department *
                      </label>
                      <input
                        id="reg-dept"
                        type="text"
                        value={form.department}
                        onChange={(e) => updateField('department', e.target.value)}
                        placeholder="e.g., CSE / ECE / Visual Comm"
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {errors.department && (
                        <p className="mt-1.5 text-xs text-[#FF287B]">{errors.department}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="reg-year" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Year of Study *
                      </label>
                      <select
                        id="reg-year"
                        value={form.yearOfStudy}
                        onChange={(e) => updateField('yearOfStudy', e.target.value)}
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      >
                        {YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Email Address *
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        value={form.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        placeholder="student@college.edu"
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {errors.email && (
                        <p className="mt-1.5 text-xs text-[#FF287B]">{errors.email}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="reg-mobile" className="mb-1.5 block text-xs font-medium text-[#B6AEBD]">
                        Mobile Number *
                      </label>
                      <input
                        id="reg-mobile"
                        type="tel"
                        value={form.mobile}
                        onChange={(e) => updateField('mobile', e.target.value)}
                        placeholder="10-digit WhatsApp / contact number"
                        className="min-h-[48px] w-full border border-[#FFF4E4]/20 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                      />
                      {errors.mobile && (
                        <p className="mt-1.5 text-xs text-[#FF287B]">{errors.mobile}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <MagneticButton
                      type="button"
                      onClick={handleNext}
                      className="inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-7 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
                    >
                      <span>Continue to Event Selection</span>
                      <ArrowRight className="h-4 w-4" />
                    </MagneticButton>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                        Step 02 · Select Multiple Events &amp; Squads
                      </h2>
                      <p className="mt-1 text-sm text-[#B6AEBD]">
                        Tap to select one or multiple events. You pay{' '}
                        <span className="font-semibold text-[#D7FF3F]">one single fee</span> for all
                        events and receive a{' '}
                        <span className="font-semibold text-[#FFF4E4]">
                          separate check-in QR pass
                        </span>{' '}
                        for each event.
                      </p>
                    </div>
                    {checkingDup && (
                      <span className="font-mono-tech text-[11px] text-[#D7FF3F]">
                        Checking availability...
                      </span>
                    )}
                  </div>

                  {/* Selected Events Summary Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D7FF3F]/30 bg-[#09090F] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech text-xs font-bold text-[#D7FF3F] uppercase">
                        Selected ({selectedEvents.length}):
                      </span>
                      {selectedEvents.length === 0 ? (
                        <span className="text-xs text-[#B6AEBD]">No events selected yet</span>
                      ) : (
                        selectedEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => toggleSelectEvent(ev.id)}
                            className="inline-flex items-center gap-1.5 border border-[#D7FF3F]/50 bg-[#D7FF3F]/15 px-2.5 py-1 text-xs font-semibold text-[#FFF4E4] hover:border-[#FF287B]"
                          >
                            <span>{ev.title}</span>
                            <X className="h-3 w-3 text-[#D7FF3F]" />
                          </button>
                        ))
                      )}
                    </div>
                    <span className="font-mono-tech text-xs text-[#B6AEBD]">
                      One-Time Fee: <strong className="text-[#D7FF3F]">{feeDisplayLabel}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {eventsList.map((ev) => {
                      const active = form.eventIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => toggleSelectEvent(ev.id)}
                          aria-pressed={active}
                          className={`flex flex-col items-start border p-4 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F] ${
                            active
                              ? 'border-[#D7FF3F] bg-[#D7FF3F]/12'
                              : 'border-[#FFF4E4]/15 bg-[#09090F] hover:border-[#FFF4E4]/35'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-display text-base font-bold text-[#FFF4E4]">
                              {ev.title}
                            </span>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
                                active
                                  ? 'border-[#D7FF3F] bg-[#D7FF3F] text-[#09090F]'
                                  : 'border-[#FFF4E4]/30 text-transparent'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          </div>
                          <div className="mt-1.5 flex w-full items-center justify-between gap-2">
                            <span className="text-xs text-[#B6AEBD]">{ev.participationType}</span>
                            <span className="font-mono-tech text-[10px] text-[#D7FF3F]">
                              {ev.scheduleDay}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {errors.eventId && <p className="text-xs text-[#FF287B]">{errors.eventId}</p>}

                  {/* Per-Event Squad Details for every selected Team Event */}
                  {selectedEvents
                    .filter((ev) => ev.isTeam)
                    .map((ev) => {
                      const team = form.teamByEvent[ev.id] || buildInitialTeamEntry(ev);
                      const evErr = teamErrors[ev.id] || {};
                      return (
                        <div
                          key={ev.id}
                          className="space-y-4 border border-[#FFF4E4]/15 bg-[#09090F] p-5 sm:p-6"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-display text-lg font-bold text-[#FFF4E4]">
                                Team Details · {ev.title}
                              </h3>
                              <p className="text-xs text-[#B6AEBD]">
                                Squad size: {ev.minTeamSize}–{ev.maxTeamSize} members (including
                                Lead: {form.studentName || 'You'}).
                              </p>
                            </div>

                            {team.teamMembers.length < ev.maxTeamSize - 1 && (
                              <button
                                type="button"
                                onClick={() => addTeamMemberForEvent(ev)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 border border-[#D7FF3F] px-3.5 py-1.5 font-mono-tech text-xs font-bold text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add Teammate</span>
                              </button>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor={`reg-team-name-${ev.id}`}
                              className="mb-1.5 block text-xs font-medium text-[#B6AEBD]"
                            >
                              Team / Crew Name {ev.minTeamSize > 1 ? '*' : '(Optional)'}
                            </label>
                            <input
                              id={`reg-team-name-${ev.id}`}
                              type="text"
                              value={team.teamName}
                              onChange={(e) => updateEventTeamName(ev.id, e.target.value)}
                              placeholder={`e.g., Neon Pulse (${ev.title})`}
                              className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                            />
                            {evErr.teamName && (
                              <p className="mt-1.5 text-xs text-[#FF287B]">{evErr.teamName}</p>
                            )}
                          </div>

                          {team.teamMembers.length > 0 && (
                            <div className="space-y-2.5">
                              <p className="font-mono-tech text-[11px] tracking-wider text-[#B6AEBD] uppercase">
                                Additional Team Members ({team.teamMembers.length})
                              </p>
                              {team.teamMembers.map((member, idx) => (
                                <div
                                  key={idx}
                                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center"
                                >
                                  <input
                                    type="text"
                                    aria-label={`${ev.title} Teammate ${idx + 2} Name`}
                                    value={member.name}
                                    onChange={(e) =>
                                      updateTeamMemberForEvent(ev.id, idx, 'name', e.target.value)
                                    }
                                    placeholder={`Member #${idx + 2} Full Name`}
                                    className="min-h-[44px] border border-[#FFF4E4]/20 bg-[#11111B] px-3.5 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none sm:col-span-6"
                                  />
                                  <input
                                    type="text"
                                    aria-label={`${ev.title} Teammate ${idx + 2} Department`}
                                    value={member.department}
                                    onChange={(e) =>
                                      updateTeamMemberForEvent(
                                        ev.id,
                                        idx,
                                        'department',
                                        e.target.value
                                      )
                                    }
                                    placeholder="Department (optional)"
                                    className="min-h-[44px] border border-[#FFF4E4]/20 bg-[#11111B] px-3.5 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none sm:col-span-5"
                                  />
                                  <button
                                    type="button"
                                    aria-label={`Remove teammate ${idx + 2} from ${ev.title}`}
                                    disabled={team.teamMembers.length <= ev.minTeamSize - 1}
                                    onClick={() => removeTeamMemberForEvent(ev, idx)}
                                    className="flex min-h-[44px] items-center justify-center border border-[#FFF4E4]/15 text-[#B6AEBD] hover:border-[#FF287B] hover:text-[#FF287B] disabled:opacity-30 sm:col-span-1"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {evErr.teamMembers && (
                            <p className="text-xs text-[#FF287B]">{evErr.teamMembers}</p>
                          )}
                        </div>
                      );
                    })}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex min-h-[48px] items-center gap-2 border border-[#FFF4E4]/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>

                    <MagneticButton
                      type="button"
                      onClick={handleNext}
                      className="inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-7 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
                    >
                      <span>Verify Details ({selectedEvents.length} Selected)</span>
                      <ArrowRight className="h-4 w-4" />
                    </MagneticButton>
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-6"
                >
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                      Step 03 · Verify Details &amp; Guidelines
                    </h2>
                    <p className="mt-1 text-sm text-[#B6AEBD]">
                      Confirm your participant credentials and selected events before entering the
                      one-time payment session.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 border border-[#FFF4E4]/15 bg-[#09090F] p-5 sm:grid-cols-2">
                    <div>
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        Lead Registrant
                      </span>
                      <p className="mt-1 font-bold text-[#FFF4E4]">{form.studentName}</p>
                      <p className="text-xs text-[#B6AEBD]">
                        {form.department} · {form.yearOfStudy}
                      </p>
                      <p className="text-xs text-[#B6AEBD]">{form.collegeName}</p>
                    </div>
                    <div>
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        Contact &amp; Total Events
                      </span>
                      <p className="mt-1 font-bold text-[#D7FF3F]">
                        {selectedEvents.length} Event{selectedEvents.length > 1 ? 's' : ''} (Separate QR Per Event)
                      </p>
                      <p className="text-xs text-[#B6AEBD]">{form.email}</p>
                      <p className="text-xs text-[#B6AEBD]">{form.mobile}</p>
                    </div>

                    <div className="space-y-2 border-t border-[#FFF4E4]/10 pt-3 sm:col-span-2">
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        Selected Events &amp; Squads
                      </span>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {selectedEvents.map((ev) => {
                          const team = form.teamByEvent[ev.id];
                          const count = ev.isTeam
                            ? 1 +
                              (team?.teamMembers || []).filter((m) => m.name.trim().length >= 2)
                                .length
                            : 1;
                          return (
                            <div
                              key={ev.id}
                              className="border border-[#FFF4E4]/10 bg-[#11111B] p-3"
                            >
                              <p className="font-display text-sm font-bold text-[#FFF4E4]">
                                {ev.title}
                              </p>
                              <p className="text-xs text-[#B6AEBD]">
                                {ev.scheduleDay} · {ev.venue}
                              </p>
                              {ev.isTeam && (
                                <p className="mt-1 text-xs text-[#D7FF3F]">
                                  Team: {team?.teamName || 'Squad'} ({count} members)
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#FFF4E4]/15 bg-[#09090F] p-5">
                    <div>
                      <span className="font-mono-tech text-xs text-[#B6AEBD] uppercase">
                        One-Time All-Events Fee (Pay Once)
                      </span>
                      <p className="font-display mt-1 text-2xl font-bold text-[#FFF4E4]">
                        {feeDisplayLabel}
                      </p>
                    </div>
                    <span className="bg-[#D7FF3F]/15 px-3 py-1 font-mono-tech text-[11px] font-semibold text-[#D7FF3F]">
                      {isPaidFeeActive
                        ? 'Single Payment Covers All Events'
                        : 'One-Time Pass · Pay via UPI or Atrium Desk'}
                    </span>
                  </div>

                  <div>
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={form.acceptedGuidelines}
                        onChange={(e) => updateField('acceptedGuidelines', e.target.checked)}
                        className="mt-1 h-4 w-4 border-[#FFF4E4]/30 bg-[#09090F] accent-[#D7FF3F]"
                      />
                      <span className="text-xs leading-relaxed text-[#B6AEBD] sm:text-sm">
                        I confirm all details are accurate and agree to abide by the SARVAM 2027{' '}
                        <Link to="/rules" className="text-[#D7FF3F] underline">
                          general guidelines
                        </Link>{' '}
                        and EASA College campus code of conduct.
                      </span>
                    </label>
                    {errors.acceptedGuidelines && (
                      <p className="mt-1.5 text-xs text-[#FF287B]">{errors.acceptedGuidelines}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex min-h-[48px] items-center gap-2 border border-[#FFF4E4]/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Modify Events</span>
                    </button>

                    <MagneticButton
                      type="button"
                      disabled={Boolean(duplicateAlert)}
                      onClick={handleNext}
                      className="inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-8 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-50"
                    >
                      <span>Proceed to Payment Session</span>
                      <ArrowRight className="h-4 w-4" />
                    </MagneticButton>
                  </div>
                </motion.div>
              )}

              {step === 4 && (
                <motion.form
                  key="step-4"
                  onSubmit={handleSubmit}
                  noValidate
                  initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-6"
                >
                  {/* Payment Session Header & Countdown */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#FFF4E4]/12 pb-5">
                    <div>
                      <span className="font-mono-tech text-[11px] font-semibold tracking-widest text-[#D7FF3F] uppercase">
                        Active Checkout · {paymentSessionId}
                      </span>
                      <h2 className="font-display mt-1 text-2xl font-bold text-[#FFF4E4]">
                        Step 04 · One-Time Payment Session
                      </h2>
                      <p className="mt-1 text-sm text-[#B6AEBD]">
                        Complete one payment session for all {selectedEvents.length} selected
                        event(s) to generate your separate check-in QR passes.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        className={`flex items-center gap-2 border px-3.5 py-2 font-mono-tech text-xs font-bold ${
                          sessionSecondsLeft <= 60
                            ? 'border-[#FF287B] bg-[#FF287B]/15 text-[#FF287B]'
                            : 'border-[#D7FF3F]/40 bg-[#09090F] text-[#D7FF3F]'
                        }`}
                      >
                        <Clock className="h-4 w-4" />
                        <span>Session: {formatCountdown(sessionSecondsLeft)}</span>
                      </div>
                      {sessionSecondsLeft <= 0 && (
                        <button
                          type="button"
                          onClick={startFreshPaymentSession}
                          className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#D7FF3F] bg-[#D7FF3F] px-3 py-1.5 font-mono-tech text-xs font-bold text-[#09090F] uppercase"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Refresh</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Single Fee & Order Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border border-[#FFF4E4]/15 bg-[#09090F] p-5">
                    <div className="space-y-1">
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        All-Events Registration Bundle · {selectedEvents.length} Pass
                        {selectedEvents.length > 1 ? 'es' : ''}
                      </span>
                      <p className="text-sm font-semibold text-[#FFF4E4]">
                        {form.studentName} · {selectedEvents.map((e) => e.title).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                        One-Time Payable Amount
                      </span>
                      <p className="font-display text-2xl font-extrabold text-[#D7FF3F]">
                        {feeDisplayLabel}
                      </p>
                    </div>
                  </div>

                  {/* Payment Mode Selector */}
                  <div>
                    <p className="mb-3 font-mono-tech text-xs font-semibold tracking-wider text-[#B6AEBD] uppercase">
                      Choose Payment Channel
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {PAYMENT_MODES.map((mode) => {
                        const Icon = mode.icon;
                        const active = form.paymentMethod === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => handleSelectPaymentMode(mode.id)}
                            className={`flex flex-col items-start border p-4 text-left transition-all ${
                              active
                                ? 'border-[#D7FF3F] bg-[#D7FF3F]/12'
                                : 'border-[#FFF4E4]/15 bg-[#09090F] hover:border-[#FFF4E4]/35'
                            }`}
                          >
                            <Icon
                              className={`h-5 w-5 ${active ? 'text-[#D7FF3F]' : 'text-[#B6AEBD]'}`}
                            />
                            <span className="font-display mt-2.5 text-sm font-bold text-[#FFF4E4]">
                              {mode.label}
                            </span>
                            <span className="mt-0.5 text-[11px] text-[#B6AEBD]">{mode.sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Channel-specific Interactive Payment Session Panel */}
                  <div className="border border-[#FFF4E4]/15 bg-[#09090F] p-5 sm:p-6">
                    {form.paymentMethod === 'UPI' && (
                      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
                        <div className="flex flex-col items-center justify-center border border-[#FFF4E4]/15 bg-[#11111B] p-4 md:col-span-4">
                          {upiQrDataUrl ? (
                            <img
                              src={upiQrDataUrl}
                              alt="SARVAM 2027 UPI Payment QR"
                              className="h-44 w-44 rounded bg-white p-2"
                            />
                          ) : (
                            <div className="flex h-44 w-44 items-center justify-center bg-white/5 text-xs text-[#B6AEBD]">
                              Generating UPI QR...
                            </div>
                          )}
                          <span className="mt-2 font-mono-tech text-[10px] tracking-wider text-[#D7FF3F] uppercase">
                            Scan with GPay / PhonePe / Paytm
                          </span>
                        </div>

                        <div className="space-y-4 md:col-span-8">
                          <div>
                            <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                              Official Festival UPI ID
                            </span>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <code className="border border-[#FFF4E4]/20 bg-[#11111B] px-3.5 py-2 font-mono-tech text-sm text-[#FFF4E4]">
                                {festivalConfig.payment.upiId}
                              </code>
                              <button
                                type="button"
                                onClick={handleCopyUpi}
                                className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#D7FF3F]/50 px-3 py-1.5 font-mono-tech text-xs text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F]"
                              >
                                {copiedUpi ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy UPI ID</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="pay-ref-upi"
                              className="mb-1.5 block text-xs font-medium text-[#B6AEBD]"
                            >
                              UPI Transaction / UTR Reference ID *
                            </label>
                            <input
                              id="pay-ref-upi"
                              type="text"
                              value={form.paymentReference}
                              onChange={(e) => updateField('paymentReference', e.target.value)}
                              placeholder="e.g., 418902736192 or UPI4189027"
                              className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                            />
                            {errors.paymentReference && (
                              <p className="mt-1.5 text-xs text-[#FF287B]">
                                {errors.paymentReference}
                              </p>
                            )}
                          </div>

                          <p className="text-xs text-[#B6AEBD]">
                            {isPaidFeeActive
                              ? `Pay ₹${oneTimeFeeAmount} once via UPI for all ${selectedEvents.length} selected event(s) and enter the UTR / transaction ID.`
                              : 'Event fee is currently TBA / configurable. Enter an advance UPI reference if paying online, or switch to On-Campus Desk.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {(form.paymentMethod === 'Card' || form.paymentMethod === 'NetBanking') && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFF4E4]/10 pb-3">
                          <div>
                            <span className="font-mono-tech text-[10px] text-[#D7FF3F] uppercase">
                              {form.paymentMethod === 'Card'
                                ? 'Card Checkout Session'
                                : 'NetBanking Transfer Session'}
                            </span>
                            <p className="text-sm font-semibold text-[#FFF4E4]">
                              {festivalConfig.payment.payeeName}
                            </p>
                          </div>
                          <span className="font-mono-tech text-xs text-[#B6AEBD]">
                            Session: {paymentSessionId}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="pay-bank"
                              className="mb-1.5 block text-xs font-medium text-[#B6AEBD]"
                            >
                              {form.paymentMethod === 'Card'
                                ? 'Card Network / Issuer'
                                : 'Select Bank Portal'}
                            </label>
                            <select
                              id="pay-bank"
                              value={selectedBank}
                              onChange={(e) => setSelectedBank(e.target.value)}
                              className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                            >
                              {form.paymentMethod === 'Card' ? (
                                <>
                                  <option value="Visa / Mastercard">Visa / Mastercard</option>
                                  <option value="RuPay Domestic">RuPay Domestic</option>
                                  <option value="Campus Debit Card">Campus / Institutional Card</option>
                                </>
                              ) : (
                                <>
                                  <option value="SBI / Nationalized Bank">
                                    State Bank of India (SBI)
                                  </option>
                                  <option value="HDFC / ICICI / Axis">HDFC / ICICI / Axis Bank</option>
                                  <option value="Canara / Indian Bank">
                                    Canara / Indian Bank / IOB
                                  </option>
                                </>
                              )}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="pay-ref-gw"
                              className="mb-1.5 block text-xs font-medium text-[#B6AEBD]"
                            >
                              Gateway Authorization / Reference ID *
                            </label>
                            <input
                              id="pay-ref-gw"
                              type="text"
                              value={form.paymentReference}
                              onChange={(e) => updateField('paymentReference', e.target.value)}
                              placeholder="Authorize below or paste bank ref ID"
                              className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                            />
                            {errors.paymentReference && (
                              <p className="mt-1.5 text-xs text-[#FF287B]">
                                {errors.paymentReference}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <button
                            type="button"
                            onClick={handleAuthorizeCheckoutSession}
                            className="inline-flex min-h-[42px] items-center gap-2 border border-[#D7FF3F] bg-[#D7FF3F]/15 px-4 py-2 font-mono-tech text-xs font-bold text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {gatewayAuthorized
                                ? 'Session Reference Generated'
                                : `Authorize ${form.paymentMethod} Session`}
                            </span>
                          </button>
                          <span className="text-xs text-[#B6AEBD]">
                            Selected channel: {selectedBank}
                          </span>
                        </div>
                      </div>
                    )}

                    {form.paymentMethod === 'Desk Verification' && (
                      <div className="space-y-4">
                        <div className="flex items-start gap-3">
                          <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#D7FF3F]" />
                          <div>
                            <h3 className="font-display text-base font-bold text-[#FFF4E4]">
                              On-Campus Atrium Desk Verification
                            </h3>
                            <p className="mt-1 text-xs leading-relaxed text-[#B6AEBD]">
                              {festivalConfig.payment.deskNote}.{' '}
                              {isPaidFeeActive
                                ? 'Enter your pre-issued campus fee receipt number below.'
                                : 'Your one-time multi-event registration locks immediately and separate check-in QR passes will be issued for every selected event.'}
                            </p>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="pay-ref-desk"
                            className="mb-1.5 block text-xs font-medium text-[#B6AEBD]"
                          >
                            Campus Receipt Reference {isPaidFeeActive ? '*' : '(Optional)'}
                          </label>
                          <input
                            id="pay-ref-desk"
                            type="text"
                            value={form.paymentReference}
                            onChange={(e) => updateField('paymentReference', e.target.value)}
                            placeholder={
                              isPaidFeeActive
                                ? 'e.g., EASA-DESK-1042'
                                : 'Optional desk slip ID (leave blank if paying at check-in)'
                            }
                            className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                          />
                          {errors.paymentReference && (
                            <p className="mt-1.5 text-xs text-[#FF287B]">
                              {errors.paymentReference}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="inline-flex min-h-[48px] items-center gap-2 border border-[#FFF4E4]/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back to Verify</span>
                    </button>

                    <MagneticButton
                      type="submit"
                      disabled={submitting || Boolean(duplicateAlert) || sessionSecondsLeft <= 0}
                      className="inline-flex min-h-[48px] items-center gap-2 bg-[#D7FF3F] px-8 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {submitting
                          ? 'Generating Event Passes...'
                          : `Complete Payment & Generate ${selectedEvents.length} Pass${
                              selectedEvents.length > 1 ? 'es' : ''
                            }`}
                      </span>
                    </MagneticButton>
                  </div>
                </motion.form>
              )}

              {step === 5 && confirmedPasses.length > 0 && (
                <motion.div
                  key="step-5"
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#FFF4E4]/12 pb-5">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-8 w-8 text-[#D7FF3F]" />
                      <div>
                        <span className="font-mono-tech text-xs tracking-widest text-[#D7FF3F] uppercase">
                          {confirmedPasses.length} Event Pass
                          {confirmedPasses.length > 1 ? 'es' : ''} Confirmed · One-Time Fee
                        </span>
                        <h2 className="font-display text-2xl font-extrabold text-[#FFF4E4] sm:text-3xl">
                          Your Separate Event Check-In QR Passes
                        </h2>
                      </div>
                    </div>

                    {confirmedBundleCode && (
                      <span className="border border-[#7938FF] bg-[#7938FF]/15 px-4 py-2 font-mono-tech text-sm font-bold text-[#FFF4E4]">
                        Bundle: {confirmedBundleCode}
                      </span>
                    )}
                  </div>

                  {/* Top Action Bar for Downloading All Passes Combined */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D7FF3F]/30 bg-[#09090F] p-4">
                    <p className="text-xs text-[#B6AEBD] sm:text-sm">
                      Present each event&apos;s{' '}
                      <strong className="text-[#FFF4E4]">individual QR code</strong> at that
                      arena&apos;s check-in desk.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {confirmedPasses.length > 1 && (
                        <button
                          type="button"
                          onClick={handleDownloadAllPdf}
                          disabled={Boolean(downloadingKey)}
                          className="inline-flex min-h-[44px] items-center gap-2 bg-[#D7FF3F] px-5 py-2.5 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-60"
                        >
                          <Download className="h-4 w-4" />
                          <span>
                            {downloadingKey === 'ALL'
                              ? 'Generating PDF...'
                              : `Download All ${confirmedPasses.length} Passes (PDF)`}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={registerMoreEvents}
                        className="inline-flex min-h-[44px] items-center gap-2 border border-[#FFF4E4]/20 px-4 py-2.5 font-mono-tech text-xs font-semibold text-[#FFF4E4] uppercase hover:border-[#FF287B]"
                      >
                        <RefreshCw className="h-4 w-4 text-[#FF287B]" />
                        <span>Register More Events</span>
                      </button>
                    </div>
                  </div>

                  {/* Individual Event Pass Cards — Separate QR Code Per Event */}
                  <div className="space-y-5">
                    {confirmedPasses.map((pass, idx) => (
                      <div
                        key={pass.registrationCode}
                        className="overflow-hidden border border-[#D7FF3F]/40 bg-[#09090F]"
                      >
                        <div className="grid h-1.5 grid-cols-3">
                          <div className="bg-[#D7FF3F]" />
                          <div className="bg-[#FF287B]" />
                          <div className="bg-[#7938FF]" />
                        </div>

                        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
                          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-9">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFF4E4]/10 pb-3 sm:col-span-2">
                              <div>
                                <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                  Event Pass #{idx + 1} of {confirmedPasses.length}
                                </span>
                                <h3 className="font-display text-xl font-extrabold text-[#D7FF3F]">
                                  {pass.eventTitle}
                                </h3>
                              </div>
                              <span className="border border-[#D7FF3F] bg-[#D7FF3F]/15 px-3 py-1.5 font-mono-tech text-sm font-bold text-[#D7FF3F]">
                                {pass.registrationCode}
                              </span>
                            </div>

                            <div>
                              <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                Participant / Lead
                              </span>
                              <p className="font-display mt-1 text-base font-bold text-[#FFF4E4]">
                                {pass.studentName}
                              </p>
                              <p className="text-xs text-[#B6AEBD]">{pass.collegeName}</p>
                              <p className="text-xs text-[#B6AEBD]">
                                {pass.department} · {pass.yearOfStudy}
                              </p>
                            </div>

                            <div>
                              <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                Arena &amp; Schedule
                              </span>
                              <p className="mt-1 text-sm font-semibold text-[#FFF4E4]">
                                {pass.venue}
                              </p>
                              <p className="text-xs text-[#B6AEBD]">
                                {pass.scheduleDay}
                                {pass.timeSlot ? ` · ${pass.timeSlot}` : ''}
                              </p>
                              <p className="text-xs text-[#B6AEBD]">
                                {pass.participationType}
                                {pass.teamName ? ` · ${pass.teamName} (${pass.teamCount})` : ''}
                              </p>
                            </div>

                            <div className="sm:col-span-2">
                              <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                One-Time Payment &amp; Check-In Status
                              </span>
                              <p className="mt-1 text-xs font-semibold text-[#FFF4E4]">
                                {pass.feeDisplay} · {pass.paymentMethod || 'Desk Verification'}
                                {pass.paymentReference ? ` (Ref: ${pass.paymentReference})` : ''} ·{' '}
                                <span className="text-[#FF287B]">{pass.paymentStatus}</span>
                              </p>
                            </div>
                          </div>

                          {/* Separate QR Stub for This Event */}
                          <div className="flex flex-col items-center justify-center gap-3 border-t border-[#FFF4E4]/12 pt-5 lg:col-span-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                            {passQrMap[pass.registrationCode] ? (
                              <img
                                src={passQrMap[pass.registrationCode]}
                                alt={`Check-in QR for ${pass.eventTitle} (${pass.registrationCode})`}
                                className="h-32 w-32 border border-[#FFF4E4]/20 bg-[#FFF4E4] p-1.5"
                              />
                            ) : (
                              <div className="flex h-32 w-32 items-center justify-center border border-[#FFF4E4]/15 text-xs text-[#B6AEBD]">
                                Generating QR...
                              </div>
                            )}
                            <span className="text-center font-mono-tech text-[10px] tracking-wider text-[#D7FF3F] uppercase">
                              Check-In QR · {pass.eventTitle}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDownloadSinglePdf(pass)}
                              disabled={Boolean(downloadingKey)}
                              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 border border-[#D7FF3F] bg-[#D7FF3F]/15 px-3 py-2 font-mono-tech text-[11px] font-bold text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F] disabled:opacity-60"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>
                                {downloadingKey === pass.registrationCode
                                  ? 'Generating...'
                                  : 'Download PDF'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

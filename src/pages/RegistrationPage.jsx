import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { load as loadCashfreeSdk } from '@cashfreepayments/cashfree-js';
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
  Check,
  Lock,
  Receipt,
  Search,
  ShoppingBag,
  X,
  Loader2,
  Wallet,
  QrCode,
  Landmark,
} from 'lucide-react';
import { useFestivalData } from '../context/FestivalDataContext';
import { eventCategories } from '../config/eventsData';
import {
  checkRegistrationDuplicate,
  createPaymentOrder,
  fetchPaymentConfig,
  fetchPaymentOrderStatus,
  verifyCashfreePayment,
} from '../utils/api';
import {
  downloadAllFestivalPassesPdf,
  downloadFestivalPassPdf,
  downloadPaymentReceiptPdf,
  generatePassQrDataUrl,
} from '../utils/passPdf';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import MagneticButton from '../components/common/MagneticButton';

const YEARS = ['I Year', 'II Year', 'III Year', 'IV Year', 'V Year', 'PG / Masters'];
const DRAFT_STORAGE_KEY = 'sarvam27_cashfree_draft_v1';

const STEPS = [
  { id: 1, title: 'Participant', icon: UserCheck },
  { id: 2, title: 'Events Cart', icon: Sparkles },
  { id: 3, title: 'Order Summary', icon: ShieldCheck },
  { id: 4, title: 'Cashfree Pay', icon: CreditCard },
  { id: 5, title: 'Confirmed', icon: Ticket },
];

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `IDEMP-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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

function readSavedDraft() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSavedDraft(data) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

export default function RegistrationPage() {
  const prefersReduced = useReducedMotion();
  const { events: eventsList, eventsById, refreshCatalog } = useFestivalData();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryEvent = searchParams.get('event');
  const urlOrderId = searchParams.get('order_id');

  const savedDraft = useMemo(() => readSavedDraft(), []);

  const [step, setStep] = useState(() => {
    if (urlOrderId) return 4;
    const savedStep = Number(savedDraft?.step || 1);
    return savedStep >= 1 && savedStep <= 4 ? savedStep : 1;
  });

  const [form, setForm] = useState(() => {
    if (savedDraft?.form) {
      return savedDraft.form;
    }
    const targetEv =
      queryEvent && eventsById.has(queryEvent)
        ? eventsById.get(queryEvent)
        : eventsList.find((e) => e.isActive !== false && Number(e.feeAmount) > 0) || eventsList[0];

    const initialIds = targetEv && targetEv.isActive !== false ? [targetEv.id] : [];
    return {
      studentName: '',
      collegeName: '',
      department: '',
      yearOfStudy: 'II Year',
      email: '',
      mobile: '',
      eventIds: initialIds,
      teamByEvent:
        targetEv && targetEv.isTeam ? { [targetEv.id]: buildInitialTeamEntry(targetEv) } : {},
      acceptedGuidelines: false,
    };
  });

  const [eventSearch, setEventSearch] = useState('');
  const [eventCategoryFilter, setEventCategoryFilter] = useState('All');

  const [errors, setErrors] = useState({});
  const [teamErrors, setTeamErrors] = useState({});
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [checkingDup, setCheckingDup] = useState(false);

  const [paymentConfig, setPaymentConfig] = useState({ configured: true, mode: 'sandbox' });
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => savedDraft?.idempotencyKey || makeIdempotencyKey()
  );
  const [activeOrderId, setActiveOrderId] = useState(() => urlOrderId || savedDraft?.activeOrderId || '');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(Boolean(urlOrderId));
  const [paymentState, setPaymentState] = useState(() => ({
    status: urlOrderId ? 'PENDING' : 'IDLE',
    orderId: urlOrderId || savedDraft?.activeOrderId || '',
    message: '',
  }));
  const [submitError, setSubmitError] = useState('');

  // Authoritative confirmed state (Step 5 ONLY opens when verified PAID + CONFIRMED)
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [confirmedReceipt, setConfirmedReceipt] = useState(null);
  const [confirmedPasses, setConfirmedPasses] = useState([]);
  const [passQrMap, setPassQrMap] = useState({});
  const [downloadingKey, setDownloadingKey] = useState('');

  const pollTimerRef = useRef(null);
  const pollCountRef = useRef(0);
  const paymentInFlightRef = useRef(false);
  const initialMountCheckRef = useRef(false);

  const selectedEvents = useMemo(
    () => form.eventIds.map((id) => eventsById.get(id)).filter(Boolean),
    [form.eventIds, eventsById]
  );

  // Live summed cart pricing across all selected events
  const totalPayableAmount = useMemo(
    () =>
      selectedEvents.reduce((sum, ev) => {
        const fee = Number(ev.feeAmount || 0);
        return sum + (fee > 0 ? fee : 0);
      }, 0),
    [selectedEvents]
  );

  const filteredCatalogEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return eventsList.filter((ev) => {
      if (eventCategoryFilter !== 'All' && ev.category !== eventCategoryFilter) return false;
      if (!q) return true;
      return [ev.title, ev.category, ev.description, ev.participationType].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [eventsList, eventCategoryFilter, eventSearch]);

  // Persist draft cleanly across payment redirects & refreshes
  useEffect(() => {
    if (step < 5) {
      writeSavedDraft({
        step,
        form,
        idempotencyKey,
        activeOrderId,
      });
    }
  }, [step, form, idempotencyKey, activeOrderId]);

  useEffect(() => {
    fetchPaymentConfig()
      .then((res) => {
        if (res?.ok) {
          setPaymentConfig({ configured: Boolean(res.configured), mode: res.mode || 'sandbox' });
        }
      })
      .catch(() => {});
  }, []);

  // Pre-select event when landing from /events/:slug CTA
  useEffect(() => {
    if (queryEvent && eventsById.has(queryEvent) && !urlOrderId) {
      const targetEv = eventsById.get(queryEvent);
      if (targetEv.isActive === false || targetEv.slotsRemaining === 0) return;
      setForm((prev) => {
        if (prev.eventIds.includes(queryEvent)) return prev;
        return {
          ...prev,
          eventIds: [...prev.eventIds, queryEvent],
          teamByEvent: {
            ...prev.teamByEvent,
            ...(targetEv.isTeam
              ? { [queryEvent]: buildInitialTeamEntry(targetEv, prev.teamByEvent[queryEvent]) }
              : {}),
          },
        };
      });
    }
  }, [queryEvent, eventsById, urlOrderId]);

  // Server-backed verification handler for Cashfree return & pending polling
  const verifyOrderWithBackend = useCallback(
    async (orderIdToCheck, { usePostVerify = false, silentNotFound = false } = {}) => {
      if (!orderIdToCheck) return;
      setVerifyingPayment(true);
      setSubmitError('');

      try {
        const res = usePostVerify
          ? await verifyCashfreePayment(orderIdToCheck)
          : await fetchPaymentOrderStatus(orderIdToCheck);

        if (
          res.verified &&
          res.paymentStatus === 'PAID' &&
          res.registrationStatus === 'CONFIRMED' &&
          Array.isArray(res.passes) &&
          res.passes.length > 0
        ) {
          setConfirmedOrder({
            orderId: res.orderId,
            registrationId: res.registrationId,
            amount: res.amount,
            paymentStatus: res.paymentStatus,
            registrationStatus: res.registrationStatus,
          });
          setConfirmedReceipt(res.receipt || null);
          setConfirmedPasses(res.passes);
          setPaymentState({
            status: 'PAID',
            orderId: res.orderId,
            message: 'Payment verified and registration confirmed.',
          });
          setStep(5);
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem(DRAFT_STORAGE_KEY);
          }
          refreshCatalog();
          return 'PAID';
        }

        const nextStatus = res.paymentStatus || 'PENDING';
        setPaymentState({
          status: nextStatus,
          orderId: res.orderId || orderIdToCheck,
          message:
            res.message ||
            (nextStatus === 'PENDING'
              ? 'Awaiting final confirmation from Cashfree...'
              : 'Payment was not completed. Retry securely with Cashfree.'),
        });
        setStep(4);
        return nextStatus;
      } catch (err) {
        if (silentNotFound && (err.status === 404 || err.code === 'ORDER_NOT_FOUND')) {
          setActiveOrderId('');
          setPaymentState({ status: 'IDLE', orderId: '', message: '' });
          return 'NOT_FOUND';
        }
        setPaymentState({
          status: 'FAILED',
          orderId: orderIdToCheck,
          message: err.message || 'Unable to verify payment status.',
        });
        setSubmitError(err.message || 'Payment verification failed.');
        setStep(4);
        return 'ERROR';
      } finally {
        setVerifyingPayment(false);
      }
    },
    [refreshCatalog]
  );

  // Auto-verify when Cashfree redirects back to /registration?order_id=...
  useEffect(() => {
    if (!urlOrderId) return;
    setActiveOrderId(urlOrderId);
    verifyOrderWithBackend(urlOrderId, { usePostVerify: true });
  }, [urlOrderId, verifyOrderWithBackend]);

  // Recover order state on page refresh when returning to Step 4 without ?order_id
  useEffect(() => {
    if (initialMountCheckRef.current) return;
    initialMountCheckRef.current = true;
    if (!urlOrderId && step === 4 && activeOrderId && paymentState.status === 'IDLE') {
      verifyOrderWithBackend(activeOrderId, { usePostVerify: false, silentNotFound: true });
    }
  }, [urlOrderId, step, activeOrderId, paymentState.status, verifyOrderWithBackend]);

  // Periodic background poll when order paymentStatus === 'PENDING'
  useEffect(() => {
    if (step !== 4 || paymentState.status !== 'PENDING' || !activeOrderId) {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      return undefined;
    }

    if (pollCountRef.current >= 10) return undefined;

    pollTimerRef.current = setTimeout(async () => {
      pollCountRef.current += 1;
      await verifyOrderWithBackend(activeOrderId, { usePostVerify: false });
    }, 3500);

    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [step, paymentState.status, activeOrderId, verifyOrderWithBackend]);

  // Guard: forbid direct access to Step 5 without verified server confirmation
  useEffect(() => {
    if (
      step === 5 &&
      (!confirmedOrder ||
        confirmedOrder.paymentStatus !== 'PAID' ||
        confirmedOrder.registrationStatus !== 'CONFIRMED' ||
        confirmedPasses.length === 0)
    ) {
      setStep(activeOrderId ? 4 : 1);
    }
  }, [step, confirmedOrder, confirmedPasses.length, activeOrderId]);

  // Live duplicate registration pre-check across selected events
  useEffect(() => {
    if (step >= 5) return undefined;
    const emailClean = form.email.trim();
    const digits = form.mobile.replace(/\D/g, '');
    if (form.eventIds.length === 0 || (!emailClean.includes('@') && digits.length < 10)) {
      setDuplicateAlert(null);
      return undefined;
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
        // Server enforces duplicates authoritatively on create-order too
      } finally {
        setCheckingDup(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [step, form.eventIds, form.email, form.mobile]);

  // Generate separate scannable QR code per confirmed event pass
  useEffect(() => {
    if (!confirmedPasses.length) {
      setPassQrMap({});
      return undefined;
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

  const invalidatePendingOrderDraft = () => {
    if (activeOrderId || paymentState.status !== 'IDLE') {
      setIdempotencyKey(makeIdempotencyKey());
      setActiveOrderId('');
      setPaymentState({ status: 'IDLE', orderId: '', message: '' });
    }
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
    setSubmitError('');
    if (
      ['studentName', 'email', 'mobile', 'collegeName', 'department', 'yearOfStudy'].includes(key)
    ) {
      invalidatePendingOrderDraft();
    }
  };

  const toggleSelectEvent = (eventId) => {
    const ev = eventsById.get(eventId);
    if (!ev) return;

    const alreadySelected = form.eventIds.includes(eventId);
    if (!alreadySelected) {
      if (ev.isActive === false) return;
      if (typeof ev.slotsRemaining === 'number' && ev.slotsRemaining <= 0) return;
    }

    setForm((prev) => {
      const nextIds = alreadySelected
        ? prev.eventIds.filter((id) => id !== eventId)
        : [...prev.eventIds, eventId];

      const nextTeamByEvent = { ...prev.teamByEvent };
      if (!alreadySelected && ev.isTeam && !nextTeamByEvent[eventId]) {
        nextTeamByEvent[eventId] = buildInitialTeamEntry(ev);
      }

      return {
        ...prev,
        eventIds: nextIds,
        teamByEvent: nextTeamByEvent,
      };
    });

    invalidatePendingOrderDraft();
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
    invalidatePendingOrderDraft();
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
    invalidatePendingOrderDraft();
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
    invalidatePendingOrderDraft();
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
    invalidatePendingOrderDraft();
  };

  const validateStep1 = (applyState = true) => {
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
    if (applyState) setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStep2 = (applyState = true) => {
    const nextErrors = {};
    const nextTeamErrors = {};

    if (selectedEvents.length === 0) {
      nextErrors.eventId = 'Select at least one paid event to continue.';
    } else if (totalPayableAmount <= 0) {
      nextErrors.eventId = 'Select at least one event with an active registration fee.';
    } else {
      for (const ev of selectedEvents) {
        if (ev.isActive === false) {
          nextErrors.eventId = `${ev.title} registration is currently closed.`;
          break;
        }
        if (typeof ev.slotsRemaining === 'number' && ev.slotsRemaining <= 0) {
          nextErrors.eventId = `${ev.title} is currently sold out.`;
          break;
        }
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

    if (duplicateAlert && !nextErrors.eventId) {
      nextErrors.eventId = duplicateAlert;
    }

    if (applyState) {
      setErrors(nextErrors);
      setTeamErrors(nextTeamErrors);
    }
    return Object.keys(nextErrors).length === 0 && Object.keys(nextTeamErrors).length === 0;
  };

  const validateStep3 = (applyState = true) => {
    const nextErrors = {};
    if (!form.acceptedGuidelines) {
      nextErrors.acceptedGuidelines = 'Please confirm acceptance of the festival guidelines.';
    }
    if (applyState) setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const isReadyToPay = useMemo(() => {
    return (
      selectedEvents.length > 0 &&
      totalPayableAmount > 0 &&
      !duplicateAlert &&
      form.acceptedGuidelines &&
      form.studentName.trim().length >= 2 &&
      form.collegeName.trim().length >= 3 &&
      form.department.trim().length >= 2 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
      form.mobile.replace(/\D/g, '').length >= 10
    );
  }, [selectedEvents.length, totalPayableAmount, duplicateAlert, form]);

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
    else if (step === 3 && validateStep3()) setStep(4);
  };

  const handlePayWithCashfree = async () => {
    // Synchronous ref lock prevents double-clicks or simultaneous requests in the same render frame
    if (paymentInFlightRef.current || creatingOrder || verifyingPayment) return;
    if (!validateStep1() || !validateStep2() || !validateStep3()) {
      return;
    }

    paymentInFlightRef.current = true;
    setCreatingOrder(true);
    setSubmitError('');

    try {
      // Check existing pending/idle order first to avoid redundant checkout creation
      if (activeOrderId && (paymentState.status === 'PENDING' || paymentState.status === 'IDLE')) {
        const latestStatus = await verifyOrderWithBackend(activeOrderId, {
          usePostVerify: true,
          silentNotFound: true,
        });
        if (latestStatus === 'PAID') {
          return;
        }
      }

      // Maintain the same idempotencyKey for retries of the same payment attempt
      const activeKey = idempotencyKey || makeIdempotencyKey();
      if (!idempotencyKey) {
        setIdempotencyKey(activeKey);
      }

      if (urlOrderId) {
        setSearchParams({}, { replace: true });
      }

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
        acceptedGuidelines: form.acceptedGuidelines,
        idempotencyKey: activeKey,
      };

      const orderRes = await createPaymentOrder(payload);

      // If backend confirmed this registration was already paid, go directly to Step 5
      if (
        orderRes?.alreadyPaid &&
        orderRes?.verified &&
        orderRes?.paymentStatus === 'PAID' &&
        Array.isArray(orderRes?.passes) &&
        orderRes.passes.length > 0
      ) {
        setConfirmedOrder({
          orderId: orderRes.orderId,
          registrationId: orderRes.registrationId,
          amount: orderRes.amount,
          paymentStatus: orderRes.paymentStatus,
          registrationStatus: orderRes.registrationStatus,
        });
        setConfirmedReceipt(orderRes.receipt || null);
        setConfirmedPasses(orderRes.passes);
        setActiveOrderId(orderRes.orderId || '');
        setPaymentState({
          status: 'PAID',
          orderId: orderRes.orderId || '',
          message: orderRes.message || 'Payment verified and registration confirmed.',
        });
        setStep(5);
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        }
        refreshCatalog();
        return;
      }

      if (!orderRes?.paymentSessionId || typeof orderRes.paymentSessionId !== 'string') {
        throw new Error(
          orderRes?.message || 'Cashfree did not return a valid payment session ID. Please retry.'
        );
      }

      setActiveOrderId(orderRes.orderId);
      setPaymentState({
        status: 'PENDING',
        orderId: orderRes.orderId,
        message: 'Opening Cashfree secure hosted checkout...',
      });

      writeSavedDraft({
        step: 4,
        form,
        idempotencyKey: activeKey,
        activeOrderId: orderRes.orderId,
      });

      const cashfree = await loadCashfreeSdk({
        mode: orderRes.mode || paymentConfig.mode || 'sandbox',
      });

      const checkoutResult = await cashfree.checkout({
        paymentSessionId: orderRes.paymentSessionId,
        redirectTarget: '_self',
      });

      if (checkoutResult?.error) {
        setPaymentState({
          status: 'FAILED',
          orderId: orderRes.orderId,
          message:
            checkoutResult.error.message ||
            'Cashfree Checkout encountered an error before completion.',
        });
        setSubmitError(checkoutResult.error.message || 'Unable to complete Cashfree checkout.');
      }
    } catch (err) {
      if (err.fieldErrors) {
        setErrors(err.fieldErrors);
      }
      if (err.code === 'DUPLICATE_REGISTRATION') {
        setDuplicateAlert(err.message);
      }
      if (err.code === 'IDEMPOTENCY_CONFLICT') {
        setIdempotencyKey(makeIdempotencyKey());
        setActiveOrderId('');
        setPaymentState({ status: 'IDLE', orderId: '', message: '' });
      }
      const friendlyMessage =
        err instanceof TypeError && /fetch/i.test(err.message)
          ? 'Network connection interrupted while starting Cashfree checkout. Your details are saved—please retry.'
          : err.message || 'Could not start Cashfree payment session.';
      setSubmitError(friendlyMessage);
    } finally {
      paymentInFlightRef.current = false;
      setCreatingOrder(false);
    }
  };

  const handleDownloadReceipt = async () => {
    if (!confirmedReceipt || downloadingKey) return;
    setDownloadingKey('RECEIPT');
    try {
      await downloadPaymentReceiptPdf(confirmedReceipt);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate payment receipt PDF.');
    } finally {
      setDownloadingKey('');
    }
  };

  const handleDownloadSinglePdf = async (pass) => {
    if (!pass || downloadingKey) return;
    setDownloadingKey(pass.registrationCode);
    try {
      await downloadFestivalPassPdf(pass);
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate PDF pass.');
    } finally {
      setDownloadingKey('');
    }
  };

  const handleDownloadAllPdf = async () => {
    if (!confirmedPasses.length || downloadingKey) return;
    setDownloadingKey('ALL');
    try {
      await downloadAllFestivalPassesPdf(confirmedPasses, confirmedOrder?.registrationId || '');
    } catch (err) {
      setSubmitError(err?.message || 'Unable to generate combined PDF passes.');
    } finally {
      setDownloadingKey('');
    }
  };

  const registerMoreEvents = () => {
    setConfirmedOrder(null);
    setConfirmedReceipt(null);
    setConfirmedPasses([]);
    setPassQrMap({});
    setSubmitError('');
    setErrors({});
    setTeamErrors({});
    setActiveOrderId('');
    setPaymentState({ status: 'IDLE', orderId: '', message: '' });
    setIdempotencyKey(makeIdempotencyKey());
    setSearchParams({}, { replace: true });
    setForm((prev) => ({
      ...prev,
      eventIds: [],
      teamByEvent: {},
      acceptedGuidelines: false,
    }));
    setStep(2);
  };

  const primaryCartAction = () => {
    if (step === 1) handleNext();
    else if (step === 2) handleNext();
    else if (step === 3) handleNext();
    else if (step === 4) {
      handlePayWithCashfree();
    }
  };

  return (
    <PageTransition>
      <RouteMeta
        title="Multi-Event Registration & Cashfree Payment"
        description="Select multiple SARVAM 2027 events at EASA College of Engineering and Technology, pay once securely via Cashfree Payments (UPI, Cards, NetBanking), and download your verified receipt and QR passes."
        keywords={[
          'SARVAM 2027 registration',
          'Cashfree college fest payment',
          'EASA College event pass download',
        ]}
      />

      <div className="relative z-10 pt-28 pb-32 sm:pt-36 lg:pb-24">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-8">
          {/* Top Header */}
          <div className="mb-8 flex flex-col gap-4 border-b border-[#A855F7]/25 pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#A855F7]/40 bg-[#A855F7]/12 px-3 py-1 font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-[#C4B5FD] uppercase">
                <Lock className="h-3.5 w-3.5 text-[#D7FF3F]" />
                Multi-Event Cart · Cashfree Verified Checkout
              </span>
              <SplitText
                text="Register & Pay Securely."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
            </div>

            <Link
              to="/rules"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#A855F7]/30 bg-[#120B24]/80 px-4 py-2 font-mono-tech text-xs font-semibold text-[#FFF4E4] uppercase backdrop-blur-md transition hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
            >
              <ShieldCheck className="h-4 w-4 text-[#D7FF3F]" />
              <span>Festival Guidelines</span>
            </Link>
          </div>

          {/* 5-Step Progress Indicator */}
          <div
            aria-label="Registration progress"
            className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-3"
          >
            {STEPS.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              const completed = step > s.id;
              const clickable =
                s.id < step && step < 5 && !creatingOrder && !verifyingPayment;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(s.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center backdrop-blur-md transition-all ${
                    active
                      ? 'border-[#D7FF3F] bg-[#D7FF3F]/15 text-[#FFF4E4] shadow-[0_0_24px_rgba(215,255,63,0.16)]'
                      : completed
                      ? 'cursor-pointer border-[#A855F7]/50 bg-[#7938FF]/18 text-[#FFF4E4] hover:border-[#D7FF3F]'
                      : 'border-white/10 bg-[#110C21]/70 text-[#B6AEBD]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-mono-tech text-[10px] font-bold tracking-wider uppercase sm:text-[11px]">
                    {s.id}. {s.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Main Responsive Grid: Left Workspace + Right Sticky Cart */}
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* LEFT COLUMN: Multi-step Workflow */}
            <div className={`${step === 5 ? 'lg:col-span-12' : 'lg:col-span-8'}`}>
              <div className="rounded-2xl border border-[#A855F7]/25 bg-[#120D24]/85 p-6 shadow-[0_24px_60px_rgba(12,4,28,0.6)] backdrop-blur-xl sm:p-9">
                {submitError && (
                  <div
                    role="alert"
                    className="mb-6 flex items-start gap-3 rounded-xl border border-[#FF287B] bg-[#FF287B]/12 px-4 py-3.5 text-sm text-[#FFF4E4]"
                  >
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF287B]" />
                    <div>
                      <p className="font-bold">Registration / Payment Notice</p>
                      <p className="mt-0.5 text-[#FFF4E4]/85">{submitError}</p>
                    </div>
                  </div>
                )}

                {duplicateAlert && step < 5 && (
                  <div
                    role="status"
                    className="mb-6 flex items-start gap-3 rounded-xl border border-[#FF641E] bg-[#FF641E]/15 px-4 py-3.5 text-sm text-[#FFF4E4]"
                  >
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF641E]" />
                    <div>
                      <p className="font-bold">Already Registered</p>
                      <p className="mt-0.5 text-[#FFF4E4]/85">{duplicateAlert}</p>
                    </div>
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {/* STEP 1: PARTICIPANT DETAILS */}
                  {step === 1 && (
                    <motion.div
                      key="step-1"
                      initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                      transition={{ duration: 0.22 }}
                      className="space-y-6"
                    >
                      <div>
                        <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                          Step 01 · Participant Details
                        </h2>
                        <p className="mt-1 text-sm text-[#B6AEBD]">
                          Enter your college details matching your student ID for your official receipt and passes.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <div>
                          <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            Student Full Name *
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            value={form.studentName}
                            onChange={(e) => updateField('studentName', e.target.value)}
                            placeholder="e.g., Arjun Karthik"
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                          />
                          {errors.studentName && (
                            <p className="mt-1.5 text-xs text-[#FF287B]">{errors.studentName}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="reg-college" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            College / Institution Name *
                          </label>
                          <input
                            id="reg-college"
                            type="text"
                            value={form.collegeName}
                            onChange={(e) => updateField('collegeName', e.target.value)}
                            placeholder="e.g., EASA College of Engineering and Technology"
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                          />
                          {errors.collegeName && (
                            <p className="mt-1.5 text-xs text-[#FF287B]">{errors.collegeName}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="reg-dept" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            Department *
                          </label>
                          <input
                            id="reg-dept"
                            type="text"
                            value={form.department}
                            onChange={(e) => updateField('department', e.target.value)}
                            placeholder="e.g., CSE / ECE / Visual Comm"
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                          />
                          {errors.department && (
                            <p className="mt-1.5 text-xs text-[#FF287B]">{errors.department}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="reg-year" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            Year of Study *
                          </label>
                          <select
                            id="reg-year"
                            value={form.yearOfStudy}
                            onChange={(e) => updateField('yearOfStudy', e.target.value)}
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                          >
                            {YEARS.map((y) => (
                              <option key={y} value={y}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            Email Address *
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            placeholder="student@college.edu"
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
                          />
                          {errors.email && (
                            <p className="mt-1.5 text-xs text-[#FF287B]">{errors.email}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="reg-mobile" className="mb-1.5 block text-xs font-medium text-[#C4B5FD]">
                            Mobile Number (10 digits) *
                          </label>
                          <input
                            id="reg-mobile"
                            type="tel"
                            value={form.mobile}
                            onChange={(e) => updateField('mobile', e.target.value)}
                            placeholder="9876543210"
                            className="min-h-[48px] w-full rounded-xl border border-[#A855F7]/25 bg-[#09090F] px-4 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/40 focus:border-[#D7FF3F] focus:outline-none"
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
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D7FF3F] px-7 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
                        >
                          <span>Continue to Event Selection</span>
                          <ArrowRight className="h-4 w-4" />
                        </MagneticButton>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 2: MULTI-EVENT SELECTION & SQUAD DETAILS */}
                  {step === 2 && (
                    <motion.div
                      key="step-2"
                      initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                      transition={{ duration: 0.22 }}
                      className="space-y-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                            Step 02 · Select Events &amp; Build Cart
                          </h2>
                          <p className="mt-1 text-sm text-[#B6AEBD]">
                            Add multiple cultural or technical events. Total updates live for one combined Cashfree payment.
                          </p>
                        </div>
                        {checkingDup && (
                          <span className="font-mono-tech text-[11px] text-[#D7FF3F]">
                            Checking availability...
                          </span>
                        )}
                      </div>

                      {/* Search & Category Filter */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap gap-1.5">
                          {eventCategories.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setEventCategoryFilter(cat)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                eventCategoryFilter === cat
                                  ? 'bg-[#A855F7] text-white'
                                  : 'border border-white/15 bg-[#09090F] text-[#B6AEBD] hover:text-[#FFF4E4]'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>

                        <div className="relative w-full sm:w-56">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#B6AEBD]" />
                          <input
                            type="search"
                            value={eventSearch}
                            onChange={(e) => setEventSearch(e.target.value)}
                            placeholder="Search events..."
                            className="min-h-[38px] w-full rounded-lg border border-white/15 bg-[#09090F] pr-3 pl-8 text-xs text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Rich Event Cards */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {filteredCatalogEvents.map((ev) => {
                          const active = form.eventIds.includes(ev.id);
                          const fee = Number(ev.feeAmount || 0);
                          const slotsLeft =
                            typeof ev.slotsRemaining === 'number'
                              ? ev.slotsRemaining
                              : Number(ev.capacity || 100);
                          const disabled =
                            !active && (ev.isActive === false || slotsLeft <= 0 || fee <= 0);

                          return (
                            <motion.div
                              key={ev.id}
                              layout
                              className={`flex flex-col overflow-hidden rounded-xl border transition-all ${
                                active
                                  ? 'border-[#D7FF3F] bg-[#1A1332] shadow-[0_0_24px_rgba(215,255,63,0.12)]'
                                  : 'border-[#A855F7]/20 bg-[#09090F]/90 hover:border-[#A855F7]/50'
                              }`}
                            >
                              {/* Event Image + Fee + Category */}
                              <div className="relative h-32 w-full overflow-hidden bg-[#150E2A]">
                                {ev.image && (
                                  <img
                                    src={ev.image}
                                    alt={ev.title}
                                    loading="lazy"
                                    className="h-full w-full object-cover opacity-85 transition-transform duration-300 hover:scale-105"
                                  />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-[#09090F] via-[#09090F]/35 to-transparent" />
                                <span className="absolute top-2.5 left-2.5 rounded-md border border-white/20 bg-[#09090F]/80 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#C4B5FD] backdrop-blur-sm">
                                  {ev.category}
                                </span>
                                <span className="absolute top-2.5 right-2.5 rounded-md bg-[#D7FF3F] px-2.5 py-1 font-mono-tech text-xs font-extrabold text-[#09090F]">
                                  {fee > 0 ? `₹${fee}` : ev.feeDisplay || 'TBA'}
                                </span>
                              </div>

                              {/* Content */}
                              <div className="flex flex-1 flex-col justify-between p-4">
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="font-display text-base font-bold text-[#FFF4E4]">
                                      {ev.title}
                                    </h3>
                                    {active && (
                                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#D7FF3F]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#D7FF3F]">
                                        <Check className="h-3 w-3" /> In Cart
                                      </span>
                                    )}
                                  </div>

                                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#B6AEBD]">
                                    {ev.description}
                                  </p>
                                </div>

                                <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="text-[#C4B5FD]">{ev.participationType}</span>
                                    <span
                                      className={`font-mono-tech font-semibold ${
                                        ev.isActive === false
                                          ? 'text-[#FF287B]'
                                          : slotsLeft <= 10
                                          ? 'text-[#FF641E]'
                                          : 'text-[#D7FF3F]'
                                      }`}
                                    >
                                      {ev.isActive === false
                                        ? 'Registration Closed'
                                        : slotsLeft <= 0
                                        ? 'Sold Out'
                                        : `${slotsLeft} slots left`}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => toggleSelectEvent(ev.id)}
                                    className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg font-mono-tech text-xs font-bold uppercase transition-colors ${
                                      active
                                        ? 'border border-[#FF287B]/60 bg-[#FF287B]/15 text-[#FFF4E4] hover:bg-[#FF287B]'
                                        : 'bg-[#7938FF] text-white hover:bg-[#A855F7] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-[#B6AEBD]'
                                    }`}
                                  >
                                    {active ? (
                                      <>
                                        <X className="h-3.5 w-3.5" />
                                        <span>Remove Event</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3.5 w-3.5" />
                                        <span>
                                          {ev.isActive === false
                                            ? 'Closed'
                                            : slotsLeft <= 0
                                            ? 'Full'
                                            : `Select Event · ₹${fee}`}
                                        </span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>

                      {errors.eventId && <p className="text-xs font-semibold text-[#FF287B]">{errors.eventId}</p>}

                      {/* Team Details Forms for Selected Team Events */}
                      {selectedEvents
                        .filter((ev) => ev.isTeam)
                        .map((ev) => {
                          const team = form.teamByEvent[ev.id] || buildInitialTeamEntry(ev);
                          const evErr = teamErrors[ev.id] || {};
                          return (
                            <div
                              key={ev.id}
                              className="space-y-4 rounded-xl border border-[#A855F7]/30 bg-[#09090F] p-5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <h3 className="font-display text-lg font-bold text-[#FFF4E4]">
                                    Squad Details · {ev.title}
                                  </h3>
                                  <p className="text-xs text-[#B6AEBD]">
                                    Team size: {ev.minTeamSize}–{ev.maxTeamSize} members (Lead:{' '}
                                    {form.studentName || 'You'}).
                                  </p>
                                </div>

                                {team.teamMembers.length < ev.maxTeamSize - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => addTeamMemberForEvent(ev)}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D7FF3F] px-3 py-1.5 font-mono-tech text-xs font-bold text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Add Teammate</span>
                                  </button>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor={`reg-team-name-${ev.id}`}
                                  className="mb-1.5 block text-xs font-medium text-[#C4B5FD]"
                                >
                                  Team / Crew Name {ev.minTeamSize > 1 ? '*' : '(Optional)'}
                                </label>
                                <input
                                  id={`reg-team-name-${ev.id}`}
                                  type="text"
                                  value={team.teamName}
                                  onChange={(e) => updateEventTeamName(ev.id, e.target.value)}
                                  placeholder={`e.g., Neon Pulse (${ev.title})`}
                                  className="min-h-[44px] w-full rounded-lg border border-white/15 bg-[#120D24] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                                />
                                {evErr.teamName && (
                                  <p className="mt-1 text-xs text-[#FF287B]">{evErr.teamName}</p>
                                )}
                              </div>

                              {team.teamMembers.length > 0 && (
                                <div className="space-y-2.5">
                                  {team.teamMembers.map((member, idx) => (
                                    <div
                                      key={idx}
                                      className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                                    >
                                      <input
                                        type="text"
                                        aria-label={`${ev.title} Teammate ${idx + 2} Name`}
                                        value={member.name}
                                        onChange={(e) =>
                                          updateTeamMemberForEvent(ev.id, idx, 'name', e.target.value)
                                        }
                                        placeholder={`Member #${idx + 2} Full Name`}
                                        className="min-h-[42px] rounded-lg border border-white/15 bg-[#120D24] px-3 text-sm text-[#FFF4E4] sm:col-span-6"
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
                                        className="min-h-[42px] rounded-lg border border-white/15 bg-[#120D24] px-3 text-sm text-[#FFF4E4] sm:col-span-5"
                                      />
                                      <button
                                        type="button"
                                        aria-label={`Remove teammate ${idx + 2}`}
                                        disabled={team.teamMembers.length <= ev.minTeamSize - 1}
                                        onClick={() => removeTeamMemberForEvent(ev, idx)}
                                        className="flex min-h-[42px] items-center justify-center rounded-lg border border-white/15 text-[#B6AEBD] hover:border-[#FF287B] hover:text-[#FF287B] disabled:opacity-30 sm:col-span-1"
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
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F]"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back</span>
                        </button>

                        <MagneticButton
                          type="button"
                          onClick={handleNext}
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D7FF3F] px-7 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
                        >
                          <span>Review Order Summary</span>
                          <ArrowRight className="h-4 w-4" />
                        </MagneticButton>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 3: ORDER SUMMARY */}
                  {step === 3 && (
                    <motion.div
                      key="step-3"
                      initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                      transition={{ duration: 0.22 }}
                      className="space-y-6"
                    >
                      <div>
                        <h2 className="font-display text-2xl font-bold text-[#FFF4E4]">
                          Step 03 · Order Summary
                        </h2>
                        <p className="mt-1 text-sm text-[#B6AEBD]">
                          Verify participant details and selected event fees before proceeding to Cashfree Checkout.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/15 bg-[#09090F] p-5 sm:grid-cols-2">
                        <div>
                          <span className="font-mono-tech text-[10px] text-[#C4B5FD] uppercase">
                            Participant
                          </span>
                          <p className="mt-1 font-bold text-[#FFF4E4]">{form.studentName}</p>
                          <p className="text-xs text-[#B6AEBD]">
                            {form.department} · {form.yearOfStudy}
                          </p>
                          <p className="text-xs text-[#B6AEBD]">{form.collegeName}</p>
                        </div>
                        <div>
                          <span className="font-mono-tech text-[10px] text-[#C4B5FD] uppercase">
                            Contact Info
                          </span>
                          <p className="mt-1 text-sm font-semibold text-[#FFF4E4]">{form.email}</p>
                          <p className="text-xs text-[#B6AEBD]">{form.mobile}</p>
                        </div>
                      </div>

                      <div className="space-y-2.5 rounded-xl border border-white/15 bg-[#09090F] p-5">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                          <span className="font-mono-tech text-xs font-semibold text-[#C4B5FD] uppercase">
                            Selected Events ({selectedEvents.length})
                          </span>
                          <span className="font-mono-tech text-xs text-[#B6AEBD]">Fee (INR)</span>
                        </div>
                        {selectedEvents.map((ev) => {
                          const team = form.teamByEvent[ev.id];
                          return (
                            <div
                              key={ev.id}
                              className="flex items-center justify-between border-b border-white/5 py-2 text-sm last:border-0"
                            >
                              <div>
                                <p className="font-semibold text-[#FFF4E4]">{ev.title}</p>
                                <p className="text-xs text-[#B6AEBD]">
                                  {ev.participationType} · {ev.scheduleDay}
                                  {ev.isTeam && team?.teamName ? ` · Team: ${team.teamName}` : ''}
                                </p>
                              </div>
                              <span className="font-mono-tech font-bold text-[#D7FF3F]">
                                ₹{Number(ev.feeAmount || 0)}
                              </span>
                            </div>
                          );
                        })}
                        <div className="flex items-center justify-between border-t border-white/15 pt-3">
                          <span className="font-display text-base font-bold text-[#FFF4E4]">
                            Total Payable Amount
                          </span>
                          <span className="font-display text-2xl font-extrabold text-[#D7FF3F]">
                            ₹{totalPayableAmount}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={form.acceptedGuidelines}
                            onChange={(e) => updateField('acceptedGuidelines', e.target.checked)}
                            className="mt-1 h-4 w-4 accent-[#D7FF3F]"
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
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F]"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Edit Events</span>
                        </button>

                        <MagneticButton
                          type="button"
                          disabled={Boolean(duplicateAlert)}
                          onClick={handleNext}
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D7FF3F] px-8 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-50"
                        >
                          <span>Proceed to Secure Payment</span>
                          <ArrowRight className="h-4 w-4" />
                        </MagneticButton>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 4: SECURE CASHFREE CHECKOUT & VERIFICATION */}
                  {step === 4 && (
                    <motion.div
                      key="step-4"
                      initial={prefersReduced ? false : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, x: -16 }}
                      transition={{ duration: 0.22 }}
                      className="space-y-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 pb-5">
                        <div>
                          <span className="font-mono-tech text-[11px] font-semibold tracking-widest text-[#C4B5FD] uppercase">
                            Cashfree Hosted Checkout ·{' '}
                            {paymentConfig.mode === 'production' ? 'LIVE' : 'SANDBOX'}
                          </span>
                          <h2 className="font-display mt-1 text-2xl font-bold text-[#FFF4E4]">
                            Step 04 · Secure Online Payment
                          </h2>
                          <p className="mt-1 text-sm text-[#B6AEBD]">
                            Complete one combined payment of{' '}
                            <strong className="text-[#D7FF3F]">₹{totalPayableAmount}</strong> for all{' '}
                            {selectedEvents.length} selected event(s).
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-2 rounded-lg border border-[#D7FF3F]/40 bg-[#09090F] px-3 py-2 text-xs font-semibold text-[#D7FF3F]">
                          <ShieldCheck className="h-4 w-4" />
                          <span>256-Bit Encrypted</span>
                        </div>
                      </div>

                      {/* Verification / Pending / Failure / Cancelled Banner */}
                      {verifyingPayment && (
                        <div className="flex items-center gap-3 rounded-xl border border-[#A855F7]/50 bg-[#7938FF]/15 p-5">
                          <Loader2 className="h-6 w-6 animate-spin text-[#D7FF3F]" />
                          <div>
                            <p className="font-bold text-[#FFF4E4]">
                              Verifying payment with Cashfree backend...
                            </p>
                            <p className="text-xs text-[#C4B5FD]">
                              Please wait while we confirm order {activeOrderId}. Do not close this tab.
                            </p>
                          </div>
                        </div>
                      )}

                      {!verifyingPayment && paymentState.status === 'PENDING' && activeOrderId && (
                        <div className="space-y-3 rounded-xl border border-[#A855F7]/50 bg-[#7938FF]/15 p-5">
                          <div className="flex items-center gap-3">
                            <Loader2 className="h-5 w-5 animate-spin text-[#D7FF3F]" />
                            <div>
                              <p className="font-bold text-[#FFF4E4]">
                                Payment Verification In Progress
                              </p>
                              <p className="text-xs text-[#C4B5FD]">
                                Order {activeOrderId} · Checking Cashfree status automatically...
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => verifyOrderWithBackend(activeOrderId, { usePostVerify: true })}
                            className="inline-flex items-center gap-2 rounded-lg border border-[#D7FF3F] bg-[#09090F] px-4 py-2 text-xs font-semibold text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Check Payment Status Now</span>
                          </button>
                        </div>
                      )}

                      {!verifyingPayment &&
                        ['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentState.status) && (
                          <div className="space-y-3 rounded-xl border border-[#FF287B] bg-[#FF287B]/12 p-5">
                            <div className="flex items-start gap-3">
                              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF287B]" />
                              <div>
                                <p className="font-bold text-[#FFF4E4]">
                                  Payment {paymentState.status}
                                </p>
                                <p className="mt-1 text-xs text-[#FFF4E4]/85">
                                  {paymentState.message} Your participant details and {selectedEvents.length}{' '}
                                  selected event(s) are preserved below.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                      {/* Accepted Online Methods Grid */}
                      <div className="rounded-xl border border-white/15 bg-[#09090F] p-5">
                        <p className="font-mono-tech text-xs font-semibold text-[#C4B5FD] uppercase">
                          Supported Cashfree Online Payment Channels
                        </p>
                        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[
                            { icon: QrCode, label: 'Dynamic UPI QR', sub: 'Exact order amount' },
                            { icon: Wallet, label: 'GPay / PhonePe / Paytm', sub: 'BHIM & UPI Intent' },
                            { icon: CreditCard, label: 'Credit & Debit Cards', sub: 'Visa, MC, RuPay' },
                            { icon: Landmark, label: 'NetBanking & Wallets', sub: 'All major banks' },
                          ].map((ch) => {
                            const Icon = ch.icon;
                            return (
                              <div
                                key={ch.label}
                                className="rounded-lg border border-white/10 bg-[#120D24] p-3.5"
                              >
                                <Icon className="h-5 w-5 text-[#D7FF3F]" />
                                <p className="mt-2 text-xs font-bold text-[#FFF4E4]">{ch.label}</p>
                                <p className="text-[11px] text-[#B6AEBD]">{ch.sub}</p>
                              </div>
                            );
                          })}
                        </div>
                        <p className="mt-4 text-xs text-[#B6AEBD]">
                          All transactions are processed exclusively via Cashfree&apos;s secure checkout
                          session. We never store card numbers, CVV, or UPI PINs.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <button
                          type="button"
                          disabled={creatingOrder || verifyingPayment}
                          onClick={() => setStep(3)}
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-[#FFF4E4] hover:border-[#D7FF3F] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back to Summary</span>
                        </button>

                        <MagneticButton
                          type="button"
                          disabled={!isReadyToPay || creatingOrder || verifyingPayment}
                          onClick={() => handlePayWithCashfree()}
                          className="inline-flex min-h-[50px] items-center gap-2.5 rounded-xl bg-[#D7FF3F] px-8 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase shadow-[0_8px_30px_rgba(215,255,63,0.28)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {creatingOrder ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Creating Cashfree Order...</span>
                            </>
                          ) : verifyingPayment ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Verifying Payment...</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-4 w-4" />
                              <span>
                                {['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentState.status)
                                  ? `Retry · Pay ₹${totalPayableAmount} Securely`
                                  : `Pay ₹${totalPayableAmount} Securely`}
                              </span>
                            </>
                          )}
                        </MagneticButton>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 5: SERVER-VERIFIED CONFIRMATION + PDF RECEIPT + QR PASSES */}
                  {step === 5 &&
                    confirmedOrder?.paymentStatus === 'PAID' &&
                    confirmedOrder?.registrationStatus === 'CONFIRMED' &&
                    confirmedPasses.length > 0 && (
                      <motion.div
                        key="step-5"
                        initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.35 }}
                        className="space-y-6"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/12 pb-6">
                          <div className="flex items-center gap-4">
                            <motion.div
                              initial={prefersReduced ? false : { scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D7FF3F] text-[#09090F]"
                            >
                              <CheckCircle2 className="h-8 w-8" />
                            </motion.div>
                            <div>
                              <span className="font-mono-tech text-xs font-bold tracking-widest text-[#D7FF3F] uppercase">
                                Cashfree Verified PAID · Registration Confirmed
                              </span>
                              <h2 className="font-display text-2xl font-extrabold text-[#FFF4E4] sm:text-3xl">
                                Passes Ready · ₹{confirmedOrder.amount} Paid
                              </h2>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[#A855F7]/50 bg-[#7938FF]/15 px-4 py-2 font-mono-tech text-xs font-bold text-[#FFF4E4]">
                            REG ID: {confirmedOrder.registrationId}
                          </div>
                        </div>

                        {/* Verified Receipt & Bulk Pass Downloads */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D7FF3F]/35 bg-[#09090F] p-5">
                          <div>
                            <p className="text-sm font-semibold text-[#FFF4E4]">
                              Download Your Verified Receipt &amp; Stage QR Passes
                            </p>
                            <p className="text-xs text-[#B6AEBD]">
                              Cashfree Order: {confirmedOrder.orderId}
                              {confirmedReceipt?.cashfreePaymentId
                                ? ` · Txn Ref: ${confirmedReceipt.cashfreePaymentId}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2.5">
                            {confirmedReceipt && (
                              <button
                                type="button"
                                onClick={handleDownloadReceipt}
                                disabled={Boolean(downloadingKey)}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A855F7] px-5 py-2.5 font-display text-xs font-extrabold tracking-wider text-white uppercase hover:bg-[#7938FF] disabled:opacity-60"
                              >
                                <Receipt className="h-4 w-4" />
                                <span>
                                  {downloadingKey === 'RECEIPT'
                                    ? 'Generating...'
                                    : 'Download Payment Receipt (PDF)'}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={handleDownloadAllPdf}
                              disabled={Boolean(downloadingKey)}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D7FF3F] px-5 py-2.5 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:opacity-60"
                            >
                              <Download className="h-4 w-4" />
                              <span>
                                {downloadingKey === 'ALL'
                                  ? 'Generating PDF...'
                                  : `Download ${
                                      confirmedPasses.length > 1
                                        ? `All ${confirmedPasses.length} Passes`
                                        : 'Stage Pass'
                                    } (PDF)`}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={registerMoreEvents}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 font-mono-tech text-xs font-semibold text-[#FFF4E4] uppercase hover:border-[#FF287B]"
                            >
                              <RefreshCw className="h-4 w-4 text-[#FF287B]" />
                              <span>Register More Events</span>
                            </button>
                          </div>
                        </div>

                        {/* Separate Event QR Passes */}
                        <div className="space-y-4">
                          {confirmedPasses.map((pass, idx) => (
                            <div
                              key={pass.registrationCode}
                              className="overflow-hidden rounded-xl border border-[#D7FF3F]/40 bg-[#09090F]"
                            >
                              <div className="grid h-1.5 grid-cols-3">
                                <div className="bg-[#D7FF3F]" />
                                <div className="bg-[#FF287B]" />
                                <div className="bg-[#7938FF]" />
                              </div>

                              <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-9">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 sm:col-span-2">
                                    <div>
                                      <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                        Event Pass #{idx + 1} of {confirmedPasses.length}
                                      </span>
                                      <h3 className="font-display text-xl font-extrabold text-[#D7FF3F]">
                                        {pass.eventTitle}
                                      </h3>
                                    </div>
                                    <span className="rounded-lg border border-[#D7FF3F] bg-[#D7FF3F]/15 px-3 py-1.5 font-mono-tech text-sm font-bold text-[#D7FF3F]">
                                      {pass.registrationCode}
                                    </span>
                                  </div>

                                  <div>
                                    <span className="font-mono-tech text-[10px] text-[#B6AEBD] uppercase">
                                      Participant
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
                                    <p className="text-xs text-[#D7FF3F]">
                                      Verified PAID · {pass.feeDisplay} ({pass.paymentMethod})
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-col items-center justify-center gap-3 border-t border-white/10 pt-4 lg:col-span-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                                  {passQrMap[pass.registrationCode] ? (
                                    <img
                                      src={passQrMap[pass.registrationCode]}
                                      alt={`Check-in QR for ${pass.eventTitle}`}
                                      className="h-32 w-32 rounded-lg border border-white/20 bg-[#FFF4E4] p-1.5"
                                    />
                                  ) : (
                                    <div className="flex h-32 w-32 items-center justify-center rounded-lg border border-white/15 text-xs text-[#B6AEBD]">
                                      Generating QR...
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSinglePdf(pass)}
                                    disabled={Boolean(downloadingKey)}
                                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D7FF3F] bg-[#D7FF3F]/15 px-3 py-2 font-mono-tech text-[11px] font-bold text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Download Pass</span>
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

            {/* RIGHT COLUMN: Sticky Order Summary & Dynamic Cart (Desktop) */}
            {step < 5 && (
              <aside className="hidden lg:sticky lg:top-28 lg:col-span-4 lg:block">
                <div className="rounded-2xl border border-[#A855F7]/30 bg-[#120D24]/90 p-6 shadow-[0_24px_60px_rgba(12,4,28,0.65)] backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-white/12 pb-4">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="h-5 w-5 text-[#D7FF3F]" />
                      <h2 className="font-display text-lg font-bold text-[#FFF4E4]">
                        Event Cart
                      </h2>
                    </div>
                    <span className="rounded-full bg-[#A855F7]/25 px-2.5 py-0.5 font-mono-tech text-xs font-bold text-[#C4B5FD]">
                      {selectedEvents.length} Selected
                    </span>
                  </div>

                  {form.studentName && (
                    <div className="mt-4 rounded-xl border border-white/10 bg-[#09090F] p-3 text-xs">
                      <p className="font-semibold text-[#FFF4E4]">{form.studentName}</p>
                      <p className="truncate text-[#B6AEBD]">{form.email || 'Add email'}</p>
                    </div>
                  )}

                  <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                    {selectedEvents.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/15 bg-[#09090F]/60 p-5 text-center text-xs text-[#B6AEBD]">
                        No events in your cart yet. Select one or more events in Step 2.
                      </div>
                    ) : (
                      selectedEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#09090F] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#FFF4E4]">{ev.title}</p>
                            <p className="text-[11px] text-[#B6AEBD]">{ev.category}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono-tech text-xs font-bold text-[#D7FF3F]">
                              ₹{Number(ev.feeAmount || 0)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${ev.title}`}
                              disabled={creatingOrder || verifyingPayment}
                              onClick={() => toggleSelectEvent(ev.id)}
                              className="rounded p-1 text-[#B6AEBD] hover:bg-[#FF287B]/20 hover:text-[#FF287B] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-5 space-y-2 border-t border-white/12 pt-4">
                    <div className="flex items-center justify-between text-xs text-[#B6AEBD]">
                      <span>Selected Events</span>
                      <span>{selectedEvents.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#FFF4E4]">
                        Total Payable (INR)
                      </span>
                      <span className="font-display text-2xl font-extrabold text-[#D7FF3F]">
                        ₹{totalPayableAmount}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={primaryCartAction}
                    disabled={
                      step === 4
                        ? !isReadyToPay || creatingOrder || verifyingPayment
                        : selectedEvents.length === 0 && step >= 2
                    }
                    className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D7FF3F] px-5 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase transition hover:bg-[#FFF4E4] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {step === 4 && (creatingOrder || verifyingPayment) ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    <span>
                      {step === 1
                        ? 'Next: Select Events'
                        : step === 2
                        ? `Next: Review (${selectedEvents.length})`
                        : step === 3
                        ? `Proceed · ₹${totalPayableAmount}`
                        : creatingOrder
                        ? 'Starting Cashfree...'
                        : verifyingPayment
                        ? 'Verifying Payment...'
                        : ['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentState.status)
                        ? `Retry · Pay ₹${totalPayableAmount}`
                        : `Pay ₹${totalPayableAmount} Securely`}
                    </span>
                  </button>

                  <p className="mt-3 text-center font-mono-tech text-[10px] text-[#B6AEBD]">
                    Dynamic UPI QR · GPay · PhonePe · Cards · NetBanking
                  </p>
                </div>
              </aside>
            )}
          </div>
        </div>

        {/* MOBILE STICKY BOTTOM PAYMENT SUMMARY BAR */}
        {step < 5 && (
          <div className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#A855F7]/40 bg-[#0D081B]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div>
                <p className="font-mono-tech text-[10px] text-[#C4B5FD] uppercase">
                  {selectedEvents.length} Event{selectedEvents.length === 1 ? '' : 's'} Selected
                </p>
                <p className="font-display text-xl font-extrabold text-[#D7FF3F]">
                  ₹{totalPayableAmount}
                </p>
              </div>
              <button
                type="button"
                onClick={primaryCartAction}
                disabled={
                  step === 4
                    ? !isReadyToPay || creatingOrder || verifyingPayment
                    : selectedEvents.length === 0 && step >= 2
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D7FF3F] px-5 py-2.5 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase disabled:cursor-not-allowed disabled:opacity-50"
              >
                {step === 4 && (creatingOrder || verifyingPayment) ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>
                  {step === 4
                    ? creatingOrder
                      ? 'Starting...'
                      : verifyingPayment
                      ? 'Verifying...'
                      : ['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentState.status)
                      ? `Retry · ₹${totalPayableAmount}`
                      : `Pay ₹${totalPayableAmount} Securely`
                    : 'Continue'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}

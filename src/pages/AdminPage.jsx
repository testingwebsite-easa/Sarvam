import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  IndianRupee,
  KeyRound,
  Layers,
  LogOut,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useFestivalData } from '../context/FestivalDataContext';
import { useAuth } from '../context/AuthContext';
import { eventCategories, imageMap } from '../config/eventsData';
import PassQrScanner from '../components/admin/PassQrScanner';
import {
  adminCreateEvent,
  adminDeleteEvent,
  adminDeleteRegistration,
  adminGetInquiries,
  adminGetLoadBalancerStatus,
  adminGetPayments,
  adminGetRegistrations,
  adminGetSecurityStatus,
  adminRevokeOtherSessions,
  adminSyncPaymentOrder,
  adminUnblockIp,
  adminUpdateEvent,
  adminUpdateSchedule,
} from '../utils/api';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';

const ADMIN_TABS = [
  { id: 'payments', label: 'Payments & Revenue', icon: CreditCard },
  { id: 'registrations', label: 'Confirmed Passes', icon: FileSpreadsheet },
  { id: 'scanner', label: 'Pass Scanner', icon: QrCode },
  { id: 'events', label: 'Events, Fees & Slots', icon: Sparkles },
  { id: 'schedule', label: 'Festival Schedule', icon: CalendarClock },
  { id: 'inquiries', label: 'Inquiries & Security', icon: MessageSquare },
];

const VISUAL_THEMES = Object.keys(imageMap);
const ACCENT_OPTIONS = [
  { label: 'Electric Purple', value: '#7938FF' },
  { label: 'Hot Pink', value: '#FF287B' },
  { label: 'Festival Orange', value: '#FF641E' },
  { label: 'Acid Lime', value: '#D7FF3F' },
];

function buildNewEventDraft() {
  return {
    id: null,
    title: '',
    tagline: '',
    category: 'Performing Arts',
    imageKey: 'solo-dance',
    accent: '#7938FF',
    participationType: 'Individual',
    isTeam: false,
    minTeamSize: 1,
    maxTeamSize: 1,
    feeAmount: 200,
    feeDisplay: '₹200',
    paymentRequired: true,
    capacity: 100,
    isActive: true,
    scheduleDay: 'Day 01',
    timeSlot: 'Slot TBA',
    venue: 'Main Auditorium',
    duration: '5 mins',
    eligibility: 'Open to bona fide college students with valid institutional ID.',
    description: '',
    rulesText:
      'Carry valid college photo ID.\nReport 30 minutes prior to stage call.',
    coordinator: {
      name: 'Event Coordinator Desk',
      role: 'Event Coordinator',
      contact: 'sarvam2027@easacollege.example',
    },
  };
}

function csvEscape(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export default function AdminPage() {
  const {
    events,
    schedule,
    setEventsFromServer,
    setScheduleFromServer,
  } = useFestivalData();
  const {
    adminProfile: adminUser,
    authProvider,
    updatePassword,
    signOut,
    refreshAuth,
  } = useAuth();

  // Active workspace tab
  const [activeTab, setActiveTab] = useState('payments');

  // Payments & Revenue state
  const [paymentsOverview, setPaymentsOverview] = useState(null);
  const [payFilterStatus, setPayFilterStatus] = useState('ALL');
  const [payFilterEvent, setPayFilterEvent] = useState('all');
  const [paySearch, setPaySearch] = useState('');
  const [paySyncingOrderId, setPaySyncingOrderId] = useState('');
  const [payActionMsg, setPayActionMsg] = useState(null);

  // Registrations state
  const [registrations, setRegistrations] = useState([]);
  const [regFilterEvent, setRegFilterEvent] = useState('all');
  const [regSearch, setRegSearch] = useState('');
  const [regLoading, setRegLoading] = useState(false);
  const [confirmDeleteRegId, setConfirmDeleteRegId] = useState(null);

  // Inquiries, Load Balancer & Security state
  const [inquiries, setInquiries] = useState([]);
  const [lbStatus, setLbStatus] = useState(null);
  const [securityStatus, setSecurityStatus] = useState(null);
  const [securityActionMsg, setSecurityActionMsg] = useState(null);

  // Event create/edit state
  const [selectedEventId, setSelectedEventId] = useState('');
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [eventDraft, setEventDraft] = useState(null);
  const [eventFieldErrors, setEventFieldErrors] = useState({});
  const [eventSaving, setEventSaving] = useState(false);
  const [eventBanner, setEventBanner] = useState(null);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(false);

  // Schedule editor state
  const [scheduleDraft, setScheduleDraft] = useState(schedule);
  const [scheduleDayIdx, setScheduleDayIdx] = useState(0);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleBanner, setScheduleBanner] = useState(null);

  // Password change state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwStatus, setPwStatus] = useState(null);
  const [pwSaving, setPwSaving] = useState(false);

  const loadAdminWorkspace = useCallback(async () => {
    setRegLoading(true);
    try {
      const [regRes, payRes, inqRes, lbRes, secRes] = await Promise.all([
        adminGetRegistrations({ eventId: regFilterEvent, q: regSearch }),
        adminGetPayments({
          paymentStatus: payFilterStatus,
          eventId: payFilterEvent,
          q: paySearch,
        }).catch(() => null),
        adminGetInquiries(),
        adminGetLoadBalancerStatus().catch(() => null),
        adminGetSecurityStatus().catch(() => null),
      ]);
      setRegistrations(regRes.registrations || []);
      if (payRes) setPaymentsOverview(payRes);
      setInquiries(inqRes.inquiries || []);
      if (lbRes) setLbStatus(lbRes);
      if (secRes) setSecurityStatus(secRes);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        await refreshAuth();
      }
    } finally {
      setRegLoading(false);
    }
  }, [regFilterEvent, regSearch, payFilterStatus, payFilterEvent, paySearch, refreshAuth]);

  useEffect(() => {
    if (adminUser) {
      loadAdminWorkspace();
    }
  }, [adminUser, loadAdminWorkspace]);

  // Keep selected event synced unless creating a new event
  useEffect(() => {
    if (isCreatingEvent || !events.length) return;
    const targetId =
      selectedEventId && events.some((e) => e.id === selectedEventId)
        ? selectedEventId
        : events[0].id;
    setSelectedEventId(targetId);
    const ev = events.find((e) => e.id === targetId);
    if (ev) {
      setEventDraft({
        ...ev,
        rulesText: (ev.rules || []).join('\n'),
      });
    }
  }, [events, selectedEventId, isCreatingEvent]);

  useEffect(() => {
    if (schedule?.days?.length) {
      setScheduleDraft(structuredClone(schedule));
    }
  }, [schedule]);

  const handleLogout = async () => {
    await signOut();
    setRegistrations([]);
    setInquiries([]);
  };

  const handleDeleteReg = async (id) => {
    try {
      await adminDeleteRegistration(id);
      setRegistrations((prev) => prev.filter((r) => r.id !== id));
      setConfirmDeleteRegId(null);
    } catch (err) {
      alert(err.message || 'Could not remove registration.');
    }
  };

  const handleSyncPaymentOrder = async (orderId) => {
    setPaySyncingOrderId(orderId);
    setPayActionMsg(null);
    try {
      const res = await adminSyncPaymentOrder(orderId);
      setPayActionMsg({
        type: res.verified ? 'success' : 'info',
        text: res.message || `Synced order ${orderId}: ${res.paymentStatus}`,
      });
      await loadAdminWorkspace();
    } catch (err) {
      setPayActionMsg({
        type: 'error',
        text: err.message || 'Unable to verify order with Cashfree.',
      });
    } finally {
      setPaySyncingOrderId('');
    }
  };

  const handleExportPaymentsCsv = () => {
    const rowsData = paymentsOverview?.orders || [];
    const headers = [
      'Registration ID',
      'Participant Name',
      'Email',
      'Mobile',
      'College',
      'Selected Events',
      'Total Amount (INR)',
      'Payment Status',
      'Registration Status',
      'Cashfree Order ID',
      'Cashfree Payment ID',
      'Payment Method',
      'Bank Ref',
      'Paid At',
      'Created At',
    ];
    const rows = rowsData.map((ord) => [
      ord.registrationId,
      ord.participantName,
      ord.email,
      ord.phone,
      ord.college,
      (ord.events || []).map((e) => `${e.eventName} (Rs.${e.eventPrice})`).join('; '),
      ord.totalAmount,
      ord.paymentStatus,
      ord.registrationStatus,
      ord.payment?.cashfreeOrderId || '',
      ord.payment?.cashfreePaymentId || '',
      ord.payment?.paymentMethod || '',
      ord.payment?.bankReference || '',
      ord.payment?.paidAt || '',
      ord.createdAt,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sarvam27-payments-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'Pass Code',
      'Student Name',
      'College Name',
      'Department',
      'Year',
      'Email',
      'Mobile',
      'Event',
      'Team Name',
      'Team Members',
      'Payment Status',
      'Payment Reference',
      'Submitted At',
    ];
    const rows = registrations.map((r) => [
      r.registrationCode,
      r.studentName,
      r.collegeName,
      r.department,
      r.yearOfStudy,
      r.email,
      r.mobile,
      r.eventTitle,
      r.teamName || '',
      (r.teamMembers || [])
        .map((m) => `${m.name}${m.department ? ` (${m.department})` : ''}`)
        .join('; '),
      r.paymentStatus,
      r.paymentReference || '',
      r.createdAt,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sarvam27-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const startCreateNewEvent = () => {
    setIsCreatingEvent(true);
    setConfirmDeleteEvent(false);
    setEventFieldErrors({});
    setEventBanner(null);
    setEventDraft(buildNewEventDraft());
  };

  const handleSelectExistingEvent = (evId) => {
    setIsCreatingEvent(false);
    setConfirmDeleteEvent(false);
    setEventFieldErrors({});
    setEventBanner(null);
    setSelectedEventId(evId);
  };

  const handleSaveOrCreateEvent = async (e) => {
    e.preventDefault();
    if (!eventDraft) return;
    setEventSaving(true);
    setEventBanner(null);
    setEventFieldErrors({});

    try {
      const rulesArray = eventDraft.rulesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const payload = {
        title: eventDraft.title,
        tagline: eventDraft.tagline,
        category: eventDraft.category,
        imageKey: eventDraft.imageKey || 'technical-events',
        accent: eventDraft.accent || '#7938FF',
        participationType: eventDraft.participationType,
        isTeam: Boolean(eventDraft.isTeam),
        minTeamSize: Number(eventDraft.minTeamSize),
        maxTeamSize: Number(eventDraft.maxTeamSize),
        feeAmount:
          eventDraft.feeAmount === '' || eventDraft.feeAmount === null
            ? 0
            : Number(eventDraft.feeAmount),
        feeDisplay:
          Number(eventDraft.feeAmount) > 0
            ? `₹${Number(eventDraft.feeAmount)}`
            : eventDraft.feeDisplay,
        paymentRequired: Number(eventDraft.feeAmount || 0) > 0,
        capacity: Number(eventDraft.capacity || 100),
        isActive: eventDraft.isActive !== false,
        scheduleDay: eventDraft.scheduleDay,
        timeSlot: eventDraft.timeSlot,
        venue: eventDraft.venue,
        duration: eventDraft.duration,
        eligibility: eventDraft.eligibility,
        description: eventDraft.description,
        rules: rulesArray,
        coordinator: eventDraft.coordinator,
      };

      if (isCreatingEvent) {
        const res = await adminCreateEvent(payload);
        if (res.events) {
          setEventsFromServer(res.events);
        }
        setIsCreatingEvent(false);
        setSelectedEventId(res.event.id);
        setEventBanner({
          type: 'success',
          text: `Created new event "${res.event.title}" and published it to Events & Registration.`,
        });
      } else {
        const res = await adminUpdateEvent(eventDraft.id, payload);
        if (res.events) {
          setEventsFromServer(res.events);
        }
        setEventBanner({
          type: 'success',
          text: `Updated "${res.event.title}" across public Events, Event Details & Registration.`,
        });
      }
    } catch (err) {
      if (err.fieldErrors) {
        setEventFieldErrors(err.fieldErrors);
      }
      setEventBanner({
        type: 'error',
        text: err.message || 'Unable to save event.',
      });
    } finally {
      setEventSaving(false);
    }
  };

  const handleDeleteCurrentEvent = async () => {
    if (!eventDraft?.id) return;
    setEventSaving(true);
    setEventBanner(null);
    try {
      const res = await adminDeleteEvent(eventDraft.id);
      if (res.events) {
        setEventsFromServer(res.events);
        setSelectedEventId(res.events[0]?.id || '');
      }
      setConfirmDeleteEvent(false);
      setEventBanner({
        type: 'success',
        text: `Removed "${eventDraft.title}" from the active catalog.`,
      });
    } catch (err) {
      setEventBanner({
        type: 'error',
        text: err.message || 'Could not delete event.',
      });
    } finally {
      setEventSaving(false);
    }
  };

  const activeScheduleDay = scheduleDraft.days?.[scheduleDayIdx] || scheduleDraft.days?.[0];

  const updateScheduleDayField = (field, value) => {
    setScheduleDraft((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) =>
        idx === scheduleDayIdx ? { ...day, [field]: value } : day
      ),
    }));
  };

  const updateScheduleItemField = (itemIdx, field, value) => {
    setScheduleDraft((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) =>
        idx === scheduleDayIdx
          ? {
              ...day,
              items: day.items.map((it, i) => (i === itemIdx ? { ...it, [field]: value } : it)),
            }
          : day
      ),
    }));
  };

  const addScheduleSlot = () => {
    const newId = `slot-${Date.now().toString(36)}`;
    setScheduleDraft((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) =>
        idx === scheduleDayIdx
          ? {
              ...day,
              items: [
                ...day.items,
                {
                  id: newId,
                  timeSlot: 'New Time Slot (TBA)',
                  title: 'New Festival Session',
                  venue: 'Main Auditorium',
                  category: 'Performing Arts',
                  description: 'Describe session details, reporting time, and stage notes.',
                  highlight: false,
                },
              ],
            }
          : day
      ),
    }));
  };

  const moveScheduleSlot = (itemIdx, direction) => {
    setScheduleDraft((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) => {
        if (idx !== scheduleDayIdx) return day;
        const targetIdx = itemIdx + direction;
        if (targetIdx < 0 || targetIdx >= day.items.length) return day;
        const nextItems = [...day.items];
        const [moved] = nextItems.splice(itemIdx, 1);
        nextItems.splice(targetIdx, 0, moved);
        return { ...day, items: nextItems };
      }),
    }));
  };

  const removeScheduleSlot = (itemIdx) => {
    setScheduleDraft((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) =>
        idx === scheduleDayIdx
          ? { ...day, items: day.items.filter((_, i) => i !== itemIdx) }
          : day
      ),
    }));
  };

  const handleSaveSchedule = async () => {
    setScheduleSaving(true);
    setScheduleBanner(null);
    try {
      const res = await adminUpdateSchedule(scheduleDraft);
      if (res.schedule) {
        setScheduleFromServer(res.schedule);
      }
      setScheduleBanner({
        type: 'success',
        text: 'Festival schedule updated and synced live to /schedule.',
      });
    } catch (err) {
      setScheduleBanner({
        type: 'error',
        text: err.message || 'Unable to save schedule.',
      });
    } finally {
      setScheduleSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwSaving(true);
    setPwStatus(null);
    try {
      const res = await updatePassword(pwForm);
      setPwStatus({ type: 'success', text: res.message });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      const secRes = await adminGetSecurityStatus().catch(() => null);
      if (secRes) setSecurityStatus(secRes);
    } catch (err) {
      setPwStatus({ type: 'error', text: err.message || 'Could not update password.' });
    } finally {
      setPwSaving(false);
    }
  };

  const handleUnblockIp = async (ipAddress) => {
    try {
      const res = await adminUnblockIp(ipAddress);
      if (res.securityStatus) setSecurityStatus(res.securityStatus);
      setSecurityActionMsg({
        type: 'success',
        text: `Unblocked IP ${ipAddress} from quarantine.`,
      });
    } catch (err) {
      setSecurityActionMsg({
        type: 'error',
        text: err.message || 'Unable to unblock IP.',
      });
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const res = await adminRevokeOtherSessions();
      setSecurityActionMsg({
        type: 'success',
        text: res.message || 'All other organizer sessions revoked.',
      });
      const secRes = await adminGetSecurityStatus().catch(() => null);
      if (secRes) setSecurityStatus(secRes);
    } catch (err) {
      setSecurityActionMsg({
        type: 'error',
        text: err.message || 'Unable to revoke sessions.',
      });
    }
  };

  const statsSummary = useMemo(() => {
    const colleges = new Set(registrations.map((r) => r.collegeName.trim().toLowerCase()));
    const teamCount = registrations.filter((r) => Boolean(r.teamName)).length;
    return {
      total: registrations.length,
      teams: teamCount,
      solo: registrations.length - teamCount,
      colleges: colleges.size,
      inquiries: inquiries.length,
    };
  }, [registrations, inquiries]);

  return (
    <PageTransition>
      <RouteMeta
        title="Organizer Console"
        description="Restricted SARVAM 2027 administration console."
        noIndex
      />

      <div className="relative z-10 min-h-[85vh] pt-28 pb-24 font-sans sm:pt-32">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          {adminUser && (
            /* ------------ AUTHENTICATED ORGANIZER DASHBOARD ------------ */
            <div className="space-y-8">
              {/* Header Bar */}
              <div className="flex flex-col gap-4 border-b border-[#FFF4E4]/15 pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#D7FF3F]">
                    SARVAM 2027 Organizer Dashboard
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#FFF4E4] sm:text-3xl">
                    Operations & Schedule Control
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-lg border border-[#FFF4E4]/15 bg-[#11111B] px-3.5 py-2 text-xs text-[#FFF4E4]">
                    Signed in as <strong className="text-[#D7FF3F]">{adminUser.username}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={loadAdminWorkspace}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3.5 py-2 text-xs font-medium text-[#FFF4E4] hover:border-[#D7FF3F]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#FF287B]/70 bg-[#FF287B]/15 px-4 py-2 text-xs font-semibold text-[#FFF4E4] hover:bg-[#FF287B] hover:text-[#09090F]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>

              {/* Summary Metrics */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: 'Total Registrations', val: statsSummary.total, color: '#D7FF3F' },
                  { label: 'Team Entries', val: statsSummary.teams, color: '#7938FF' },
                  { label: 'Solo Entries', val: statsSummary.solo, color: '#FF287B' },
                  { label: 'Unique Colleges', val: statsSummary.colleges, color: '#FF641E' },
                  { label: 'Active Events', val: events.length, color: '#FFF4E4' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-[#FFF4E4]/12 bg-[#11111B] p-5">
                    <p className="text-xs font-medium text-[#B6AEBD]">{stat.label}</p>
                    <p
                      className="mt-1.5 text-3xl font-bold tabular-nums"
                      style={{ color: stat.color }}
                    >
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Workspace Tabs */}
              <div role="tablist" aria-label="Dashboard sections" className="flex flex-wrap gap-2">
                {ADMIN_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                        active
                          ? 'bg-[#D7FF3F] text-[#09090F]'
                          : 'border border-[#FFF4E4]/15 bg-[#11111B] text-[#B6AEBD] hover:text-[#FFF4E4]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 0: CASHFREE PAYMENT & REVENUE MANAGEMENT */}
              {activeTab === 'payments' && (
                <div className="space-y-6">
                  {/* Revenue KPIs */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                    {[
                      {
                        label: 'Total Verified Revenue',
                        val: `₹${Number(paymentsOverview?.metrics?.totalRevenue || 0).toLocaleString('en-IN')}`,
                        color: '#D7FF3F',
                      },
                      {
                        label: 'Confirmed Participants',
                        val: paymentsOverview?.metrics?.confirmedParticipants ?? 0,
                        color: '#A855F7',
                      },
                      {
                        label: 'Paid Orders',
                        val: paymentsOverview?.metrics?.paidOrders ?? 0,
                        color: '#22C55E',
                      },
                      {
                        label: 'Pending Orders',
                        val: paymentsOverview?.metrics?.pendingOrders ?? 0,
                        color: '#FACC15',
                      },
                      {
                        label: 'Failed / Expired',
                        val: paymentsOverview?.metrics?.failedOrders ?? 0,
                        color: '#FF287B',
                      },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="rounded-xl border border-[#A855F7]/20 bg-[#11111B] p-5"
                      >
                        <p className="text-xs font-medium text-[#B6AEBD]">{card.label}</p>
                        <p
                          className="mt-1.5 text-2xl font-bold tabular-nums sm:text-3xl"
                          style={{ color: card.color }}
                        >
                          {card.val}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Event-Wise Revenue Breakdown */}
                  {paymentsOverview?.metrics?.eventRevenueBreakdown?.length > 0 && (
                    <div className="poster-card rounded-xl p-6">
                      <div className="mb-4 flex items-center gap-2">
                        <IndianRupee className="h-4 w-4 text-[#D7FF3F]" />
                        <h2 className="text-base font-bold text-[#FFF4E4]">
                          Event-Wise Verified Revenue &amp; Confirmed Entries
                        </h2>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {paymentsOverview.metrics.eventRevenueBreakdown.map((evStat) => (
                          <div
                            key={evStat.eventId}
                            className="rounded-lg border border-white/10 bg-[#09090F] p-3.5"
                          >
                            <p className="truncate text-sm font-bold text-[#FFF4E4]">
                              {evStat.eventName}
                            </p>
                            <div className="mt-2 flex items-center justify-between text-xs">
                              <span className="text-[#B6AEBD]">
                                {evStat.confirmedCount} confirmed
                              </span>
                              <span className="font-mono font-bold text-[#D7FF3F]">
                                ₹{Number(evStat.revenue || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Orders Filter & Table */}
                  <div className="poster-card rounded-xl p-6 sm:p-8">
                    {payActionMsg && (
                      <div
                        role="status"
                        className={`mb-4 rounded-lg border px-4 py-3 text-xs ${
                          payActionMsg.type === 'error'
                            ? 'border-[#FF287B] bg-[#FF287B]/12 text-[#FFF4E4]'
                            : 'border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#FFF4E4]'
                        }`}
                      >
                        {payActionMsg.text}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 border-b border-[#FFF4E4]/12 pb-5 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-full sm:w-72">
                          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B6AEBD]" />
                          <input
                            type="search"
                            aria-label="Search payment orders"
                            value={paySearch}
                            onChange={(e) => setPaySearch(e.target.value)}
                            placeholder="Search reg ID, name, mobile, txn ID..."
                            className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] pr-4 pl-10 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                          />
                        </div>

                        <select
                          aria-label="Filter payments by status"
                          value={payFilterStatus}
                          onChange={(e) => setPayFilterStatus(e.target.value)}
                          className="min-h-[42px] rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="PAID">Paid &amp; Verified</option>
                          <option value="PENDING">Pending</option>
                          <option value="FAILED">Failed</option>
                          <option value="CANCELLED">Cancelled</option>
                          <option value="EXPIRED">Expired</option>
                        </select>

                        <select
                          aria-label="Filter payments by event"
                          value={payFilterEvent}
                          onChange={(e) => setPayFilterEvent(e.target.value)}
                          className="min-h-[42px] rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          <option value="all">All Events</option>
                          {events.map((ev) => (
                            <option key={ev.id} value={ev.id}>
                              {ev.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={handleExportPaymentsCsv}
                        disabled={!paymentsOverview?.orders?.length}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#D7FF3F] bg-[#D7FF3F]/12 px-4 py-2 text-xs font-semibold text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F] disabled:opacity-40"
                      >
                        <Download className="h-4 w-4" />
                        <span>Export Payments CSV ({paymentsOverview?.orders?.length || 0})</span>
                      </button>
                    </div>

                    {!paymentsOverview?.orders?.length ? (
                      <div className="py-12 text-center">
                        <p className="text-lg font-semibold text-[#FFF4E4]">
                          No Cashfree payment orders found
                        </p>
                        <p className="mt-1 text-sm text-[#B6AEBD]">
                          Orders initiated via Cashfree Checkout appear here with live verification status.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-5 space-y-3">
                        {paymentsOverview.orders.map((ord) => {
                          const statusColor =
                            ord.paymentStatus === 'PAID'
                              ? 'border-[#22C55E]/50 bg-[#22C55E]/15 text-[#4ADE80]'
                              : ord.paymentStatus === 'PENDING'
                              ? 'border-[#FACC15]/50 bg-[#FACC15]/15 text-[#FDE047]'
                              : 'border-[#FF287B]/50 bg-[#FF287B]/15 text-[#FF287B]';

                          return (
                            <div
                              key={ord.registrationId}
                              className="rounded-lg border border-[#FFF4E4]/12 bg-[#09090F] p-5"
                            >
                              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded bg-[#D7FF3F] px-2 py-0.5 font-mono text-xs font-bold text-[#09090F]">
                                      {ord.registrationId}
                                    </span>
                                    <span
                                      className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${statusColor}`}
                                    >
                                      {ord.paymentStatus}
                                    </span>
                                    <span className="rounded border border-white/15 bg-[#11111B] px-2 py-0.5 font-mono text-xs font-bold text-[#FFF4E4]">
                                      ₹{Number(ord.totalAmount || 0).toFixed(2)} INR
                                    </span>
                                  </div>

                                  <h3 className="text-base font-bold text-[#FFF4E4]">
                                    {ord.participantName}{' '}
                                    <span className="text-xs font-normal text-[#B6AEBD]">
                                      · {ord.college} ({ord.department})
                                    </span>
                                  </h3>
                                  <p className="text-xs text-[#B6AEBD]">
                                    {ord.email} · {ord.phone}
                                  </p>

                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {(ord.events || []).map((ev) => (
                                      <span
                                        key={ev.passCode}
                                        className="rounded border border-[#A855F7]/40 bg-[#7938FF]/15 px-2.5 py-0.5 text-xs text-[#FFF4E4]"
                                      >
                                        {ev.eventName} · ₹{ev.eventPrice} ({ev.passCode})
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex flex-col items-start gap-1.5 text-xs lg:items-end">
                                  <span className="font-mono text-[#C4B5FD]">
                                    Order: {ord.payment?.cashfreeOrderId || '-'}
                                  </span>
                                  {ord.payment?.cashfreePaymentId && (
                                    <span className="font-mono text-[#D7FF3F]">
                                      Txn ID: {ord.payment.cashfreePaymentId}
                                    </span>
                                  )}
                                  {ord.payment?.paymentMethod && (
                                    <span className="text-[#FFF4E4]">
                                      Method: {ord.payment.paymentMethod}
                                      {ord.payment.bankReference
                                        ? ` (Bank Ref: ${ord.payment.bankReference})`
                                        : ''}
                                    </span>
                                  )}
                                  <span className="text-[#B6AEBD]">
                                    {ord.payment?.paidAt
                                      ? `Paid: ${new Date(ord.payment.paidAt).toLocaleString()}`
                                      : `Created: ${new Date(ord.createdAt).toLocaleString()}`}
                                  </span>

                                  {ord.paymentStatus === 'PENDING' && ord.payment?.cashfreeOrderId && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSyncPaymentOrder(ord.payment.cashfreeOrderId)
                                      }
                                      disabled={paySyncingOrderId === ord.payment.cashfreeOrderId}
                                      className="mt-1 inline-flex items-center gap-1.5 rounded border border-[#D7FF3F]/60 px-3 py-1 text-xs font-semibold text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F] disabled:opacity-50"
                                    >
                                      <RefreshCw className="h-3 w-3" />
                                      <span>
                                        {paySyncingOrderId === ord.payment.cashfreeOrderId
                                          ? 'Checking Cashfree...'
                                          : 'Verify with Cashfree'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 1: REGISTRATIONS */}
              {activeTab === 'registrations' && (
                <div className="poster-card rounded-xl p-6 sm:p-8">
                  <div className="flex flex-col gap-4 border-b border-[#FFF4E4]/12 pb-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B6AEBD]" />
                        <input
                          type="search"
                          aria-label="Search registrations"
                          value={regSearch}
                          onChange={(e) => setRegSearch(e.target.value)}
                          placeholder="Search student, college, pass code..."
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] pr-4 pl-10 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <select
                        aria-label="Filter registrations by event"
                        value={regFilterEvent}
                        onChange={(e) => setRegFilterEvent(e.target.value)}
                        className="min-h-[42px] rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                      >
                        <option value="all">All Events ({events.length})</option>
                        {events.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={registrations.length === 0}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#D7FF3F] bg-[#D7FF3F]/12 px-4 py-2 text-xs font-semibold text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F] disabled:opacity-40"
                    >
                      <Download className="h-4 w-4" />
                      <span>Export CSV ({registrations.length})</span>
                    </button>
                  </div>

                  {regLoading ? (
                    <p className="py-10 text-center text-sm text-[#B6AEBD]">
                      Loading registrations...
                    </p>
                  ) : registrations.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-lg font-semibold text-[#FFF4E4]">
                        No registrations recorded yet
                      </p>
                      <p className="mt-1 text-sm text-[#B6AEBD]">
                        Entries submitted on the public registration page will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-5 space-y-3">
                      {registrations.map((reg) => (
                        <div
                          key={reg.id}
                          className="rounded-lg border border-[#FFF4E4]/12 bg-[#09090F] p-5 transition-colors hover:border-[#FFF4E4]/25"
                        >
                          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-[#D7FF3F] px-2 py-0.5 font-mono text-xs font-bold text-[#09090F]">
                                  {reg.registrationCode}
                                </span>
                                <span className="rounded border border-[#FF287B]/50 bg-[#FF287B]/15 px-2.5 py-0.5 text-xs font-medium text-[#FF287B]">
                                  {reg.eventTitle}
                                </span>
                                {reg.teamName && (
                                  <span className="inline-flex items-center gap-1 rounded border border-[#7938FF]/60 bg-[#7938FF]/20 px-2.5 py-0.5 text-xs text-[#FFF4E4]">
                                    <Users className="h-3 w-3" />
                                    {reg.teamName} ({1 + (reg.teamMembers?.length || 0)})
                                  </span>
                                )}
                                {reg.bundleCode && (
                                  <span className="rounded border border-[#FFF4E4]/20 bg-[#11111B] px-2 py-0.5 font-mono text-[11px] text-[#B6AEBD]">
                                    {reg.bundleCode}
                                  </span>
                                )}
                                {reg.checkedInAt && (
                                  <span className="inline-flex items-center gap-1 rounded border border-[#D7FF3F]/60 bg-[#D7FF3F]/15 px-2.5 py-0.5 text-xs font-semibold text-[#D7FF3F]">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Checked In
                                  </span>
                                )}
                              </div>

                              <h3 className="text-base font-bold text-[#FFF4E4]">{reg.studentName}</h3>
                              <p className="text-sm text-[#B6AEBD]">
                                {reg.collegeName} · {reg.department} ({reg.yearOfStudy})
                              </p>
                              <p className="text-xs text-[#FFF4E4]/80">
                                {reg.email} · {reg.mobile}
                              </p>

                              {reg.teamMembers && reg.teamMembers.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5 pt-1">
                                  {reg.teamMembers.map((m, idx) => (
                                    <span
                                      key={idx}
                                      className="rounded border border-[#FFF4E4]/10 bg-[#11111B] px-2.5 py-0.5 text-xs text-[#B6AEBD]"
                                    >
                                      #{idx + 2} {m.name}
                                      {m.department ? ` (${m.department})` : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col items-start gap-1.5 lg:items-end">
                              <span className="text-xs font-medium text-[#D7FF3F]">
                                {reg.paymentStatus}
                                {reg.paymentMethod ? ` · ${reg.paymentMethod}` : ''}
                              </span>
                              {reg.paymentReference && (
                                <span className="text-xs text-[#B6AEBD]">
                                  Ref: {reg.paymentReference}
                                </span>
                              )}
                              <span className="text-xs text-[#B6AEBD]">
                                {new Date(reg.createdAt).toLocaleString()}
                              </span>

                              {confirmDeleteRegId === reg.id ? (
                                <div className="mt-1 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReg(reg.id)}
                                    className="rounded bg-[#FF287B] px-3 py-1 text-xs font-semibold text-[#FFF4E4]"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRegId(null)}
                                    className="rounded border border-[#FFF4E4]/20 px-3 py-1 text-xs text-[#B6AEBD]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRegId(reg.id)}
                                  className="mt-1 inline-flex items-center gap-1 text-xs text-[#B6AEBD] hover:text-[#FF287B]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: MOBILE-BROWSER PASS QR SCANNER */}
              {activeTab === 'scanner' && (
                <PassQrScanner
                  onCheckedIn={(updatedReg) => {
                    setRegistrations((prev) =>
                      prev.map((r) => (r.id === updatedReg.id ? updatedReg : r))
                    );
                  }}
                />
              )}

              {/* TAB 3: EVENTS & TIME SLOTS (CREATE + UPDATE + DELETE) */}
              {activeTab === 'events' && eventDraft && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left Event Selector List + Add New Event Button */}
                  <div className="space-y-3 lg:col-span-4">
                    <button
                      type="button"
                      onClick={startCreateNewEvent}
                      className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                        isCreatingEvent
                          ? 'bg-[#D7FF3F] text-[#09090F]'
                          : 'border border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F]'
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add New Event</span>
                    </button>

                    <div className="space-y-2">
                      {events.map((ev) => {
                        const active = !isCreatingEvent && ev.id === eventDraft.id;
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => handleSelectExistingEvent(ev.id)}
                            className={`flex w-full items-center justify-between rounded-lg border p-3.5 text-left transition-colors ${
                              active
                                ? 'border-[#D7FF3F] bg-[#D7FF3F]/12'
                                : 'border-[#FFF4E4]/12 bg-[#11111B] hover:border-[#FFF4E4]/30'
                            }`}
                          >
                            <div className="pr-2">
                              <p className="text-sm font-semibold text-[#FFF4E4]">{ev.title}</p>
                              <p className="mt-0.5 text-xs text-[#B6AEBD]">
                                {ev.scheduleDay} · {ev.timeSlot}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-medium text-[#D7FF3F]">
                              {ev.feeDisplay}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Event Form (Create New OR Edit Existing) */}
                  <form
                    onSubmit={handleSaveOrCreateEvent}
                    className="poster-card space-y-5 rounded-xl p-6 sm:p-8 lg:col-span-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FFF4E4]/12 pb-4">
                      <div>
                        <p className="text-xs font-medium text-[#D7FF3F]">
                          {isCreatingEvent ? 'New Competition Track' : `Editing: ${eventDraft.id}`}
                        </p>
                        <h2 className="mt-0.5 text-xl font-bold text-[#FFF4E4]">
                          {isCreatingEvent
                            ? eventDraft.title || 'Create New Event'
                            : eventDraft.title}
                        </h2>
                      </div>

                      {!isCreatingEvent && (
                        <div className="flex flex-wrap items-center gap-3">
                          <Link
                            to={`/events/${eventDraft.slug}`}
                            className="text-xs font-medium text-[#D7FF3F] underline"
                          >
                            Preview Public Page →
                          </Link>

                          {events.length > 1 &&
                            (confirmDeleteEvent ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleDeleteCurrentEvent}
                                  disabled={eventSaving}
                                  className="rounded bg-[#FF287B] px-3 py-1.5 text-xs font-semibold text-[#FFF4E4]"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEvent(false)}
                                  className="rounded border border-[#FFF4E4]/20 px-3 py-1.5 text-xs text-[#B6AEBD]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEvent(true)}
                                className="inline-flex items-center gap-1 rounded border border-[#FF287B]/40 px-3 py-1.5 text-xs font-medium text-[#FF287B] hover:bg-[#FF287B] hover:text-[#09090F]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete Event</span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>

                    {eventBanner && (
                      <div
                        role="status"
                        className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                          eventBanner.type === 'success'
                            ? 'border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#FFF4E4]'
                            : 'border-[#FF287B] bg-[#FF287B]/12 text-[#FFF4E4]'
                        }`}
                      >
                        {eventBanner.type === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 text-[#D7FF3F]" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-[#FF287B]" />
                        )}
                        <span>{eventBanner.text}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Event Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.title}
                          onChange={(e) => setEventDraft({ ...eventDraft, title: e.target.value })}
                          placeholder="e.g., Beatboxing Showcase"
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {eventFieldErrors.title && (
                          <p className="mt-1 text-xs text-[#FF287B]">{eventFieldErrors.title}</p>
                        )}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Category *
                        </label>
                        <select
                          value={eventDraft.category}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, category: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          {eventCategories
                            .filter((c) => c !== 'All')
                            .map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Tagline *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.tagline}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, tagline: e.target.value })
                          }
                          placeholder="Short catchy one-line subtitle"
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                        {eventFieldErrors.tagline && (
                          <p className="mt-1 text-xs text-[#FF287B]">{eventFieldErrors.tagline}</p>
                        )}
                      </div>

                      {/* Visual Poster Theme & Accent */}
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Poster Visual Theme
                        </label>
                        <select
                          value={eventDraft.imageKey || 'technical-events'}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, imageKey: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          {VISUAL_THEMES.map((key) => (
                            <option key={key} value={key}>
                              {key}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Accent Color
                        </label>
                        <select
                          value={eventDraft.accent || '#7938FF'}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, accent: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        >
                          {ACCENT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label} ({opt.value})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Time Slot & Venue */}
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#D7FF3F]">
                          Schedule Day *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.scheduleDay}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, scheduleDay: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#D7FF3F]/40 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#D7FF3F]">
                          Time Slot *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.timeSlot}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, timeSlot: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#D7FF3F]/40 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Venue *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.venue}
                          onChange={(e) => setEventDraft({ ...eventDraft, venue: e.target.value })}
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Duration *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.duration}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, duration: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Fee Display Label *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.feeDisplay}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, feeDisplay: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Registration Fee (INR) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={eventDraft.feeAmount ?? ''}
                          onChange={(e) => {
                            const nextFee = e.target.value === '' ? 0 : Number(e.target.value);
                            setEventDraft({
                              ...eventDraft,
                              feeAmount: e.target.value === '' ? null : nextFee,
                              feeDisplay: nextFee > 0 ? `₹${nextFee}` : '₹0',
                              paymentRequired: nextFee > 0,
                            });
                          }}
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Total Registration Capacity (Slots) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="10000"
                          value={eventDraft.capacity ?? 100}
                          onChange={(e) =>
                            setEventDraft({
                              ...eventDraft,
                              capacity: Math.max(1, Number(e.target.value || 100)),
                            })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Participation Label *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.participationType}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, participationType: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4] focus:border-[#D7FF3F] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                            Min Team Size
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="30"
                            value={eventDraft.minTeamSize}
                            onChange={(e) =>
                              setEventDraft({ ...eventDraft, minTeamSize: Number(e.target.value) })
                            }
                            className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                            Max Team Size
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="30"
                            value={eventDraft.maxTeamSize}
                            onChange={(e) =>
                              setEventDraft({ ...eventDraft, maxTeamSize: Number(e.target.value) })
                            }
                            className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-6 sm:col-span-2">
                        <label className="flex items-center gap-2 text-sm text-[#FFF4E4]">
                          <input
                            type="checkbox"
                            checked={eventDraft.isActive !== false}
                            onChange={(e) =>
                              setEventDraft({ ...eventDraft, isActive: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#D7FF3F]"
                          />
                          <span>Enable Online Event Registration</span>
                        </label>
                        <label className="flex items-center gap-2 text-sm text-[#FFF4E4]">
                          <input
                            type="checkbox"
                            checked={Boolean(eventDraft.isTeam)}
                            onChange={(e) =>
                              setEventDraft({ ...eventDraft, isTeam: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#D7FF3F]"
                          />
                          <span>Team / Squad Event</span>
                        </label>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Coordinator Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.coordinator?.name || ''}
                          onChange={(e) =>
                            setEventDraft({
                              ...eventDraft,
                              coordinator: { ...eventDraft.coordinator, name: e.target.value },
                            })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Coordinator Contact *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.coordinator?.contact || ''}
                          onChange={(e) =>
                            setEventDraft({
                              ...eventDraft,
                              coordinator: { ...eventDraft.coordinator, contact: e.target.value },
                            })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Eligibility *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventDraft.eligibility || ''}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, eligibility: e.target.value })
                          }
                          className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                        />
                        {eventFieldErrors.eligibility && (
                          <p className="mt-1 text-xs text-[#FF287B]">
                            {eventFieldErrors.eligibility}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Description * (minimum 10 characters)
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={eventDraft.description || ''}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, description: e.target.value })
                          }
                          placeholder="Describe the competition format, stage theme, and judging focus..."
                          className="w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] p-3.5 text-sm text-[#FFF4E4]"
                        />
                        {eventFieldErrors.description && (
                          <p className="mt-1 text-xs text-[#FF287B]">
                            {eventFieldErrors.description}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                          Rules & Guidelines (one rule per line) *
                        </label>
                        <textarea
                          rows={5}
                          required
                          value={eventDraft.rulesText || ''}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, rulesText: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] p-3.5 text-sm text-[#FFF4E4]"
                        />
                        {eventFieldErrors.rules && (
                          <p className="mt-1 text-xs text-[#FF287B]">{eventFieldErrors.rules}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={eventSaving}
                        className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#D7FF3F] px-6 py-2.5 text-sm font-semibold text-[#09090F] hover:bg-[#FFF4E4] disabled:opacity-60"
                      >
                        <Save className="h-4 w-4" />
                        <span>
                          {eventSaving
                            ? 'Saving...'
                            : isCreatingEvent
                            ? 'Create Event'
                            : 'Save Event & Time Slot'}
                        </span>
                      </button>

                      {isCreatingEvent && (
                        <button
                          type="button"
                          onClick={() => handleSelectExistingEvent(events[0]?.id || '')}
                          className="min-h-[46px] rounded-lg border border-[#FFF4E4]/20 px-5 py-2.5 text-sm font-medium text-[#B6AEBD] hover:text-[#FFF4E4]"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 3: FESTIVAL SCHEDULE EDITOR */}
              {activeTab === 'schedule' && activeScheduleDay && (
                <div className="poster-card space-y-6 rounded-xl p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#FFF4E4]/12 pb-5">
                    <div>
                      <h2 className="text-xl font-bold text-[#FFF4E4]">Manage Festival Schedule</h2>
                      <p className="mt-0.5 text-sm text-[#B6AEBD]">
                        Edit Day titles, dates, timings, venues, and session order synced live to{' '}
                        <Link to="/schedule" className="text-[#D7FF3F] underline">
                          /schedule
                        </Link>
                        .
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveSchedule}
                      disabled={scheduleSaving}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D7FF3F] px-5 py-2 text-sm font-semibold text-[#09090F] hover:bg-[#FFF4E4] disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      <span>{scheduleSaving ? 'Saving...' : 'Save Schedule'}</span>
                    </button>
                  </div>

                  {scheduleBanner && (
                    <div
                      role="status"
                      className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
                        scheduleBanner.type === 'success'
                          ? 'border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#FFF4E4]'
                          : 'border-[#FF287B] bg-[#FF287B]/12 text-[#FFF4E4]'
                      }`}
                    >
                      {scheduleBanner.type === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 text-[#D7FF3F]" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-[#FF287B]" />
                      )}
                      <span>{scheduleBanner.text}</span>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                      Global Schedule Note
                    </label>
                    <input
                      type="text"
                      value={scheduleDraft.configNote}
                      onChange={(e) =>
                        setScheduleDraft({ ...scheduleDraft, configNote: e.target.value })
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                    />
                  </div>

                  {/* Day Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-lg border border-[#FFF4E4]/15 bg-[#09090F] p-1">
                      {scheduleDraft.days.map((day, idx) => (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => setScheduleDayIdx(idx)}
                          className={`min-h-[38px] rounded px-4 py-1.5 text-xs font-semibold ${
                            idx === scheduleDayIdx
                              ? 'bg-[#D7FF3F] text-[#09090F]'
                              : 'text-[#B6AEBD] hover:text-[#FFF4E4]'
                          }`}
                        >
                          {day.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={addScheduleSlot}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D7FF3F] px-4 py-1.5 text-xs font-semibold text-[#D7FF3F] hover:bg-[#D7FF3F] hover:text-[#09090F]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Time Slot</span>
                    </button>
                  </div>

                  {/* Selected Day Metadata */}
                  <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#FFF4E4]/12 bg-[#09090F] p-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                        Day Title
                      </label>
                      <input
                        type="text"
                        value={activeScheduleDay.title}
                        onChange={(e) => updateScheduleDayField('title', e.target.value)}
                        className="min-h-[40px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                        Date Label
                      </label>
                      <input
                        type="text"
                        value={activeScheduleDay.dateLabel}
                        onChange={(e) => updateScheduleDayField('dateLabel', e.target.value)}
                        className="min-h-[40px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4]"
                      />
                    </div>
                  </div>

                  {/* Day Slots Editor */}
                  <div className="space-y-4">
                    {activeScheduleDay.items.map((item, itemIdx) => (
                      <div
                        key={item.id}
                        className="space-y-3 rounded-lg border border-[#FFF4E4]/15 bg-[#09090F] p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#D7FF3F]">
                            Slot #{itemIdx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Move slot up"
                              disabled={itemIdx === 0}
                              onClick={() => moveScheduleSlot(itemIdx, -1)}
                              className="flex h-8 w-8 items-center justify-center rounded border border-[#FFF4E4]/15 text-[#B6AEBD] hover:text-[#FFF4E4] disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move slot down"
                              disabled={itemIdx === activeScheduleDay.items.length - 1}
                              onClick={() => moveScheduleSlot(itemIdx, 1)}
                              className="flex h-8 w-8 items-center justify-center rounded border border-[#FFF4E4]/15 text-[#B6AEBD] hover:text-[#FFF4E4] disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Remove slot"
                              onClick={() => removeScheduleSlot(itemIdx)}
                              className="flex h-8 w-8 items-center justify-center rounded border border-[#FF287B]/40 text-[#FF287B] hover:bg-[#FF287B] hover:text-[#09090F]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <input
                            type="text"
                            aria-label="Slot timing"
                            value={item.timeSlot}
                            onChange={(e) =>
                              updateScheduleItemField(itemIdx, 'timeSlot', e.target.value)
                            }
                            placeholder="Time Slot"
                            className="min-h-[40px] rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4]"
                          />
                          <input
                            type="text"
                            aria-label="Session title"
                            value={item.title}
                            onChange={(e) =>
                              updateScheduleItemField(itemIdx, 'title', e.target.value)
                            }
                            placeholder="Session Title"
                            className="min-h-[40px] rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4]"
                          />
                          <input
                            type="text"
                            aria-label="Venue"
                            value={item.venue}
                            onChange={(e) =>
                              updateScheduleItemField(itemIdx, 'venue', e.target.value)
                            }
                            placeholder="Venue"
                            className="min-h-[40px] rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4]"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
                          <input
                            type="text"
                            aria-label="Category"
                            value={item.category}
                            onChange={(e) =>
                              updateScheduleItemField(itemIdx, 'category', e.target.value)
                            }
                            placeholder="Category"
                            className="min-h-[40px] rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4] sm:col-span-4"
                          />
                          <input
                            type="text"
                            aria-label="Description"
                            value={item.description}
                            onChange={(e) =>
                              updateScheduleItemField(itemIdx, 'description', e.target.value)
                            }
                            placeholder="Description"
                            className="min-h-[40px] rounded-lg border border-[#FFF4E4]/20 bg-[#11111B] px-3 text-sm text-[#FFF4E4] sm:col-span-6"
                          />
                          <label className="flex items-center gap-2 text-xs text-[#FFF4E4] sm:col-span-2">
                            <input
                              type="checkbox"
                              checked={Boolean(item.highlight)}
                              onChange={(e) =>
                                updateScheduleItemField(itemIdx, 'highlight', e.target.checked)
                              }
                              className="h-4 w-4 accent-[#D7FF3F]"
                            />
                            <span>Keynote</span>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: INQUIRIES & SECURITY */}
              {activeTab === 'inquiries' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="poster-card rounded-xl p-6 sm:p-8 lg:col-span-7">
                    <div className="flex items-center gap-2 border-b border-[#FFF4E4]/12 pb-4">
                      <Layers className="h-5 w-5 text-[#D7FF3F]" />
                      <h2 className="text-xl font-bold text-[#FFF4E4]">
                        Contact & Sponsor Inquiries ({inquiries.length})
                      </h2>
                    </div>

                    {inquiries.length === 0 ? (
                      <p className="py-10 text-center text-sm text-[#B6AEBD]">
                        No inquiries submitted yet.
                      </p>
                    ) : (
                      <div className="mt-5 space-y-3">
                        {inquiries.map((inq) => (
                          <div
                            key={inq.id}
                            className="rounded-lg border border-[#FFF4E4]/12 bg-[#09090F] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="rounded bg-[#7938FF]/30 px-2.5 py-0.5 text-xs font-medium text-[#FFF4E4]">
                                {inq.referenceCode} · {inq.topic}
                              </span>
                              <span className="text-xs text-[#B6AEBD]">
                                {new Date(inq.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-2 text-base font-bold text-[#FFF4E4]">
                              {inq.name}{' '}
                              {inq.organization && (
                                <span className="text-xs font-normal text-[#B6AEBD]">
                                  ({inq.organization})
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#D7FF3F]">{inq.email}</p>
                            <p className="mt-2 text-sm text-[#B6AEBD]">{inq.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Password Update + Load Balancer Monitor */}
                  <div className="space-y-6 lg:col-span-5">
                    <div className="poster-card rounded-xl p-6 sm:p-8">
                      <div className="flex items-center gap-2 border-b border-[#FFF4E4]/12 pb-4">
                        <KeyRound className="h-5 w-5 text-[#FF287B]" />
                        <h2 className="text-xl font-bold text-[#FFF4E4]">
                          Update Organizer Password
                        </h2>
                      </div>

                      {pwStatus && (
                        <div
                          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
                            pwStatus.type === 'success'
                              ? 'border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#FFF4E4]'
                              : 'border-[#FF287B] bg-[#FF287B]/12 text-[#FFF4E4]'
                          }`}
                        >
                          {pwStatus.text}
                        </div>
                      )}

                      <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
                        {authProvider !== 'supabase' && (
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                              Current Password
                            </label>
                            <input
                              type="password"
                              required
                              value={pwForm.currentPassword}
                              onChange={(e) =>
                                setPwForm({ ...pwForm, currentPassword: e.target.value })
                              }
                              className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                            />
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                            New Password (8+ chars, letters & numbers)
                          </label>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={pwForm.newPassword}
                            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                            className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#B6AEBD]">
                            Confirm New Password
                          </label>
                          <input
                            type="password"
                            required
                            value={pwForm.confirmPassword}
                            onChange={(e) =>
                              setPwForm({ ...pwForm, confirmPassword: e.target.value })
                            }
                            className="min-h-[42px] w-full rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-3.5 text-sm text-[#FFF4E4]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={pwSaving}
                          className="min-h-[44px] w-full rounded-lg bg-[#D7FF3F] px-6 py-2.5 text-sm font-semibold text-[#09090F]"
                        >
                          {pwSaving ? 'Updating...' : 'Update Password'}
                        </button>
                      </form>
                    </div>

                    {/* Load Balancer & Worker Pool Status */}
                    {lbStatus && (
                      <div className="poster-card rounded-xl p-6 sm:p-8">
                        <div className="flex items-center justify-between border-b border-[#FFF4E4]/12 pb-4">
                          <h2 className="text-lg font-bold text-[#FFF4E4]">
                            Load Balancer & Workers
                          </h2>
                          <span className="rounded bg-[#D7FF3F]/15 px-2.5 py-0.5 text-xs font-semibold text-[#D7FF3F]">
                            {lbStatus.algorithm}
                          </span>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#B6AEBD]">
                          <span>
                            Mode: <strong className="text-[#FFF4E4]">{lbStatus.mode}</strong>
                          </span>
                          {lbStatus.totalRouted !== null && (
                            <span>
                              Routed Requests:{' '}
                              <strong className="text-[#D7FF3F]">{lbStatus.totalRouted}</strong>
                            </span>
                          )}
                        </div>

                        <div className="mt-4 space-y-2">
                          {lbStatus.workers?.map((w) => (
                            <div
                              key={w.id}
                              className="flex items-center justify-between rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    w.healthy ? 'bg-[#D7FF3F]' : 'bg-[#FF287B]'
                                  }`}
                                />
                                <span className="font-semibold text-[#FFF4E4]">{w.id}</span>
                                <span className="text-[#B6AEBD]">:{w.port}</span>
                              </div>
                              <div className="text-[#B6AEBD]">
                                {w.totalHandled !== null ? `${w.totalHandled} reqs` : 'Active'} ·{' '}
                                {w.activeConnections} open
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Security Shield & Intrusion Check */}
                    {securityStatus && (
                      <div className="poster-card rounded-xl p-6 sm:p-8">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFF4E4]/12 pb-4">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-[#D7FF3F]" />
                            <h2 className="text-lg font-bold text-[#FFF4E4]">
                              Security Shield & Intrusion Check
                            </h2>
                          </div>
                          <span className="rounded bg-[#D7FF3F]/15 px-2.5 py-0.5 text-xs font-semibold text-[#D7FF3F]">
                            High Protection Active
                          </span>
                        </div>

                        {securityActionMsg && (
                          <div
                            className={`mt-4 rounded-lg border px-4 py-2.5 text-xs ${
                              securityActionMsg.type === 'success'
                                ? 'border-[#D7FF3F] bg-[#D7FF3F]/12 text-[#FFF4E4]'
                                : 'border-[#FF287B] bg-[#FF287B]/12 text-[#FFF4E4]'
                            }`}
                          >
                            {securityActionMsg.text}
                          </div>
                        )}

                        <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                          <div className="rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] p-3">
                            <p className="text-[#B6AEBD]">24h Blocked</p>
                            <p className="mt-1 text-lg font-bold text-[#FFF4E4]">
                              {securityStatus.stats24h?.totalThreats ?? 0}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] p-3">
                            <p className="text-[#B6AEBD]">Critical / High</p>
                            <p className="mt-1 text-lg font-bold text-[#FF287B]">
                              {(securityStatus.stats24h?.critical ?? 0) +
                                (securityStatus.stats24h?.high ?? 0)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] p-3">
                            <p className="text-[#B6AEBD]">Quarantined IPs</p>
                            <p className="mt-1 text-lg font-bold text-[#D7FF3F]">
                              {securityStatus.blockedIps?.length ?? 0}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] p-3">
                            <p className="text-[#B6AEBD]">Login Locks</p>
                            <p className="mt-1 text-lg font-bold text-[#FFF4E4]">
                              {securityStatus.lockedLogins?.length ?? 0}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#B6AEBD]">
                          <span className="rounded border border-[#FFF4E4]/15 bg-[#09090F] px-2.5 py-1">
                            SQLi &amp; XSS WAF
                          </span>
                          <span className="rounded border border-[#FFF4E4]/15 bg-[#09090F] px-2.5 py-1">
                            Prototype Pollution Guard
                          </span>
                          <span className="rounded border border-[#FFF4E4]/15 bg-[#09090F] px-2.5 py-1">
                            CSRF Token + Origin
                          </span>
                          <span className="rounded border border-[#FFF4E4]/15 bg-[#09090F] px-2.5 py-1">
                            Lockout: {securityStatus.posture?.maxLoginFailures || 5} fails
                          </span>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={handleRevokeOtherSessions}
                            className="min-h-[38px] rounded-lg border border-[#FFF4E4]/20 bg-[#09090F] px-4 py-1.5 text-xs font-semibold text-[#FFF4E4] transition hover:border-[#D7FF3F]"
                          >
                            Revoke Other Sessions
                          </button>
                          <button
                            type="button"
                            onClick={loadAdminWorkspace}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FFF4E4]/20 px-3 py-1.5 text-xs font-medium text-[#B6AEBD] hover:text-[#FFF4E4]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Refresh Log
                          </button>
                        </div>

                        {securityStatus.blockedIps?.length > 0 && (
                          <div className="mt-4 space-y-2">
                            <p className="text-xs font-semibold text-[#FF287B]">
                              Active Quarantined IPs
                            </p>
                            {securityStatus.blockedIps.map((b) => (
                              <div
                                key={b.ipAddress}
                                className="flex items-center justify-between rounded-lg border border-[#FF287B]/35 bg-[#09090F] px-3 py-2 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-[#FFF4E4]">
                                    {b.ipAddress}
                                  </span>
                                  <span className="ml-2 text-[#B6AEBD]">
                                    ({Math.ceil(b.retryAfterSeconds / 60)}m left)
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleUnblockIp(b.ipAddress)}
                                  className="rounded border border-[#D7FF3F]/40 px-2.5 py-1 text-[11px] font-semibold text-[#D7FF3F]"
                                >
                                  Unblock
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {securityStatus.recentEvents?.length > 0 && (
                          <div className="mt-4 max-h-52 space-y-2 overflow-y-auto pr-1">
                            <p className="text-xs font-semibold text-[#B6AEBD]">
                              Recent Security Events
                            </p>
                            {securityStatus.recentEvents.slice(0, 8).map((ev) => (
                              <div
                                key={ev.id}
                                className="rounded-lg border border-[#FFF4E4]/10 bg-[#09090F] p-2.5 text-[11px]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[#FFF4E4]">
                                    {ev.eventType} ({ev.severity})
                                  </span>
                                  <span className="text-[#B6AEBD]">{ev.ipAddress}</span>
                                </div>
                                <p className="mt-0.5 truncate text-[#B6AEBD]">
                                  {ev.method} {ev.path} — {ev.detail}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}

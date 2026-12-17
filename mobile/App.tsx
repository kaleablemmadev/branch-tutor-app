import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Image,
  TextInput,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Onboarding, RoleChooser, type OnboardingRole } from './Onboarding';
import { DeleteAccountCard } from './AccountDelete';
import { BusinessTools } from './BusinessTools';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://branch-tutor-app.vercel.app').replace(/\/$/, '');
const SESSION_KEY = 'branch-tutor-session';
const GREEN = '#0b513b';
const INK = '#17231e';
const MUTED = '#68756e';
const BORDER = '#e2e9e4';
const SURFACE = '#ffffff';
const BACKGROUND = '#f5f8f5';
const DEFAULT_ADMIN_OFFER_TEMPLATE = `📢 NEW TUTORING OPPORTUNITY!\n\n🎓 Grades: {GRADES}\n📍 Area: {SUB_CITY}\n📌 Location: {LOCATION}\n\n📅 Sessions: {SESSIONS_PER_WEEK} days/week\n⏰ Hours per session: {HOURS_PER_SESSION}\n\n💵 Monthly salary: {MONTHLY_SALARY}\n💰 Hourly salary: {HOURLY_SALARY}\n👩‍🏫 Tutor gender: {GENDER}\n\n📝 Requirements: {REQUIREMENTS}\n\n📩 Contact: {CONTACT}\n\nShare this opportunity!`;


type DayAvailability = { dayOfWeek: number; startTime: string; endTime: string };
type MobileNotification = { notificationId: string; offerId: string; title: string; subCity: string; locationDetail: string; salaryLabel: string; requirements: string | null; seferName: string | null; remaining: number };
type Offer = {
  id: string;
  title: string;
  agencyName: string;
  subCity: string;
  locationDetail: string | null;
  gradeLevels: string[];
  subjects: string[];
  sessionsPerWeek: number;
  salaryUnit: string;
  salaryAmountEtb: number | null;
  monthlySalaryEtb: number;
  requirements: string | null;
  postedAt: string;
};
type RequestItem = {
  id: string;
  childName: string | null;
  gradeLevel: string;
  subCity: string;
  status: string;
  sessionsPerWeek: number;
  budgetEtb: number | null;
  createdAt: string;
};
type ParentChild = { id: string; name: string; requestCount: number };
type ParentSettings = { profile: { contactName: string | null; contactHandle: string | null }; preferences: Record<string, boolean> };
type ParentNotificationPage = { notifications: ParentNotification[]; nextCursor: { before: string; beforeId: string } | null };
type ParentNotification = { id: string; category: string; title: string; message: string; href: string; createdAt: string; readAt: string | null };
type ParentRequestDetail = { request: { id: string; childName: string | null; gradeLevel: string; subCity: string; locationDetail: string | null; weakSubjects: string | null; sessionsPerWeek: number; budgetEtb: number | null; preferredTutorGender: string | null; notes: string | null; status: string; editable: boolean }; options: { grades: string[]; subCities: string[]; sessionsPerWeek: number[]; budgetMin: number; budgetMax: number }; assignments: { id: string; status: string; agencyName: string; sentAt: string; acceptedAt: string | null; paidAt: string | null; placedAt: string | null; rating: number | null; category: string | null; comment: string | null }[]; tutorShares: { id: string; tutorName: string; responseStatus: string; responseNote: string | null; createdAt: string; respondedAt: string | null; expiresAt: string; revokedAt: string | null }[] };
type BusinessApplicant = { id: string; source?: 'REGISTERED' | 'EXTERNAL'; name: string; subCity: string | null; grades?: string[]; subjects?: string[]; gender?: string | null; phone?: string | null; experience?: string | null; message?: string | null; stage: string; status: string; createdAt: string; ownerNote?: string | null; ownerConfirmedAt?: string | null; tutorConfirmedAt?: string | null };
type BusinessInvite = { id: string; createdAt: string; expiresAt: string; revokedAt: string | null; usedAt: string | null };
type BusinessParentTutor = { id: string; name: string; subCity: string | null; grades: string[]; subjects: string[]; gender: string | null; matchScore: number; matchSummary: string };
type BusinessParentShare = { id: string; assignmentId: string; subscriberId: string; tutorName: string; responseStatus: string; responseNote: string | null; respondedAt: string | null; expiresAt: string; revokedAt: string | null };
type BusinessTeamMember = { id: string; telegramUserId: string; displayName: string; username: string | null; permissions: string[]; createdAt: string; revokedAt: string | null };
type BusinessOfferOptions = { grades: string[]; subCities: string[]; sessionsPerWeek: number[]; salary: { MONTH: { min: number; max: number }; HOUR: { min: number; max: number } }; sefers: { id: string; name: string; subCity: string }[] };
type BusinessOfferDraft = { grades: string[]; subjects: string; subCity: string; seferId: string; locationDetail: string; sessionsPerWeek: number; sessionHours: string; salaryUnit: 'MONTH' | 'HOUR'; salaryAmountEtb: string; preferredTutorGender: 'ANY' | 'MALE' | 'FEMALE'; requirements: string };
type BusinessOfferEditable = { id: string; title: string; gradeLevels: string[]; subjects: string[]; locationDetail: string; sessionsPerWeek: number; sessionHours: number; salaryUnit: 'MONTH' | 'HOUR'; salaryAmountEtb: number; preferredTutorGender: string | null; requirements: string | null };

const EMPTY_BUSINESS_OFFER: BusinessOfferDraft = { grades: [], subjects: '', subCity: '', seferId: '', locationDetail: '', sessionsPerWeek: 3, sessionHours: '2', salaryUnit: 'MONTH', salaryAmountEtb: '', preferredTutorGender: 'ANY', requirements: '' };
const BUSINESS_PERMISSION_OPTIONS = [
  { key: 'offers:view', label: 'View offers' },
  { key: 'offers:create', label: 'Create offers' },
  { key: 'offers:edit', label: 'Edit offers' },
  { key: 'applicants:view', label: 'View applicants' },
  { key: 'applicants:manage', label: 'Manage applicants' },
  { key: 'invites:manage', label: 'Manage invitations' },
] as const;
type BusinessParentAssignment = { assignmentId: string; requestId: string; gradeLevel: string; subCity: string; locationDetail: string | null; weakSubjects: string | null; sessionsPerWeek: number; budgetEtb: number | null; preferredTutorGender: string | null; status: string; sentAt: string; tutors: BusinessParentTutor[]; shares: BusinessParentShare[] };
type TutorMobileProfile = { subCity: string; grades: string[]; subjects: string[]; gender: string | null; phoneNumber: string | null; minSalaryEtb: number | null };
type TutorProfileOptions = { subCities: string[]; grades: string[]; salaries: number[] };
type TutorApplicationPage = { applications: TutorApplication[]; nextCursor: { before: string; beforeOfferId: string } | null };
type TutorApplication = { offerId: string; title: string; subCity: string; salaryUnit: string; salaryAmountEtb: number; monthlySalaryEtb: number; status: string; pipelineStage: string; appliedAt: string; decidedAt: string | null; ownerNote: string | null; tutorReply: string | null; tutorConfirmedAt: string | null; ownerConfirmedAt: string | null; lastReminderAt: string | null; organizationName: string };
type TutorMobileSettings = { status: string; pausedUntil: string | null; quietFromHour: number | null; quietToHour: number | null; offerAlerts: boolean; offerList: boolean };
type TutorDocument = { id: string; kind: string; mimeType: string | null; sizeBytes: number | null; createdAt: string };
type TutorCenterNotificationPage = { notifications: TutorCenterNotification[]; nextCursor: { before: string; beforeId: string } | null };
type TutorCenterNotification = { id: string; type: string; offerId: string | null; gradeLevel: string | null; title: string; subCity: string | null; salaryUnit: string | null; salaryAmountEtb: number | null; monthlySalaryEtb: number | null; status: string; createdAt: string };
type AdminOverview = {
  metrics: { tutors: number; tutorsActive: number; businessesPending: number; businessesActive: number; offersOpen: number; applicationsPending: number; requestsThisWeek: number };
  notifications: { queued: number; sentToday: number; answeredToday: number; staleQueued: number };
  reports: { id: string; reason: string; createdAt: string; orgName: string | null; offerTitle: string | null }[];
  pendingBusinesses: { id: string; name: string; createdAt: string; telegramUsername: string | null; ownerUsername: string | null; postDestination: string; postTemplate: string | null; lastReminderAt: string | null }[];
  seferProposals: { id: string; name: string; subCity: string; createdAt: string }[];
  businessesForVerification: { id: string; name: string; verified: boolean }[];
  tutorAccounts: { id: string; name: string; username: string | null; subCity: string | null; status: string; createdAt: string }[];
  audit: { action: string; actorType: string; entityType: string | null; createdAt: string }[];
};
const DOCUMENT_OPTIONS = [
  { key: 'TRANSCRIPT_9_12', label: 'Transcript, grades 9–12', hint: 'One transcript covering the four years.' },
  { key: 'MATRIC_8', label: '8th grade matric result', hint: 'Result sheet or clear photo.' },
  { key: 'MATRIC_12', label: '12th grade matric result', hint: 'Result sheet or clear photo.' },
  { key: 'PHOTO', label: 'Profile photo', hint: 'A clear profile picture.' },
] as const;
type Dashboard = {
  user: { displayName: string; roles: string[] };
  tutor: null | {
    profile: { firstName: string | null; subCity: string | null; grades: string[]; subjects: string[]; gender: string | null; phoneNumber: string | null; seferName: string | null };
    stats: { applications: number; saved: number; availableDays: number; appliedIds: string[]; savedIds: string[] };
    offers: Offer[];
  };
  business: null | {
    organization: { name: string; status: string; isOwner: boolean; permissions: string[] };
    offers: { id: string; title: string; status: string; subCity: string; postedAt: string; applicants: number }[];
    stats: { total: number; open: number; applicants: number };
  };
  parent: null | {
    requests: RequestItem[];
    stats: { total: number; open: number; closed: number };
  };
  admin: boolean;
};

function money(offer: Offer) {
  const amount = offer.salaryUnit === 'HOUR' ? offer.salaryAmountEtb : offer.monthlySalaryEtb;
  return amount == null ? 'Pay not specified' : `${Number(amount).toLocaleString()} ETB / ${offer.salaryUnit === 'HOUR' ? 'hour' : 'month'}`;
}

function friendlyApiError(status: number, code: unknown, serverMessage: unknown): string {
  if (status === 401 || code === 'signin') return 'Your session has expired. Please sign in again.';
  if (status === 429 || code === 'rate_limited') return 'Too many attempts. Please wait a little, then try again.';
  if (code === 'similar') return 'A similar open offer already exists. Review the warning and confirm only if this is a separate opportunity.';
  if (code === 'trial_limit') return 'Your trial account has reached its five-offer limit.';
  if (status >= 500 || code === 'server_error') return 'Branch Tutor is temporarily unavailable. Please try again.';
  if (code === 'unavailable' || code === 'gone') return 'This item is no longer available. Refresh to see the latest updates.';
  if (code === 'contact_required') return 'Add a phone number or Telegram username in Parent settings before submitting a request.';
  if (code === 'budget') return 'Enter a monthly budget between 500 and 20,000 ETB.';
  if (typeof serverMessage === 'string' && serverMessage.length < 180 && !/error|exception|sql|database|stack/i.test(serverMessage)) return serverMessage;
  return 'We couldn’t complete that request. Please try again.';
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const sessionToken = await SecureStore.getItemAsync(SESSION_KEY);
  const method = (init.method || 'GET').toUpperCase();
  const canRetry = method === 'GET';
  let lastError: Error = new Error('We couldn’t connect. Check your internet and try again.');

  for (let attempt = 0; attempt < (canRetry ? 3 : 1); attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(`${API_URL}${path}`, {
        ...init,
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
          ...init.headers,
        },
        signal: init.signal || controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = typeof data.error === 'string' ? data.error : '';
        const message = friendlyApiError(response.status, code, data.message);
        if (canRetry && (response.status >= 500 || response.status === 408) && attempt < 2) {
          await sleep(500 * (2 ** attempt));
          continue;
        }
        throw new Error(message);
      }
      return data as T;
    } catch (error) {
      lastError = error instanceof Error && error.name !== 'AbortError'
        ? error
        : new Error('The connection timed out. Please try again.');
      if (!canRetry || attempt >= 2 || (error instanceof Error && error.name !== 'AbortError' && !/network|connect|timed out|fetch failed|temporarily unavailable/i.test(error.message))) {
        throw lastError;
      }
      await sleep(500 * (2 ** attempt));
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [adminOverviewLoading, setAdminOverviewLoading] = useState(false);
  const [tutorApplications, setTutorApplications] = useState<TutorApplication[]>([]);
  const [tutorApplicationsLoading, setTutorApplicationsLoading] = useState(false);
  const [tutorApplicationsMoreLoading, setTutorApplicationsMoreLoading] = useState(false);
  const [tutorApplicationsCursor, setTutorApplicationsCursor] = useState<{ before: string; beforeOfferId: string } | null>(null);
  const [tutorApplicationQuery, setTutorApplicationQuery] = useState('');
  const [tutorApplicationStatus, setTutorApplicationStatus] = useState('ALL');
  const [adminReportAction, setAdminReportAction] = useState('');
  const [adminReportBusy, setAdminReportBusy] = useState('');
  const [adminTutorReason, setAdminTutorReason] = useState<Record<string, string>>({});
  const [adminBusinessTemplates, setAdminBusinessTemplates] = useState<Record<string, string>>({});
  const [adminTutorQuery, setAdminTutorQuery] = useState('');
  const [adminTutorStatusFilter, setAdminTutorStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const [adminBusinessRejectConfirmId, setAdminBusinessRejectConfirmId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [onboarding, setOnboarding] = useState<OnboardingRole | null>(null);
  const [error, setError] = useState('');
  const [activeRole, setActiveRole] = useState('tutor');
  const [busyOffer, setBusyOffer] = useState('');
  const [retryAction, setRetryAction] = useState<'apply' | 'save' | 'unsave' | null>(null);
  const [retryOfferId, setRetryOfferId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'discover' | 'saved' | 'applications' | 'availability' | 'notifications'>('home');
  const [offerQuery, setOfferQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [availability, setAvailability] = useState<DayAvailability[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [notification, setNotification] = useState<MobileNotification | null>(null);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [tutorCenterNotifications, setTutorCenterNotifications] = useState<TutorCenterNotification[]>([]);
  const [tutorCenterCursor, setTutorCenterCursor] = useState<{ before: string; beforeId: string } | null>(null);
  const [tutorCenterMoreLoading, setTutorCenterMoreLoading] = useState(false);
  const [tutorCenterLoading, setTutorCenterLoading] = useState(false);
  const [tutorCenterStatus, setTutorCenterStatus] = useState('ALL');
  const [tutorCenterQuery, setTutorCenterQuery] = useState('');
  const [tutorCenterMinPay, setTutorCenterMinPay] = useState('');
  const [tutorCenterMaxPay, setTutorCenterMaxPay] = useState('');
  const [tutorCenterType, setTutorCenterType] = useState('ALL');
  const [tutorCenterSince, setTutorCenterSince] = useState('ALL');
  const [screenNotice, setScreenNotice] = useState('');
  const [parentChildren, setParentChildren] = useState<ParentChild[]>([]);
  const [childName, setChildName] = useState('');
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [childQuery, setChildQuery] = useState('');
  const [childrenLoading, setChildrenLoading] = useState(false);
  const [childrenOpened, setChildrenOpened] = useState(false);
  const [childrenBusy, setChildrenBusy] = useState(false);
  const [activeBusinessOfferId, setActiveBusinessOfferId] = useState('');
  const [businessOfferQuery, setBusinessOfferQuery] = useState('');
  const [businessOfferStatus, setBusinessOfferStatus] = useState('ALL');
  const [businessOfferOptions, setBusinessOfferOptions] = useState<BusinessOfferOptions | null>(null);
  const [businessOfferFormOpened, setBusinessOfferFormOpened] = useState(false);
  const [businessOfferLoading, setBusinessOfferLoading] = useState(false);
  const [businessOfferBusy, setBusinessOfferBusy] = useState(false);
  const [businessOfferNeedsSimilarConfirmation, setBusinessOfferNeedsSimilarConfirmation] = useState(false);
  const [businessOfferDraft, setBusinessOfferDraft] = useState<BusinessOfferDraft>(EMPTY_BUSINESS_OFFER);
  const [editingBusinessOffer, setEditingBusinessOffer] = useState<BusinessOfferEditable | null>(null);
  const [businessOfferEditGrades, setBusinessOfferEditGrades] = useState<string[]>([]);
  const [businessOfferEditGradeOptions, setBusinessOfferEditGradeOptions] = useState<string[]>([]);
  const [businessOfferEditBusy, setBusinessOfferEditBusy] = useState(false);
  const [businessOfferStatusBusy, setBusinessOfferStatusBusy] = useState('');
  const [businessApplicants, setBusinessApplicants] = useState<BusinessApplicant[]>([]);
  const [applicantsLoading, setApplicantsLoading] = useState(false);
  const [businessApplicantQuery, setBusinessApplicantQuery] = useState('');
  const [businessApplicantStage, setBusinessApplicantStage] = useState('ALL');
  const [businessApplicantSource, setBusinessApplicantSource] = useState<'ALL' | 'REGISTERED' | 'EXTERNAL'>('ALL');
  const [applicantBusy, setApplicantBusy] = useState('');
  const [businessInvites, setBusinessInvites] = useState<BusinessInvite[]>([]);
  const [invitesOpened, setInvitesOpened] = useState(false);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState('');
  const [ownerNoteDrafts, setOwnerNoteDrafts] = useState<Record<string, string>>({});
  const [businessParentRequests, setBusinessParentRequests] = useState<BusinessParentAssignment[]>([]);
  const [businessParentRequestsOpened, setBusinessParentRequestsOpened] = useState(false);
  const [businessParentRequestsLoading, setBusinessParentRequestsLoading] = useState(false);
  const [businessParentRequestsCanManage, setBusinessParentRequestsCanManage] = useState(false);
  const [businessParentStatusFilter, setBusinessParentStatusFilter] = useState('ALL');
  const [businessParentBusy, setBusinessParentBusy] = useState('');
  const [businessTeamMembers, setBusinessTeamMembers] = useState<BusinessTeamMember[]>([]);
  const [businessTeamOpened, setBusinessTeamOpened] = useState(false);
  const [businessTeamLoading, setBusinessTeamLoading] = useState(false);
  const [businessTeamBusy, setBusinessTeamBusy] = useState(false);
  const [businessTeamTelegramId, setBusinessTeamTelegramId] = useState('');
  const [businessTeamNewPermissions, setBusinessTeamNewPermissions] = useState<string[]>(['offers:view','applicants:view']);
  const [businessTeamPermissionDrafts, setBusinessTeamPermissionDrafts] = useState<Record<string,string[]>>({});
  const [businessTeamFilter, setBusinessTeamFilter] = useState('ACTIVE');
  const [businessTeamQuery, setBusinessTeamQuery] = useState('');
  const [tutorProfile, setTutorProfile] = useState<TutorMobileProfile | null>(null);
  const [tutorProfileOptions, setTutorProfileOptions] = useState<TutorProfileOptions | null>(null);
  const [tutorProfileOpened, setTutorProfileOpened] = useState(false);
  const [tutorProfileBusy, setTutorProfileBusy] = useState(false);
  const [tutorSettings, setTutorSettings] = useState<TutorMobileSettings | null>(null);
  const [tutorSettingsOpened, setTutorSettingsOpened] = useState(false);
  const [tutorSettingsBusy, setTutorSettingsBusy] = useState(false);
  const [tutorDocuments, setTutorDocuments] = useState<TutorDocument[]>([]);
  const [documentsOpened, setDocumentsOpened] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentBusy, setDocumentBusy] = useState('');
  const [documentDeleteConfirm, setDocumentDeleteConfirm] = useState('');
  const [parentSettings, setParentSettings] = useState<ParentSettings | null>(null);
  const [settingsOpened, setSettingsOpened] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [parentNotifications, setParentNotifications] = useState<ParentNotification[]>([]);
  const [parentNotificationsCursor, setParentNotificationsCursor] = useState<{ before: string; beforeId: string } | null>(null);
  const [parentNotificationsMoreLoading, setParentNotificationsMoreLoading] = useState(false);
  const [parentNotificationQuery, setParentNotificationQuery] = useState('');
  const [parentNotificationCategory, setParentNotificationCategory] = useState('ALL');
  const [parentNotificationUnreadOnly, setParentNotificationUnreadOnly] = useState(false);
  const [notificationsOpened, setNotificationsOpened] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [activeParentRequest, setActiveParentRequest] = useState<ParentRequestDetail | null>(null);
  const [requestDetailBusy, setRequestDetailBusy] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackCategory, setFeedbackCategory] = useState('TUTOR_QUALITY');
  const [parentRequestFormOpened, setParentRequestFormOpened] = useState(false);
  const [parentRequestBusy, setParentRequestBusy] = useState(false);
  const [parentRequestDraft, setParentRequestDraft] = useState({ childName: '', grades: 'Grade 8', subCity: '', locationDetail: '', weakSubjects: '', sessionsPerWeek: '2', budgetEtb: '2500', preferredTutorGender: 'ANY', notes: '' });

  const loadDashboard = useCallback(async () => {
    const data = await api<Dashboard>('/api/mobile/bootstrap');
    setDashboard(data);
    setActiveRole((current) => data.user.roles.includes(current) ? current : data.user.roles[0] || 'tutor');
  }, []);
  const loadAdminOverview = useCallback(async () => {
    setAdminOverviewLoading(true);
    try { setAdminOverview(await api<AdminOverview>('/api/mobile/admin/overview')); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load admin overview.'); }
    finally { setAdminOverviewLoading(false); }
  }, []);

  const updateAdminSefer = useCallback(async (id: string, status: 'APPROVED' | 'REJECTED') => {
    setApplicantBusy(id); setError('');
    try {
      await api('/api/mobile/admin/sefers/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadAdminOverview();
      setScreenNotice(status === 'APPROVED' ? 'Sefer proposal approved.' : 'Sefer proposal rejected.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update sefer proposal.'); }
    finally { setApplicantBusy(''); }
  }, [loadAdminOverview]);
  const remindAdminBusiness = useCallback(async (id: string) => {
    setApplicantBusy(id); setError('');
    try {
      await api('/api/mobile/admin/businesses/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ decision: 'REMIND' }) });
      await loadAdminOverview();
      setScreenNotice('Business review reminder sent.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send reminder.'); }
    finally { setApplicantBusy(''); }
  }, [loadAdminOverview]);
  const decideAdminBusiness = useCallback(async (id: string, decision: 'APPROVE' | 'REJECT') => {
    const template = (adminBusinessTemplates[id] ?? DEFAULT_ADMIN_OFFER_TEMPLATE).trim();
    if (decision === 'APPROVE' && !template) { setError('An offer template is required to approve a business.'); return; }
    setApplicantBusy(id); setError('');
    try {
      await api('/api/mobile/admin/businesses/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ decision, template }),
      });
      setAdminBusinessTemplates((current) => { const next = { ...current }; delete next[id]; return next; });
      setAdminBusinessRejectConfirmId('');
      await loadAdminOverview();
      setScreenNotice(decision === 'APPROVE' ? 'Business signup approved.' : 'Business signup rejected.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not decide business signup.'); }
    finally { setApplicantBusy(''); }
  }, [adminBusinessTemplates, loadAdminOverview]);
  const updateAdminTutorStatus = useCallback(async (id: string, status: 'ACTIVE' | 'PAUSED') => {
    const reason = (adminTutorReason[id] ?? '').trim();
    if (status === 'PAUSED' && reason.length < 5) {
      setError('Enter a reason of at least 5 characters before pausing this tutor.');
      return;
    }
    setApplicantBusy(id); setError('');
    try {
      await api('/api/mobile/admin/tutors/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      });
      setAdminTutorReason((current) => ({ ...current, [id]: '' }));
      await loadAdminOverview();
      setScreenNotice(status === 'PAUSED' ? 'Tutor account paused.' : 'Tutor account reactivated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update tutor account.'); }
    finally { setApplicantBusy(''); }
  }, [adminTutorReason, loadAdminOverview]);
  const updateAdminBusinessVerification = useCallback(async (id: string, verified: boolean) => {
    setApplicantBusy(id); setError('');
    try {
      await api('/api/mobile/admin/businesses/' + encodeURIComponent(id) + '/verification', { method: 'PATCH', body: JSON.stringify({ verified }) });
      await loadAdminOverview();
      setScreenNotice(verified ? 'Business verified.' : 'Business verification removed.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update business verification.'); }
    finally { setApplicantBusy(''); }
  }, [loadAdminOverview]);
  const updateAdminReport = useCallback(async (reportId: string, status: 'REVIEWED' | 'DISMISSED') => {
    setAdminReportBusy(reportId); setError('');
    try {
      await api('/api/mobile/admin/reports/' + encodeURIComponent(reportId), { method: 'PATCH', body: JSON.stringify({ status }) });
      setAdminReportAction('');
      await loadAdminOverview();
      setScreenNotice(status === 'REVIEWED' ? 'Report marked as reviewed.' : 'Report dismissed.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update report.'); }
    finally { setAdminReportBusy(''); }
  }, [loadAdminOverview]);


  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeParentRequest) { setActiveParentRequest(null); return true; }
      if (editingBusinessOffer) { setEditingBusinessOffer(null); return true; }
      if (businessOfferFormOpened) { setBusinessOfferFormOpened(false); setBusinessOfferNeedsSimilarConfirmation(false); return true; }
      if (invitesOpened) { setInvitesOpened(false); return true; }
      if (businessParentRequestsOpened) { setBusinessParentRequestsOpened(false); return true; }
      if (businessTeamOpened) { setBusinessTeamOpened(false); return true; }
      if (tutorProfileOpened) { setTutorProfileOpened(false); return true; }
      if (tutorSettingsOpened) { setTutorSettingsOpened(false); return true; }
      if (documentsOpened) { setDocumentsOpened(false); setDocumentDeleteConfirm(''); return true; }
      if (settingsOpened) { setSettingsOpened(false); return true; }
      if (notificationsOpened) { setNotificationsOpened(false); return true; }
      if (childrenOpened) { setChildrenOpened(false); setEditingChildId(null); return true; }
      if (parentRequestFormOpened) { setParentRequestFormOpened(false); return true; }
      if (activeBusinessOfferId) { setActiveBusinessOfferId(''); setBusinessApplicants([]); return true; }
      if (activeTab !== 'home') { setActiveTab('home'); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [
    activeParentRequest, editingBusinessOffer, businessOfferFormOpened, invitesOpened,
    businessParentRequestsOpened, businessTeamOpened, tutorProfileOpened, tutorSettingsOpened,
    documentsOpened, settingsOpened, notificationsOpened, childrenOpened,
    parentRequestFormOpened, activeBusinessOfferId, activeTab,
  ]);

  useEffect(() => {
    loadDashboard()
      .catch((err: unknown) => {
        if (err instanceof Error && !err.message.toLowerCase().includes('signin')) setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [loadDashboard]);
  useEffect(() => {
    if (dashboard?.admin && activeRole === 'admin') void loadAdminOverview();
  }, [dashboard?.admin, activeRole, loadAdminOverview]);


  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh.');
    } finally {
      setRefreshing(false);
    }
  }, [loadDashboard]);

  const signIn = useCallback(async () => {
    setSigningIn(true);
    setError('');
    try {
      const result = await api<{ token: string; telegramUrl: string; expiresInMinutes: number }>('/api/auth/start', { method: 'POST' });
      await Linking.openURL(result.telegramUrl);
      for (let attempt = 0; attempt < result.expiresInMinutes * 30; attempt += 1) {
        await sleep(2000);
        const status = await api<{ status: string; sessionToken?: string }>(`/api/auth/mobile/poll?token=${encodeURIComponent(result.token)}`);
        if (status.status === 'signed_in' && status.sessionToken) {
          await SecureStore.setItemAsync(SESSION_KEY, status.sessionToken);
          await loadDashboard();
          setError('');
          return;
        }
        if (status.status === 'expired' || status.status === 'invalid') {
          throw new Error('This sign-in link expired. Please try again.');
        }
      }
      throw new Error('Sign-in timed out. Please try again.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSigningIn(false);
    }
  }, [loadDashboard]);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    setDashboard(null);
    setActiveRole('tutor');
  }, []);

  const loadTutorApplications = useCallback(async () => {
    setTutorApplicationsLoading(true); setError('');
    try {
      const result = await api<TutorApplicationPage>('/api/mobile/tutor/applications');
      setTutorApplications(result.applications);
      setTutorApplicationsCursor(result.nextCursor);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load applications.'); }
    finally { setTutorApplicationsLoading(false); }
  }, []);
  const loadMoreTutorApplications = useCallback(async () => {
    if (!tutorApplicationsCursor || tutorApplicationsMoreLoading) return;
    setTutorApplicationsMoreLoading(true); setError('');
    try {
      const params = new URLSearchParams(tutorApplicationsCursor);
      const result = await api<TutorApplicationPage>('/api/mobile/tutor/applications?' + params.toString());
      setTutorApplications((current) => { const merged = new Map(current.map((item) => [item.offerId, item])); for (const item of result.applications) merged.set(item.offerId, item); return Array.from(merged.values()); });
      setTutorApplicationsCursor(result.nextCursor);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load older applications.'); }
    finally { setTutorApplicationsMoreLoading(false); }
  }, [tutorApplicationsCursor, tutorApplicationsMoreLoading]);

  const apply = useCallback(async (offerId: string) => {
    setBusyOffer(offerId);
    setError('');
    setRetryAction(null);
    try {
      await api('/api/applications', { method: 'POST', body: JSON.stringify({ offerId }) });
      await loadDashboard();
    } catch (err) {
      setRetryAction('apply');
      setRetryOfferId(offerId);
      setError(err instanceof Error ? err.message : 'Could not submit application.');
    } finally {
      setBusyOffer('');
    }
  }, [loadDashboard]);

  // "Too far" hides the sefer's offers from this tutor, the same as the website and the bot.
  const markTooFar = useCallback(async (offerId: string) => {
    setBusyOffer(offerId);
    setError('');
    try {
      await api('/api/sefer-exclusions', { method: 'POST', body: JSON.stringify({ offerId }) });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this decision.');
    } finally {
      setBusyOffer('');
    }
  }, [loadDashboard]);

  // Deleting an account removes its records on the server; the app then signs out locally.
  const deleteAccount = useCallback(async (path: string) => {
    await api(path, { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE' }) });
    await SecureStore.deleteItemAsync(SESSION_KEY);
    setDashboard(null);
    setError('');
  }, []);

  const toggleSaved = useCallback(async (offerId: string, saved: boolean) => {
    setBusyOffer(offerId);
    setError('');
    setRetryAction(null);
    try {
      await api('/api/saved-offers', { method: saved ? 'DELETE' : 'POST', body: JSON.stringify({ offerId }) });
      await loadDashboard();
    } catch (err) {
      setRetryAction(saved ? 'unsave' : 'save');
      setRetryOfferId(offerId);
      setError(err instanceof Error ? err.message : 'Could not update saved offers.');
    } finally {
      setBusyOffer('');
    }
  }, [loadDashboard]);

  const loadParentSettings = useCallback(async () => {
    setSettingsBusy(true);
    try { setParentSettings(await api<ParentSettings>('/api/mobile/parent/settings')); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load settings.'); }
    finally { setSettingsBusy(false); }
  }, []);
  const saveParentSettings = useCallback(async () => {
    if (!parentSettings) return;
    setSettingsBusy(true); setError('');
    try {
      await api('/api/mobile/parent/settings', { method: 'PATCH', body: JSON.stringify({
        contactName: parentSettings.profile.contactName ?? '',
        contactHandle: parentSettings.profile.contactHandle ?? '',
        preferences: parentSettings.preferences,
      }) });
      setScreenNotice('Contact details and notification preferences saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save settings.'); }
    finally { setSettingsBusy(false); }
  }, [parentSettings]);
  const loadParentNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try { const result = await api<ParentNotificationPage>('/api/mobile/parent/notifications'); setParentNotifications(result.notifications); setParentNotificationsCursor(result.nextCursor); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load updates.'); }
    finally { setNotificationsLoading(false); }
  }, []);
  const loadMoreParentNotifications = useCallback(async () => {
    if (!parentNotificationsCursor || parentNotificationsMoreLoading) return;
    setParentNotificationsMoreLoading(true);
    try { const params = new URLSearchParams(parentNotificationsCursor); const result = await api<ParentNotificationPage>('/api/mobile/parent/notifications?' + params.toString()); setParentNotifications((current) => { const merged = new Map(current.map((item) => [item.id, item])); for (const item of result.notifications) merged.set(item.id, item); return Array.from(merged.values()); }); setParentNotificationsCursor(result.nextCursor); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load older updates.'); }
    finally { setParentNotificationsMoreLoading(false); }
  }, [parentNotificationsCursor, parentNotificationsMoreLoading]);
  const markParentNotificationRead = useCallback(async (id?: string) => {
    try {
      await api('/api/mobile/parent/notifications', { method: 'PATCH', body: JSON.stringify(id ? { id } : { all: true }) });
      await loadParentNotifications();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update notifications.'); }
  }, [loadParentNotifications]);
  const loadParentRequestDetail = useCallback(async (requestId: string) => {
    setRequestDetailBusy(true); setError('');
    try { setActiveParentRequest(await api<ParentRequestDetail>('/api/mobile/parent/requests/' + encodeURIComponent(requestId))); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load request details.'); }
    finally { setRequestDetailBusy(false); }
  }, []);
  const saveParentRequestDetail = useCallback(async () => {
    if (!activeParentRequest) return;
    setRequestDetailBusy(true); setError('');
    try {
      const request = activeParentRequest.request;
      await api('/api/mobile/parent/requests/' + encodeURIComponent(request.id), { method: 'PATCH', body: JSON.stringify(request) });
      await loadParentRequestDetail(request.id);
      await loadDashboard();
      setScreenNotice('Request details updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update request.'); }
    finally { setRequestDetailBusy(false); }
  }, [activeParentRequest, loadDashboard, loadParentRequestDetail]);
  const submitParentFeedback = useCallback(async (requestId: string, assignmentId: string) => {
    setRequestDetailBusy(true); setError('');
    try {
      await api('/api/mobile/parent/feedback', { method: 'POST', body: JSON.stringify({
        requestId, assignmentId, rating: feedbackRating, category: feedbackCategory, comment: feedbackComment,
      }) });
      await loadParentRequestDetail(requestId);
      setFeedbackComment('');
      setScreenNotice('Placement feedback saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not submit feedback.'); }
    finally { setRequestDetailBusy(false); }
  }, [feedbackRating, feedbackCategory, feedbackComment, loadParentRequestDetail]);
  const createParentRequest = useCallback(async () => {
    setParentRequestBusy(true); setError('');
    try {
      const result = await api<{ requestIds: string[] }>('/api/mobile/parent/requests', {
        method: 'POST',
        body: JSON.stringify({
          childName: parentRequestDraft.childName,
          grades: parentRequestDraft.grades.split(',').map((v) => v.trim()).filter(Boolean),
          subCity: parentRequestDraft.subCity,
          locationDetail: parentRequestDraft.locationDetail,
          weakSubjects: parentRequestDraft.weakSubjects,
          sessionsPerWeek: Number(parentRequestDraft.sessionsPerWeek),
          budgetEtb: Number(parentRequestDraft.budgetEtb),
          preferredTutorGender: parentRequestDraft.preferredTutorGender,
          notes: parentRequestDraft.notes,
        }),
      });
      setParentRequestFormOpened(false); await loadDashboard();
      setScreenNotice(result.requestIds.length > 1 ? result.requestIds.length + ' tutoring requests created.' : 'Tutoring request created.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create tutoring request.'); }
    finally { setParentRequestBusy(false); }
  }, [parentRequestDraft, loadDashboard]);
  const duplicateParentRequest = useCallback(async (requestId: string) => {
    setApplicantBusy(requestId); setError('');
    try {
      await api('/api/mobile/parent/requests/' + encodeURIComponent(requestId) + '/duplicate', { method: 'POST' });
      await loadDashboard(); setScreenNotice('A copy of the tutoring request was created.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not duplicate request.'); }
    finally { setApplicantBusy(''); }
  }, [loadDashboard]);
  const loadParentChildren = useCallback(async () => {
    setChildrenLoading(true);
    try { const result = await api<{ children: ParentChild[] }>('/api/mobile/parent/children'); setParentChildren(result.children); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load child profiles.'); }
    finally { setChildrenLoading(false); }
  }, []);
  const saveParentChild = useCallback(async (name: string, childId?: string) => {
    setChildrenBusy(true); setError('');
    try {
      await api(childId ? '/api/mobile/parent/children/' + encodeURIComponent(childId) : '/api/mobile/parent/children', {
        method: childId ? 'PATCH' : 'POST', body: JSON.stringify({ name }),
      });
      setChildName(''); setEditingChildId(null); await loadParentChildren();
      setScreenNotice(childId ? 'Child profile updated.' : 'Child profile added.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save child profile.'); }
    finally { setChildrenBusy(false); }
  }, [loadParentChildren]);
  const deleteParentChild = useCallback(async (childId: string) => {
    setChildrenBusy(true); setError('');
    try {
      await api('/api/mobile/parent/children/' + encodeURIComponent(childId), { method: 'DELETE' });
      if (editingChildId === childId) { setEditingChildId(null); setChildName(''); }
      await loadParentChildren();
      setScreenNotice('Child profile deleted.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete child profile.'); }
    finally { setChildrenBusy(false); }
  }, [editingChildId, loadParentChildren]);
  const updateParentRequestStatus = useCallback(async (requestId: string, status: 'OPEN' | 'CLOSED') => {
    setApplicantBusy(requestId); setError('');
    try {
      await api('/api/mobile/parent/requests/' + encodeURIComponent(requestId), { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadDashboard();
      setActiveParentRequest((current) => current && current.request.id === requestId ? { ...current, request: { ...current.request, status } } : current);
      setScreenNotice(status === 'CLOSED' ? 'Request closed.' : 'Request reopened.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update request.'); }
    finally { setApplicantBusy(''); }
  }, [loadDashboard]);
  const loadBusinessTeam = useCallback(async () => {
    setBusinessTeamLoading(true); setError('');
    try {
      const result = await api<{ members: BusinessTeamMember[] }>('/api/business/team');
      setBusinessTeamMembers(result.members); setBusinessTeamOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load team members.'); }
    finally { setBusinessTeamLoading(false); }
  }, []);
  const saveBusinessTeamMember = useCallback(async (memberId?: string) => {
    setBusinessTeamBusy(true); setError('');
    try {
      if (memberId) {
        await api('/api/business/team', { method: 'PATCH', body: JSON.stringify({ memberId, permissions: businessTeamPermissionDrafts[memberId] ?? [] }) });
      } else {
        await api('/api/business/team', { method: 'POST', body: JSON.stringify({ telegramUserId: businessTeamTelegramId, permissions: businessTeamNewPermissions }) });
        setBusinessTeamTelegramId('');
      }
      setBusinessTeamPermissionDrafts({});
      await loadBusinessTeam(); setScreenNotice(memberId ? 'Team permissions updated.' : 'Team member added or updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save team member.'); }
    finally { setBusinessTeamBusy(false); }
  }, [businessTeamPermissionDrafts, businessTeamTelegramId, businessTeamNewPermissions, loadBusinessTeam]);
  const revokeBusinessTeamMember = useCallback(async (memberId: string) => {
    setBusinessTeamBusy(true); setError('');
    try {
      await api('/api/business/team', { method: 'DELETE', body: JSON.stringify({ memberId }) });
      await loadBusinessTeam(); setScreenNotice('Team access revoked.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not revoke team access.'); }
    finally { setBusinessTeamBusy(false); }
  }, [loadBusinessTeam]);
  const loadBusinessParentRequests = useCallback(async () => {
    setBusinessParentRequestsLoading(true); setError('');
    try {
      const result = await api<{ assignments: BusinessParentAssignment[]; canManage: boolean }>('/api/business/parent-requests');
      setBusinessParentRequests(result.assignments); setBusinessParentRequestsCanManage(result.canManage); setBusinessParentRequestsOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load parent requests.'); }
    finally { setBusinessParentRequestsLoading(false); }
  }, []);
  const createBusinessTutorShare = useCallback(async (assignmentId: string, subscriberId: string) => {
    const key = assignmentId + ':' + subscriberId;
    setBusinessParentBusy(key); setError('');
    try {
      const result = await api<{ id: string; token: string; expiresAt: string }>('/api/business/parent-requests/' + encodeURIComponent(assignmentId) + '/tutor-shares', {
        method: 'POST', body: JSON.stringify({ subscriberId }),
      });
      await Share.share({ message: API_URL + '/parent/tutor/' + result.token });
      await loadBusinessParentRequests();
      setScreenNotice('Private tutor introduction created. The share link expires in 14 days.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create tutor introduction.'); }
    finally { setBusinessParentBusy(''); }
  }, [loadBusinessParentRequests]);
  const revokeBusinessTutorShare = useCallback(async (assignmentId: string, shareId: string) => {
    setBusinessParentBusy(shareId); setError('');
    try {
      await api('/api/business/parent-requests/' + encodeURIComponent(assignmentId) + '/tutor-shares', {
        method: 'DELETE', body: JSON.stringify({ shareId }),
      });
      await loadBusinessParentRequests(); setScreenNotice('Tutor introduction link revoked.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not revoke introduction.'); }
    finally { setBusinessParentBusy(''); }
  }, [loadBusinessParentRequests]);
  const loadBusinessOfferEdit = useCallback(async (offerId: string) => {
    setBusinessOfferLoading(true); setError('');
    try {
      const result = await api<{ offer: BusinessOfferEditable; grades: string[] }>('/api/mobile/business/offers/' + encodeURIComponent(offerId));
      setEditingBusinessOffer(result.offer); setBusinessOfferEditGrades(result.offer.gradeLevels ?? []);
      setBusinessOfferEditGradeOptions(result.grades); setActiveBusinessOfferId('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load offer details.'); }
    finally { setBusinessOfferLoading(false); }
  }, []);
  const changeBusinessOfferStatus = useCallback(async (offerId: string, status: 'OPEN' | 'CLOSED') => {
    setBusinessOfferStatusBusy(offerId); setError('');
    try {
      await api('/api/mobile/business/offers/' + encodeURIComponent(offerId) + '/status', {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      await loadDashboard();
      setScreenNotice(status === 'CLOSED' ? 'Offer closed. Pending applicants have been notified.' : 'Offer reopened successfully.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update offer status.'); }
    finally { setBusinessOfferStatusBusy(''); }
  }, [loadDashboard]);
  const saveBusinessOfferEdit = useCallback(async () => {
    if (!editingBusinessOffer) return;
    setBusinessOfferEditBusy(true); setError('');
    try {
      await api('/api/mobile/business/offers/' + encodeURIComponent(editingBusinessOffer.id), {
        method: 'PATCH',
        body: JSON.stringify({ ...editingBusinessOffer, grades: businessOfferEditGrades, subjects: editingBusinessOffer.subjects.join(', ') }),
      });
      const title = editingBusinessOffer.title;
      setEditingBusinessOffer(null); setBusinessOfferEditGrades([]);
      await loadDashboard(); setScreenNotice('Offer "' + title + '" updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update offer.'); }
    finally { setBusinessOfferEditBusy(false); }
  }, [editingBusinessOffer, businessOfferEditGrades, loadDashboard]);
    const loadBusinessOfferOptions = useCallback(async () => {
    setBusinessOfferLoading(true); setError('');
    try {
      const result = await api<{ options: BusinessOfferOptions }>('/api/mobile/business/offers');
      setBusinessOfferOptions(result.options);
      setBusinessOfferFormOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not open offer creation.'); }
    finally { setBusinessOfferLoading(false); }
  }, []);
  const createBusinessOffer = useCallback(async () => {
    if (!businessOfferOptions) return;
    if (!businessOfferDraft.grades.length || !businessOfferDraft.subjects.trim() || !businessOfferDraft.subCity || businessOfferDraft.locationDetail.trim().length < 2 || !businessOfferDraft.salaryAmountEtb.trim()) {
      setError('Complete grades, subjects, area, location and salary before publishing.'); return;
    }
    setBusinessOfferBusy(true); setError('');
    try {
      const result = await api<{ offerId: string; locationPending: boolean }>('/api/mobile/business/offers', {
        method: 'POST',
        body: JSON.stringify({ ...businessOfferDraft, salaryAmountEtb: Number(businessOfferDraft.salaryAmountEtb), sessionHours: Number(businessOfferDraft.sessionHours), confirmSimilar: businessOfferNeedsSimilarConfirmation }),
      });
      setBusinessOfferDraft(EMPTY_BUSINESS_OFFER); setBusinessOfferNeedsSimilarConfirmation(false); setBusinessOfferFormOpened(false);
      await loadDashboard();
      setScreenNotice(result.locationPending ? 'Offer published. Its new location is awaiting review.' : 'Tutoring offer published successfully.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not publish offer.';
      if (message.toLowerCase().includes('similar')) setBusinessOfferNeedsSimilarConfirmation(true);
      setError(message);
    } finally { setBusinessOfferBusy(false); }
  }, [businessOfferOptions, businessOfferDraft, businessOfferNeedsSimilarConfirmation, loadDashboard]);
    const loadBusinessInvites = useCallback(async (offerId: string) => {
    setInvitesLoading(true); setError('');
    try {
      const result = await api<{ invites: BusinessInvite[] }>('/api/business/offers/' + encodeURIComponent(offerId) + '/external-invites');
      setBusinessInvites(result.invites); setInvitesOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load invitations.'); }
    finally { setInvitesLoading(false); }
  }, []);
  const createBusinessInvite = useCallback(async () => {
    if (!activeBusinessOfferId) return;
    setInviteBusy(true); setError('');
    try {
      const result = await api<{ invite: BusinessInvite; url: string }>('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/external-invites', { method: 'POST' });
      setCreatedInviteUrl(result.url); await loadBusinessInvites(activeBusinessOfferId);
      setScreenNotice('A 14-day tutor invitation link was created.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create invitation.'); }
    finally { setInviteBusy(false); }
  }, [activeBusinessOfferId, loadBusinessInvites]);
  const revokeBusinessInvite = useCallback(async (inviteId: string) => {
    if (!activeBusinessOfferId) return;
    setInviteBusy(true); setError('');
    try {
      await api('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/external-invites', { method: 'DELETE', body: JSON.stringify({ inviteId }) });
      await loadBusinessInvites(activeBusinessOfferId); setScreenNotice('Invitation revoked.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not revoke invitation.'); }
    finally { setInviteBusy(false); }
  }, [activeBusinessOfferId, loadBusinessInvites]);
  const saveBusinessOwnerNote = useCallback(async (tutorId: string, source?: 'REGISTERED' | 'EXTERNAL') => {
    if (!activeBusinessOfferId) return;
    setApplicantBusy(tutorId); setError('');
    try {
      const note = ownerNoteDrafts[tutorId] ?? '';
      await api('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + (source === 'EXTERNAL' ? '/external-applicants/' : '/applicants/') + encodeURIComponent(tutorId), { method: 'PATCH', body: JSON.stringify({ ownerNote: note }) });
      const result = await api<{ applicants: BusinessApplicant[] }>('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/applicants');
      setBusinessApplicants(result.applicants); setScreenNotice('Applicant note saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save note.'); }
    finally { setApplicantBusy(''); }
  }, [activeBusinessOfferId, ownerNoteDrafts]);
  const businessPlacementAction = useCallback(async (tutorId: string, action: 'confirm' | 'remind') => {
    if (!activeBusinessOfferId) return;
    setApplicantBusy(tutorId); setError('');
    try {
      await api('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/placement', { method: 'POST', body: JSON.stringify({ tutorId, action }) });
      const result = await api<{ applicants: BusinessApplicant[] }>('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/applicants');
      setBusinessApplicants(result.applicants);
      setScreenNotice(action === 'confirm' ? 'Placement confirmation recorded.' : 'Placement reminder sent.');
    } catch (err) { setError(err instanceof Error ? err.message : action === 'confirm' ? 'Could not confirm placement.' : 'Could not send reminder.'); }
    finally { setApplicantBusy(''); }
  }, [activeBusinessOfferId]);
  const loadBusinessApplicants = useCallback(async (offerId: string) => {
    setActiveBusinessOfferId(offerId); setApplicantsLoading(true); setError('');
    try { const result = await api<{ applicants: BusinessApplicant[] }>('/api/business/offers/' + encodeURIComponent(offerId) + '/applicants'); setBusinessApplicants(result.applicants); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load applicants.'); }
    finally { setApplicantsLoading(false); }
  }, []);
  const updateBusinessApplicant = useCallback(async (tutorId: string, stage: string, source?: 'REGISTERED' | 'EXTERNAL') => {
    if (!activeBusinessOfferId) return;
    setApplicantBusy(tutorId); setError('');
    try {
      await api('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + (source === 'EXTERNAL' ? '/external-applicants/' : '/applicants/') + encodeURIComponent(tutorId), { method: 'PATCH', body: JSON.stringify({ stage }) });
      const result = await api<{ applicants: BusinessApplicant[] }>('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/applicants');
      setBusinessApplicants(result.applicants); await loadDashboard(); setScreenNotice('Applicant stage updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update applicant.'); }
    finally { setApplicantBusy(''); }
  }, [activeBusinessOfferId, loadDashboard]);
  const loadTutorProfile = useCallback(async () => {
    setTutorProfileBusy(true); setError('');
    try {
      const result = await api<{ profile: TutorMobileProfile; options: TutorProfileOptions }>('/api/mobile/tutor/profile');
      setTutorProfile(result.profile); setTutorProfileOptions(result.options); setTutorProfileOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load tutor profile.'); }
    finally { setTutorProfileBusy(false); }
  }, []);
  const saveTutorProfile = useCallback(async () => {
    if (!tutorProfile) return;
    const grades = [...new Set(tutorProfile.grades.map((value) => value.trim()).filter(Boolean))];
    const subjects = [...new Set(tutorProfile.subjects.map((value) => value.trim()).filter(Boolean))];
    const phone = (tutorProfile.phoneNumber ?? '').trim();
    if (!tutorProfileOptions?.subCities.includes(tutorProfile.subCity)) { setError('Choose a supported sub-city from the list.'); return; }
    if (!grades.length || !grades.every((grade) => tutorProfileOptions?.grades.includes(grade))) { setError('Choose at least one valid grade.'); return; }
    if (!subjects.length) { setError('Add at least one subject you can teach.'); return; }
    if (tutorProfile.gender && !['MALE','FEMALE'].includes(tutorProfile.gender)) { setError('Gender must be MALE or FEMALE.'); return; }
    if (phone && !/^\\+?[0-9\\s()-]{7,20}$/.test(phone)) { setError('Enter a valid phone number or leave it blank.'); return; }
    if (tutorProfile.minSalaryEtb != null && (!Number.isInteger(tutorProfile.minSalaryEtb) || tutorProfile.minSalaryEtb < 0 || tutorProfile.minSalaryEtb > 100000)) { setError('Minimum salary must be a valid amount.'); return; }
    setTutorProfileBusy(true); setError('');
    try {
      await api('/api/mobile/tutor/profile', { method: 'PATCH', body: JSON.stringify({
        ...tutorProfile, grades, subjects: subjects.join(', '), phoneNumber: phone,
      }) });
      await loadDashboard(); setScreenNotice('Tutor profile updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save tutor profile.'); }
    finally { setTutorProfileBusy(false); }
  }, [tutorProfile, tutorProfileOptions, loadDashboard]);
  const loadTutorSettings = useCallback(async () => {
    setTutorSettingsBusy(true); setError('');
    try {
      const result = await api<{ settings: TutorMobileSettings }>('/api/mobile/tutor/settings');
      setTutorSettings(result.settings); setTutorSettingsOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load preferences.'); }
    finally { setTutorSettingsBusy(false); }
  }, []);
  const saveTutorSettings = useCallback(async (statusAction?: 'pause' | 'resume') => {
    if (!tutorSettings) return;
    setTutorSettingsBusy(true); setError('');
    try {
      await api('/api/mobile/tutor/settings', { method: 'PATCH', body: JSON.stringify({
        offerAlerts: tutorSettings.offerAlerts,
        offerList: tutorSettings.offerList,
        quietFromHour: tutorSettings.quietFromHour,
        quietToHour: tutorSettings.quietToHour,
        ...(statusAction ? { statusAction } : {}),
      }) });
      const result = await api<{ settings: TutorMobileSettings }>('/api/mobile/tutor/settings');
      setTutorSettings(result.settings); setScreenNotice(statusAction === 'pause' ? 'Tutor alerts paused for 30 days.' : statusAction === 'resume' ? 'Tutor alerts resumed.' : 'Notification preferences saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save preferences.'); }
    finally { setTutorSettingsBusy(false); }
  }, [tutorSettings]);
  const loadTutorDocuments = useCallback(async () => {
    setDocumentsLoading(true); setError('');
    try {
      const result = await api<{ documents: TutorDocument[] }>('/api/documents');
      setTutorDocuments(result.documents); setDocumentsOpened(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load documents.'); }
    finally { setDocumentsLoading(false); }
  }, []);
  const uploadTutorDocument = useCallback(async (kind: string, source: 'library' | 'camera' = 'library') => {
    setDocumentBusy(kind); setError('');
    try {
      const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error(source === 'camera' ? 'Allow camera access to take a document photo.' : 'Allow photo-library access to choose a document image.');
      const picked = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const mimeType = asset.mimeType || (asset.fileName?.toLowerCase().endsWith('.png') ? 'image/png' : asset.fileName?.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg');
      if (!['image/jpeg','image/png','image/webp'].includes(mimeType)) throw new Error('Choose a JPG, PNG or WebP image.');
      if (asset.fileSize && asset.fileSize > 8 * 1024 * 1024) throw new Error('The image must be 8 MB or smaller.');
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', { uri: asset.uri, name: asset.fileName || kind.toLowerCase() + '.jpg', type: mimeType } as unknown as Blob);
      const token = await SecureStore.getItemAsync(SESSION_KEY);
      const response = await fetch(API_URL + '/api/documents', {
        method: 'POST',
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        body: form,
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        if (data.error === 'type') throw new Error('Choose a JPG, PNG or WebP image.');
        if (data.error === 'size') throw new Error('The image must be 8 MB or smaller.');
        if (data.error === 'signin') throw new Error('Your session expired. Please sign in again.');
        throw new Error('Document upload failed. Please try again.');
      }
      const result = await api<{ documents: TutorDocument[] }>('/api/documents');
      setTutorDocuments(result.documents); setScreenNotice('Document uploaded securely.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not upload document.'); }
    finally { setDocumentBusy(''); }
  }, []);
  const deleteTutorDocument = useCallback(async (documentId: string) => {
    setDocumentBusy(documentId); setError('');
    try {
      await api('/api/documents/' + encodeURIComponent(documentId), { method: 'DELETE' });
      setDocumentDeleteConfirm(''); await loadTutorDocuments(); setScreenNotice('Document removed from your profile.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not remove document.'); }
    finally { setDocumentBusy(''); }
  }, [loadTutorDocuments]);
  const loadTutorNotificationCenter = useCallback(async () => {
    const minimum = Number(tutorCenterMinPay);
    const maximum = Number(tutorCenterMaxPay);
    if (tutorCenterMinPay.trim() && (!Number.isFinite(minimum) || minimum < 0)) { setError('Enter a valid minimum monthly pay.'); return; }
    if (tutorCenterMaxPay.trim() && (!Number.isFinite(maximum) || maximum < 0)) { setError('Enter a valid maximum monthly pay.'); return; }
    if (tutorCenterMinPay.trim() && tutorCenterMaxPay.trim() && maximum < minimum) { setError('Maximum monthly pay must be at least the minimum.'); return; }
    setTutorCenterLoading(true); setError('');
    try {
      const params = new URLSearchParams({ status: tutorCenterStatus, q: tutorCenterQuery, minPay: tutorCenterMinPay, maxPay: tutorCenterMaxPay, type: tutorCenterType, since: tutorCenterSince });
      const result = await api<TutorCenterNotificationPage>('/api/mobile/tutor/notifications?' + params.toString());
      setTutorCenterNotifications(result.notifications); setTutorCenterCursor(result.nextCursor);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load notification history.'); }
    finally { setTutorCenterLoading(false); }
  }, [tutorCenterStatus, tutorCenterQuery, tutorCenterMinPay, tutorCenterMaxPay, tutorCenterType, tutorCenterSince]);
  const loadMoreTutorNotifications = useCallback(async () => {
    if (!tutorCenterCursor || tutorCenterMoreLoading) return;
    setTutorCenterMoreLoading(true);
    try {
      const params = new URLSearchParams({ status: tutorCenterStatus, q: tutorCenterQuery, minPay: tutorCenterMinPay, maxPay: tutorCenterMaxPay, type: tutorCenterType, since: tutorCenterSince, ...tutorCenterCursor });
      const result = await api<TutorCenterNotificationPage>('/api/mobile/tutor/notifications?' + params.toString());
      setTutorCenterNotifications((current) => { const merged = new Map(current.map((item) => [item.id, item])); for (const item of result.notifications) merged.set(item.id, item); return Array.from(merged.values()); }); setTutorCenterCursor(result.nextCursor);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load older notification history.'); }
    finally { setTutorCenterMoreLoading(false); }
  }, [tutorCenterCursor, tutorCenterMoreLoading, tutorCenterStatus, tutorCenterQuery, tutorCenterMinPay, tutorCenterMaxPay, tutorCenterType, tutorCenterSince]);
  const loadAvailability = useCallback(async () => {
    setAvailabilityLoading(true);
    try { const result = await api<{ days: DayAvailability[] }>('/api/mobile/availability'); setAvailability(result.days); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load availability.'); }
    finally { setAvailabilityLoading(false); }
  }, []);
  const loadNotification = useCallback(async () => {
    setNotificationLoading(true);
    try { const result = await api<{ notification: MobileNotification | null }>('/api/mobile/notifications'); setNotification(result.notification); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load notifications.'); }
    finally { setNotificationLoading(false); }
  }, []);
  const answerNotification = useCallback(async (action: 'apply' | 'far') => {
    if (!notification) return;
    setNotificationBusy(true); setError('');
    try {
      await api('/api/notifications/' + encodeURIComponent(notification.notificationId), { method: 'POST', body: JSON.stringify({ action }) });
      setScreenNotice(action === 'apply' ? 'Application submitted.' : 'Location hidden from future matches.');
      setNotification(null); await loadNotification(); await loadDashboard();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not answer notification.'); }
    finally { setNotificationBusy(false); }
  }, [notification, loadDashboard, loadNotification]);
  const saveAvailability = useCallback(async () => {
    const invalid = availability.find((item) => !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(item.startTime) || !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(item.endTime) || item.startTime >= item.endTime);
    if (invalid) { setError('Check the availability times. Use HH:MM and make sure the end is later than the start.'); return; }
    setAvailabilitySaving(true); setError('');
    try {
      await api('/api/mobile/availability', { method: 'PUT', body: JSON.stringify({ days: availability }) });
      setScreenNotice('Weekly availability saved.'); await loadDashboard();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save availability.'); }
    finally { setAvailabilitySaving(false); }
  }, [availability, loadDashboard]);
  const updateAvailabilityDay = (day: number, enabled: boolean) => setAvailability((current) => enabled
    ? [...current.filter((item) => item.dayOfWeek !== day), { dayOfWeek: day, startTime: '08:00', endTime: '17:00' }].sort((a,b) => a.dayOfWeek-b.dayOfWeek)
    : current.filter((item) => item.dayOfWeek !== day));
  const updateAvailabilityTime = (day: number, field: 'startTime' | 'endTime', value: string) => setAvailability((current) => current.map((item) => item.dayOfWeek === day ? { ...item, [field]: value } : item));
  const setAvailabilityPreset = (days: number[]) => setAvailability((current) => {
    const byDay = new Map(current.map((item) => [item.dayOfWeek, item]));
    for (const day of days) if (!byDay.has(day)) byDay.set(day, { dayOfWeek: day, startTime: '08:00', endTime: '17:00' });
    return [...byDay.values()].filter((item) => days.includes(item.dayOfWeek)).sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  });
  const copyMondayToWeekdays = () => setAvailability((current) => {
    const monday = current.find((item) => item.dayOfWeek === 0);
    if (!monday) { setError('Add Monday availability first, then copy it to weekdays.'); return current; }
    return [0,1,2,3,4].map((day) => ({ ...monday, dayOfWeek: day }));
  });

  const roles = useMemo(() => dashboard?.user.roles ?? [], [dashboard]);
  const visibleOffers = useMemo(() => {
    const offers = dashboard?.tutor?.offers ?? [];
    const query = offerQuery.trim().toLocaleLowerCase();
    return offers.filter((offer) => {
      const searchable = [offer.title, offer.agencyName, offer.subCity, offer.locationDetail ?? '', ...offer.subjects, ...offer.gradeLevels].join(' ').toLocaleLowerCase();
      return (!query || searchable.includes(query)) && (!gradeFilter || offer.gradeLevels.includes(gradeFilter));
    }).sort((left, right) => Date.parse(right.postedAt) - Date.parse(left.postedAt));
  }, [dashboard, offerQuery, gradeFilter]);
  const savedOffers = visibleOffers.filter((offer) => dashboard?.tutor?.stats.savedIds.includes(offer.id));

  if (loading) {
    return <View style={styles.center}><StatusBar barStyle="dark-content" /><ActivityIndicator size="large" color={GREEN} /><Text style={styles.muted}>Loading Branch Tutor…</Text></View>;
  }

  if (onboarding) {
    return (
      <Onboarding
        role={onboarding}
        api={api}
        onBack={() => setOnboarding(null)}
        onDone={async () => {
          setOnboarding(null);
          await loadDashboard().catch(() => undefined);
        }}
      />
    );
  }

  if (!dashboard) {
    return (
      <View style={styles.loginScreen}>
        <StatusBar barStyle="dark-content" />
        {/* eslint-disable-next-line @typescript-eslint/no-require-imports, jsx-a11y/alt-text */}
        <Image accessibilityLabel="Branch Tutor logo" source={{ uri: "https://branch-tutor-app.vercel.app/icon-512.png" }} style={styles.brandLogo} resizeMode="contain" />
        <Text style={styles.brand}>Branch Tutor</Text>
        <Text style={styles.loginTitle}>Your tutoring journey, in one place.</Text>
        <Text style={styles.loginDescription}>Sign in securely with the Telegram account connected to your Branch Tutor profile.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={signingIn} onPress={signIn} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, signingIn && styles.disabled]}>
          {signingIn ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Continue with Telegram</Text>}
        </Pressable>
        <Text style={styles.loginFootnote}>A confirmation message will open in Telegram. Return here after confirming.</Text>
        <Pressable accessibilityRole="button" onPress={() => setOnboarding('applicant')} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>I have an invitation link</Text>
        </Pressable>
      </View>
    );
  }

  if (dashboard.user.roles.length === 0) {
    return (
      <RoleChooser
        name={dashboard.user.displayName}
        onChoose={setOnboarding}
        onSignOut={signOut}
      />
    );
  }

  const tutor = dashboard.tutor;
  const business = dashboard.business;
  const parent = dashboard.parent;
  const openWeb = (path: string) => { void Linking.openURL(`${API_URL}${path}`).catch(() => setError('Could not open the workspace. Check your connection and try again.')); };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={GREEN} />}
      >
        <View style={styles.topBar}>
          <View style={styles.topBarIdentity}>
            <Text style={styles.eyebrow}>BRANCH TUTOR</Text>
            <Text style={styles.greeting} numberOfLines={1} ellipsizeMode="tail">Hello, {dashboard.user.displayName.split(' ')[0]}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={signOut} style={styles.signOutButton}><Text style={styles.signOutText}>Sign out</Text></Pressable>
        </View>

        {roles.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleTabs}>
            {roles.map((role) => (
              <Pressable key={role} accessibilityRole="button" accessibilityState={{ selected: activeRole === role }} onPress={() => setActiveRole(role)} style={[styles.roleTab, activeRole === role && styles.roleTabActive]}>
                <Text style={[styles.roleTabText, activeRole === role && styles.roleTabTextActive]}>{role.charAt(0).toUpperCase() + role.slice(1)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {activeRole === 'tutor' && tutor ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleTabs}>
            {([['home', 'Overview'], ['discover', 'Discover'], ['saved', 'Saved'], ['applications', 'Applications'], ['availability', 'Availability'], ['notifications', 'Alerts']] as const).map(([tab, label]) => (
              <Pressable key={tab} accessibilityRole="button" accessibilityState={{ selected: activeTab === tab }} onPress={() => { setActiveTab(tab); if (tab === 'applications') void loadTutorApplications(); if (tab === 'availability') void loadAvailability(); if (tab === 'notifications') { void loadNotification(); void loadTutorNotificationCenter(); } }} style={[styles.roleTab, activeTab === tab && styles.roleTabActive]}>
                <Text style={[styles.roleTabText, activeTab === tab && styles.roleTabTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {error ? <View style={styles.errorBox}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { if (retryOfferId && retryAction === 'apply') void apply(retryOfferId); else if (retryOfferId && (retryAction === 'save' || retryAction === 'unsave')) void toggleSaved(retryOfferId, retryAction === 'unsave'); else void refresh(); }} disabled={refreshing || Boolean(busyOffer)} style={styles.retryButton}><Text style={styles.retryButtonText}>{refreshing || busyOffer ? 'Please wait…' : retryAction ? 'Try again' : 'Refresh dashboard'}</Text></Pressable></View> : null}
        {roles.length === 0 ? <EmptyState text="This Telegram account is signed in but does not have a registered Branch Tutor workspace yet. Complete registration on the web app, then return here." /> : null}

        {activeRole === 'tutor' && tutor ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>TUTOR WORKSPACE</Text>
              <Text style={styles.heroTitle}>Find your next opportunity.</Text>
              <Text style={styles.heroSub}>{tutor.profile.subCity || 'Complete your location'}{tutor.profile.seferName ? ` · ${tutor.profile.seferName}` : ''}</Text>
            </View>
            <View style={styles.statsGrid}>
              <Stat label="Applications" value={tutor.stats.applications} />
              <Stat label="Saved offers" value={tutor.stats.saved} />
              <Stat label="Available days" value={`${tutor.stats.availableDays}/7`} />
            </View>
            {tutorProfileOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Tutor profile</Text><Pressable accessibilityRole="button" onPress={() => setTutorProfileOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View>{tutorProfileBusy && !tutorProfile ? <ActivityIndicator color={GREEN}/> : tutorProfile ? <><Text style={styles.offerMeta}>Sub-city (choose one of the supported areas)</Text><TextInput value={tutorProfile.subCity} onChangeText={(value) => setTutorProfile((current) => current ? {...current,subCity:value} : current)} placeholder="Sub-city" style={styles.searchInput}/><Text style={styles.offerMeta}>Grades you teach</Text><View style={styles.stageButtons}>{(tutorProfileOptions?.grades ?? []).map((grade) => <Pressable accessibilityRole="button" key={grade} onPress={() => setTutorProfile((current) => current ? {...current,grades:current.grades.includes(grade) ? current.grades.filter((value) => value !== grade) : [...current.grades,grade]} : current)} style={[styles.stageButton,tutorProfile.grades.includes(grade) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{grade}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Subjects (comma-separated)</Text><TextInput value={tutorProfile.subjects.join(', ')} onChangeText={(value) => setTutorProfile((current) => current ? {...current,subjects:value.split(',').map((v) => v.trim()).filter(Boolean)} : current)} placeholder="Mathematics, Physics…" style={styles.searchInput}/><TextInput value={tutorProfile.gender ?? ''} onChangeText={(value) => setTutorProfile((current) => current ? {...current,gender:value.toUpperCase()} : current)} placeholder="Gender: MALE or FEMALE (optional)" style={styles.searchInput}/><TextInput value={tutorProfile.phoneNumber ?? ''} onChangeText={(value) => setTutorProfile((current) => current ? {...current,phoneNumber:value} : current)} keyboardType="phone-pad" placeholder="Phone number (optional)" style={styles.searchInput}/><Text style={styles.offerMeta}>Minimum monthly salary (ETB)</Text><View style={styles.stageButtons}>{[0,...(tutorProfileOptions?.salaries ?? [])].map((amount) => <Pressable accessibilityRole="button" key={amount} onPress={() => setTutorProfile((current) => current ? {...current,minSalaryEtb:amount || null} : current)} style={[styles.stageButton,tutorProfile.minSalaryEtb === (amount || null) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{amount ? amount.toLocaleString() : 'No minimum'}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Valid areas: {tutorProfileOptions?.subCities.join(' · ')}</Text><Pressable accessibilityRole="button" disabled={tutorProfileBusy} onPress={() => void saveTutorProfile()} style={[styles.primaryButton,tutorProfileBusy && styles.disabled]}>{tutorProfileBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>Save profile</Text>}</Pressable></> : null}</View> : null}
            {tutorSettingsOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Tutor preferences</Text><Pressable accessibilityRole="button" onPress={() => setTutorSettingsOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View>{tutorSettingsBusy && !tutorSettings ? <ActivityIndicator color={GREEN}/> : tutorSettings ? <><Pressable accessibilityRole="button" onPress={() => setTutorSettings((current) => current ? {...current,offerAlerts:!current.offerAlerts} : current)} style={styles.preferenceRow}><Text style={styles.offerMeta}>Offer alerts</Text><Text style={styles.preferenceValue}>{tutorSettings.offerAlerts ? 'ON' : 'OFF'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setTutorSettings((current) => current ? {...current,offerList:!current.offerList} : current)} style={styles.preferenceRow}><Text style={styles.offerMeta}>Summary after quiet hours</Text><Text style={styles.preferenceValue}>{tutorSettings.offerList ? 'ON' : 'OFF'}</Text></Pressable><Text style={styles.offerMeta}>Quiet hours (24-hour Ethiopia time). Leave both blank to turn off.</Text><View style={styles.actionRow}><TextInput keyboardType="number-pad" maxLength={2} value={tutorSettings.quietFromHour == null ? '' : String(tutorSettings.quietFromHour).padStart(2,'0')} onChangeText={(value) => setTutorSettings((current) => current ? {...current,quietFromHour:value === '' ? null : Number(value)} : current)} placeholder="From 0–23" style={[styles.searchInput,{flex:1}]}/><TextInput keyboardType="number-pad" maxLength={2} value={tutorSettings.quietToHour == null ? '' : String(tutorSettings.quietToHour).padStart(2,'0')} onChangeText={(value) => setTutorSettings((current) => current ? {...current,quietToHour:value === '' ? null : Number(value)} : current)} placeholder="To 0–23" style={[styles.searchInput,{flex:1}]}/></View><Pressable accessibilityRole="button" disabled={tutorSettingsBusy} onPress={() => void saveTutorSettings()} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Save preferences</Text></Pressable><Text style={styles.offerMeta}>Account status: {tutorSettings.status.toLowerCase()}{tutorSettings.pausedUntil ? ' · until ' + new Date(tutorSettings.pausedUntil).toLocaleDateString() : ''}</Text><Pressable accessibilityRole="button" disabled={tutorSettingsBusy} onPress={() => void saveTutorSettings(tutorSettings.status === 'PAUSED' ? 'resume' : 'pause')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{tutorSettings.status === 'PAUSED' ? 'Resume alerts' : 'Pause alerts for 30 days'}</Text></Pressable></> : null}</View> : null}
            {documentsOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Private documents</Text><Pressable accessibilityRole="button" onPress={() => setDocumentsOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><Text style={styles.offerMeta}>Documents are stored privately and attached to your applications when required. JPG, PNG or WebP · maximum 8 MB.</Text>{documentsLoading ? <ActivityIndicator color={GREEN}/> : DOCUMENT_OPTIONS.map((option) => { const document = tutorDocuments.find((item) => item.kind === option.key); return <View key={option.key} style={styles.documentRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{option.label}</Text><Text style={styles.offerMeta}>{document ? 'Uploaded ' + new Date(document.createdAt).toLocaleDateString() : option.hint}</Text><Text style={styles.offerMeta}>{document ? 'Saved securely' : 'Not uploaded yet'}</Text></View><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={Boolean(documentBusy)} onPress={() => void uploadTutorDocument(option.key,'library')} style={[styles.secondarySmall,Boolean(documentBusy) && styles.disabled]}><Text style={styles.secondarySmallText}>{documentBusy === option.key ? 'Uploading…' : document ? 'Replace' : 'Gallery'}</Text></Pressable><Pressable accessibilityRole="button" disabled={Boolean(documentBusy)} onPress={() => void uploadTutorDocument(option.key,'camera')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Camera</Text></Pressable></View>{document ? <View style={styles.actionRow}><Text style={styles.offerMeta}>{document.sizeBytes ? (document.sizeBytes / 1024 / 1024).toFixed(2) + ' MB' : 'Size unavailable'}</Text><Pressable accessibilityRole="button" onPress={() => setDocumentDeleteConfirm(documentDeleteConfirm === document.id ? '' : document.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Remove</Text></Pressable></View> : null}{document && documentDeleteConfirm === document.id ? <View style={styles.invitePanel}><Text style={styles.offerMeta}>Remove this private document from your profile?</Text><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={Boolean(documentBusy)} onPress={() => void deleteTutorDocument(document.id)} style={styles.primarySmall}><Text style={styles.primarySmallText}>{documentBusy === document.id ? 'Removing…' : 'Confirm remove'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setDocumentDeleteConfirm('')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Cancel</Text></Pressable></View></View> : null}</View>; })}</View> : null}
            {activeTab === "home" ? <View style={styles.card}><Text style={styles.sectionTitle}>Your next steps</Text><Text style={styles.offerMeta}>Explore opportunities, manage your weekly teaching hours and stay on top of matched offers.</Text><View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => setActiveTab("discover")} style={styles.primarySmall}><Text style={styles.primarySmallText}>Find opportunities</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setActiveTab("applications")} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>My applications</Text></Pressable></View><View style={styles.actionGrid}><WorkspaceAction title="Availability" detail="Manage your weekly hours" onPress={() => { setActiveTab('availability'); void loadAvailability(); }} /><WorkspaceAction title="Notifications" detail="Review matched offers" onPress={() => { setActiveTab('notifications'); void loadNotification(); void loadTutorNotificationCenter(); }} /><WorkspaceAction title="Edit profile" detail="Update your tutor details" onPress={() => void loadTutorProfile()} /><WorkspaceAction title="Documents" detail="Manage private documents" onPress={() => void loadTutorDocuments()} /><WorkspaceAction title="Preferences" detail="Alerts and account settings" onPress={() => void loadTutorSettings()} /></View></View> : null}
            {['discover','saved'].includes(activeTab) ? <><SectionTitle title={activeTab === "discover" ? "Discover opportunities" : "Saved opportunities"} detail={String(activeTab === "discover" ? visibleOffers.length : savedOffers.length) + " offers"} /><TextInput accessibilityLabel="Search opportunities" placeholder="Search subject, grade, agency or area" placeholderTextColor={MUTED} value={offerQuery} onChangeText={setOfferQuery} style={styles.searchInput} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleTabs}>{["", ...Array.from(new Set(tutor.offers.flatMap((offer) => offer.gradeLevels))).sort()].map((grade) => <Pressable accessibilityRole="button" key={grade || "all-grades"} onPress={() => setGradeFilter(grade)} style={[styles.roleTab, gradeFilter === grade && styles.roleTabActive]}><Text style={[styles.roleTabText, gradeFilter === grade && styles.roleTabTextActive]}>{grade || "All grades"}</Text></Pressable>)}</ScrollView></> : null}
            {activeTab === 'availability' ? <><SectionTitle title="Weekly availability" detail="Ethiopia time" /><Text style={styles.helperText}>Select the days you can teach and set start/end times. End time must be later than start time.</Text><View style={styles.stageButtons}><Pressable accessibilityRole="button" onPress={() => setAvailabilityPreset([0,1,2,3,4])} style={styles.stageButton}><Text style={styles.stageButtonText}>Weekdays</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setAvailabilityPreset([5,6])} style={styles.stageButton}><Text style={styles.stageButtonText}>Weekend</Text></Pressable><Pressable accessibilityRole="button" onPress={copyMondayToWeekdays} style={styles.stageButton}><Text style={styles.stageButtonText}>Copy Monday to weekdays</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setAvailability([])} style={styles.stageButton}><Text style={styles.stageButtonText}>Clear all</Text></Pressable></View>{availabilityLoading ? <ActivityIndicator color={GREEN} /> : ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day,index) => { const current=availability.find((item)=>item.dayOfWeek===index); return <View key={day} style={styles.card}><Pressable accessibilityRole="checkbox" accessibilityState={{checked:Boolean(current)}} onPress={()=>updateAvailabilityDay(index,!current)}><Text style={styles.offerTitle}>{current ? '☑' : '□'}  {day}</Text></Pressable>{current ? <View style={styles.actionRow}><View style={styles.timeField}><Text style={styles.offerMeta}>From (HH:MM)</Text><TextInput accessibilityLabel={day+' start time'} value={current.startTime} onChangeText={(value)=>updateAvailabilityTime(index,'startTime',value)} style={styles.timeInput}/></View><View style={styles.timeField}><Text style={styles.offerMeta}>Until (HH:MM)</Text><TextInput accessibilityLabel={day+' end time'} value={current.endTime} onChangeText={(value)=>updateAvailabilityTime(index,'endTime',value)} style={styles.timeInput}/></View></View> : null}</View>; })}<Pressable accessibilityRole="button" disabled={availabilitySaving || availabilityLoading} onPress={saveAvailability} style={[styles.primaryButton,(availabilitySaving||availabilityLoading)&&styles.disabled]}>{availabilitySaving ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>Save availability</Text>}</Pressable></> : null}
            {activeTab === 'notifications' ? <><SectionTitle title="Matched-offer notifications" detail="Queued alerts" />{notificationLoading ? <ActivityIndicator color={GREEN}/> : notification ? <View style={styles.card}><Text style={styles.offerTitle}>{notification.title}</Text><Text style={styles.offerAgency}>{notification.subCity}{notification.seferName ? ' · '+notification.seferName : ''}</Text><Text style={styles.offerPay}>{notification.salaryLabel}</Text>{notification.locationDetail ? <Text style={styles.offerMeta}>{notification.locationDetail}</Text> : null}{notification.requirements ? <Text style={styles.offerMeta}>{notification.requirements}</Text> : null}<View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={notificationBusy} onPress={()=>answerNotification('apply')} style={styles.primarySmall}><Text style={styles.primarySmallText}>Apply</Text></Pressable><Pressable accessibilityRole="button" disabled={notificationBusy} onPress={()=>answerNotification('far')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Too far</Text></Pressable></View></View> : <EmptyState text="No matched offers are waiting. Pull down to refresh or check again."/>}<Pressable accessibilityRole="button" onPress={()=>void loadNotification()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Check for alerts</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>openWeb('/tutor/notifications')}><Text style={styles.retryButtonText}>Open full notification centre</Text></Pressable><View style={styles.card}><Text style={styles.sectionTitle}>Notification history</Text><TextInput value={tutorCenterQuery} onChangeText={setTutorCenterQuery} placeholder="Search offer, area or grade" style={styles.searchInput}/><View style={styles.actionRow}><TextInput value={tutorCenterMinPay} onChangeText={setTutorCenterMinPay} keyboardType="number-pad" placeholder="Min ETB" style={[styles.searchInput,{flex:1}]}/><TextInput value={tutorCenterMaxPay} onChangeText={setTutorCenterMaxPay} keyboardType="number-pad" placeholder="Max ETB" style={[styles.searchInput,{flex:1}]}/></View><Text style={styles.offerMeta}>Notification type</Text><View style={styles.stageButtons}>{["ALL","OFFER","PARENT_INTRODUCTION"].map((type) => <Pressable accessibilityRole="button" key={type} onPress={() => setTutorCenterType(type)} style={[styles.stageButton,tutorCenterType === type && styles.roleTabActive]}><Text style={styles.stageButtonText}>{type === "ALL" ? "All types" : type === "OFFER" ? "Offers" : "Parent introductions"}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Time period</Text><View style={styles.stageButtons}>{["ALL","7","30","90"].map((days) => <Pressable accessibilityRole="button" key={days} onPress={() => setTutorCenterSince(days)} style={[styles.stageButton,tutorCenterSince === days && styles.roleTabActive]}><Text style={styles.stageButtonText}>{days === "ALL" ? "Any time" : "Last " + days + " days"}</Text></Pressable>)}</View><View style={styles.stageButtons}>{['ALL','QUEUED','SENT','ANSWERED'].map((status) => <Pressable accessibilityRole="button" key={status} onPress={() => setTutorCenterStatus(status)} style={[styles.stageButton,tutorCenterStatus === status && styles.roleTabActive]}><Text style={styles.stageButtonText}>{status === 'ALL' ? 'All' : status === 'QUEUED' ? 'Waiting' : status === 'SENT' ? 'Delivered' : 'Responded'}</Text></Pressable>)}</View><Pressable accessibilityRole="button" disabled={tutorCenterLoading} onPress={() => void loadTutorNotificationCenter()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{tutorCenterLoading ? 'Loading…' : 'Apply filters'}</Text></Pressable><Pressable accessibilityRole="button" disabled={tutorCenterLoading || tutorCenterMoreLoading} onPress={() => { setTutorCenterStatus('ALL'); setTutorCenterQuery(''); setTutorCenterMinPay(''); setTutorCenterMaxPay(''); setTutorCenterType('ALL'); setTutorCenterSince('ALL'); setTutorCenterNotifications([]); setTutorCenterCursor(null); }} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Reset filters</Text></Pressable>{tutorCenterLoading ? <ActivityIndicator color={GREEN}/> : tutorCenterNotifications.length === 0 ? <EmptyState text="No notifications match these filters."/> : tutorCenterNotifications.map((item) => <View key={item.id} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{item.title}</Text><Text style={styles.offerMeta}>{item.subCity || 'Location unavailable'}{item.gradeLevel ? ' · ' + item.gradeLevel : ''}{item.salaryAmountEtb != null ? ' · ' + Number(item.salaryAmountEtb).toLocaleString() + ' ETB/' + (item.salaryUnit === 'HOUR' ? 'hour' : 'month') : ''}</Text><Text style={styles.offerMeta}>{new Date(item.createdAt).toLocaleString()} · {item.type === 'PARENT_INTRODUCTION' ? 'Profile shared' : item.status === 'ANSWERED' ? 'Responded' : item.status === 'QUEUED' ? 'Waiting' : 'Delivered'}</Text></View>{item.type === 'OFFER' && item.offerId ? <Pressable accessibilityRole="button" onPress={() => openWeb('/tutor/offers/' + encodeURIComponent(item.offerId!))} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Open</Text></Pressable> : null}</View>)}{tutorCenterCursor ? <Pressable accessibilityRole="button" disabled={tutorCenterMoreLoading || tutorCenterLoading} onPress={() => void loadMoreTutorNotifications()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{tutorCenterMoreLoading ? 'Loading older notifications…' : 'Load older notifications'}</Text></Pressable> : null}</View></> : null}
            {screenNotice ? <Text accessibilityRole="alert" style={styles.successNotice}>{screenNotice}</Text> : null}
            {activeTab === 'applications' ? <View style={styles.card}>
              <TextInput value={tutorApplicationQuery} onChangeText={setTutorApplicationQuery} placeholder="Search offer, business or area" style={styles.searchInput}/>
              <View style={styles.stageButtons}>{['ALL','PENDING','ACCEPTED','REJECTED','WITHDRAWN'].map((status) => <Pressable key={status} accessibilityRole="button" accessibilityState={{ selected: tutorApplicationStatus === status }} onPress={() => setTutorApplicationStatus(status)} style={[styles.stageButton,tutorApplicationStatus === status && styles.roleTabActive]}><Text style={styles.stageButtonText}>{status === 'ALL' ? 'All' : status.toLowerCase()}</Text></Pressable>)}</View><Pressable accessibilityRole="button" onPress={() => { setTutorApplicationQuery(''); setTutorApplicationStatus('ALL'); }} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Reset filters</Text></Pressable>
              <Text style={styles.offerMeta}>{tutorApplications.filter((item) => (tutorApplicationStatus === 'ALL' || item.status === tutorApplicationStatus) && (!tutorApplicationQuery.trim() || (item.title + ' ' + item.organizationName + ' ' + item.subCity).toLowerCase().includes(tutorApplicationQuery.trim().toLowerCase()))).length} matching · {tutorApplications.length} loaded</Text>
              {tutorApplicationsLoading ? <ActivityIndicator color={GREEN}/> : tutorApplications.filter((item) => (tutorApplicationStatus === 'ALL' || item.status === tutorApplicationStatus) && (!tutorApplicationQuery.trim() || (item.title + ' ' + item.organizationName + ' ' + item.subCity).toLowerCase().includes(tutorApplicationQuery.trim().toLowerCase()))).length === 0 ? <EmptyState text={tutorApplications.length ? "No applications match these filters." : "You have not submitted any applications yet."}/> : tutorApplications.filter((item) => (tutorApplicationStatus === 'ALL' || item.status === tutorApplicationStatus) && (!tutorApplicationQuery.trim() || (item.title + ' ' + item.organizationName + ' ' + item.subCity).toLowerCase().includes(tutorApplicationQuery.trim().toLowerCase()))).map((item) => <View key={item.offerId} style={styles.applicantRow}>
                <Text style={styles.offerTitle}>{item.title}</Text>
                <Text style={styles.offerAgency}>{item.organizationName} · {item.subCity}</Text>
                <Text style={styles.offerMeta}>{Number(item.salaryAmountEtb).toLocaleString()} ETB/{item.salaryUnit === 'HOUR' ? 'hour' : 'month'} · Applied {new Date(item.appliedAt).toLocaleDateString()}</Text>
                <View style={styles.stageButtons}><Text style={styles.preferenceValue}>{item.status.toLowerCase().replaceAll('_',' ')}</Text><Text style={styles.offerMeta}>{item.pipelineStage.toLowerCase().replaceAll('_',' ')}</Text></View>
                {item.decidedAt ? <Text style={styles.offerMeta}>Decision updated {new Date(item.decidedAt).toLocaleDateString()}</Text> : null}
                {item.ownerNote ? <View style={styles.invitePanel}><Text style={styles.offerMeta}>Message from business</Text><Text style={styles.offerMeta}>{item.ownerNote}</Text>{item.tutorReply ? <Text style={styles.offerMeta}>Your reply: {item.tutorReply}</Text> : null}</View> : null}
                {item.status === 'ACCEPTED' ? <View style={styles.invitePanel}><Text style={styles.offerMeta}>{item.tutorConfirmedAt ? item.ownerConfirmedAt ? 'Placement confirmed by both sides.' : 'You confirmed. Waiting for the business.' : 'The business accepted your application. Confirm the placement in the full workspace.'}</Text><Pressable accessibilityRole="button" onPress={() => openWeb('/tutor/applications')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Open placement details</Text></Pressable></View> : null}
              </View>)}
              {tutorApplicationsCursor ? <Pressable accessibilityRole="button" disabled={tutorApplicationsMoreLoading || tutorApplicationsLoading} onPress={() => void loadMoreTutorApplications()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{tutorApplicationsMoreLoading ? 'Loading older applications…' : 'Load older applications'}</Text></Pressable> : null}
              <Pressable accessibilityRole="button" disabled={tutorApplicationsLoading || tutorApplicationsMoreLoading} onPress={() => void loadTutorApplications()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{tutorApplicationsLoading ? 'Refreshing…' : 'Refresh applications'}</Text></Pressable>
            </View> : null}
            {(activeTab === "discover" ? visibleOffers : activeTab === "saved" ? savedOffers : []).length === 0 && ['discover','saved'].includes(activeTab) ? <EmptyState text={activeTab === "discover" ? "No matching offers. Try another search or clear the grade filter." : "You have not saved any matching offers yet."} /> : ['discover','saved'].includes(activeTab) ? (activeTab === "discover" ? visibleOffers : savedOffers).map((offer) => {
              const applied = tutor.stats.appliedIds.includes(offer.id);
              const saved = tutor.stats.savedIds.includes(offer.id);
              const busy = busyOffer === offer.id;
              return (
                <View key={offer.id} style={styles.card}>
                  <Text style={styles.offerTitle}>{offer.title}</Text>
                  <Text style={styles.offerAgency}>{offer.agencyName} · {offer.subCity}</Text>
                  <Text style={styles.offerPay}>{money(offer)}</Text>
                  <Text style={styles.offerMeta}>{offer.gradeLevels.join(', ')} · {offer.subjects.join(', ')}</Text>
                  <Text style={styles.offerMeta}>{offer.sessionsPerWeek} sessions per week</Text>
                  {offer.requirements ? <Text style={styles.offerMeta}>{offer.requirements}</Text> : null}
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="button" disabled={busy || applied} onPress={() => apply(offer.id)} style={[styles.primarySmall, (busy || applied) && styles.disabled]}>
                      {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.primarySmallText}>{applied ? 'Applied' : 'Apply'}</Text>}
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => toggleSaved(offer.id, saved)} style={styles.secondarySmall}>
                      <Text style={styles.secondarySmallText}>{saved ? 'Saved' : 'Save offer'}</Text>
                    </Pressable>
                    {!applied ? (
                      <Pressable accessibilityRole="button" disabled={busy} onPress={() => markTooFar(offer.id)} style={styles.secondarySmall}>
                        <Text style={styles.secondarySmallText}>Too far</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            }) : null}
          </>
        ) : null}

        {activeRole === 'business' && business ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>BUSINESS WORKSPACE</Text>
              <Text style={styles.heroTitle}>{business.organization.name}</Text>
              <Text style={styles.heroSub}>{business.organization.status.replaceAll('_', ' ')} · {business.organization.isOwner ? 'Owner' : 'Team member'}</Text>
            </View>
            <View style={styles.statsGrid}>
              <Stat label="Total offers" value={business.stats.total} />
              <Stat label="Open offers" value={business.stats.open} />
              <Stat label="Applicants" value={business.stats.applicants} />
            </View>
            {editingBusinessOffer ? <View style={styles.card}>
              <View style={styles.actionRow}><Text style={styles.sectionTitle}>Edit offer</Text><Pressable accessibilityRole="button" onPress={() => setEditingBusinessOffer(null)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View>
              {businessOfferLoading ? <ActivityIndicator color={GREEN}/> : <>
                <TextInput value={editingBusinessOffer.title} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,title:v} : o)} placeholder="Offer title" maxLength={80} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Grades</Text>
                <View style={styles.stageButtons}>{businessOfferEditGradeOptions.map((grade) => <Pressable accessibilityRole="button" key={grade} onPress={() => setBusinessOfferEditGrades((current) => current.includes(grade) ? current.filter((g) => g !== grade) : [...current,grade])} style={[styles.stageButton,businessOfferEditGrades.includes(grade) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{grade}</Text></Pressable>)}</View>
                <TextInput value={editingBusinessOffer.subjects.join(', ')} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,subjects:v.split(',').map((s) => s.trim()).filter(Boolean)} : o)} placeholder="Subjects separated by commas" maxLength={720} style={styles.searchInput}/>
                <TextInput value={editingBusinessOffer.locationDetail} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,locationDetail:v} : o)} placeholder="Specific location" maxLength={80} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Sessions per week</Text>
                <View style={styles.stageButtons}>{[2,3,4,5].map((n) => <Pressable accessibilityRole="button" key={n} onPress={() => setEditingBusinessOffer((o) => o ? {...o,sessionsPerWeek:n} : o)} style={[styles.stageButton,editingBusinessOffer.sessionsPerWeek === n && styles.roleTabActive]}><Text style={styles.stageButtonText}>{n}</Text></Pressable>)}</View>
                <TextInput value={String(editingBusinessOffer.sessionHours)} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,sessionHours:Number(v)} : o)} keyboardType="decimal-pad" placeholder="Hours per session (1–8)" style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Salary basis</Text>
                <View style={styles.stageButtons}>{(['MONTH','HOUR'] as const).map((unit) => <Pressable accessibilityRole="button" key={unit} onPress={() => setEditingBusinessOffer((o) => o ? {...o,salaryUnit:unit} : o)} style={[styles.stageButton,editingBusinessOffer.salaryUnit === unit && styles.roleTabActive]}><Text style={styles.stageButtonText}>{unit === 'MONTH' ? 'Monthly' : 'Hourly'}</Text></Pressable>)}</View>
                <TextInput value={String(editingBusinessOffer.salaryAmountEtb)} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,salaryAmountEtb:Number(v.replace(/[^0-9]/g,''))} : o)} keyboardType="number-pad" placeholder={editingBusinessOffer.salaryUnit === 'MONTH' ? 'Monthly ETB (500–20,000)' : 'Hourly ETB (50–5,000)'} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Preferred tutor gender</Text>
                <View style={styles.stageButtons}>{([{value:'ANY',label:'Any'},{value:'MALE',label:'Male'},{value:'FEMALE',label:'Female'}] as const).map((g) => <Pressable accessibilityRole="button" key={g.value} onPress={() => setEditingBusinessOffer((o) => o ? {...o,preferredTutorGender:g.value === 'ANY' ? null : g.value} : o)} style={[styles.stageButton,(editingBusinessOffer.preferredTutorGender ?? 'ANY') === g.value && styles.roleTabActive]}><Text style={styles.stageButtonText}>{g.label}</Text></Pressable>)}</View>
                <TextInput value={editingBusinessOffer.requirements ?? ''} onChangeText={(v) => setEditingBusinessOffer((o) => o ? {...o,requirements:v} : o)} placeholder="Additional requirements" maxLength={200} multiline style={styles.searchInput}/>
                <Pressable accessibilityRole="button" disabled={businessOfferEditBusy} onPress={() => void saveBusinessOfferEdit()} style={[styles.primaryButton,businessOfferEditBusy && styles.disabled]}>{businessOfferEditBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>Save offer changes</Text>}</Pressable>
              </>}
            </View> : null}
            {businessOfferFormOpened ? <View style={styles.card}>
              <View style={styles.actionRow}><Text style={styles.sectionTitle}>Create tutoring offer</Text><Pressable accessibilityRole="button" onPress={() => {setBusinessOfferFormOpened(false);setBusinessOfferNeedsSimilarConfirmation(false);setError('');}}><Text style={styles.retryButtonText}>Close</Text></Pressable></View>
              {businessOfferLoading || !businessOfferOptions ? <ActivityIndicator color={GREEN}/> : <>
                <Text style={styles.offerMeta}>Select grades</Text>
                <View style={styles.stageButtons}>{businessOfferOptions.grades.map((grade) => <Pressable accessibilityRole="button" key={grade} onPress={() => setBusinessOfferDraft((d) => ({...d,grades:d.grades.includes(grade) ? d.grades.filter((g) => g !== grade) : [...d.grades,grade]}))} style={[styles.stageButton,businessOfferDraft.grades.includes(grade) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{grade}</Text></Pressable>)}</View>
                <TextInput value={businessOfferDraft.subjects} onChangeText={(v) => setBusinessOfferDraft((d) => ({...d,subjects:v}))} placeholder="Subjects, separated by commas" maxLength={720} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Sub-city</Text>
                <View style={styles.stageButtons}>{businessOfferOptions.subCities.map((area) => <Pressable accessibilityRole="button" key={area} onPress={() => setBusinessOfferDraft((d) => ({...d,subCity:area,seferId:''}))} style={[styles.stageButton,businessOfferDraft.subCity === area && styles.roleTabActive]}><Text style={styles.stageButtonText}>{area}</Text></Pressable>)}</View>
                <TextInput value={businessOfferDraft.locationDetail} onChangeText={(v) => setBusinessOfferDraft((d) => ({...d,locationDetail:v}))} placeholder="Specific location (e.g. Megenagna)" maxLength={40} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Sefer (optional)</Text>
                <View style={styles.stageButtons}><Pressable accessibilityRole="button" onPress={() => setBusinessOfferDraft((d) => ({...d,seferId:''}))} style={[styles.stageButton,!businessOfferDraft.seferId && styles.roleTabActive]}><Text style={styles.stageButtonText}>No sefer</Text></Pressable>{businessOfferOptions.sefers.filter((s) => s.subCity === businessOfferDraft.subCity).map((s) => <Pressable accessibilityRole="button" key={s.id} onPress={() => setBusinessOfferDraft((d) => ({...d,seferId:s.id}))} style={[styles.stageButton,businessOfferDraft.seferId === s.id && styles.roleTabActive]}><Text style={styles.stageButtonText}>{s.name}</Text></Pressable>)}</View>
                <Text style={styles.offerMeta}>Sessions per week</Text>
                <View style={styles.stageButtons}>{businessOfferOptions.sessionsPerWeek.map((n) => <Pressable accessibilityRole="button" key={n} onPress={() => setBusinessOfferDraft((d) => ({...d,sessionsPerWeek:n}))} style={[styles.stageButton,businessOfferDraft.sessionsPerWeek === n && styles.roleTabActive]}><Text style={styles.stageButtonText}>{n}</Text></Pressable>)}</View>
                <TextInput value={businessOfferDraft.sessionHours} onChangeText={(v) => setBusinessOfferDraft((d) => ({...d,sessionHours:v}))} keyboardType="decimal-pad" placeholder="Hours per session (1–8)" style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Salary basis</Text>
                <View style={styles.stageButtons}>{(['MONTH','HOUR'] as const).map((unit) => <Pressable accessibilityRole="button" key={unit} onPress={() => setBusinessOfferDraft((d) => ({...d,salaryUnit:unit,salaryAmountEtb:''}))} style={[styles.stageButton,businessOfferDraft.salaryUnit === unit && styles.roleTabActive]}><Text style={styles.stageButtonText}>{unit === 'MONTH' ? 'Monthly' : 'Hourly'}</Text></Pressable>)}</View>
                <TextInput value={businessOfferDraft.salaryAmountEtb} onChangeText={(v) => setBusinessOfferDraft((d) => ({...d,salaryAmountEtb:v.replace(/[^0-9]/g,'' )}))} keyboardType="number-pad" placeholder={businessOfferDraft.salaryUnit === 'MONTH' ? 'Monthly ETB (500–20,000)' : 'Hourly ETB (50–5,000)'} style={styles.searchInput}/>
                <Text style={styles.offerMeta}>Preferred tutor gender</Text>
                <View style={styles.stageButtons}>{([{value:'ANY',label:'Any'},{value:'MALE',label:'Male'},{value:'FEMALE',label:'Female'}] as const).map((g) => <Pressable accessibilityRole="button" key={g.value} onPress={() => setBusinessOfferDraft((d) => ({...d,preferredTutorGender:g.value}))} style={[styles.stageButton,businessOfferDraft.preferredTutorGender === g.value && styles.roleTabActive]}><Text style={styles.stageButtonText}>{g.label}</Text></Pressable>)}</View>
                <TextInput value={businessOfferDraft.requirements} onChangeText={(v) => setBusinessOfferDraft((d) => ({...d,requirements:v}))} placeholder="Requirements or expectations (optional)" maxLength={200} multiline style={styles.searchInput}/>
                {businessOfferNeedsSimilarConfirmation ? <View style={styles.invitePanel}><Text style={styles.offerMeta}>A similar open offer already exists for this location, grade and subject combination. Confirm only if this is a genuinely separate opportunity.</Text><Pressable accessibilityRole="button" onPress={() => setBusinessOfferNeedsSimilarConfirmation(false)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Cancel confirmation</Text></Pressable></View> : null}
                <Pressable accessibilityRole="button" disabled={businessOfferBusy} onPress={() => void createBusinessOffer()} style={[styles.primaryButton,businessOfferBusy && styles.disabled]}>{businessOfferBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>{businessOfferNeedsSimilarConfirmation ? 'Confirm separate offer and publish' : 'Publish offer'}</Text>}</Pressable>
              </>}
            </View> : null}
            <SectionTitle title="Business actions" detail="Workspace" />
            <View style={styles.actionGrid}>
              <WorkspaceAction title="Create offer" detail="Publish a tutoring opportunity" onPress={() => void loadBusinessOfferOptions()} />
              <WorkspaceAction title="Analytics" detail="Review business performance" onPress={() => openWeb('/business/analytics')} />
              <WorkspaceAction title="Team" detail="Manage staff and permissions" onPress={() => void loadBusinessTeam()} />
              <WorkspaceAction title="Subscription" detail="Plan and billing details" onPress={() => openWeb('/business/subscription')} />
              <WorkspaceAction title="Parent requests" detail="Review family tutoring requests" onPress={() => void loadBusinessParentRequests()} />
              <WorkspaceAction title="Offer templates" detail="Reuse saved offer templates" onPress={() => openWeb('/business/template')} />
            </View>
            {businessTeamOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Team access</Text><Pressable accessibilityRole="button" onPress={() => setBusinessTeamOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><Text style={styles.offerMeta}>Add a teammate using their Telegram numeric user ID. Never share your own login.</Text><TextInput value={businessTeamTelegramId} onChangeText={setBusinessTeamTelegramId} keyboardType="number-pad" maxLength={15} placeholder="Teammate Telegram user ID" style={styles.searchInput}/><Text style={styles.offerMeta}>Permission presets</Text><View style={styles.stageButtons}>{[{label:'Viewer',permissions:['offers:view','applicants:view']},{label:'Recruiter',permissions:['offers:view','applicants:view','applicants:manage']},{label:'Manager',permissions:['offers:view','offers:create','offers:edit','applicants:view','applicants:manage','invites:manage']}].map((preset) => <Pressable accessibilityRole="button" key={preset.label} onPress={() => setBusinessTeamNewPermissions(preset.permissions)} style={[styles.stageButton,JSON.stringify(businessTeamNewPermissions) === JSON.stringify(preset.permissions) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{preset.label}</Text></Pressable>)}</View><Text style={styles.offerMeta}>New member permissions</Text><View style={styles.stageButtons}>{BUSINESS_PERMISSION_OPTIONS.map((option) => <Pressable accessibilityRole="button" key={option.key} onPress={() => setBusinessTeamNewPermissions((current) => current.includes(option.key) ? current.filter((v) => v !== option.key) : [...current,option.key])} style={[styles.stageButton,businessTeamNewPermissions.includes(option.key) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{option.label}</Text></Pressable>)}</View><Pressable accessibilityRole="button" disabled={businessTeamBusy || !/^\d{5,15}$/.test(businessTeamTelegramId) || !businessTeamNewPermissions.length} onPress={() => void saveBusinessTeamMember()} style={[styles.primaryButton,businessTeamBusy && styles.disabled]}><Text style={styles.primaryButtonText}>{businessTeamBusy ? 'Saving…' : 'Add or update teammate'}</Text></Pressable><Text style={styles.offerMeta}>{businessTeamMembers.filter((member) => !member.revokedAt).length} active · {businessTeamMembers.filter((member) => Boolean(member.revokedAt)).length} revoked</Text><TextInput value={businessTeamQuery} onChangeText={setBusinessTeamQuery} placeholder="Search name, username or Telegram ID" style={styles.searchInput}/><View style={styles.stageButtons}>{['ACTIVE','REVOKED','ALL'].map((filter) => <Pressable accessibilityRole="button" key={filter} onPress={() => setBusinessTeamFilter(filter)} style={[styles.stageButton,businessTeamFilter === filter && styles.roleTabActive]}><Text style={styles.stageButtonText}>{filter === 'ALL' ? 'All members' : filter.toLowerCase()}</Text></Pressable>)}</View>{businessTeamLoading ? <ActivityIndicator color={GREEN}/> : businessTeamMembers.filter((member) => (businessTeamFilter === 'ALL' || (businessTeamFilter === 'ACTIVE' ? !member.revokedAt : Boolean(member.revokedAt))) && (!businessTeamQuery.trim() || (member.displayName + ' ' + member.telegramUserId + ' ' + (member.username ?? '')).toLowerCase().includes(businessTeamQuery.trim().toLowerCase()))).length === 0 ? <EmptyState text="No team members match this filter."/> : businessTeamMembers.filter((member) => (businessTeamFilter === 'ALL' || (businessTeamFilter === 'ACTIVE' ? !member.revokedAt : Boolean(member.revokedAt))) && (!businessTeamQuery.trim() || (member.displayName + ' ' + member.telegramUserId + ' ' + (member.username ?? '')).toLowerCase().includes(businessTeamQuery.trim().toLowerCase()))).map((member) => { const permissions = businessTeamPermissionDrafts[member.id] ?? member.permissions; return <View key={member.id} style={styles.teamMember}><View style={styles.actionRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{member.displayName}</Text><Text style={styles.offerMeta}>Telegram ID: {member.telegramUserId}{member.username ? ' · @' + member.username : ''}</Text></View><Text style={styles.preferenceValue}>{member.revokedAt ? 'REVOKED' : 'ACTIVE'}</Text></View>{!member.revokedAt ? <><View style={styles.stageButtons}>{BUSINESS_PERMISSION_OPTIONS.map((option) => <Pressable accessibilityRole="button" key={option.key} onPress={() => setBusinessTeamPermissionDrafts((current) => ({...current,[member.id]:permissions.includes(option.key) ? permissions.filter((v) => v !== option.key) : [...permissions,option.key]}))} style={[styles.stageButton,permissions.includes(option.key) && styles.roleTabActive]}><Text style={styles.stageButtonText}>{option.label}</Text></Pressable>)}</View><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={businessTeamBusy || !permissions.length} onPress={() => void saveBusinessTeamMember(member.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Save permissions</Text></Pressable><Pressable accessibilityRole="button" disabled={businessTeamBusy} onPress={() => void revokeBusinessTeamMember(member.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Revoke access</Text></Pressable></View></> : null}</View>; })}</View> : null}
            {businessParentRequestsOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Parent requests</Text><Pressable accessibilityRole="button" onPress={() => setBusinessParentRequestsOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><View style={styles.stageButtons}>{['ALL','ACCEPTED','PAID','PLACED'].map((status) => <Pressable key={status} accessibilityRole="button" accessibilityState={{ selected: businessParentStatusFilter === status }} onPress={() => setBusinessParentStatusFilter(status)} style={[styles.stageButton,businessParentStatusFilter === status && styles.roleTabActive]}><Text style={styles.stageButtonText}>{status === 'ALL' ? 'All' : status}</Text></Pressable>)}</View>{businessParentRequestsLoading ? <ActivityIndicator color={GREEN}/> : businessParentRequests.filter((item) => businessParentStatusFilter === 'ALL' || item.status === businessParentStatusFilter).length === 0 ? <EmptyState text="No parent assignments match this filter."/> : businessParentRequests.filter((item) => businessParentStatusFilter === 'ALL' || item.status === businessParentStatusFilter).map((item) => { const activeIds = new Set(item.shares.filter((share) => !share.revokedAt && Date.parse(share.expiresAt) > Date.now()).map((share) => share.subscriberId)); return <View key={item.assignmentId} style={styles.parentAssignment}><Text style={styles.offerTitle}>{item.gradeLevel} · {item.subCity}</Text><Text style={styles.offerMeta}>{item.status.toLowerCase()} · {item.sessionsPerWeek} sessions/week · {item.budgetEtb == null ? 'Budget not set' : Number(item.budgetEtb).toLocaleString() + ' ETB'}</Text>{item.locationDetail ? <Text style={styles.offerMeta}>{item.locationDetail}</Text> : null}{item.weakSubjects ? <Text style={styles.offerMeta}>Subjects: {item.weakSubjects}</Text> : null}<Text style={styles.offerMeta}>Matching active tutors</Text>{item.tutors.filter((tutor) => !activeIds.has(tutor.id)).slice(0,5).map((tutor) => <View key={tutor.id} style={styles.actionRow}><View style={{flex:1}}><Text style={styles.offerMeta}>{tutor.name} · {tutor.matchSummary}</Text></View>{businessParentRequestsCanManage && item.status !== 'PLACED' ? <Pressable accessibilityRole="button" disabled={Boolean(businessParentBusy)} onPress={() => void createBusinessTutorShare(item.assignmentId,tutor.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{businessParentBusy === item.assignmentId + ':' + tutor.id ? 'Sharing…' : 'Share tutor'}</Text></Pressable> : null}</View>)}{item.shares.length ? <View style={styles.shareList}><Text style={styles.offerMeta}>Tutor introductions</Text>{item.shares.map((share) => <View key={share.id} style={styles.actionRow}><View style={{flex:1}}><Text style={styles.offerMeta}>{share.tutorName} · {share.revokedAt ? 'revoked' : Date.parse(share.expiresAt) <= Date.now() ? 'expired' : share.responseStatus.toLowerCase().replaceAll('_',' ')}</Text>{share.responseNote ? <Text style={styles.offerMeta}>Parent: {share.responseNote}</Text> : null}</View>{businessParentRequestsCanManage && !share.revokedAt && Date.parse(share.expiresAt) > Date.now() ? <Pressable accessibilityRole="button" disabled={Boolean(businessParentBusy)} onPress={() => void revokeBusinessTutorShare(item.assignmentId,share.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{businessParentBusy === share.id ? 'Revoking…' : 'Revoke'}</Text></Pressable> : null}</View>)}</View> : null}</View>; })}</View> : null}
            {activeBusinessOfferId ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Applicant review</Text><View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => void loadBusinessInvites(activeBusinessOfferId)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Invitations</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { setActiveBusinessOfferId(''); setBusinessApplicants([]); setInvitesOpened(false); setCreatedInviteUrl(''); }}><Text style={styles.retryButtonText}>Close</Text></Pressable></View></View>{invitesOpened ? <View style={styles.invitePanel}><View style={styles.actionRow}><Text style={styles.offerTitle}>External tutor invitations</Text><Pressable accessibilityRole="button" onPress={() => setInvitesOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><Text style={styles.offerMeta}>Links expire after 14 days. Revoke unused links whenever needed.</Text><Pressable accessibilityRole="button" disabled={inviteBusy} onPress={() => void createBusinessInvite()} style={[styles.primarySmall,inviteBusy && styles.disabled]}><Text style={styles.primarySmallText}>{inviteBusy ? 'Working…' : 'Create invitation link'}</Text></Pressable>{createdInviteUrl ? <View style={styles.inviteLink}><Text selectable style={styles.offerMeta}>{createdInviteUrl}</Text><Pressable accessibilityRole="button" onPress={() => void Share.share({message:createdInviteUrl})} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Share link</Text></Pressable></View> : null}{invitesLoading ? <ActivityIndicator color={GREEN}/> : businessInvites.map((invite) => <View key={invite.id} style={styles.inviteRow}><View style={{flex:1}}><Text style={styles.offerMeta}>Created {new Date(invite.createdAt).toLocaleDateString()}</Text><Text style={styles.offerMeta}>Expires {new Date(invite.expiresAt).toLocaleDateString()}</Text><Text style={styles.offerMeta}>{invite.revokedAt ? 'Revoked' : invite.usedAt ? 'Used' : Date.parse(invite.expiresAt) < Date.now() ? 'Expired' : 'Active'}</Text></View>{!invite.revokedAt && !invite.usedAt && Date.parse(invite.expiresAt) >= Date.now() ? <Pressable accessibilityRole="button" disabled={inviteBusy} onPress={() => void revokeBusinessInvite(invite.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Revoke</Text></Pressable> : null}</View>)}</View> : null}<View style={styles.applicantRow}><Text style={styles.offerMeta}>{businessApplicants.length} applicants · {businessApplicants.filter((a) => a.stage === 'SHORTLISTED').length} shortlisted · {businessApplicants.filter((a) => a.stage === 'ACCEPTED').length} accepted</Text><TextInput value={businessApplicantQuery} onChangeText={setBusinessApplicantQuery} placeholder="Search name, area, grades, subjects or phone" style={styles.searchInput}/><View style={styles.stageButtons}>{([{value:'ALL',label:'All sources'},{value:'REGISTERED',label:'Registered'},{value:'EXTERNAL',label:'External'}] as const).map((source) => <Pressable accessibilityRole="button" key={source.value} onPress={() => setBusinessApplicantSource(source.value)} style={[styles.stageButton,businessApplicantSource === source.value && styles.roleTabActive]}><Text style={styles.stageButtonText}>{source.label}</Text></Pressable>)}</View><View style={styles.stageButtons}>{['ALL','NEW','REVIEWING','SHORTLISTED','ACCEPTED','REJECTED'].map((stage) => <Pressable accessibilityRole="button" key={stage} onPress={() => setBusinessApplicantStage(stage)} style={[styles.stageButton,businessApplicantStage === stage && styles.roleTabActive]}><Text style={styles.stageButtonText}>{stage === 'ALL' ? 'All' : stage.replaceAll('_',' ')}</Text></Pressable>)}</View><View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => {setBusinessApplicantQuery('');setBusinessApplicantStage('ALL');setBusinessApplicantSource('ALL');}} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Clear filters</Text></Pressable><Pressable accessibilityRole="button" onPress={() => openWeb('/api/business/offers/' + encodeURIComponent(activeBusinessOfferId) + '/applicants.csv')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Export CSV</Text></Pressable></View></View>{applicantsLoading ? <ActivityIndicator color={GREEN}/> : businessApplicants.filter((applicant) => (businessApplicantStage === 'ALL' || applicant.stage === businessApplicantStage) && (businessApplicantSource === 'ALL' || (applicant.source ?? 'REGISTERED') === businessApplicantSource) && (!businessApplicantQuery.trim() || ([applicant.name, applicant.subCity || '', ...(applicant.grades || []), ...(applicant.subjects || []), applicant.gender || '', applicant.phone || ''].join(' ')).toLowerCase().includes(businessApplicantQuery.trim().toLowerCase()))).length === 0 ? <EmptyState text="No applicants match these filters."/> : businessApplicants.filter((applicant) => (businessApplicantStage === 'ALL' || applicant.stage === businessApplicantStage) && (businessApplicantSource === 'ALL' || (applicant.source ?? 'REGISTERED') === businessApplicantSource) && (!businessApplicantQuery.trim() || ([applicant.name, applicant.subCity || '', ...(applicant.grades || []), ...(applicant.subjects || []), applicant.gender || '', applicant.phone || ''].join(' ')).toLowerCase().includes(businessApplicantQuery.trim().toLowerCase()))).map((applicant) => <View key={applicant.id} style={styles.applicantRow}><Text style={styles.offerTitle}>{applicant.name}</Text><Text style={styles.offerMeta}>{applicant.source === 'EXTERNAL' ? 'External applicant' : 'Branch Tutor tutor'} · {applicant.subCity || 'Location not set'} · {applicant.stage.toLowerCase().replaceAll('_',' ')}</Text>{applicant.phone ? <Text selectable style={styles.offerMeta}>Phone: {applicant.phone}</Text> : null}{applicant.experience ? <Text style={styles.offerMeta}>Experience: {applicant.experience}</Text> : null}{applicant.message ? <Text style={styles.offerMeta}>Message: {applicant.message}</Text> : null}{applicant.grades?.length ? <Text style={styles.offerMeta}>Grades: {applicant.grades.join(', ')}</Text> : null}{applicant.subjects?.length ? <Text style={styles.offerMeta}>Subjects: {applicant.subjects.join(', ')}</Text> : null}{applicant.gender ? <Text style={styles.offerMeta}>Gender: {applicant.gender.toLowerCase()}</Text> : null}<View style={styles.stageButtons}>{(['REVIEWING','SHORTLISTED','ACCEPTED','REJECTED'] as const).map((stage) => <Pressable accessibilityRole="button" key={stage} disabled={applicantBusy === applicant.id || applicant.stage === stage} onPress={() => void updateBusinessApplicant(applicant.id, stage, applicant.source)} style={[styles.stageButton,(applicant.stage === stage || applicantBusy === applicant.id) && styles.disabled]}><Text style={styles.stageButtonText}>{stage === 'REVIEWING' ? 'Review' : stage === 'SHORTLISTED' ? 'Shortlist' : stage === 'ACCEPTED' ? 'Accept' : 'Reject'}</Text></Pressable>)}</View><TextInput value={ownerNoteDrafts[applicant.id] ?? applicant.ownerNote ?? ''} onChangeText={(value) => setOwnerNoteDrafts((current) => ({...current,[applicant.id]:value}))} maxLength={500} multiline placeholder="Private note for this applicant" style={styles.searchInput}/><Pressable accessibilityRole="button" disabled={applicantBusy === applicant.id} onPress={() => void saveBusinessOwnerNote(applicant.id, applicant.source)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{applicantBusy === applicant.id ? 'Saving…' : 'Save note'}</Text></Pressable>{applicant.source !== 'EXTERNAL' && applicant.stage === 'ACCEPTED' ? <View style={styles.placementActions}>{applicant.ownerConfirmedAt ? <Text style={styles.offerMeta}>{applicant.tutorConfirmedAt ? 'Placement confirmed by both sides' : 'You confirmed · waiting for tutor'}</Text> : <Pressable accessibilityRole="button" disabled={applicantBusy === applicant.id} onPress={() => void businessPlacementAction(applicant.id,'confirm')} style={styles.primarySmall}><Text style={styles.primarySmallText}>Confirm placement</Text></Pressable>}{applicant.ownerConfirmedAt && !applicant.tutorConfirmedAt ? <Pressable accessibilityRole="button" disabled={applicantBusy === applicant.id} onPress={() => void businessPlacementAction(applicant.id,'remind')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Remind tutor</Text></Pressable> : null}</View> : null}</View>)}</View> : null}
            <SectionTitle title="Your offers" detail={`${business.offers.length} recent`} />
            <TextInput value={businessOfferQuery} onChangeText={setBusinessOfferQuery} placeholder="Search offers by title or area" style={styles.searchInput}/>
            <View style={styles.stageButtons}>{['ALL','OPEN','CLOSED','PAUSED'].map((status) => <Pressable key={status} accessibilityRole="button" accessibilityState={{ selected: businessOfferStatus === status }} onPress={() => setBusinessOfferStatus(status)} style={[styles.stageButton,businessOfferStatus === status && styles.roleTabActive]}><Text style={styles.stageButtonText}>{status === 'ALL' ? 'All statuses' : status}</Text></Pressable>)}</View>
            <Text style={styles.offerMeta}>{business.offers.filter((offer) => (businessOfferStatus === 'ALL' || offer.status === businessOfferStatus) && (!businessOfferQuery.trim() || (offer.title + ' ' + offer.subCity).toLowerCase().includes(businessOfferQuery.trim().toLowerCase()))).length} matching offers · {business.offers.filter((offer) => offer.status === 'OPEN').length} open</Text>
            {business.offers.length === 0 ? <EmptyState text="No offers have been created yet. Create your first offer to start receiving tutor applications." /> : business.offers.filter((offer) => (businessOfferStatus === 'ALL' || offer.status === businessOfferStatus) && (!businessOfferQuery.trim() || (offer.title + ' ' + offer.subCity).toLowerCase().includes(businessOfferQuery.trim().toLowerCase()))).length === 0 ? <EmptyState text="No offers match these filters."/> : business.offers.filter((offer) => (businessOfferStatus === 'ALL' || offer.status === businessOfferStatus) && (!businessOfferQuery.trim() || (offer.title + ' ' + offer.subCity).toLowerCase().includes(businessOfferQuery.trim().toLowerCase()))).map((offer) => (
              <View key={offer.id} style={styles.card}>
                <Text style={styles.offerTitle}>{offer.title}</Text>
                <Text style={styles.offerAgency}>{offer.subCity} · {offer.status.toLowerCase()}</Text>
                <Text style={styles.offerMeta}>{offer.applicants} applicants</Text>
                <View style={styles.actionRow}>
                  <Pressable accessibilityRole="button" onPress={() => void loadBusinessApplicants(offer.id)} style={styles.primarySmall}><Text style={styles.primarySmallText}>Review applicants</Text></Pressable>
                  {business.organization.permissions.includes('offers:edit') ? <>
                    <Pressable accessibilityRole="button" disabled={businessOfferStatusBusy === offer.id} onPress={() => void changeBusinessOfferStatus(offer.id, offer.status === 'OPEN' ? 'CLOSED' : 'OPEN')} style={[styles.secondarySmall, businessOfferStatusBusy === offer.id && styles.disabled]}><Text style={styles.secondarySmallText}>{businessOfferStatusBusy === offer.id ? 'Updating…' : offer.status === 'OPEN' ? 'Close offer' : 'Reopen offer'}</Text></Pressable>
                    <Pressable accessibilityRole="button" onPress={() => void loadBusinessOfferEdit(offer.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Edit offer</Text></Pressable>
                  </> : null}
                </View>
              </View>
            ))}
            <Text style={styles.helperText}>Sensitive offer changes, applicant decisions, invitations and team permissions open the authenticated Branch Tutor workspace.</Text>
            <BusinessTools api={api} />
            <DeleteAccountCard
              title="Delete business"
              detail="Only the owner can delete, and only before the business has any offers, placements or subscriptions. Otherwise, request closure from the bot."
              onDelete={() => deleteAccount('/api/mobile/account/business')}
            />
          </>
        ) : null}

        {activeRole === 'parent' && parent ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>PARENT WORKSPACE</Text>
              <Text style={styles.heroTitle}>Your tutoring requests.</Text>
              <Text style={styles.heroSub}>Keep track of the support your family needs.</Text>
            </View>
            <View style={styles.statsGrid}>
              <Stat label="Requests" value={parent.stats.total} />
              <Stat label="Open" value={parent.stats.open} />
              <Stat label="Closed" value={parent.stats.closed} />
            </View>
            <SectionTitle title="Family actions" detail="Workspace" />
            <View style={styles.actionGrid}>
              <WorkspaceAction title="New request" detail="Find tutoring support" onPress={() => setParentRequestFormOpened(true)} />
              <WorkspaceAction title="Children" detail="Manage family profiles" onPress={() => { setChildrenOpened(true); void loadParentChildren(); }} />
              <WorkspaceAction title="Notifications" detail="Read agency and tutor updates" onPress={() => { setNotificationsOpened(true); void loadParentNotifications(); }} />
              <WorkspaceAction title="Settings" detail="Contact details and help" onPress={() => { setSettingsOpened(true); void loadParentSettings(); }} />
            </View>
            {parentRequestFormOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Create tutoring request</Text><Pressable accessibilityRole="button" onPress={() => setParentRequestFormOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><Text style={styles.offerMeta}>Enter one or more grades separated by commas. Each grade becomes its own request.</Text><TextInput value={parentRequestDraft.childName} onChangeText={(v) => setParentRequestDraft((x) => ({...x,childName:v}))} placeholder="Child name or nickname" style={styles.searchInput}/><TextInput value={parentRequestDraft.grades} onChangeText={(v) => setParentRequestDraft((x) => ({...x,grades:v}))} placeholder="Grades, e.g. Grade 7, Grade 8" style={styles.searchInput}/><TextInput value={parentRequestDraft.subCity} onChangeText={(v) => setParentRequestDraft((x) => ({...x,subCity:v}))} placeholder="Sub-city (e.g. Bole)" style={styles.searchInput}/><TextInput value={parentRequestDraft.locationDetail} onChangeText={(v) => setParentRequestDraft((x) => ({...x,locationDetail:v}))} placeholder="Nearby landmark (optional)" style={styles.searchInput}/><TextInput value={parentRequestDraft.weakSubjects} onChangeText={(v) => setParentRequestDraft((x) => ({...x,weakSubjects:v}))} placeholder="Subjects needing support" style={styles.searchInput}/><View style={styles.actionRow}><TextInput keyboardType="number-pad" value={parentRequestDraft.sessionsPerWeek} onChangeText={(v) => setParentRequestDraft((x) => ({...x,sessionsPerWeek:v}))} placeholder="Sessions/week: 2–5" style={[styles.searchInput,{flex:1}]}/><TextInput keyboardType="number-pad" value={parentRequestDraft.budgetEtb} onChangeText={(v) => setParentRequestDraft((x) => ({...x,budgetEtb:v}))} placeholder="Budget ETB" style={[styles.searchInput,{flex:1}]}/></View><TextInput value={parentRequestDraft.preferredTutorGender} onChangeText={(v) => setParentRequestDraft((x) => ({...x,preferredTutorGender:v.toUpperCase()}))} placeholder="Tutor gender: ANY, MALE, FEMALE" style={styles.searchInput}/><TextInput value={parentRequestDraft.notes} onChangeText={(v) => setParentRequestDraft((x) => ({...x,notes:v}))} placeholder="Additional notes (optional)" style={styles.searchInput}/><Pressable accessibilityRole="button" disabled={parentRequestBusy || !parentRequestDraft.subCity.trim() || !parentRequestDraft.grades.trim()} onPress={() => void createParentRequest()} style={[styles.primaryButton,parentRequestBusy && styles.disabled]}>{parentRequestBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>Submit request</Text>}</Pressable></View> : null}
            {settingsOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Parent settings</Text><Pressable accessibilityRole="button" onPress={() => setSettingsOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View>{settingsBusy && !parentSettings ? <ActivityIndicator color={GREEN}/> : parentSettings ? <><TextInput value={parentSettings.profile.contactName ?? ''} onChangeText={(value) => setParentSettings((current) => current ? {...current,profile:{...current.profile,contactName:value}} : current)} placeholder="Your name (optional)" style={styles.searchInput}/><TextInput value={parentSettings.profile.contactHandle ?? ''} onChangeText={(value) => setParentSettings((current) => current ? {...current,profile:{...current.profile,contactHandle:value}} : current)} placeholder="Phone number or Telegram username" style={styles.searchInput}/>{['REQUEST_UPDATES','TUTOR_INTRODUCTIONS','PLACEMENT_UPDATES'].map((key) => <Pressable accessibilityRole="button" key={key} onPress={() => setParentSettings((current) => current ? {...current,preferences:{...current.preferences,[key]:!current.preferences[key]}} : current)} style={styles.preferenceRow}><Text style={styles.offerMeta}>{key.replaceAll('_',' ').toLowerCase()}</Text><Text style={styles.preferenceValue}>{parentSettings.preferences[key] ? 'ON' : 'OFF'}</Text></Pressable>)}<Pressable accessibilityRole="button" disabled={settingsBusy || (parentSettings.profile.contactHandle ?? '').trim().length < 3} onPress={() => void saveParentSettings()} style={[styles.primaryButton,settingsBusy && styles.disabled]}>{settingsBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>Save settings</Text>}</Pressable></> : null}</View> : null}
            {notificationsOpened ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Notifications</Text><Pressable accessibilityRole="button" onPress={() => setNotificationsOpened(false)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View><Text style={styles.offerMeta}>{parentNotifications.filter((item) => !item.readAt).length} unread · {parentNotifications.length} loaded</Text><TextInput value={parentNotificationQuery} onChangeText={setParentNotificationQuery} placeholder="Search updates" style={styles.searchInput}/><View style={styles.stageButtons}>{['ALL',...new Set(parentNotifications.map((item) => item.category))].map((category) => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: parentNotificationCategory === category }} onPress={() => setParentNotificationCategory(category)} style={[styles.stageButton,parentNotificationCategory === category && styles.roleTabActive]}><Text style={styles.stageButtonText}>{category === 'ALL' ? 'All types' : category.replaceAll('_',' ')}</Text></Pressable>)}</View><Pressable accessibilityRole="button" onPress={() => setParentNotificationUnreadOnly((value) => !value)} style={[styles.stageButton,parentNotificationUnreadOnly && styles.roleTabActive]}><Text style={styles.stageButtonText}>{parentNotificationUnreadOnly ? 'Showing unread only' : 'Show unread only'}</Text></Pressable>{notificationsLoading ? <ActivityIndicator color={GREEN}/> : parentNotifications.filter((item) => (parentNotificationCategory === 'ALL' || item.category === parentNotificationCategory) && (!parentNotificationUnreadOnly || !item.readAt) && (!parentNotificationQuery.trim() || (item.title + ' ' + item.message).toLowerCase().includes(parentNotificationQuery.trim().toLowerCase()))).length === 0 ? <EmptyState text="No updates match these filters."/> : parentNotifications.filter((item) => (parentNotificationCategory === 'ALL' || item.category === parentNotificationCategory) && (!parentNotificationUnreadOnly || !item.readAt) && (!parentNotificationQuery.trim() || (item.title + ' ' + item.message).toLowerCase().includes(parentNotificationQuery.trim().toLowerCase()))).map((item) => <View key={item.id} style={styles.applicantRow}><Text style={styles.offerTitle}>{item.title}</Text><Text style={styles.offerMeta}>{item.message}</Text><View style={styles.actionRow}><Text style={styles.offerMeta}>{item.category.replaceAll('_',' ')} · {new Date(item.createdAt).toLocaleDateString()}</Text>{!item.readAt ? <Pressable accessibilityRole="button" onPress={() => void markParentNotificationRead(item.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Mark read</Text></Pressable> : <Text style={styles.offerMeta}>Read</Text>}</View><Pressable accessibilityRole="button" onPress={() => { if (!item.readAt) void markParentNotificationRead(item.id); void openWeb(item.href); }} style={styles.primarySmall}><Text style={styles.primarySmallText}>Open update</Text></Pressable></View>)}{parentNotificationsCursor ? <Pressable accessibilityRole="button" disabled={parentNotificationsMoreLoading || notificationsLoading} onPress={() => void loadMoreParentNotifications()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{parentNotificationsMoreLoading ? 'Loading older updates…' : 'Load older updates'}</Text></Pressable> : null}{parentNotifications.some((item) => !item.readAt) ? <Pressable accessibilityRole="button" onPress={() => void markParentNotificationRead()} style={styles.primarySmall}><Text style={styles.primarySmallText}>Mark all as read</Text></Pressable> : null}</View> : null}
            {activeParentRequest ? <View style={styles.card}><View style={styles.actionRow}><Text style={styles.sectionTitle}>Request details</Text><View style={styles.actionRow}>{['OPEN','CLOSED'].includes(activeParentRequest.request.status) ? <Pressable accessibilityRole="button" disabled={applicantBusy === activeParentRequest.request.id} onPress={() => void updateParentRequestStatus(activeParentRequest.request.id, activeParentRequest.request.status === 'OPEN' ? 'CLOSED' : 'OPEN')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{activeParentRequest.request.status === 'OPEN' ? 'Close request' : 'Reopen request'}</Text></Pressable> : null}<Pressable accessibilityRole="button" onPress={() => setActiveParentRequest(null)}><Text style={styles.retryButtonText}>Close</Text></Pressable></View></View>{requestDetailBusy ? <ActivityIndicator color={GREEN}/> : <><TextInput editable={activeParentRequest.request.editable} value={activeParentRequest.request.childName ?? ''} onChangeText={(v) => setActiveParentRequest((x) => x ? {...x,request:{...x.request,childName:v}} : x)} placeholder="Child name" style={styles.searchInput}/><Text style={styles.offerMeta}>Grade level</Text><View style={styles.stageButtons}>{activeParentRequest.options.grades.map((grade) => <Pressable accessibilityRole="button" key={grade} disabled={!activeParentRequest.request.editable} onPress={() => setActiveParentRequest((x) => x ? {...x,request:{...x.request,gradeLevel:grade}} : x)} style={[styles.stageButton,activeParentRequest.request.gradeLevel === grade && styles.roleTabActive]}><Text style={styles.stageButtonText}>{grade}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Sub-city</Text><View style={styles.stageButtons}>{activeParentRequest.options.subCities.map((area) => <Pressable accessibilityRole="button" key={area} disabled={!activeParentRequest.request.editable} onPress={() => setActiveParentRequest((x) => x ? {...x,request:{...x.request,subCity:area}} : x)} style={[styles.stageButton,activeParentRequest.request.subCity === area && styles.roleTabActive]}><Text style={styles.stageButtonText}>{area}</Text></Pressable>)}</View><TextInput editable={activeParentRequest.request.editable} value={activeParentRequest.request.locationDetail ?? ''} onChangeText={(v) => setActiveParentRequest((x) => x ? {...x,request:{...x.request,locationDetail:v}} : x)} placeholder="Specific location" style={styles.searchInput}/><TextInput editable={activeParentRequest.request.editable} value={activeParentRequest.request.weakSubjects ?? ''} onChangeText={(v) => setActiveParentRequest((x) => x ? {...x,request:{...x.request,weakSubjects:v}} : x)} placeholder="Subjects needing support" style={styles.searchInput}/><Text style={styles.offerMeta}>Sessions per week</Text><View style={styles.stageButtons}>{activeParentRequest.options.sessionsPerWeek.map((count) => <Pressable accessibilityRole="button" key={count} disabled={!activeParentRequest.request.editable} onPress={() => setActiveParentRequest((x) => x ? {...x,request:{...x.request,sessionsPerWeek:count}} : x)} style={[styles.stageButton,activeParentRequest.request.sessionsPerWeek === count && styles.roleTabActive]}><Text style={styles.stageButtonText}>{count}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Monthly budget (ETB)</Text><View style={styles.stageButtons}>{[null,500,1000,1500,2500,5000,10000,20000].filter((amount) => amount === null || (amount >= activeParentRequest.options.budgetMin && amount <= activeParentRequest.options.budgetMax)).map((amount) => <Pressable accessibilityRole="button" key={amount ?? 'unset'} disabled={!activeParentRequest.request.editable} onPress={() => setActiveParentRequest((x) => x ? {...x,request:{...x.request,budgetEtb:amount}} : x)} style={[styles.stageButton,activeParentRequest.request.budgetEtb === amount && styles.roleTabActive]}><Text style={styles.stageButtonText}>{amount === null ? 'No budget' : amount.toLocaleString()}</Text></Pressable>)}</View><Text style={styles.offerMeta}>Preferred tutor gender</Text><View style={styles.stageButtons}>{[{value:'ANY',label:'No preference'},{value:'MALE',label:'Male'},{value:'FEMALE',label:'Female'}].map((choice) => <Pressable accessibilityRole="button" key={choice.value} disabled={!activeParentRequest.request.editable} onPress={() => setActiveParentRequest((x) => x ? {...x,request:{...x.request,preferredTutorGender:choice.value}} : x)} style={[styles.stageButton,(activeParentRequest.request.preferredTutorGender ?? 'ANY') === choice.value && styles.roleTabActive]}><Text style={styles.stageButtonText}>{choice.label}</Text></Pressable>)}</View><TextInput editable={activeParentRequest.request.editable} value={activeParentRequest.request.notes ?? ''} onChangeText={(v) => setActiveParentRequest((x) => x ? {...x,request:{...x.request,notes:v}} : x)} placeholder="Additional notes" style={styles.searchInput}/>{activeParentRequest.request.editable ? <Pressable accessibilityRole="button" disabled={requestDetailBusy} onPress={() => void saveParentRequestDetail()} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Save request</Text></Pressable> : <Text style={styles.offerMeta}>This request is locked because processing has started.</Text>}{activeParentRequest.assignments.map((a) => <View key={a.id} style={styles.applicantRow}><View style={styles.actionRow}><Text style={styles.offerTitle}>{a.agencyName}</Text><Text style={styles.preferenceValue}>{a.status.replaceAll('_',' ')}</Text></View><Text style={styles.offerMeta}>Received {new Date(a.sentAt).toLocaleString()}{a.acceptedAt ? ' · Accepted ' + new Date(a.acceptedAt).toLocaleString() : ''}{a.paidAt ? ' · Paid ' + new Date(a.paidAt).toLocaleString() : ''}{a.placedAt ? ' · Placed ' + new Date(a.placedAt).toLocaleString() : ''}</Text>{a.status === 'PLACED' ? <><Text style={styles.offerMeta}>Placement feedback</Text><Text style={styles.offerMeta}>{a.rating ? 'Existing rating: ' + a.rating + '/5' : 'Share your placement experience.'}</Text><View style={styles.stageButtons}>{[1,2,3,4,5].map((n) => <Pressable accessibilityRole="button" key={n} onPress={() => setFeedbackRating(n)} style={[styles.stageButton,feedbackRating === n && styles.roleTabActive]}><Text style={styles.stageButtonText}>{n}</Text></Pressable>)}</View><View style={styles.stageButtons}>{(['TUTOR_QUALITY','AGENCY_COMMUNICATION','SCHEDULING','OTHER'] as const).map((category) => <Pressable accessibilityRole="button" key={category} onPress={() => setFeedbackCategory(category)} style={[styles.stageButton,feedbackCategory === category && styles.roleTabActive]}><Text style={styles.stageButtonText}>{category.replaceAll('_',' ')}</Text></Pressable>)}</View><TextInput value={feedbackComment} onChangeText={setFeedbackComment} maxLength={1000} placeholder="Comment (optional)" style={styles.searchInput}/><Pressable accessibilityRole="button" disabled={requestDetailBusy} onPress={() => void submitParentFeedback(activeParentRequest.request.id,a.id)} style={styles.primarySmall}><Text style={styles.primarySmallText}>Save feedback</Text></Pressable></> : null}</View>) }{activeParentRequest.tutorShares.length ? <View style={styles.applicantRow}><Text style={styles.offerTitle}>Tutor introductions</Text>{activeParentRequest.tutorShares.map((share) => <View key={share.id} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerMeta}>{share.tutorName} · {share.revokedAt ? 'Revoked' : Date.parse(share.expiresAt) <= Date.now() ? 'Expired' : share.responseStatus.replaceAll('_',' ').toLowerCase()}</Text>{share.responseNote ? <Text style={styles.offerMeta}>{share.responseNote}</Text> : null}<Text style={styles.offerMeta}>Shared {new Date(share.createdAt).toLocaleDateString()}{share.respondedAt ? ' · Responded ' + new Date(share.respondedAt).toLocaleDateString() : ''}</Text></View></View>)}</View> : null}</>}</View> : null}
            {childrenOpened ? <View style={styles.card}><SectionTitle title="Children" detail={`${parentChildren.length} profiles`} /><TextInput value={childQuery} onChangeText={setChildQuery} placeholder="Search child profiles" style={styles.searchInput}/>{childrenLoading ? <ActivityIndicator color={GREEN}/> : parentChildren.filter((child) => child.name.toLowerCase().includes(childQuery.trim().toLowerCase())).length === 0 ? <Text style={styles.offerMeta}>{parentChildren.length ? 'No child profiles match your search.' : 'No child profiles yet. Add one below.'}</Text> : parentChildren.filter((child) => child.name.toLowerCase().includes(childQuery.trim().toLowerCase())).map((child) => <View key={child.id} style={styles.childRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{child.name}</Text><Text style={styles.offerMeta}>{child.requestCount} requests</Text></View><Pressable accessibilityRole="button" disabled={childrenBusy} onPress={() => { setEditingChildId(child.id); setChildName(child.name); }} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Rename</Text></Pressable><Pressable accessibilityRole="button" disabled={childrenBusy || child.requestCount > 0} onPress={() => void deleteParentChild(child.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Delete</Text></Pressable></View>)}<TextInput value={childName} onChangeText={setChildName} placeholder="Child name or nickname" maxLength={60} style={styles.searchInput}/><Pressable accessibilityRole="button" disabled={childrenBusy || !childName.trim()} onPress={() => void saveParentChild(childName, editingChildId || undefined)} style={[styles.primaryButton,(childrenBusy || !childName.trim()) && styles.disabled]}>{childrenBusy ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryButtonText}>{editingChildId ? 'Save child changes' : 'Add child profile'}</Text>}</Pressable></View> : null}
            <SectionTitle title="Recent requests" detail={`${parent.requests.length} total`} />
            {parent.requests.length === 0 ? <EmptyState text="You have not created a tutoring request yet. Start with a new request or add a child profile." /> : parent.requests.map((request) => (
              <View key={request.id} style={styles.card}>
                <Text style={styles.offerTitle}>{request.childName ? `${request.childName} · ` : ''}{request.gradeLevel}</Text>
                <Text style={styles.offerAgency}>{request.subCity} · {request.status.toLowerCase()}</Text>
                <Text style={styles.offerMeta}>{request.sessionsPerWeek} sessions per week · {request.budgetEtb == null ? 'Budget not set' : `${Number(request.budgetEtb).toLocaleString()} ETB`}</Text>
                <View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => void loadParentRequestDetail(request.id)} style={styles.primarySmall}><Text style={styles.primarySmallText}>Open request</Text></Pressable><Pressable accessibilityRole="button" disabled={applicantBusy === request.id || !['OPEN','CLOSED'].includes(request.status)} onPress={() => void updateParentRequestStatus(request.id, request.status === 'OPEN' ? 'CLOSED' : 'OPEN')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{applicantBusy === request.id ? 'Saving…' : request.status === 'OPEN' ? 'Close request' : request.status === 'CLOSED' ? 'Reopen' : 'Locked'}</Text></Pressable><Pressable accessibilityRole="button" disabled={applicantBusy === request.id} onPress={() => void duplicateParentRequest(request.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Duplicate</Text></Pressable></View>
              </View>
            ))}
            <DeleteAccountCard
              title="Delete parent account"
              detail="Removes your profile and open requests. Requests already linked to a placement keep only anonymous details."
              onDelete={() => deleteAccount('/api/mobile/account/parent')}
            />
            <Text style={styles.helperText}>Request creation, child-profile editing, tutor introductions, progress history and feedback use the authenticated parent workspace.</Text>
          </>
        ) : null}

        {activeRole === 'admin' && dashboard.admin ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>ADMIN WORKSPACE</Text>
              <Text style={styles.heroTitle}>Platform operations.</Text>
              <Text style={styles.heroSub}>Monitor the service and open the correct moderation workspace.</Text>
            </View>
            {adminOverviewLoading && !adminOverview ? <ActivityIndicator color={GREEN}/> : null}
            {adminOverview ? <>
              <SectionTitle title="Platform at a glance" detail="Live operational counts" />
              <View style={styles.statsGrid}>
                <Stat label="Tutors" value={adminOverview.metrics.tutors}/>
                <Stat label="Active tutors" value={adminOverview.metrics.tutorsActive}/>
                <Stat label="Pending agencies" value={adminOverview.metrics.businessesPending}/>
              </View>
              <View style={styles.statsGrid}>
                <Stat label="Active agencies" value={adminOverview.metrics.businessesActive}/>
                <Stat label="Open offers" value={adminOverview.metrics.offersOpen}/>
                <Stat label="Pending applications" value={adminOverview.metrics.applicationsPending}/>
              </View>
              <View style={styles.statsGrid}>
                <Stat label="Requests this week" value={adminOverview.metrics.requestsThisWeek}/>
                <Stat label="Queued alerts" value={adminOverview.notifications.queued}/>
                <Stat label="Stale alerts" value={adminOverview.notifications.staleQueued}/>
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Notification health" detail="Today" />
                <Text style={styles.offerMeta}>{adminOverview.notifications.sentToday} sent · {adminOverview.notifications.answeredToday} answered · {adminOverview.notifications.queued} queued</Text>
                {adminOverview.notifications.staleQueued > 0 ? <Text style={styles.offerMeta}>{adminOverview.notifications.staleQueued} notifications have been queued for over 15 minutes.</Text> : <Text style={styles.offerMeta}>No stale queued notifications.</Text>}
                <Pressable accessibilityRole="button" onPress={() => openWeb('/admin/outbox')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Open delivery outbox</Text></Pressable>
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Pending agency approvals" detail={String(adminOverview.pendingBusinesses.length) + ' shown'} />
                {adminOverview.pendingBusinesses.length ? adminOverview.pendingBusinesses.map((business) => <View key={business.id} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{business.name}</Text><Text style={styles.offerMeta}>{business.telegramUsername ? '@' + business.telegramUsername : 'No Telegram username'} · {new Date(business.createdAt).toLocaleDateString()}</Text></View></View>) : <EmptyState text="No agencies are waiting for approval."/>}
                <Pressable accessibilityRole="button" onPress={() => openWeb('/admin')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Review approvals</Text></Pressable>
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Tutor account controls" detail={String(adminOverview.tutorAccounts.filter((tutor) => (adminTutorStatusFilter === 'ALL' || tutor.status === adminTutorStatusFilter) && (!adminTutorQuery.trim() || (tutor.name + ' ' + (tutor.username ?? '') + ' ' + (tutor.subCity ?? '')).toLowerCase().includes(adminTutorQuery.trim().toLowerCase()))).length) + ' matching · ' + adminOverview.tutorAccounts.length + ' loaded'} />
                <Text style={styles.offerMeta}>Pause or reactivate tutor accounts. Paused accounts can be reactivated; stopped accounts are excluded. Every change is audited.</Text>
                <TextInput value={adminTutorQuery} onChangeText={setAdminTutorQuery} placeholder="Search tutor, username or area" style={styles.searchInput}/>
                <View style={styles.stageButtons}>{(['ALL','ACTIVE','PAUSED'] as const).map((status) => <Pressable accessibilityRole="button" key={status} onPress={() => setAdminTutorStatusFilter(status)} style={[styles.stageButton,adminTutorStatusFilter === status && styles.roleTabActive]}><Text style={styles.stageButtonText}>{status === 'ALL' ? 'All' : status.toLowerCase()}</Text></Pressable>)}</View>
                {adminOverview.tutorAccounts.filter((tutor) => (adminTutorStatusFilter === 'ALL' || tutor.status === adminTutorStatusFilter) && (!adminTutorQuery.trim() || (tutor.name + ' ' + (tutor.username ?? '') + ' ' + (tutor.subCity ?? '')).toLowerCase().includes(adminTutorQuery.trim().toLowerCase()))).length ? adminOverview.tutorAccounts.filter((tutor) => (adminTutorStatusFilter === 'ALL' || tutor.status === adminTutorStatusFilter) && (!adminTutorQuery.trim() || (tutor.name + ' ' + (tutor.username ?? '') + ' ' + (tutor.subCity ?? '')).toLowerCase().includes(adminTutorQuery.trim().toLowerCase()))).map((tutor) => <View key={tutor.id} style={styles.applicantRow}>
                  <Text style={styles.offerTitle}>{tutor.name}{tutor.username ? ' · @' + tutor.username : ''}</Text>
                  <Text style={styles.offerMeta}>{tutor.subCity || 'Location not set'} · {tutor.status.toLowerCase()} · Joined {new Date(tutor.createdAt).toLocaleDateString()}</Text>
                  {tutor.status === 'ACTIVE' ? <TextInput value={adminTutorReason[tutor.id] ?? ''} onChangeText={(value) => setAdminTutorReason((current) => ({ ...current, [tutor.id]: value.slice(0,250) }))} placeholder="Reason for pausing (required)" maxLength={250} style={styles.searchInput} /> : null}
                  <Pressable accessibilityRole="button" disabled={applicantBusy === tutor.id || !['ACTIVE','PAUSED'].includes(tutor.status)} onPress={() => void updateAdminTutorStatus(tutor.id,tutor.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')} style={tutor.status === 'ACTIVE' ? styles.secondarySmall : styles.primarySmall}>
                    <Text style={tutor.status === 'ACTIVE' ? styles.secondarySmallText : styles.primarySmallText}>{applicantBusy === tutor.id ? 'Saving…' : tutor.status === 'ACTIVE' ? 'Pause account' : tutor.status === 'PAUSED' ? 'Reactivate' : 'Unavailable'}</Text>
                  </Pressable>
                </View>) : <EmptyState text="No active or paused tutor accounts."/>}
                <Pressable accessibilityRole="button" onPress={() => openWeb('/admin?tab=tutors')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Open full tutor controls</Text></Pressable>
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Business signups awaiting approval" detail={String(adminOverview.pendingBusinesses.length) + ' pending'} />
                <Text style={styles.offerMeta}>Review the sample offer and configure the reusable posting template before approval.</Text>
                {adminOverview.pendingBusinesses.length ? adminOverview.pendingBusinesses.map((business) => <View key={business.id} style={styles.applicantRow}>
                  <Text style={styles.offerTitle}>{business.name}</Text>
                  <Text style={styles.offerMeta}>@{business.telegramUsername || 'unknown'} · Owner: {business.ownerUsername ? '@' + business.ownerUsername : 'not listed'} · {business.postDestination} · Submitted {new Date(business.createdAt).toLocaleDateString()}</Text>
                  {business.postTemplate ? <View style={styles.inviteLink}><Text style={styles.offerMeta}>Current sample offer</Text><Text style={styles.offerMeta}>{business.postTemplate}</Text></View> : null}
                  <Text style={styles.offerMeta}>Supported placeholders: {'{TITLE}'}, {'{SUBJECT}'}, {'{GRADES}'}, {'{SUB_CITY}'}, {'{LOCATION}'}, {'{SESSIONS_PER_WEEK}'}, {'{HOURS_PER_SESSION}'}, {'{MONTHLY_SALARY}'}, {'{HOURLY_SALARY}'}, {'{SALARY}'}, {'{GENDER}'}, {'{REQUIREMENTS}'}, {'{CONTACT}'}, {'{AGENCY_NAME}'}, {'{STATUS}'}.</Text>
                  <Text style={styles.offerMeta}>{business.lastReminderAt ? 'Last reminder: ' + new Date(business.lastReminderAt).toLocaleString() : 'No reminder sent yet'}</Text>
                  <Pressable accessibilityRole="button" disabled={applicantBusy === business.id || Boolean(business.lastReminderAt && Date.now() - new Date(business.lastReminderAt).getTime() < 24*60*60*1000)} onPress={() => void remindAdminBusiness(business.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{applicantBusy === business.id ? 'Sending…' : business.lastReminderAt && Date.now() - new Date(business.lastReminderAt).getTime() < 24*60*60*1000 ? 'Reminder cooldown active' : 'Send review reminder'}</Text></Pressable>
                  <TextInput multiline value={adminBusinessTemplates[business.id] ?? DEFAULT_ADMIN_OFFER_TEMPLATE} onChangeText={(value) => setAdminBusinessTemplates((current) => ({ ...current, [business.id]: value.slice(0,4000) }))} maxLength={4000} textAlignVertical="top" style={styles.searchInput} />
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="button" disabled={applicantBusy === business.id} onPress={() => void decideAdminBusiness(business.id,'APPROVE')} style={styles.primarySmall}><Text style={styles.primarySmallText}>{applicantBusy === business.id ? 'Saving…' : 'Approve with template'}</Text></Pressable>
                    {adminBusinessRejectConfirmId === business.id ? <><Pressable accessibilityRole="button" disabled={applicantBusy === business.id} onPress={() => void decideAdminBusiness(business.id,'REJECT')} style={styles.primarySmall}><Text style={styles.primarySmallText}>Confirm rejection</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setAdminBusinessRejectConfirmId('')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Cancel</Text></Pressable></> : <Pressable accessibilityRole="button" disabled={applicantBusy === business.id} onPress={() => setAdminBusinessRejectConfirmId(business.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Reject signup</Text></Pressable>}
                  </View>
                </View>) : <EmptyState text="No pending business signups."/>}
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Business verification" detail={String(adminOverview.businessesForVerification.length) + ' active businesses'} />
                {adminOverview.businessesForVerification.length ? adminOverview.businessesForVerification.map((business) => <View key={business.id} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{business.name}</Text><Text style={styles.offerMeta}>{business.verified ? 'Verified business' : 'Not verified'}</Text></View><Pressable accessibilityRole="button" disabled={applicantBusy === business.id} onPress={() => void updateAdminBusinessVerification(business.id,!business.verified)} style={business.verified ? styles.secondarySmall : styles.primarySmall}><Text style={business.verified ? styles.secondarySmallText : styles.primarySmallText}>{business.verified ? 'Remove badge' : 'Verify'}</Text></Pressable></View>) : <EmptyState text="No active businesses are available for verification."/>}
                <SectionTitle title="Pending sefer proposals" detail={String(adminOverview.seferProposals.length) + ' shown'} />
                {adminOverview.seferProposals.length ? adminOverview.seferProposals.map((sefer) => <View key={sefer.id} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{sefer.name}</Text><Text style={styles.offerMeta}>{sefer.subCity} · {new Date(sefer.createdAt).toLocaleDateString()}</Text></View><View style={styles.stageButtons}><Pressable accessibilityRole="button" disabled={applicantBusy === sefer.id} onPress={() => void updateAdminSefer(sefer.id,'APPROVED')} style={styles.primarySmall}><Text style={styles.primarySmallText}>Approve</Text></Pressable><Pressable accessibilityRole="button" disabled={applicantBusy === sefer.id} onPress={() => void updateAdminSefer(sefer.id,'REJECTED')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Reject</Text></Pressable></View></View>) : <EmptyState text="No sefer proposals are waiting for review."/>}
                <SectionTitle title="Open reports" detail={String(adminOverview.reports.length) + ' shown'} />
                {adminOverview.reports.length ? adminOverview.reports.map((report) => <View key={report.id} style={styles.applicantRow}><Text style={styles.offerTitle}>{report.offerTitle || report.orgName || 'Platform report'}</Text><Text style={styles.offerMeta}>{report.reason}</Text><Text style={styles.offerMeta}>{new Date(report.createdAt).toLocaleString()}</Text>{adminReportAction === report.id ? <View style={styles.invitePanel}><Text style={styles.offerMeta}>Choose how to resolve this report.</Text><View style={styles.actionRow}><Pressable accessibilityRole="button" disabled={adminReportBusy === report.id} onPress={() => void updateAdminReport(report.id,'REVIEWED')} style={styles.primarySmall}><Text style={styles.primarySmallText}>{adminReportBusy === report.id ? 'Saving…' : 'Mark reviewed'}</Text></Pressable><Pressable accessibilityRole="button" disabled={adminReportBusy === report.id} onPress={() => void updateAdminReport(report.id,'DISMISSED')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Dismiss</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setAdminReportAction('')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Cancel</Text></Pressable></View></View> : <View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => setAdminReportAction(report.id)} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Resolve report</Text></Pressable><Pressable accessibilityRole="button" onPress={() => openWeb('/admin?tab=reports')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Open details</Text></Pressable></View>}</View>) : <EmptyState text="No open reports."/>}
                <Pressable accessibilityRole="button" onPress={() => openWeb('/admin?tab=reports')} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Review reports</Text></Pressable>
              </View>
              <View style={styles.applicantRow}>
                <SectionTitle title="Recent admin activity" detail="Latest 8 events" />
                {adminOverview.audit.length ? adminOverview.audit.map((event, index) => <View key={event.action + event.createdAt + index} style={styles.notificationRow}><View style={{flex:1}}><Text style={styles.offerTitle}>{event.action.replaceAll('_',' ')}</Text><Text style={styles.offerMeta}>{event.actorType}{event.entityType ? ' · ' + event.entityType : ''} · {new Date(event.createdAt).toLocaleString()}</Text></View></View>) : <EmptyState text="No recent audit activity."/>}
              </View>
            </> : <Pressable accessibilityRole="button" onPress={() => void loadAdminOverview()} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>Load admin overview</Text></Pressable>}
            <View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={() => void loadAdminOverview()} disabled={adminOverviewLoading} style={styles.secondarySmall}><Text style={styles.secondarySmallText}>{adminOverviewLoading ? 'Refreshing…' : 'Refresh overview'}</Text></Pressable></View>
            <SectionTitle title="Administration" detail="Secure tools" />
            <View style={styles.actionGrid}>
              <WorkspaceAction title="Overview" detail="Platform status and activity" onPress={() => openWeb('/admin')} />
              <WorkspaceAction title="Records" detail="Review platform records" onPress={() => openWeb('/admin/records')} />
              <WorkspaceAction title="Parents" detail="Parent requests and records" onPress={() => openWeb('/admin/parents')} />
              <WorkspaceAction title="Direct offers" detail="Manage platform offers" onPress={() => openWeb('/admin/direct-offers')} />
              <WorkspaceAction title="Sefer locations" detail="Review location records" onPress={() => openWeb('/admin/sefers')} />
              <WorkspaceAction title="Documents" detail="Check submitted documents" onPress={() => openWeb('/admin/documents')} />
              <WorkspaceAction title="Broadcasts" detail="Send platform announcements" onPress={() => openWeb('/admin/broadcast')} />
              <WorkspaceAction title="Outbox" detail="Inspect pending notifications" onPress={() => openWeb('/admin/outbox')} />
              <WorkspaceAction title="Feature flags" detail="Platform feature controls" onPress={() => openWeb('/admin/flags')} />
            </View>
            <Text style={styles.helperText}>Administrative pages retain server-side authorization and confirmation for sensitive actions. This app only opens them for accounts recognized as administrators.</Text>
          </>
        ) : null}
        <Text style={styles.footer}>Branch Tutor · Built to connect learning communities.</Text>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <View style={styles.statCard}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel} numberOfLines={2}>{label}</Text></View>;
}
function SectionTitle({ title, detail }: { title: string; detail: string }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionDetail}>{detail}</Text></View>;
}
function EmptyState({ text }: { text: string }) {
  return <View style={styles.empty}><Text style={styles.emptyText}>{text}</Text></View>;
}
function WorkspaceAction({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.workspaceAction, pressed && styles.pressed]}><Text style={styles.workspaceActionTitle}>{title}</Text><Text style={styles.workspaceActionDetail}>{detail}</Text></Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BACKGROUND },
  content: { paddingHorizontal: 20, paddingTop: (StatusBar.currentHeight || 0) + 18, paddingBottom: 42, gap: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BACKGROUND, gap: 12 },
  muted: { color: MUTED, fontSize: 14 },
  loginScreen: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: BACKGROUND },
  brandLogo: { width: 156, height: 156, alignSelf: 'center', marginBottom: 20 },
  searchInput: { minHeight: 48, borderWidth: 1, borderColor: BORDER, borderRadius: 13, paddingHorizontal: 14, color: INK, backgroundColor: SURFACE, fontSize: 14 },
  brand: { color: GREEN, fontSize: 15, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  loginTitle: { color: INK, fontSize: 32, fontWeight: '800', lineHeight: 39, marginTop: 16 },
  loginDescription: { color: MUTED, fontSize: 15, lineHeight: 23, marginTop: 12, marginBottom: 22 },
  textButton: { paddingVertical: 10, paddingHorizontal: 4, alignSelf: 'center' },
  textButtonLabel: { color: GREEN, fontSize: 15, fontWeight: '700' },
  loginFootnote: { color: MUTED, fontSize: 12, lineHeight: 18, marginTop: 14, textAlign: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 2 },
  topBarIdentity: { flex: 1, minWidth: 0 },
  eyebrow: { color: GREEN, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  greeting: { color: INK, fontSize: 26, fontWeight: '800', marginTop: 5 },
  signOutButton: { flexShrink: 0, paddingHorizontal: 13, paddingVertical: 9, borderWidth: 1, borderColor: BORDER, borderRadius: 12, backgroundColor: SURFACE },
  signOutText: { color: MUTED, fontSize: 12, fontWeight: '700' },
  roleTabs: { gap: 8, paddingVertical: 2 },
  roleTab: { borderWidth: 1, borderColor: BORDER, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: SURFACE },
  roleTabActive: { backgroundColor: GREEN, borderColor: GREEN },
  roleTabText: { color: MUTED, fontSize: 13, fontWeight: '700' },
  roleTabTextActive: { color: '#fff' },
  hero: { backgroundColor: GREEN, borderRadius: 24, padding: 22, gap: 8 },
  heroKicker: { color: '#bde4cf', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: '#fff', fontSize: 25, fontWeight: '800', lineHeight: 31 },
  heroSub: { color: '#e0f1e7', fontSize: 13, lineHeight: 19 },
  statsGrid: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, minWidth: 0, backgroundColor: SURFACE, borderRadius: 16, paddingVertical: 15, paddingHorizontal: 8, borderWidth: 1, borderColor: BORDER },
  statValue: { color: INK, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  statLabel: { color: MUTED, fontSize: 10, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8, rowGap: 4, marginTop: 3 },
  sectionTitle: { color: INK, fontSize: 19, fontWeight: '800' },
  sectionDetail: { color: MUTED, fontSize: 12 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  timeField: { flex: 1, gap: 4 },
  timeInput: { minHeight: 42, borderWidth: 1, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 10, color: INK, backgroundColor: BACKGROUND },
  successNotice: { color: GREEN, backgroundColor: '#e8f5ec', borderRadius: 12, padding: 12, fontSize: 13 },
  workspaceAction: { width: '48%', flexGrow: 1, minHeight: 78, backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER, borderRadius: 15, padding: 13, justifyContent: 'center', gap: 5 },
  workspaceActionTitle: { color: INK, fontSize: 13, fontWeight: '800' },
  workspaceActionDetail: { color: MUTED, fontSize: 11, lineHeight: 16 },
  card: { backgroundColor: SURFACE, borderWidth: 1, borderColor: BORDER, borderRadius: 18, padding: 16, gap: 8 },
  offerTitle: { color: INK, fontSize: 16, fontWeight: '800', lineHeight: 22 },
  offerAgency: { color: MUTED, fontSize: 12 },
  offerPay: { color: GREEN, fontSize: 14, fontWeight: '800', marginTop: 2 },
  offerMeta: { color: MUTED, fontSize: 12, lineHeight: 18 },
  actionRow: { flexDirection: 'row', gap: 9, marginTop: 7 },
  primaryButton: { minHeight: 52, borderRadius: 15, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  primarySmall: { flex: 1, minHeight: 42, borderRadius: 12, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  primarySmallText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  secondarySmall: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  secondarySmallText: { color: INK, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  error: { color: '#a52a2a', backgroundColor: '#fff0f0', borderColor: '#f0caca', borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 19 },
  errorBox: { gap: 8 },
  retryButton: { alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE },
  retryButtonText: { color: GREEN, fontSize: 12, fontWeight: '800' },
  empty: { padding: 22, borderRadius: 16, borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE },
  emptyText: { color: MUTED, textAlign: 'center', fontSize: 13, lineHeight: 20 },
  helperText: { color: MUTED, fontSize: 12, lineHeight: 18, paddingHorizontal: 2 },
  applicantRow: { borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 12, gap: 6 },
  stageButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stageButton: { borderWidth: 1, borderColor: BORDER, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: BACKGROUND },
  stageButtonText: { color: GREEN, fontSize: 10, fontWeight: '800' },
  childRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 9 },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: BORDER },
  preferenceValue: { color: GREEN, fontWeight: '800', fontSize: 12 },
  documentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderTopColor: BORDER, paddingVertical: 10 },
  parentAssignment: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: BORDER, gap: 8 },
  shareList: { marginTop: 8, padding: 10, backgroundColor: BACKGROUND, borderRadius: 10, gap: 8 },
  teamMember: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: BORDER, gap: 8 },
  notificationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderTopColor: BORDER, paddingVertical: 10 },
  placementActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  invitePanel: { marginTop: 12, padding: 12, backgroundColor: BACKGROUND, borderRadius: 12, gap: 10 },
  inviteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 8 },
  inviteLink: { padding: 10, backgroundColor: SURFACE, borderRadius: 10, gap: 8 },
  footer: { color: '#87938c', fontSize: 11, textAlign: 'center', paddingTop: 14 },
});

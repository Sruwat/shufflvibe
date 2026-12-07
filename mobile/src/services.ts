import { Factor, venues } from './data';
import { chemistryV2, fillVenues, joinerShapeFit, selectVenueTypes } from './fullEngine';
import { RELEASE_SCOPE } from './releaseScope';

export type PrivacySettings = { location_sharing: boolean; approximate_presence: boolean; discoverability: boolean; visibility: Record<string, 'everyone' | 'friends' | 'nobody'> };
export type PlanLocationConsent = { approved: boolean };
export type SafetyAction = { blocked: boolean };
export type SafetyReport = { id: string; status: string };
export type AuthUser = { id: string; email: string; name: string; created_at?: string };
export type AuthSession = { access_token: string; refresh_token?: string; token_type: 'bearer'; user: AuthUser };
export type PhoneOtpResult = { sent: boolean; delivery?: 'sms' | 'test'; retry_after?: number; expires_in?: number };
const defaultPrivacy: PrivacySettings = { location_sharing: false, approximate_presence: true, discoverability: true, visibility: { profile: 'friends', vibe: 'friends', plans: 'friends' } };
let demoPrivacy: PrivacySettings = { ...defaultPrivacy, visibility: { ...defaultPrivacy.visibility } };
const demoPlanConsents: Record<string, boolean> = {};
const demoBlockedUsers = new Set<string>();
const demoPlans: Record<string, { types: string[]; count: number }> = { 'plan-demo': { types: ['table for the night'], count: 1 } };
const demoRooms: Record<string, RoomRecord & { visibility: string; join_requests: JoinRequestRecord[]; plan_id?: string }> = { 'room-demo': { id: 'room-demo', title: 'Friday night, open to the city', status: 'hosted', visibility: 'public', members: ['demo-user'], plan_id: 'plan-demo', join_requests: [] } };
let demoReportSequence = 0;

export type ServiceMode = 'demo' | 'api';
export type PlanInput = {
  scores: Record<string, number>;
  preferences?: Record<string, number>;
  selectedVenueName?: string;
  pol_sense?: 'classy' | 'current' | 'both';
  members?: string[];
  duration_hours?: number;
  strangers?: boolean;
};
export type GeneratedPlan = { id: string; style: string; stops: string[]; chemistry?: Record<string, unknown> };
export type JoinerScores = Partial<Record<Factor, number>> & { latency_firmness?: Partial<Record<Factor, number>> };
export type RoomFit = { eligible: boolean; reasons: string[] };
export type RoomStop = { venue_id?: string; name: string; area?: string; stop_index?: number };
export type RoomRecord = { id: string; title: string; status: string; owner_id?: string; members?: string[]; plan_id?: string; stop_types?: string[]; stop_count?: number; selected_stops?: RoomStop[]; join_eligibility?: RoomFit; room_art?: Record<string, unknown>; live_started_at?: string; locked_at?: string; closed_at?: string; activity?: { join_requests: number; messages: number; likes: number }; activity_level?: string; stale?: boolean; vibe_compatibility?: number | null };
export type DiscoveryResult = { your_mix: RoomRecord[]; vibe_nights: RoomRecord[]; items: RoomRecord[]; next_cursor?: string | null; filters?: Record<string, unknown> };
export type RoomSchedule = { start_at?: string | null; end_at?: string | null; timezone: string };
export type CallSession = { call_id: string; provider: string; url: string; token: string; room_name: string };
export type MediaAsset = { id: string; kind: 'room_art' | 'avatar'; content_type: string; byte_size: number; status: string; created_at?: string };
export type JoinRequestRecord = { id: string; room_id: string; member_id: string; status: 'pending' | 'accepted' | 'declined'; note: string; fit?: boolean; fit_reasons?: string[]; created_at?: string };
export type CapsuleRecord = { id: string; room_id: string; members: string[]; approvals: Record<string, boolean>; status: 'awaiting_approval' | 'approved'; created_at?: string };
export type ChatMessage = { id: string; conversation_id: string; body: string; sender_id?: string; status?: string; read?: boolean; created_at?: string };
export type ConversationRecord = { id: string; kind: 'group' | 'direct'; title: string; unread: number; messages: ChatMessage[] };
export type NotificationRecord = { id: string; kind: string; title: string; body?: string; read: boolean; room_id?: string; gathering_id?: string; created_at?: string; read_at?: string | null };
export type StoryRecord = { id: string; author_id: string; author_name?: string; media_url: string; media_type: 'image' | 'video'; caption: string; visibility: string; created_at: string; expires_at: string };
export type PostRecord = { id: string; author_id: string; author_name?: string; room_id?: string | null; title: string; caption: string; visibility: string; sealed: boolean; media?: Array<{ id: string; media_url: string; sort_order: number }>; likes: number; comments: number; liked: boolean; created_at: string };
export type PostComment = { id: string; post_id: string; user_id: string; user_name?: string; body: string; created_at: string };
export type MusicTrack = { track_id: string; title: string; artist: string };
export type WheelRequest = { id: string; gathering_id: string; requester_id: string; status: 'pending' | 'accepted' | 'declined'; created_at?: string };
export type ProfileRecord = { name: string; city: string; pronouns?: string; bio?: string; preferences: Record<string, number>; updated_at?: string };
export type PersonRecord = { id: string; name: string; city?: string; bio?: string; vibe_name?: string; vibe_completed_at?: string; vibe_available?: boolean; vibe_match_score?: number | null; vibe_match_label?: string };
export type FriendRecord = PersonRecord & { status: 'pending' | 'accepted' | 'declined'; request_id?: string };
export type GatheringRecord = { id: string; name: string; status: string; wheel_owner_id: string; conversation_id?: string; members: Array<{ user_id: string; role: string; invite_status: string; skeleton?: Record<string, unknown> }> };
export type GatheringProposal = { id: string; gathering_id?: string; kind: 'room' | 'venue' | 'plan'; payload: Record<string, unknown>; status: 'pending' | 'accepted' | 'declined' | 'ignored'; created_at?: string };
export type VenueCard = (typeof venues)[number] & { id?: string; google_place_id?: string; google_lookup_url?: string; official_url?: string; hours_mode?: string; match_distance?: number; live?: Record<string, unknown> | null; address?: string; website_url?: string; menu_url?: string; social_urls?: string[]; tags?: string[]; rating?: number; review_count?: number; photos?: string[]; selectable?: boolean; admission_badge?: string; eligibility_status?: string };
export type VenueDetail = { venue: VenueCard | Record<string, unknown>; normalized: Record<string, unknown>; google_place_id?: string; google_lookup_url?: string; live_fields: { source: string; persisted: boolean } };
export type SkeletonPayload = { scores: Record<string, number>; stops: number; energy: number; crowd: number; tags: string[]; stop_durations: number[]; source?: string };
export type SkeletonRecord = SkeletonPayload & { id: string; created_at: string };
export type FullFlowReferenceData = { version: string; sources: string[]; data: Record<string, unknown> };
export type AssessmentCompletion = { scores: Record<string, number>; vibe_name: string; chosen_top?: string; latency_firmness?: Record<string, number>; actions?: Record<string, string>; exposures?: Array<{ card_id: string; factor: string; action?: string; latency_ms?: number; ended_by?: string; index?: number; score?: number }> };
export type SelectedPlanStop = { venue_id?: string; name: string; area?: string; stop_index: number };
export type Service = {
  mode: ServiceMode;
  register: (email: string, password: string, name?: string) => Promise<AuthSession>;
  login: (email: string, password: string) => Promise<AuthSession>;
  loginWithGoogle: (idToken: string) => Promise<AuthSession>;
  getAuthUser: () => Promise<AuthUser>;
  checkUsername: (username: string) => Promise<{ available: boolean; reason?: string | null }>;
  requestPhoneOtp: (phone: string) => Promise<PhoneOtpResult>;
  verifyPhoneOtp: (phone: string, code: string) => Promise<{ verified: boolean; phone: string }>;
  logout: () => Promise<void>;
  getDiscovery: () => Promise<typeof venues>;
  getReferenceData: () => Promise<FullFlowReferenceData>;
  getVenue: (venueId: string) => Promise<VenueDetail>;
  getLiveVenue: (venueId: string) => Promise<Record<string, unknown>>;
  getStopOptions: (target: Record<string, number>, options?: { city?: string; area?: string; limit?: number; includeLive?: boolean }) => Promise<VenueCard[]>;
  completeAssessment: (payload: AssessmentCompletion) => Promise<void>;
  getAssessmentStatus: () => Promise<{ server_now: string; reset_at: string; vibe_available: boolean; running_night: boolean }>;
  saveSkeleton: (payload: SkeletonPayload) => Promise<SkeletonRecord>;
  getLatestSkeleton: () => Promise<SkeletonRecord | null>;
  createSelectedPlan: (input: { title: string; duration_hours: number; scores: Record<string, number>; stops: SelectedPlanStop[]; chemistry?: Record<string, unknown> }) => Promise<GeneratedPlan>;
  updatePlanStops: (planId: string, stops: SelectedPlanStop[]) => Promise<GeneratedPlan>;
  getPlan: (planId: string) => Promise<GeneratedPlan & { locked?: boolean; selected_stops?: SelectedPlanStop[] }>;
  listPlans: () => Promise<Array<GeneratedPlan & { locked?: boolean; selected_stops?: SelectedPlanStop[]; title?: string; duration_hours?: number }>>;
  generatePlan: (input: PlanInput) => Promise<GeneratedPlan>;
  createRoom: (title: string, members?: string[]) => Promise<RoomRecord>;
  hostRoom: (roomId: string, planId: string) => Promise<RoomRecord>;
  closeRoom: (roomId: string) => Promise<RoomRecord>;
  listHostedRooms: () => Promise<RoomRecord[]>;
  getRoomDiscovery: (filters?: { q?: string; time_window?: string; distance?: string; chemistry_min?: number; section?: string; cursor?: string; limit?: number }) => Promise<DiscoveryResult>;
  schedulePlan: (planId: string, schedule: RoomSchedule) => Promise<GeneratedPlan & RoomSchedule>;
  setRoomArt: (roomId: string, art: { media_id?: string; preset_key?: string; crop?: Record<string, unknown> }) => Promise<Record<string, unknown>>;
  uploadRoomArt: (roomId: string, uri: string, crop?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  createMediaUploadIntent: (input: { kind: 'room_art' | 'avatar'; content_type: string; byte_size: number }) => Promise<{ asset: MediaAsset; upload_url: string | null; storage_configured: boolean }>;
  completeMediaUpload: (mediaId: string) => Promise<MediaAsset>;
  deleteMedia: (mediaId: string) => Promise<void>;
  getRoomCallToken: (roomId: string) => Promise<CallSession>;
  leaveRoomCall: (roomId: string, callId: string) => Promise<void>;
  getRoomEligibility: (roomId: string, scores: JoinerScores) => Promise<RoomFit>;
  requestToJoin: (roomId: string, memberId: string, note?: string, scores?: JoinerScores) => Promise<JoinRequestRecord>;
  getJoinRequests: (roomId: string, status?: 'pending' | 'accepted' | 'declined' | 'all') => Promise<JoinRequestRecord[]>;
  decideJoinRequest: (roomId: string, requestId: string, status: 'accepted' | 'declined') => Promise<{ request: JoinRequestRecord; room: RoomRecord; plan_frozen: boolean }>;
  createCapsule: (roomId: string, memberIds: string[]) => Promise<CapsuleRecord>;
  getCapsule: (capsuleId: string) => Promise<CapsuleRecord>;
  approveCapsule: (capsuleId: string, memberId: string, approved: boolean) => Promise<CapsuleRecord>;
  createRoomInvite: (roomId: string) => Promise<{ room_id: string; invite_token: string; invite_url: string }>;
  inviteToRoom: (roomId: string, targetUserId: string) => Promise<JoinRequestRecord>;
  decideRoomInvite: (roomId: string, requestId: string, status: 'accepted' | 'declined') => Promise<{ request: JoinRequestRecord; room: RoomRecord }>;
  listRoomProposals: (roomId: string) => Promise<GatheringProposal[]>;
  createRoomProposal: (roomId: string, kind: string, payload: Record<string, unknown>) => Promise<GatheringProposal>;
  decideRoomProposal: (roomId: string, proposalId: string, status: 'accepted' | 'declined' | 'ignored') => Promise<GatheringProposal>;
  joinRoomByInvite: (inviteToken: string) => Promise<RoomRecord>;
  listConversations: () => Promise<ConversationRecord[]>;
  createDirectConversation: (targetUserId: string) => Promise<ConversationRecord>;
  sendChatMessage: (conversationId: string, body: string) => Promise<ChatMessage>;
  markConversationRead: (conversationId: string) => Promise<void>;
  listNotifications: (unreadOnly?: boolean, roomId?: string) => Promise<NotificationRecord[]>;
  markNotificationRead: (notificationId: string) => Promise<NotificationRecord>;
  getProfile: () => Promise<ProfileRecord>;
  listPeople: (query?: string) => Promise<PersonRecord[]>;
  listFriends: () => Promise<FriendRecord[]>;
  createFriendRequest: (userId: string) => Promise<FriendRecord>;
  createGathering: (name: string, memberIds?: string[]) => Promise<GatheringRecord>;
  getGathering: (gatheringId: string) => Promise<GatheringRecord>;
  addGatheringMember: (gatheringId: string, userId: string) => Promise<void>;
  decideGatheringInvite: (gatheringId: string, userId: string, status: 'accepted' | 'declined') => Promise<Record<string, unknown>>;
  requestWheel: (gatheringId: string) => Promise<Record<string, unknown>>;
  listWheelRequests: (gatheringId: string) => Promise<WheelRequest[]>;
  decideWheel: (gatheringId: string, status: 'accepted' | 'declined') => Promise<Record<string, unknown>>;
  saveGatheringSkeleton: (gatheringId: string, payload: SkeletonPayload) => Promise<Record<string, unknown>>;
  getGatheringSkeleton: (gatheringId: string) => Promise<Record<string, unknown>>;
  mergeGatheringSkeleton: (gatheringId: string) => Promise<Record<string, unknown>>;
  listGatheringProposals: (gatheringId: string) => Promise<GatheringProposal[]>;
  createGatheringProposal: (gatheringId: string, kind: GatheringProposal['kind'], payload: Record<string, unknown>) => Promise<GatheringProposal>;
  decideGatheringProposal: (gatheringId: string, proposalId: string, status: 'accepted' | 'declined' | 'ignored') => Promise<GatheringProposal>;
  saveProfile: (profile: ProfileRecord) => Promise<ProfileRecord>;
  deleteAccount: () => Promise<{ deleted: boolean; message: string }>;
  lockPlan: (planId: string) => Promise<void>;
  getPrivacy: () => Promise<PrivacySettings>;
  savePrivacy: (settings: PrivacySettings) => Promise<PrivacySettings>;
  getPlanLocationConsent: (planId: string) => Promise<PlanLocationConsent>;
  savePlanLocationConsent: (planId: string, approved: boolean) => Promise<PlanLocationConsent>;
  submitReport: (targetId: string, reason: string) => Promise<SafetyReport>;
  blockUser: (targetId: string) => Promise<SafetyAction>;
  unblockUser: (targetId: string) => Promise<SafetyAction>;
  getBlockedUsers: () => Promise<string[]>;
  listMutedUsers: () => Promise<string[]>;
  muteUser: (targetId: string) => Promise<{ muted: boolean }>;
  unmuteUser: (targetId: string) => Promise<{ muted: boolean }>;
  listSavedVenues: () => Promise<string[]>;
  saveVenue: (venueId: string) => Promise<string[]>;
  unsaveVenue: (venueId: string) => Promise<string[]>;
  listStories: () => Promise<StoryRecord[]>;
  uploadStory: (uri: string, mediaType: 'image' | 'video', caption: string) => Promise<StoryRecord>;
  deleteStory: (storyId: string) => Promise<void>;
  listPosts: (older?: boolean) => Promise<PostRecord[]>;
  createPost: (input: { room_id?: string; title: string; caption?: string; visibility?: string; sealed?: boolean; media_urls?: string[] }) => Promise<PostRecord>;
  likePost: (postId: string) => Promise<{ post_id: string; liked: boolean; likes: number }>;
  listPostComments: (postId: string) => Promise<PostComment[]>;
  addPostComment: (postId: string, body: string) => Promise<PostComment>;
  deletePostComment: (commentId: string) => Promise<void>;
  listMusic: () => Promise<MusicTrack[]>;
  getRoomMusic: (roomId: string) => Promise<MusicTrack | null>;
  setRoomMusic: (roomId: string, track: MusicTrack) => Promise<MusicTrack>;
  likeRoom: (roomId: string) => Promise<{ room_id: string; liked: boolean; likes: number }>;
  updateRoomPresence: (roomId: string, stopIndex: number, relativeOffset: number) => Promise<Record<string, unknown>>;
  getRoomTrajectory: (roomId: string) => Promise<{ room_id: string; items: Array<Record<string, unknown>> }>;
  subscribeRoom: (roomId: string, onUpdate: (snapshot: Record<string, unknown>) => void) => () => void;
};

export const DemoService: Service = {
  mode: 'demo',
  register: async (email, _password, name = '') => ({ access_token: 'demo-token', token_type: 'bearer', user: { id: 'demo-user', email, name } }),
  login: async (email, _password) => ({ access_token: 'demo-token', token_type: 'bearer', user: { id: 'demo-user', email, name: 'Aarav Mehta' } }),
  loginWithGoogle: async () => ({ access_token: 'demo-token', token_type: 'bearer', user: { id: 'demo-user', email: 'demo@shuffl.local', name: 'Aarav Mehta' } }),
  getAuthUser: async () => ({ id: 'demo-user', email: 'demo@shuffl.local', name: 'Aarav Mehta' }),
  checkUsername: async (username) => ({ available: /^[A-Za-z0-9._]{3,20}$/.test(username) && !['admin', 'support', 'shuffl', 'shffl', 'help', 'test'].includes(username.toLowerCase()) }),
  requestPhoneOtp: async () => ({ sent: true, delivery: 'test', retry_after: 30, expires_in: 600 }),
  verifyPhoneOtp: async (_phone, code) => { if (!/^\d{6}$/.test(code)) throw new Error('Code is incorrect'); return { verified: true, phone: _phone }; },
  logout: async () => undefined,
  getDiscovery: async () => venues,
  getReferenceData: async () => ({ version: 'full-flow-understanding', sources: [], data: {} }),
  getVenue: async (venueId) => ({ venue: venues.find((venue) => venue.name === venueId) ?? venues[0], normalized: {}, live_fields: { source: 'demo', persisted: false } }),
  getLiveVenue: async () => ({}),
  getStopOptions: async (target) => venues.map((venue) => ({ ...venue, match_distance: Object.keys(target).length ? 50 : undefined })),
  completeAssessment: async () => undefined,
  getAssessmentStatus: async () => ({ server_now: new Date().toISOString(), reset_at: new Date(Date.now() + 86400000).toISOString(), vibe_available: false, running_night: false }),
  saveSkeleton: async (payload) => ({ id: `demo-skeleton-${Date.now()}`, created_at: new Date().toISOString(), ...payload }),
  getLatestSkeleton: async () => null,
  createSelectedPlan: async (input) => ({ id: `demo-plan-${Date.now()}`, style: input.title || 'Your night', stops: input.stops.map((stop) => `${stop.name} · ${stop.area ?? 'Delhi NCR'}`), chemistry: input.chemistry }),
  updatePlanStops: async (planId, stops) => ({ id: planId, style: 'Your night', stops: stops.map((stop) => `${stop.name} · ${stop.area ?? 'Delhi NCR'}`) }),
  getPlan: async (planId) => ({ id: planId, style: 'Your night', stops: [] }),
  listPlans: async () => [],
  generatePlan: async (input) => {
    const memberScores = [input.scores];
    const chemistry = chemistryV2(memberScores, input.duration_hours ?? 4, input.strangers ?? false);
    const types = selectVenueTypes(memberScores, input.duration_hours ?? 4, input.strangers ?? false);
    const selected = fillVenues(types, [input.preferences ?? {}], venues);
    const fixed = input.selectedVenueName ? venues.find((venue) => venue.name === input.selectedVenueName) : undefined;
    const ordered = fixed ? [fixed, ...selected.filter((venue) => venue.name !== fixed.name)] : selected;
    const id = `demo-plan-${Date.now()}`;
    demoPlans[id] = { types, count: selected.length };
    return { id, style: chemistry.tags[0] ?? 'Settle Then Roam', stops: ordered.slice(0, Math.max(1, chemistry.stopCount)).map((venue) => venue.name), chemistry };
  },
  createRoom: async (title, members = []) => { const id = `demo-room-${Date.now()}`; demoRooms[id] = { id, title, status: 'draft', visibility: 'private', members: [...members], join_requests: [] }; return demoRooms[id]; },
  hostRoom: async (roomId, planId) => { const room = demoRooms[roomId]; if (!room) throw new Error('Room not found'); if (!demoPlans[planId]) throw new Error('Plan shape not found'); room.plan_id = planId; room.status = 'hosted'; room.visibility = 'public'; return room; },
  closeRoom: async (roomId) => { const room = demoRooms[roomId]; if (!room) throw new Error('Room not found'); room.status = 'closed'; return room; },
  listHostedRooms: async () => Object.values(demoRooms).filter(room => room.status === 'hosted').map(({ join_requests: _requests, ...room }) => { const plan = demoPlans[room.plan_id ?? '']; return { ...room, ...(plan ? { stop_types: plan.types, stop_count: plan.count } : {}) }; }),
  getRoomDiscovery: async () => ({ your_mix: [], vibe_nights: Object.values(demoRooms).filter((room) => room.status === 'hosted'), items: Object.values(demoRooms).filter((room) => room.status === 'hosted'), next_cursor: null }),
  schedulePlan: async (planId, schedule) => ({ id: planId, style: 'Your night', stops: [], ...schedule }),
  setRoomArt: async (roomId, art) => ({ id: `demo-art-${Date.now()}`, room_id: roomId, ...art }),
  uploadRoomArt: async (roomId, uri, crop = {}) => ({ id: `demo-art-${Date.now()}`, room_id: roomId, media_url: uri, crop }),
  createMediaUploadIntent: async (input) => ({ asset: { id: `demo-media-${Date.now()}`, ...input, status: 'ready' }, upload_url: null, storage_configured: false }),
  completeMediaUpload: async (mediaId) => ({ id: mediaId, kind: 'room_art', content_type: 'image/jpeg', byte_size: 0, status: 'ready' }),
  deleteMedia: async () => undefined,
  getRoomCallToken: async () => { throw new Error('LiveKit is not configured in demo mode'); },
  leaveRoomCall: async () => undefined,
  getRoomEligibility: async (roomId, scores) => { const room = demoRooms[roomId]; if (!room || room.status !== 'hosted') throw new Error('Room is not accepting requests'); const plan = demoPlans[room.plan_id ?? '']; if (!plan) throw new Error('This room has no available frozen plan'); return joinerShapeFit(scores, plan.types, plan.count); },
  requestToJoin: async (roomId, memberId, note = '', scores = {}) => { const room = demoRooms[roomId]; if (!room || room.status !== 'hosted') throw new Error('Room is not accepting requests'); if (room.members?.includes(memberId)) throw new Error('You are already a room member'); const plan = demoPlans[room.plan_id ?? '']; if (!plan) throw new Error('This room has no available frozen plan'); const fit = joinerShapeFit(scores, plan.types, plan.count); const old = room.join_requests.find(item => item.member_id === memberId && item.status === 'pending'); if (old) return old; const request: JoinRequestRecord = { id: 'demo-join-' + Date.now(), room_id: roomId, member_id: memberId, status: 'pending', note, fit: fit.eligible, fit_reasons: fit.reasons }; room.join_requests.push(request); return request; },
  getJoinRequests: async (roomId, status = 'pending') => { const room = demoRooms[roomId]; if (!room) throw new Error('Room not found'); return room.join_requests.filter(item => status === 'all' || item.status === status); },
  decideJoinRequest: async (roomId, requestId, status) => { const room = demoRooms[roomId]; const request = room?.join_requests.find(item => item.id === requestId); if (!room || !request) throw new Error('Join request not found'); if (request.status !== 'pending') throw new Error('Join request already resolved'); request.status = status; if (status === 'accepted' && !room.members?.includes(request.member_id)) room.members = [...(room.members ?? []), request.member_id]; const { join_requests: _requests, ...roomRecord } = room; return { request, room: roomRecord, plan_frozen: true }; },
  createCapsule: async (roomId, memberIds) => ({ id: `demo-capsule-${Date.now()}`, room_id: roomId, members: [...new Set(memberIds)], approvals: Object.fromEntries(memberIds.map((member) => [member, false])), status: 'awaiting_approval' }),
  getCapsule: async () => { throw new Error('Capsule lookup is available after connecting the API'); },
  approveCapsule: async (capsuleId, memberId, approved) => ({ id: capsuleId, room_id: 'demo-room', members: [memberId], approvals: { [memberId]: approved }, status: approved ? 'approved' : 'awaiting_approval' }),
  createRoomInvite: async (roomId) => ({ room_id: roomId, invite_token: 'demo-token', invite_url: `shuffl://join/${roomId}?token=demo-token` }),
  inviteToRoom: async (roomId, targetUserId) => ({ id: `demo-invite-${Date.now()}`, room_id: roomId, member_id: targetUserId, status: 'pending', note: 'Room invitation' }),
  decideRoomInvite: async (roomId, requestId, status) => ({ request: { id: requestId, room_id: roomId, member_id: 'demo-user', status, note: 'Room invitation' }, room: demoRooms[roomId] }),
  listRoomProposals: async () => [],
  createRoomProposal: async (roomId, kind, payload) => ({ id: `demo-proposal-${Date.now()}`, gathering_id: roomId, kind: kind as any, payload, status: 'pending' }),
  decideRoomProposal: async (roomId, proposalId, status) => ({ id: proposalId, gathering_id: roomId, kind: 'venue', payload: {}, status }),
  joinRoomByInvite: async (inviteToken) => { if (inviteToken !== 'demo-token') throw new Error('Invite is invalid or expired'); return demoRooms['room-demo']; },
  listConversations: async () => [{ id: 'conversation-demo', kind: 'group', title: 'Friday Room', unread: 1, messages: [{ id: 'demo-message-1', conversation_id: 'conversation-demo', sender_id: 'Bela Shah', body: 'The plan is in. I’m in for the first stop.', read: false, status: 'sent' }] }],
  createDirectConversation: async (targetUserId) => ({ id: `conversation-direct-${targetUserId}`, kind: 'direct', title: targetUserId, unread: 0, messages: [] }),
  sendChatMessage: async (conversationId, body) => ({ id: `demo-message-${Date.now()}`, conversation_id: conversationId, sender_id: 'You', body, status: 'sent', read: true, created_at: new Date().toISOString() }),
  markConversationRead: async () => undefined,
  listNotifications: async () => [{ id: 'demo-notification-1', kind: 'room_request', title: 'A room is forming', body: 'Friday night, open to the city has join requests open.', read: false }],
  markNotificationRead: async (notificationId) => ({ id: notificationId, kind: 'room_request', title: 'Notification', read: true }),
  getProfile: async () => ({ name: 'Aarav Mehta', city: 'New Delhi', preferences: { FOOD: 88, SCEN: 88, NOV: 62 } }),
  listPeople: async (query = '') => [{ id: 'demo-user-2', name: 'Bela Shah', city: 'New Delhi', bio: '', vibe_name: 'Night Mover', vibe_available: true, vibe_match_score: 92, vibe_match_label: 'Strong vibe match' }, { id: 'demo-user-3', name: 'Chirag Mehta', city: 'New Delhi', bio: '', vibe_name: 'Easy Roamer', vibe_available: true, vibe_match_score: 74, vibe_match_label: 'Good vibe match' }, { id: 'demo-user-4', name: 'Maya Kapoor', city: 'New Delhi', bio: '', vibe_name: '', vibe_available: false, vibe_match_score: null, vibe_match_label: 'Complete today’s vibe to see a match' }, { id: 'demo-user-5', name: 'Dev Malhotra', city: 'New Delhi', bio: '', vibe_name: 'Night Mover', vibe_available: true, vibe_match_score: 61, vibe_match_label: 'Good vibe match' }].filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase())),
  listFriends: async () => [],
  createFriendRequest: async (userId) => ({ id: `friend-${userId}`, user_id: userId, name: userId, status: 'pending' }),
  createGathering: async (name, memberIds = []) => ({ id: `gathering-${Date.now()}`, name, status: 'gathering', wheel_owner_id: 'demo-user', members: [{ user_id: 'demo-user', role: 'owner', invite_status: 'accepted' }, ...memberIds.map((user_id) => ({ user_id, role: 'member', invite_status: 'pending' }))] }),
  getGathering: async (gatheringId) => ({ id: gatheringId, name: 'Tonight together', status: 'gathering', wheel_owner_id: 'demo-user', members: [{ user_id: 'demo-user', role: 'owner', invite_status: 'accepted' }] }),
  addGatheringMember: async () => undefined,
  decideGatheringInvite: async (gatheringId, userId, status) => ({ gathering_id: gatheringId, user_id: userId, invite_status: status }),
  requestWheel: async (gatheringId) => ({ id: `wheel-${Date.now()}`, gathering_id: gatheringId, status: 'pending' }),
  listWheelRequests: async () => [],
  decideWheel: async (gatheringId, status) => ({ gathering_id: gatheringId, status }),
  saveGatheringSkeleton: async (gatheringId, payload) => ({ gathering_id: gatheringId, skeleton: payload }),
  getGatheringSkeleton: async () => ({ members: [], complete: false }),
  mergeGatheringSkeleton: async (gatheringId) => ({ gathering_id: gatheringId, merged: {} }),
  listGatheringProposals: async () => [],
  createGatheringProposal: async (gatheringId, kind, payload) => ({ id: `proposal-${Date.now()}`, gathering_id: gatheringId, kind, payload, status: 'pending' }),
  decideGatheringProposal: async (gatheringId, proposalId, status) => ({ id: proposalId, gathering_id: gatheringId, kind: 'room', payload: {}, status }),
  saveProfile: async (profile) => profile,
  deleteAccount: async () => ({ deleted: true, message: 'Local account data reset.' }),
  lockPlan: async () => undefined,
  getPrivacy: async () => ({ ...demoPrivacy, visibility: { ...demoPrivacy.visibility } }),
  savePrivacy: async (settings) => { demoPrivacy = { ...settings, visibility: { ...settings.visibility } }; if (!settings.location_sharing) Object.keys(demoPlanConsents).forEach((key) => { demoPlanConsents[key] = false; }); return { ...demoPrivacy, visibility: { ...demoPrivacy.visibility } }; },
  getPlanLocationConsent: async (planId) => ({ approved: demoPrivacy.location_sharing && Boolean(demoPlanConsents[planId]) }),
  savePlanLocationConsent: async (planId, approved) => { if (approved && !demoPrivacy.location_sharing) throw new Error("Enable per-plan location sharing in privacy settings first"); demoPlanConsents[planId] = approved; return { approved }; },
  submitReport: async (_targetId, _reason) => ({ id: `demo-report-${++demoReportSequence}`, status: 'received' }),
  blockUser: async (targetId) => { demoBlockedUsers.add(targetId); return { blocked: true }; },
  unblockUser: async (targetId) => { demoBlockedUsers.delete(targetId); return { blocked: false }; },
  getBlockedUsers: async () => [...demoBlockedUsers].sort(),
  listMutedUsers: async () => [],
  muteUser: async () => ({ muted: true }),
  unmuteUser: async () => ({ muted: false }),
  listSavedVenues: async () => [],
  saveVenue: async (venueId) => [venueId],
  unsaveVenue: async () => [],
  listStories: async () => [],
  uploadStory: async (uri, mediaType, caption) => ({ id: `demo-story-${Date.now()}`, author_id: 'demo-user', author_name: 'You', media_url: uri, media_type: mediaType, caption, visibility: 'friends', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString() }),
  deleteStory: async () => undefined,
  listPosts: async () => [],
  createPost: async (input) => ({ id: `demo-post-${Date.now()}`, author_id: 'demo-user', author_name: 'You', room_id: input.room_id, title: input.title, caption: input.caption ?? '', visibility: input.visibility ?? 'friends', sealed: input.sealed ?? true, media: (input.media_urls ?? []).map((media_url, sort_order) => ({ id: `demo-post-media-${sort_order}`, media_url, sort_order })), likes: 0, comments: 0, liked: false, created_at: new Date().toISOString() }),
  likePost: async (postId) => ({ post_id: postId, liked: true, likes: 1 }),
  listPostComments: async () => [],
  addPostComment: async (postId, body) => ({ id: `demo-comment-${Date.now()}`, post_id: postId, user_id: 'demo-user', user_name: 'You', body, created_at: new Date().toISOString() }),
  deletePostComment: async () => undefined,
  listMusic: async () => [
    { track_id: 'midnight-city', title: 'Midnight City', artist: 'M83' },
    { track_id: 'sunset-lover', title: 'Sunset Lover', artist: 'Petit Biscuit' },
    { track_id: 'electric-feel', title: 'Electric Feel', artist: 'MGMT' },
    { track_id: 'sky-full-of-stars', title: 'A Sky Full of Stars', artist: 'Coldplay' },
  ],
  getRoomMusic: async () => null,
  setRoomMusic: async (_roomId, track) => track,
  likeRoom: async (roomId) => ({ room_id: roomId, liked: true, likes: 1 }),
  updateRoomPresence: async (roomId, stopIndex, relativeOffset) => ({ room_id: roomId, user_id: 'demo-user', stop_index: stopIndex, relative_offset: relativeOffset }),
  getRoomTrajectory: async (roomId) => ({ room_id: roomId, items: [] }),
  subscribeRoom: () => () => undefined,
};

export function createApiService(baseUrl: string): Service {
  const sessionStorageKey = `shuffl.api-session:${baseUrl}`;
  const authStorageKey = `shuffl.auth-token:${baseUrl}`;
  const refreshStorageKey = `shuffl.refresh-token:${baseUrl}`;
  let sessionId: string | undefined = (() => {
    try {
      return typeof localStorage === "undefined" ? undefined : localStorage.getItem(sessionStorageKey) ?? undefined;
    } catch {
      return undefined;
    }
  })();
  let authToken: string | undefined;
  let refreshToken: string | undefined;
  const isWeb = typeof localStorage !== "undefined";
  // Native builds do not provide localStorage. Load the bearer token from
  // SecureStore before the first protected request, otherwise a valid login
  // can still look signed out on Messages and Custom Outing.
  const authTokenReady = (async () => {
    try {
      if (isWeb) {
        authToken = typeof localStorage === "undefined"
          ? undefined
          : localStorage.getItem(authStorageKey) ?? undefined;
        refreshToken = typeof localStorage === "undefined"
          ? undefined
          : localStorage.getItem(refreshStorageKey) ?? undefined;
      } else {
        const store = await getSecureStore();
        authToken = (await store.getItemAsync(authStorageKey)) ?? undefined;
        refreshToken = (await store.getItemAsync(refreshStorageKey)) ?? undefined;
      }
    } catch {
      authToken = undefined;
    }
  })();
  let sessionPromise: Promise<void> | undefined;
  const ensureSession = async () => {
    if (sessionId) return;
    if (!sessionPromise) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      sessionPromise = fetch(`${baseUrl}/v1/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ client_id: `mobile-${Date.now().toString(36)}` }),
        signal: controller.signal,
      }).then(async (response) => {
        if (!response.ok) throw new Error(`SHFFL session ${response.status}`);
        const payload = (await response.json()) as { id?: string };
        if (!payload.id) throw new Error("SHFFL session response was invalid.");
        sessionId = payload.id;
        try {
          if (typeof localStorage !== "undefined") localStorage.setItem(sessionStorageKey, payload.id);
        } catch {
          // Native builds keep the session in memory until secure auth storage is added.
        }
      }).finally(() => {
        clearTimeout(timeout);
        sessionPromise = undefined;
      });
    }
    await sessionPromise;
  };
  const request = async (path: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    let lastError: unknown;
    let refreshed = false;
    await authTokenReady;
    if (path !== "/v1/sessions") await ensureSession();
    for (let attempt = 0; attempt < (method === 'GET' ? 2 : 2); attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const headers = new Headers(init?.headers);
        headers.set('Content-Type', 'application/json');
        headers.set('ngrok-skip-browser-warning', 'true');
        if (sessionId) headers.set('X-Session-Id', sessionId);
        if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
        const response = await fetch(`${baseUrl}${path}`, {
          headers,
          ...init,
          signal: controller.signal,
        });
        if (response.status === 401 && refreshToken && !refreshed && path !== "/v1/auth/refresh") {
          refreshed = true;
          try {
            const refreshResponse = await fetch(`${baseUrl}/v1/auth/refresh`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Session-Id": sessionId ?? "",
                "ngrok-skip-browser-warning": "true",
              },
              body: JSON.stringify({ refresh_token: refreshToken }),
            });
            if (!refreshResponse.ok) throw new Error("Refresh token rejected");
            const refreshedSession = await refreshResponse.json() as { access_token?: string; refresh_token?: string };
            if (!refreshedSession.access_token) throw new Error("Refresh response was invalid");
            await persistAuthTokens(refreshedSession.access_token, refreshedSession.refresh_token ?? refreshToken);
            continue;
          } catch {
            await clearAuthTokens();
          }
        }
        if (!response.ok) {
          if (method === 'GET' && response.status >= 500 && attempt === 0) continue;
          let detail = '';
          try {
            const errorPayload = await response.clone().json() as { detail?: unknown };
            detail = typeof errorPayload.detail === 'string' ? errorPayload.detail : '';
          } catch {
            // Keep the status fallback when the server did not return JSON.
          }
          throw new Error(response.status >= 500 ? 'SHFFL server is temporarily unavailable.' : detail || `SHFFL API ${response.status}`);
        }
        return response.json() as Promise<Record<string, unknown>>;
      } catch (cause) {
        lastError = cause;
        if (method !== 'GET' || attempt > 0) break;
      } finally {
        clearTimeout(timeout);
      }
    }
    if (lastError instanceof Error && lastError.name !== 'AbortError' && lastError.name !== 'TypeError' && lastError.message !== 'Failed to fetch') {
      // Preserve server responses (including useful auth details) so the UI can
      // distinguish invalid credentials from a real network outage.
      throw lastError;
    }
    if (lastError instanceof Error && lastError.name === 'AbortError') throw new Error('SHFFL request timed out. Check your connection and retry.');
    throw new Error('SHFFL is offline or unreachable. Check your connection and retry.');
  };
  const uploadStory = async (uri: string, mediaType: 'image' | 'video', caption: string) => {
    await authTokenReady;
    await ensureSession();
    const form = new FormData();
    const extension = mediaType === 'video' ? 'mp4' : 'jpg';
    if (isWeb) {
      const response = await fetch(uri);
      const blob = await response.blob();
      form.append('file', blob, `story.${extension}`);
    } else {
      form.append('file', { uri, name: `story.${extension}`, type: mediaType === 'video' ? 'video/mp4' : 'image/jpeg' } as unknown as Blob);
    }
    const uploadHeaders = new Headers({ 'ngrok-skip-browser-warning': 'true' });
    if (sessionId) uploadHeaders.set('X-Session-Id', sessionId);
    if (authToken) uploadHeaders.set('Authorization', `Bearer ${authToken}`);
    const uploadResponse = await fetch(`${baseUrl}/v1/stories/upload`, { method: 'POST', headers: uploadHeaders, body: form });
    if (!uploadResponse.ok) throw new Error(`SHFFL API ${uploadResponse.status}`);
    const uploaded = await uploadResponse.json() as { media_url: string; media_type: 'image' | 'video' };
    const created = await request('/v1/stories', { method: 'POST', body: JSON.stringify({ media_url: uploaded.media_url, media_type: uploaded.media_type, caption, visibility: 'friends' }) });
    return created as unknown as StoryRecord;
  };
  const persistAuthTokens = async (token: string, nextRefreshToken?: string) => {
    authToken = token;
    if (nextRefreshToken) refreshToken = nextRefreshToken;
    try {
      if (isWeb) {
        localStorage.setItem(authStorageKey, token);
        if (nextRefreshToken) localStorage.setItem(refreshStorageKey, nextRefreshToken);
      } else {
        const store = await getSecureStore();
        await store.setItemAsync(authStorageKey, token);
        if (nextRefreshToken) await store.setItemAsync(refreshStorageKey, nextRefreshToken);
      }
    } catch {
      // Keep the in-memory token for this run if secure storage is unavailable.
    }
  };
  const clearAuthTokens = async () => {
    authToken = undefined;
    refreshToken = undefined;
    try {
      if (isWeb) {
        localStorage.removeItem(authStorageKey);
        localStorage.removeItem(refreshStorageKey);
      } else {
        const store = await getSecureStore();
        await store.deleteItemAsync(authStorageKey);
        await store.deleteItemAsync(refreshStorageKey);
      }
    } catch {
      // Logout still clears the current in-memory session.
    }
  };
  const toVenue = (value: unknown): VenueCard => {
    const item = (value ?? {}) as Record<string, unknown>;
    const rawScores = (item.scores ?? {}) as Record<string, number>;
    const readScore = (upper: string, lower: string) => rawScores[upper] ?? rawScores[lower] ?? 50;
    const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
    return {
      id: item.id ? String(item.id) : undefined,
      google_place_id: item.google_place_id ? String(item.google_place_id) : undefined,
      google_lookup_url: item.google_lookup_url ? String(item.google_lookup_url) : undefined,
      official_url: item.official_url ? String(item.official_url) : undefined,
      address: item.address ? String(item.address) : undefined,
      website_url: item.website_url ? String(item.website_url) : undefined,
      menu_url: item.menu_url ? String(item.menu_url) : undefined,
      social_urls: Array.isArray(item.social_urls) ? item.social_urls.map(String) : [],
      tags,
      rating: typeof item.rating === 'number' ? item.rating : undefined,
      review_count: typeof item.review_count === 'number' ? item.review_count : undefined,
      photos: Array.isArray(item.photos) ? item.photos.map(String) : [],
      selectable: item.selectable !== false,
      admission_badge: item.admission_badge ? String(item.admission_badge) : undefined,
      eligibility_status: item.eligibility_status ? String(item.eligibility_status) : undefined,
      hours_mode: item.hours_mode ? String(item.hours_mode) : undefined,
      match_distance: typeof item.match_distance === 'number' ? item.match_distance : undefined,
      live: (item.live as Record<string, unknown> | null | undefined) ?? null,
      name: String(item.name ?? item.display_name ?? 'SHFFL venue'),
      type: String(item.type ?? 'venue'),
      area: String(item.area ?? item.city ?? 'Delhi NCR'),
      tag: String(item.manual_vibe ?? tags[0] ?? 'A place to make the night yours'),
      color: String(item.color ?? '#24E0FF'),
      scores: { FOOD: readScore('FOOD', 'food'), LIVE: readScore('LIVE', 'live_music'), POL: readScore('POL', 'politics'), LATE: readScore('LATE', 'late'), SCEN: readScore('SCEN', 'scene'), NOV: readScore('NOV', 'novelty'), HERIT: readScore('HERIT', 'heritage'), GAMES: readScore('GAMES', 'games') },
    };
  };
  return {
    mode: 'api',
    register: async (email, password, name = '') => {
      const result = await request('/v1/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) });
      await persistAuthTokens(String(result.access_token), result.refresh_token ? String(result.refresh_token) : undefined);
      return result as unknown as AuthSession;
    },
    login: async (email, password) => {
      const result = await request('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await persistAuthTokens(String(result.access_token), result.refresh_token ? String(result.refresh_token) : undefined);
      return result as unknown as AuthSession;
    },
    loginWithGoogle: async (idToken) => {
      const result = await request('/v1/auth/google', { method: 'POST', body: JSON.stringify({ id_token: idToken }) });
      await persistAuthTokens(String(result.access_token), result.refresh_token ? String(result.refresh_token) : undefined);
      return result as unknown as AuthSession;
    },
    getAuthUser: async () => await request('/v1/auth/me') as unknown as AuthUser,
    checkUsername: async (username) => await request('/v1/onboarding/username-availability', { method: 'POST', body: JSON.stringify({ username }) }) as { available: boolean; reason?: string | null },
    requestPhoneOtp: async (phone) => await request('/v1/onboarding/phone/request', { method: 'POST', body: JSON.stringify({ phone }) }) as PhoneOtpResult,
    verifyPhoneOtp: async (phone, code) => await request('/v1/onboarding/phone/verify', { method: 'POST', body: JSON.stringify({ phone, code }) }) as { verified: boolean; phone: string },
    logout: async () => {
      try { await request('/v1/auth/logout', { method: 'POST' }); } finally {
        await clearAuthTokens();
      }
    },
    getDiscovery: async () => {
      const result = await request('/v1/discovery');
      return Array.isArray(result.items) ? result.items.map(toVenue) : [];
    },
    getReferenceData: async () => await request('/v1/reference-data') as unknown as FullFlowReferenceData,
    getVenue: async (venueId) => await request(`/v1/venues/${encodeURIComponent(venueId)}`) as unknown as VenueDetail,
    getLiveVenue: async (venueId) => {
      const result = await request(`/v1/venues/${encodeURIComponent(venueId)}/live`);
      return (result.google_live as Record<string, unknown> | undefined) ?? {};
    },
    getStopOptions: async (target, options = {}) => {
      const params = new URLSearchParams(Object.entries({ ...target, city: options.city ?? '', area: options.area ?? '', limit: String(options.limit ?? 10), include_live: String(options.includeLive ?? true) }).filter(([, value]) => value !== undefined && value !== ''));
      const result = await request(`/v1/venues/stop-options?${params.toString()}`);
      return Array.isArray(result.items) ? result.items.map(toVenue) : [];
    },
    completeAssessment: async (payload) => {
      await request('/v1/assessment/complete', { method: 'POST', body: JSON.stringify(payload) });
    },
    getAssessmentStatus: async () => await request('/v1/assessment/status') as { server_now: string; reset_at: string; vibe_available: boolean; running_night: boolean },
    saveSkeleton: async (payload) => await request('/v1/skeletons', { method: 'POST', body: JSON.stringify(payload) }) as unknown as SkeletonRecord,
    getLatestSkeleton: async () => {
      const result = await request('/v1/skeletons/latest');
      return (result.skeleton as SkeletonRecord | null) ?? null;
    },
    // Final-flow night vocabulary uses /v2 during the migration window. The
    // backend keeps /v1/plans readable for older clients and fixtures.
    createSelectedPlan: async (input) => {
      const result = await request('/v2/nights', { method: 'POST', body: JSON.stringify(input) });
      return {
        id: String(result.id),
        style: String(result.style ?? input.title),
        stops: Array.isArray(result.stops) ? result.stops.map(String) : [],
        chemistry: result.chemistry as Record<string, unknown> | undefined,
      };
    },
    updatePlanStops: async (planId, stops) => {
      const result = await request(`/v2/nights/${encodeURIComponent(planId)}/stops`, { method: 'PATCH', body: JSON.stringify({ stops }) });
      return { id: String(result.id), style: String(result.style ?? 'Your night'), stops: Array.isArray(result.stops) ? result.stops.map(String) : [], chemistry: result.chemistry as Record<string, unknown> | undefined, locked: Boolean(result.locked), selected_stops: result.selected_stops as SelectedPlanStop[] | undefined };
    },
    getPlan: async (planId) => await request(`/v2/nights/${encodeURIComponent(planId)}`) as GeneratedPlan & { locked?: boolean; selected_stops?: SelectedPlanStop[] },
    listPlans: async () => (await request('/v2/nights')).items as Array<GeneratedPlan & { locked?: boolean; selected_stops?: SelectedPlanStop[]; title?: string; duration_hours?: number }>,
    generatePlan: async (input) => {
      const result = await request('/v2/nights/generate', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const stops = Array.isArray(result.venues)
        ? result.venues.map((venue) => {
            const item = venue as Record<string, unknown>;
            return `${String(item.name ?? 'Venue')} · ${String(item.area ?? 'New Delhi')}`;
          })
        : [];
      return {
        id: String(result.id),
        style: String(result.style ?? 'Settle Then Roam'),
        stops,
        chemistry: result.chemistry as Record<string, unknown> | undefined,
      };
    },
    createRoom: async (title, members = []) => {
      const result = await request('/v1/rooms', {
        method: 'POST',
        body: JSON.stringify({ title, member_ids: members, visibility: 'private' }),
      });
      return result as RoomRecord;
    },
    hostRoom: async (roomId, planId) => {
      const path = `/v1/rooms/${encodeURIComponent(roomId)}/host?plan_id=${encodeURIComponent(planId)}`;
      const result = await request(path, { method: 'POST' });
      return result as RoomRecord;
    },
    closeRoom: async (roomId) => await request(`/v1/rooms/${encodeURIComponent(roomId)}`, { method: 'PATCH', body: JSON.stringify({ status: 'closed' }) }) as RoomRecord,
    listHostedRooms: async () => (await request('/v1/rooms?status=hosted')).items as RoomRecord[],
    getRoomDiscovery: async (filters = {}) => await request(`/v1/rooms/discovery?${new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)])).toString()}`) as DiscoveryResult,
    schedulePlan: async (planId, schedule) => await request(`/v1/plans/${encodeURIComponent(planId)}/schedule`, { method: 'PUT', body: JSON.stringify(schedule) }) as GeneratedPlan & RoomSchedule,
    setRoomArt: async (roomId, art) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/art`, { method: 'PUT', body: JSON.stringify(art) }),
    uploadRoomArt: async (roomId, uri, crop = {}) => {
      const image = await fetch(uri);
      const blob = await image.blob();
      const intent = await request('/v1/media/upload-intent', { method: 'POST', body: JSON.stringify({ kind: 'room_art', content_type: blob.type || 'image/jpeg', byte_size: blob.size }) }) as { asset: MediaAsset; upload_url: string | null; storage_configured: boolean };
      if (!intent.upload_url) throw new Error('Room-art storage is not configured. Choose a bundled preset instead.');
      const uploaded = await fetch(intent.upload_url, { method: 'PUT', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob });
      if (!uploaded.ok) throw new Error('Room-art upload failed.');
      await request(`/v1/media/${encodeURIComponent(intent.asset.id)}/complete`, { method: 'POST' });
      return request(`/v1/rooms/${encodeURIComponent(roomId)}/art`, { method: 'PUT', body: JSON.stringify({ media_id: intent.asset.id, crop }) });
    },
    createMediaUploadIntent: async (input) => await request('/v1/media/upload-intent', { method: 'POST', body: JSON.stringify(input) }) as { asset: MediaAsset; upload_url: string | null; storage_configured: boolean },
    completeMediaUpload: async (mediaId) => await request(`/v1/media/${encodeURIComponent(mediaId)}/complete`, { method: 'POST' }) as MediaAsset,
    deleteMedia: async (mediaId) => { await request(`/v1/media/${encodeURIComponent(mediaId)}`, { method: 'DELETE' }); },
    getRoomCallToken: async (roomId) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/call-token`, { method: 'POST' }) as CallSession,
    leaveRoomCall: async (roomId, callId) => { await request(`/v1/rooms/${encodeURIComponent(roomId)}/call/${encodeURIComponent(callId)}/leave`, { method: 'POST' }); },
    getRoomEligibility: async (roomId, scores) => await request('/v1/rooms/join-eligibility', { method: 'POST', body: JSON.stringify({ room_id: roomId, scores }) }) as RoomFit,
    requestToJoin: async (roomId, memberId, note = '', scores = {}) => await request('/v1/rooms/join-requests', { method: 'POST', body: JSON.stringify({ room_id: roomId, member_id: memberId, note, scores }) }) as JoinRequestRecord,
    getJoinRequests: async (roomId, status = 'pending') => (await request(`/v1/rooms/${encodeURIComponent(roomId)}/join-requests?status=${status}`)).items as JoinRequestRecord[],
    decideJoinRequest: async (roomId, requestId, status) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/join-requests/${encodeURIComponent(requestId)}/decision`, { method: 'POST', body: JSON.stringify({ status }) }) as { request: JoinRequestRecord; room: RoomRecord; plan_frozen: boolean },
    createCapsule: async (roomId, memberIds) => await request('/v1/capsules', { method: 'POST', body: JSON.stringify({ room_id: roomId, member_ids: memberIds }) }) as unknown as CapsuleRecord,
    getCapsule: async (capsuleId) => await request(`/v1/capsules/${encodeURIComponent(capsuleId)}`) as unknown as CapsuleRecord,
    approveCapsule: async (capsuleId, memberId, approved) => await request(`/v1/capsules/${encodeURIComponent(capsuleId)}/approvals`, { method: 'POST', body: JSON.stringify({ member_id: memberId, approved }) }) as unknown as CapsuleRecord,
    createRoomInvite: async (roomId) => await request(`/v2/nights/${encodeURIComponent(roomId)}/invites`, { method: 'POST' }) as { room_id: string; night_id: string; invite_token: string; invite_url: string },
    inviteToRoom: async (roomId, targetUserId) => await request(`/v2/nights/${encodeURIComponent(roomId)}/member-invites`, { method: 'POST', body: JSON.stringify({ target_user_id: targetUserId }) }) as JoinRequestRecord,
    decideRoomInvite: async (roomId, requestId, status) => await request(`/v2/nights/${encodeURIComponent(roomId)}/member-invites/${encodeURIComponent(requestId)}/decision`, { method: 'POST', body: JSON.stringify({ status }) }) as { request: JoinRequestRecord; room: RoomRecord },
    listRoomProposals: async (roomId) => (await request(`/v1/rooms/${encodeURIComponent(roomId)}/proposals`)).items as GatheringProposal[],
    createRoomProposal: async (roomId, kind, payload) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/proposals`, { method: 'POST', body: JSON.stringify({ kind, payload }) }) as GatheringProposal,
    decideRoomProposal: async (roomId, proposalId, status) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/proposals/${encodeURIComponent(proposalId)}/decision`, { method: 'POST', body: JSON.stringify({ status }) }) as GatheringProposal,
    joinRoomByInvite: async (inviteToken) => await request('/v2/nights/join-by-invite', { method: 'POST', body: JSON.stringify({ invite_token: inviteToken }) }) as unknown as RoomRecord,
    listConversations: async () => (await request('/v1/conversations')).items as ConversationRecord[],
    createDirectConversation: async (targetUserId) => await request('/v1/conversations/direct', { method: 'POST', body: JSON.stringify({ target_user_id: targetUserId }) }) as ConversationRecord,
    sendChatMessage: async (conversationId, body) => await request('/v1/conversations/messages', { method: 'POST', body: JSON.stringify({ conversation_id: conversationId, body }) }) as unknown as ChatMessage,
    markConversationRead: async (conversationId) => { await request(`/v1/conversations/${encodeURIComponent(conversationId)}/read`, { method: 'POST' }); },
    listNotifications: async (unreadOnly = false, roomId) => (await request(`/v1/notifications?unread_only=${String(unreadOnly)}${roomId ? `&room_id=${encodeURIComponent(roomId)}` : ''}`)).items as NotificationRecord[],
    markNotificationRead: async (notificationId) => await request(`/v1/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'POST' }) as unknown as NotificationRecord,
    getProfile: async () => await request('/v1/profiles/me') as unknown as ProfileRecord,
    listPeople: async (query = '') => {
      const result = await request(`/v1/people?${new URLSearchParams({ q: query, limit: '24' }).toString()}`);
      return Array.isArray(result.items) ? result.items as PersonRecord[] : [];
    },
    listFriends: async () => (await request('/v1/friends')).items as FriendRecord[],
    createFriendRequest: async (userId) => await request('/v1/friends/requests', { method: 'POST', body: JSON.stringify({ user_id: userId }) }) as unknown as FriendRecord,
    createGathering: async (name, memberIds = []) => await request('/v1/gatherings', { method: 'POST', body: JSON.stringify({ name, member_ids: memberIds }) }) as unknown as GatheringRecord,
    getGathering: async (gatheringId) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}`) as unknown as GatheringRecord,
    addGatheringMember: async (gatheringId, userId) => { await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/members`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }); },
    decideGatheringInvite: async (gatheringId, userId, status) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/invites/${encodeURIComponent(userId)}/decision`, { method: 'POST', body: JSON.stringify({ status }) }),
    requestWheel: async (gatheringId) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/wheel/request`, { method: 'POST' }),
    listWheelRequests: async (gatheringId) => (await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/wheel/requests`)).items as WheelRequest[],
    decideWheel: async (gatheringId, status) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/wheel/decision`, { method: 'POST', body: JSON.stringify({ status }) }),
    saveGatheringSkeleton: async (gatheringId, payload) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/skeletons`, { method: 'POST', body: JSON.stringify(payload) }),
    getGatheringSkeleton: async (gatheringId) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/skeleton`),
    mergeGatheringSkeleton: async (gatheringId) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/skeleton/merge`, { method: 'POST' }),
    listGatheringProposals: async (gatheringId) => (await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/proposals`)).items as GatheringProposal[],
    createGatheringProposal: async (gatheringId, kind, payload) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/proposals`, { method: 'POST', body: JSON.stringify({ kind, payload }) }) as GatheringProposal,
    decideGatheringProposal: async (gatheringId, proposalId, status) => await request(`/v1/gatherings/${encodeURIComponent(gatheringId)}/proposals/${encodeURIComponent(proposalId)}/decision`, { method: 'POST', body: JSON.stringify({ status }) }) as GatheringProposal,
    saveProfile: async (profile) => await request('/v1/profiles/me', { method: 'PATCH', body: JSON.stringify(profile) }) as unknown as ProfileRecord,
    deleteAccount: async () => await request('/v1/account', { method: 'DELETE' }) as { deleted: boolean; message: string },
    lockPlan: async (planId) => {
      await request(`/v2/nights/${encodeURIComponent(planId)}/lock`, { method: 'POST' });
    },
    getPrivacy: async () => {
      const result = await request('/v1/privacy');
      return { ...defaultPrivacy, ...result, visibility: { ...defaultPrivacy.visibility, ...(result.visibility as Record<string, PrivacySettings['visibility'][string]> | undefined) } } as PrivacySettings;
    },
    savePrivacy: async (settings) => {
      const result = await request('/v1/privacy', { method: 'POST', body: JSON.stringify(settings) });
      return { ...defaultPrivacy, ...(result.settings as Partial<PrivacySettings>), visibility: { ...defaultPrivacy.visibility, ...((result.settings as PrivacySettings | undefined)?.visibility ?? {}) } };
    },
    getPlanLocationConsent: async (planId) => await request(
      "/v1/plans/" + encodeURIComponent(planId) + "/location-consent",
    ) as PlanLocationConsent,
    savePlanLocationConsent: async (planId, approved) => await request(
      "/v1/plans/" + encodeURIComponent(planId) + "/location-consent",
      { method: "POST", body: JSON.stringify({ approved }) },
    ) as PlanLocationConsent,
    submitReport: async (targetId, reason) => await request('/v1/reports', { method: 'POST', body: JSON.stringify({ target_id: targetId, reason }) }) as SafetyReport,
    blockUser: async (targetId) => await request('/v1/blocks', { method: 'POST', body: JSON.stringify({ target_id: targetId }) }) as SafetyAction,
    unblockUser: async (targetId) => await request('/v1/blocks/' + encodeURIComponent(targetId), { method: 'DELETE' }) as SafetyAction,
    getBlockedUsers: async () => (await request('/v1/blocks')).items as string[],
    listMutedUsers: async () => (await request('/v1/mutes')).items as string[],
    muteUser: async (targetId) => await request('/v1/mutes', { method: 'POST', body: JSON.stringify({ target_id: targetId }) }) as { muted: boolean },
    unmuteUser: async (targetId) => await request('/v1/mutes/' + encodeURIComponent(targetId), { method: 'DELETE' }) as { muted: boolean },
    listSavedVenues: async () => (await request('/v1/saved-venues')).items as string[],
    saveVenue: async (venueId) => (await request(`/v1/saved-venues/${encodeURIComponent(venueId)}`, { method: 'POST' })).items as string[],
    unsaveVenue: async (venueId) => (await request(`/v1/saved-venues/${encodeURIComponent(venueId)}`, { method: 'DELETE' })).items as string[],
    listStories: async () => (await request('/v1/stories')).items as StoryRecord[],
    uploadStory,
    deleteStory: async (storyId) => { await request(`/v1/stories/${encodeURIComponent(storyId)}`, { method: 'DELETE' }); },
    listPosts: async (older = false) => (await request(`/v1/posts?older=${String(older)}`)).items as PostRecord[],
    createPost: async (input) => await request('/v1/posts', { method: 'POST', body: JSON.stringify(input) }) as PostRecord,
    likePost: async (postId) => await request(`/v1/posts/${encodeURIComponent(postId)}/like`, { method: 'POST' }) as { post_id: string; liked: boolean; likes: number },
    listPostComments: async (postId) => (await request(`/v1/posts/${encodeURIComponent(postId)}/comments`)).items as PostComment[],
    addPostComment: async (postId, body) => await request(`/v1/posts/${encodeURIComponent(postId)}/comments`, { method: 'POST', body: JSON.stringify({ body }) }) as PostComment,
    deletePostComment: async (commentId) => { await request(`/v1/posts/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }); },
    listMusic: async () => (await request('/v1/music')).items as MusicTrack[],
    getRoomMusic: async (roomId) => (await request(`/v1/rooms/${encodeURIComponent(roomId)}/music`)).track as MusicTrack | null,
    setRoomMusic: async (roomId, track) => (await request(`/v1/rooms/${encodeURIComponent(roomId)}/music`, { method: 'PATCH', body: JSON.stringify(track) })).track as MusicTrack,
    likeRoom: async (roomId) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/like`, { method: 'POST' }) as { room_id: string; liked: boolean; likes: number },
    updateRoomPresence: async (roomId, stopIndex, relativeOffset) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/presence`, { method: 'POST', body: JSON.stringify({ stop_index: stopIndex, relative_offset: relativeOffset }) }),
    getRoomTrajectory: async (roomId) => await request(`/v1/rooms/${encodeURIComponent(roomId)}/trajectory`) as { room_id: string; items: Array<Record<string, unknown>> },
    subscribeRoom: (roomId, onUpdate) => {
      let socket: WebSocket | undefined;
      void authTokenReady.then(() => {
        const wsBase = baseUrl.replace(/^http/, 'ws');
        const query = authToken ? `?access_token=${encodeURIComponent(authToken)}` : '';
        socket = new WebSocket(`${wsBase}/v1/ws/rooms/${encodeURIComponent(roomId)}${query}`);
        socket.onmessage = (event) => { try { onUpdate(JSON.parse(event.data) as Record<string, unknown>); } catch { /* ignore malformed snapshots */ } };
      });
      return () => socket?.close();
    },
  };
}

const apiServiceCache = new Map<string, Service>();

export function getService(): Service {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  // Expo web runs on the same machine as the API during local development.
  // Keep the LAN URL for phones, but avoid a browser CORS/firewall failure locally.
  const runningInBrowser = typeof document !== 'undefined';
  const apiUrl = runningInBrowser && configuredUrl?.includes('10.192.4.139')
    ? 'http://127.0.0.1:8021'
    : configuredUrl;
  if (apiUrl) {
    const cached = apiServiceCache.get(apiUrl);
    if (cached) return cached;
    const service = createApiService(apiUrl);
    apiServiceCache.set(apiUrl, service);
    return service;
  }
  if (process.env.EXPO_PUBLIC_DEMO_MODE?.trim() === '1') return DemoService;
  throw new Error('SHFFL API is not configured. Set EXPO_PUBLIC_API_URL or explicitly enable EXPO_PUBLIC_DEMO_MODE=1 for fixture mode.');
}

export { RELEASE_SCOPE };
  type SecureStoreAdapter = typeof import("./nativeSecureStore");
  let secureStore: SecureStoreAdapter | undefined;
  const getSecureStore = async () => {
    if (!secureStore) {
      secureStore = await import("./nativeSecureStore");
    }
    return secureStore;
  };

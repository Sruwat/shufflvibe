import {
  getService,
  type GeneratedPlan,
  type JoinRequestRecord,
  type RoomRecord,
  type SelectedPlanStop,
} from "./services";

/** Final product vocabulary. The adapter keeps legacy persistence details out of new screens. */
export type Night = GeneratedPlan & { locked?: boolean; selected_stops?: SelectedPlanStop[] };
export type Stop = SelectedPlanStop;
export type Invite = JoinRequestRecord;
export type GuestList = { nightId: string; members: string[] };
export type RunningNight = RoomRecord;

export const finalFlowService = {
  listNights: async (): Promise<Night[]> => getService().listPlans() as Promise<Night[]>,
  getNight: async (nightId: string): Promise<Night> => getService().getPlan(nightId) as Promise<Night>,
  createNight: async (input: { title: string; duration_hours: number; scores: Record<string, number>; stops: Stop[]; chemistry?: Record<string, unknown> }): Promise<Night> =>
    getService().createSelectedPlan(input) as Promise<Night>,
  updateStops: async (nightId: string, stops: Stop[]): Promise<Night> =>
    getService().updatePlanStops(nightId, stops) as Promise<Night>,
  lockNight: async (nightId: string): Promise<void> => getService().lockPlan(nightId),
  discoverNights: async (filters?: Parameters<ReturnType<typeof getService>["getRoomDiscovery"]>[0]) =>
    getService().getRoomDiscovery(filters),
  createInvite: async (nightId: string) => getService().createRoomInvite(nightId),
  invitePerson: async (nightId: string, personId: string): Promise<Invite> => getService().inviteToRoom(nightId, personId),
  acceptInvite: async (nightId: string, inviteId: string): Promise<{ request: Invite; night: RunningNight }> =>
    getService().decideRoomInvite(nightId, inviteId, "accepted").then(({ request, room }) => ({ request, night: room })),
  declineInvite: async (nightId: string, inviteId: string): Promise<{ request: Invite; night: RunningNight }> =>
    getService().decideRoomInvite(nightId, inviteId, "declined").then(({ request, room }) => ({ request, night: room })),
  joinNight: async (inviteToken: string): Promise<RunningNight> => getService().joinRoomByInvite(inviteToken),
  getGuestList: async (nightId: string): Promise<GuestList> => {
    const night = await getService().getPlan(nightId);
    return { nightId, members: (night as Night & { member_ids?: string[] }).member_ids ?? [] };
  },
};

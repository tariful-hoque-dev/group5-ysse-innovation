export type Mode = 'live' | 'drill'
export type Danger = 'drowning' | 'building' | 'medical' | 'trapped' | 'food' | 'other'
/** 0 dry, 1 ankle, 2 knee, 3 waist, 4 chest, 5 roof. null means we do not know. */
export type Water = 0 | 1 | 2 | 3 | 4 | 5 | null
export type LocSource = 'home' | 'gps' | 'landmark' | 'union' | 'none'
export type Channel = 'app' | 'sms' | 'qr' | 'call' | 'volunteer' | 'social' | 'org'
export type Reason = { key: string; points?: number; bn: string; en: string }
export type LatLng = { lat: number; lng: number }

export type Report = {
  id: string
  mode: Mode
  channel: Channel
  raw_text: string
  /** When the person wrote it, by their own phone. */
  created_at: string
  /** When the control room got it. */
  received_at: string
  /** Set when another phone carried it by QR. */
  carried_by: string | null
  sender_name: string | null
  phone: string | null
  household_code: string | null
  people: number | null
  children: number | null
  elderly: number | null
  sick: number | null
  water_level: Water
  danger: Danger | null
  lat: number | null
  lng: number | null
  radius_m: number | null
  loc_source: LocSource
  union_id: string | null
  place_text: string | null
  status: 'saved' | 'linked' | 'review' | 'person' | 'rejected'
  incident_id: string | null
  suggested_incident_id: string | null
  match_score: number | null
  read_by: 'form' | 'rules' | 'gemini' | 'person' | null
  flags: string[]
  text_key: string | null
  device_id: string | null
  /** The organisation that told us, when a person in the control room wrote it down. */
  org_id: string | null
  /** Where the photo lies in the private store. */
  photo_path: string | null
  /** The account that sent it. The server fills this in from the sign-in and never from the form. */
  user_id?: string | null
}

export type IncidentStatus = 'open' | 'assigned' | 'rescued' | 'merged' | 'false'
export type Incident = {
  id: string
  mode: Mode
  code: string
  disaster_type: string
  status: IncidentStatus
  lat: number | null
  lng: number | null
  radius_m: number | null
  loc_source: LocSource
  union_id: string | null
  place_text: string | null
  people: number
  people_known: boolean
  children: number
  elderly: number
  sick: number
  water_level: Water
  danger: Danger
  reliability: number
  reliability_reasons: Reason[]
  verify: 'none' | 'confirmed' | 'no_answer' | 'disputed'
  verified_by: string | null
  verified_at: string | null
  priority: number
  priority_raw: number
  priority_reasons: Reason[]
  previous_priority: number | null
  priority_change: string | null
  report_count: number
  source_count: number
  rescued_count: number
  first_report_at: string
  last_report_at: string
  closed_at: string | null
  merged_into: string | null
  version: number
}

export type Household = {
  id: string
  mode: Mode
  code: string
  head_name: string
  phone: string
  email: string | null
  contact_name: string | null
  contact_phone: string | null
  people: number
  children: number
  elderly: number
  sick: number
  lat: number | null
  lng: number | null
  radius_m: number | null
  union_id: string
  address: string | null
  has_push: boolean
  last_answer: 'safe' | 'help' | 'water' | null
  last_answer_at: string | null
  created_by: string | null
  created_at: string
}

export type Checkin = {
  id: string
  mode: Mode
  household_id: string
  union_id: string
  round_at: string
  /** 'unknown' is honest: e-mail cannot prove that it arrived. */
  delivery: 'unknown' | 'delivered' | 'undelivered'
  answer: 'safe' | 'help' | 'water' | null
  water_level: Water
  answered_at: string | null
  /** 0 asked, 1 asked again, 2 contact called, 3 neighbour asked, 4 needs a visit. */
  step: number
  step_at: string
  note: string | null
}

export type TeamKind = 'boat' | 'truck' | 'ambulance' | 'foot'
export type Team = {
  id: string
  mode: Mode
  name: string
  kind: TeamKind
  capacity: number
  lat: number
  lng: number
  status: 'free' | 'busy' | 'offline'
  phone: string | null
  can_treat: boolean
  org_id?: string | null
  /** An approved volunteer: a team of one, with the choice to share a place or not. */
  person?: boolean | null
  share?: boolean | null
  /** When the phone last told us where it is. */
  seen_at?: string | null
  version: number
}
export type Resource = {
  id: string
  mode: Mode
  kind: 'medkit' | 'ors' | 'lifejacket' | 'water' | 'food' | 'vehicle'
  name: string
  qty: number
  team_id: string | null
  lat: number | null
  lng: number | null
  status: 'ready' | 'out'
  version: number
}
export type Shelter = {
  id: string
  mode: Mode
  name: string
  lat: number
  lng: number
  capacity: number
  occupied: number
  reserved: number
  status: 'open' | 'closed'
  has_medical: boolean
  version: number
}
export type AssignmentStatus = 'approved' | 'on_way' | 'blocked' | 'arrived' | 'done' | 'cancelled'
export type Assignment = {
  id: string
  mode: Mode
  incident_id: string
  team_id: string
  shelter_id: string | null
  people_planned: number
  people_rescued: number | null
  status: AssignmentStatus
  minutes: number
  distance_m: number
  route: [number, number][]
  medkits_reserved: number
  reasons: Reason[]
  /** When the team itself said yes. */
  accepted_at?: string | null
  approved_by: string
  approved_at: string
  updated_at: string
  note: string | null
  version: number
}
export type RoadBlock = {
  id: string
  mode: Mode
  lat: number
  lng: number
  radius_m: number
  affects: 'road' | 'water' | 'both'
  label: string
  marked_by: string
  marked_at: string
  cleared_at: string | null
}
export type WaterLevel = {
  id: string
  mode: Mode
  station: string
  lat: number
  lng: number
  level_m: number
  danger_m: number
  measured_at: string
  source_url: string | null
  entered_by: string
}
export type Link = {
  id: string
  mode: Mode
  incident_id: string
  report_id: string
  score: number | null
  linked_by: string
  linked_at: string
  removed_at: string | null
  removed_by: string | null
}
export type QueueItem = {
  report_id: string
  mode: Mode
  urgent: boolean
  attempts: number
  next_try_at: string
  state: 'waiting' | 'done' | 'person'
  last_error: string | null
  created_at: string
}
export type Sms = {
  id: string
  mode: Mode
  sender: string
  body: string
  received_at: string
  via: 'forwarder' | 'pasted'
  status: 'read' | 'person' | 'repeat' | 'other'
  report_id: string | null
  dedupe_key: string
}
export type AreaStatus = {
  id: string
  mode: Mode
  union_id: string
  asked: number
  answered: number
  delivered: number
  undelivered: number
  unknown: number
  help: number
  score: number | null
  level: 'too_few' | 'calm' | 'check' | 'urgent'
  reasons: Reason[]
  updated_at: string
}
export type Audit = {
  id: string
  mode: Mode
  at: string
  actor: string
  action: string
  target: string | null
  detail: string | null
}

export type Organization = { id: string; mode: Mode; name: string; kind: 'government' | 'ngo' | 'volunteer' | 'fire' | 'medical' | 'other'; phone: string | null; verified: boolean; created_at: string }
/** A message from the control room to everybody. No unions means the whole area. */
export type PublicAlert = { id: string; mode: Mode; level: 'info' | 'watch' | 'danger'; bn: string; en: string | null; union_ids: string[]; source: string | null; created_by: string; created_at: string; ends_at: string; title_bn?: string | null; title_en?: string | null; verified?: boolean | null; source_url?: string | null; steps_bn?: string | null; steps_en?: string | null }
/** An area under water. It is red on the map only when `verified` is true, and it always names its source. */
export type FloodMark = { id: string; mode: Mode; level: 'flooded' | 'watch'; verified: boolean; name: string; lat: number; lng: number; radius_m: number; union_id: string | null; source: string; source_url: string | null; note: string | null; marked_by: string; marked_at: string; ended_at: string | null }
export type Offer = { id: string; mode: Mode; incident_id: string; team_id: string; by_name: string; at: string; state: 'open' | 'used' | 'gone' }
export type Verification = { id: string; mode: Mode; incident_id: string; result: 'confirmed' | 'no_answer' | 'disputed' | 'false'; by_name: string; at: string; note: string | null }

/** One complete picture of a mode. Live and Drill each have their own. */
export type World = {
  mode: Mode
  reports: Report[]
  incidents: Incident[]
  incident_reports: Link[]
  households: Household[]
  checkins: Checkin[]
  teams: Team[]
  resources: Resource[]
  shelters: Shelter[]
  assignments: Assignment[]
  road_blocks: RoadBlock[]
  water_levels: WaterLevel[]
  processing_queue: QueueItem[]
  sms_messages: Sms[]
  area_status: AreaStatus[]
  audit_log: Audit[]
  organizations: Organization[]
  public_alerts: PublicAlert[]
  offers: Offer[]
  verifications: Verification[]
  flood_marks: FloodMark[]
}
export type Table = Exclude<keyof World, 'mode'>
/** Whole rows to write. Applying a patch twice gives the same result. */
export type Patch = { [K in Table]?: World[K] }

export const emptyWorld = (mode: Mode): World => ({
  mode,
  reports: [],
  incidents: [],
  incident_reports: [],
  households: [],
  checkins: [],
  teams: [],
  resources: [],
  shelters: [],
  assignments: [],
  road_blocks: [],
  water_levels: [],
  processing_queue: [],
  sms_messages: [],
  area_status: [],
  audit_log: [],
  organizations: [],
  public_alerts: [],
  offers: [],
  verifications: [],
  flood_marks: [],
})

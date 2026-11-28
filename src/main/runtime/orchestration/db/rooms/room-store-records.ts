export type RoomMode = 'admin' | 'everyone'

export type RoomRow = {
  id: string
  name: string
  mode: RoomMode
  admin_member_id: string | null
  notice: string
  worktree: string
  seq: number
  created_at: string
  updated_at: string
}

export type RoomMemberStatus = 'idle' | 'working' | 'waiting' | 'failed'

export type RoomMemberRow = {
  room_id: string
  member_id: string
  name: string
  is_admin: number
  seen_seq: number
  session_id: string | null
  status: RoomMemberStatus
  status_updated_at: string
  created_at: string
}

export type RoomLogKind =
  | 'lookup'
  | 'resumed'
  | 'cut'
  | 'stopped'
  | 'done'
  | 'failed'
  | 'missed'
  | 'approval'

export type RoomLogRow = {
  room_id: string
  seq: number
  who: string
  member_id: string | null
  text: string
  kind: RoomLogKind | null
  payload: string | null
  created_at: string
}

export type RoomWithMembers = RoomRow & { members: RoomMemberRow[] }

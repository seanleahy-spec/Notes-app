/** The kinds of note you can create. "note" is the original rich-text note. */
export type NoteType = 'note' | 'table' | 'money' | 'list' | 'score' | 'draft' | 'plan'

// ---------- Table ----------
export type ColumnType = 'text' | 'number' | 'date' | 'check'
export interface TableColumn {
  id: string
  name: string
  type: ColumnType
}
export interface TableRow {
  id: string
  cells: Record<string, string | boolean>
}
export interface TableData {
  columns: TableColumn[]
  rows: TableRow[]
  totals: boolean
}

// ---------- Money ----------
export interface MoneyEntry {
  id: string
  date: string // yyyy-MM-dd
  desc: string
  amount: number // positive = in, negative = out
}
export interface MoneyAccount {
  id: string
  name: string
  entries: MoneyEntry[]
}
export interface Debt {
  id: string
  dir: 'owed' | 'owe' // owed = someone owes me; owe = I owe someone
  person: string
  amount: number
  reason: string
  date: string
  settled: boolean
}
/** A savings target, e.g. "$10,000 by Dec 2027". */
export interface SavingsGoal {
  id: string
  name: string
  target: number
  deadline: string // yyyy-MM-dd
  startDate: string // yyyy-MM-dd, when the goal was set
  /** Amount already saved when the goal was set (the pace is measured from here). */
  startAmount: number
  /** Accounts whose balances count towards the goal. Empty = use `contributions`. */
  accountIds: string[]
  contributions: MoneyEntry[]
}

export interface MoneyData {
  currency: string
  accounts: MoneyAccount[]
  debts: Debt[]
  goals?: SavingsGoal[]
}

// ---------- List ----------
export type ListTemplate = 'general' | 'movies' | 'books' | 'places' | 'food'
export interface ListItem {
  id: string
  text: string
  /** false = a plain listed item with no tick box (missing = has a tick box). */
  checkable?: boolean
  done: boolean
  rating: number // 0-5
  note: string
  tag: string
  addedAt: number
}
export interface ListData {
  template: ListTemplate
  items: ListItem[]
  sort: 'added' | 'az'
  /** Whether new items get a tick box (remembered between adds). */
  addCheckable?: boolean
}

// ---------- Scoreboard ----------
export interface ScorePlayer {
  id: string
  name: string
}
export interface ScoreGame {
  id: string
  date: number
  scores: { name: string; total: number }[]
  winner: string
}
/** Which kind of scoreboard. Missing = "general" (older notes); null = not chosen yet. */
export type ScoreMode = 'general' | 'tally' | 'pingpong' | 'darts' | 'minigolf'

export interface TallyState {
  games: { id: string; winnerId: string; date: number }[]
}

export interface PingPongState {
  bestOf: 1 | 3 | 5 | 7
  /** Which player (0 or 1) serves first in game 1. */
  firstServer: 0 | 1
  /** Each game is the list of who won each point (0 or 1). The last game is in play. */
  games: (0 | 1)[][]
  history: { id: string; date: number; winner: string; scores: [number, number][] }[]
}

export interface DartsTurn {
  player: number
  score: number
  bust: boolean
}
export interface DartsState {
  start: 301 | 501
  doubleOut: boolean
  legsToWin: number
  /** Each leg: who threw first and every turn. The last leg is in play. */
  legs: { starter: number; turns: DartsTurn[] }[]
  history: { id: string; date: number; winner: string; legs: number[] }[]
}

export interface MiniGolfState {
  holes: 9 | 18
  /** Max strokes per hole (null = no limit). */
  cap: number | null
  hole: number
  /** playerId -> strokes per hole (null = not played yet). */
  strokes: Record<string, (number | null)[]>
  history: { id: string; date: number; winner: string; totals: { name: string; total: number }[] }[]
}

export interface ScoreData {
  mode?: ScoreMode | null
  players: ScorePlayer[]
  /** One map per round: playerId -> score as typed. (General mode.) */
  rounds: Record<string, string>[]
  lowWins: boolean
  history: ScoreGame[]
  tally?: TallyState
  pingpong?: PingPongState
  darts?: DartsState
  minigolf?: MiniGolfState
}

// ---------- Draft ----------
export interface DraftData {
  to: string
  subject: string
  body: string
  sentAt: number | null
}

// ---------- Plan ----------
export interface PlanStep {
  id: string
  text: string
  done: boolean
  due: string // yyyy-MM-dd or ''
  note: string
  /** Linked calendar event, if the step was added to the calendar. */
  eventId: string | null
}
export interface PlanData {
  steps: PlanStep[]
}

export interface BodyProps<T> {
  data: T
  onChange: (data: T) => void
  /** The note's title (used e.g. when adding plan steps to the calendar). */
  title: string
}

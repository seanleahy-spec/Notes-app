import { differenceInCalendarDays } from 'date-fns'
import type { MoneyData, SavingsGoal } from './types'

export const CURRENCIES = ['AUD', 'AED', 'USD', 'EUR', 'GBP', 'NZD', 'CAD', 'JPY', 'SGD', 'INR']

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-AU', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

export const accountBalance = (entries: { amount: number }[]) => entries.reduce((s, e) => s + e.amount, 0)

export function moneyTotals(d: MoneyData) {
  const accounts = d.accounts.reduce((s, a) => s + accountBalance(a.entries), 0)
  const owed = d.debts.filter((x) => x.dir === 'owed' && !x.settled).reduce((s, x) => s + x.amount, 0)
  const owe = d.debts.filter((x) => x.dir === 'owe' && !x.settled).reduce((s, x) => s + x.amount, 0)
  return { accounts, owed, owe, net: accounts + owed - owe }
}

/** How much has been saved towards a goal right now. */
export function goalSaved(goal: SavingsGoal, data: MoneyData): number {
  if (goal.accountIds.length) {
    return data.accounts.filter((a) => goal.accountIds.includes(a.id)).reduce((s, a) => s + accountBalance(a.entries), 0)
  }
  return accountBalance(goal.contributions)
}

export interface GoalProgress {
  saved: number
  remaining: number
  percent: number
  daysLeft: number
  perMonth: number
  perWeek: number
  /** Where a steady pace would have you by today. */
  expected: number
  /** saved - expected (positive = ahead). */
  versusPace: number
  reached: boolean
  overdue: boolean
}

export function goalProgress(goal: SavingsGoal, data: MoneyData, today = new Date()): GoalProgress {
  const saved = goalSaved(goal, data)
  const remaining = Math.max(0, goal.target - saved)
  const start = new Date(goal.startDate + 'T00:00:00')
  const end = new Date(goal.deadline + 'T00:00:00')
  const totalDays = Math.max(1, differenceInCalendarDays(end, start))
  const elapsed = Math.min(totalDays, Math.max(0, differenceInCalendarDays(today, start)))
  const daysLeft = differenceInCalendarDays(end, today)
  const expected = goal.startAmount + (goal.target - goal.startAmount) * (elapsed / totalDays)
  const left = Math.max(daysLeft, 1)
  return {
    saved,
    remaining,
    percent: goal.target > 0 ? Math.min(100, Math.max(0, (saved / goal.target) * 100)) : 0,
    daysLeft,
    perMonth: remaining / Math.max(left / 30.44, 1 / 30.44),
    perWeek: remaining / Math.max(left / 7, 1 / 7),
    expected,
    versusPace: saved - expected,
    reached: saved >= goal.target,
    overdue: daysLeft < 0 && saved < goal.target,
  }
}

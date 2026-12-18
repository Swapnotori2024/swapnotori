import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import type { FormEvent } from 'react'
import { Activity, ArrowDownLeft, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness, ChartNoAxesCombined, ChevronDown, CircleHelp, Download, FileChartColumn, HandCoins, HeartHandshake, Landmark, LayoutDashboard, LogOut, Menu, Plus, Settings, ShieldCheck, Trash2, Users, WalletCards, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { FirebaseSession } from './lib/firebase'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { firebaseDb, firebaseConfigured } from './lib/firebase'

type TableKey = 'members' | 'monthly_savings' | 'annual_fees' | 'share_registry' | 'payment_accounts' | 'financial_transactions' | 'investments' | 'qard_hasan_loans'
type Metric = { label: string; amount?: number; count?: number; icon: LucideIcon; tone: string; currency?: boolean }
const navigation: { label: string; icon: LucideIcon; section?: string; page: TableKey | 'dashboard' | 'reports' | 'funds' | 'constitution' | 'settings' | 'messages' }[] = [
  { label: 'ড্যাশবোর্ড', icon: LayoutDashboard, page: 'dashboard' },
  { label: 'সদস্য ব্যবস্থাপনা', icon: Users, page: 'members', section: 'প্রতিষ্ঠান' },
  { label: 'সদস্য বার্তা', icon: Bell, page: 'messages' },
  { label: 'পেমেন্ট অ্যাকাউন্ট', icon: Landmark, page: 'payment_accounts' },
  { label: 'মাসিক সঞ্চয়', icon: WalletCards, page: 'monthly_savings' },
  { label: 'বার্ষিক ফি', icon: FileChartColumn, page: 'annual_fees' },
  { label: 'শেয়ার রেজিস্ট্রি', icon: ChartNoAxesCombined, page: 'share_registry' },
  { label: 'আয়–ব্যয়', icon: Activity, page: 'financial_transactions', section: 'হিসাব' },
  { label: 'বিনিয়োগ', icon: BriefcaseBusiness, page: 'investments' },
  { label: 'করযে হাসানা', icon: HandCoins, page: 'qard_hasan_loans' },
  { label: 'খিদমতে খালক', icon: HeartHandshake, page: 'funds' },
  { label: 'রিপোর্ট', icon: ChartNoAxesCombined, page: 'reports' },
  { label: 'গঠনতন্ত্র', icon: BookOpen, page: 'constitution' },
  { label: 'সেটিংস', icon: Settings, page: 'settings' },
]
const fmt = (value: number) => `৳${new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 0 }).format(value)}`
const receiptKey = (value: string) => value.normalize('NFKD').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '')
const logoUrl = `${import.meta.env.BASE_URL}icon.jpg`
const authRedirectUrl = 'https://swapnotori-app.web.app/'
const SUPER_ADMIN_EMAIL = 'swapnotoriapp@gmail.com'
const dateBn = new Intl.DateTimeFormat('bn-BD', { dateStyle: 'long', timeZone: 'Asia/Dhaka' }).format(new Date())
const dhakaDateParts = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Dhaka' }).formatToParts(new Date())
const dhakaPart = (type: 'year' | 'month' | 'day') => dhakaDateParts.find((part) => part.type === type)?.value ?? ''
const todayInDhaka = [dhakaPart('year'), dhakaPart('month'), dhakaPart('day')].join('-')
const currentDhakaMonth = Number(dhakaPart('month'))
const monthName = (n: number) => Number.isInteger(n) && n >= 1 && n <= 12
  ? new Intl.DateTimeFormat('bn-BD', { month: 'short', timeZone: 'Asia/Dhaka' }).format(new Date(2026, n - 1, 1))
  : '—'
const fiscalMonths = [...Array.from({ length: 7 }, (_, i) => i + 6), ...Array.from({ length: 5 }, (_, i) => i + 1)]
const monthSerial = (month: unknown) => (Number(month) + 6) % 12
const fiscalStartYearFor = (year: number, month: number) => month >= 6 ? year : year - 1
const fiscalYearLabel = (startYear: number) => `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}`
const currentFiscalStartYear = fiscalStartYearFor(Number(dhakaPart('year')), currentDhakaMonth)
const fiscalYearOptions = Array.from({ length: Math.max(15, currentFiscalStartYear - 2010 + 3) }, (_, i) => {
  const year = currentFiscalStartYear - 12 + i
  return { value: String(year), label: fiscalYearLabel(year) }
})
const formatFinancialYear = (raw: unknown) => {
  const value = String(raw ?? '')
  const match = value.match(/^(\d{4})(?:[/-](\d{2}|\d{4}))?$/)
  if (!match) return value || '—'
  const startYear = Number(match[1])
  return fiscalYearLabel(startYear)
}
const monthlyFiscalYear = (calendarYear: unknown, month: unknown) => {
  const year = Number(calendarYear), monthNumber = Number(month)
  return Number.isInteger(year) && Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12 ? fiscalYearLabel(fiscalStartYearFor(year, monthNumber)) : '—'
}
const orderedMonthlyRows = (rows: Record<string, unknown>[]) => rows.slice().sort((a, b) => {
  const yearDiff = Number(monthlyFiscalYear(b.collection_year, b.collection_month).slice(0, 4)) - Number(monthlyFiscalYear(a.collection_year, a.collection_month).slice(0, 4))
  return yearDiff || monthSerial(a.collection_month) - monthSerial(b.collection_month)
})
const dateFormatter = new Intl.DateTimeFormat('bn-BD', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Dhaka' })
const prettyDate = (date: unknown) => {
  if (typeof date !== 'string') return '—'
  const match = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return '—'
  const [, year, month, day] = match
  const check = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (check.getUTCFullYear() !== Number(year) || check.getUTCMonth() !== Number(month) - 1 || check.getUTCDate() !== Number(day)) return '—'
  return dateFormatter.format(new Date(`${year}-${month}-${day}T00:00:00+06:00`))
}

type PageErrorBoundaryProps = { children: ReactNode; onGoHome: () => void }
type PageErrorBoundaryState = { hasError: boolean }
class PageErrorBoundary extends Component<PageErrorBoundaryProps, PageErrorBoundaryState> {
  state: PageErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): PageErrorBoundaryState { return { hasError: true } }

  componentDidCatch(_error: Error, _info: ErrorInfo) {}

  render() {
    if (this.state.hasError) return <section className="panel page-error-boundary" role="alert">
      <div className="chart-mark"><ShieldCheck size={23} /></div>
      <h2>এই পাতাটি এখন দেখানো যাচ্ছে না</h2>
      <p>তথ্য বা সংযোগে সাময়িক সমস্যা হতে পারে। আবার চেষ্টা করুন অথবা ড্যাশবোর্ডে ফিরে যান।</p>
      <div className="page-error-actions">
        <button className="secondary-button" onClick={() => this.setState({ hasError: false })}>আবার চেষ্টা করুন</button>
        <button className="primary-button" onClick={this.props.onGoHome}>ড্যাশবোর্ডে ফিরুন</button>
      </div>
    </section>
    return this.props.children
  }
}
async function fetchAllRows<T = Record<string, any>>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const result = await fetchPage(from, from + 999)
    if (result.error) return { data: rows, error: result.error }
    const batch = result.data ?? []
    rows.push(...batch)
    if (batch.length < 1000) return { data: rows, error: null }
  }
}
async function withTimeout<T>(request: PromiseLike<T>, timeoutMs = 20000): Promise<T> {
  let timer: number | undefined
  try {
    return await Promise.race([
      Promise.resolve(request),
      new Promise<T>((_, reject) => { timer = window.setTimeout(() => reject(new Error('request timed out')), timeoutMs) }),
    ])
  } finally {
    if (timer !== undefined) window.clearTimeout(timer)
  }
}
const displayValue = (key: string, raw: unknown) => {
  if (raw === null || raw === undefined || raw === '') return '—'
  const value = String(raw)
  if (key.endsWith('_date')) return prettyDate(value)
  if (key === 'financial_year') return formatFinancialYear(value)
  if (key === 'collection_month') return monthName(Number(value))
  if (key === 'status') return ({ active: 'সক্রিয়', inactive: 'নিষ্ক্রিয়', archived: 'সংরক্ষিত', repaid: 'পরিশোধিত', cancelled: 'বাতিল' } as Record<string,string>)[value] ?? value
  if (key === 'transaction_type') return ({ income: 'আয়', expense: 'ব্যয়', fund: 'তহবিল' } as Record<string,string>)[value] ?? value
  if (key === 'payment_status') return ({ paid: 'পরিশোধিত', unpaid: 'অপরিশোধিত', partial: 'আংশিক' } as Record<string,string>)[value] ?? value
  if (key === 'account_type') return ({ bank: 'ব্যাংক', mobile_financial: 'মোবাইল ফাইন্যান্স', other: 'অন্যান্য' } as Record<string,string>)[value] ?? value
  if (key === 'ownership_status') return ({ active: 'সক্রিয়', transferred: 'হস্তান্তরিত', cancelled: 'বাতিল' } as Record<string,string>)[value] ?? value
  return value
}
type ChartPoint = { month: number; name: string; savings: number; fees: number }
type RecentTransaction = { transaction_number: string; transaction_date: string; category: string; amount: number; transaction_type: string }

export default function App() {
  const [session, setSession] = useState<FirebaseSession | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const [page, setPage] = useState<(typeof navigation)[number]['page']>('dashboard')
  const [metrics, setMetrics] = useState<Metric[]>([])
  const [chart, setChart] = useState<ChartPoint[]>([])
  const [recent, setRecent] = useState<RecentTransaction[]>([])
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [passwordRecovery, setPasswordRecovery] = useState(false)
  const [passwordResetCode, setPasswordResetCode] = useState<string | null>(() => {
    const query = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    return (query.get('mode') === 'resetPassword' ? query : hash).get('oobCode')
  })
  const [installPrompt, setInstallPrompt] = useState<Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> } | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    if (!firebaseDb) return
    const client = firebaseDb
    void client.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_IN' && next?.user.app_metadata.provider === 'google') {
        const requestedEmail = sessionStorage.getItem('swapnotori_google_login_email')
        sessionStorage.removeItem('swapnotori_google_login_email')
        if (requestedEmail && next.user.email?.trim().toLowerCase() !== requestedEmail) {
          setError('Google-এ যে Gmail বেছে নিয়েছেন, সেটি প্রবেশ করানো অনুমোদিত Gmail-এর সঙ্গে মিলেনি। আবার চেষ্টা করুন।')
          void client.auth.signOut()
          return
        }
      }
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!passwordResetCode || !firebaseDb) return
    let alive = true
    void firebaseDb.auth.verifyPasswordResetCode(passwordResetCode).then(({ error }) => {
      if (!alive) return
      if (error) setError('এই reset link-এর মেয়াদ শেষ হয়েছে বা এটি আগে ব্যবহার করা হয়েছে। নতুন reset link নিন।')
      else { setError(''); setPasswordRecovery(true) }
    })
    return () => { alive = false }
  }, [passwordResetCode])

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const authError = params.get('error')
    if (!authError) return
    sessionStorage.removeItem('swapnotori_google_login_email')
    if (params.get('error_code') === 'otp_expired') setError('এই ইমেইল লিংকের মেয়াদ শেষ হয়েছে বা আগে খোলা হয়েছে। সদস্য হলে অনুমোদিত Gmail দিয়ে আবার Google sign-in করুন; সুপার অ্যাডমিন হলে নতুন password reset link নিন।')
    else setError('লগইনটি সম্পন্ন হয়নি। Gmail অনুমোদিত কি না যাচাই করুন; Google sign-in চালু থাকলে আবার চেষ্টা করুন।')
    window.history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`)
  }, [])

  useEffect(() => {
    const onPrompt = (event: Event) => { event.preventDefault(); setInstallPrompt(event as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }) }
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  const installApp = async () => { if (!installPrompt) return; await installPrompt.prompt(); const choice = await installPrompt.userChoice; if (choice.outcome === 'accepted') setInstalled(true); setInstallPrompt(null) }

  const memberAccount = async (mode: 'login' | 'signup') => {
    if (!firebaseDb || !memberEmail.trim() || !password) { setError('অনুমোদিত Gmail ও পাসওয়ার্ড লিখুন।'); return }
    setBusy(true); setError(''); setNotice('')
    const result = mode === 'signup' ? await firebaseDb.auth.memberSignUp(memberEmail.trim(), password) : await firebaseDb.auth.memberSignIn(memberEmail.trim(), password)
    if (result.error) setError(result.error.message)
    else if (mode === 'signup') { setNotice('Account তৈরি হয়েছে। Gmail-এ আসা verification email খুলে confirm করুন, তারপর এখানে Gmail ও password দিয়ে login করুন.'); setPassword('') }
    setBusy(false)
  }

  useEffect(() => {
    if (!session || !firebaseDb) { setRole(null); return }
    let alive = true
    void firebaseDb.from('profiles').select('role').eq('id', session.user.id).single().then(({ data, error: e }) => {
      if (!alive) return
      if (data?.role === 'super_admin' && session.user.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
        setRole(null)
        setError('এই Gmail সুপার অ্যাডমিন হিসেবে অনুমোদিত নয়।')
        void firebaseDb?.auth.signOut()
        return
      }
      setRole(data?.role ?? null)
      if (e) setError('আপনার অ্যাকাউন্টের ভূমিকা যাচাই করা যায়নি। প্রশাসকের সাথে যোগাযোগ করুন।')
    })
    return () => { alive = false }
  }, [session])

  useEffect(() => {
    if (role === 'member' && page !== 'dashboard' && page !== 'constitution' && page !== 'messages' && page !== 'payment_accounts') { setPage('dashboard'); setMenuOpen(false) }
  }, [role, page])

  useEffect(() => {
    if (!session || role !== 'member' || !firebaseDb) { setUnreadMessages(0); return }
    if (page === 'messages') { setUnreadMessages(0); return }
    let alive = true
    const refresh = async () => {
      const result = await firebaseDb!.from('messages').select('id', { count: 'exact', head: true }).eq('read', false)
      if (alive) setUnreadMessages(result.error ? 0 : result.count ?? 0)
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 15000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [session, role, page])

  useEffect(() => {
    if (!session || role !== 'super_admin' || !firebaseDb) { setMetrics([]); return }
    let alive = true
    const load = async () => {
      setLoading(true); setError('')
      const [members, savings, fees, tx, investments, loans, activity] = await Promise.all([
        firebaseDb!.from('members').select('id,status', { count: 'exact', head: true }),
        fetchAllRows((from,to) => firebaseDb!.from('monthly_savings').select('amount,collection_month,collection_year').range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('annual_fees').select('amount,payment_date').range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('financial_transactions').select('amount,transaction_type').range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('investments').select('current_value').range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('qard_hasan_loans').select('outstanding_amount').range(from,to)),
        firebaseDb!.from('financial_transactions').select('transaction_number,transaction_date,category,amount,transaction_type').order('transaction_date', { ascending: false }).limit(5),
      ])
      const failed = [members, savings, fees, tx, investments, loans, activity].find((r) => r.error)
      if (alive && failed?.error) { setError('ডেটাবেস থেকে সব হিসাব আনা যায়নি। সংযোগ ঠিক হলে রিফ্রেশ করুন; অসম্পূর্ণ যোগফল দেখানো হচ্ছে না।'); setMetrics([]); setChart([]); setRecent([]); setLoading(false); return }
      const sum = (rows: { amount?: number; current_value?: number; outstanding_amount?: number }[] | null, key: 'amount' | 'current_value' | 'outstanding_amount') => rows?.reduce((total, row) => total + Number(row[key] ?? 0), 0) ?? 0
      const fiscalYear = currentFiscalStartYear
      const points = fiscalMonths.map((month) => {
        const calendarYear = month < 6 ? fiscalYear + 1 : fiscalYear
        return { month, name: monthName(month), savings: (savings.data ?? []).filter((r) => Number(r.collection_year) === calendarYear && Number(r.collection_month) === month).reduce((a, r) => a + Number(r.amount), 0), fees: (fees.data ?? []).filter((r) => typeof r.payment_date === 'string' && Number(r.payment_date.slice(0, 4)) === calendarYear && Number(r.payment_date.slice(5, 7)) === month).reduce((a, r) => a + Number(r.amount), 0) }
      })
      const income = tx.data?.filter((row) => row.transaction_type === 'income').reduce((a, row) => a + Number(row.amount), 0) ?? 0
      const expense = tx.data?.filter((row) => row.transaction_type === 'expense').reduce((a, row) => a + Number(row.amount), 0) ?? 0
      if (alive) { setChart(points); setRecent((activity.data ?? []) as RecentTransaction[]) }
      if (alive) setMetrics([
        { label: 'মোট সদস্য', count: members.count ?? 0, icon: Users, tone: 'green' },
        { label: 'মাসিক সঞ্চয়', amount: sum(savings.data, 'amount'), icon: WalletCards, tone: 'blue', currency: true },
        { label: 'বার্ষিক ফি', amount: sum(fees.data, 'amount'), icon: FileChartColumn, tone: 'gold', currency: true },
        { label: 'মোট আয়', amount: income, icon: ArrowDownLeft, tone: 'green', currency: true },
        { label: 'মোট ব্যয়', amount: expense, icon: ArrowUpRight, tone: 'rose', currency: true },
        { label: 'বিনিয়োগ মূল্য', amount: sum(investments.data, 'current_value'), icon: BriefcaseBusiness, tone: 'blue', currency: true },
        { label: 'করযে হাসানা বকেয়া', amount: sum(loans.data, 'outstanding_amount'), icon: HandCoins, tone: 'gold', currency: true },
      ])
      if (alive) setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [session, role])

  const signIn = async (event: FormEvent) => {
    event.preventDefault(); if (!firebaseDb) return
    if (email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) { setError('সদস্যরা নিজেদের অনুমোদিত Gmail ও password দিয়ে প্রবেশ করবেন।'); return }
    setBusy(true); setError('')
    const { error: e } = await firebaseDb.auth.signInWithPassword({ email, password })
    if (e) setError(e.message ?? 'লগইন সম্পন্ন হয়নি। Gmail ও পাসওয়ার্ড যাচাই করে আবার চেষ্টা করুন।')
    setBusy(false)
  }

  const createAdminAccount = async () => {
    if (!firebaseDb || email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL || password.length < 6) { setError('নির্ধারিত Super Admin Gmail ও অন্তত ৬ অক্ষরের password দিন।'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: createError } = await firebaseDb.auth.createAdminAccount(email, password)
    if (createError) setError(createError.message ?? 'Super Admin account তৈরি হয়নি।')
    else { setPassword(''); setNotice('Super Admin account তৈরি হয়েছে। Gmail-এ পাঠানো verification email confirm করুন, তারপর Gmail ও password দিয়ে login করুন।') }
    setBusy(false)
  }

  const sendPasswordReset = async (targetEmail = email) => {
    if (!firebaseDb || !targetEmail.trim()) { setError('আগে Gmail ঠিকানা লিখুন।'); return }
    const normalizedEmail = targetEmail.trim().toLowerCase()
    if (normalizedEmail !== SUPER_ADMIN_EMAIL && !normalizedEmail.endsWith('@gmail.com')) { setError('সদস্যরা অনুমোদিত Gmail ব্যবহার করবেন।'); return }
    setBusy(true); setError(''); setNotice('')
    const { error: resetError } = await firebaseDb.auth.resetPasswordForEmail(normalizedEmail, { redirectTo: authRedirectUrl })
    const resetCode = (resetError as { code?: string } | null)?.code
    if (resetError) setError(resetCode === 'auth/too-many-requests' ? 'বারবার চেষ্টা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার password reset link নিন।' : resetCode === 'auth/unauthorized-continue-uri' ? 'Firebase-এ অ্যাপের ডোমেইন অনুমোদিত নেই। swapnotori-app.web.app ডোমেইনটি Firebase Authentication settings-এ যোগ করতে হবে।' : resetCode === 'auth/operation-not-allowed' ? 'Firebase Authentication-এ Email/Password sign-in চালু নেই।' : 'পাসওয়ার্ড reset link পাঠানো যায়নি। ইন্টারনেট ও Gmail ঠিকানা দেখে আবার চেষ্টা করুন।')
    else setNotice('যদি এই অনুমোদিত Gmail-এর account থাকে, password সেট করার লিংক ইমেইলে পাঠানো হয়েছে।')
    setBusy(false)
  }

  const saveRecoveredPassword = async (newPassword: string) => {
    if (!firebaseDb || !passwordResetCode) return false
    const { error: updateError } = await firebaseDb.auth.confirmPasswordReset(passwordResetCode, newPassword)
    if (updateError) { setError('নতুন password সেট হয়নি। reset link মেয়াদোত্তীর্ণ হলে নতুন link নিন; password অন্তত ৮ অক্ষর দিন।'); return false }
    setPasswordRecovery(false); setPasswordResetCode(null); setError(''); setNotice('নতুন password সেট হয়েছে। এখন Gmail ও নতুন password দিয়ে প্রবেশ করুন。')
    window.history.replaceState(null, document.title, `${window.location.pathname}${window.location.hash.startsWith('#') && !new URLSearchParams(window.location.hash.slice(1)).has('oobCode') ? window.location.hash : ''}`)
    return true
  }

  if (!firebaseConfigured) return <SetupNotice />
  if (passwordRecovery) return <PasswordRecovery onSave={saveRecoveredPassword} error={error} busy={busy} />
  if (!session) return <Login email={email} memberEmail={memberEmail} password={password} busy={busy} error={error} notice={notice} onMemberEmail={setMemberEmail} onMemberLogin={() => void memberAccount('login')} onMemberSignup={() => void memberAccount('signup')} onEmail={setEmail} onPassword={setPassword} onSubmit={signIn} onCreateAdminAccount={() => void createAdminAccount()} onForgotPassword={() => void sendPasswordReset()} onMemberForgotPassword={() => void sendPasswordReset(memberEmail)} onClearMessages={() => { setError(""); setNotice("") }} logo={logoUrl} installPrompt={installPrompt ? installApp : undefined} installed={installed} />
  if (!role) return <div className="center-message"><img src={logoUrl} alt="স্বপ্নতরী" /><p>{error || 'আপনার অ্যাকাউন্ট যাচাই হচ্ছে…'}</p><button className="text-button" onClick={() => void firebaseDb?.auth.signOut()}>লগআউট</button></div>

  const selected = navigation.find((item) => item.page === page)
  const metricsToShow = role === 'super_admin' ? metrics : []
  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand"><img src={logoUrl} alt="স্বপ্নতরী লোগো" /><div><strong>স্বপ্নতরী</strong><span>লক্ষ্য সুদূরপ্রসারী</span></div><button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="মেনু বন্ধ"><X size={19} /></button></div>
      <div className="workspace-label">প্রধান মেনু</div>
      <nav>{navigation.filter((item) => role === 'super_admin' || ['dashboard', 'constitution', 'messages', 'payment_accounts'].includes(item.page)).map((item) => <div key={item.page}>{item.section && <div className="workspace-label nav-section">{item.section}</div>}<button className={`nav-item nav-${item.page} ${page === item.page ? 'active' : ''}`} onClick={() => { setPage(item.page); setMenuOpen(false) }}><item.icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.page === 'messages' && unreadMessages > 0 && <span className="message-count">{new Intl.NumberFormat('bn-BD').format(unreadMessages)}</span>}{page === item.page && <span className="active-dot" />}</button></div>)}</nav>
      <div className="sidebar-bottom"><div className="trust-card"><div className="trust-icon"><ShieldCheck size={17} /></div><div><b>নিরাপদ ও সুরক্ষিত</b><span>আপনার তথ্য সুরক্ষিত আছে</span></div></div><button className="nav-item" onClick={() => void firebaseDb?.auth.signOut()}><LogOut size={18} /><span>লগআউট</span></button><small>স্বপ্নতরী · ২০২৬</small></div>
    </aside>
    {menuOpen && <button className="scrim" aria-label="মেনু বন্ধ" onClick={() => setMenuOpen(false)} />}
    <main className="main-content">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="মেনু খুলুন"><Menu size={21} /></button><div className="breadcrumb"><span>স্বপ্নতরী</span><b>/</b><strong>{selected?.label ?? 'ড্যাশবোর্ড'}</strong></div><div className="top-actions"><span className="top-date">{dateBn}</span><span className="icon-button" aria-label="নোটিশ"><Bell size={18} /></span><span className="avatar">{session.user.email?.slice(0, 1).toUpperCase() ?? 'স'}</span><div className="user-meta"><b>{session.user.email}</b><span>{role === 'super_admin' ? 'সুপার অ্যাডমিন' : 'সদস্য'}</span></div><ChevronDown size={15} className="muted-icon" /></div></header>
      <section className="page-body">
        <PageErrorBoundary key={page} onGoHome={() => setPage('dashboard')}>
        {installPrompt && <div className="install-banner"><div><b>ফোনে স্বপ্নতরী ইনস্টল করুন</b><span>হোম স্ক্রিনে অ্যাপ আইকনসহ ব্যবহার করুন</span></div><button className="secondary-button" onClick={() => void installApp()}><Download size={16} /> ইনস্টল</button></div>}
        {page === 'dashboard' ? <><div className="welcome-row"><div><div className="eyebrow">আসসালামু আলাইকুম</div><h1>{role === 'super_admin' ? 'প্রতিষ্ঠানের সারসংক্ষেপ' : 'আপনার ব্যক্তিগত হিসাব'}</h1><p>স্বপ্নতরীর আর্থিক কার্যক্রমের এক নজরে চিত্র।</p></div>{role === 'super_admin' ? <button className="primary-button" onClick={() => setPage('members')}><Plus size={17} /> নতুন সদস্য</button> : <button className="secondary-button" onClick={() => setPage('payment_accounts')}><Landmark size={16} /> পেমেন্ট অ্যাকাউন্ট দেখুন</button>}</div>
          {error && <div className="notice error-notice">{error}</div>}
          {role === 'super_admin' ? <><div className="section-heading"><div><h2>আর্থিক সারসংক্ষেপ</h2><p>Firebase ডেটাবেসের বর্তমান হিসাব</p></div><span className="period-button">সব সময়</span></div><div className="metrics-grid">{metricsToShow.map((metric) => <article className="metric-card" key={metric.label}><div className={`metric-icon ${metric.tone}`}><metric.icon size={19} /></div><span className="metric-label">{metric.label}</span><strong>{loading ? '…' : metric.currency ? fmt(metric.amount ?? 0) : new Intl.NumberFormat('bn-BD').format(metric.count ?? 0)}</strong><span className="metric-foot">বাস্তব ডেটাবেস হিসাব</span></article>)}</div>
          <div className="lower-grid"><section className="panel chart-panel"><div className="panel-head"><div><h2>সংগ্রহের চিত্র</h2><p>চলতি অর্থবছরে মাসভিত্তিক সঞ্চয় ও ফি</p></div><span className="small-select">{fiscalYearLabel(currentFiscalStartYear)}</span></div>{chart.some((point) => point.savings || point.fees) ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 10, fill: '#89978f' }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 9, fill: '#99a49e' }} axisLine={false} tickLine={false} tickFormatter={(n: number) => n > 999 ? `${Math.round(n / 1000)}k` : `${n}`} /><Tooltip formatter={(v) => fmt(Number(v))} contentStyle={{ fontFamily: 'inherit', borderColor: '#e7eee9', borderRadius: 8, fontSize: 11 }} /><Bar dataKey="savings" name="মাসিক সঞ্চয়" fill="#23816b" radius={[4,4,0,0]} maxBarSize={19} /><Bar dataKey="fees" name="বার্ষিক ফি" fill="#d7b46a" radius={[4,4,0,0]} maxBarSize={19} /></BarChart></ResponsiveContainer></div> : <div className="empty-chart"><div className="chart-mark"><ChartNoAxesCombined size={25} /></div><b>{loading ? 'হিসাব লোড হচ্ছে…' : 'এখনো কোনো সংগ্রহের তথ্য নেই'}</b><span>বাস্তব সংগ্রহের তথ্য যোগ হলে এখানে চিত্র দেখা যাবে।</span></div>}</section>
              <section className="panel activity-panel"><div className="panel-head"><div><h2>সাম্প্রতিক কার্যক্রম</h2><p>সর্বশেষ আর্থিক লেনদেন</p></div><button className="link-button" onClick={() => setPage('financial_transactions')}>সব দেখুন</button></div>{recent.length ? <div className="recent-list">{recent.map((item) => <div className="recent-row" key={item.transaction_number}><div className={`recent-icon ${item.transaction_type === 'income' ? 'income' : 'expense'}`}>{item.transaction_type === 'income' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</div><div className="recent-label"><b>{item.category}</b><span>{prettyDate(item.transaction_date)}</span></div><strong className={item.transaction_type === 'income' ? 'positive' : 'negative'}>{item.transaction_type === 'income' ? '+' : '−'}{fmt(Number(item.amount))}</strong></div>)}</div> : <div className="empty-activity"><Activity size={20} /><span>{loading ? 'লোড হচ্ছে…' : 'এখনো কোনো কার্যক্রম নেই'}</span></div>}</section></div>
            <div className="integrity-note"><ShieldCheck size={18} /><span><b>হিসাবের নির্ভরযোগ্যতা</b> — এখানে কোনো নমুনা বা কল্পিত আর্থিক তথ্য দেখানো হয় না। নতুন তথ্য ডেটাবেসে যোগ হলে সারসংক্ষেপ আপডেট হবে।</span></div>
          </> : <MemberNotice />}</> : <ModulePage page={page} label={selected?.label ?? ''} role={role} userId={session.user.id} email={session.user.email ?? ''} />}
        <footer>© ২০২৬ স্বপ্নতরী <span>আজকের সঞ্চয়, আগামী দিনের পুঁজি।</span><span className="help-label"><CircleHelp size={16} /> সহায়তা</span></footer>
        </PageErrorBoundary>
      </section>
    </main>
  </div>
}

function SetupNotice() { return <div className="setup-screen"><div className="setup-card"><img src={logoUrl} alt="স্বপ্নতরী" /><div className="eyebrow">প্রকল্প প্রস্তুত</div><h1>স্বপ্নতরী</h1><p>Firebase সংযোগ স্থাপন না হওয়া পর্যন্ত নিরাপদ লগইন ও বাস্তব হিসাব চালু হবে না।</p><div className="setup-step"><b>১.</b><span>Firebase Project Settings থেকে Project URL ও Firebase Web App config নিন।</span></div><div className="setup-step"><b>২.</b><span>প্রকল্পের মূল ফোল্ডারে <code>.env</code> ফাইলে মান দুটি বসান।</span></div><div className="setup-step"><b>৩.</b><span><code>firebaseDb/migrations</code>-এর SQL Firebase SQL Editor-এ চালান।</span></div><div className="setup-warning"><ShieldCheck size={17} /> service-account key কখনো frontend বা GitHub-এ রাখবেন না।</div></div></div> }
function Login({ email, memberEmail, password, busy, error, notice, onMemberEmail, onMemberLogin, onMemberSignup, onEmail, onPassword, onSubmit, onCreateAdminAccount, onForgotPassword, onMemberForgotPassword, onClearMessages, logo, installPrompt, installed }: { email: string; memberEmail: string; password: string; busy: boolean; error: string; notice: string; onMemberEmail: (v: string) => void; onMemberLogin: () => void; onMemberSignup: () => void; onEmail: (v: string) => void; onPassword: (v: string) => void; onSubmit: (e: FormEvent) => void; onCreateAdminAccount: () => void; onForgotPassword: () => void; onMemberForgotPassword: () => void; onClearMessages: () => void; logo: string; installPrompt?: () => void; installed: boolean }) {
  const [passwordMode, setPasswordMode] = useState(false)
  const [adminSetupMode, setAdminSetupMode] = useState(false)
  const [signupMode, setSignupMode] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  return <div className="login-screen"><div className="login-aside"><div className="login-brand"><img src={logo} alt="" /><span>স্বপ্নতরী</span></div><div className="login-quote"><span>লক্ষ্য সুদূরপ্রসারী</span><h1>আজকের সঞ্চয়,<br />আগামী দিনের পুঁজি।</h1><p>একসাথে গড়ি একটি সুশৃঙ্খল ও সমৃদ্ধ আগামী।</p></div><small>স্বপ্নতরী · শেয়ারভিত্তিক প্রতিষ্ঠান</small></div><div className="login-form-wrap"><form className="login-form login-form-compact" onSubmit={passwordMode ? onSubmit : (event) => event.preventDefault()}>
    <div className="login-role-switch" aria-label="লগইনের ধরন"><button type="button" className={!passwordMode ? 'selected' : ''} aria-pressed={!passwordMode} onClick={() => { setPasswordMode(false); setAdminSetupMode(false); setSignupMode(false); onPassword(''); onEmail(''); onClearMessages() }}><span className="login-role-icon">👤</span><span><b>সদস্য</b><small>নিজের হিসাব দেখুন</small></span></button><button type="button" className={passwordMode ? 'selected' : ''} aria-pressed={passwordMode} onClick={() => { setPasswordMode(true); setAdminSetupMode(false); setSignupMode(false); onPassword(''); onEmail(SUPER_ADMIN_EMAIL); onClearMessages() }}><span className="login-role-icon">✦</span><span><b>সুপার অ্যাডমিন</b><small>প্রতিষ্ঠান পরিচালনা</small></span></button></div>
    <div className="eyebrow">{passwordMode ? 'সুপার অ্যাডমিন লগইন' : signupMode ? 'নতুন সদস্য নিবন্ধন' : 'সদস্য লগইন'}</div><h2>{passwordMode ? adminSetupMode ? 'প্রথমবার অ্যাডমিন account' : 'অ্যাডমিন প্রবেশ' : signupMode ? 'সদস্য অ্যাকাউন্ট খুলুন' : 'স্বাগতম'}</h2><p>{passwordMode ? adminSetupMode ? 'নির্ধারিত Gmail দিয়ে account তৈরি করুন; verification link ওই Gmail-এ যাবে।' : 'নির্ধারিত অ্যাডমিন Gmail ও password ব্যবহার করুন।' : signupMode ? 'সুপার অ্যাডমিনকে আগে দেওয়া Gmail দিয়ে নিবন্ধন সম্পন্ন করুন।' : 'সুপার অ্যাডমিনের তালিকায় থাকা Gmail ও password দিয়ে প্রবেশ করুন।'}</p>
    {error && <div className="notice error-notice">{error}</div>}{notice && <div className="notice success-notice">{notice}</div>}
    {passwordMode ? <><label>সুপার অ্যাডমিন Gmail<input type="email" required autoComplete="username" value={email} onChange={(e) => onEmail(e.target.value)} placeholder="swapnotoriapp@gmail.com" readOnly={adminSetupMode} /></label><label>{adminSetupMode ? 'নতুন password (কমপক্ষে ৬ অক্ষর)' : 'পাসওয়ার্ড'}<input type="password" required minLength={adminSetupMode ? 6 : undefined} autoComplete={adminSetupMode ? 'new-password' : 'current-password'} value={password} onChange={(e) => onPassword(e.target.value)} placeholder="আপনার পাসওয়ার্ড" /></label>{adminSetupMode && <label>পাসওয়ার্ড আবার লিখুন<input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="একই পাসওয়ার্ড আবার লিখুন" /></label>}{adminSetupMode ? <button type="button" className="primary-button full-width" onClick={onCreateAdminAccount} disabled={busy || email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL || password.length < 6 || password !== confirmPassword}>{busy ? 'account তৈরি হচ্ছে…' : 'Super Admin account তৈরি করুন'}</button> : <button className="primary-button full-width" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : 'পাসওয়ার্ড দিয়ে লগইন'}</button>}{!adminSetupMode && <button type="button" className="account-mode-button" onClick={onForgotPassword} disabled={busy}>পাসওয়ার্ড ভুলে গেছেন?</button>}<button type="button" className="account-mode-button" disabled={busy} onClick={() => { setAdminSetupMode(!adminSetupMode); onPassword(''); setConfirmPassword(''); onEmail(SUPER_ADMIN_EMAIL); onClearMessages() }}>{adminSetupMode ? 'আগে account থাকলে login করুন' : 'প্রথমবার Super Admin account তৈরি করুন'}</button><button type="button" className="account-mode-button" disabled={busy} onClick={() => { setPasswordMode(false); setAdminSetupMode(false); onPassword(""); onEmail(""); onClearMessages() }}>সদস্য লগইনে ফিরুন</button></> : <><label>সদস্যের Gmail<input type="email" required autoComplete="username" value={memberEmail} onChange={(e) => onMemberEmail(e.target.value)} placeholder="সুপার অ্যাডমিনকে দেওয়া Gmail" /></label><label>{signupMode ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'পাসওয়ার্ড'}<input type="password" required minLength={6} autoComplete={signupMode ? 'new-password' : 'current-password'} value={password} onChange={(e) => onPassword(e.target.value)} placeholder="পাসওয়ার্ড লিখুন" /></label>{signupMode && <label>পাসওয়ার্ড আবার লিখুন<input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)} placeholder="একই পাসওয়ার্ড আবার লিখুন" /></label>}{signupMode ? <button type="button" className="primary-button full-width" onClick={onMemberSignup} disabled={busy || !memberEmail.trim() || password.length < 6 || password !== confirmPassword}>{busy ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : 'সদস্য অ্যাকাউন্ট খুলুন'}</button> : <button type="button" className="primary-button full-width" onClick={onMemberLogin} disabled={busy || !memberEmail.trim() || !password}>{busy ? 'প্রবেশ হচ্ছে…' : 'Gmail ও পাসওয়ার্ড দিয়ে প্রবেশ'}</button>}{!signupMode && <button type="button" className="account-mode-button" onClick={onMemberForgotPassword} disabled={busy}>পাসওয়ার্ড ভুলে গেলে Gmail-এ reset link পাঠান</button>}<button type="button" className="account-mode-button" disabled={busy} onClick={() => { setSignupMode(!signupMode); onPassword(''); setConfirmPassword(''); onClearMessages() }}>{signupMode ? 'আগে account থাকলে লগইন করুন' : 'নতুন সদস্য account খুলুন'}</button></>}
    <span className="login-security"><ShieldCheck size={16} /> শুধু অনুমোদিত সদস্যের প্রবেশাধিকার</span>
    {installPrompt && <button type="button" className="install-login" onClick={installPrompt}><Download size={16} /> ফোনে অ্যাপ ইনস্টল করুন</button>}{installed && <span className="login-security">অ্যাপটি ফোনে ইনস্টল করা আছে</span>}
  </form></div></div>
}
function PasswordRecovery({ onSave, error, busy }: { onSave: (password: string) => Promise<boolean>; error: string; busy: boolean }) {
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent) => { event.preventDefault(); if (password !== confirm) return; setSaving(true); await onSave(password); setSaving(false) }
  return <div className="setup-screen"><form className="login-form recovery-form" onSubmit={submit}><div className="eyebrow">অ্যাকাউন্ট নিরাপত্তা</div><h2>নতুন পাসওয়ার্ড দিন</h2><p>Gmail লিংকটি যাচাই হয়েছে। এখন নিজের password সেট করুন।</p><label>নতুন পাসওয়ার্ড<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e)=>setPassword(e.target.value)} /></label><label>পাসওয়ার্ড আবার লিখুন<input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e)=>setConfirm(e.target.value)} /></label>{password && confirm && password !== confirm && <div className="notice error-notice">দুটি পাসওয়ার্ড মিলছে না।</div>}{error && <div className="notice error-notice">{error}</div>}<button className="primary-button full-width" disabled={busy || saving || password !== confirm}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'নতুন পাসওয়ার্ড সংরক্ষণ'}</button></form></div>
}
function MemberNotice() {
  const [record, setRecord] = useState<{ name: string; memberId: string; savings: number; fees: number; loan: number } | null>(null)
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState<{ savings: Record<string, unknown>[]; fees: Record<string, unknown>[]; shares: Record<string, unknown>[]; loans: Record<string, unknown>[] }>({ savings: [], fees: [], shares: [], loans: [] })
  useEffect(() => {
    let alive = true
    const load = async () => {
      if (!firebaseDb) return
      const { data: member, error: memberError } = await firebaseDb.from('members').select('id,member_id,full_name,status').single()
      if (memberError || !member) { if (alive) setMessage(memberError?.code === 'PGRST116' ? 'আপনার লগইন অ্যাকাউন্টের সাথে সদস্য-পরিচিতি যুক্ত করা হয়নি।' : 'আপনার সদস্য-তথ্য আনা যায়নি।'); return }
      if (member.status !== 'active') { if (alive) setMessage('আপনার সদস্যপদ বর্তমানে সক্রিয় নয়। হিসাব দেখতে প্রশাসকের সাথে যোগাযোগ করুন।'); return }
      const [savings, fees, shares, loans] = await Promise.all([
        fetchAllRows((from,to) => firebaseDb!.from('monthly_savings').select('receipt_number,amount,collection_month,collection_year,payment_date').eq('member_id', member.id).order('payment_date', { ascending: false }).range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('annual_fees').select('receipt_number,financial_year,amount,payment_date').eq('member_id', member.id).order('payment_date', { ascending: false }).range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('share_registry').select('share_number,share_value,issue_date,payment_status,ownership_status').eq('member_id', member.id).order('issue_date', { ascending: false }).range(from,to)),
        fetchAllRows((from,to) => firebaseDb!.from('qard_hasan_loans').select('principal_amount,outstanding_amount,disbursement_date,status').eq('member_id', member.id).order('disbursement_date', { ascending: false }).range(from,to)),
      ])
      if (!alive) return
      const failed = [savings, fees, shares, loans].find((result) => result.error)
      if (failed?.error) { setMessage('আপনার முழு হিসাব আনা যায়নি। Internet সংযোগ ঠিক করে আবার খুলুন; অসম্পূর্ণ অঙ্ক দেখানো হচ্ছে না.'); return }
      setHistory({ savings: orderedMonthlyRows((savings.data ?? []) as Record<string, unknown>[]), fees: (fees.data ?? []) as Record<string, unknown>[], shares: (shares.data ?? []) as Record<string, unknown>[], loans: (loans.data ?? []) as Record<string, unknown>[] })
      setRecord({ name: member.full_name, memberId: member.member_id, savings: (savings.data ?? []).reduce((a, r) => a + Number(r.amount), 0), fees: (fees.data ?? []).reduce((a, r) => a + Number(r.amount), 0), loan: (loans.data ?? []).reduce((a, r) => a + Number(r.outstanding_amount), 0) })
    }
    void load()
    return () => { alive = false }
  }, [])
  return <><div className="welcome-row"><div><div className="eyebrow">আসসালামু আলাইকুম</div><h1>{record?.name ?? 'আপনার ব্যক্তিগত হিসাব'}</h1><p>{record ? `সদস্য নম্বর ${record.memberId} · আপনার হিসাবের সারসংক্ষেপ` : 'আপনার ব্যক্তিগত আর্থিক তথ্য'}</p></div></div>{message && <div className="notice error-notice">{message}</div>}{record ? <><div className="metrics-grid member-metrics">{[{ label: 'মাসিক ও বার্ষিক মিলিয়ে মোট জমা', amount: record.savings + record.fees, icon: WalletCards, tone: 'green' }, { label: 'মোট মাসিক সঞ্চয়', amount: record.savings, icon: WalletCards, tone: 'green' }, { label: 'বার্ষিক ফি', amount: record.fees, icon: FileChartColumn, tone: 'gold' }, { label: 'করযে হাসানা বকেয়া', amount: record.loan, icon: HandCoins, tone: 'blue' }].map((item) => <article className="metric-card" key={item.label}><div className={`metric-icon ${item.tone}`}><item.icon size={19} /></div><span className="metric-label">{item.label}</span><strong>{fmt(item.amount)}</strong><span className="metric-foot">আপনার নিজস্ব হিসাব</span></article>)}</div><div className="member-history-grid"><MemberHistory title="মাসিক সঞ্চয়ের ইতিহাস" rows={history.savings} columns={[{ key: 'receipt_number', label: 'রসিদ' }, { key: 'collection_month', label: 'মাস' }, { key: 'collection_year', label: 'অর্থবছর' }, { key: 'amount', label: 'পরিমাণ' }, { key: 'payment_date', label: 'তারিখ' }]} /><MemberHistory title="বার্ষিক ফি" rows={history.fees} columns={[{ key: 'financial_year', label: 'অর্থবছর' }, { key: 'amount', label: 'পরিমাণ' }, { key: 'payment_date', label: 'তারিখ' }]} /><MemberHistory title="করযে হাসানা" rows={history.loans} columns={[{ key: 'principal_amount', label: 'মূল ঋণ' }, { key: 'outstanding_amount', label: 'বকেয়া' }, { key: 'disbursement_date', label: 'প্রদানের তারিখ' }, { key: 'status', label: 'অবস্থা' }]} /></div></> : !message && <div className="member-card"><div className="metric-icon green"><ShieldCheck size={20} /></div><div><h2>আপনার ব্যক্তিগত হিসাব</h2><p>আপনার তথ্য যাচাই হচ্ছে…</p></div></div>}</>
}
function MemberHistory({ title, rows, columns }: { title: string; rows: Record<string, unknown>[]; columns: { key: string; label: string }[] }) {
  const [pageIndex, setPageIndex] = useState(0)
  const pageSize = 8
  useEffect(() => setPageIndex(0), [rows])
  const visible = rows.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize)
  return <section className="panel member-history"><h2>{title}<small>{new Intl.NumberFormat('bn-BD').format(rows.length)}টি</small></h2><div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{visible.map((row, index) => <tr key={String(row.id ?? row.receipt_number ?? index)}>{columns.map((column) => <td key={column.key}>{column.key.endsWith('_date') || column.key === 'payment_date' || column.key === 'issue_date' || column.key === 'disbursement_date' ? displayValue('x_date', row[column.key]) : ['amount', 'share_value', 'principal_amount', 'outstanding_amount'].includes(column.key) ? fmt(Number(row[column.key] ?? 0)) : column.key === 'collection_month' ? monthName(Number(row[column.key])) : column.key === 'collection_year' ? monthlyFiscalYear(row.collection_year, row.collection_month) : displayValue(column.key, row[column.key])}</td>)}</tr>)}</tbody></table>{!rows.length && <div className="table-empty">এখনো কোনো তথ্য নেই</div>}</div>{rows.length > pageSize && <div className="mini-pagination"><button disabled={pageIndex === 0} onClick={() => setPageIndex((n) => n - 1)}>আগে</button><span>{pageIndex + 1}/{Math.ceil(rows.length / pageSize)}</span><button disabled={(pageIndex + 1) * pageSize >= rows.length} onClick={() => setPageIndex((n) => n + 1)}>পরে</button></div>}</section>
}

function MessagesModule({ role, userId }: { role: string; userId: string }) {
  const [members, setMembers] = useState<{ id: string; member_id: string; full_name: string; share_number?: string }[]>([])
  const [messages, setMessages] = useState<Record<string, unknown>[]>([])
  const [memberId, setMemberId] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = async () => {
    if (!firebaseDb) return
    const [people, inbox] = await Promise.all([
      role === 'super_admin' ? fetchAllRows((from, to) => firebaseDb!.from('members').select('id,member_id,full_name').order('member_number').range(from, to)) : Promise.resolve({ data: [], error: null }),
      fetchAllRows((from, to) => firebaseDb!.from('messages').select('*').order('created_at', { ascending: false }).range(from, to)),
    ])
    if (people.error || inbox.error) { setError(`বার্তা আনা যায়নি। ${inbox.error?.message ?? people.error?.message ?? 'Firestore access যাচাই করুন।'}`); return }
    setMembers((people.data ?? []) as { id: string; member_id: string; full_name: string }[])
    const rows = (inbox.data ?? []) as Record<string, unknown>[]
    setMessages(rows)
    if (role !== 'super_admin') {
      const unread = rows.filter((item) => item.read === false)
      for (const item of unread) {
        const result = await firebaseDb!.from('messages').update({ read: true }).eq('id', item.id)
        if (result.error) { setError(`বার্তা পড়া হিসেবে চিহ্নিত হয়নি। ${result.error.message}`); break }
        item.read = true
      }
    }
  }
  useEffect(() => {
    void load()
    if (role === 'super_admin') return
    const timer = window.setInterval(() => void load(), 15000)
    return () => window.clearInterval(timer)
  }, [role])
  const send = async (event: FormEvent) => {
    event.preventDefault(); if (!firebaseDb || !memberId || !title.trim() || !body.trim()) return
    setBusy(true); setError(''); setNotice('')
    const result = await firebaseDb.from('messages').insert({ member_id: memberId, title: title.trim(), body: body.trim(), created_by: userId, created_at: new Date().toISOString(), read: false })
    if (result.error) setError(`বার্তা পাঠানো যায়নি। ${result.error.message}`)
    else { setTitle(''); setBody(''); setMemberId(''); setNotice('বার্তাটি সদস্যের অ্যাপ ইনবক্সে পাঠানো হয়েছে।'); await load() }
    setBusy(false)
  }
  const deleteMessage = async (message: Record<string, unknown>) => {
    if (!firebaseDb || typeof message.id !== 'string') return
    if (!window.confirm(`“${String(message.title ?? 'বার্তা')}” স্থায়ীভাবে মুছে ফেলবেন?`)) return
    setBusy(true); setError('')
    const result = await firebaseDb.rpc('delete_record', { table: 'messages', id: message.id })
    if (result.error) setError(`বার্তা মুছে ফেলা যায়নি। ${result.error.message}`)
    else { setMessages((current) => current.filter((item) => item.id !== message.id)); setNotice('বার্তাটি মুছে ফেলা হয়েছে।') }
    setBusy(false)
  }
  return <><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · যোগাযোগ</div><h1>{role === 'super_admin' ? 'সদস্যকে ব্যক্তিগত বার্তা' : 'অ্যাডমিনের বার্তা'}</h1><p>{role === 'super_admin' ? 'একজন নির্দিষ্ট সদস্যকে অ্যাপ ইনবক্সে বার্তা পাঠান' : 'অ্যাডমিনের পাঠানো আপনার অ্যাপ ইনবক্সের বার্তা'}</p></div></div>{error && <div className="notice error-notice">{error}</div>}{notice && <div className="notice success-notice">{notice}</div>}{role === 'super_admin' && <form className="panel entry-form" onSubmit={(event) => void send(event)}><div className="field-grid"><label>সদস্য বেছে নিন<select required value={memberId} onChange={(event) => setMemberId(event.target.value)}><option value="">সদস্য বেছে নিন</option>{members.map((member) => <option key={member.id} value={member.id}>{member.member_id} · {member.full_name}</option>)}</select></label><label>বার্তার শিরোনাম<input required value={title} onChange={(event) => setTitle(event.target.value)} /></label><label className="settings-wide">বার্তা<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} /></label></div><button className="primary-button" disabled={busy || !members.length}>{busy ? 'পাঠানো হচ্ছে…' : 'বার্তা পাঠান'}</button></form>}<section className="panel records-panel" style={{ marginTop: 18 }}><div className="table-scroll"><table><thead><tr>{role === 'super_admin' && <th>সদস্য</th>}<th>শিরোনাম</th><th>বার্তা</th><th>পাঠানোর তারিখ</th>{role === 'super_admin' && <th>অবস্থা / ব্যবস্থা</th>}</tr></thead><tbody>{messages.map((message) => <tr key={String(message.id)}>{role === 'super_admin' && <td>{members.find((member) => member.id === message.member_id)?.full_name ?? 'সদস্য'}</td>}<td>{String(message.title ?? '')}</td><td>{String(message.body ?? '')}</td><td>{String(message.created_at ?? '').slice(0, 10)}</td>{role === 'super_admin' && <td className="row-actions"><span>{message.read === true ? 'পড়েছেন' : 'নতুন'}</span><button className="row-action row-delete" disabled={busy} onClick={() => void deleteMessage(message)}>মুছুন</button></td>}</tr>)}</tbody></table>{!messages.length && <div className="table-empty">এখনো কোনো বার্তা নেই</div>}</div></section></>
}
type FormField = { key: string; label: string; type?: string; required?: boolean; options?: { value: string; label: string }[] }
type DepositReceipt = { kind: 'monthly' | 'annual'; receiptNumber: string; memberName: string; memberNumber: string; amount: number; date: string; period: string; paymentMethod: string; reference: string }
function makeReceiptImage(receipt: DepositReceipt): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas'); canvas.width = 1400; canvas.height = 660
    const ctx = canvas.getContext('2d')
    if (!ctx) { reject(new Error('Receipt image is unavailable')); return }
    const finish = () => {
      const bg = ctx.createLinearGradient(0, 0, 1400, 660); bg.addColorStop(0, '#fbf9ee'); bg.addColorStop(.5, '#fffef9'); bg.addColorStop(1, '#eef6ef')
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 1400, 660)
      ctx.strokeStyle = '#164f40'; ctx.lineWidth = 10; ctx.strokeRect(20, 20, 1360, 620)
      ctx.strokeStyle = '#c9a44e'; ctx.lineWidth = 3; ctx.strokeRect(37, 37, 1326, 586)
      ctx.strokeStyle = '#d7c487'; ctx.lineWidth = 1; ctx.strokeRect(48, 48, 1304, 564)
      for (const [x, y] of [[64,64], [1336,64], [64,596], [1336,596]]) { ctx.beginPath(); ctx.arc(x,y,9,0,Math.PI*2); ctx.fillStyle='#c6a24d'; ctx.fill() }
      if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 78, 76, 86, 86)
      ctx.textAlign = 'left'; ctx.fillStyle = '#174e40'; ctx.font = 'bold 38px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('স্বপ্নতরী', 180, 113)
      ctx.fillStyle = '#6c8075'; ctx.font = '20px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('লক্ষ্য সুদূরপ্রসারী', 182, 145)
      ctx.textAlign = 'right'; ctx.fillStyle = '#9b7a30'; ctx.font = 'bold 21px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(receipt.kind === 'monthly' ? 'মাসিক সঞ্চয় জমার রসিদ' : 'বার্ষিক ফি জমার রসিদ', 1310, 91)
      ctx.fillStyle = '#536b5f'; ctx.font = '18px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(`রসিদ নং  ${receipt.receiptNumber}`, 1310, 128)
      ctx.strokeStyle='#d3bf7d'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(78,180); ctx.lineTo(1322,180); ctx.stroke()
      ctx.textAlign='left'; ctx.fillStyle='#73857a'; ctx.font='18px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('প্রাপক / সদস্য', 82, 226)
      ctx.fillStyle='#244c3d'; ctx.font='bold 29px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(receipt.memberName.slice(0,42), 82, 268)
      ctx.fillStyle='#74867b'; ctx.font='18px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(`সদস্য নম্বর  ${receipt.memberNumber}     ·     সময়কাল  ${receipt.period}`, 82, 305)
      ctx.fillStyle='#74867b'; ctx.font='17px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('পরিশোধের পরিমাণ', 82, 366)
      ctx.fillStyle='#174f40'; ctx.font='bold 49px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(fmt(receipt.amount), 82, 426)
      ctx.fillStyle='#78877d'; ctx.font='17px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(`পদ্ধতি: ${receipt.paymentMethod || '—'}${receipt.reference ? `    ·    রেফারেন্স: ${receipt.reference}` : ''}`, 82, 468)
      ctx.fillStyle='#f8f5e8'; ctx.fillRect(1000,205,310,126); ctx.strokeStyle='#c9a44e'; ctx.lineWidth=2; ctx.strokeRect(1000,205,310,126)
      ctx.fillStyle='#8a753e'; ctx.font='17px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('তারিখ',1025,239)
      ctx.fillStyle='#254d3d'; ctx.font='bold 24px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText(prettyDate(receipt.date),1025,281)
      ctx.strokeStyle='#aeb9a9'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(1010,514); ctx.lineTo(1300,514); ctx.stroke()
      ctx.textAlign='center'; ctx.fillStyle='#7b887d'; ctx.font='16px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('অনুমোদিত স্বাক্ষর',1155,542)
      ctx.textAlign='left'; ctx.fillStyle='#a28a4b'; ctx.font='15px Bornomala, "Noto Sans Bengali", sans-serif'; ctx.fillText('স্বপ্নতরী সমবায় · ডিজিটাল জমার রসিদ',82,570)
      ctx.textAlign='right'; ctx.fillStyle='#74857a'; ctx.fillText('হিসাবে জমা সংরক্ষিত হয়েছে',1310,570)
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Receipt image could not be created')), 'image/png')
    }
    const logo = new Image(); logo.onload = finish; logo.onerror = finish; logo.src = logoUrl
  })
}
async function shareReceipt(receipt: DepositReceipt): Promise<{ shared: true } | { shared: false; unsupported: true } | { shared: false; cancelled: true }> {
  const blob = await makeReceiptImage(receipt)
  const file = new File([blob], `${receipt.receiptNumber}.png`, { type: 'image/png' })
  if (!navigator.share || !navigator.canShare?.({ files: [file] })) return { shared: false, unsupported: true }
  try {
    await navigator.share({ files: [file], title: 'স্বপ্নতরী জমার cheque' })
    return { shared: true }
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return { shared: false, cancelled: true }
    throw error
  }
}
const membersField: FormField = { key: 'member_id', label: 'সদস্য', type: 'select', required: true }
function ModulePage({ page, label, role, userId, email }: { page: string; label: string; role: string; userId: string; email: string }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [members, setMembers] = useState<{ id: string; member_id: string; full_name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [copyFeedback, setCopyFeedback] = useState('')
  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  const [totalRows, setTotalRows] = useState(0)
  const [receipt, setReceipt] = useState<DepositReceipt | null>(null)
  const [receiptShareFeedback, setReceiptShareFeedback] = useState('')
  const [importFeedback, setImportFeedback] = useState('')
  const [memberLedger, setMemberLedger] = useState<{ member: { id: string; member_id: string; full_name: string }; rows: Record<string, unknown>[] } | null>(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)
  const loadSequence = useRef(0)
  const activePage = useRef(page)
  activePage.current = page
  const tablePages: TableKey[] = ['members', 'monthly_savings', 'annual_fees', 'share_registry', 'payment_accounts', 'financial_transactions', 'investments', 'qard_hasan_loans']
  const fields: Partial<Record<TableKey, FormField[]>> = {
    members: [{ key: 'full_name', label: 'পূর্ণ নাম', required: true }, { key: 'father_name', label: 'পিতার নাম' }, { key: 'mother_name', label: 'মাতার নাম' }, { key: 'mobile', label: 'সদস্যের ফোন নম্বর', required: true }, { key: 'email', label: 'সদস্যের Gmail (login)', type: 'email', required: true }, { key: 'whatsapp', label: 'হোয়াটসঅ্যাপ নম্বর' }, { key: 'share_number', label: 'শেয়ার নম্বর', required: true }, { key: 'joining_date', label: 'যোগদানের তারিখ', type: 'date', required: true }, { key: 'present_address', label: 'বর্তমান ঠিকানা' }, { key: 'permanent_address', label: 'স্থায়ী ঠিকানা' }, { key: 'notes', label: 'অতিরিক্ত তথ্য' }],
    monthly_savings: [membersField, { key: 'amount', label: 'জমার পরিমাণ', type: 'number', required: true }, { key: 'collection_month', label: 'মাস (জুন থেকে)', type: 'select', required: true, options: fiscalMonths.map((month) => ({ value: String(month), label: monthName(month) })) }, { key: 'collection_year', label: 'অর্থবছর (জুন–মে)', type: 'select', required: true, options: fiscalYearOptions }, { key: 'payment_date', label: 'জমার তারিখ', type: 'date', required: true }, { key: 'payment_method', label: 'পরিশোধ পদ্ধতি' }, { key: 'reference_number', label: 'রেফারেন্স নম্বর' }],
    annual_fees: [membersField, { key: 'financial_year', label: 'অর্থবছর (জুন–মে)', type: 'select', required: true, options: fiscalYearOptions.map((option) => ({ value: fiscalYearLabel(Number(option.value)), label: option.label })) }, { key: 'amount', label: 'ফি-এর পরিমাণ', type: 'number', required: true }, { key: 'payment_date', label: 'পরিশোধের তারিখ', type: 'date', required: true }, { key: 'payment_method', label: 'পরিশোধ পদ্ধতি' }],
    share_registry: [membersField, { key: 'share_number', label: 'শেয়ার নম্বর', required: true }, { key: 'share_value', label: 'শেয়ারের মূল্য', type: 'number', required: true }, { key: 'issue_date', label: 'ইস্যুর তারিখ', type: 'date', required: true }, { key: 'payment_status', label: 'পরিশোধ অবস্থা', type: 'select', required: true, options: [{ value: 'paid', label: 'পরিশোধিত' }, { value: 'unpaid', label: 'অপরিশোধিত' }] }, { key: 'ownership_status', label: 'মালিকানা অবস্থা', type: 'select', required: true, options: [{ value: 'active', label: 'সক্রিয়' }, { value: 'transferred', label: 'হস্তান্তরিত' }, { value: 'cancelled', label: 'বাতিল' }] }],
    payment_accounts: [{ key: 'provider_name', label: 'ব্যাংক / সেবার নাম', required: true }, { key: 'account_type', label: 'ধরন', type: 'select', required: true, options: [{ value: 'bank', label: 'ব্যাংক' }, { value: 'mobile_financial', label: 'মোবাইল ফাইন্যান্স (bKash/Nagad/Rocket)' }, { value: 'other', label: 'অন্যান্য' }] }, { key: 'account_holder', label: 'হিসাবধারীর নাম', required: true }, { key: 'account_number', label: 'Account number / মোবাইল নম্বর', required: true }, { key: 'branch', label: 'শাখা (ব্যাংক হলে)' }, { key: 'instructions', label: 'সদস্যদের জন্য নির্দেশনা' }],
    financial_transactions: [{ key: 'transaction_date', label: 'লেনদেনের তারিখ', type: 'date', required: true }, { key: 'transaction_type', label: 'ধরন', type: 'select', required: true, options: [{ value: 'income', label: 'আয়' }, { value: 'expense', label: 'ব্যয়' }] }, { key: 'category', label: 'খাত', required: true }, { key: 'amount', label: 'পরিমাণ', type: 'number', required: true }, { key: 'description', label: 'বিবরণ', required: true }, { key: 'reference_number', label: 'রেফারেন্স নম্বর' }, { key: 'payment_method', label: 'পরিশোধ পদ্ধতি' }],
    investments: [{ key: 'title', label: 'বিনিয়োগের নাম', required: true }, { key: 'investment_type', label: 'বিনিয়োগের ধরন', required: true }, { key: 'invested_amount', label: 'বিনিয়োগকৃত অর্থ', type: 'number', required: true }, { key: 'current_value', label: 'বর্তমান মূল্য', type: 'number', required: true }, { key: 'start_date', label: 'শুরুর তারিখ', type: 'date', required: true }, { key: 'maturity_date', label: 'মেয়াদপূর্তির তারিখ', type: 'date' }, { key: 'notes', label: 'বিবরণ' }],
    qard_hasan_loans: [membersField, { key: 'principal_amount', label: 'ঋণের পরিমাণ', type: 'number', required: true }, { key: 'disbursement_date', label: 'প্রদানের তারিখ', type: 'date', required: true }, { key: 'notes', label: 'বিবরণ' }],
  }
  const columns: Partial<Record<TableKey, { key: string; label: string; money?: boolean }[]>> = {
    members: [{ key: 'member_id', label: 'সদস্য নম্বর' }, { key: 'full_name', label: 'নাম' }, { key: 'share_number', label: 'শেয়ার নম্বর' }, { key: 'mobile', label: 'মোবাইল' }, { key: 'email', label: 'লগইন Gmail' }, { key: 'joining_date', label: 'যোগদানের তারিখ' }, { key: 'status', label: 'অবস্থা' }],
    monthly_savings: [{ key: 'receipt_number', label: 'রসিদ নম্বর' }, { key: 'member_id', label: 'সদস্য আইডি' }, { key: 'collection_month', label: 'মাস' }, { key: 'collection_year', label: 'অর্থবছর' }, { key: 'amount', label: 'পরিমাণ', money: true }, { key: 'payment_date', label: 'তারিখ' }],
    annual_fees: [{ key: 'receipt_number', label: 'রসিদ নম্বর' }, { key: 'member_id', label: 'সদস্য আইডি' }, { key: 'financial_year', label: 'অর্থবছর' }, { key: 'amount', label: 'পরিমাণ', money: true }, { key: 'payment_date', label: 'তারিখ' }],
    share_registry: [{ key: 'share_number', label: 'শেয়ার নম্বর' }, { key: 'member_id', label: 'সদস্য আইডি' }, { key: 'share_value', label: 'শেয়ারের মূল্য', money: true }, { key: 'payment_status', label: 'পরিশোধ' }, { key: 'ownership_status', label: 'মালিকানা' }, { key: 'issue_date', label: 'ইস্যুর তারিখ' }],
    payment_accounts: [{ key: 'provider_name', label: 'ব্যাংক / সেবা' }, { key: 'account_type', label: 'ধরন' }, { key: 'account_holder', label: 'হিসাবধারী' }, { key: 'account_number', label: 'Account / ফোন নম্বর' }, { key: 'branch', label: 'শাখা' }, { key: 'instructions', label: 'নির্দেশনা' }],
    financial_transactions: [{ key: 'transaction_number', label: 'লেনদেন নম্বর' }, { key: 'transaction_type', label: 'ধরন' }, { key: 'category', label: 'খাত' }, { key: 'description', label: 'বিবরণ' }, { key: 'amount', label: 'পরিমাণ', money: true }, { key: 'transaction_date', label: 'তারিখ' }],
    investments: [{ key: 'title', label: 'বিনিয়োগ' }, { key: 'investment_type', label: 'ধরন' }, { key: 'invested_amount', label: 'বিনিয়োগকৃত', money: true }, { key: 'current_value', label: 'বর্তমান মূল্য', money: true }, { key: 'status', label: 'অবস্থা' }],
    qard_hasan_loans: [{ key: 'member_id', label: 'সদস্য আইডি' }, { key: 'principal_amount', label: 'মূল ঋণ', money: true }, { key: 'outstanding_amount', label: 'বকেয়া', money: true }, { key: 'disbursement_date', label: 'প্রদানের তারিখ' }, { key: 'status', label: 'অবস্থা' }],
  }
  const searchableColumns: Partial<Record<TableKey, string[]>> = {
    members: ['member_id','share_number','full_name','father_name','mother_name','mobile','whatsapp','email','present_address','permanent_address','notes'],
    monthly_savings: ['receipt_number','payment_method','reference_number','notes'],
    annual_fees: ['receipt_number','financial_year','payment_method','reference_number','notes'],
    share_registry: ['share_number','payment_status','ownership_status'],
    payment_accounts: ['provider_name','account_type','account_holder','account_number','branch','instructions'],
    financial_transactions: ['transaction_number','category','description','reference_number','payment_method'],
    investments: ['title','investment_type','status','notes'],
    qard_hasan_loans: ['notes','status'],
  }
  const load = async (targetPage = pageIndex) => {
    const requestId = ++loadSequence.current
    const requestedPage = page
    const isCurrentRequest = () => loadSequence.current === requestId && activePage.current === requestedPage
    if (!firebaseDb || !tablePages.includes(requestedPage as TableKey)) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const term = searchQuery.trim().toLowerCase()
      if (requestedPage === 'monthly_savings' || requestedPage === 'annual_fees') {
        const [entries, people] = await Promise.all([
          fetchAllRows((from, to) => firebaseDb!.from(requestedPage).select('*').order('created_at', { ascending: false }).range(from, to)),
          fetchAllRows((from, to) => firebaseDb!.from('members').select('id,member_id,full_name,share_number').order('member_number').range(from, to)),
        ])
        if (!isCurrentRequest()) return
        if (entries.error || people.error) { setError('জমা বা সদস্যের সম্পূর্ণ তালিকা আনা যায়নি। রিফ্রেশ করে আবার চেষ্টা করুন।'); setRows([]); setMembers([]); setTotalRows(0); return }
        const memberRows = (people.data ?? []) as { id: string; member_id: string; full_name: string; share_number?: string }[]
        const memberById = new Map(memberRows.map((member) => [member.id, member]))
        const allEntries = (entries.data ?? []) as Record<string, unknown>[]
        const filtered = term ? allEntries.filter((row) => {
          const member = memberById.get(String(row.member_id ?? ''))
          return [member?.full_name, member?.member_id, ...Object.values(row)].some((value) => String(value ?? '').toLowerCase().includes(term))
        }) : allEntries
        setMembers(memberRows); setRows(filtered)
        // The monthly and annual views represent the current member roster.
        // Unlinked historical records stay in storage but are not shown as extra members.
        setTotalRows(memberRows.length)
        return
      }
      let builder = firebaseDb.from(requestedPage as TableKey).select('*', { count: 'exact' })
      const safeTerm = searchQuery.trim().replace(/[,%()*\\]/g, ' ').replace(/\s+/g, ' ')
      const columnsToSearch = searchableColumns[requestedPage as TableKey] ?? []
      if (safeTerm && columnsToSearch.length) builder = builder.or(columnsToSearch.map((column) => `${column}.ilike.%${safeTerm}%`).join(','))
      const query = await builder.order('created_at', { ascending: false }).range(targetPage * 100, targetPage * 100 + 99)
      if (!isCurrentRequest()) return
      if (query.error) { setError('এই পাতার তথ্য আনা যায়নি। সংযোগ ঠিক করে আবার রিফ্রেশ করুন।'); setRows([]); setTotalRows(0) }
      else { setRows((query.data ?? []) as Record<string, unknown>[]); setTotalRows(query.count ?? 0) }
      if (['monthly_savings', 'annual_fees', 'share_registry'].includes(requestedPage)) {
        const result = await fetchAllRows((from,to) => firebaseDb!.from('members').select('id,member_id,full_name,share_number').order('member_number').range(from,to))
        if (!isCurrentRequest()) return
        if (!result.error) setMembers((result.data ?? []) as { id: string; member_id: string; full_name: string; share_number?: string }[])
      }
    } catch {
      if (isCurrentRequest()) {
        setError('তথ্য লোড করার সময় সাময়িক সমস্যা হয়েছে। আবার চেষ্টা করুন।')
        setRows([]); setTotalRows(0)
      }
    } finally {
      if (isCurrentRequest()) setLoading(false)
    }
  }
  useEffect(() => { setRows([]); setPageIndex(0); setSearch(''); setSearchQuery(''); setMemberLedger(null) }, [page])
  useEffect(() => { const timer = window.setTimeout(() => { setSearchQuery(search); setPageIndex(0) }, 320); return () => window.clearTimeout(timer) }, [search])
  useEffect(() => { if (pageIndex === 0 || !['monthly_savings', 'annual_fees'].includes(page)) void load(pageIndex) }, [page, pageIndex, searchQuery])
  const currentFields = fields[page as TableKey]
  const currentColumns = columns[page as TableKey] ?? []
  const memberAccountRows = ['monthly_savings', 'annual_fees'].includes(page) ? members.flatMap((member) => {
    const memberRecords = rows.filter((row) => String(row.member_id ?? '') === member.id)
    const term = searchQuery.trim().toLowerCase()
    if (term && !memberRecords.length && ![member.full_name, member.member_id].some((value) => String(value ?? '').toLowerCase().includes(term))) return []
    const periodKeys = memberRecords.map((row) => page === 'monthly_savings'
      ? (row.collection_year != null && row.collection_year !== '' && row.collection_month != null && row.collection_month !== '' ? `${String(row.collection_year)}-${String(row.collection_month)}` : '')
      : String(row.financial_year ?? '')).filter(Boolean)
    const periods = new Set(periodKeys)
    const duplicatePeriods = periodKeys.length - periods.size
    return {
      id: member.id,
      member_id: member.id,
      member_name: member.full_name,
      member_code: member.member_id,
      total_amount: memberRecords.reduce((total, row) => total + Number(row.amount ?? 0), 0),
      record_count: periods.size,
      duplicate_period_count: duplicatePeriods,
      latest_date: memberRecords.reduce((latest, row) => {
        const date = String(row.payment_date ?? '')
        return date > latest ? date : latest
      }, ''),
      records: memberRecords,
    }
  }) : []
  const groupedRows = memberAccountRows.sort((a, b) => a.member_name.localeCompare(b.member_name, 'bn'))
  const duplicatePeriodCount = groupedRows.reduce((total, row) => total + row.duplicate_period_count, 0)
  const unlinkedRows = ['monthly_savings', 'annual_fees'].includes(page)
    ? rows.filter((row) => !members.some((member) => member.id === String(row.member_id ?? '')))
    : []
  const visibleRows = (['monthly_savings', 'annual_fees'].includes(page) ? groupedRows.slice(pageIndex * 100, pageIndex * 100 + 100) : rows) as unknown as Record<string, unknown>[]
  const displayColumns = ['monthly_savings', 'annual_fees'].includes(page)
    ? [{ key: 'member_id', label: 'সদস্য' }, { key: 'record_count', label: page === 'monthly_savings' ? 'মাসের সংখ্যা' : 'অর্থবছরের সংখ্যা' }, { key: 'total_amount', label: 'মোট জমা', money: true }, { key: 'latest_date', label: 'সর্বশেষ জমার তারিখ' }]
    : currentColumns
  const copyAccountNumber = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setCopyFeedback('নম্বর কপি হয়েছে।') }
    catch { setCopyFeedback('কপি করা যায়নি—নম্বরটি চেপে ধরে কপি করুন।') }
  }
  const openMemberLedger = async (member: { id: string; member_id: string; full_name: string }) => {
    if (!firebaseDb || !['monthly_savings', 'annual_fees'].includes(page)) return
    setMemberLedger({ member, rows: [] }); setLedgerLoading(true)
    const collectionName = page as 'monthly_savings' | 'annual_fees'
    const result = await fetchAllRows((from, to) => firebaseDb!.from(collectionName).select('*').eq('member_id', member.id).order(collectionName === 'monthly_savings' ? 'collection_year' : 'financial_year', { ascending: false }).range(from, to))
    if (result.error) setError('এই সদস্যের জমার বিস্তারিত আনা যায়নি। আবার চেষ্টা করুন।')
    else setMemberLedger({ member, rows: (result.data ?? []) as Record<string, unknown>[] })
    setLedgerLoading(false)
  }
  const importMonthlySheet = async (file?: File) => {
    if (!file || page !== 'monthly_savings' || role !== 'super_admin' || !firebaseDb) return
    setSaving(true); setError(''); setImportFeedback('শিটের তথ্য যাচাই হচ্ছে…')
    try {
      const imported = JSON.parse(await file.text()) as { financialYear?: string; rows?: { row: number; cells: Record<string, string> }[] } | { row: number; cells: Record<string, string> }[]
      const source = Array.isArray(imported) ? imported : imported.rows ?? []
      const yearLabel = Array.isArray(imported) ? '2025/26' : String(imported.financialYear ?? '')
      const fiscalStartYear = Number(yearLabel.match(/^(\d{4})\/\d{2}$/)?.[1])
      if (!source.length || !Number.isInteger(fiscalStartYear)) throw new Error('শিটের অর্থবছর বা সারির তথ্য ঠিকভাবে পড়া যায়নি।')
      const people = await fetchAllRows((from,to) => firebaseDb!.from('members').select('id,member_id,full_name,share_number').range(from,to))
      const current = await fetchAllRows((from,to) => firebaseDb!.from('monthly_savings').select('id,member_id,collection_month,collection_year').range(from,to))
      if (people.error || current.error) throw new Error('সদস্য বা আগের জমার তালিকা যাচাই করা যায়নি।')
      const byShare = new Map<string, any>()
      const duplicateShares = new Set<string>()
      for (const member of people.data ?? []) {
        const share = String((member as any).share_number ?? '').replace(/\s/g, '')
        if (!share) continue
        if (byShare.has(share)) duplicateShares.add(share)
        else byShare.set(share, member)
      }
      if (duplicateShares.size) throw new Error(`অ্যাপে ${duplicateShares.size}টি শেয়ার নম্বর একাধিক সদস্যের সঙ্গে মিলে গেছে। নিরাপত্তার জন্য কিছুই যোগ করা হয়নি।`)
      const seen = new Set((current.data ?? []).map((r: any) => `${r.member_id}|${r.collection_year}|${r.collection_month}`))
      const monthColumns = [{ column: 'D', month: 6, year: fiscalStartYear }, ...['E','F','G','H','I','J'].map((column, i) => ({ column, month: i + 7, year: fiscalStartYear })), ...['K','L','M','N','O'].map((column, i) => ({ column, month: i + 1, year: fiscalStartYear + 1 }))]
      const imports: Record<string, unknown>[] = []
      let unmatched = 0, invalid = 0, duplicates = 0
      for (const row of source) {
        const cells = row.cells ?? {}
        if (!cells.C || !cells.B) continue
        const member: any = byShare.get(String(cells.C).replace(/\s/g, ''))
        if (!member) { unmatched++; continue }
        for (const period of monthColumns) {
          const raw = String(cells[period.column] ?? '').trim()
          if (!raw) continue
          const amount = Number(raw)
          if (!Number.isFinite(amount) || amount <= 0) { invalid++; continue }
          const key = `${member.id}|${period.year}|${period.month}`
          if (seen.has(key)) { duplicates++; continue }
          seen.add(key)
          const fiscalYear = yearLabel
          const memberKey = receiptKey(String(member.member_id))
          const monthLabel = String(period.month).padStart(2, '0')
          const day = new Date(Date.UTC(period.year, period.month, 0)).getUTCDate()
          imports.push({ member_id: member.id, amount, collection_month: period.month, collection_year: period.year, payment_date: `${period.year}-${monthLabel}-${String(day).padStart(2, '0')}`, payment_method: 'শিট আমদানি', reference_number: `শেয়ারভিত্তিক মাসিক ফি হিসাব ${fiscalYear}`, receipt_number: `MS-${memberKey}-${yearLabel.replace('/', '-')}-${monthLabel}-01`, created_by: userId })
        }
      }
      if (unmatched) throw new Error(`শেয়ার নম্বর মেলেনি ${unmatched}টি। কিছুই যোগ করা হয়নি।`)
      let saved = 0
      for (let i = 0; i < imports.length; i += 20) {
        const result = await firebaseDb.from('monthly_savings').insert(imports.slice(i, i + 20))
        if (result.error) throw new Error(`সংরক্ষণে সমস্যা হয়েছে। ${saved}টি যোগ হয়েছে; বাকি অংশ যোগ হয়নি: ${result.error.message}`)
        saved += Math.min(20, imports.length - i)
        setImportFeedback(`মাসিক জমা যোগ হচ্ছে… ${saved}/${imports.length}`)
      }
      setImportFeedback(`সম্পন্ন: ${saved}টি নতুন জমা যোগ, ${duplicates}টি আগে ছিল বলে বাদ, ${invalid}টি ফাঁকা/লেখা অঙ্ক বাদ।`)
      await load(0)
    } catch (e) { setError((e as Error).message || 'শিট পড়া যায়নি।'); setImportFeedback('') }
    finally { setSaving(false) }
  }
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!firebaseDb || !currentFields) return
    const formElement = event.currentTarget
    setSaving(true); setError('')
    const form = new FormData(formElement)
    const payload = Object.fromEntries(form.entries()) as Record<string, string>
    let receiptFiscalYear = ''
    const selectedMember = payload.member_id ? members.find((m) => m.id === payload.member_id) : undefined
    if (payload.member_id && !selectedMember) { setError('সদস্য বেছে নিন।'); setSaving(false); return }
    try {
      let result: { error: { message: string } | null }
      let receiptNumber = ''
      if (page === 'monthly_savings') {
        const startYear = Number(payload.collection_year)
        const month = Number(payload.collection_month)
        if (!Number.isInteger(startYear) || !Number.isInteger(month) || month < 1 || month > 12) throw new Error('সঠিক অর্থবছর ও মাস নির্বাচন করুন।')
        receiptFiscalYear = fiscalYearLabel(startYear)
        payload.collection_year = String(month < 6 ? startYear + 1 : startYear)
      }
      if (page === 'monthly_savings' && selectedMember) {
        if (editing) {
          const matches = await withTimeout(firebaseDb.from('monthly_savings').select('id').eq('member_id', selectedMember.id).eq('collection_year', payload.collection_year).eq('collection_month', payload.collection_month))
          if (matches.error) throw new Error('একই মাসের জমা যাচাই করা যায়নি। আবার চেষ্টা করুন।')
          if ((matches.data ?? []).some((row: any) => row.id !== editing.id)) throw new Error('এই সদস্যের ওই মাসে আরেকটি জমা আছে। অন্য মাস নির্বাচন করুন।')
          receiptNumber = String(editing.receipt_number ?? '')
        } else {
          const existing = await withTimeout(firebaseDb.from('monthly_savings').select('id', { count: 'exact', head: true }).eq('member_id', selectedMember.id).eq('collection_year', payload.collection_year).eq('collection_month', payload.collection_month))
          if (existing.error) throw new Error('একই মাসের রসিদ নম্বর যাচাই করা যায়নি। আবার চেষ্টা করুন।')
          receiptNumber = `MS-${receiptKey(selectedMember.member_id)}-${receiptKey(receiptFiscalYear)}-${String(payload.collection_month).padStart(2, '0')}-${String((existing.count ?? 0) + 1).padStart(2, '0')}`
        }
      } else if (page === 'annual_fees' && selectedMember) {
        const startYear = Number(payload.financial_year.slice(0, 4))
        const legacyYears = [payload.financial_year, String(startYear), `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`]
        const duplicateRows = await Promise.all(legacyYears.map((financialYear) => withTimeout(firebaseDb!.from('annual_fees').select('id', editing ? undefined : { count: 'exact', head: true }).eq('member_id', selectedMember.id).eq('financial_year', financialYear))))
        if (duplicateRows.some((existing) => existing.error)) throw new Error('একই অর্থবছরের রসিদ নম্বর যাচাই করা যায়নি। আবার চেষ্টা করুন।')
        if (editing) {
          if (duplicateRows.some((existing) => (existing.data ?? []).some((row: any) => row.id !== editing.id))) throw new Error('এই সদস্যের ওই অর্থবছরে আরেকটি বার্ষিক জমা আছে। অন্য অর্থবছর নির্বাচন করুন।')
          receiptNumber = String(editing.receipt_number ?? '')
        } else {
          const existingCount = duplicateRows.reduce((sum, existing) => sum + (existing.count ?? 0), 0)
          receiptNumber = `AF-${receiptKey(selectedMember.member_id)}-${receiptKey(payload.financial_year)}-${String(existingCount + 1).padStart(2, '0')}`
        }
      }
      if (page === 'payment_accounts') {
        if (!payload.provider_name?.trim() || !payload.account_holder?.trim() || !payload.account_number?.trim()) { setError('ব্যাংক/সেবার নাম, হিসাবধারী ও account number দিন।'); setSaving(false); return }
        const accountPayload = Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, value.trim()]))
        result = editing && typeof editing.id === 'string'
          ? await withTimeout(firebaseDb.from('payment_accounts').update({ ...accountPayload, updated_by: userId }).eq('id', editing.id))
          : await withTimeout(firebaseDb.from('payment_accounts').insert({ ...accountPayload, created_by: userId }))
      } else if (page === 'financial_transactions') {
        const { transaction_type, ...fields } = payload
        const posted = await withTimeout(firebaseDb.rpc('post_financial_transaction', { payload: { ...fields, transaction_type, amount: Number(fields.amount), transaction_number: `SWT-TXN-${crypto.randomUUID()}` } }))
        result = { error: posted.error }
      } else if ((page === 'monthly_savings' || page === 'annual_fees') && editing && typeof editing.id === 'string') {
        result = await withTimeout(firebaseDb.rpc('update_collection_record', { table: page, id: editing.id, patch: { ...payload, amount: Number(payload.amount), receipt_number: receiptNumber } }))
      } else if (page === 'members' && editing && typeof editing.id === 'string') {
        result = await withTimeout(firebaseDb.from('members').update({ ...payload, share_number: payload.share_number || null }).eq('id', editing.id))
      } else if (page === 'members') {
        const inserted = await withTimeout(firebaseDb.from('members').insert({ ...payload, share_number: payload.share_number || null, status: 'active' }).select('id').single())
        result = { error: inserted.error }
      } else if (page === 'investments') result = await withTimeout(firebaseDb.from('investments').insert({ ...payload, invested_amount: Number(payload.invested_amount), current_value: Number(payload.current_value), maturity_date: payload.maturity_date || null, notes: payload.notes || null, status: 'active', created_by: userId }))
      else if (page === 'qard_hasan_loans') result = await withTimeout(firebaseDb.from('qard_hasan_loans').insert({ member_id: payload.member_id, principal_amount: Number(payload.principal_amount), outstanding_amount: Number(payload.principal_amount), disbursement_date: payload.disbursement_date, notes: payload.notes || null, status: 'active', approved_by: userId }))
      else if (page === 'monthly_savings') result = await withTimeout(firebaseDb.from('monthly_savings').insert({ ...payload, amount: Number(payload.amount), member_id: payload.member_id, receipt_number: receiptNumber, created_by: userId }))
      else if (page === 'annual_fees') result = await withTimeout(firebaseDb.from('annual_fees').insert({ ...payload, amount: Number(payload.amount), receipt_number: receiptNumber, created_by: userId }))
      else result = await withTimeout(firebaseDb.from('share_registry').insert({ ...payload, share_value: Number(payload.share_value), member_id: payload.member_id, created_by: userId }))

      if (result.error) {
        const duplicate = result.error.message.toLowerCase().includes('duplicate') || result.error.message.toLowerCase().includes('unique')
        setError(duplicate ? 'এই সদস্যের জন্য ওই মাস বা অর্থবছরের এন্ট্রি আগে থেকেই আছে। তালিকা রিফ্রেশ করুন; আবার জমা দেবেন না।' : 'তথ্য সংরক্ষণ হয়নি। প্রয়োজনীয় তথ্য ও ডেটাবেস নীতি যাচাই করুন।')
      } else {
        if ((page === 'monthly_savings' || page === 'annual_fees') && !editing) {
          const member = members.find((m) => m.id === payload.member_id)
          if (member) { setReceiptShareFeedback(''); setReceipt({ kind: page === 'monthly_savings' ? 'monthly' : 'annual', receiptNumber, memberName: member.full_name, memberNumber: member.member_id, amount: Number(payload.amount), date: payload.payment_date, period: page === 'monthly_savings' ? `${monthName(Number(payload.collection_month))} ${receiptFiscalYear}` : payload.financial_year, paymentMethod: payload.payment_method || '', reference: payload.reference_number || '' }) }
        }
        setFormOpen(false); setEditing(null); formElement.reset(); if (!editing) setPageIndex(0); setSaving(false)
        void load(0).catch(() => setError('তথ্য সংরক্ষিত হয়েছে, তবে তালিকা আপডেট হয়নি। রিফ্রেশ করে দেখুন।'))
        if (memberLedger) void openMemberLedger(memberLedger.member)
      }
    } catch (e) {
      setError(e instanceof Error && !e.message.toLowerCase().includes('deadline') ? e.message : 'সাড়া পেতে বেশি সময় লাগছে, তাই সংরক্ষণ নিশ্চিত করা যায়নি। আগে তালিকা রিফ্রেশ করে দেখুন—রেকর্ড থাকলে আবার জমা দেবেন না।')
    } finally {
      setSaving(false)
    }
  }
  const deleteMember = async (row: Record<string, unknown>) => {
    if (!firebaseDb || typeof row.id !== 'string') return
    const fullName = String(row.full_name ?? '')
    if (!window.confirm(`“${fullName}” সদস্যকে স্থায়ীভাবে মুছবে? তার ব্যক্তিগত তথ্য ও লগইন সংযোগ মুছবে; আর্থিক হিসাব পরিচয় ছাড়া থাকবে।`)) return
    if (window.prompt(`নিশ্চিত করতে সদস্যের নামটি লিখুন: ${fullName}`)?.trim() !== fullName) { setError('নাম মেলেনি, মুছে ফেলা হয়নি।'); return }
    setSaving(true); setError('')
    const result = await firebaseDb.rpc('delete_member_and_anonymize', { target_member_id: row.id })
    if (result.error) setError(result.error.message.includes('function') ? 'মুছে ফেলার ডেটাবেস পরিবর্তনটি এখনো Firebase-এ চালানো হয়নি।' : 'সদস্য মুছে ফেলা যায়নি। ডেটাবেসের অনুমতি যাচাই করুন।')
    else { setPageIndex(0); await load(0); setError(`${fullName}র সদস্য-পরিচয় ও লগইন মুছে গেছে। আর্থিক হিসাব পরিচয়হীনভাবে সংরক্ষিত আছে।`) }
    setSaving(false)
  }
  const deleteRecord = async (row: Record<string, unknown>) => {
    if (!firebaseDb || typeof row.id !== 'string') return
    const identity = String(row.provider_name ?? row.receipt_number ?? row.transaction_number ?? row.share_number ?? row.title ?? row.full_name ?? row.id)
    const money = row.amount ?? row.share_value ?? row.principal_amount
    const extra = money === undefined ? '' : ` · ৳${new Intl.NumberFormat('bn-BD').format(Number(money))}`
    if (!window.confirm(`“${identity}${extra}” রেকর্ডটি স্থায়ীভাবে মুছবেন?${['monthly_savings', 'annual_fees', 'share_registry', 'financial_transactions'].includes(page) ? ' এর সাথে যুক্ত ledger এন্ট্রিও মুছে যাবে।' : ''}`)) return
    setSaving(true); setError('')
    const result = await firebaseDb.rpc('delete_record', { table: page, id: row.id })
    if (result.error) setError(`রেকর্ড মুছে ফেলা যায়নি। ${result.error.message}`)
    else { setError('রেকর্ডটি মুছে ফেলা হয়েছে।'); await load(pageIndex); if (memberLedger) void openMemberLedger(memberLedger.member) }
    setSaving(false)
  }
    if (page === 'funds') return <FundModule label={label} />
  if (page === 'messages') return <MessagesModule role={role} userId={userId} />
  if (page === 'reports') return <ReportModule label={label} />
  if (page === 'constitution') return <ConstitutionPage />
  if (page === 'settings') return <SettingsModule userId={userId} email={email} />
  if (!tablePages.includes(page as TableKey)) return <><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · ব্যবস্থাপনা</div><h1>{label}</h1><p>এই মডিউলটি প্রস্তুত করা বাকি।</p></div></div><section className="panel module-panel"><div className="module-empty"><div className="chart-mark"><LayoutDashboard size={23} /></div><h2>এই অংশটি এখনো প্রস্তুত নয়</h2><p>এখানে কোনো নমুনা হিসাব দেখানো হচ্ছে না। বাস্তব ডেটা ও নিরাপদ কার্যপ্রবাহ যুক্ত না হওয়া পর্যন্ত এই মডিউলটি বন্ধ আছে।</p></div></section></>
  return <><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · ব্যবস্থাপনা</div><h1>{label}</h1><p>{page === 'payment_accounts' ? 'সদস্যদের জন্য প্রতিষ্ঠানের জমা গ্রহণের ব্যাংক ও মোবাইল অ্যাকাউন্ট · শুধু তথ্য, কোনো payment gateway নয়' : ['monthly_savings', 'annual_fees'].includes(page) ? `সদস্যভিত্তিক তালিকা · ${new Intl.NumberFormat('bn-BD').format(groupedRows.length)} জন সদস্য · নাম চাপলে বিস্তারিত` : `ডেটাবেসে থাকা সব রেকর্ড · মোট ${new Intl.NumberFormat('bn-BD').format(totalRows)}টি`}</p></div>{currentFields && role === 'super_admin' && <button className="primary-button" onClick={() => { setEditing(null); setFormOpen(true) }}><Plus size={17} /> {page === 'payment_accounts' ? 'অ্যাকাউন্ট যোগ করুন' : 'নতুন যোগ করুন'}</button>}</div>
    {page === 'payment_accounts' && <div className="member-help"><Landmark size={18} /><span><b>শুধু তথ্য প্রদর্শন:</b> সদস্যরা এই account details দেখে বাইরে থেকে payment করবেন। অ্যাপ টাকা নেবে না বা payment যাচাই করবে না।</span></div>}
    {error && <div className="notice error-notice">{error}</div>}
    {page === 'payment_accounts' && copyFeedback && <div className="notice success-notice">{copyFeedback}</div>}
    {formOpen && currentFields && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setFormOpen(false); setEditing(null) } }}><section className="entry-modal"><div className="modal-heading"><div><b>{editing ? ['monthly_savings', 'annual_fees'].includes(page) ? 'জমার তথ্য সম্পাদনা' : page === 'payment_accounts' ? 'পেমেন্ট অ্যাকাউন্ট সম্পাদনা' : 'সদস্যের তথ্য সম্পাদনা' : page === 'payment_accounts' ? 'নতুন পেমেন্ট অ্যাকাউন্ট' : `নতুন ${label}`}</b><span>{editing ? 'পরিবর্তন সংরক্ষণ করলে তথ্য হালনাগাদ হবে' : 'তথ্য সংরক্ষণ হলে সদস্যরা তাদের অ্যাপে দেখতে পারবেন'}</span></div><button className="close-modal" onClick={() => { setFormOpen(false); setEditing(null) }} aria-label="বন্ধ"><X size={18} /></button></div><form onSubmit={add} className="entry-form"><div className="field-grid">{currentFields.map((field) => <label key={field.key}>{field.label}{field.type === 'select' ? <select name={field.key} required={field.required} defaultValue={editing ? field.key === 'collection_year' ? String(Number(editing.collection_month) < 6 ? Number(editing.collection_year) - 1 : Number(editing.collection_year)) : String(editing[field.key] ?? '') : field.key === 'collection_year' ? String(currentFiscalStartYear) : field.key === 'financial_year' ? fiscalYearLabel(currentFiscalStartYear) : ''}>{field.key === 'member_id' ? <><option value="">সদস্য বেছে নিন</option>{members.map((member) => <option value={member.id} key={member.id}>{member.member_id} · {member.full_name}</option>)}</> : <><option value="">নির্বাচন করুন</option>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</>}</select> : <input name={field.key} type={field.type ?? 'text'} required={field.required} readOnly={Boolean(editing?.auth_user_id && field.key === 'email')} min={field.type === 'number' ? '0.01' : undefined} step={field.type === 'number' ? '0.01' : undefined} defaultValue={editing ? String(editing[field.key] ?? '') : field.key === 'joining_date' || field.key === 'payment_date' || field.key === 'issue_date' || field.key === 'start_date' || field.key === 'disbursement_date' ? todayInDhaka : field.key === 'collection_month' ? String(currentDhakaMonth) : field.key === 'collection_year' ? String(currentFiscalStartYear) : undefined} />}</label>)}</div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => { setFormOpen(false); setEditing(null) }}>বাতিল</button><button className="primary-button" disabled={saving}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</button></div></form></section></div>}
    {page === 'members' && <div className="member-help"><ShieldCheck size={18} /><span><b>সদস্যের Gmail লগইন:</b> সদস্যের Gmail আগে তালিকায় যোগ করুন। সদস্য account খুললে ওই Gmail-এ verification link যাবে; confirm না করা পর্যন্ত account দিয়ে প্রবেশ করা যাবে না।</span></div>}
    {receipt && (
      <div className="modal-backdrop receipt-backdrop">
        <section className="receipt-dialog">
          <div className="receipt-toolbar"><b>জমার রসিদ তৈরি হয়েছে</b><button className="close-modal" onClick={() => setReceipt(null)} aria-label="বন্ধ"><X size={18} /></button></div>
          <article className="receipt-paper premium-cheque">
            <div className="cheque-head"><div className="receipt-brand"><img src={logoUrl} alt="স্বপ্নতরী লোগো" /><div><h2>স্বপ্নতরী</h2><span>লক্ষ্য সুদূরপ্রসারী · সমবায়</span></div></div><div className="cheque-meta"><span>{receipt.kind === 'monthly' ? 'মাসিক সঞ্চয় জমার রসিদ' : 'বার্ষিক ফি জমার রসিদ'}</span><b>{receipt.receiptNumber}</b></div></div>
            <div className="cheque-rule" />
            <div className="cheque-pay-row"><div><span>প্রাপক / সদস্য</span><strong>{receipt.memberName}</strong></div><div className="cheque-date"><span>তারিখ</span><strong>{prettyDate(receipt.date)}</strong></div></div>
            <div className="cheque-amount-row"><div className="cheque-member-details"><span>সদস্য নম্বর</span><b>{receipt.memberNumber}</b><span>সময়কাল</span><b>{receipt.period}</b><span>পরিশোধ পদ্ধতি</span><b>{receipt.paymentMethod || '—'}</b>{receipt.reference && <><span>রেফারেন্স</span><b>{receipt.reference}</b></>}</div><div className="cheque-amount"><span>জমার পরিমাণ</span><strong>{fmt(receipt.amount)}</strong></div></div>
            <div className="cheque-footer"><span>হিসাবে জমা সংরক্ষিত হয়েছে · ডিজিটাল রসিদ</span><div><i />অনুমোদিত স্বাক্ষর</div></div>
          </article>
          <div className="receipt-actions"><button className="secondary-button" onClick={() => window.print()}>প্রিন্ট cheque</button><button className="primary-button" onClick={() => { setReceiptShareFeedback(''); void shareReceipt(receipt).then((result) => { if (result.shared) setReceiptShareFeedback('cheque share menu-তে গেছে—WhatsApp বেছে Send করুন।'); else if ('unsupported' in result && result.unsupported) setReceiptShareFeedback('এই browser image share সমর্থন করে না। ফোনের Chrome browser বা installed app থেকে চেষ্টা করুন।') }).catch(() => setError('cheque share করা যায়নি। আবার চেষ্টা করুন।')) }}>WhatsApp-এ cheque পাঠান</button></div>
          {receiptShareFeedback && <div className="notice success-notice receipt-share-feedback">{receiptShareFeedback}</div>}
        </section>
      </div>
    )}
    <section className="panel records-panel">
      <div className="records-toolbar"><b>{label} তালিকা</b><input aria-label="সব রেকর্ডে খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="নাম বা রেকর্ড খুঁজুন…" />{page === 'monthly_savings' && role === 'super_admin' && <label className="secondary-button" style={{ display: 'inline-flex', alignItems: 'center', cursor: saving ? 'wait' : 'pointer' }}>শিট আমদানি<input type="file" accept="application/json,.json" disabled={saving} hidden onChange={(event) => { void importMonthlySheet(event.target.files?.[0]); event.currentTarget.value = '' }} /></label>}<button className="secondary-button" disabled={saving} onClick={() => void load()}>রিফ্রেশ</button></div>
      {importFeedback && <div className="notice success-notice">{importFeedback}</div>}{error && <div className="notice error-notice">{error}</div>}
      {unlinkedRows.length > 0 && role === 'super_admin' && <div className="notice error-notice">{new Intl.NumberFormat('bn-BD').format(unlinkedRows.length)}টি জমার রেকর্ড বর্তমান {new Intl.NumberFormat('bn-BD').format(members.length)} জন সদস্যের কারও সাথে মেলেনি, তাই সদস্য তালিকায় দেখানো হয়নি। রেকর্ডগুলো মুছে ফেলা হয়নি।</div>}
      {duplicatePeriodCount > 0 && role === 'super_admin' && <div className="notice error-notice">{new Intl.NumberFormat('bn-BD').format(duplicatePeriodCount)}টি মাস/অর্থবছরে একাধিক জমার রেকর্ড আছে। বিস্তারিত খুলে রসিদ ও পরিমাণ মিলিয়ে দেখুন; মোট টাকায় সব রেকর্ড ধরা হয়েছে।</div>}
      <div className="table-scroll"><table><thead><tr>{displayColumns.map((col) => <th key={col.key}>{col.label}</th>)}{role === 'super_admin' && <th>ব্যবস্থা</th>}</tr></thead>
        <tbody>{visibleRows.map((row, index) => {
          const member = members.find((m) => m.id === row.member_id)
          const grouped = ['monthly_savings', 'annual_fees'].includes(page)
          return <tr key={String(row.id ?? index)}>{displayColumns.map((col) => <td key={col.key}>
            {col.key === 'member_id' && grouped ? member ? <button type="button" className="row-action row-edit" onClick={() => void openMemberLedger(member)}>{member.full_name}<small> · {member.member_id}</small></button> : String(row.member_name ?? 'সদস্যের তথ্য নেই')
              : col.key === 'record_count' ? new Intl.NumberFormat('bn-BD').format(Number(row.record_count ?? 0))
              : col.key === 'total_amount' || col.money ? fmt(Number(row[col.key] ?? 0))
              : col.key === 'latest_date' ? prettyDate(String(row.latest_date ?? ''))
              : page === 'monthly_savings' && col.key === 'collection_year' ? monthlyFiscalYear(row.collection_year, row.collection_month)
              : page === 'payment_accounts' && col.key === 'account_number' ? <span className="account-number-cell">{String(row.account_number ?? '')}<button type="button" className="account-copy-button" onClick={() => void copyAccountNumber(String(row.account_number ?? ''))}>কপি</button></span>
              : col.key === 'member_id' && page !== 'members' ? (member?.member_id ?? String(row[col.key] ?? '').slice(0,8))
              : displayValue(col.key, row[col.key])}
          </td>)}
          {role === 'super_admin' && <td className="row-actions">{grouped ? <button className="row-action row-edit" onClick={() => member && void openMemberLedger(member)}>বিস্তারিত</button> : <>{page === 'members' && <button className="row-action row-edit" disabled={saving} onClick={() => { setEditing(row); setFormOpen(true) }}>সম্পাদনা</button>}{page === 'payment_accounts' && <button className="row-action row-edit" disabled={saving} onClick={() => { setEditing(row); setFormOpen(true) }}>সম্পাদনা</button>}{page === 'members' ? <button className="row-action row-delete" disabled={saving} onClick={() => void deleteMember(row)}>স্থায়ীভাবে মুছুন</button> : <button className="row-action row-delete" disabled={saving} onClick={() => void deleteRecord(row)} aria-label={`${String(row.id)} মুছুন`}><Trash2 size={14} /> মুছুন</button>}</>}</td>}
          </tr>
        })}</tbody>
      </table>{loading ? <div className="table-empty">তথ্য আসছে…</div> : !visibleRows.length && <div className="table-empty">{search ? 'এই খোঁজে কোনো রেকর্ড নেই।' : page === 'payment_accounts' ? 'এখনো কোনো পেমেন্ট অ্যাকাউন্ট যোগ করা হয়নি।' : 'এখনো কোনো তথ্য নেই। বাস্তব তথ্য যোগ হলে এখানে দেখা যাবে।'}</div>}</div>
      <div className="pagination"><span>পাতা {new Intl.NumberFormat('bn-BD').format(pageIndex + 1)} / {new Intl.NumberFormat('bn-BD').format(Math.max(1, Math.ceil((['monthly_savings', 'annual_fees'].includes(page) ? groupedRows.length : totalRows) / 100)))}</span><div><button className="secondary-button" disabled={pageIndex === 0 || loading} onClick={() => setPageIndex((n) => n - 1)}>আগের পাতা</button><button className="secondary-button" disabled={(pageIndex + 1) * 100 >= (['monthly_savings', 'annual_fees'].includes(page) ? groupedRows.length : totalRows) || loading} onClick={() => setPageIndex((n) => n + 1)}>পরের পাতা</button></div></div>
    </section>
    {memberLedger && !formOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMemberLedger(null) }}><section className="entry-modal member-ledger-modal"><div className="modal-heading"><div><b>{memberLedger.member.full_name} · {page === 'monthly_savings' ? 'মাসিক জমার বিস্তারিত' : 'বার্ষিক জমার বিস্তারিত'}</b><span>সদস্য নম্বর {memberLedger.member.member_id} · মোট জমা {fmt(memberLedger.rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0))}</span></div><button className="close-modal" onClick={() => setMemberLedger(null)} aria-label="বন্ধ"><X size={18} /></button></div><div className="table-scroll"><table><thead><tr>{page === 'monthly_savings' ? <><th>মাস</th><th>অর্থবছর</th></> : <th>অর্থবছর</th>}<th>পরিমাণ</th><th>তারিখ</th><th>রসিদ</th><th>ব্যবস্থা</th></tr></thead><tbody>{memberLedger.rows.slice().sort((a, b) => {
      if (page !== 'monthly_savings') return String(b.financial_year ?? '').localeCompare(String(a.financial_year ?? ''), undefined, { numeric: true })
      const yearDiff = Number(monthlyFiscalYear(b.collection_year, b.collection_month).slice(0, 4)) - Number(monthlyFiscalYear(a.collection_year, a.collection_month).slice(0, 4))
      return yearDiff || monthSerial(a.collection_month) - monthSerial(b.collection_month)
    }).map((row) => <tr key={String(row.id)}>{page === 'monthly_savings' ? <><td>{monthName(Number(row.collection_month))}</td><td>{monthlyFiscalYear(row.collection_year, row.collection_month)}</td></> : <td>{String(row.financial_year ?? '')}</td>}<td>{fmt(Number(row.amount ?? 0))}</td><td>{prettyDate(String(row.payment_date ?? ''))}</td><td>{String(row.receipt_number ?? '—')}</td><td className="row-actions"><button className="row-action row-edit" onClick={() => { setEditing(row); setFormOpen(true) }}>সম্পাদনা</button><button className="row-action row-delete" onClick={() => void deleteRecord(row)}>মুছুন</button></td></tr>)}</tbody></table>{ledgerLoading ? <div className="table-empty">জমার তথ্য আসছে…</div> : !memberLedger.rows.length && <div className="table-empty">এই সদস্যের জমার তথ্য নেই।</div>}</div></section></div>}
  </>
}

function FundModule({ label }: { label: string }) {
  const [rows, setRows] = useState<{ id: string; transaction_number: string; transaction_date: string; category: string; amount: number; description: string; reference_number: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const load = async () => {
    if (!firebaseDb) return
    setLoading(true)
    const result = await fetchAllRows((from,to) => firebaseDb!.from('financial_transactions').select('id,transaction_number,transaction_date,category,amount,description,reference_number').eq('transaction_type', 'fund').order('transaction_date', { ascending: false }).range(from,to))
    if (result.error) { setError('সব তহবিলের তথ্য আনা যায়নি। সংযোগ ঠিক করে আবার রিফ্রেশ করুন।'); setRows([]) }
    else { setRows((result.data ?? []) as { id: string; transaction_number: string; transaction_date: string; category: string; amount: number; description: string; reference_number: string | null }[]); setError('') }
    setLoading(false)
  }
  useEffect(() => { void load() }, [])
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!firebaseDb) return
    setSaving(true); setError('')
    const values = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>
    const result = await firebaseDb.rpc('post_financial_transaction', { payload: { transaction_number: `SWT-FUND-${crypto.randomUUID()}`, transaction_date: values.transaction_date, transaction_type: 'fund', category: 'Khidmat-e-Khalq', amount: Number(values.amount), description: values.description, reference_number: values.reference_number || null } })
    if (result.error) setError('তহবিলের বরাদ্দ সংরক্ষণ হয়নি। অর্থের পরিমাণ ও হিসাবের অনুমতি যাচাই করুন।')
    else { setFormOpen(false); await load() }
    setSaving(false)
  }
  const deleteFund = async (row: { id: string; transaction_number: string; amount: number }) => {
    if (!firebaseDb || !window.confirm(`“${row.transaction_number} · ${fmt(Number(row.amount))}” তহবিলের রেকর্ড স্থায়ীভাবে মুছবেন? এর ledger এন্ট্রিও মুছে যাবে।`)) return
    setSaving(true); setError('')
    const result = await firebaseDb.rpc('delete_record', { table: 'financial_transactions', id: row.id })
    if (result.error) setError(`তহবিলের রেকর্ড মুছে ফেলা যায়নি। ${result.error.message}`)
    else await load()
    setSaving(false)
  }
  const total = rows.reduce((sum, row) => sum + Number(row.amount), 0)
  return <><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · তহবিল</div><h1>{label}</h1><p>আসল ledger-এ থাকা সব তহবিল বরাদ্দ ও লেনদেন</p></div><button className="primary-button" onClick={() => setFormOpen(true)}><Plus size={17} /> নতুন বরাদ্দ</button></div>{error && <div className="notice error-notice">{error}</div>}<article className="metric-card fund-total"><div className="metric-icon green"><HeartHandshake size={19} /></div><span className="metric-label">তালিকাভুক্ত মোট তহবিল বরাদ্দ</span><strong>{loading ? '…' : fmt(total)}</strong><span className="metric-foot">সব বাস্তব ledger রেকর্ডের যোগফল</span></article><section className="panel records-panel fund-records"><div className="records-toolbar"><b>তহবিলের লেনদেন</b><button className="secondary-button" onClick={() => void load()}>রিফ্রেশ</button></div>{error && <div className="notice error-notice">{error}</div>}<div className="table-scroll"><table><thead><tr><th>লেনদেন নম্বর</th><th>খাত</th><th>বিবরণ</th><th>পরিমাণ</th><th>তারিখ</th><th>ব্যবস্থা</th></tr></thead><tbody>{rows.map((row) => <tr key={row.transaction_number}><td>{row.transaction_number}</td><td>খিদমতে খালক</td><td>{row.description}</td><td>{fmt(Number(row.amount))}</td><td>{prettyDate(row.transaction_date)}</td><td><button className="row-action row-delete" disabled={saving} onClick={() => void deleteFund(row)}><Trash2 size={14} /> মুছুন</button></td></tr>)}</tbody></table>{loading ? <div className="table-empty">তথ্য আসছে…</div> : !rows.length && <div className="table-empty">এখনো কোনো তহবিল বরাদ্দ নেই।</div>}</div></section>{formOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false) }}><section className="entry-modal"><div className="modal-heading"><div><b>নতুন তহবিল বরাদ্দ</b><span>সংরক্ষণ করলে ledger-এ হিসাব তৈরি হবে</span></div><button className="close-modal" onClick={() => setFormOpen(false)} aria-label="বন্ধ"><X size={18} /></button></div><form className="entry-form" onSubmit={add}><div className="field-grid"><label>বরাদ্দের পরিমাণ<input name="amount" type="number" min="0.01" step="0.01" required /></label><label>তারিখ<input name="transaction_date" type="date" required defaultValue={todayInDhaka} /></label><label>বিবরণ<input name="description" required /></label><label>রেফারেন্স নম্বর<input name="reference_number" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>বাতিল</button><button className="primary-button" disabled={saving}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'বরাদ্দ সংরক্ষণ করুন'}</button></div></form></section></div>}</>
}

function ReportModule({ label }: { label: string }) {
  const now = new Date()
  const [from, setFrom] = useState(`${now.getFullYear()}-01-01`)
  const [to, setTo] = useState(now.toISOString().slice(0, 10))
  const [rows, setRows] = useState<RecentTransaction[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const load = async () => {
    if (!firebaseDb || from > to) { setError('শুরুর তারিখ শেষ তারিখের আগের হতে হবে।'); return }
    setLoading(true); setError('')
    const result = await fetchAllRows((start,end) => firebaseDb!.from('financial_transactions').select('transaction_number,transaction_date,category,amount,transaction_type').gte('transaction_date', from).lte('transaction_date', to).order('transaction_date', { ascending: false }).range(start,end))
    if (result.error) { setError('সম্পূর্ণ রিপোর্ট আনা যায়নি। অসম্পূর্ণ যোগফল দেখানো হচ্ছে না।'); setRows([]) }
    else setRows((result.data ?? []) as RecentTransaction[])
    setLoading(false)
  }
  useEffect(() => { void load() }, [])
  const income = rows.filter((row) => row.transaction_type === 'income').reduce((sum, row) => sum + Number(row.amount), 0)
  const expense = rows.filter((row) => row.transaction_type === 'expense').reduce((sum, row) => sum + Number(row.amount), 0)
  const funds = rows.filter((row) => row.transaction_type === 'fund').reduce((sum, row) => sum + Number(row.amount), 0)
  const downloadCsv = () => {
    const escape = (value: unknown) => `"${String(value ?? '').split('"').join('""')}"`
    const content = ['লেনদেন নম্বর,তারিখ,ধরন,খাত,পরিমাণ', ...rows.map((row) => [row.transaction_number, row.transaction_date, displayValue('transaction_type', row.transaction_type), row.category, row.amount].map(escape).join(','))].join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\ufeff', content], { type: 'text/csv;charset=utf-8' }))
    link.download = `swapnotori-report-${from}-${to}.csv`; link.click(); URL.revokeObjectURL(link.href)
  }
  return <><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · হিসাব</div><h1>{label}</h1><p>নির্বাচিত সময়ের বাস্তব ledger রিপোর্ট</p></div><button className="secondary-button" disabled={!rows.length} onClick={downloadCsv}>CSV ডাউনলোড</button></div><div className="report-filter panel"><label>শুরুর তারিখ<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>শেষ তারিখ<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><button className="primary-button" onClick={() => void load()}>{loading ? 'লোড হচ্ছে…' : 'রিপোর্ট দেখুন'}</button></div>{error && <div className="notice error-notice">{error}</div>}<div className="metrics-grid report-metrics">{[{ label: 'মোট আয়', value: income, tone: 'green' }, { label: 'মোট ব্যয়', value: expense, tone: 'rose' }, { label: 'তহবিল বরাদ্দ', value: funds, tone: 'gold' }, { label: 'নিট হিসাব', value: income - expense - funds, tone: 'blue' }].map((item) => <article className="metric-card" key={item.label}><span className="metric-label">{item.label}</span><strong>{loading ? '…' : fmt(item.value)}</strong><span className="metric-foot">{new Intl.NumberFormat('bn-BD').format(rows.length)}টি ledger এন্ট্রি</span></article>)}</div><section className="panel records-panel report-records"><div className="records-toolbar"><b>লেনদেনসমূহ</b><span>{prettyDate(from)} – {prettyDate(to)}</span></div><div className="table-scroll"><table><thead><tr><th>লেনদেন নম্বর</th><th>তারিখ</th><th>ধরন</th><th>খাত</th><th>পরিমাণ</th></tr></thead><tbody>{rows.map((row) => <tr key={row.transaction_number}><td>{row.transaction_number}</td><td>{prettyDate(row.transaction_date)}</td><td>{displayValue('transaction_type', row.transaction_type)}</td><td>{row.category}</td><td>{fmt(Number(row.amount))}</td></tr>)}</tbody></table>{loading ? <div className="table-empty">রিপোর্ট আসছে…</div> : !rows.length && <div className="table-empty">এই তারিখে কোনো লেনদেন নেই।</div>}</div></section></>
}


const constitutionArticles = [
  ['সদস্যপদের মেয়াদ', 'স্বপ্নতরীর সর্বনিম্ন মেয়াদ ৫ বছর। ৫ বছরের পূর্বে সদস্যপদ থেকে অব্যাহতি নেবার সুযোগ নেই।'],
  ['পরিষদ ও পরিচালনা', 'স্বপ্নতরী একটি সম্মিলিত ব্যবসা প্রতিষ্ঠান। সুদূরপ্রসারী এর লক্ষ্য-উদ্দেশ্য। কার্যক্রম সুষ্ঠুভাবে পরিচালনার জন্য নির্বাহী ও সাধারণ পরিষদ নামে দুটি পরিষদ থাকবে। পরিচালনার দায়িত্ব নির্বাহী পরিষদের, যার সদস্য থাকবেন পাঁচজন—চেয়ারম্যান, চিফ-চেয়ারম্যান, সচিব, সমন্বয়ক ও সদস্য প্রতিনিধি। নির্বাহী পরিষদের যাবতীয় কার্যক্রম ও কর্মসূচি সাধারণ পরিষদের হোয়াটসঅ্যাপ গ্রুপে বা সদস্যদের ইমেইলে প্রেরণ করা হবে।'],
  ['শূরা ও কর্মপদ্ধতি', 'স্বপ্নতরী সকল প্রকার লবিং-তদবির, স্বজনপ্রীতি, দুর্নীতি এবং মেয়াদভিত্তিক নির্বাচনমুক্ত। শূরাভিত্তিক কর্মপদ্ধতি স্বপ্নতরীর চালিকাশক্তি। শূরা বা নির্বাহী পরিষদের দ্বন্দ্ব এড়াতে সকলের আন্তরিকতা এবং কল্যাণকামিতা থাকা বাঞ্ছনীয়।'],
  ['ইসলামী ব্যবসা ও অংশীদারি', 'স্বপ্নতরীর ব্যবসা-বিনিয়োগ হবে ইসলামী বিধিনিষেধ অনুসারে। সদস্যদের শেয়ার অনুযায়ী (পারসেন্টেজ ও শতকরা হারে) লাভ-লোকসানের অধিকার এবং দায়ভার নির্ধারিত হবে।'],
  ['সিদ্ধান্ত ও সম্প্রসারণ', 'যে কোনো পদক্ষেপ নির্বাহী পরিষদের মতামত ও সিদ্ধান্ত অনুযায়ী বিবেচ্য হবে। স্বপ্নতরীর অবকাঠামোমূলক সম্প্রসারণ (তথা মেয়াদ, বার্ষিক ফি ও শেয়ার বৃদ্ধি এবং কোম্পানি প্রতিষ্ঠা ইত্যাদি) সাধারণ পরিষদের এক-দ্বিতীয়াংশের সম্মতির ভিত্তিতে গৃহীত হবে।'],
  ['বার্ষিক ফি', 'আগামী ৫ বছর (জুন ২০২৯ ঈ.) পর্যন্ত স্বপ্নতরীর বার্ষিক ফি ৫,০০০/- নির্ধারিত থাকবে।'],
  ['লভ্যাংশ বণ্টন', 'লভ্যাংশের ৯৫% স্বপ্নতরীর সাধারণ তহবিলে এবং ৫% ‘খেদমতে খালক’ তহবিলের জন্য নির্ধারিত থাকবে।'],
  ['দায়িত্ব ও আমানতদারি', 'কারো অভিজ্ঞতা ও যোগ্যতানুযায়ী নির্বাহী পরিষদ কর্তৃক স্বপ্নতরী সংক্রান্ত যেকোনো দায়িত্ব আমানত ও বিশ্বস্ততার সঙ্গে পালন করতে সচেষ্ট থাকবে।'],
  ['বৈঠকে অংশগ্রহণ', 'স্বপ্নতরী সংক্রান্ত যে কোনো বৈঠক কিংবা ভার্চুয়াল মিটিংয়ে আমন্ত্রণ পাওয়ামাত্র যথাসময়ে উপস্থিত/যুক্ত হওয়া আবশ্যক।'],
  ['করজে হাসানা / মুরাবাহা', 'প্রতি মেয়াদে যে কোনো সদস্য স্বপ্নতরীর সাধারণ তহবিল থেকে ৩ মাস মেয়াদে (সদস্যের আবেদন এবং নির্বাহী পরিষদের অনুমোদন ও নির্ধারিত শর্ত সাপেক্ষে) করজে হাসানা/মুরাবাহা চুক্তির সুযোগ পাবে। মুরাবাহা চুক্তির মেয়াদ, লভ্যাংশ এবং আদায়ের পদ্ধতি (তথা কিস্তি/এককালীন) ইত্যাদি গ্রহীতা ও নির্বাহী পরিষদের আলোচনা সাপেক্ষ।'],
  ['লক্ষ্য-উদ্দেশ্যের সঙ্গে সংহতি', 'স্বপ্নতরীর লক্ষ্য-উদ্দেশ্য (তথা—দ্বীনি মহল ও আপামর উলামা সমাজের শক্তিশালী অর্থনৈতিক অবস্থানের মাধ্যমে সামাজিক নেতৃত্ব মজবুতকরণ, ভবিষ্যতে একটি সার্বজনীন কোম্পানি প্রতিষ্ঠা এবং হালাল পন্থায় স্বাবলম্বী হওয়া ইত্যাদি)র সঙ্গে পরিপূর্ণ সংহতি প্রকাশ ও আন্তরিক সহযোগী হওয়া আবশ্যক।'],
]
const qardPolicies = [
  'কর্জে হাসানা হিসেবে ঋণ গ্রহণ করতে হলে সর্বোচ্চ দুই মাস মেয়াদে সর্বোচ্চ ১৫,০০০/- টাকা চেয়ে স্বপ্নতরীর সচিব বরাবর লিখিত আবেদন করতে হবে এবং চেয়ারম্যানের অনুমোদন নিতে হবে।',
  'কর্জে হাসানা নির্দিষ্ট নিয়মানুযায়ী নিতে হবে এবং যথাসময়ে আদায় করতে হবে।',
  'কর্জে হাসানার আবেদনের সময় ১০০/- টাকা (ব্যাংক ইত্যাদি বাবত) সার্ভিস ফি প্রদান করতে হবে।',
  'কর্জে হাসানা নিয়ে যথাসময়ে আদায় না করলে পরবর্তীতে কর্জে হাসানার আবেদন করা যাবে না।',
  'বার্ষিক ফি বা দুই মাসের মাসিক ফি অনাদায় থাকলে কর্জে হাসানার আবেদন করা যাবে না।',
  'পূর্বে কর্জে হাসানা নিয়ে থাকলে দ্বিতীয়/তৃতীয় বার আবেদনের ক্ষেত্রে, কখনো কর্জে হাসানা গ্রহণের সুযোগ পাননি এমন সদস্য অগ্রাধিকার পাবেন।',
  'কর্জে হাসানা সংক্রান্ত আবেদন করে সঙ্গত কারণে না পেলে মনখারাপ না করা।',
]
function ConstitutionPage() {
  return <div className="constitution-page">
    <section className="constitution-hero"><div className="constitution-seal"><BookOpen size={25} /></div><div className="constitution-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div><div className="constitution-kicker">স্বপ্নতরী · দস্তুর ও গঠনতন্ত্র</div><h1>সংবিধান</h1><p>স্বপ্নতরী — একটি শেয়ারভিত্তিক ব্যবসা প্রতিষ্ঠান</p><div className="constitution-ornament"><span /><i>✦</i><span /></div><div className="constitution-hero-note">আমানত · শূরা · হালাল ব্যবসা</div></section>
    <div className="constitution-highlights"><article><span>সর্বনিম্ন মেয়াদ</span><strong>৫ বছর</strong></article><article><span>বার্ষিক ফি</span><strong>৳৫,০০০</strong></article><article><span>সাধারণ তহবিল</span><strong>লভ্যাংশের ৯৫%</strong></article><article><span>খেদমতে খালক</span><strong>লভ্যাংশের ৫%</strong></article></div>
    <section className="constitution-section"><div className="constitution-section-head"><span className="constitution-section-mark">০১</span><div><div className="eyebrow">প্রতিষ্ঠানের নীতিমালা</div><h2>দস্তুর ও গঠনতন্ত্র</h2><p>প্রতিষ্ঠানের পরিচালনা, সদস্যপদ ও দায়িত্বের মূলনীতি</p></div></div><div className="constitution-articles">{constitutionArticles.map(([title, text], index) => <article className="constitution-article" key={title}><div className="article-number">{new Intl.NumberFormat('bn-BD', { minimumIntegerDigits: 2 }).format(index + 1)}</div><div><h3>{title}</h3><p>{text}</p></div></article>)}</div></section>
    <section className="qard-section"><div className="constitution-section-head"><span className="qard-section-mark"><HandCoins size={21} /></span><div><div className="eyebrow">সদস্য সহায়তা</div><h2>কর্জে হাসানা সংক্রান্ত নীতিমালা</h2><p>আবেদন, অনুমোদন ও পরিশোধের নিয়ম</p></div></div><div className="qard-limit-cards"><article><span>সর্বোচ্চ ঋণ</span><strong>৳১৫,০০০</strong></article><article><span>সর্বোচ্চ মেয়াদ</span><strong>২ মাস</strong></article><article><span>আবেদন ফি</span><strong>৳১০০</strong></article></div><ol className="qard-policy-list">{qardPolicies.map((policy, index) => <li key={policy}><span>{new Intl.NumberFormat('bn-BD').format(index + 1)}</span><p>{policy}</p></li>)}</ol></section>
    <footer className="constitution-footer"><ShieldCheck size={18} /><span>স্বপ্নতরী · লক্ষ্য সুদূরপ্রসারী</span><i>সংবিধান ও দস্তুর</i></footer>
  </div>
}

type OrganizationProfile = { name: string; motto: string; email: string; phone: string; whatsapp: string; address: string }
const blankOrganization: OrganizationProfile = { name: 'স্বপ্নতরী', motto: 'লক্ষ্য সুদূরপ্রসারী', email: '', phone: '', whatsapp: '', address: '' }
function SettingsModule({ userId, email }: { userId: string; email: string }) {
  const [profile, setProfile] = useState<OrganizationProfile>(blankOrganization)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [counts, setCounts] = useState<{ members: number; active: number; linked: number; savings: number; fees: number; shares: number; transactions: number; loans: number } | null>(null)
  useEffect(() => {
    let alive = true
    const load = async () => {
      if (!firebaseDb) return
      setLoading(true); setError('')
      const [profileResult, members, memberCount, savings, fees, shares, transactions, loans] = await Promise.all([
        firebaseDb.from('institutional_settings').select('value').eq('key', 'organization_profile').maybeSingle(),
        fetchAllRows((from, to) => firebaseDb!.from('members').select('id,status,auth_user_id').range(from, to)),
        firebaseDb.from('members').select('id', { count: 'exact', head: true }),
        firebaseDb.from('monthly_savings').select('id', { count: 'exact', head: true }),
        firebaseDb.from('annual_fees').select('id', { count: 'exact', head: true }),
        firebaseDb.from('share_registry').select('id', { count: 'exact', head: true }),
        firebaseDb.from('financial_transactions').select('id', { count: 'exact', head: true }),
        firebaseDb.from('qard_hasan_loans').select('id', { count: 'exact', head: true }),
      ])
      if (!alive) return
      if (profileResult.error) setError('প্রতিষ্ঠানের সেটিংস লোড হয়নি। আবার চেষ্টা করুন।')
      else setProfile({ ...blankOrganization, ...(profileResult.data?.value as Partial<OrganizationProfile> | null ?? {}) })
      if (members.error || memberCount.error || savings.error || fees.error || shares.error || transactions.error || loans.error) setError((current) => current || 'কিছু ডেটাবেসের মোট সংখ্যা দেখা যায়নি। সংযোগ যাচাই করে রিফ্রেশ করুন।')
      else {
        const memberRows = members.data ?? []
        setCounts({ members: memberCount.count ?? 0, active: memberRows.filter((row) => row.status === 'active').length, linked: memberRows.filter((row) => row.auth_user_id).length, savings: savings.count ?? 0, fees: fees.count ?? 0, shares: shares.count ?? 0, transactions: transactions.count ?? 0, loans: loans.count ?? 0 })
      }
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!firebaseDb) return
    setSaving(true); setMessage(''); setError('')
    const result = await firebaseDb.from('institutional_settings').upsert({ key: 'organization_profile', value: profile, updated_by: userId, effective_from: new Date().toISOString().slice(0, 10), updated_at: new Date().toISOString() }, { onConflict: 'key' })
    if (result.error) setError('সেটিংস সংরক্ষণ হয়নি। আবার চেষ্টা করুন।')
    else setMessage('প্রতিষ্ঠানের পরিচিতি সংরক্ষণ হয়েছে।')
    setSaving(false)
  }
  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!firebaseDb) return
    if (!currentPassword) { setError('বর্তমান password লিখুন, তারপর নতুন password বদলান।'); return }
    if (newPassword.length < 8) { setError('নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।'); return }
    if (newPassword !== confirmPassword) { setError('দুটি পাসওয়ার্ড মিলছে না।'); return }
    setSaving(true); setMessage(''); setError('')
    const result = await firebaseDb.auth.updateUser({ password: newPassword, currentPassword })
    const code = (result.error as { code?: string } | null)?.code
    if (result.error) setError(code === 'auth/wrong-password' || code === 'auth/invalid-credential' ? 'বর্তমান password সঠিক নয়।' : 'পাসওয়ার্ড বদলানো যায়নি। নতুন reset link নিন, অথবা কিছুক্ষণ পরে আবার চেষ্টা করুন।')
    else { setMessage('অ্যাকাউন্টের পাসওয়ার্ড বদলানো হয়েছে।'); setCurrentPassword(''); setNewPassword(''); setConfirmPassword('') }
    setSaving(false)
  }
  const number = (value: number) => new Intl.NumberFormat('bn-BD').format(value)
  return <div className="settings-page"><div className="welcome-row"><div><div className="eyebrow">স্বপ্নতরী · প্রশাসন</div><h1>সেটিংস</h1><p>প্রতিষ্ঠানের পরিচিতি, অ্যাকাউন্ট নিরাপত্তা ও ডেটাবেসের অবস্থা</p></div><button className="secondary-button" onClick={() => window.location.reload()}>রিফ্রেশ</button></div>
    {error && <div className="notice error-notice">{error}</div>}{message && <div className="notice success-notice">{message}</div>}
    <section className="settings-card"><div className="settings-card-head"><div className="settings-icon settings-brand-icon"><BookOpen size={20} /></div><div><h2>প্রতিষ্ঠানের পরিচিতি</h2><p>এই তথ্য Firebase-এ সংরক্ষিত থাকবে</p></div></div><form className="settings-form" onSubmit={saveProfile}><label>প্রতিষ্ঠানের নাম<input required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label><label>মূলমন্ত্র / পরিচিতি<input value={profile.motto} onChange={(e) => setProfile({ ...profile, motto: e.target.value })} /></label><label>প্রাতিষ্ঠানিক ইমেইল<input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} placeholder="প্রতিষ্ঠানের যোগাযোগ ইমেইল" /></label><label>যোগাযোগ নম্বর<input type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></label><label>হোয়াটসঅ্যাপ নম্বর<input type="tel" value={profile.whatsapp} onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value })} /></label><label className="settings-wide">প্রতিষ্ঠানের ঠিকানা<textarea rows={2} value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></label><div className="settings-actions"><span>{loading ? 'লোড হচ্ছে…' : 'পরিবর্তনগুলো সংরক্ষণ করুন'}</span><button className="primary-button" disabled={saving || loading}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'পরিচিতি সংরক্ষণ'}</button></div></form></section>
    <section className="settings-card"><div className="settings-card-head"><div className="settings-icon settings-security-icon"><ShieldCheck size={20} /></div><div><h2>অ্যাকাউন্ট নিরাপত্তা</h2><p>সুপার অ্যাডমিন লগইন সুরক্ষিত রাখুন</p></div></div><div className="settings-account"><span>বর্তমান লগইন ইমেইল</span><strong>{email}</strong></div><form className="settings-form settings-password-form" onSubmit={changePassword}><label>বর্তমান পাসওয়ার্ড<input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label><label>নতুন পাসওয়ার্ড<input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="অন্তত ৮ অক্ষর" /></label><label>পাসওয়ার্ড আবার লিখুন<input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="একই পাসওয়ার্ড লিখুন" /></label><div className="settings-actions settings-wide"><span>পাসওয়ার্ড শুধু আপনার Firebase অ্যাকাউন্টে বদলাবে</span><button className="secondary-button" disabled={saving}>{saving ? 'অপেক্ষা করুন…' : 'পাসওয়ার্ড পরিবর্তন'}</button></div></form></section>
    <section className="settings-card"><div className="settings-card-head"><div className="settings-icon settings-data-icon"><LayoutDashboard size={20} /></div><div><h2>ডেটাবেস ও কার্যক্রম</h2><p>Firebase-এ সংরক্ষিত বাস্তব রেকর্ডের মোট সংখ্যা</p></div></div><div className="settings-stat-grid">{[{label:'মোট সদস্য',value:counts?.members},{label:'সক্রিয় সদস্য',value:counts?.active},{label:'লগইন যুক্ত সদস্য',value:counts?.linked},{label:'মাসিক সঞ্চয়',value:counts?.savings},{label:'বার্ষিক ফি',value:counts?.fees},{label:'শেয়ার রেকর্ড',value:counts?.shares},{label:'আয়–ব্যয় লেনদেন',value:counts?.transactions},{label:'কর্জে হাসানা রেকর্ড',value:counts?.loans}].map((item) => <article key={item.label}><span>{item.label}</span><strong>{loading || item.value === undefined ? '…' : number(item.value)}</strong></article>)}</div><div className="settings-info-strip"><ShieldCheck size={17} /><span>সময় অঞ্চল: বাংলাদেশ (ঢাকা) · মুদ্রা: বাংলাদেশি টাকা (৳) · সদস্যের আর্থিক তথ্য ডেটাবেস নীতির মাধ্যমে সুরক্ষিত</span></div></section>
  </div>
}


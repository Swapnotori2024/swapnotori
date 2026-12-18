import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reload,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  reauthenticateWithCredential,
  EmailAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  GoogleAuthProvider,
  type User,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore'
import { initializeApp } from 'firebase/app'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId)
const app = firebaseConfigured ? initializeApp(firebaseConfig) : null
const auth = app ? getAuth(app) : null
const db = app ? getFirestore(app) : null
const SUPER_ADMIN_EMAIL = 'swapnotoriapp@gmail.com'
const now = () => new Date().toISOString()
const normalizedPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('8801') && digits.length === 13) return `+${digits}`
  if (digits.startsWith('01') && digits.length === 11) return `+88${digits}`
  if (digits.startsWith('1') && digits.length === 10) return `+880${digits}`
  throw new Error('বাংলাদেশের ১১ অঙ্কের সঠিক মোবাইল নম্বর দিন।')
}
const emailKey = (raw: string) => raw.trim().toLowerCase()

export type FirebaseSession = { user: { id: string; email: string | null; phone_number: string | null; emailVerified: boolean; app_metadata: { provider: string } } }
type Result = { data: any; error: { message: string; code?: string } | null; count?: number }
let memberIdCache: string | null = null

const isAdmin = (user = auth?.currentUser) => Boolean(user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL && user.emailVerified)
const sessionFor = (user: User | null): FirebaseSession | null => user ? ({ user: { id: user.uid, email: user.email, phone_number: user.phoneNumber, emailVerified: user.emailVerified, app_metadata: { provider: user.providerData[0]?.providerId ?? '' } } }) : null

async function ownMemberId() {
  if (memberIdCache) return memberIdCache
  const user = auth?.currentUser
  if (!user || !db) return null
  const profile = await getDoc(doc(db, 'profiles', user.uid))
  memberIdCache = typeof profile.data()?.member_id === 'string' ? profile.data()!.member_id : null
  return memberIdCache
}

async function syncProfile(user: User | null) {
  memberIdCache = null
  if (!user || !db) return
  if (user.email?.toLowerCase() === SUPER_ADMIN_EMAIL && user.emailVerified) {
    await setDoc(doc(db, 'profiles', user.uid), { id: user.uid, email: SUPER_ADMIN_EMAIL, role: 'super_admin', updated_at: now() }, { merge: true })
    return
  }
  if (user.email && user.emailVerified) {
    const key = emailKey(user.email)
    const access = await getDoc(doc(db, 'member_email_index', key))
    if (access.exists() && access.data().auth_email === user.email && access.data().status !== 'inactive') {
      await setDoc(doc(db, 'profiles', user.uid), { id: user.uid, email: user.email, email_key: key, member_id: access.data().member_id, role: 'member', updated_at: now() }, { merge: true })
    }
  }
}

class QueryBuilder implements PromiseLike<Result> {
  private filters: { field: string; op: string; value: unknown }[] = []
  private search: string | null = null
  private sortField: string | null = null
  private sortAscending = true
  private offset = 0
  private rowLimit: number | null = null
  private returning = false
  private selected = '*'
  private head = false
  private countRequested = false
  private mode: 'read' | 'insert' | 'update' | 'upsert' | 'delete' = 'read'
  private values: Record<string, unknown> | Record<string, unknown>[] = {}
  private upsertKey = 'id'

  constructor(private readonly table: string) {}
  select(columns = '*', options?: { count?: string; head?: boolean }) { this.selected = columns; this.returning = this.mode !== 'read' || this.returning; this.countRequested = Boolean(options?.count); this.head = Boolean(options?.head); return this }
  eq(field: string, value: unknown) { this.filters.push({ field, op: '==', value }); return this }
  gte(field: string, value: unknown) { this.filters.push({ field, op: '>=', value }); return this }
  lte(field: string, value: unknown) { this.filters.push({ field, op: '<=', value }); return this }
  or(expression: string) { this.search = expression; return this }
  order(field: string, options?: { ascending?: boolean }) { this.sortField = field; this.sortAscending = options?.ascending ?? true; return this }
  range(from: number, to: number) { this.offset = Math.max(0, from); this.rowLimit = Math.max(0, to - from + 1); return this }
  limit(value: number) { this.rowLimit = value; return this }
  insert(values: Record<string, unknown> | Record<string, unknown>[]) { this.mode = 'insert'; this.values = values; return this }
  update(values: Record<string, unknown>) { this.mode = 'update'; this.values = values; return this }
  upsert(values: Record<string, unknown>, options?: { onConflict?: string }) { this.mode = 'upsert'; this.values = values; this.upsertKey = options?.onConflict ?? 'id'; return this }
  delete() { this.mode = 'delete'; return this }

  async single(): Promise<Result> {
    const result = await this.execute()
    if (result.error) return result
    const rows = Array.isArray(result.data) ? result.data : result.data ? [result.data] : []
    return rows.length === 1 ? { ...result, data: rows[0] } : { data: null, error: { message: 'Expected exactly one document.', code: 'PGRST116' } }
  }
  async maybeSingle(): Promise<Result> {
    const result = await this.execute()
    if (result.error) return result
    const rows = Array.isArray(result.data) ? result.data : result.data ? [result.data] : []
    return rows.length <= 1 ? { ...result, data: rows[0] ?? null } : { data: null, error: { message: 'Expected at most one document.', code: 'PGRST116' } }
  }
  then<TResult1 = Result, TResult2 = never>(onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled ?? undefined, onrejected ?? undefined)
  }

  private async execute(): Promise<Result> {
    if (!db || !auth) return { data: null, error: { message: 'Firebase is not configured.' } }
    const user = auth.currentUser
    const admin = isAdmin(user)
    if (!user) return { data: null, error: { message: 'Please sign in first.' } }
    try {
      if (this.mode === 'insert' || this.mode === 'upsert') return await this.writeRows(user.uid)
      const filters = [...this.filters]
      if (!admin) {
        if (this.table === 'members') {
          const memberId = await ownMemberId()
          if (!memberId) return { data: null, error: { message: 'এই account কোনো অনুমোদিত সদস্যের সাথে যুক্ত নয়।' } }
          if (!filters.some((f) => f.field === 'id')) filters.push({ field: 'id', op: '==', value: memberId })
        } else if (['monthly_savings', 'annual_fees', 'share_registry', 'qard_hasan_loans', 'messages'].includes(this.table)) {
          const memberId = await ownMemberId()
          if (!memberId) return { data: null, error: { message: 'This phone number is not linked to a member.' } }
          if (!filters.some((f) => f.field === 'member_id')) filters.push({ field: 'member_id', op: '==', value: memberId })
        } else if (this.table === 'payment_accounts') {
          const memberId = await ownMemberId()
          if (!memberId) return { data: null, error: { message: 'এই পেমেন্ট তথ্য শুধু অনুমোদিত সদস্যরা দেখতে পারবেন।' } }
        } else if (this.table !== 'profiles' && this.table !== 'notifications') return { data: null, error: { message: 'This information is only available to the administrator.' } }
        if (this.table === 'notifications' && !filters.some((f) => f.field === 'visible_to_members')) filters.push({ field: 'visible_to_members', op: '==', value: true })
      }
      const constraints: QueryConstraint[] = filters.map((filter) => where(filter.field, filter.op as any, filter.value))
      let rows: Record<string, unknown>[]
      if (!admin && this.table === 'profiles') {
        const requestedUid = filters.find((filter) => filter.field === 'id' && filter.op === '==')?.value
        if (requestedUid !== user.uid) return { data: null, error: { message: 'You can only read your own account profile.' } }
        const ownProfile = await getDoc(doc(db, 'profiles', user.uid))
        rows = ownProfile.exists() ? [{ id: ownProfile.id, ...ownProfile.data() }] : []
      } else if (!admin && this.table === 'members') {
        const requestedMemberId = filters.find((filter) => filter.field === 'id' && filter.op === '==')?.value
        const ownId = await ownMemberId()
        if (!ownId || requestedMemberId !== ownId) return { data: null, error: { message: 'You can only read your own member record.' } }
        const ownMember = await getDoc(doc(db, 'members', ownId))
        rows = ownMember.exists() ? [{ id: ownMember.id, ...ownMember.data() }] : []
      } else {
        const snapshot = await getDocs(query(collection(db, this.table), ...constraints))
        rows = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
      }
      for (const filter of filters) {
        if (filter.op === '==') rows = rows.filter((row) => (row as any)[filter.field] === filter.value)
        if (filter.op === '>=') rows = rows.filter((row) => String((row as any)[filter.field] ?? '') >= String(filter.value ?? ''))
        if (filter.op === '<=') rows = rows.filter((row) => String((row as any)[filter.field] ?? '') <= String(filter.value ?? ''))
      }
      if (this.search) {
        const term = this.search.match(/\.ilike\.%(.+?)%/i)?.[1]?.toLowerCase()
        const keys = [...this.search.matchAll(/([a-z_]+)\.ilike\./gi)].map((match) => match[1])
        if (term && keys.length) rows = rows.filter((row) => keys.some((key) => String((row as any)[key] ?? '').toLowerCase().includes(term)))
      }
      if (this.sortField) rows.sort((a, b) => {
        const left = (a as any)[this.sortField!], right = (b as any)[this.sortField!]
        const compared = String(left ?? '').localeCompare(String(right ?? ''), undefined, { numeric: true })
        return this.sortAscending ? compared : -compared
      })
      const count = this.countRequested ? rows.length : undefined
      const page = rows.slice(this.offset, this.rowLimit === null ? undefined : this.offset + this.rowLimit)
      const data = this.head ? null : page.map((row) => this.project(row))
      if (this.mode === 'update' || this.mode === 'delete') {
        const memberReadUpdate = !admin && this.mode === 'update' && this.table === 'messages'
          && Object.keys(this.values as object).length === 1 && 'read' in (this.values as object)
          && (this.values as Record<string, unknown>).read === true
        if (!admin && !memberReadUpdate) return { data: null, error: { message: 'Only the super administrator can change records.' } }
        const batch = writeBatch(db)
        for (const row of page) {
          const reference = doc(db, this.table, String((row as any).id))
          if (this.mode === 'delete') batch.delete(reference)
          else {
            const patch = this.table === 'messages' && memberReadUpdate
              ? { ...this.values as object } as Record<string, any>
              : { ...this.values as object, updated_at: now() } as Record<string, any>
            if (this.table === 'members') {
              const oldKey = emailKey(String((row as any).email ?? ''))
              const nextEmail = emailKey(String(patch.email ?? (row as any).email ?? ''))
              if (typeof patch.mobile === 'string') {
                const nextMobile = normalizedPhone(patch.mobile)
                const duplicateMobile = await getDocs(query(collection(db, 'members'), where('mobile', '==', nextMobile)))
                if (duplicateMobile.docs.some((entry) => entry.id !== String((row as any).id))) throw new Error('এই ফোন নম্বর অন্য সদস্যের সাথে যুক্ত আছে।')
                patch.mobile = nextMobile
              }
              if (!nextEmail.endsWith('@gmail.com')) throw new Error('সদস্যের একটি বৈধ Gmail address দিতে হবে।')
              if (nextEmail === SUPER_ADMIN_EMAIL) throw new Error('Super Admin Gmail সদস্যের জন্য ব্যবহার করা যাবে না।')
              const nextIndex = await getDoc(doc(db, 'member_email_index', nextEmail))
              if (nextIndex.exists() && nextIndex.data().member_id !== String((row as any).id)) throw new Error('এই Gmail অন্য সদস্যের সাথে যুক্ত আছে।')
              if (oldKey && oldKey !== nextEmail) {
                batch.delete(doc(db, 'member_email_index', oldKey))
                const oldProfiles = await getDocs(query(collection(db, 'profiles'), where('email_key', '==', oldKey)))
                for (const oldProfile of oldProfiles.docs) batch.delete(oldProfile.ref)
              }
              batch.set(doc(db, 'member_email_index', nextEmail), { member_id: String((row as any).id), auth_email: nextEmail, status: patch.status ?? (row as any).status ?? 'active', updated_at: now() })
            }
            batch.update(reference, patch as any)
          }
        }
        await batch.commit()
      }
      return { data, error: null, count }
    } catch (error) {
      const failure = error as { message?: string; code?: string }
      return { data: null, error: { message: failure.message ?? 'Firestore request failed.', code: failure.code } }
    }
  }

  private project(row: Record<string, unknown>) {
    if (this.selected === '*') return row
    const keys = this.selected.split(',').map((key) => key.trim()).filter(Boolean)
    return Object.fromEntries(['id', ...keys].filter((key) => key in row).map((key) => [key, row[key]]))
  }

  private async writeRows(userId: string): Promise<Result> {
    if (!db || !isAdmin()) return { data: null, error: { message: 'Only the verified super administrator can add records.' } }
    try {
      const inputs = Array.isArray(this.values) ? this.values : [this.values]
      const saved: Record<string, unknown>[] = []
      if (this.table === 'monthly_savings' && inputs.length > 1) {
        for (let offset = 0; offset < inputs.length; offset += 100) {
          const batch = writeBatch(db)
          const group = inputs.slice(offset, offset + 100)
          for (const input of group) {
            const data: Record<string, unknown> = { ...input, id: typeof input.id === 'string' ? input.id : crypto.randomUUID(), created_at: input.created_at ?? now(), updated_at: now() }
            const amount = Number(data.amount)
            if (!data.member_id || !Number.isFinite(amount) || amount <= 0 || !data.receipt_number || !data.payment_date) throw new Error('মাসিক সঞ্চয়ের তথ্য অসম্পূর্ণ বা ভুল।')
            const transactionId = crypto.randomUUID()
            batch.set(doc(db, 'monthly_savings', String(data.id)), data)
            batch.set(doc(db, 'financial_transactions', transactionId), { id: transactionId, transaction_number: `SWT-COL-${data.id}`, transaction_date: data.payment_date, transaction_type: 'income', category: 'Monthly Savings', member_id: data.member_id, amount, description: 'Monthly Savings collection', reference_number: data.receipt_number, payment_method: data.payment_method ?? null, created_by: userId, created_at: now() })
            batch.set(doc(db, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: 'CASH', debit: amount, credit: 0, created_at: now() })
            batch.set(doc(db, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: 'INCOME:Monthly Savings', debit: 0, credit: amount, created_at: now() })
            saved.push(data)
          }
          await batch.commit()
        }
        return { data: this.returning ? saved : null, error: null }
      }
      for (const input of inputs) {
        const id = typeof input.id === 'string' ? input.id : crypto.randomUUID()
        const data: Record<string, unknown> = { ...input, id, created_at: input.created_at ?? now(), updated_at: now() }
        if (['monthly_savings', 'annual_fees', 'share_registry'].includes(this.table) && data.member_id === undefined) data.member_id = null
        if (this.table === 'members' && typeof data.mobile === 'string') {
          data.mobile = normalizedPhone(data.mobile)
          if (!data.mobile) throw new Error('সদস্যের ফোন নম্বর দিতে হবে।')
          const existing = await getDocs(query(collection(db!, 'members'), where('mobile', '==', data.mobile)))
          if (existing.docs.some((entry) => entry.id !== id)) throw new Error('এই ফোন নম্বর অন্য সদস্যের সাথে যুক্ত আছে।')
          const existingMembers = await getDocs(collection(db!, 'members'))
          const existingMemberIds = new Set(existingMembers.docs.map((entry) => String(entry.data().member_id ?? '')))
          if (!data.member_id) {
            const highestNumber = Math.max(0, ...[...existingMemberIds].map((memberId) => Number(memberId.match(/^SWT-(\d+)$/)?.[1] ?? 0)))
            let nextNumber = highestNumber + 1
            data.member_id = `SWT-${String(nextNumber).padStart(3, '0')}`
            while (existingMemberIds.has(String(data.member_id))) {
              nextNumber++
              data.member_id = `SWT-${String(nextNumber).padStart(3, '0')}`
            }
          } else if (existingMembers.docs.some((entry) => entry.id !== id && entry.data().member_id === data.member_id)) {
            throw new Error('এই সদস্য নম্বরটি আগে থেকেই ব্যবহার হচ্ছে।')
          }
          data.email = emailKey(String(data.email ?? ''))
          if (!String(data.email).endsWith('@gmail.com') || data.email === SUPER_ADMIN_EMAIL) throw new Error('সদস্যের জন্য আলাদা বৈধ Gmail দিতে হবে।')
          const byEmail = await getDocs(query(collection(db!, 'members'), where('email', '==', data.email)))
          if (byEmail.docs.some((entry) => entry.id !== id)) throw new Error('এই Gmail অন্য সদস্যের সাথে যুক্ত আছে।')
        }
        if (this.table === 'share_registry' && !data.share_number) data.share_number = `100/${String((await getDocs(collection(db!, 'share_registry'))).size + 1).padStart(2, '0')}`
        if (this.table === 'messages') { data.created_by = userId; data.created_at = now() }
        if (this.mode === 'upsert') {
          const key = String(data[this.upsertKey] ?? id)
          await setDoc(doc(db!, this.table, key), data, { merge: true })
          data.id = key
        } else if (this.table === 'members') {
          const key = emailKey(String(data.email ?? ''))
          const batch = writeBatch(db!)
          batch.set(doc(db!, this.table, id), data)
          batch.set(doc(db!, 'member_email_index', key), { member_id: id, auth_email: key, status: data.status ?? 'active', updated_at: now() })
          await batch.commit()
        } else if (this.table === 'monthly_savings' || this.table === 'annual_fees') {
          const transactionId = crypto.randomUUID(), category = this.table === 'monthly_savings' ? 'Monthly Savings' : 'Annual Fees'
          const amount = Number(data.amount)
          if (!Number.isFinite(amount) || amount <= 0) throw new Error('জমার পরিমাণ শূন্যের বেশি হতে হবে।')
          const batch = writeBatch(db!)
          batch.set(doc(db!, this.table, id), data)
          batch.set(doc(db!, 'financial_transactions', transactionId), { id: transactionId, transaction_number: `SWT-COL-${id}`, transaction_date: data.payment_date, transaction_type: 'income', category, member_id: data.member_id, amount, description: `${category} collection`, reference_number: data.receipt_number, payment_method: data.payment_method ?? null, created_by: userId, created_at: now() })
          batch.set(doc(db!, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: 'CASH', debit: amount, credit: 0, created_at: now() })
          batch.set(doc(db!, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: `INCOME:${category}`, debit: 0, credit: amount, created_at: now() })
          await batch.commit()
        } else if (this.table === 'share_registry' && data.payment_status === 'paid') {
          const transactionId = crypto.randomUUID(), amount = Number(data.share_value)
          if (!Number.isFinite(amount) || amount <= 0) throw new Error('শেয়ারের পরিমাণ শূন্যের বেশি হতে হবে।')
          const batch = writeBatch(db!)
          batch.set(doc(db!, this.table, id), data)
          batch.set(doc(db!, 'financial_transactions', transactionId), { id: transactionId, transaction_number: `SWT-SHR-${id}`, transaction_date: data.issue_date, transaction_type: 'income', category: 'Share Capital', member_id: data.member_id, amount, description: 'Paid share issued', reference_number: data.share_number, created_by: userId, created_at: now() })
          batch.set(doc(db!, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: 'CASH', debit: amount, credit: 0, created_at: now() })
          batch.set(doc(db!, 'ledger_entries', crypto.randomUUID()), { transaction_id: transactionId, account_code: 'EQUITY:Share Capital', debit: 0, credit: amount, created_at: now() })
          await batch.commit()
        } else await setDoc(doc(db!, this.table, id), data)
        saved.push(data)
      }
      return { data: this.returning ? saved : null, error: null }
    } catch (error) {
      const failure = error as { message?: string; code?: string }
      return { data: null, error: { message: failure.message ?? 'Firestore write failed.', code: failure.code } }
    }
  }

}

async function rpc(name: string, args: Record<string, any>): Promise<Result> {
  if (!db || !isAdmin()) return { data: null, error: { message: 'Only the verified super administrator can perform this action.' } }
  try {
    if (name === 'update_collection_record') {
      const table = String(args.table), id = String(args.id), patch = args.patch as Record<string, unknown>
      if (!['monthly_savings', 'annual_fees'].includes(table) || !id || !patch || !isAdmin()) throw new Error('এই জমার তথ্য সম্পাদনা করা যাচ্ছে না।')
      const sourceRef = doc(db, table, id), source = await getDoc(sourceRef)
      if (!source.exists()) throw new Error('রেকর্ডটি আর পাওয়া যাচ্ছে না। তালিকা রিফ্রেশ করুন।')
      const nextAmount = Number(patch.amount)
      if (!Number.isFinite(nextAmount) || nextAmount <= 0 || !patch.member_id || !patch.payment_date) throw new Error('সদস্য, সঠিক পরিমাণ ও তারিখ দিন।')
      const nextRecord = { ...patch, amount: nextAmount, updated_at: now() }
      const matches = await getDocs(query(collection(db, 'financial_transactions'), where('transaction_number', '==', `SWT-COL-${id}`)))
      if (matches.size !== 1) throw new Error('এই জমার সঙ্গে যুক্ত একটিমাত্র ledger লেনদেন পাওয়া যায়নি। কোনো পরিবর্তন করা হয়নি।')
      const batch = writeBatch(db)
      batch.update(sourceRef, nextRecord)
      for (const transactionDoc of matches.docs) {
        batch.update(transactionDoc.ref, {
          member_id: patch.member_id,
          amount: nextAmount,
          transaction_date: patch.payment_date,
          reference_number: patch.receipt_number ?? source.data().receipt_number,
          payment_method: patch.payment_method ?? null,
          updated_at: now(),
        })
        const ledger = await getDocs(query(collection(db, 'ledger_entries'), where('transaction_id', '==', transactionDoc.id)))
        const entries = ledger.docs.map((entry) => ({ ref: entry.ref, accountCode: String(entry.data().account_code ?? '') }))
        if (entries.filter((entry) => entry.accountCode === 'CASH').length !== 1 || entries.filter((entry) => entry.accountCode.startsWith('INCOME:')).length !== 1) throw new Error('এই জমার debit/credit ledger জোড়া ঠিক নেই। কোনো পরিবর্তন করা হয়নি।')
        for (const entry of entries) {
          if (entry.accountCode === 'CASH') batch.update(entry.ref, { debit: nextAmount, credit: 0 })
          else if (entry.accountCode.startsWith('INCOME:')) batch.update(entry.ref, { debit: 0, credit: nextAmount })
        }
      }
      await batch.commit()
      return { data: null, error: null }
    }
    if (name === 'post_financial_transaction') {
      const user = auth!.currentUser!, payload = args.payload as Record<string, any>
      const amount = Number(payload.amount)
      if (!(amount > 0)) throw new Error('amount must be positive')
      const id = crypto.randomUUID(), type = String(payload.transaction_type), category = String(payload.category)
      const transaction = { ...payload, id, amount, created_by: user.uid, created_at: now() }
      const batch = writeBatch(db)
      batch.set(doc(db, 'financial_transactions', id), transaction)
      const lines = type === 'income'
        ? [{ account_code: 'CASH', debit: amount, credit: 0 }, { account_code: `INCOME:${category}`, debit: 0, credit: amount }]
        : [{ account_code: `${type === 'fund' ? 'FUND' : 'EXPENSE'}:${category}`, debit: amount, credit: 0 }, { account_code: 'CASH', debit: 0, credit: amount }]
      for (const line of lines) batch.set(doc(db, 'ledger_entries', crypto.randomUUID()), { transaction_id: id, ...line, created_at: now() })
      await batch.commit()
      return { data: transaction, error: null }
    }
    if (name === 'delete_record') {
      const table = String(args.table), id = String(args.id)
      const deletable = ['monthly_savings', 'annual_fees', 'financial_transactions', 'investments', 'qard_hasan_loans', 'share_registry', 'messages', 'payment_accounts']
      if (!deletable.includes(table) || !id) throw new Error('এই রেকর্ড মুছে ফেলা সমর্থিত নয়।')
      const sourceRef = doc(db, table, id), source = await getDoc(sourceRef)
      if (!source.exists()) throw new Error('রেকর্ডটি আর পাওয়া যাচ্ছে না। তালিকা রিফ্রেশ করুন।')
      const batch = writeBatch(db)
      const transactionIds = new Set<string>()
      if (table === 'financial_transactions') transactionIds.add(id)
      if (['monthly_savings', 'annual_fees'].includes(table)) {
        const matches = await getDocs(query(collection(db, 'financial_transactions'), where('transaction_number', '==', `SWT-COL-${id}`)))
        for (const item of matches.docs) transactionIds.add(item.id)
      }
      if (table === 'share_registry' && source.data().payment_status === 'paid') {
        const matches = await getDocs(query(collection(db, 'financial_transactions'), where('transaction_number', '==', `SWT-SHR-${id}`)))
        for (const item of matches.docs) transactionIds.add(item.id)
      }
      for (const transactionId of transactionIds) {
        const ledger = await getDocs(query(collection(db, 'ledger_entries'), where('transaction_id', '==', transactionId)))
        for (const entry of ledger.docs) batch.delete(entry.ref)
        if (!(table === 'financial_transactions' && transactionId === id)) batch.delete(doc(db, 'financial_transactions', transactionId))
      }
      batch.delete(sourceRef)
      await batch.commit()
      return { data: null, error: null }
    }
    if (name === 'delete_member_and_anonymize') {
      const memberId = String(args.target_member_id), memberRef = doc(db, 'members', memberId), member = await getDoc(memberRef)
      if (!member.exists()) throw new Error('member not found')
      const collections = ['monthly_savings', 'annual_fees', 'share_registry', 'share_transfers', 'qard_hasan_loans', 'financial_transactions']
      const batches: ReturnType<typeof writeBatch>[] = [writeBatch(db)]
      const memberEmailKey = emailKey(String(member.data().email ?? ''))
      if (memberEmailKey) batches[0].delete(doc(db, 'member_email_index', memberEmailKey))
      let batchIndex = 0, operationCount = 0
      const write = (ref: ReturnType<typeof doc>, patch: Record<string, unknown>) => {
        if (operationCount >= 450) { batches.push(writeBatch(db!)); batchIndex++ ; operationCount = 0 }
        batches[batchIndex].update(ref, patch as any); operationCount++
      }
      for (const table of collections) {
        const field = table === 'share_transfers' ? ['from_member_id', 'to_member_id'] : ['member_id']
        const snapshots = await Promise.all(field.map((key) => getDocs(query(collection(db!, table), where(key, '==', memberId)))))
        const unique = new Map(snapshots.flatMap((result) => result.docs).map((entry) => [entry.id, entry]))
        for (const entry of unique.values()) {
          const row = entry.data(), patch: Record<string, unknown> = {}
          if (table === 'share_transfers') { if (row.from_member_id === memberId) patch.from_member_id = null; if (row.to_member_id === memberId) patch.to_member_id = null; patch.notes = null }
          else { patch.member_id = null; for (const key of ['notes', 'reference_number', 'payment_method']) if (key in row) patch[key] = null }
          if (table === 'financial_transactions') patch.description = 'সদস্য পরিচয় মুছে ফেলা হয়েছে'
          write(doc(db!, table, entry.id), patch)
        }
      }
      const linked = await getDocs(query(collection(db, 'profiles'), where('member_id', '==', memberId)))
      for (const profile of linked.docs) { if (operationCount >= 450) { batches.push(writeBatch(db)); batchIndex++; operationCount = 0 } batches[batchIndex].delete(profile.ref); operationCount++ }
      if (operationCount >= 450) { batches.push(writeBatch(db)); batchIndex++; operationCount = 0 }
      batches[batchIndex].delete(memberRef)
      await Promise.all(batches.map((batch) => batch.commit()))
      return { data: null, error: null }
    }
    throw new Error(`Unsupported Firebase operation: ${name}`)
  } catch (error) {
    const failure = error as { message?: string; code?: string }
    return { data: null, error: { message: failure.message ?? 'Firestore request failed.', code: failure.code } }
  }
}

const authApi = {
  async getSession() { return { data: { session: sessionFor(auth?.currentUser ?? null) }, error: null } },
  onAuthStateChange(callback: (event: string, session: FirebaseSession | null) => void) {
    let initial = true
    const unsubscribe = onAuthStateChanged(auth!, async (user) => {
      try { await syncProfile(user) } catch { /* Firestore rules report profile errors when the app checks the role. */ }
      callback(initial ? 'INITIAL_SESSION' : user ? 'SIGNED_IN' : 'SIGNED_OUT', sessionFor(user))
      initial = false
    })
    return { data: { subscription: { unsubscribe } } }
  },
  async signOut() { try { await signOut(auth!); memberIdCache = null; return { error: null } } catch (error) { return { error } } },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    if (email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) return { error: { message: 'Only the super administrator can use email and password.' } }
    try {
      const result = await signInWithEmailAndPassword(auth!, email.trim().toLowerCase(), password)
      if (!result.user.emailVerified) {
        await sendEmailVerification(result.user)
        await signOut(auth!)
        return { error: { message: 'এই Gmail-এ verification link পাঠানো হয়েছে। Inbox খুলে confirm করে আবার login করুন। Spam/Junk folder-ও দেখুন।' } }
      }
      return { data: result, error: null }
    } catch (error) {
      const code = (error as { code?: string }).code
      const message = code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password'
        ? 'Gmail অথবা password মিলছে না। Password ভুলে গেলে “পাসওয়ার্ড ভুলে গেছেন?” থেকে reset link নিন।'
        : code === 'auth/operation-not-allowed'
          ? 'Firebase Authentication-এ Email/Password sign-in চালু নেই। Firebase Console-এর Authentication settings দেখুন।'
          : code === 'auth/too-many-requests'
            ? 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
            : 'Login সম্পন্ন হয়নি। Firebase Authentication account ও Email/Password setting যাচাই করুন।'
      return { error: { message, code } }
    }
  },
  async createAdminAccount(email: string, password: string) {
    if (email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) return { error: { message: 'Only the designated super administrator can create an account.' } }
    try { const result = await createUserWithEmailAndPassword(auth!, email.trim().toLowerCase(), password); await sendEmailVerification(result.user); await signOut(auth!); return { error: null } } catch (error) {
      const code = (error as { code?: string }).code
      const message = code === 'auth/email-already-in-use'
        ? 'এই Gmail-এর Super Admin account আগে থেকেই আছে। Login করুন বা password ভুলে গেলে reset link নিন।'
        : code === 'auth/weak-password'
          ? 'আরও শক্তিশালী password দিন (কমপক্ষে ৬ অক্ষর)।'
          : 'Super Admin account তৈরি হয়নি। Email/Password Auth setting ও Gmail যাচাই করুন।'
      return { error: { message, code } }
    }
  },
  async signInWithOAuth(_input?: unknown) { try { await signInWithPopup(auth!, new GoogleAuthProvider()); return { error: null } } catch (error) { return { error } } },
  async memberSignIn(email: string, password: string) {
    try {
      if (!auth || !db) throw new Error('Firebase is not configured.')
      const result = await signInWithEmailAndPassword(auth, emailKey(email), password)
      await reload(result.user)
      const key = emailKey(email)
      let access
      try { access = await getDoc(doc(db, 'member_email_index', key)) }
      catch {
        await signOut(auth)
        throw new Error('সুপার অ্যাডমিনের সদস্য তালিকায় এই Gmail যাচাই করা যায়নি। Gmail ঠিক আছে কি না নিশ্চিত করে আবার চেষ্টা করুন।')
      }
      if (!access.exists() || access.data().auth_email !== result.user.email || access.data().status === 'inactive') {
        await signOut(auth)
        throw new Error('এই Gmail সুপার অ্যাডমিনের সক্রিয় সদস্য তালিকায় নেই।')
      }
      if (!result.user.emailVerified) {
        await sendEmailVerification(result.user)
        await signOut(auth)
        throw new Error('এই সদস্য Gmail অনুমোদিত। নতুন verification email পাঠানো হয়েছে—confirm করে আবার login করুন।')
      }
      await syncProfile(result.user)
      const profile = await getDoc(doc(db, 'profiles', result.user.uid))
      if (profile.data()?.role !== 'member' || !profile.data()?.member_id) { await signOut(auth); throw new Error('এই Gmail-এর সদস্য account অনুমোদিত নয়।') }
      return { error: null }
    } catch (error) { if (auth?.currentUser) await signOut(auth); const failure = error as { message?: string; code?: string }; return { error: { message: failure.code === 'auth/invalid-credential' ? 'Gmail বা পাসওয়ার্ড সঠিক নয়।' : failure.message ?? 'লগইন করা যায়নি।' } } }
  },
  async memberSignUp(email: string, password: string) {
    try {
      if (!auth || !db) throw new Error('Firebase is not configured.')
      const normalizedEmail = emailKey(email)
      if (!normalizedEmail.endsWith('@gmail.com') || normalizedEmail === SUPER_ADMIN_EMAIL) throw new Error('Super Admin-কে আগে দেওয়া নিজের Gmail address ব্যবহার করুন।')
      const result = await createUserWithEmailAndPassword(auth, normalizedEmail, password)
      try {
        let access
        try { access = await getDoc(doc(db, 'member_email_index', normalizedEmail)) }
        catch { throw new Error('এই Gmail অনুমোদিত সদস্য তালিকায় যাচাই করা যায়নি। Gmail ঠিক আছে কি না নিশ্চিত করে আবার চেষ্টা করুন।') }
        if (!access.exists() || access.data().auth_email !== normalizedEmail || access.data().status === 'inactive') throw new Error('এই Gmail Super Admin-এর সক্রিয় সদস্য তালিকায় নেই। আগে তাকে সদস্য হিসেবে যোগ করতে বলুন।')
        await sendEmailVerification(result.user)
        await signOut(auth)
      } catch (error) {
        try { await deleteUser(result.user) }
        catch { if (auth.currentUser?.uid === result.user.uid) await signOut(auth) }
        throw error
      }
      return { error: null }
    } catch (error) { const failure = error as { message?: string; code?: string }; return { error: { message: failure.code === 'auth/email-already-in-use' ? 'এই Gmail-এর account আগে থেকেই আছে। লগইন করুন।' : failure.message ?? 'সদস্য account খোলা যায়নি।' } } }
  },
  async signInWithOtp(_input?: unknown) { return { error: { message: 'সদস্যরা আগে অনুমোদিত Gmail ও password দিয়ে account খুলে email verify করে প্রবেশ করবেন।' } } },
  async resetPasswordForEmail(email: string, options?: { redirectTo?: string }) { try { const actionCodeSettings = options?.redirectTo ? { url: options.redirectTo } : undefined; await sendPasswordResetEmail(auth!, email.trim().toLowerCase(), actionCodeSettings); return { error: null } } catch (error) { return { error } } },
  async verifyPasswordResetCode(code: string) { try { return { email: await verifyPasswordResetCode(auth!, code), error: null } } catch (error) { return { email: null, error } } },
  async confirmPasswordReset(code: string, password: string) { try { await confirmPasswordReset(auth!, code, password); return { error: null } } catch (error) { return { error } } },
  async updateUser({ password, currentPassword }: { password: string; currentPassword?: string }) {
    try {
      const user = auth!.currentUser!
      if (currentPassword && user.email) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword))
      await updatePassword(user, password)
      return { error: null }
    } catch (error) { return { error } }
  },
  async getUser() { const user = auth?.currentUser; return { data: { user: user ? { id: user.uid, email: user.email } : null }, error: null } },
}

export const firebaseDb = firebaseConfigured ? {
  auth: authApi,
  from: (table: string) => new QueryBuilder(table),
  rpc,
} : null

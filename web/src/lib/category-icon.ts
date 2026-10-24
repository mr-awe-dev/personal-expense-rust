import {
  CircleDollarSign,
  ConciergeBell,
  CreditCard,
  ReceiptText,
  Truck,
  type LucideIcon,
} from 'lucide-react'

/** Heuristik ikon kategori dari nama (§6.1 CreditCard/Truck/ConciergeBell/ReceiptText). */
const RULES: { match: RegExp; icon: LucideIcon }[] = [
  { match: /(kredit|credit|cicilan|paylater)/i, icon: CreditCard },
  { match: /(transport|oli|bensin|bbm|parkir|ojek|taxi|bus|kereta|kendaraan)/i, icon: Truck },
  { match: /(makan|minum|kafe|restoran|grocer|belanja|pasar|food)/i, icon: ConciergeBell },
  { match: /(tagih|bill|listrik|air|internet|pulsa|sewa|abemen)/i, icon: ReceiptText },
]

export function categoryIcon(name: string | undefined): LucideIcon {
  if (name) {
    for (const rule of RULES) {
      if (rule.match.test(name)) return rule.icon
    }
  }
  return CircleDollarSign
}

/** Inisial avatar header (maks 2 huruf, dari nama atau email). */
export function initialsOf(name: string | undefined, email: string | undefined): string {
  const source = (name ?? email ?? '?').trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const head = parts[0] ?? '?'
  if (parts.length === 1) return head.slice(0, 2).toUpperCase()
  const second = parts[1] ?? head
  return (head[0] + (second[0] ?? '')).toUpperCase()
}

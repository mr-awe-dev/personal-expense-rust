import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'

/**
 * Liquid/melting tab bar (referensi MENISCUS). Permukaan biru tua melayang dengan bead aktif yang
 * menonjol di atas tepi bar; kontur atas bar adalah SVG path yang dihitung ulang SETIAP FRAME
 * dari satu sumber posisi (spring rAF) — bead, socket, dan label tidak mungkin drift. Kurva socket
 * tangen-horizontal di kedua sambungannya (kontrol point sejajar tepi bar dan dasar mangkuk).
 * Drag bead → snap ke tab terdekat. Reduced-motion: jump tanpa animasi.
 * Saat rute tidak termasuk navigasi (mis. /pengaturan, /scan, /kategori) bead & label RETRACT —
 * kawah menutup (kontur datar), tidak ada tab yang tampak aktif; bead muncul kembali (spring)
 * dari posisi terakhir saat rute navigasi dibuka lagi.
 * Warna mengikuti biru bawaan aplikasi (--primary-500 #0db1e8 sebagai aksen tunggal).
 *
 * Catatan arsitektur: Framer Motion sempat dicoba dan menambah +48 kB gzip sehingga menembus
 * budget 150 kB (spesifikasi §8, dipaksa oleh `build:check`). Spring di bawah (~60 baris) adalah
 * adaptasi minimal yang disengaja; konstanta dilunakkan dari titik awal spesifikasi (300/30/1 →
 * 170/21/1) atas permintaan sensasi pindah navigasi yang lebih halus, plus squash/stretch bead
 * mengikuti kecepatan dan fade konten saat ganti route.
 */

const PROTRUSION = 24
const BAR_H = 56
const BAR_TOP = PROTRUSION
const BAR_BOTTOM = BAR_TOP + BAR_H
const HEIGHT = BAR_BOTTOM
const BAR_R = 26
const SOCKET_HALF = 42
const SOCKET_DEPTH = 18
const BEAD_R = 22
const BEAD_CY = BAR_TOP - 2
const EDGE_PAD = BAR_R + SOCKET_HALF + 2
const LABEL_W = 80
const LABEL_H = 14
/** Pusat vertikal badan bar di bawah dasar kawah socket (bukan nempel tepi bawah). */
const LABEL_TOP = BAR_TOP + SOCKET_DEPTH + (BAR_H - SOCKET_DEPTH - LABEL_H) / 2
const SURFACE = '#092534'
const SURFACE_EDGE = 'rgba(255,255,255,0.16)'
const ICON_MUTED = '#8fa9bb'
const ACCENT = '#0db1e8'
const ACCENT_BRIGHT = '#3cc4f0'
const BEAD_INK = '#ffffff'

const STIFFNESS = 170
const DAMPING = 21
const MASS = 1
/** Squash/stretch liquid: regangan maksimum bead pada kecepatan puncak perjalanan. */
const MAX_STRETCH = 0.14
const STRETCH_SPEED = 900

export interface LiquidTabItem {
  to: string
  label: string
  icon: LucideIcon
  end: boolean
}

class Spring {
  value: number
  velocity = 0
  private target: number
  private raf: number | null = null
  private last = 0
  private readonly onUpdate: (value: number) => void

  constructor(initial: number, onUpdate: (value: number) => void) {
    this.value = initial
    this.target = initial
    this.onUpdate = onUpdate
  }

  setTarget(target: number, force = false) {
    this.target = target
    if (!force && Math.abs(this.value - target) < 0.05) {
      this.value = target
      this.velocity = 0
      this.onUpdate(target)
      return
    }
    this.start()
  }

  jump(value: number) {
    this.stop()
    this.value = value
    this.target = value
    this.velocity = 0
    this.onUpdate(value)
  }

  resume() {
    if (this.raf === null) this.start()
  }

  stop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf)
    this.raf = null
  }

  private start() {
    if (this.raf !== null) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 1 / 30)
    this.last = now
    const steps = Math.max(1, Math.round(dt / (1 / 120)))
    const h = dt / steps
    for (let i = 0; i < steps; i += 1) {
      const force = -STIFFNESS * (this.value - this.target) - DAMPING * this.velocity
      this.velocity += (force / MASS) * h
      this.value += this.velocity * h
    }
    this.onUpdate(this.value)
    if (Math.abs(this.value - this.target) < 0.05 && Math.abs(this.velocity) < 0.05) {
      this.value = this.target
      this.velocity = 0
      this.onUpdate(this.value)
      this.raf = null
      return
    }
    this.raf = requestAnimationFrame(this.tick)
  }
}

function clampX(cx: number, width: number) {
  return Math.min(Math.max(cx, EDGE_PAD), Math.max(width - EDGE_PAD, EDGE_PAD))
}

function centerFor(width: number, index: number, count: number) {
  if (count <= 1) return width / 2
  const span = Math.max(width - 2 * EDGE_PAD, 0)
  return EDGE_PAD + (span * index) / (count - 1)
}

/** Satu-satunya pembentuk geometri: path bar penuh (termasuk socket) dari posisi bead.
 *  `open` 0..1 mengatur kedalaman kawah — 0 berarti tepi atas datar (bead retract). */
function buildPath(cxRaw: number, width: number, open = 1) {
  if (width <= 0) return ''
  const cx = clampX(cxRaw, width)
  const bowlY = BAR_TOP + SOCKET_DEPTH * Math.max(Math.min(open, 1.15), 0)
  const x1 = cx - SOCKET_HALF
  const x2 = cx + SOCKET_HALF
  const a = SOCKET_HALF * 0.6
  const b = SOCKET_HALF * 0.4
  return [
    `M ${BAR_R} ${BAR_TOP}`,
    `H ${x1}`,
    `C ${x1 + a} ${BAR_TOP} ${cx - b} ${bowlY} ${cx} ${bowlY}`,
    `C ${cx + b} ${bowlY} ${x2 - a} ${BAR_TOP} ${x2} ${BAR_TOP}`,
    `H ${width - BAR_R}`,
    `A ${BAR_R} ${BAR_R} 0 0 1 ${width} ${BAR_TOP + BAR_R}`,
    `V ${BAR_BOTTOM - BAR_R}`,
    `A ${BAR_R} ${BAR_R} 0 0 1 ${width - BAR_R} ${BAR_BOTTOM}`,
    `H ${BAR_R}`,
    `A ${BAR_R} ${BAR_R} 0 0 1 0 ${BAR_BOTTOM - BAR_R}`,
    `V ${BAR_TOP + BAR_R}`,
    `A ${BAR_R} ${BAR_R} 0 0 1 ${BAR_R} ${BAR_TOP}`,
    'Z',
  ].join(' ')
}

export function LiquidTabBar({ items }: { items: readonly LiquidTabItem[] }) {
  const location = useLocation()
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const beadRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const widthRef = useRef(0)
  const centersRef = useRef<number[]>([])
  const reducedMotion = useRef(false)
  const initialized = useRef(false)

  /** `null` saat rute tidak termasuk navigasi (mis. /pengaturan) — bead retract. */
  const activeIndex = useMemo(() => {
    const index = items.findIndex(({ to, end }) =>
      end
        ? location.pathname === to
        : location.pathname === to || location.pathname.startsWith(`${to}/`),
    )
    return index < 0 ? null : index
  }, [items, location.pathname])

  /** Konten bead/label bertahan dari tab aktif terakhir selama retract (pola penyesuaian state saat render). */
  const [displayIndex, setDisplayIndex] = useState(activeIndex ?? 0)
  const [prevActiveIndex, setPrevActiveIndex] = useState<number | null>(activeIndex)
  if (activeIndex !== prevActiveIndex) {
    setPrevActiveIndex(activeIndex)
    if (activeIndex !== null) setDisplayIndex(activeIndex)
  }

  const centers = useMemo(
    () => (width > 0 ? items.map((_, i) => centerFor(width, i, items.length)) : []),
    [width, items],
  )

  const springRef = useRef<Spring | null>(null)
  const openSpringRef = useRef<Spring | null>(null)

  function applyPosition() {
    const w = widthRef.current
    const xs = springRef.current
    const os = openSpringRef.current
    if (w <= 0 || !xs || !os) return
    const open = Math.max(os.value, 0)
    pathRef.current?.setAttribute('d', buildPath(xs.value, w, open))
    const speed = Math.abs(xs.velocity)
    const stretch = 1 + Math.min(speed / STRETCH_SPEED, 1) * MAX_STRETCH
    const beadScale = Math.min(open, 1.15)
    const opacity = Math.min(Math.max(open, 0), 1)
    if (beadRef.current) {
      beadRef.current.style.transform = `translateX(${xs.value - BEAD_R}px) scale(${(stretch * beadScale).toFixed(4)}, ${((1 / stretch) * beadScale).toFixed(4)})`
      beadRef.current.style.opacity = String(opacity)
    }
    if (labelRef.current) {
      labelRef.current.style.transform = `translateX(${xs.value - LABEL_W / 2}px)`
      labelRef.current.style.opacity = String(opacity)
    }
  }

  const ensureSprings = useCallback(() => {
    if (springRef.current === null) {
      springRef.current = new Spring(EDGE_PAD, () => applyPosition())
    }
    if (openSpringRef.current === null) {
      openSpringRef.current = new Spring(0, () => applyPosition())
    }
    return { xs: springRef.current, os: openSpringRef.current }
  }, [])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.current = media.matches
    const onChange = (event: MediaQueryListEvent) => {
      reducedMotion.current = event.matches
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    widthRef.current = width
    centersRef.current = centers
    if (width <= 0 || centers.length === 0) return
    const { xs, os } = ensureSprings()
    const first = !initialized.current
    if (first) initialized.current = true
    if (activeIndex === null) {
      if (first || reducedMotion.current) os.jump(0)
      else os.setTarget(0)
      return
    }
    const target = centers[activeIndex]
    if (target === undefined) return
    if (first || reducedMotion.current) {
      xs.jump(target)
      os.jump(1)
      return
    }
    xs.setTarget(target)
    os.setTarget(1)
  }, [activeIndex, centers, width, ensureSprings])

  useEffect(() => {
    return () => {
      springRef.current?.stop()
      openSpringRef.current?.stop()
    }
  }, [])

  /** Sembunyikan bead/label sebelum pengukuran pertama (sebelum paint, tanpa flash). */
  useLayoutEffect(() => {
    if (beadRef.current) beadRef.current.style.opacity = '0'
    if (labelRef.current) labelRef.current.style.opacity = '0'
  }, [])

  function nearestCenterIndex(value: number) {
    let best = 0
    let bestDistance = Number.POSITIVE_INFINITY
    centersRef.current.forEach((center, index) => {
      const distance = Math.abs(center - value)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    return best
  }

  function onBeadPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const container = containerRef.current
    const { xs: spring } = ensureSprings()
    if (!container || widthRef.current <= 0) return
    const pointerId = event.pointerId
    const startX = spring.value
    const startClientX = event.clientX
    let moved = false
    spring.stop()
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      const delta = moveEvent.clientX - startClientX
      if (Math.abs(delta) > 3) moved = true
      if (!moved) return
      const next = clampX(startX + delta, widthRef.current)
      spring.jump(next)
    }
    const up = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (!moved) {
        spring.resume()
        return
      }
      const nearest = nearestCenterIndex(spring.value)
      const item = items[nearest]
      const target = centersRef.current[nearest]
      if (item && target !== undefined) {
        if (nearest !== activeIndex) void navigate(item.to)
        else if (reducedMotion.current) spring.jump(target)
        else spring.setTarget(target, true)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const ActiveIcon = items[displayIndex]?.icon
  const activeLabel = items[displayIndex]?.label

  return (
    <nav
      aria-label={STRINGS.nav.openMenu}
      className="pointer-events-none fixed inset-x-0 bottom-1 z-30 flex justify-center"
    >
      <div
        ref={containerRef}
        data-qa="liquid-tab-bar"
        className="pointer-events-auto relative h-[80px] w-[calc(100%-24px)] max-w-[420px]"
      >
        <svg
          aria-hidden
          className="absolute inset-0 h-full w-full drop-shadow-[0_10px_24px_rgba(9,37,52,0.4)]"
          viewBox={`0 0 ${Math.max(width, 1)} ${HEIGHT}`}
        >
          <path ref={pathRef} data-qa="liquid-surface" d="" fill={SURFACE} stroke={SURFACE_EDGE} strokeWidth={1} />
        </svg>

        {items.map(({ to, label, icon: Icon, end }, index) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={label}
            style={{ left: centers[index] ?? 0, top: BAR_TOP + BAR_H / 2 }}
            className={({ isActive }) =>
              cn(
                'absolute grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none transition-opacity duration-200',
                'focus-visible:ring-2 focus-visible:ring-white/70',
                isActive
                  ? 'pointer-events-none opacity-0'
                  : 'opacity-60 hover:opacity-90 active:scale-95',
              )
            }
          >
            <Icon aria-hidden strokeWidth={1.75} className="size-6" color={ICON_MUTED} />
          </NavLink>
        ))}

        <div
          ref={beadRef}
          aria-hidden
          data-qa="liquid-bead"
          onPointerDown={onBeadPointerDown}
          style={{
            top: BEAD_CY - BEAD_R,
            width: BEAD_R * 2,
            height: BEAD_R * 2,
            backgroundColor: ACCENT,
            boxShadow: '0 0 22px rgb(13 177 232 / 0.45), 0 0 6px rgb(13 177 232 / 0.6)',
            touchAction: 'none',
            pointerEvents: activeIndex === null ? 'none' : undefined,
          }}
          className="absolute left-0 grid cursor-grab place-items-center rounded-full active:cursor-grabbing"
        >
          {ActiveIcon ? (
            <span key={displayIndex} className="bead-swap grid size-full place-items-center">
              <ActiveIcon aria-hidden strokeWidth={2} className="size-6" color={BEAD_INK} />
            </span>
          ) : null}
        </div>

        <div
          ref={labelRef}
          aria-hidden
          style={{ top: LABEL_TOP, width: LABEL_W, height: LABEL_H, color: ACCENT_BRIGHT }}
          className="absolute left-0 text-center text-[11px] leading-[14px] font-medium"
        >
          <span key={displayIndex} className="bead-swap">
            {activeLabel}
          </span>
        </div>
      </div>
    </nav>
  )
}

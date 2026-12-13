import { useState } from 'react'

import type { CentreInfo } from '../lib/api'
import { getDisplayStatus } from '../lib/readiness'
import { useI18n } from '../lib/i18n/I18nProvider'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  MapPinIcon,
  XCircleIcon,
} from './Icons'

interface InteractiveMapProps {
  centres: CentreInfo[]
  citizenLat: number
  citizenLng: number
  citizenLabel: string
  selectedId: string
  highlightedId?: string | null
  onSelect: (id: string) => void
  locale?: 'en' | 'ta' | 'hi' | 'tanglish'
}

const MIN_LAT = 12.91
const MAX_LAT = 13.06
const MIN_LNG = 80.11
const MAX_LNG = 80.295

function project(lat: number, lng: number) {
  const x = ((lng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * 550 + 42
  const y = (1 - (lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * 280 + 30
  return {
    x: Math.max(28, Math.min(610, x)),
    y: Math.max(24, Math.min(316, y)),
  }
}

const LABEL_OFFSETS: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' }> = {
  sim_chn_santhome_verified: { dx: 14, dy: 14, anchor: 'start' },
  sim_chn_mylapore_south: { dx: -14, dy: 12, anchor: 'end' },
  sim_chn_adyar_main: { dx: 14, dy: 4, anchor: 'start' },
  sim_chn_tnagar_stale: { dx: -14, dy: -6, anchor: 'end' },
  sim_chn_guindy_printer: { dx: -14, dy: 14, anchor: 'end' },
  sim_cgl_tambaram_outjuris: { dx: 14, dy: 4, anchor: 'start' },
}

function pinVisual(displayStatus: ReturnType<typeof getDisplayStatus>) {
  if (displayStatus === 'confirmed') {
    return { fill: '#047857', ring: '#A7F3D0', label: 'Confirmed open', symbol: '✓' }
  }
  if (displayStatus === 'outdated') {
    return { fill: '#B45309', ring: '#FDE68A', label: 'Outdated status', symbol: '!' }
  }
  if (displayStatus === 'unconfirmed') {
    return { fill: '#D97706', ring: '#FEF3C7', label: 'Unconfirmed', symbol: '?' }
  }
  return { fill: '#B91C1C', ring: '#FECACA', label: 'Unavailable', symbol: '×' }
}

export function InteractiveMap({
  centres,
  citizenLat,
  citizenLng,
  citizenLabel,
  selectedId,
  highlightedId,
  onSelect,
  locale: propLocale,
}: InteractiveMapProps) {
  let ctxLocale: 'en' | 'ta' | 'hi' | 'tanglish' = 'en'
  try {
    ctxLocale = useI18n().locale
  } catch {
    ctxLocale = 'en'
  }
  const locale = propLocale ?? ctxLocale
  const [zoom, setZoom] = useState<1 | 1.35>(1)

  const userPos = project(citizenLat, citizenLng)
  const selected = centres.find((c) => c.id === selectedId) ?? centres[0]
  const activeId = highlightedId || selected?.id
  const selectedPos = selected ? project(selected.lat, selected.lng) : null

  const viewBox =
    zoom === 1
      ? '0 0 640 340'
      : `${Math.max(0, Math.min(220, userPos.x - 210))} ${Math.max(0, Math.min(115, userPos.y - 115))} 474 252`

  return (
    <div className="civic-surface rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <MapPinIcon className="size-4 text-emerald-700" />
          <span>Participating Centres Map</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom(zoom === 1 ? 1.35 : 1)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {zoom === 1 ? 'Zoom near me' : 'Reset map view'}
          </button>
        </div>
      </div>

      {/* Color + Icon Legend for Accessibility */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1 text-emerald-800">
          <CheckCircleIcon className="size-3.5" /> Confirmed
        </span>
        <span className="inline-flex items-center gap-1 text-amber-800">
          <AlertTriangleIcon className="size-3.5" /> Unconfirmed
        </span>
        <span className="inline-flex items-center gap-1 text-amber-900">
          <ClockIcon className="size-3.5" /> Outdated
        </span>
        <span className="inline-flex items-center gap-1 text-red-800">
          <XCircleIcon className="size-3.5" /> Unavailable
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#F1F5F2]">
        <svg
          viewBox={viewBox}
          className="h-64 w-full select-none sm:h-72 lg:h-80"
          role="img"
          aria-label="Interactive map of simulated participating e-Sevai centres"
        >
          <defs>
            <pattern id="civicGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#DCE6DF" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="640" height="340" fill="url(#civicGrid)" />

          {/* Road corridors */}
          <path d="M 40 290 L 420 120 L 545 55" fill="none" stroke="#CBD8D0" strokeWidth="4" strokeLinecap="round" />
          <path d="M 300 40 L 460 155 L 535 280" fill="none" stroke="#CBD8D0" strokeWidth="3" strokeLinecap="round" />
          <path d="M 140 165 L 570 110" fill="none" stroke="#D5E0D9" strokeWidth="2.5" strokeLinecap="round" />

          {/* Coastline */}
          <path
            d="M 595 0 C 585 95, 575 210, 560 340 L 640 340 L 640 0 Z"
            fill="#DBEAFE"
            stroke="#93C5FD"
            strokeWidth="1.5"
          />
          <text x="582" y="180" fill="#1E40AF" fontSize="10" fontWeight="600" transform="rotate(-90 582 180)">
            Bay of Bengal
          </text>

          {/* Taluk references */}
          <text x="485" y="96" fill="#64748B" fontSize="9.5" fontWeight="700">MYLAPORE</text>
          <text x="340" y="190" fill="#64748B" fontSize="9.5" fontWeight="700">GUINDY</text>
          <text x="86" y="295" fill="#64748B" fontSize="9.5" fontWeight="700">TAMBARAM</text>

          {/* Distance radius circles */}
          <circle
            cx={userPos.x}
            cy={userPos.y}
            r="56"
            fill="#047857"
            fillOpacity="0.04"
            stroke="#047857"
            strokeOpacity="0.28"
            strokeDasharray="4 4"
          />
          <circle
            cx={userPos.x}
            cy={userPos.y}
            r="128"
            fill="none"
            stroke="#047857"
            strokeOpacity="0.16"
            strokeDasharray="4 4"
          />

          {/* Connector line to active centre */}
          {selectedPos ? (
            <line
              x1={userPos.x}
              y1={userPos.y}
              x2={selectedPos.x}
              y2={selectedPos.y}
              stroke="#047857"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeOpacity="0.7"
            />
          ) : null}

          {/* Citizen marker */}
          <g transform={`translate(${userPos.x}, ${userPos.y})`}>
            <circle r="12" fill="#0F172A" fillOpacity="0.14" />
            <circle r="6" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.2" />
            <text
              x="0"
              y="-15"
              textAnchor="middle"
              fill="#0F172A"
              fontSize="11"
              fontWeight="700"
              paintOrder="stroke"
              stroke="#F1F5F2"
              strokeWidth="3.5"
            >
              You ({citizenLabel.split(' ')[0]})
            </text>
          </g>

          {/* Centre pins */}
          {centres.map((centre) => {
            const pos = project(centre.lat, centre.lng)
            const statusKind = getDisplayStatus(centre)
            const palette = pinVisual(statusKind)
            const isActive = centre.id === activeId
            const shortName = centre.name_en.replace(' (SIMULATED)', '').split(' ').slice(0, 2).join(' ')
            const offset = LABEL_OFFSETS[centre.id] ?? { dx: 14, dy: 4, anchor: 'start' }

            return (
              <g
                key={centre.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => onSelect(centre.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${centre.name_en} - ${palette.label}`}
                aria-pressed={centre.id === selected?.id}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(centre.id)
                  }
                }}
              >
                {isActive ? <circle r="21" fill={palette.ring} fillOpacity="0.85" /> : null}
                {!centre.in_jurisdiction ? (
                  <circle r="13" fill="none" stroke="#B91C1C" strokeWidth="1.5" strokeDasharray="3 2" />
                ) : null}
                <circle
                  r={isActive ? 12 : 9.5}
                  fill={palette.fill}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={isActive ? '10.5' : '9'}
                  fontWeight="700"
                >
                  {palette.symbol}
                </text>
                <text
                  x={offset.dx}
                  y={offset.dy}
                  textAnchor={offset.anchor}
                  fill="#0F172A"
                  fontSize="10.5"
                  fontWeight={isActive ? '700' : '600'}
                  paintOrder="stroke"
                  stroke="#F1F5F2"
                  strokeWidth="3.5"
                >
                  {shortName}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {selected ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm">
          <div className="min-w-0">
            <span className="font-bold text-slate-900">
              {locale === 'ta' ? selected.name_ta : selected.name_en}
            </span>{' '}
            <span className="tabular-nums text-slate-600">
              · {selected.distance_km} km (~{selected.estimated_travel_minutes} min)
            </span>
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${selected.lat},${selected.lng}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
          >
            Google Maps <ExternalLinkIcon className="size-3.5" />
          </a>
        </div>
      ) : null}
    </div>
  )
}

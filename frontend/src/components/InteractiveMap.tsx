import type { CentreInfo } from '../lib/api'
import { ExternalLinkIcon, MapPinIcon } from './Icons'

interface InteractiveMapProps {
  centres: CentreInfo[]
  citizenLat: number
  citizenLng: number
  citizenLabel: string
  selectedId: string
  onSelect: (id: string) => void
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
  sim_chn_santhome_verified: { dx: 12, dy: 14, anchor: 'start' },
  sim_chn_mylapore_south: { dx: -12, dy: 12, anchor: 'end' },
  sim_chn_adyar_main: { dx: 12, dy: 4, anchor: 'start' },
  sim_chn_tnagar_stale: { dx: -12, dy: -6, anchor: 'end' },
  sim_chn_guindy_printer: { dx: -12, dy: 14, anchor: 'end' },
  sim_cgl_tambaram_outjuris: { dx: 12, dy: 4, anchor: 'start' },
}

function statusColor(status: CentreInfo['operational_status']) {
  if (status === 'operational') return { fill: '#0B4F4A', ring: '#99F6E4', label: 'Open' }
  if (status === 'unconfirmed') return { fill: '#B45309', ring: '#FDE68A', label: 'Unconfirmed' }
  return { fill: '#B91C1C', ring: '#FECACA', label: 'Unavailable' }
}

export function InteractiveMap({
  centres,
  citizenLat,
  citizenLng,
  citizenLabel,
  selectedId,
  onSelect,
}: InteractiveMapProps) {
  const userPos = project(citizenLat, citizenLng)
  const selected = centres.find((c) => c.id === selectedId) ?? centres[0]

  return (
    <div className="civic-surface rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <MapPinIcon className="size-4 text-[#0B4F4A]" />
          <span>Chennai &amp; Chengalpattu Participating Centres (SIMULATED)</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#0B4F4A]" /> Operational
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#B45309]" /> Unconfirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#B91C1C]" /> Unavailable
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#DFDBD0] bg-[#EFECE3]">
        <svg
          viewBox="0 0 640 340"
          className="h-64 w-full select-none sm:h-72"
          role="img"
          aria-label="Interactive map of simulated participating e-Sevai centres"
        >
          <defs>
            <pattern id="civicGrid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#E2DDD0" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="640" height="340" fill="url(#civicGrid)" />

          {/* Subtle arterial corridor lines */}
          <path d="M 40 290 L 420 120 L 545 55" fill="none" stroke="#DDD7C8" strokeWidth="4" strokeLinecap="round" />
          <path d="M 300 40 L 460 155 L 535 280" fill="none" stroke="#DDD7C8" strokeWidth="3" strokeLinecap="round" />
          <path d="M 140 165 L 570 110" fill="none" stroke="#E5E0D3" strokeWidth="2.5" strokeLinecap="round" />

          {/* Bay of Bengal shoreline */}
          <path
            d="M 595 0 C 585 95, 575 210, 560 340 L 640 340 L 640 0 Z"
            fill="#D8EAEF"
            stroke="#B2D3DC"
            strokeWidth="1.5"
          />
          <text x="582" y="180" fill="#3D707B" fontSize="10" fontWeight="600" transform="rotate(-90 582 180)">
            Bay of Bengal
          </text>

          {/* Taluk landmarks */}
          <text x="485" y="100" fill="#78716C" fontSize="9.5" fontWeight="600">MYLAPORE</text>
          <text x="340" y="190" fill="#78716C" fontSize="9.5" fontWeight="600">GUINDY</text>
          <text x="90" y="295" fill="#78716C" fontSize="9.5" fontWeight="600">TAMBARAM</text>

          {/* Distance rings */}
          <circle
            cx={userPos.x}
            cy={userPos.y}
            r="56"
            fill="#0B4F4A"
            fillOpacity="0.03"
            stroke="#0B4F4A"
            strokeOpacity="0.25"
            strokeDasharray="4 4"
          />
          <circle
            cx={userPos.x}
            cy={userPos.y}
            r="125"
            fill="none"
            stroke="#0B4F4A"
            strokeOpacity="0.14"
            strokeDasharray="4 4"
          />

          {/* Citizen marker */}
          <g transform={`translate(${userPos.x}, ${userPos.y})`}>
            <circle r="11" fill="#111827" fillOpacity="0.15" />
            <circle r="5.5" fill="#111827" stroke="#FFFFFF" strokeWidth="2" />
            <text
              x="0"
              y="-14"
              textAnchor="middle"
              fill="#111827"
              fontSize="10.5"
              fontWeight="700"
              paintOrder="stroke"
              stroke="#EFECE3"
              strokeWidth="3"
            >
              You ({citizenLabel.split(' ')[0]})
            </text>
          </g>

          {/* Centre pins */}
          {centres.map((centre) => {
            const pos = project(centre.lat, centre.lng)
            const palette = statusColor(centre.operational_status)
            const isSelected = centre.id === selected?.id
            const shortName = centre.name_en.replace(' (SIMULATED)', '').split(' ').slice(0, 2).join(' ')
            const offset = LABEL_OFFSETS[centre.id] ?? { dx: 12, dy: 4, anchor: 'start' }
            return (
              <g
                key={centre.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => onSelect(centre.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${centre.name_en} - ${palette.label}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(centre.id)
                  }
                }}
              >
                {isSelected ? <circle r="19" fill={palette.ring} fillOpacity="0.75" /> : null}
                <circle
                  r={isSelected ? 10.5 : 8}
                  fill={palette.fill}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  x={offset.dx}
                  y={offset.dy}
                  textAnchor={offset.anchor}
                  fill="#111827"
                  fontSize="10.5"
                  fontWeight={isSelected ? '700' : '500'}
                  paintOrder="stroke"
                  stroke="#EFECE3"
                  strokeWidth="3"
                >
                  {shortName}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {selected ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F4EE] px-3.5 py-2 text-xs text-slate-700">
          <div>
            <span className="font-semibold text-slate-900">{selected.name_en}</span>{' '}
            <span className="tabular-nums text-slate-600">
              · {selected.distance_km} km (~{selected.estimated_travel_minutes} min travel)
            </span>
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${selected.lat},${selected.lng}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#0B4F4A] hover:underline"
          >
            Open Directions <ExternalLinkIcon className="size-3.5" />
          </a>
        </div>
      ) : null}
    </div>
  )
}

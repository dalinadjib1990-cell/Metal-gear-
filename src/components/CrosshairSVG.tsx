import { WeaponId } from '../types/game';
import { WEAPONS } from '../data/gameData';

interface CrosshairSVGProps {
  weaponId: WeaponId;
  locked: boolean;
  isReloading: boolean;
  reloadProgress: number;
  hitMarker: 'none' | 'hit' | 'crit' | 'kill';
  hitMarkerSeq: number;
}

export function CrosshairSVG({
  weaponId,
  locked,
  isReloading,
  reloadProgress,
  hitMarker,
  hitMarkerSeq,
}: CrosshairSVGProps) {
  const color = locked ? '#FF2E54' : WEAPONS[weaponId].color;
  const r = 24;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - reloadProgress);

  return (
    <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-20">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg viewBox="0 0 80 80" className="w-20 h-20">
          {isReloading ? (
            <>
              <circle
                cx="40"
                cy="40"
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="3"
              />
              <circle
                cx="40"
                cy="40"
                r={r}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 40 40)"
              />
            </>
          ) : weaponId === 'sniper' ? (
            <>
              <circle cx="40" cy="40" r="22" fill="none" stroke={color} strokeWidth="1.5" opacity="0.85" />
              <line x1="10" y1="40" x2="32" y2="40" stroke={color} strokeWidth="1.6" />
              <line x1="48" y1="40" x2="70" y2="40" stroke={color} strokeWidth="1.6" />
              <line x1="40" y1="10" x2="40" y2="32" stroke={color} strokeWidth="1.6" />
              <line x1="40" y1="48" x2="40" y2="70" stroke={color} strokeWidth="1.6" />
              <circle cx="40" cy="40" r="2.2" fill={locked ? '#FF2E54' : '#ffffff'} />
            </>
          ) : weaponId === 'plasma' ? (
            <>
              <circle cx="40" cy="40" r="14" fill="none" stroke={color} strokeWidth="2" strokeDasharray="8 6" />
              <circle cx="40" cy="40" r="3" fill={color} />
              <path d="M22 30 L18 40 L22 50" fill="none" stroke={color} strokeWidth="2" />
              <path d="M58 30 L62 40 L58 50" fill="none" stroke={color} strokeWidth="2" />
            </>
          ) : weaponId === 'electric' ? (
            <>
              <polygon points="40,18 46,26 34,26" fill={color} opacity="0.85" />
              <polygon points="40,62 46,54 34,54" fill={color} opacity="0.85" />
              <line x1="19" y1="40" x2="29" y2="40" stroke={color} strokeWidth="2.2" />
              <line x1="51" y1="40" x2="61" y2="40" stroke={color} strokeWidth="2.2" />
              <circle cx="40" cy="40" r="2.6" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <line x1="20" y1="40" x2="32" y2="40" stroke={color} strokeWidth="2.2" />
              <line x1="48" y1="40" x2="60" y2="40" stroke={color} strokeWidth="2.2" />
              <line x1="40" y1="20" x2="40" y2="32" stroke={color} strokeWidth="2.2" />
              <line x1="40" y1="48" x2="40" y2="60" stroke={color} strokeWidth="2.2" />
              <circle cx="40" cy="40" r="2.4" fill={locked ? '#FF2E54' : '#FFFFFF'} />
            </>
          )}
        </svg>

        {hitMarker !== 'none' && (
          <div
            key={hitMarkerSeq}
            className="animate-hit-marker absolute left-1/2 top-1/2 w-10 h-10 pointer-events-none"
          >
            <svg viewBox="0 0 40 40" className="w-10 h-10">
              <line
                x1="6"
                y1="6"
                x2="14"
                y2="14"
                stroke={hitMarker === 'kill' ? '#FF2E54' : hitMarker === 'crit' ? '#FACC15' : '#FFFFFF'}
                strokeWidth={hitMarker === 'kill' ? '3' : '2.4'}
              />
              <line
                x1="34"
                y1="6"
                x2="26"
                y2="14"
                stroke={hitMarker === 'kill' ? '#FF2E54' : hitMarker === 'crit' ? '#FACC15' : '#FFFFFF'}
                strokeWidth={hitMarker === 'kill' ? '3' : '2.4'}
              />
              <line
                x1="6"
                y1="34"
                x2="14"
                y2="26"
                stroke={hitMarker === 'kill' ? '#FF2E54' : hitMarker === 'crit' ? '#FACC15' : '#FFFFFF'}
                strokeWidth={hitMarker === 'kill' ? '3' : '2.4'}
              />
              <line
                x1="34"
                y1="34"
                x2="26"
                y2="26"
                stroke={hitMarker === 'kill' ? '#FF2E54' : hitMarker === 'crit' ? '#FACC15' : '#FFFFFF'}
                strokeWidth={hitMarker === 'kill' ? '3' : '2.4'}
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}

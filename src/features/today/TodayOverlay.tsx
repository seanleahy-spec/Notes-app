import { TodayView } from './TodayView'

/** Full-screen Today summary shown when the app opens. */
export function TodayOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="today-overlay theme-minimal" role="dialog" aria-modal="true" aria-label="Today">
      <div className="today-overlay-scroll">
        <TodayView onLeave={onClose} readOnly />
      </div>
      <div className="today-overlay-foot">
        <button type="button" className="today-continue" onClick={onClose}>
          Continue
        </button>
      </div>
    </div>
  )
}

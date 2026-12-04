import { Pause, Play } from "lucide-react";
import { dayHour, formatSolarHour, normalizeHour, solarPresets } from "./solar-clock";
import { ValueBar } from "./panel-fields";

export function SolarControls({
  hour, fallbackHour, previewHour, commitHour, playing, togglePlaying, speed, changeSpeed, editable,
}: {
  hour?: number;
  fallbackHour?: number;
  previewHour?: (hour?: number) => void;
  commitHour: (hour: number) => void;
  playing: boolean;
  togglePlaying: () => void;
  speed: number;
  changeSpeed: (speed: number) => void;
  editable: boolean;
}) {
  const selected = normalizeHour(hour ?? fallbackHour ?? dayHour());
  return <section className="solar-controls" aria-label="Sun and moon controls">
    <div className="solar-clock-label"><strong>Time of day</strong><output>{formatSolarHour(selected)}</output></div>
    <ValueBar
      label="Time of day" value={selected} min={0} max={24} step={.25} unit="h" disabled={!editable}
      preview={previewHour && (value => previewHour(value === undefined ? undefined : normalizeHour(value)))}
      change={value => commitHour(normalizeHour(value))}
    />
    <div className="solar-presets">
      {solarPresets.map(preset => <button
        key={preset.hour} type="button" className="secondary-button" disabled={!editable}
        aria-pressed={Math.abs(selected - preset.hour) < .03} onClick={() => commitHour(preset.hour)}
      >{preset.label}</button>)}
    </div>
    <div className="solar-playback">
      <button type="button" className="secondary-button" disabled={!editable} onClick={togglePlaying}>
        {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        {playing ? "Pause day cycle" : "Play day cycle"}
      </button>
      <label className="field">
        Cycle speed
        <select aria-label="Cycle speed" value={speed} disabled={!editable} onChange={event => changeSpeed(Number(event.target.value))}>
          <option value={.5}>0.5×</option>
          <option value={1}>1×</option>
          <option value={2}>2×</option>
          <option value={4}>4×</option>
        </select>
      </label>
    </div>
  </section>;
}


import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, Sun, Wind } from "lucide-react";
import { commonWeatherNames,extremeWeatherNames,weatherProfiles,weatherSettings,windDirection,type WeatherName,type WeatherSettings } from "./weather";
import { ValueBar } from "./panel-fields";
const icons=[Sun,Cloud,Cloud,Wind,CloudFog,CloudDrizzle,CloudRain,CloudLightning,CloudSnow,CloudSnow,CloudDrizzle,CloudRain,Wind];
const extremeIcons=[CloudRain,Wind,Wind,CloudSnow];
const compass=["N","NE","E","SE","S","SW","W","NW"];
export function WeatherControls({saved,shown,change,preview,paused,pause,editable}:{
  saved?:WeatherSettings;shown?:WeatherSettings;change:(weather:WeatherSettings)=>void;preview:(weather?:WeatherSettings)=>void;
  paused:boolean;pause:()=>void;editable:boolean;
}){
  const original=weatherSettings(saved), weather=weatherSettings(shown);
  const choose=(name:WeatherName)=>change({name,intensity:100,wind:weatherProfiles[name].wind,direction:original.direction});
  const direction=windDirection(weather.direction);
  const buttons=(names:readonly WeatherName[],symbols:typeof icons)=>names.map((name,i)=>{
    const Icon=symbols[i];
    return <button type="button" className="secondary-button" key={name} aria-pressed={weather.name===name} disabled={!editable}
      onClick={()=>choose(name)}><Icon size={18} aria-hidden="true"/><span>{name}</span></button>;
  });
  return <div className="weather-controls">
    <div className="weather-presets">{buttons(commonWeatherNames,icons)}</div>
    <section aria-label="Extreme Weather">
      <h3>Extreme Weather</h3>
      <div className="weather-presets">{buttons(extremeWeatherNames,extremeIcons)}</div>
    </section>
    <ValueBar label="Weather intensity" value={weather.intensity} min={0} max={100} step={1} unit="%" disabled={!editable}
      preview={intensity=>preview(intensity===undefined?undefined:{...original,intensity})}
      change={intensity=>change({...original,intensity})}/>
    <ValueBar label="Wind strength" value={weather.wind} min={0} max={100} step={1} unit="%" disabled={!editable}
      preview={wind=>preview(wind===undefined?undefined:{...original,wind})}
      change={wind=>change({...original,wind})}/>
    <ValueBar label="Wind direction" value={direction} min={0} max={359} step={1} unit="°" disabled={!editable}
      preview={value=>preview(value===undefined?undefined:{...original,direction:windDirection(value)})}
      change={value=>change({...original,direction:windDirection(value)})}/>
    <small className="wind-bearing">Wind from {compass[Math.round(direction/45)%8]}</small>
    <button type="button" className="secondary-button" aria-pressed={paused} onClick={pause}>Pause motion</button>
  </div>;
}

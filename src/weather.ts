import { worldRings, type Entity, type Point, type Project } from "./model.ts";
import { isRoof,roofSurface } from "./roof-profiles.ts";
import { containsPoint } from "./garden-placement.ts";

export const commonWeatherNames=["Sunny","Partly Cloudy","Overcast","Windy","Fog","Drizzle","Rain","Thunderstorm","Snow","Blizzard","Sleet","Hail","Dust & Haze"] as const;
export const extremeWeatherNames=["Hurricane","Tornado","Severe Wind","Ice Storm"] as const;
export const weatherNames=[...commonWeatherNames,...extremeWeatherNames] as const;
export type WeatherName=typeof weatherNames[number];
export type WeatherSettings={name:WeatherName; intensity:number; wind:number; direction?:number};
type Precipitation="none"|"rain"|"snow"|"sleet"|"hail"|"dust";
type Profile={sky:string;nightSky:string;sun:string;ambient:number;direct:number;fog:number;wet:number;snow:number;particles:Precipitation;density:number;wind:number};
const p=(sky:string,nightSky:string,sun:string,ambient:number,direct:number,fog:number,wet:number,snow:number,particles:Precipitation,density:number,wind:number):
  Profile=>({sky,nightSky,sun,ambient,direct,fog,wet,snow,particles,density,wind});
export const weatherProfiles:Record<WeatherName,Profile>={
  Sunny:p("#e4e5dc","#343d57","#fff3e3",1,1,0,0,0,"none",0,24),
  "Partly Cloudy":p("#cad7e0","#384257","#f4e9d8",.94,.78,.008,0,0,"none",0,31),
  Overcast:p("#aebac0","#353d49","#dce9f1",.87,.32,.019,0,0,"none",0,28),
  Windy:p("#b9d3e3","#353e59","#f5eee2",1,.81,.013,0,0,"none",0,78),
  Fog:p("#c5cdca","#515a65","#e2e8e0",.82,.25,.115,.10,0,"none",0,9),
  Drizzle:p("#98acb7","#354556","#deebf2",.86,.48,.027,.36,0,"rain",.34,30),
  Rain:p("#829aa7","#283744","#d4e3ed",.77,.32,.048,.80,0,"rain",.75,49),
  Thunderstorm:p("#546779","#263044","#bccfe4",.59,.13,.056,1,0,"rain",1,87),
  Snow:p("#c4d9e1","#49596d","#e9f4fd",.97,.58,.029,0,.75,"snow",.64,23),
  Blizzard:p("#c0cdd5","#425063","#ddeaf5",.75,.22,.13,.17,1,"snow",1,94),
  Sleet:p("#9eb3bd","#3d4e60","#dcf0f5",.79,.35,.033,.69,.24,"sleet",.75,60),
  Hail:p("#8c9cac","#3a4557","#dce2f0",.74,.3,.032,.58,.10,"hail",.73,64),
  "Dust & Haze":p("#c7ad87","#574738","#f7cfa1",.85,.53,.064,0,0,"dust",.64,72),
  Hurricane:p("#4f6874","#252f45","#b9cfdd",.53,.16,.061,1,0,"rain",1,94),
  Tornado:p("#737b62","#30362f","#cfdbbb",.66,.18,.064,.48,0,"dust",1,98),
  "Severe Wind":p("#9aaba9","#354551","#dbebdc",.88,.5,.026,0,0,"dust",.52,96),
  "Ice Storm":p("#b6cad2","#465669","#e3eff7",.74,.24,.054,.95,.36,"sleet",.88,69),
};

export const defaultWindDirection=270;

export function windDirection(direction?:number) {
  return typeof direction==="number"&&Number.isFinite(direction)?((direction%360)+360)%360:defaultWindDirection;
}

export function windVector(direction:number):Point {
  // Bearings describe where the wind comes from. Positive X is east and negative Z is north.
  const radians=windDirection(direction)*Math.PI/180;
  return [-Math.sin(radians),Math.cos(radians)];
}

export function weatherSettings(input?:Partial<WeatherSettings>):WeatherSettings{
  const name=weatherNames.includes(input?.name as WeatherName)?input!.name!:"Sunny";
  const percent=(value:number|undefined,fallback:number)=>typeof value==="number"&&Number.isFinite(value)?Math.max(0,Math.min(100,value)):fallback;
  const setting:WeatherSettings={name,intensity:percent(input?.intensity,100),wind:percent(input?.wind,weatherProfiles[name].wind)};
  if(typeof input?.direction==="number"&&Number.isFinite(input.direction))setting.direction=windDirection(input.direction);
  return setting;
}

export type WeatherHazard = {
  windSpeed:number;
  gust:number;
  snowLoad:number;
  iceLoad:number;
  direction:number;
  vortex:boolean;
};

// Wind speeds are metres per second, and surface accumulation is kilograms per square metre.
const hazardPresets:Partial<Record<WeatherName,[wind:number,gustFactor:number,snow:number,ice:number]>>={
  Windy:[19,1.25,0,0],
  Rain:[13,1.3,0,0],
  Thunderstorm:[27,1.48,0,0],
  Snow:[12,1.25,32,0],
  Blizzard:[27,1.35,80,5],
  Sleet:[17,1.25,10,7],
  Hail:[23,1.4,3,4],
  "Dust & Haze":[18,1.36,0,0],
  Hurricane:[66,1.4,0,0],
  Tornado:[87,1.3,0,0],
  "Severe Wind":[36,1.43,0,0],
  "Ice Storm":[22,1.38,4,35],
};

export function weatherHazard(input?:Partial<WeatherSettings>):WeatherHazard {
  const setting=weatherSettings(input);
  const [speed,gustFactor,snow,ice]=hazardPresets[setting.name]??[10,1.18,0,0];
  const intensity=setting.intensity/100;
  const windSpeed=speed*setting.wind/100*intensity;
  return {windSpeed,gust:windSpeed*gustFactor,snowLoad:snow*intensity,iceLoad:ice*intensity,
    direction:windDirection(setting.direction),vortex:setting.name==="Tornado"&&windSpeed>0};
}

export const tornadoDuration=12;

export function tornadoCenter(width:number,depth:number,elapsedSeconds:number,direction:number):Point {
  const progress=Math.max(0,Math.min(1,elapsedSeconds/tornadoDuration));
  const [x,z]=windVector(direction);
  const distance=Math.min(width/(Math.abs(x)||.000001),depth/(Math.abs(z)||.000001))*.66;
  const along=(progress*2-1)*distance;
  const meander=Math.sin(progress*Math.PI*2)*Math.min(width,depth)*.065;
  return [x*along-z*meander,z*along+x*meander];
}

export function tornadoRadius(width:number,depth:number) {
  return Math.max(1.4,Math.min(width,depth)*.18);
}
export type Shelter={outline:Point[]; holes:Point[][]; top:number; id:string; heightAt?:(x:number,z:number)=>number|undefined};

export function weatherShelter(project:Project):Shelter[]{
  return project.entities.flatMap(item=>{
    if(item.hidden || item.kind!=="floor"&&!isRoof(item.assetId))return [];
    const roof=roofSurface(item);
    const [outline,...holes]=roof?[roof.outline]:worldRings(item);
    return [{outline,holes,top:roof?.top??item.position[1]+item.size[1],id:item.id,heightAt:roof?.heightAt}];
  });
}
export function covered(shelters:Shelter[],point:Point,height:number,ignore?:string){
  return shelters.some(shelter=>shelter.id!==ignore&&(shelter.heightAt?.(...point)??shelter.top)>height+.028&&containsPoint(shelter.outline,point)&&
    !shelter.holes.some(hole=>containsPoint(hole,point)));
}
export function exposurePoints(item:Entity):Point[]{
  const [outline]=worldRings(item);
  return [[item.position[0],item.position[2]],...outline.filter((_,i)=>i%Math.ceil(outline.length/8)===0)];
}

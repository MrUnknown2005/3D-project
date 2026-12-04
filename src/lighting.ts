import * as T from "three";
import { fixtureSettings, type Entity, type SceneLighting } from "./model";
import { weatherProfiles,weatherSettings,type WeatherSettings } from "./weather";
import { fixtureAsset, type LiveItem } from "./render-items";
import { normalizeHour, solarPosition } from "./solar-clock";

export class Lighting {
  private readonly sky = new T.HemisphereLight("#fff9ed", "#acb9ae", 2);
  private readonly sun = new T.DirectionalLight("#fff3e3", 2.65);
  private readonly local = new Map<string, { light: T.PointLight; item: Entity }>();
  private readonly target = new T.Vector3();
  private night = false;
  private shadows = true;
  private ambientBaseline = 2;
  private readonly colors = new Map<string, T.Color>();
  private readonly disc = new T.SphereGeometry(1, 24, 12);
  private readonly sunDisc = new T.Mesh(this.disc, new T.MeshBasicMaterial({ color: "#ffe5ab", fog: false, toneMapped: false }));
  private readonly moonDisc = new T.Mesh(this.disc, new T.MeshBasicMaterial({ color: "#becff0", fog: false, toneMapped: false }));
  private items?: Map<string, LiveItem>;
  private conditions = { setting: weatherSettings(), blend: 0, radius: 15, distance: 1, celestial: true };
  private lastSolarShadow?: number;

  constructor(private scene: T.Scene, private renderer: T.WebGLRenderer) {
    this.scene.background = new T.Color("#e4e5dc");
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.normalBias = .021;
    this.sun.shadow.bias = -.00007;
    this.sun.shadow.autoUpdate = false;
    this.sunDisc.visible = this.moonDisc.visible = false;
    this.scene.add(this.sky, this.sun, this.sunDisc, this.moonDisc);
  }

  sync(lighting: SceneLighting | undefined, items: Map<string, LiveItem>, width: number, depth: number, weather?: WeatherSettings, showWeather = true) {
    this.items = items;
    this.shadows = lighting?.shadows !== false;
    this.renderer.shadowMap.enabled = this.shadows;
    const setting = weatherSettings(weather);
    const radius = Math.max(15, Math.hypot(width, depth) / 2);
    const distance = Math.max(1, radius / 15);
    this.conditions = { setting, blend: showWeather ? setting.intensity / 100 : 0, radius, distance, celestial: showWeather };
    Object.assign(this.sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: .5, far: 64 * distance });
    this.sun.shadow.camera.updateProjectionMatrix();
    if (lighting?.hour === undefined) this.applyLegacySky(lighting?.time === "Night");
    else this.applySolarSky(lighting.hour);
    this.lastSolarShadow = lighting?.hour;
    this.syncFixtures(items);
    this.invalidate();
  }

  setSolarHour(value: number) {
    const hour = normalizeHour(value);
    const wasNight = this.night;
    const wasCasting = this.sun.castShadow;
    this.applySolarSky(hour);
    const nightChanged = wasNight !== this.night;
    if (nightChanged && this.items) this.syncFixtures(this.items);
    const change = this.lastSolarShadow === undefined ? 0 : Math.abs(this.lastSolarShadow - hour);
    if (this.lastSolarShadow === undefined || nightChanged || wasCasting !== this.sun.castShadow || Math.min(change, 24 - change) >= .04) {
      this.lastSolarShadow = hour;
      this.invalidate();
    }
  }

  private color(value: string) {
    let color = this.colors.get(value);
    if (!color) {
      color = new T.Color(value);
      this.colors.set(value, color);
    }
    return color;
  }

  private fog(sky: T.Color, density: number) {
    if (density <= .0001) this.scene.fog = null;
    else if (this.scene.fog instanceof T.FogExp2) {
      this.scene.fog.color.copy(sky);
      this.scene.fog.density = density;
    } else this.scene.fog = new T.FogExp2(sky, density);
  }

  private applyLegacySky(night: boolean) {
    this.night = night;
    const { setting, blend, distance } = this.conditions;
    const profile = weatherProfiles[setting.name];
    const sky = this.scene.background as T.Color;
    sky.set(this.night ? "#343d57" : "#e4e5dc").lerp(this.color(this.night ? profile.nightSky : profile.sky), blend);
    this.fog(sky, profile.fog * blend);
    this.sky.color.set(this.night ? "#8eabff" : "#fff9ed")
      .lerp(this.color(profile.sun), setting.name === "Sunny" ? 0 : blend * (this.night ? .19 : .52));
    this.sky.groundColor.set(this.night?"#52546b":"#acb9ae");
    this.ambientBaseline = (this.night ? .27 : 2) * T.MathUtils.lerp(1, profile.ambient, blend);
    this.sky.intensity = this.ambientBaseline;
    this.sun.color.set("#fff3e3").lerp(this.color(profile.sun), blend);
    this.sun.intensity = 2.65 * T.MathUtils.lerp(1, profile.direct, blend);
    this.sun.shadow.radius = T.MathUtils.lerp(1, 3, blend * (1 - profile.direct));
    this.sun.visible = !this.night;
    this.sun.castShadow = this.shadows && !this.night;
    this.sunDisc.visible = this.moonDisc.visible = false;
    this.sun.position.set(-6 * distance, 14 * distance, 9 * distance);
  }

  private applySolarSky(hour: number) {
    const { setting, blend, radius, distance, celestial } = this.conditions;
    const profile = weatherProfiles[setting.name];
    const { day, sun, moon, sunlight, moonlight, twilight, night } = solarPosition(hour);
    this.night = night;
    const sky = this.scene.background as T.Color;
    sky.copy(this.color("#222942")).lerp(this.color("#d3e2eb"), day)
      .lerp(this.color("#f0ad84"), twilight * .61)
      .lerp(this.color(day > .25 ? profile.sky : profile.nightSky), blend * (setting.name === "Sunny" ? .12 : .68));
    this.fog(sky, profile.fog * blend);
    this.sky.color.copy(this.color("#8eabff")).lerp(this.color("#fff9ed"), day)
      .lerp(this.color("#ffd4a1"), twilight * .59)
      .lerp(this.color(profile.sun), setting.name === "Sunny" ? 0 : blend * .36);
    this.sky.groundColor.copy(this.color("#52546b")).lerp(this.color("#acb9ae"), day);
    this.ambientBaseline = T.MathUtils.lerp(.24, 2, day) * T.MathUtils.lerp(1, profile.ambient, blend);
    this.sky.intensity = this.ambientBaseline;
    const present = sun[1] >= 0 ? sun : moon;
    this.sun.position.fromArray(present).multiplyScalar(24 * distance);
    this.sun.color.copy(this.color(night ? "#abbfff" : "#fff3e3"))
      .lerp(this.color("#ffab72"), twilight * (night ? .08 : .66))
      .lerp(this.color(profile.sun), blend * (night ? .16 : .86));
    this.sun.intensity = (sunlight * 2.65 + moonlight * .36) * T.MathUtils.lerp(1, profile.direct, blend);
    this.sun.visible = this.sun.intensity > .001;
    this.sun.castShadow = this.shadows && this.sun.intensity > .04;
    this.sun.shadow.radius = T.MathUtils.lerp(1, 3, blend * (1 - profile.direct));
    const discDistance = Math.min(450, 5 * radius);
    this.sunDisc.position.fromArray(sun).multiplyScalar(discDistance);
    this.moonDisc.position.fromArray(moon).multiplyScalar(discDistance);
    this.sunDisc.scale.setScalar(discDistance * .017);
    this.moonDisc.scale.setScalar(discDistance * .012);
    const clear = celestial && (profile.direct >= .55 || blend < .36);
    this.sunDisc.visible = clear && sun[1] >= 0;
    this.moonDisc.visible = clear && moon[1] > 0;
  }

  private syncFixtures(items: Map<string, LiveItem>) {
    const lighting: SceneLighting = { time: this.night ? "Night" : "Day" };
    const active = new Set<string>();
    for (const [id, live] of items) {
      const asset = fixtureAsset(live.item);
      if (!asset) continue;
      const settings = fixtureSettings(live.item, lighting);
      const enabled = settings.on && settings.brightness > 0;
      live.group.traverse(node => {
        if (!(node instanceof T.Mesh) || !node.userData.emitter || !(node.material instanceof T.MeshStandardMaterial)) return;
        if (!node.userData.localEmitterMaterial) {
          node.material = node.material.clone();
          live.owned.push(node.material);
          node.userData.localEmitterMaterial = true;
        }
        node.material.emissive.set(settings.color);
        node.material.emissiveIntensity = enabled ? .28 + settings.brightness / 200 : !live.item.light && !this.night ? .22 : 0;
      });
      if (!enabled) continue;
      active.add(id);
      const existing = this.local.get(id);
      const light = existing?.light ?? this.point();
      light.color.set(settings.color);
      const outdoors = asset.fixture === "outdoor";
      light.intensity = (outdoors ? 20 : 36) * settings.brightness / 100;
      light.distance = outdoors ? 10 : 12;
      if (existing?.item !== live.item) {
        this.place(light, live, asset.mount);
        this.local.set(id, { light, item: live.item });
      }
    }
    for (const [id, { light }] of this.local) if (!active.has(id)) {
      this.scene.remove(light);
      light.dispose();
      this.local.delete(id);
    }
  }

  weatherFlash(amount:number){ this.sky.intensity=this.ambientBaseline+amount; }

  private point() {
    const light = new T.PointLight("#ffe1b3", 1);
    light.shadow.mapSize.set(256, 256);
    light.shadow.camera.near = .07;
    light.shadow.bias = -.00015;
    light.shadow.normalBias = .016;
    light.shadow.autoUpdate = false;
    this.scene.add(light);
    return light;
  }

  private place(light: T.PointLight, live: LiveItem, mount: string) {
    const [, h, d] = live.item.size;
    const local = new T.Vector3(0, mount === "ceiling" ? -.085 : h + .055, mount === "wall" ? d / 2 + .075 : 0);
    if (mount === "wall") local.y = h * .48;
    if (mount === "surface") local.set(0, h * .7, d / 2 + .055);
    light.position.copy(live.group.localToWorld(local));
  }

  followTransform(live: LiveItem) {
    const current = this.local.get(live.item.id);
    const asset = fixtureAsset(live.item);
    if (current && asset) this.place(current.light, live, asset.mount);
  }

  prioritize(selected: string[], near: T.Vector3) {
    this.target.copy(near);
    const ranked = [...this.local.entries()].sort(([a, x], [b, y]) =>
      Number(selected.includes(b)) - Number(selected.includes(a)) ||
      x.light.position.distanceToSquared(this.target) - y.light.position.distanceToSquared(this.target));
    ranked.forEach(([, { light }], index) => {
      const casts = this.shadows && index < 4;
      if (light.castShadow === casts) return;
      light.castShadow = casts;
      light.shadow.needsUpdate = casts;
      if (!casts) {
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;
    });
  }

  invalidate() {
    this.sun.shadow.needsUpdate = this.sun.castShadow;
    for (const { light } of this.local.values()) light.shadow.needsUpdate = light.castShadow;
    this.renderer.shadowMap.needsUpdate = true;
  }

  dispose() {
    for (const { light } of this.local.values()) light.dispose();
    this.sun.dispose();
    this.scene.remove(this.sunDisc, this.moonDisc);
    this.disc.dispose();
    this.sunDisc.material.dispose();
    this.moonDisc.material.dispose();
  }
}

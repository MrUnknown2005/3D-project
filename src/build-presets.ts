import type { Finish, Vec3 } from "./model";

export type DoorStyle = "panel" | "flush" | "double" | "sliding" | "folding" | "glazed" | "access" | "pet";
export type DoorPreset = { id: string; name: string; style: DoorStyle; size: Vec3; sill: number; color: string };
const door = (id: string, name: string, style: DoorStyle, width: number, height: number, color: string, sill = 0): DoorPreset =>
  ({ id, name, style, size: [width, height, .14], sill, color });
export const doors: DoorPreset[] = [
  door("front", "Paneled front door", "panel", .96, 2.12, "#92704e"),
  door("interior", "Flush interior door", "flush", .82, 2.04, "#c2a789"),
  door("double", "Double entry doors", "double", 1.52, 2.13, "#786c59"),
  door("sliding", "Sliding patio doors", "sliding", 1.8, 2.14, "#52615d"),
  door("folding", "Folding terrace doors", "folding", 1.88, 2.12, "#686358"),
  door("balcony", "Glazed balcony door", "glazed", .92, 2.13, "#516260"),
  door("utility", "Compact utility door", "access", .68, 1.48, "#a39c8d"),
  door("hatch", "Small access hatch", "access", .5, .57, "#bcae98", .32),
  door("cat", "Cat flap", "pet", .23, .26, "#766256", .06),
  door("dog", "Dog flap", "pet", .37, .45, "#756957", .065),
  door("large-pet", "Large pet flap", "pet", .46, .57, "#80736a", .065),
];
export type DoorDesign = { presetId: string; style: DoorStyle };
export type PetFlap = { presetId: string; width: number; height: number; offset: number; sill: number; finish?: Finish };

export const coverPresets = [
  { id: "roller", name: "Roller shade", color: "#d2b999" },
  { id: "roman", name: "Roman shade", color: "#b6a48e" },
  { id: "curtains", name: "Curtains", color: "#b19380" },
  { id: "venetian", name: "Venetian blinds", color: "#d0c4aa" },
  { id: "shutters", name: "Interior shutters", color: "#b2b9a6" },
] as const;
export type CoverPreset = typeof coverPresets[number];
export type WindowCover = { presetId: CoverPreset["id"]; closure: number; side?: -1 | 1; finish?: Finish };

export type WallPreset = { id: string; name: string; thickness: number; height: number; finish: Finish };
export const wallPresets: WallPreset[] = [
  { id: "partition", name: "Painted partition", thickness: .12, height: 2.65, finish: { color: "#e5dbce" } },
  { id: "brick", name: "Brick masonry wall", thickness: .24, height: 2.65, finish: { color: "#9d5947", texture: "garden-brick" } },
  { id: "concrete", name: "Exposed concrete wall", thickness: .20, height: 2.8, finish: { color: "#aeaaa0", texture: "concrete" } },
  { id: "parapet", name: "Low stone parapet", thickness: .21, height: .95, finish: { color: "#b1aa93", texture: "stone" } },
];
export type PassageShape = "Rectangle" | "Arch";


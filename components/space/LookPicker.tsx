"use client";

import { useState } from "react";
import {
  COLORS,
  HAIRS,
  HAIR_COLORS,
  OUTFITS,
  SKINS,
  type Look,
} from "@/lib/space/look";

function Chips<T extends string>({
  items,
  value,
  onPick,
}: {
  items: readonly { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((o) => (
        <button
          key={o.id}
          aria-pressed={value === o.id}
          onClick={() => onPick(o.id)}
          className={`rounded-full border px-3 py-1 text-xs font-bold ${value === o.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
function Swatches({
  colors,
  value,
  onPick,
  label,
}: {
  colors: readonly string[];
  value: string;
  onPick: (c: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c, i) => (
        <button
          key={c}
          aria-pressed={value === c}
          aria-label={`${label} ${i + 1}`}
          onClick={() => onPick(c)}
          className={`size-7 rounded-full border-2 ${value === c ? "border-ink ring-2 ring-cup" : "border-line"}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

/** 내 캐릭터 차림 고르기. 고르는 즉시 방 안의 캐릭터가 바뀐다. */
export function LookPicker({
  look,
  onChange,
  note,
}: {
  look: Look;
  onChange: (look: Look) => void;
  note: string;
}) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<Look>) => onChange({ ...look, ...patch });

  return (
    <section className="mt-4">
      <button
        className="px-btn"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        👔 캐릭터 꾸미기 {open ? "▴" : "▾"}
      </button>
      {open && (
        <div className="px-card mt-3 grid gap-4 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="px-label">옷</p>
            <Chips
              items={OUTFITS}
              value={look.outfit}
              onPick={(outfit) => set({ outfit })}
            />
          </div>
          <div>
            <p className="px-label">옷 색</p>
            <Swatches
              colors={COLORS}
              value={look.color}
              onPick={(color) => set({ color })}
              label="옷 색"
            />
          </div>
          <div>
            <p className="px-label">머리 모양</p>
            <Chips
              items={HAIRS}
              value={look.hair}
              onPick={(hair) => set({ hair })}
            />
          </div>
          <div>
            <p className="px-label">머리 색</p>
            <Swatches
              colors={HAIR_COLORS}
              value={look.hairColor}
              onPick={(hairColor) => set({ hairColor })}
              label="머리 색"
            />
          </div>
          <div>
            <p className="px-label">피부</p>
            <Swatches
              colors={SKINS}
              value={look.skin}
              onPick={(skin) => set({ skin })}
              label="피부"
            />
          </div>
          <div>
            <p className="px-label">소품</p>
            <Chips
              items={[
                { id: "glasses", label: `안경 ${look.glasses ? "✓" : ""}` },
                { id: "badge", label: `사원증 ${look.badge ? "✓" : ""}` },
              ]}
              value={"" as "glasses" | "badge"}
              onPick={(id) =>
                set(
                  id === "glasses"
                    ? { glasses: !look.glasses }
                    : { badge: !look.badge },
                )
              }
            />
          </div>
          <p className="text-xs text-ink-soft sm:col-span-2" aria-live="polite">
            고르면 바로 바뀌고, 다른 멤버에게도 그렇게 보여요. {note}
          </p>
        </div>
      )}
    </section>
  );
}

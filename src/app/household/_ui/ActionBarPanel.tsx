"use client";

import { Section, Toggle } from "./fields";
import { useAdmin } from "./store";

export function ActionBarPanel() {
  const bar = useAdmin((s) => s.config.actionBar);
  const edit = useAdmin((s) => s.edit);
  return (
    <Section id="settings-action-bar" title="Action Bar">
      <Toggle
        label="Show an Action Bar"
        hint="Off until you turn it on. Portrait screens get it along the bottom; landscape screens get it down the side. A view chosen there stays until the next part of the day."
        checked={bar.enabled}
        onChange={(v) => edit((c) => void (c.actionBar.enabled = v))}
      />
      {bar.enabled && (
        <>
          <Toggle label="Show Views" checked={bar.showViews} onChange={(v) => edit((c) => void (c.actionBar.showViews = v))} />
          <Toggle
            label="Show Day and Night"
            checked={bar.showDayNight}
            onChange={(v) => edit((c) => void (c.actionBar.showDayNight = v))}
          />
        </>
      )}
    </Section>
  );
}

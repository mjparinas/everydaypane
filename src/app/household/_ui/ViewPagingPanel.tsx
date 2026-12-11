"use client";

import { Section, Toggle } from "./fields";
import { useAdmin } from "./store";

export function ViewPagingPanel() {
  const paging = useAdmin((s) => s.config.viewPaging);
  const edit = useAdmin((s) => s.edit);
  return (
    <Section id="settings-view-paging" title="Page Through Views">
      <Toggle
        label="Page Through Views on the Wall"
        hint="Off until you turn it on. Views still change with the time of day. On the wall, swipe sideways or use Previous and Next to move through the views. A view chosen there stays until the next part of the day."
        checked={paging.enabled}
        onChange={(v) => edit((c) => void (c.viewPaging.enabled = v))}
      />
    </Section>
  );
}

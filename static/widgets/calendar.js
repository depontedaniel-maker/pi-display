// Calendar widget: today's events left of the time, tomorrow's on the right.
// Data comes from widgets/calendar.py via /api/widget/calendar.
(function () {
  // Put the clock between two panels. The widget's own element is the left
  // one (today); the right one (tomorrow) is added here.
  const today = document.getElementById("widget-calendar");
  const clock = document.getElementById("widget-clock");
  const tomorrow = document.createElement("section");
  tomorrow.id = "calendar-tomorrow";
  today.classList.add("cal-panel");
  tomorrow.classList.add("widget", "cal-panel");

  const row = document.createElement("div");
  row.className = "cal-row";
  (clock || today).before(row);
  row.append(today, ...(clock ? [clock] : []), tomorrow);
  document.body.classList.add("has-calendar");

  function div(className, text) {
    const el = document.createElement("div");
    el.className = className;
    // textContent, not innerHTML: anyone can send you an invitation with any title
    if (text !== undefined) el.textContent = text;
    return el;
  }

  const dayKey = (d) =>
    [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

  function timeText(iso, hour12) {
    const d = new Date(iso);
    if (!hour12) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const h = d.getHours(), m = d.getMinutes();
    return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`;
  }

  function whenText(e, key, hour12) {
    if (e.allDay) return "";      // just the title, to save a line
    const startsToday = dayKey(new Date(e.start)) === key;
    const endsToday = dayKey(new Date(e.end)) === key;
    if (startsToday) return timeText(e.start, hour12);
    return endsToday ? "Until " + timeText(e.end, hour12) : "";
  }

  function draw(el, label, key, events, now, hour12, emptyText) {
    el.replaceChildren(div("cal-heading", label));
    if (!events.length) {
      el.append(div("cal-empty", emptyText));
      return;
    }
    const list = div("cal-list");
    el.append(list);
    for (const e of events) {
      const item = div("cal-event");
      if (!e.allDay && new Date(e.start) <= now) item.classList.add("now");
      const when = whenText(e, key, hour12);
      if (when) item.append(div("cal-when", when));
      else item.classList.add("all-day");
      item.append(div("cal-title", e.title));
      list.append(item);
    }
    // Too many to fit: drop from the bottom and say how many
    let hidden = 0;
    const more = div("cal-more");
    while (list.scrollHeight > list.clientHeight + 1 && list.querySelectorAll(".cal-event").length > 1) {
      if (!hidden) list.append(more);
      more.previousElementSibling.remove();
      hidden += 1;
      more.textContent = `+${hidden} more`;
    }
  }

  Display.register("calendar", {
    needsData: true,
    refreshSeconds: 60, // the server caches for 5 min; this clears finished events promptly

    render(el, d, cfg) {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const [k1, k2] = [dayKey(now), dayKey(next)];
      if (d.setup) {
        draw(el, "Today", k1, [], now, true, "Add your calendar address to finish setup");
        draw(tomorrow, "Tomorrow", k2, [], now, true, "");
        return;
      }
      const hour12 = cfg.clock12Hour;
      const all = d.days[k1] || [];
      const left = all.filter((e) => e.allDay || new Date(e.end) > now || new Date(e.start) > now);
      const nothing = (list) => (list ? "Nothing planned" : "No information");
      draw(el, "Today", k1, left, now, hour12,
        all.length ? "Nothing else today" : nothing(d.days[k1]));
      draw(tomorrow, "Tomorrow", k2, d.days[k2] || [], now, hour12, nothing(d.days[k2]));
      // The goose puts its made-up events back after each redraw
      document.dispatchEvent(new Event("calendar-drawn"));
    },
  });
})();

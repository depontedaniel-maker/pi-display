// Goose widget: a goose that lives on the display and causes trouble.
//
// It wanders, honks, steals forecast cards and calendar events, adds its own
// events to the calendar, pecks the clock, tracks mud and naps. Tap it and it
// honks and runs off.
//
// Calendar tricks only change what's on the screen, never the real calendar.
// Stolen events always come back, and the goose's own events are orange and
// crooked, never push a real one off the screen, and vanish after a while.
//
// It never leaves the screen. After about 5 minutes of trouble it picks a
// corner and sleeps there for 20-60 minutes, then wakes up and starts again.
// Tap it while it sleeps and it honks, grumbles, and goes back to sleep.
// When the display starts it's asleep in a corner, and it wakes up about a
// minute later, so you see it after each update.
//
// On December 25 it wears a Santa hat. On July 18 it plays a surprise three
// times (first time it's up, first time after noon, last time before the
// screen sleeps): it goes off to fetch a present, drags it in, leaves, and pops
// out of the box. Add &present=1 to the address to see it every time.
//
// Turn it on by adding "goose" to WIDGETS in config.py.
// On your laptop:
//   http://localhost:5050/?goose=steal   one trick on repeat, goose never sleeps
//                                        (wander, honk, steal, heist, scribble, peck, mud,
//                                        nap). heist steals from the calendar,
//                                        scribble adds an event to it.
//   http://localhost:5050/?goose=fast    up for 30 seconds, asleep for 20
(function () {
  // ---- Tweak the goose here ----
  const SIZE_VMIN = 15;          // how big the goose is
  const WALK_SPEED = 0.16;       // screen-heights per second
  const RUN_SPEED = 0.6;
  const VISIT_MINUTES = 5;               // how long it stays up causing trouble
  const SLEEP_MINUTES = [20, 60];        // then sleeps for a random time in this range
  const FIRST_WAKE_AFTER_MINUTES = 1;    // after the display starts or updates
  const SLEEP_CORNERS = ["bottom-left", "bottom-right", "top-left"];   // Orion is top-right
  const ACTIONS = {              // how often each thing happens (relative)
    wander: 30, idle: 18, honk: 10, steal: 12, peck: 12, mud: 12, nap: 6,
    heist: 12, scribble: 12,     // the calendar tricks
  };
  const GOOSE_EVENT_MINUTES = 5;         // how long an event it adds stays up
  const GOOSE_EVENTS = [                 // [when, what]; keep them short so they fit
    ["Right now", "Get in the pond"],
    ["Honk o'clock", "Buy seeds"],
    ["All day", "Be a silly goose"],
    ["Honk o'clock", "Honk at strangers"],
    ["Lunchtime", "Steal a sandwich"],
    ["Before dawn", "Honk practice"],
    ["Later", "Chase the mailman"],
    ["ASAP", "Find more bread"],
    ["After bread", "Nap in a corner"],
    ["All day", "Do not trust ducks"],
    ["Later", "Staring contest"],
    ["Soon", "Hide the car keys"],
    ["Bath time", "Splash everyone"],
    ["Top secret", "Goose meeting"],
    ["Overdue", "Apologize (no)"],
    ["Someday", "Fly south (maybe)"],
  ];

  // ---- Drawing: an original side-view goose, facing right ----
  const GOOSE_SVG = `
    <svg viewBox="0 0 120 100" class="goose-svg">
      <g class="leg leg-back"><path d="M58 70 L56 90 M56 90 L48 92 M56 90 L60 93" /></g>
      <g class="leg leg-front"><path d="M66 70 L68 90 M68 90 L60 92 M68 90 L73 93" /></g>
      <path class="g-body" d="M24 52 L10 44 L18 58 Q22 74 50 76 Q80 77 88 58 Q90 44 76 42 Q50 36 24 52 Z" />
      <path class="g-wing" d="M34 54 Q52 44 72 52 Q66 66 44 66 Q34 64 34 54 Z" />
      <g class="g-head">
        <path class="g-neck" d="M80 50 Q86 32 88 18" />
        <circle class="g-skull" cx="90" cy="15" r="9" />
        <path class="g-beak" d="M97 11 L113 15 L97 20 Z" />
        <circle class="g-eye" cx="92" cy="12" r="1.9" />
        <g class="goose-hat">
          <path class="hat-red" d="M99 8 C99 -3 90 -10 80 -7 C76 -6 73 -3 71 1 C77 -2 81 0 81 8 Z" />
          <circle class="hat-white" cx="71" cy="2" r="3.6" />
          <ellipse class="hat-white" cx="90" cy="8" rx="10.5" ry="3.4" />
        </g>
      </g>
    </svg>`;
  // Kept outside the flipped part so the text never reads backwards
  const EXTRAS = '<div class="goose-bubble">HONK!</div><div class="goose-zzz">z</div>';

  const CSS = `
    #widget-goose { position: fixed; inset: 0; z-index: 40; pointer-events: none; }
    .goose { position: absolute; left: 0; top: 0; width: ${SIZE_VMIN}vmin; height: ${SIZE_VMIN * 0.83}vmin;
             pointer-events: auto; will-change: transform; }
    .goose-flip { width: 100%; height: 100%; transition: transform 0.15s; }
    .goose.left .goose-flip { transform: scaleX(-1); }
    .goose-svg { width: 100%; height: 100%; overflow: visible; }
    .g-body  { fill: #f3f2ec; }
    .g-wing  { fill: #d9d8d0; }
    .g-neck  { fill: none; stroke: #f3f2ec; stroke-width: 12; stroke-linecap: round; }
    .g-skull { fill: #f3f2ec; }
    .g-beak  { fill: #ff9a2e; }
    .g-eye   { fill: #111; }
    .goose-hat { display: none; }
    .goose.santa .goose-hat { display: inline; }
    .hat-red   { fill: #d62828; }
    .hat-white { fill: #fbfbf7; }
    .leg path { fill: none; stroke: #ff9a2e; stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round; }
    .leg-back { transform-origin: 58px 70px; }
    .leg-front { transform-origin: 66px 70px; }
    .g-head { transform-origin: 80px 50px; transition: transform 0.12s; }
    .goose.walking .leg-back  { animation: g-step 0.36s ease-in-out infinite alternate; }
    .goose.walking .leg-front { animation: g-step 0.36s ease-in-out infinite alternate-reverse; }
    .goose.running .leg-back, .goose.running .leg-front { animation-duration: 0.16s; }
    .goose.walking .goose-svg { animation: g-waddle 0.36s ease-in-out infinite alternate; }
    .goose.pecking .g-head { transform: rotate(48deg); }
    .goose.looking .g-head { transform: rotate(-10deg); }
    .goose.napping .leg { opacity: 0; }
    .goose.napping .goose-svg { transform: translateY(14%); }
    .goose.napping .g-head { transform: rotate(70deg) translate(-6px, 4px); }
    @keyframes g-step   { from { transform: rotate(-22deg); } to { transform: rotate(22deg); } }
    @keyframes g-waddle { from { transform: rotate(-3deg); } to { transform: rotate(3deg); } }

    .goose-bubble { position: absolute; right: -6%; top: -28%; padding: 0.6vmin 1.4vmin;
      background: #fff; color: #111; font: 800 3.2vmin/1 sans-serif; border-radius: 1.4vmin;
      opacity: 0; transform: scale(0.6); transition: opacity 0.15s, transform 0.15s; white-space: nowrap; }
    .goose.left .goose-bubble { right: auto; left: -6%; }
    .goose.honking .goose-bubble { opacity: 1; transform: scale(1); }
    .goose.honking .goose-svg { animation: g-hop 0.3s ease-out 2; }
    @keyframes g-hop { 50% { transform: translateY(-12%); } }

    .goose-zzz { position: absolute; right: 10%; top: 5%; color: var(--muted, #aaa);
      font: 600 3vmin sans-serif; opacity: 0; }
    .goose.napping .goose-zzz { animation: g-zzz 2.4s ease-in infinite; }
    .goose.left .goose-zzz { right: auto; left: 10%; }
    @keyframes g-zzz { 0% { opacity: 0; transform: translate(0, 0) scale(0.7); }
                       30% { opacity: 1; } 100% { opacity: 0; transform: translate(3vmin, -6vmin) scale(1.3); } }

    .goose-print { position: absolute; width: 1.6vmin; height: 1vmin; border-radius: 50%;
      background: #6b4a2b; opacity: 0.75; animation: g-print-fade 25s linear forwards; }
    @keyframes g-print-fade { 70% { opacity: 0.6; } 100% { opacity: 0; } }

    .gift { position: absolute; left: 0; top: 0; width: 13vmin; height: 13vmin; z-index: 2;
            will-change: transform; transition: opacity 1s; }
    .gift-inner { width: 100%; height: 100%; transform-origin: 50% 100%; }
    .gift svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .gift-lid { transform-origin: 50% 40%; transition: transform 0.9s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.9s; }
    .gift.shaking .gift-inner { animation: gift-shake 0.14s ease-in-out infinite alternate; }
    .gift.shaking.hard .gift-inner { animation-duration: 0.08s; }
    .gift.popped .gift-lid { transform: translate(-30%, -170%) rotate(-55deg); opacity: 0; }
    @keyframes gift-shake { from { transform: rotate(-5deg) scaleY(1.03); } to { transform: rotate(5deg) scaleY(0.97); } }
    .confetti { position: absolute; z-index: 4; width: 1vmin; height: 1.6vmin; border-radius: 0.2vmin;
                animation: confetti-fly 1.6s cubic-bezier(0.1, 0.7, 0.4, 1) forwards; }
    @keyframes confetti-fly { to { transform: translate(var(--dx), var(--dy)) rotate(var(--rot)); opacity: 0; } }
    .goose { z-index: 3; transform-origin: 50% 100%; }

    .clock-time.goose-wobble { animation: g-wobble 0.5s ease-in-out; }
    @keyframes g-wobble { 25% { transform: rotate(-2.5deg); } 75% { transform: rotate(2deg); } }
    .cal-event.goose-event { border-left: 0.5vmin dashed #ff9a2e; transform: rotate(-2deg);
      transform-origin: 0 50%; transition: opacity 0.8s; animation: g-scribble 0.4s ease-out; }
    .goose-event .cal-when, .goose-event .cal-title { color: #ff9a2e; }
    .goose-event .cal-title { font-style: italic; }
    @keyframes g-scribble { from { opacity: 0; transform: rotate(-9deg) scale(0.7); } }
    .goose-taken { visibility: hidden; }
    .cal-event.goose-swapped { display: none; }
    .goose-loot { position: absolute; z-index: 2; margin: 0; background: var(--card, #141a26);
      border-radius: 0.8vmin; box-shadow: 0 0 0 0.8vmin var(--card, #141a26); will-change: transform; }
    .fc-day.goose-stolen { position: relative; z-index: 35; transition: none; }
  `;

  // ---- Helpers ----
  const ABORT = Symbol("abort");
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (weights) => {
    let r = Math.random() * Object.values(weights).reduce((s, w) => s + w, 0);
    for (const [k, w] of Object.entries(weights)) { if ((r -= w) <= 0) return k; }
    return Object.keys(weights)[0];
  };
  const asleep = () => document.body.classList.contains("asleep");

  const forced = new URLSearchParams(location.search).get("goose");
  const fast = forced === "fast";   // short cycles for testing
  const params = new URLSearchParams(location.search);

  // Santa hat on December 25 (add &santa=1 to the address to preview it)
  function dressForTheDay() {
    const d = new Date();
    const christmas = d.getMonth() === 11 && d.getDate() === 25;
    g.el.classList.toggle("santa", christmas || params.get("santa") === "1");
  }
  const MIN = 60000;
  const timing = fast
    ? { first: 3000, visit: 30000, sleep: () => 20000 }
    : { first: FIRST_WAKE_AFTER_MINUTES * MIN,
        visit: VISIT_MINUTES * MIN,
        sleep: () => rand(SLEEP_MINUTES[0], SLEEP_MINUTES[1]) * MIN };

  const g = {
    el: null, layer: null,
    x: 0, y: 0,          // top-left of the goose, in px
    gen: 0,              // bumped when a tap interrupts whatever it's doing
    carried: null,       // forecast card being dragged
    loot: null,          // what it took from the calendar, until that's back home
    notes: [],           // events it added to the calendar
    corner: null,        // the corner it's asleep in, or null when it's up
    scripted: false,     // true during the July 18 surprise (taps are ignored)
  };

  const W = () => window.innerWidth;
  const H = () => window.innerHeight;
  const gw = () => g.el.offsetWidth;
  const gh = () => g.el.offsetHeight;

  function place() {
    g.el.style.transform = `translate(${g.x.toFixed(1)}px, ${g.y.toFixed(1)}px)`;
  }

  function setPose(...classes) {
    g.el.classList.remove("walking", "running", "pecking", "looking", "napping"); // honking times itself out
    g.el.classList.add(...classes);
  }

  function check(gen) { if (gen !== g.gen) throw ABORT; }

  function wait(ms, gen) {
    return new Promise((resolve, reject) => {
      const end = performance.now() + ms;
      const tick = () => {
        if (gen !== g.gen) return reject(ABORT);
        if (performance.now() >= end) return resolve();
        setTimeout(tick, Math.min(100, end - performance.now()));
      };
      tick();
    });
  }

  // Walk so the goose's feet end up at (fx, fy)
  // offscreen: true lets it walk past the edge (arriving and leaving)
  function walkTo(fx, fy, gen, { speed = WALK_SPEED, onStep, offscreen = false } = {}) {
    let tx = fx - gw() / 2, ty = fy - gh();
    if (!offscreen) {
      tx = Math.max(0, Math.min(W() - gw(), tx));
      ty = Math.max(0, Math.min(H() - gh(), ty));
    }
    return new Promise((resolve, reject) => {
      if (speed > WALK_SPEED) setPose("walking", "running"); else setPose("walking");
      let last = performance.now();
      const frame = (now) => {
        if (gen !== g.gen) return reject(ABORT);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const dx = tx - g.x, dy = ty - g.y;
        const dist = Math.hypot(dx, dy);
        const step = speed * H() * dt;
        if (Math.abs(dx) > 2) g.el.classList.toggle("left", dx < 0);
        if (dist <= step) {
          g.x = tx; g.y = ty; place(); onStep && onStep();
          setPose();
          return resolve();
        }
        g.x += (dx / dist) * step;
        g.y += (dy / dist) * step;
        place();
        onStep && onStep();
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  const feet = () => [g.x + gw() / 2, g.y + gh()];
  const randomSpot = () => [rand(gw() / 2, W() - gw() / 2), rand(gh(), H())];

  function honkBubble(ms = 1200) {
    g.el.classList.add("honking");
    setTimeout(() => g.el.classList.remove("honking"), ms);
  }

  // Muddy footprints that fade away
  let lastPrint = 0, printSide = 1;
  function footprint() {
    const now = performance.now();
    if (now - lastPrint < 260) return;
    lastPrint = now;
    printSide *= -1;
    const [fx, fy] = feet();
    const p = document.createElement("div");
    p.className = "goose-print";
    p.style.left = `${fx + printSide * gw() * 0.06}px`;
    p.style.top = `${fy - gh() * 0.04 + printSide * 3}px`;
    g.layer.insertBefore(p, g.el);
    setTimeout(() => p.remove(), 25000);
  }

  // ---- Calendar tricks ----
  // The two days. A day with no heading is showing an error, so leave it alone.
  const calendarDays = () => ["widget-calendar", "calendar-tomorrow"]
    .map((id) => document.getElementById(id))
    .filter((day) => day && day.querySelector(".cal-heading"));

  const shuffled = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

  // Works through all the events before repeating any
  let ideas = [];
  function nextIdea() {
    if (!ideas.length) ideas = shuffled(GOOSE_EVENTS);
    return ideas.pop();
  }

  function gooseEvent([when, what], oneLine = false) {
    const el = document.createElement("div");
    el.className = "cal-event goose-event";
    for (const [name, text] of [["cal-when", when], ["cal-title", what]]) {
      if (oneLine && name === "cal-when") continue;
      const line = document.createElement("div");
      line.className = name;
      line.textContent = text;
      el.append(line);
    }
    return el;
  }

  // Add an event at the end of a day. False if there's no room: real events win.
  function addNote(day, el) {
    let list = day.querySelector(".cal-list");
    const madeList = !list;
    if (madeList) {   // nothing planned that day
      list = document.createElement("div");
      list.className = "cal-list";
      day.append(list);
    }
    const last = list.lastElementChild;
    list.append(el);
    // offsetTop and offsetHeight ignore the tilt
    const bottom = el.offsetTop - list.firstElementChild.offsetTop + el.offsetHeight;
    if (!(last && last.classList.contains("cal-more")) && bottom <= list.clientHeight + 1) return true;
    el.remove();
    if (madeList) list.remove();
    return false;
  }

  function removeNote(note) {
    g.notes = g.notes.filter((n) => n !== note);
    note.el.style.opacity = "0";
    setTimeout(() => note.el.remove(), 800);
  }

  // Hide the real thing while the goose has it. A stolen event gets one of the
  // goose's events in its place, the same height so nothing else moves.
  function hideOriginal(loot) {
    if (loot.wholeDay) return loot.day.classList.add("goose-taken");
    const original = [...loot.day.querySelectorAll(".cal-event:not(.goose-event), .cal-empty")]
      .find((el) => el.textContent === loot.text);
    if (!original) return;   // it finished or was cancelled in the meantime
    original.classList.add(loot.swap ? "goose-swapped" : "goose-taken");
    if (loot.swap) original.before(loot.swap);
  }

  function showOriginal(loot) {
    loot.day.classList.remove("goose-taken");
    loot.day.querySelectorAll(".goose-taken, .goose-swapped")
      .forEach((el) => el.classList.remove("goose-taken", "goose-swapped"));
    if (loot.swap) loot.swap.remove();
  }

  // The calendar redraws every minute, which wipes out the goose's work
  document.addEventListener("calendar-drawn", () => {
    if (g.loot) hideOriginal(g.loot);
    for (const note of [...g.notes]) {
      note.el.style.animation = "none";   // it was already there, so no pop
      if (!addNote(note.day, note.el)) g.notes = g.notes.filter((n) => n !== note);
    }
  });

  // Take a copy to drag around: the real one can't leave its list, and it gets
  // replaced when the calendar redraws
  function grab(day, target) {
    const wholeDay = target === day;
    const r = target.getBoundingClientRect();
    const copy = target.cloneNode(true);
    copy.removeAttribute("id");
    copy.classList.add("goose-loot");
    copy.style.left = `${r.left}px`;
    copy.style.top = `${r.top}px`;
    copy.style.width = `${r.width}px`;
    copy.style.height = `${r.height}px`;
    g.layer.insertBefore(copy, g.el);
    const swap = target.classList.contains("cal-event")
      ? gooseEvent(nextIdea(), !target.querySelector(".cal-when")) : null;
    g.loot = { day, wholeDay, copy, swap, rect: r, text: target.textContent, dropped: false };
    hideOriginal(g.loot);
    return g.loot;
  }

  function dropLoot() {
    const loot = g.loot;
    if (!loot || loot.dropped) return;
    loot.dropped = true;
    // Long enough to read what it left behind, then the real one slides home
    setTimeout(() => {
      loot.copy.style.transition = "transform 0.9s cubic-bezier(0.3, 1.3, 0.5, 1)";
      loot.copy.style.transform = "";
      setTimeout(() => { showOriginal(loot); loot.copy.remove(); g.loot = null; }, 1000);
    }, 6000);
  }

  function dropCard() {
    dropLoot();
    const card = g.carried;
    if (!card) return;
    g.carried = null;
    // Let it sit where it was dropped for a bit, then slide home
    setTimeout(() => {
      card.style.transition = "transform 0.9s cubic-bezier(0.3, 1.3, 0.5, 1)";
      card.style.transform = "";
      setTimeout(() => { card.classList.remove("goose-stolen"); card.style.transition = ""; }, 1000);
    }, 3500);
  }

  // ---- The things the goose does ----
  const actions = {
    async wander(gen) {
      await walkTo(...randomSpot(), gen);
      await wait(rand(500, 2000), gen);
    },

    async idle(gen) {
      setPose("looking");
      await wait(rand(1500, 3500), gen);
      setPose("pecking"); await wait(300, gen);   // peck at the ground
      setPose();          await wait(rand(800, 2000), gen);
    },

    async honk(gen) {
      setPose("looking");
      honkBubble();
      await wait(1400, gen);
      setPose();
    },

    async steal(gen) {
      const cards = [...document.querySelectorAll(".fc-day")];
      if (!cards.length) return actions.wander(gen);
      const card = cards[Math.floor(Math.random() * cards.length)];
      const r = card.getBoundingClientRect();
      // Walk up to the card's bottom edge
      await walkTo(r.left + r.width / 2, r.bottom + gh() * 0.1, gen);
      setPose("pecking"); await wait(350, gen);
      // Grab it and drag it somewhere else
      g.carried = card;
      card.classList.add("goose-stolen");
      const [sx, sy] = feet();
      const [dx, dy] = [rand(gw(), W() - gw()), rand(H() * 0.35, H())];
      await walkTo(dx, dy, gen, {
        onStep: () => {
          const [fx, fy] = feet();
          card.style.transform = `translate(${fx - sx}px, ${fy - sy}px) rotate(${(fx - sx) * 0.02}deg)`;
        },
      });
      dropCard();
      honkBubble();
      await wait(1500, gen);
    },

    // Drag an event, or sometimes the whole day, off the calendar
    async heist(gen) {
      const days = calendarDays();
      if (!days.length || g.loot) return actions.wander(gen);
      const day = days[Math.floor(Math.random() * days.length)];
      const choose = () => {
        const items = [...day.querySelectorAll(".cal-event:not(.goose-event), .cal-empty")];
        return items[Math.floor(Math.random() * items.length)] || day;
      };
      let target = Math.random() < 0.25 ? day : choose();
      const spot = target.getBoundingClientRect();
      await walkTo(spot.left + spot.width / 2, spot.bottom + gh() * 0.1, gen);
      setPose("pecking"); await wait(350, gen);
      if (!target.isConnected) target = choose();   // redrawn on the way over
      const { copy, rect } = grab(day, target);
      const [sx, sy] = feet();
      await walkTo(rand(gw(), W() - gw()), rand(H() * 0.45, H()), gen, {
        onStep: () => {
          const [fx, fy] = feet();
          // Keep all of it on the screen
          const dx = Math.max(-rect.left, Math.min(W() - rect.right, fx - sx));
          const dy = Math.max(-rect.top, Math.min(H() - rect.bottom, fy - sy));
          const tilt = Math.max(-6, Math.min(6, dx * 0.02));
          copy.style.transform = `translate(${dx}px, ${dy}px) rotate(${tilt}deg)`;
        },
      });
      dropCard();
      honkBubble();
      await wait(1500, gen);
    },

    // Add one of its own events to the calendar
    async scribble(gen) {
      const idea = nextIdea();
      // Find a day with room, up to two each
      const day = !g.loot && shuffled(calendarDays()).find((d) => {
        if (g.notes.filter((n) => n.day === d).length >= 2) return false;
        const trial = gooseEvent(idea);
        const fits = addNote(d, trial);
        trial.remove();
        return fits;
      });
      if (!day) return actions.heist(gen);
      const r = day.getBoundingClientRect();
      const items = day.querySelectorAll(".cal-event, .cal-empty");
      const last = items.length ? items[items.length - 1].getBoundingClientRect().bottom : r.top;
      // Stand beside the free space, so the new event isn't hidden behind it
      await walkTo(r.left + r.width * 0.75, last + gh() * 1.1, gen);
      for (let i = 0; i < 3; i++) {
        setPose("pecking"); await wait(220, gen);
        setPose(); await wait(220, gen);
      }
      const note = { day, el: gooseEvent(idea) };
      if (addNote(day, note.el)) {
        g.notes.push(note);
        setTimeout(() => removeNote(note), GOOSE_EVENT_MINUTES * MIN);
      }
      // Step back to admire it
      await walkTo(feet()[0], r.bottom + gh() * 1.1, gen);
      setPose("looking");
      honkBubble();
      await wait(1500, gen);
    },

    async peck(gen) {
      const clock = document.querySelector(".clock-time");
      if (!clock) return actions.wander(gen);
      const r = clock.getBoundingClientRect();
      await walkTo(rand(r.left + r.width * 0.2, r.right - r.width * 0.2), r.bottom + gh() * 0.15, gen);
      for (let i = 0; i < 3; i++) {
        setPose("pecking");
        clock.classList.remove("goose-wobble"); void clock.offsetWidth;
        clock.classList.add("goose-wobble");
        await wait(250, gen);
        setPose(); await wait(350, gen);
      }
      honkBubble();
      await wait(1200, gen);
    },

    async mud(gen) {
      const [x, y] = randomSpot();
      await walkTo(x, y, gen, { onStep: footprint });
      await walkTo(...randomSpot(), gen, { onStep: footprint });
      await wait(rand(500, 1500), gen);
    },

    async nap(gen) {
      setPose("napping");
      await wait(rand(15000, 30000), gen);
      setPose();
    },
  };

  // Tap the goose: it honks and runs away
  async function flee() {
    const gen = ++g.gen;   // cancels whatever it was doing
    dropCard();
    setPose();
    honkBubble(900);
    const [fx] = feet();
    const toLeft = fx > W() / 2;
    try {
      await walkTo(toLeft ? rand(0, W() * 0.25) : rand(W() * 0.75, W()), rand(gh(), H()), gen, { speed: RUN_SPEED });
    } catch (e) { if (e !== ABORT) throw e; }
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  // Keep trying a walk until it finishes; a tap (flee) interrupts it, then
  // we pick it back up from wherever the goose ran to
  async function untilDone(fn) {
    for (;;) {
      try { return await fn(g.gen); }
      catch (e) { if (e !== ABORT) throw e; await pause(1500); }
    }
  }

  // Where its feet go in each corner. The top one is a little lower so the
  // z's and the HONK bubble stay on screen.
  function cornerSpot(corner) {
    return [
      corner.endsWith("left") ? gw() / 2 : W() - gw() / 2,
      corner.startsWith("top") ? gh() + H() * 0.08 : H(),
    ];
  }

  // Lie down and sleep in a corner, facing into the screen
  function settle(corner) {
    g.corner = corner;
    const [fx, fy] = cornerSpot(corner);
    g.x = fx - gw() / 2;
    g.y = fy - gh();
    place();
    g.el.classList.toggle("left", corner.endsWith("right"));
    setPose("napping");
  }

  const randomCorner = () => SLEEP_CORNERS[Math.floor(Math.random() * SLEEP_CORNERS.length)];

  // Drop anything it's carrying, waddle to a corner and go to sleep
  async function goToBed() {
    dropCard();
    const corner = randomCorner();
    await untilDone((gen) => walkTo(...cornerSpot(corner), gen));
    settle(corner);
  }

  // Stay asleep for a while, and for as long as the screen is asleep
  async function sleepFor(ms) {
    const until = Date.now() + ms;
    while (Date.now() < until || asleep()) {
      dressForTheDay();   // in case the day changes while it sleeps
      const left = until - Date.now();
      await pause(left > 0 ? Math.min(left, 30000) : 30000);
    }
  }

  async function wakeUp() {
    g.corner = null;
    setPose("looking");
    await pause(1200);
  }

  // Tapped while asleep: a grumpy honk, then straight back to sleep
  let grumbling = false;
  async function grumble() {
    if (grumbling) return;
    grumbling = true;
    setPose("looking");
    honkBubble();
    await pause(2000);
    if (g.corner) setPose("napping");   // unless it has just got up anyway
    grumbling = false;
  }

  // ---- July 18: the present ----
  const GIFT_SVG = `
    <div class="gift-inner">
      <svg viewBox="0 0 100 100" class="gift-body">
        <rect x="10" y="42" width="80" height="56" rx="3" fill="#e63974" />
        <rect x="44" y="42" width="12" height="56" fill="#ffd166" />
        <rect x="10" y="42" width="80" height="6" fill="#000" opacity="0.15" />
      </svg>
      <svg viewBox="0 0 100 100" class="gift-lid">
        <rect x="4" y="28" width="92" height="16" rx="3" fill="#f04f86" />
        <rect x="44" y="28" width="12" height="16" fill="#ffd166" />
        <ellipse cx="38" cy="20" rx="13" ry="8" fill="#ffd166" transform="rotate(-25 38 20)" />
        <ellipse cx="62" cy="20" rx="13" ry="8" fill="#ffd166" transform="rotate(25 62 20)" />
        <circle cx="50" cy="25" r="6" fill="#f2b632" />
      </svg>
    </div>`;

  const isPresentDay = (d) => d.getMonth() === 6 && d.getDate() === 18;

  // When the goose's day ends: when the screen goes to sleep (SCREEN_SLEEP in
  // config.py), or midnight if it sleeps later than that or not at all
  function endOfDay(now) {
    const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
    const sleepTimes = Display.config.screenSleep;
    if (!sleepTimes) return midnight;
    const [h, m] = sleepTimes[0].split(":").map(Number);
    const sleepAt = new Date(now); sleepAt.setHours(h, m, 0, 0);
    return sleepAt > now && sleepAt < midnight ? sleepAt : midnight;
  }

  // On July 18, which surprise (if any) this visit is: "first", "midday", "last".
  // sleepAfter is how long the goose will sleep after this visit.
  const surprises = { day: null, visits: 0, done: new Set() };
  function surpriseFor(now, sleepAfter) {
    const day = now.toDateString();
    if (surprises.day !== day) { surprises.day = day; surprises.visits = 0; surprises.done.clear(); }
    const visitNumber = surprises.visits++;
    if (!isPresentDay(now)) return null;
    const isLast = now.getTime() + timing.visit + sleepAfter >= endOfDay(now).getTime();
    let slot = null;
    if (visitNumber === 0) slot = "first";
    else if (isLast) slot = "last";
    else if (now.getHours() >= 12) slot = "midday";
    if (!slot || surprises.done.has(slot)) return null;
    surprises.done.add(slot);
    return slot;
  }

  // Smoothly run fn(t) for t from 0 to 1 over ms
  function tween(ms, fn) {
    return new Promise((resolve) => {
      const start = performance.now();
      const frame = (now) => {
        const t = Math.min(1, (now - start) / ms);
        fn(t);
        if (t < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  function confetti(cx, cy) {
    const colours = ["#ffd166", "#e63974", "#6cb4ff", "#7bd389", "#ffffff"];
    for (let i = 0; i < 22; i++) {
      const c = document.createElement("div");
      c.className = "confetti";
      c.style.left = `${cx}px`;
      c.style.top = `${cy}px`;
      c.style.background = colours[i % colours.length];
      c.style.setProperty("--dx", `${rand(-18, 18)}vmin`);
      c.style.setProperty("--dy", `${rand(-24, -6)}vmin`);
      c.style.setProperty("--rot", `${rand(-400, 400)}deg`);
      g.layer.appendChild(c);
      setTimeout(() => c.remove(), 1800);
    }
  }

  async function presentSurprise() {
    g.scripted = true;   // taps are ignored during the surprise
    dressForTheDay();

    // 0. Walk off the nearest side to fetch the present
    const fromLeft = feet()[0] < W() / 2;   // it comes back the same way
    await walkTo(fromLeft ? -gw() / 2 - 10 : W() + gw() / 2 + 10, feet()[1], g.gen, { offscreen: true });
    await pause(2500);

    const gift = document.createElement("div");
    gift.className = "gift";
    gift.innerHTML = GIFT_SVG;
    g.layer.insertBefore(gift, g.el);
    const gs = () => gift.offsetWidth;
    let bx = 0, by = 0;   // gift's top-left, in px
    const placeGift = () => { gift.style.transform = `translate(${bx.toFixed(1)}px, ${by.toFixed(1)}px)`; };

    // 1. Drag it in: the gift trails behind the goose
    g.el.classList.toggle("left", !fromLeft);
    const groundY = H() * rand(0.82, 0.92);
    g.x = fromLeft ? -gw() : W();
    g.y = groundY - gh();
    place();
    const trail = () => {
      bx = fromLeft ? g.x - gs() * 0.8 : g.x + gw() - gs() * 0.2;
      by = g.y + gh() - gs();
      placeGift();
    };
    trail();
    const dropX = rand(W() * 0.35, W() * 0.65);
    await walkTo(fromLeft ? dropX + gs() * 0.9 : dropX - gs() * 0.9, groundY, g.gen,
      { offscreen: true, onStep: trail });

    // 2. Drop it, admire it, walk off
    setPose("pecking"); await pause(400);
    setPose("looking"); await pause(900);
    setPose();
    const toRight = fromLeft;   // keep going the way it was walking
    await walkTo(toRight ? W() + gw() / 2 + 10 : -gw() / 2 - 10, groundY, g.gen, { offscreen: true });
    g.el.style.display = "none";

    // 3. Wait, then the box starts to shake
    await pause(fast ? 5000 : 15000);
    gift.classList.add("shaking");
    await pause(1600);
    gift.classList.add("hard");
    await pause(900);
    gift.classList.remove("shaking", "hard");

    // 4. Pop! Lid flies off, confetti, goose springs up out of the box
    gift.classList.add("popped");
    confetti(bx + gs() / 2, by + gs() * 0.4);
    g.el.style.zIndex = "1";            // behind the box front while it rises
    g.el.style.display = "";
    g.el.classList.toggle("left", Math.random() < 0.5);
    setPose();
    const startFeet = by + gs() * 0.95, endFeet = by + gs() * 0.72;
    g.x = bx + gs() / 2 - gw() / 2;
    await tween(450, (t) => {
      const e = 1 - Math.pow(1 - t, 3);
      g.el.style.scale = (0.3 + 0.7 * e).toFixed(3);
      g.y = startFeet + (endFeet - startFeet) * e - gh();
      place();
    });
    honkBubble(1800);
    await pause(1900);

    // 5. Hop out onto the ground beside the box
    g.el.style.zIndex = "";
    const side = g.el.classList.contains("left") ? -1 : 1;
    const x0 = g.x, y0 = g.y;
    const x1 = Math.max(0, Math.min(W() - gw(), bx + gs() / 2 - gw() / 2 + side * gs() * 1.1));
    const y1 = by + gs() - gh();
    await tween(600, (t) => {
      g.x = x0 + (x1 - x0) * t;
      g.y = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * gh() * 0.5;
      place();
    });
    g.el.style.scale = "";

    // 6. The empty box fades away
    setTimeout(() => { gift.style.opacity = "0"; }, 4000);
    setTimeout(() => gift.remove(), 5200);
    g.scripted = false;
  }

  async function visit(stayForMs, { surprise = false } = {}) {
    await wakeUp();
    if (surprise) await presentSurprise();
    const until = Date.now() + stayForMs;
    while (Date.now() < until) {
      if (asleep()) { await pause(5000); continue; }
      const gen = g.gen;
      dressForTheDay();   // in case a visit runs past midnight
      const name = forced && actions[forced] ? forced : pick(ACTIONS);
      try {
        await actions[name](gen);
      } catch (e) {
        if (e !== ABORT) { console.error("goose", e); await pause(2000); }
        // ABORT means it was tapped: flee() is running; give it time
        await pause(1500);
      }
    }
    await goToBed();
  }

  async function life() {
    // A trick on repeat (?goose=steal): keep going for good
    if (forced && actions[forced]) return visit(Infinity);

    await sleepFor(timing.first);
    for (;;) {
      const nextSleep = timing.sleep();   // decided now, so we know if this is the last visit
      const surprise = params.get("present") === "1" || !!surpriseFor(new Date(), nextSleep);
      await visit(timing.visit, { surprise });
      await sleepFor(nextSleep);
    }
  }

  Display.register("goose", {
    refreshSeconds: 3600,

    render(el) {
      if (g.el) return; // already alive
      const style = document.createElement("style");
      style.textContent = CSS;
      document.head.appendChild(style);

      g.layer = el;
      g.el = document.createElement("div");
      g.el.className = "goose";
      g.el.innerHTML = `<div class="goose-flip">${GOOSE_SVG}</div>${EXTRAS}`;
      el.appendChild(g.el);
      g.el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (g.scripted) return;
        if (g.corner) grumble(); else flee();
      });
      window.addEventListener("resize", () => { if (g.corner) settle(g.corner); });

      dressForTheDay();
      settle(randomCorner());   // starts out asleep
      life();
    },
  });
})();

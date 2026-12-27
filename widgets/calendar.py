"""Calendar widget: events for the next few days from Google Calendar.

Reads each calendar's "Secret address in iCal format" (Google Calendar on a
computer > Settings > your calendar > Integrate calendar).

Anyone with that address can read the calendar, so it is NOT kept in this
folder, which is pushed to GitHub. It goes in a file in the home folder of
whichever computer runs the display:

    ~/.pi-display-calendar      one address per line, # for comments
"""
import datetime as dt
import urllib.request
from pathlib import Path

CACHE_SECONDS = 300  # 5 minutes

ADDRESS_FILE = Path.home() / ".pi-display-calendar"

# More than today and tomorrow, so the screen can roll over at midnight and
# stay right for a while if the Wi-Fi is down
DAYS = 7


def read_addresses():
    try:
        lines = ADDRESS_FILE.read_text(encoding="utf-8").splitlines()
    except FileNotFoundError:
        return []
    lines = [line.strip() for line in lines]
    return [line for line in lines if line and not line.startswith("#")]


def download(address, number):
    """Fetch one calendar. Errors never include the address: they get logged."""
    if address.startswith("webcal://"):
        address = "https://" + address[len("webcal://"):]
    if not address.startswith("https://") or len(address.split()) != 1:
        raise RuntimeError(f"Line {number} of {ADDRESS_FILE} isn't an https:// address")
    try:
        with urllib.request.urlopen(address, timeout=20) as resp:
            return resp.read()
    except Exception as e:
        reason = getattr(e, "code", None) or type(e).__name__
        raise RuntimeError(f"Calendar {number} couldn't be downloaded ({reason})") from None


def declined(event, owner):
    """True if the calendar's owner said no to this invitation."""
    attendees = event.get("ATTENDEE", [])
    if not isinstance(attendees, list):
        attendees = [attendees]
    return any(
        str(a).lower() == f"mailto:{owner}"
        and str(a.params.get("PARTSTAT", "")).upper() == "DECLINED"
        for a in attendees
    )


def local(value):
    """A calendar time as a time on this computer's clock."""
    return value.astimezone()  # times without a zone are already local


def events_by_day(ics, first_day, days=DAYS):
    """{"2026-12-27": [event, ...], ...} for one calendar's iCal text."""
    # Imported here so that if they fail to install, only this widget breaks
    import icalendar
    import recurring_ical_events

    cal = icalendar.Calendar.from_ical(ics)
    # Google names a main calendar after its owner's email address
    owner = str(cal.get("X-WR-CALNAME", "")).strip().lower()

    dates = [first_day + dt.timedelta(days=i) for i in range(days)]
    result = {d.isoformat(): [] for d in dates}

    # A day extra on each side, then sort into local days below
    found = recurring_ical_events.of(cal).between(
        first_day - dt.timedelta(days=1), first_day + dt.timedelta(days=days + 1)
    )
    for event in found:
        if str(event.get("STATUS", "")).upper() == "CANCELLED" or declined(event, owner):
            continue
        title = str(event.get("SUMMARY", "")).strip() or "Busy"
        start, end = event.start, event.end

        if not isinstance(start, dt.datetime):  # all-day; the end date isn't included
            last = max(start, end - dt.timedelta(days=1))
            for d in dates:
                if start <= d <= last:
                    result[d.isoformat()].append(
                        {"title": title, "allDay": True, "start": None, "end": None}
                    )
            continue

        start, end = local(start), local(end)
        # Ending at midnight doesn't count as being on the next day
        last = max(start, end - dt.timedelta(microseconds=1)).date()
        for d in dates:
            if start.date() <= d <= last:
                result[d.isoformat()].append({
                    "title": title,
                    "allDay": False,
                    "start": start.isoformat(),
                    "end": end.isoformat(),
                })
    return result


def get_data(config):
    addresses = read_addresses()
    if not addresses:
        return {"setup": True, "days": {}}

    today = dt.date.today()
    days = {}
    for number, address in enumerate(addresses, 1):
        for day, events in events_by_day(download(address, number), today).items():
            days.setdefault(day, []).extend(events)

    for day, events in days.items():
        # The same event can be on two calendars (e.g. yours and a shared one)
        unique = {(e["title"], e["start"], e["end"]): e for e in events}
        days[day] = sorted(
            unique.values(),
            key=lambda e: (
                not e["allDay"],
                dt.datetime.fromisoformat(e["start"]).timestamp() if e["start"] else 0,
                e["title"],
            ),
        )
    return {"setup": False, "days": days}

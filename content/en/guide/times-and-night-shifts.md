---
summary: Enter a shift's times from 00:00 to 23:59, and set up a shift that goes past midnight or starts after midnight.
---

# Times and night shifts

<!-- video: SHIFT_NIGHT_DST -->

The clock goes from `00:00` to `23:59`: you never enter `24:00`, `25:00` or `26:00`, as the clock starts again from zero after midnight.

- **A shift that goes past midnight**: enter an end time earlier than the start, for example `22:00` to `02:00`. It's shown as “22:00–02:00 +1” on the public schedule, and “22:00–02:00 (next day)” in the List view of the shifts.
- **A shift that starts after midnight**: it belongs to the next day. Create it on the next day's date, at `00:00`, `01:00` and so on.
- A shift that ends exactly at midnight is written with `00:00` as its end (`22:00` to `00:00`).
- Changing the start time of a night shift keeps its end on the next day: `22:00` to `02:00` moved to `23:00` still ends at `02:00`. The end only changes if it would fall at the time of the new start, or if a daytime shift would go past midnight only because its start has moved past its end: it then becomes one hour after the start.
- Times that don't exist (`26:00`, `-2:30`, `12:75`) are refused with a message. On the organisers' schedule, you can't drag a bar out of the day, except for the end of a shift that already goes past midnight: you can drag it up to the next morning.

In a series of shifts, an end earlier than the start also goes past midnight, and the shifts that start after midnight are dated the next day (see [Create a series of shifts](create-a-series-of-shifts.md)).

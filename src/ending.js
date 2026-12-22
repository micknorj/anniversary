export const relationship = Object.freeze({ startDate: '2025-12-24', timeZone: 'Asia/Bangkok' });
const dateFormat = new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn', {
  timeZone: relationship.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
});
const dayMs = 86_400_000;

export function openingDate(now = new Date()) {
  const parts = Object.fromEntries(dateFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

function calendarDay(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new RangeError('Expected a date in YYYY-MM-DD format');
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== isoDate) {
    throw new RangeError('Invalid calendar date');
  }
  return date.getTime() / dayMs;
}

export function relationshipDays(date) {
  return Math.max(0, calendarDay(date) - calendarDay(relationship.startDate));
}

export function dayLabel(days) {
  return `${days} ${days === 1 ? 'Day' : 'Days'} Together`;
}

const transition = (time, start, duration) => Math.min(1, Math.max(0, (time - start) / duration));
const fade = (value) => value * value * (3 - 2 * value);
const endingDuration = 18_000;
export const ceilingTravel = 3_000;

export function endingFrame(time, days) {
  if (time < 5000) return { primary: '', secondary: '', primaryOpacity: 0, secondaryOpacity: 0 };
  if (time < 15000) {
    const count = transition(time, 5000, 3000);
    const remaining = 1 - fade(transition(time, 12000, 3000));
    const countedDays = Math.floor(days * (1 - (1 - count) ** 3));
    return {
      primary: dayLabel(countedDays),
      secondary: time >= 8000 ? 'And counting...' : '',
      primaryOpacity: fade(transition(time, 5000, 840)) * remaining,
      secondaryOpacity: fade(transition(time, 8000, 1400)) * remaining
    };
  }
  return {
    primary: 'Chapter 02',
    secondary: time >= 16500 ? 'To Be Continued...' : '',
    primaryOpacity: fade(transition(time, 15000, 1500)),
    secondaryOpacity: fade(transition(time, 16500, 1500))
  };
}

export async function runEnding({ scene, clock, layer, announcement, days }) {
  const [primary, secondary] = layer.children;
  function setLine(element, text, opacity) {
    if (element.textContent !== text) element.textContent = text;
    element.style.opacity = opacity;
  }
  let counterFirst;
  let counterFrames = 0;
  layer.hidden = false;
  await Promise.all([
    scene.lookAtCeiling(ceilingTravel),
    clock.tween(endingDuration, (progress) => {
      const elapsed = progress * endingDuration;
      const frame = endingFrame(elapsed, days);
      if (import.meta.env?.DEV && elapsed >= 5000 && elapsed < 8000) {
        counterFirst ??= elapsed;
        counterFrames++;
      } else if (import.meta.env?.DEV && counterFrames && elapsed >= 8000) {
        console.debug('Memory Desk ending counter', JSON.stringify({
          framesPerSecond: (counterFrames * 1000 / (elapsed - counterFirst)).toFixed(1)
        }));
        counterFrames = 0;
      }
      setLine(primary, frame.primary, frame.primaryOpacity);
      setLine(secondary, frame.secondary, frame.secondaryOpacity);
      if (elapsed >= 8000 && elapsed < 12000 && !announcement.textContent) {
        announcement.textContent = `${dayLabel(days)}. And counting...`;
      }
    })
  ]);
  announcement.textContent = 'Chapter 02. To Be Continued...';
}

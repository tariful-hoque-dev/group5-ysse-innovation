import { iconHtml as svg } from './icons'
/** Markers use a shape for each kind, so colour is never the only sign. */
export const incidentPin = (icon: string, score: string, tone: string, selected: boolean, hollow: boolean) =>
  `<div style="position:absolute;transform:translate(-50%,-100%) ${selected ? 'scale(1.25)' : ''};transform-origin:50% 100%;display:flex;align-items:center;gap:3px;padding:3px 7px 3px 5px;border:2px solid ${tone};background:${hollow ? '#fff' : tone};color:${hollow ? tone : '#fff'};border-radius:9px;box-shadow:0 1px 4px #18243340;font-weight:700;font-size:14px;line-height:1;white-space:nowrap;margin-top:-7px">${svg(icon, 16)}<span>${score}</span><i style="position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:${tone};border-bottom:0"></i></div>`
export const roundPin = (icon: string, tone: string, busy = false) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:${busy ? tone : '#fff'};color:${busy ? '#fff' : tone};border:2px solid ${tone};box-shadow:0 1px 4px #18243340">${svg(icon, 18)}</div>`
export const squarePin = (icon: string, tone: string) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);width:30px;height:30px;display:grid;place-items:center;background:#fff;color:${tone};border:2px solid ${tone};border-radius:8px;box-shadow:0 1px 4px #18243340">${svg(icon, 17)}</div>`
/** Filled marker for the public map: one shape, one colour for each kind of place. */
export const placePin = (icon: string, tone: string, selected = false) =>
  `<div style="position:absolute;transform:translate(-50%,-50%) ${selected ? 'scale(1.2)' : ''};width:28px;height:28px;display:grid;place-items:center;background:${tone};color:#fff;border:1.5px solid #fff;border-radius:8px;box-shadow:0 1px 5px #18243359">${svg(icon, 16)}</div>`
/** A place on the map of the whole country. Small, because there many stand close together. */
export const dotPin = (icon: string, tone: string, round: boolean, on: boolean) =>
  `<div style="position:absolute;transform:translate(-50%,-50%) ${on ? 'scale(1.35)' : ''};width:24px;height:24px;display:grid;place-items:center;background:${round && !on ? '#fff' : tone};color:${round && !on ? tone : '#fff'};border:2px solid ${round ? tone : '#fff'};border-radius:${round ? '50%' : '6px'};box-shadow:0 1px 4px #18243340">${svg(icon, 13)}</div>`
/** Several cases close together. The number is how many, red when one of them is critical. */
export const groupPin = (count: string, tone: string) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);min-width:42px;height:42px;padding:0 8px;border-radius:21px;display:grid;place-items:center;background:${tone};color:#fff;border:3px solid #fff;box-shadow:0 0 0 2px ${tone},0 1px 5px #18243359;font-weight:700;font-size:17px;line-height:1">${count}</div>`
/** How many SOS a union has. It stands in the middle of the union and says nothing about a home. */
export const areaPin = (count: string, selected = false) =>
  `<div style="position:absolute;transform:translate(-50%,-135%) ${selected ? 'scale(1.2)' : ''};min-width:30px;height:30px;padding:0 8px;border-radius:15px;display:grid;place-items:center;background:#d93636;color:#fff;border:2px solid #fff;box-shadow:0 0 0 1.5px #d93636,0 1px 5px #18243359;font-weight:700;font-size:15px;line-height:1">${count}</div>`
export const mePin = () => '<div style="position:absolute;transform:translate(-50%,-50%);width:20px;height:20px;border-radius:50%;background:#1f6fd1;border:3px solid #fff;box-shadow:0 0 0 1px #1f6fd1,0 1px 5px #18243359"></div>'
/** The point that a person sets by hand. Its foot stands on the place, and it is large enough for a thumb. */
export const pickPin = (moving: boolean) =>
  `<div style="position:absolute;transform:translate(-50%,-100%);width:48px;height:52px;display:grid;place-items:end center;cursor:${moving ? 'grab' : 'default'}"><span style="width:38px;height:38px;border-radius:50% 50% 50% 0;transform:translateY(-8px) rotate(-45deg);display:grid;place-items:center;background:${moving ? '#014c2b' : '#1f6fd1'};border:3px solid #fff;box-shadow:0 1px 6px #18243366"><i style="width:11px;height:11px;border-radius:50%;background:#fff"></i></span></div>`
/** How many open SOS. Hollow when nobody has confirmed any of them. */
export const sosPin = (count: string, hollow: boolean) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);min-width:30px;height:30px;padding:0 8px;border-radius:15px;display:grid;place-items:center;background:${hollow ? '#fff' : '#d93636'};color:${hollow ? '#b3261e' : '#fff'};border:2px solid ${hollow ? '#d93636' : '#fff'};box-shadow:0 0 0 1.5px ${hollow ? '#fff' : '#d93636'},0 1px 5px #18243359;font-weight:700;font-size:15px;line-height:1">${count}</div>`
/** The name of a district or division, centred on its point. */
export const nameTag = (name: string, kind: 'district' | 'division' | 'chosen') => `<div class="map-name map-name-${kind}">${name}</div>`

import { iconHtml as svg } from './icons'
/** Markers use a shape for each kind, so colour is never the only sign. */
export const incidentPin = (icon: string, score: string, tone: string, selected: boolean, hollow: boolean) =>
  `<div style="position:absolute;transform:translate(-50%,-100%) ${selected ? 'scale(1.25)' : ''};transform-origin:50% 100%;display:flex;align-items:center;gap:3px;padding:3px 7px 3px 5px;border:2px solid ${tone};background:${hollow ? '#fff' : tone};color:${hollow ? tone : '#fff'};border-radius:5px;font-weight:700;font-size:14px;line-height:1;white-space:nowrap;margin-top:-7px">${svg(icon, 16)}<span>${score}</span><i style="position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:${tone};border-bottom:0"></i></div>`
export const roundPin = (icon: string, tone: string, busy = false) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:${busy ? tone : '#fff'};color:${busy ? '#fff' : tone};border:3px solid ${tone}">${svg(icon, 18)}</div>`
export const squarePin = (icon: string, tone: string) =>
  `<div style="position:absolute;transform:translate(-50%,-50%);width:28px;height:28px;display:grid;place-items:center;background:#fff;color:${tone};border:2px solid ${tone};border-radius:3px">${svg(icon, 17)}</div>`

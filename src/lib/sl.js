import { useSyncExternalStore } from 'react'

export const SL_OPTIONS = [30, 60, 120, 180, 240, 300, 360, 420, 480]  // segundos
export const SL_DEFAULT = 300  // 5 minutos

const KEY = 'connect_sl_secs'
function read() { const v=parseInt(localStorage.getItem(KEY)||'',10); return SL_OPTIONS.includes(v)?v:SL_DEFAULT }
let cur=read(); const subs=new Set(); const emit=()=>subs.forEach(f=>f())
export function getSL() { return cur }
export function setSL(s) { if(!SL_OPTIONS.includes(s))return; cur=s; localStorage.setItem(KEY,String(s)); emit() }
export function useSL() { return useSyncExternalStore(cb=>{subs.add(cb);return()=>subs.delete(cb)},getSL,()=>SL_DEFAULT) }

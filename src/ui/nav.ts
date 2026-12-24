import type { Role } from '@/core/actions'

export type Item = { href: string; icon: string; bn: string; en: string; /** For the bar at the bottom of a phone, where there is little room. */ short?: [string, string] }
const I = (href: string, icon: string, bn: string, en: string, short?: [string, string]): Item => ({ href, icon, bn, en, short })
const PROFILE = I('/profile', 'user', 'প্রোফাইল', 'Profile'), SETTINGS = I('/settings', 'gear', 'সেটিংস', 'Settings')

/** One menu for each kind of person. The pages themselves and the server check the rights again: hiding a link protects nothing. */
export const USER: Item[] = [
  I('/', 'home', 'হোম', 'Home'), I('/sos', 'alert', 'SOS পাঠান', 'Send an SOS', ['SOS', 'SOS']), I('/map', 'map', 'জরুরি ম্যাপ', 'Emergency map', ['ম্যাপ', 'Map']), I('/volunteers', 'people', 'কাছের স্বেচ্ছাসেবী', 'Nearby volunteers'), I('/floods', 'drop', 'বন্যার খবর', 'Flood alerts', ['বন্যা', 'Floods']),
  I('/info', 'info', 'জরুরি তথ্য', 'Emergency information'), I('/numbers', 'phone', 'জরুরি নম্বর', 'Emergency numbers'), I('/navigate', 'compass', 'নিরাপদ জায়গার পথ', 'Way to safety'), I('/my', 'list', 'আমার SOS', 'My SOS requests'), I('/family', 'family', 'পরিবার', 'Family'), PROFILE, SETTINGS,
]
export const VOLUNTEER: Item[] = [
  I('/team', 'home', 'হোম', 'Home'), I('/team?tab=open', 'alert', 'আসা SOS', 'Incoming SOS', ['SOS', 'SOS']), I('/team?tab=near', 'pin', 'কাছের জরুরি ঘটনা', 'Nearby emergencies'), I('/map', 'map', 'জরুরি ম্যাপ', 'Emergency map', ['ম্যাপ', 'Map']), I('/team?tab=task', 'boat', 'আমার উদ্ধার কাজ', 'Assigned rescues', ['কাজ', 'Tasks']),
  I('/navigate', 'compass', 'পথ দেখুন', 'Navigation'), I('/floods', 'drop', 'বন্যার খবর', 'Flood alerts'), I('/team?tab=duty', 'clock', 'কাজে আছি কি না', 'Availability'), I('/numbers', 'phone', 'জরুরি নম্বর', 'Emergency numbers'), PROFILE, SETTINGS,
]
export const CONTROL: Item[] = [
  I('/control', 'home', 'ড্যাশবোর্ড', 'Dashboard', ['হোম', 'Home']), I('/control?tab=map', 'map', 'জরুরি ম্যাপ', 'Emergency map', ['ম্যাপ', 'Map']), I('/control?tab=sos', 'alert', 'সব SOS', 'All SOS requests', ['SOS', 'SOS']), I('/control?tab=users', 'user', 'ব্যবহারকারী', 'Users'), I('/control?tab=volunteers', 'people', 'স্বেচ্ছাসেবী', 'Volunteers'),
  I('/control?tab=incidents', 'list', 'ঘটনা পরিচালনা', 'Incident management', ['ঘটনা', 'Cases']), I('/control?tab=flood', 'drop', 'বন্যা পর্যবেক্ষণ', 'Flood monitoring'), I('/control?tab=services', 'hospital', 'জরুরি সেবা', 'Emergency services'), I('/control?tab=assets', 'boat', 'দল ও সম্পদ', 'Resource management'), PROFILE, SETTINGS,
]
/** A field helper writes down reports and registers homes. */
export const HELPER: Item[] = [
  I('/control', 'sms', 'রিপোর্ট লিখুন', 'Write a report', ['রিপোর্ট', 'Report']), I('/register', 'family', 'পরিবার নিবন্ধন', 'Register a home', ['নিবন্ধন', 'Register']), I('/map', 'map', 'জরুরি ম্যাপ', 'Emergency map', ['ম্যাপ', 'Map']), I('/floods', 'drop', 'বন্যার খবর', 'Flood alerts', ['বন্যা', 'Floods']), I('/numbers', 'phone', 'জরুরি নম্বর', 'Emergency numbers'), PROFILE, SETTINGS,
]
const ADMIN_ONLY = ['/control?tab=users', '/control?tab=volunteers']
/** The bar at the bottom of a phone: five places for a thumb. */
const BAR = { user: ['/', '/map', '/sos', '/floods', '/profile'], volunteer: ['/team', '/team?tab=open', '/map', '/team?tab=task', '/profile'], control: ['/control', '/control?tab=map', '/control?tab=sos', '/control?tab=incidents', '/profile'], helper: ['/control', '/register', '/map', '/floods', '/profile'] }
export const kindOf = (role?: Role | null): keyof typeof BAR => (role === 'responder' ? 'volunteer' : role === 'volunteer' ? 'helper' : role && role !== 'citizen' ? 'control' : 'user')
export const menuOf = (role?: Role | null) => { const k = kindOf(role), all = { user: USER, volunteer: VOLUNTEER, helper: HELPER, control: role === 'admin' ? CONTROL : CONTROL.filter((x) => !ADMIN_ONLY.includes(x.href)) }[k]; return { kind: k, all, bar: BAR[k].map((h) => all.find((x) => x.href === h)!) } }
/** Pages without their own place in the menu light up the one they belong to. */
export const PARENT: Record<string, string> = { '/alerts': '/', '/carry': '/sos', '/register': '/family', '/check': '/family', ...Object.fromEntries(['inbox', 'silence', 'risk', 'overview', 'log'].map((x) => [`/control?tab=${x}`, '/control?tab=incidents'])), ...Object.fromEntries(['alerts', 'country'].map((x) => [`/control?tab=${x}`, '/control?tab=flood'])), '/team?tab=past': '/team?tab=task' }
export const MORE: Item[] = [I('/drill', 'play', 'মহড়া', 'Drill'), I('/results', 'chart', 'পরীক্ষার ফল', 'Test results'), I('/about', 'shield', 'সীমাবদ্ধতা ও উৎস', 'Limits and sources')]

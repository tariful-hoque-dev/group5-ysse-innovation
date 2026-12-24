/**
 * Places in Bangladesh that are known to flood. This is history and general risk, not what is happening now.
 * A district that is not in this list is not safe: we only have no fact with a source for it.
 */
/** `d` is the number of the district in the official boundary data. */
export type FloodPlace = { d: string; kind: 'flash' | 'river'; riversBn: string; riversEn: string; factBn: string; factEn: string; source: string; url: string }
const EAST = { source: 'ACAPS, 4 Sep 2024', url: 'https://reliefweb.int/report/bangladesh/acaps-briefing-note-bangladesh-flooding-04-september-2024' }
const HILLS = { source: 'UN Women, Oct 2023', url: 'https://asiapacific.unwomen.org/en/digital-library/publications/2023/10/rapid-gender-analysis-of-the-chattogram-division-flash-flood-and-monsoon-rain-2023' }
const HAOR = { source: 'UN Bangladesh, 19 Jun 2022', url: 'https://bangladesh.un.org/en/download/109248/186873' }
const PLAN22 = { source: 'UN Bangladesh, 2022', url: 'https://bangladesh.un.org/en/188010-flash-floods-humanitarian-response-plan-2022-united-nations-bangladesh-coordinated-appeal' }
const NORTH = { source: 'Needs Assessment 2020', url: 'https://reliefweb.int/report/bangladesh/bangladesh-monsoon-floods-2020-coordinated-preliminary-impact-and-needs-assessment' }
const east = (bn = 'আগস্ট ২০২৪-এর বন্যায় ডুবে যাওয়া ১১টি জেলার একটি।', en = 'One of the 11 districts flooded in August 2024.') => ({ factBn: bn, factEn: en, ...EAST })
const north = { factBn: '২০২০ সালের বর্ষার বন্যায় সবচেয়ে ক্ষতিগ্রস্ত জেলাগুলোর একটি।', factEn: 'Among the most affected districts in the monsoon flood of 2020.', ...NORTH }
export const FLOODS: FloodPlace[] = [
  { d: '2030', kind: 'flash', riversBn: 'মুহুরী, কহুয়া, সিলোনিয়া', riversEn: 'Muhuri, Kahua, Silonia', ...east('আগস্ট ২০২৪-এর বন্যায় সবচেয়ে ক্ষতিগ্রস্ত জেলাগুলোর একটি। ResQNet এখানেই কাজ করে।', 'Among the most affected districts in August 2024. ResQNet works here.') },
  { d: '2015', kind: 'flash', riversBn: 'সাঙ্গু, ডলু, হালদা', riversEn: 'Sangu, Dalu, Halda', factBn: 'আগস্ট ২০২৩-এর ঢল ও ভারী বৃষ্টিতে ৭ লাখ ৩২ হাজারের বেশি মানুষ ক্ষতিগ্রস্ত হন।', factEn: 'More than 732,000 people were affected by the flash flood and heavy rain of August 2023.', ...HILLS },
  { d: '6091', kind: 'flash', riversBn: 'সুরমা, কুশিয়ারা', riversEn: 'Surma, Kushiyara', factBn: 'জুন ২০২২-এর বন্যায় জেলার ৮৪%-এর বেশি ডুবে যায়।', factEn: 'More than 84% of the district was under water in June 2022.', ...HAOR },
  { d: '3026', kind: 'river', riversBn: 'বুড়িগঙ্গা, তুরাগ, বালু', riversEn: 'Buriganga, Turag, Balu', factBn: '১৯৯৮ সালের বন্যায় বৃহত্তর ঢাকার প্রায় ৫১% ডুবে যায়, সবচেয়ে বেশি ক্ষতি হয় পূর্ব দিকে।', factEn: 'About 51% of Greater Dhaka was under water in the flood of 1998, with the worst damage in the east.', source: 'Dewan et al., 2006', url: 'https://www.jstage.jst.go.jp/article/jjshwr/19/1/19_1_44/_article/-char/en' },
  { d: '6090', kind: 'flash', riversBn: 'সুরমা', riversEn: 'Surma', factBn: 'জুন ২০২২-এর বন্যায় জেলার প্রায় ৯৪% ডুবে যায়।', factEn: 'About 94% of the district was under water in June 2022.', ...HAOR },
  { d: '2019', kind: 'flash', riversBn: 'গোমতী', riversEn: 'Gumti', ...east() },
  { d: '2012', kind: 'flash', riversBn: 'তিতাস, মেঘনা', riversEn: 'Titas, Meghna', ...east() },
  { d: '2051', kind: 'flash', riversBn: 'মেঘনা', riversEn: 'Meghna', ...east() },
  { d: '2075', kind: 'flash', riversBn: 'মেঘনার মোহনা', riversEn: 'Meghna estuary', ...east() },
  { d: '2046', kind: 'flash', riversBn: 'চেঙ্গী, মাইনী', riversEn: 'Chengi, Maini', ...east() },
  { d: '2003', kind: 'flash', riversBn: 'সাঙ্গু, মাতামুহুরী', riversEn: 'Sangu, Matamuhuri', factBn: 'আগস্ট ২০২৩-এর ঢলে ৪৩ হাজারের বেশি মানুষ ক্ষতিগ্রস্ত হন।', factEn: 'More than 43,000 people were affected by the flash flood of August 2023.', ...HILLS },
  { d: '2022', kind: 'flash', riversBn: 'মাতামুহুরী, বাঁকখালী', riversEn: 'Matamuhuri, Bakkhali', factBn: 'আগস্ট ২০২৩-এর ঢলে ৪ লাখ ৭৯ হাজারের বেশি মানুষ ক্ষতিগ্রস্ত হন।', factEn: 'More than 479,000 people were affected by the flash flood of August 2023.', ...HILLS },
  { d: '6058', kind: 'flash', riversBn: 'মনু, ধলাই', riversEn: 'Manu, Dhalai', ...east() },
  { d: '6036', kind: 'flash', riversBn: 'খোয়াই', riversEn: 'Khowai', ...east() },
  { d: '4572', kind: 'flash', riversBn: 'সোমেশ্বরী, কংস', riversEn: 'Someshwari, Kangsha', factBn: '২০২২ সালের বন্যায় সবচেয়ে ক্ষতিগ্রস্ত ৫টি জেলার একটি।', factEn: 'One of the five hardest-hit districts in the flood of 2022.', ...PLAN22 },
  { d: '4589', kind: 'flash', riversBn: 'ভোগাই, মহারশি', riversEn: 'Bhogai, Maharashi', factBn: 'অক্টোবর ২০২৪-এর পাহাড়ি ঢলে সবচেয়ে ক্ষতিগ্রস্ত জেলা।', factEn: 'The hardest-hit district in the flash flood of October 2024.', source: 'Dhaka Tribune, Oct 2024', url: 'https://www.dhakatribune.com/bangladesh/nation/361254/sherpur-hit-hardest-as-67-000-families-stranded-in' },
  { d: '4539', kind: 'river', riversBn: 'যমুনা, পুরাতন ব্রহ্মপুত্র', riversEn: 'Jamuna, Old Brahmaputra', ...north },
  { d: '5549', kind: 'river', riversBn: 'ব্রহ্মপুত্র, ধরলা, তিস্তা', riversEn: 'Brahmaputra, Dharla, Teesta', ...north },
  { d: '5552', kind: 'river', riversBn: 'তিস্তা, ধরলা', riversEn: 'Teesta, Dharla', ...north },
]
/** The government's own forecast office, for what is happening now. */
export const FFWC = 'https://www.ffwc.gov.bd'

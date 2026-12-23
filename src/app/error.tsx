'use client'
/** If a page ever breaks, a person in danger still gets a way on. Plain links, so nothing else has to work. */
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-[480px] p-4 pt-10">
      <h1 className="text-[21px] font-bold">পাতাটি খুলতে সমস্যা হয়েছে</h1>
      <p className="mt-1 text-soft">This page could not open. বিপদে থাকলে এখনই ৯৯৯ এ ফোন করুন। In danger, call 999 now.</p>
      <div className="mt-5 grid gap-3"><a className="btn btn-sos" href="tel:999">৯৯৯ · Call 999</a><button className="btn btn-main" onClick={reset}>আবার চেষ্টা · Try again</button><a className="btn" href="/sos">SOS</a></div>
    </main>
  )
}

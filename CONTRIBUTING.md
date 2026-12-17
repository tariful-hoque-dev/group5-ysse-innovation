# কাজের নিয়ম (Contributing)

এই রিপোতে পাঁচ উইং-এর সবাই একসাথে কাজ করবেন। নিচের নিয়মগুলো মানলে কারও কাজ কারও সাথে ধাক্কা খাবে না।

## ১. প্রতিটি কাজ শুরুর আগে

```bash
git checkout main
git pull origin main
git checkout -b feature/ছোট-নাম
```

ব্রাঞ্চের নাম ইংরেজিতে, ছোট হাতের অক্ষরে:

| ধরন | উদাহরণ |
|---|---|
| নতুন ফিচার | `feature/map-screen`, `feature/ai-brief` |
| বাগ ঠিক | `fix/login-error` |
| লেখা, স্লাইড, রিপোর্ট | `docs/research-sources` |

## ২. কাজ সেভ করে পাঠানো

```bash
git add .
git commit -m "feat: add map screen"
git push -u origin feature/map-screen
```

Commit বার্তার শুরু:

- `feat:` নতুন কিছু যোগ
- `fix:` বাগ ঠিক
- `docs:` লেখা বা ডকুমেন্টেশন
- `test:` টেস্ট
- `chore:` সেটআপ, কনফিগ

## ৩. Pull Request (PR)

১. push করার পর GitHub-এ **Compare & pull request** চাপুন।
২. টেমপ্লেটের চেকলিস্ট পূরণ করুন।
৩. নিজের লেন লিড বা Tarif-কে **Reviewer** হিসেবে দিন।
৪. রিভিউ ঠিক থাকলে **Squash and merge**।
৫. merge হলে ব্রাঞ্চ মুছে দিন, তারপর নতুন কাজের জন্য আবার ধাপ ১।

ছোট ছোট PR দিন। ৩০০ লাইনের একটি PR রিভিউ করা সহজ, ৩০০০ লাইনের নয়।

## ৪. Merge conflict হলে

```bash
git checkout feature/আপনার-ব্রাঞ্চ
git pull origin main
# VS Code-এ conflict দেখানো ফাইল খুলুন, কোন অংশ থাকবে বেছে নিন, সেভ করুন
git add .
git commit -m "fix: resolve merge conflict"
git push
```

৩০ মিনিটের বেশি আটকে থাকলে স্ক্রিনশটসহ গ্রুপে জানান।

## ৫. যা কখনো commit করবেন না

- `.env` বা যেকোনো API key, পাসওয়ার্ড, Supabase service_role key
- `node_modules/`, `dist/`
- ব্যক্তিগত তথ্য (ফোন নম্বর, ঠিকানা)

ভুল করে key push হয়ে গেলে: **সাথে সাথে Tarif-কে জানান**। key-টি বাতিল করে নতুন key বানাতে হবে; শুধু ফাইল মুছলে key ইতিহাসে থেকে যায়।

## ৬. Issue (কাজের কার্ড ও বাগ)

- প্রতিটি কাজ একটি Issue: কী করতে হবে, কে করবেন, কখনের মধ্যে।
- বাগ লিখুন এভাবে: কী করলে হয়, কী হওয়ার কথা, কী হলো, স্ক্রিনশট, গুরুত্ব (বড়/ছোট)।
- PR-এর বর্ণনায় `Closes #১২` লিখলে merge হলে Issue নিজে বন্ধ হবে (সংখ্যা ইংরেজিতে: `Closes #12`)।

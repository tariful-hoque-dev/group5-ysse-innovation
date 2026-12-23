/**
 * ResQNet e-mail sender (Google Apps Script, free).
 * It only sends the "Are you safe?" question. It cannot know whether an e-mail arrived,
 * so ResQNet always shows e-mail delivery as unknown.
 *
 * Set up: script.google.com > New project > paste this file.
 * Project Settings > Script properties > add KEY with a long random value.
 * Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone.
 * Put the web app address in MAIL_WEBHOOK_URL and the same value in MAIL_WEBHOOK_KEY.
 */
function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON) }
  var key = PropertiesService.getScriptProperties().getProperty('KEY'), b
  try { b = JSON.parse(e.postData.contents) } catch (x) { return out({ ok: false }) }
  if (!key || b.key !== key) return out({ ok: false })
  if (!/^https:\/\/[a-z0-9.-]+\/check$/.test(b.link || '')) return out({ ok: false })
  var sent = 0, list = (b.to || []).slice(0, Math.min(80, MailApp.getRemainingDailyQuota()))
  list.forEach(function (p) {
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(p.email || '')) return
    try {
      MailApp.sendEmail({
        to: p.email, name: 'ResQNet', subject: 'আপনি কি নিরাপদ? / Are you safe?',
        body: 'আপনার এলাকায় বন্যার ঝুঁকি আছে। আপনি কি নিরাপদ?\nউত্তর দিতে এখানে চাপ দিন: ' + b.link + '\nআইডি: ' + String(p.code).slice(0, 12)
          + '\n\nThere is a flood risk in your area. Are you safe?\nAnswer here: ' + b.link + '\n\nবিপদে পড়লে 999 নম্বরে ফোন করুন। In danger, call 999.'
      })
      sent++
    } catch (x) { /* one bad address must not stop the others */ }
  })
  return out({ ok: true, sent: sent })
}

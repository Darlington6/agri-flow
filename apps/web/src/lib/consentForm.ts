// The paper form a farmer signs when someone else sets up their AgriFlow
// account (assisted sign-up). Printed, signed or thumbprinted, then
// photographed. Draft wording: it needs the same legal review as the
// privacy notice before it's used with real farmers.

export interface ConsentFormDetails {
  farmerName: string
  /** Who is setting the account up: the cooperative, or the field agent. */
  setUpBy: string
  cooperative?: string | null
  /** YYYY-MM-DD */
  date: string
  termsVersion: string
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

/** The form as a printable page. */
export function consentFormHtml(details: ConsentFormDetails): string {
  const name = escape(details.farmerName || '')
  const by = escape(details.setUpBy)
  const cooperative = details.cooperative ? escape(details.cooperative) : null
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>AgriFlow account agreement</title>
<style>
  body { font-family: Georgia, serif; color: #1a221d; max-width: 42rem; margin: 2rem auto; padding: 0 1.5rem; line-height: 1.55; }
  h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
  .draft { font-size: 0.85rem; color: #5c6a5f; margin-top: 0; }
  li { margin-bottom: 0.4rem; }
  .line { border-bottom: 1px solid #1a221d; min-width: 16rem; display: inline-block; height: 1.4rem; }
  .box { border: 1px solid #1a221d; height: 6rem; margin-top: 0.4rem; }
  .row { display: flex; gap: 2rem; margin-top: 1.5rem; flex-wrap: wrap; }
  .row > div { flex: 1; min-width: 14rem; }
  .small { font-size: 0.85rem; color: #5c6a5f; }
</style></head>
<body>
  <h1>AgriFlow account agreement</h1>
  <p class="draft">Draft: this wording is being reviewed with legal advice.</p>
  <p>I, <strong>${name || '<span class="line"></span>'}</strong>, agree that ${by}${cooperative ? `, for ${cooperative},` : ''} sets up an AgriFlow account for me.</p>
  <p>I understand that:</p>
  <ul>
    <li>AgriFlow keeps my name and date of birth as they are on my ID, my phone number if I have one, and details of my farm and harvests, to run my account and to check who I am.</li>
    <li>My name and date of birth stay private. Buyers and others I work with see a shorter name, the area I farm in and my crops.</li>
    <li>${cooperative ? escape(details.cooperative!) : by} looks after the account for me until I sign in with my own phone. Then it is mine to manage.</li>
    <li>I can ask to see, correct or delete my information at any time.</li>
  </ul>
  <div class="row">
    <div>Signature or thumbprint<div class="box"></div></div>
    <div>Date<div class="box" style="height:2.5rem"></div></div>
  </div>
  <div class="row">
    <div>Set up by<div class="box" style="height:2.5rem"></div><p class="small">${by}${cooperative ? ` (${cooperative})` : ''}, ${escape(details.date)}</p></div>
  </div>
  <p class="small">Terms version ${escape(details.termsVersion)}. Keep a photo of the signed form in AgriFlow.</p>
</body></html>`
}

/** Opens the form in a new window and asks the browser to print it. */
export function printConsentForm(details: ConsentFormDetails): boolean {
  const page = window.open('', '_blank', 'noopener=no')
  if (!page) return false
  page.document.write(consentFormHtml(details))
  page.document.close()
  page.focus()
  page.print()
  return true
}

// The UI page's examples. Not in ui.mdx, because MDX changes the indentation of text it's given.
export const KIT_EXAMPLES = {
  page: `<main class="sgi-page">
  <h1 class="sgi-title">My Plugin</h1>
  <section class="sgi-card">
    A card, for things that belong together.
    <div class="sgi-muted">Smaller gray text, for details.</div>
  </section>
</main>`,

  rows: `<section class="sgi-card">
  <div class="sgi-row">
    <div>
      Accept gifts automatically
      <div class="sgi-muted">Only offers where you give nothing.</div>
    </div>
    <input type="checkbox" class="sgi-switch" checked aria-label="Accept gifts automatically" />
  </div>
  <div class="sgi-row">
    <span>Check for new offers</span>
    <select class="sgi-select" aria-label="Check for new offers">
      <option>Every 5 minutes</option>
      <option>Every hour</option>
    </select>
  </div>
</section>`,

  buttons: `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
  <button class="sgi-button primary">Primary</button>
  <button class="sgi-button">Normal</button>
  <button class="sgi-button ghost">Ghost</button>
  <button class="sgi-button danger">Danger</button>
  <button class="sgi-button small">Small</button>
  <button class="sgi-button" disabled>Disabled</button>
  <button class="sgi-button icon" aria-label="Refresh">
    <i class="sgi-icon-refresh"></i>
  </button>
</div>`,

  icons: `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
  <button class="sgi-button"><i class="sgi-icon-download"></i> Download</button>
  <button class="sgi-button icon" aria-label="Settings"><i class="sgi-icon-settings"></i></button>
  <span><i class="sgi-icon-clock"></i> 147 hours</span>
  <i class="sgi-icon-trophy" style="font-size: 28px; color: var(--warning)"></i>
</div>`,

  textFields: `<input class="sgi-input" placeholder="Search" />
<textarea class="sgi-input" placeholder="Your message"></textarea>`,

  choices: `<section class="sgi-card" style="display: grid; gap: 14px">
  <label class="sgi-choice"><input type="checkbox" class="sgi-checkbox" checked /> Trading cards</label>
  <label class="sgi-choice"><input type="checkbox" class="sgi-checkbox" /> Emoticons</label>
  <label class="sgi-choice"><input type="radio" class="sgi-radio" name="who" checked /> Friends only</label>
  <label class="sgi-choice"><input type="radio" class="sgi-radio" name="who" /> Everyone</label>
  <label class="sgi-choice"><input type="checkbox" class="sgi-switch" checked /> Turned on</label>
  <input type="range" class="sgi-slider" aria-label="Volume" />
</section>`,

  tabs: `<div class="sgi-tabs" role="tablist">
  <button role="tab" aria-selected="true">All</button>
  <button role="tab">Unread</button>
  <button role="tab">Archived</button>
</div>
<script>
  const tabs = document.querySelectorAll('[role=tab]')
  for (const tab of tabs) {
    tab.onclick = () => tabs.forEach(other => other.setAttribute('aria-selected', other === tab))
  }
</script>`,

  lists: `<div class="sgi-list">
  <button aria-selected="true">
    <span class="sgi-avatar">JU</span>
    <span>Juno<br /><span class="sgi-muted">See you there!</span></span>
  </button>
  <button>
    <span class="sgi-avatar">TK</span>
    <span>Tobi<br /><span class="sgi-muted">Thanks for the card</span></span>
  </button>
</div>`,

  tables: `<table class="sgi-table">
  <tr><th>Game</th><th>Hours</th></tr>
  <tr><td>Hollow Harbor</td><td>147</td></tr>
  <tr><td>Rust Garden</td><td>32</td></tr>
</table>`,

  badges: `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
  <span class="sgi-badge">Normal</span>
  <span class="sgi-badge success">Done</span>
  <span class="sgi-badge warning">Waiting</span>
  <span class="sgi-badge danger">Failed</span>
</div>`,

  avatars: `<div style="display: flex; align-items: center; gap: 8px">
  <span class="sgi-avatar">JU</span>
  <img class="sgi-avatar" src="https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg" alt="" />
</div>`,

  notices: `<div class="sgi-notice">New offers are checked every 5 minutes.</div>
<div class="sgi-notice success">Your token works.</div>
<div class="sgi-notice warning">You'll need to confirm this trade in the Steam app.</div>
<div class="sgi-notice danger">Steam couldn't be reached.</div>`,

  loading: `<div style="display: flex; align-items: center; gap: 12px">
  <span class="sgi-spinner"></span> Loading your friends
</div>
<div class="sgi-progress"><div style="width: 60%"></div></div>
<div class="sgi-skeleton" style="width: 60%; height: 20px"></div>`,

  emptyPages: `<div class="sgi-empty">
  No trade offers right now
  <button class="sgi-button">Check again</button>
</div>`,

  dialogs: `<button class="sgi-button danger" id="open">Decline all</button>

<dialog class="sgi-dialog">
  <h2 class="sgi-title">Decline 3 offers?</h2>
  <p class="sgi-muted">You can't undo this.</p>
  <form method="dialog" class="sgi-actions">
    <button class="sgi-button">Cancel</button>
    <button class="sgi-button danger">Decline</button>
  </form>
</dialog>

<script>
  const dialog = document.querySelector('dialog')
  document.querySelector('#open').onclick = () => dialog.showModal()
</script>`,

  tooltips: '<button class="sgi-button" data-tooltip="Checks for new offers">Refresh</button>',
}

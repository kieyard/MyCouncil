/**
 * Plain guidance on getting reminders from a downloaded calendar file.
 * MyCouncil has no server, so it cannot send notifications itself: the
 * calendar app on the user's device does the reminding.
 */
export function ReminderHelp() {
  return (
    <details className="reminder-help">
      <summary>How to get the reminders on your phone</summary>
      <dl>
        <dt>iPhone or iPad</dt>
        <dd>Open the downloaded file and choose <strong>Add All</strong>. Apple Calendar keeps the reminders in the file.</dd>
        <dt>Google Calendar (Android)</dt>
        <dd>The Google Calendar app cannot open the file. On a computer, go to calendar.google.com, then Settings, then <strong>Import &amp; export</strong>. Google ignores reminders in imported files, so set a default notification for that calendar afterwards. Samsung Calendar can open the file directly.</dd>
        <dt>Outlook</dt>
        <dd>Open the file, or use <strong>Add calendar</strong> then <strong>Upload from file</strong>. Check that the reminder came through after importing.</dd>
      </dl>
      <p>After importing, check the first few dates. If your council changes a date, update it here and download the file again. Some calendar apps add the new events alongside the old ones, so delete the old events first if you see copies.</p>
    </details>
  )
}

/** How to add MyCouncil to the home screen so it opens like an app. */
export function InstallHelp() {
  return (
    <details className="reminder-help">
      <summary>Add MyCouncil to your home screen</summary>
      <dl>
        <dt>iPhone or iPad (Safari)</dt>
        <dd>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</dd>
        <dt>Android (Chrome)</dt>
        <dd>Open the <strong>⋮</strong> menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</dd>
      </dl>
      <p>Once added, MyCouncil opens in its own window and works with a weak signal. Your saved journeys, bins and drafts still stay only on this device.</p>
    </details>
  )
}

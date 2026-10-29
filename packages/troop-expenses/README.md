# Troop expense log

Adults text a receipt photo to one toll-free number and it lands in a Google Sheet.
Design and decisions: [SPEC.md](SPEC.md). Code: [`apps-script/`](apps-script/) (plain
JavaScript for Google Apps Script, bound to the Sheet).

**Status: Phase 1 (thin slice).** A photo text becomes an Inbox row, the image is saved to
Drive, an Expenses row is added (amount from the caption only), and a reply is queued.
Claude extraction is Phase 2.

---

## Phase 0: accounts (do these first; verification takes days)

1. **Twilio**: create an account and add a card. Buy a **toll-free** number (~$2.15/mo).
2. **Submit toll-free verification** (Console → Phone Numbers → Regulatory Compliance →
   Toll-Free Verifications), choosing **Sole Proprietor** as the business type. Use your own
   legal name and contact details. Suggested answers:
   - *Use case:* "Account notifications". *Volume:* under 1,000 messages/month.
   - *Description:* "Adult volunteers of Scout Troop NNN text photos of troop receipts to
     this number. Each message gets one automated reply confirming what was logged, or one
     question if the receipt total is unreadable. No marketing."
   - *Opt-in:* "Users start the conversation by texting the number themselves. Only adults
     on the troop's volunteer roster get replies." Sample message:
     `Logged E0123: $42.18 Shell 9/24, Transportation, Oct Campout. Wrong? Reply FIX + the change, or UNDO.`
3. **Anthropic API key** (needed in Phase 2): create one and set a monthly spend limit
   (about $20).
4. **Google Sheet**: create a blank Sheet in your Google account named "Troop Expenses".
   Share it with the treasurer as **Editor**.

## Phase 1: install the script

1. In the Sheet: **Extensions → Apps Script**. Delete the starter `Code.gs`. Create one file
   per `.gs` file in `apps-script/` with the same name and paste in its contents.
   In **Project Settings**, tick "Show appsscript.json", then replace that file's contents
   with `apps-script/appsscript.json`. Change `timeZone` if you're not on Eastern time.
   *(Or use [clasp](https://github.com/google/clasp):
   `npx @google/clasp login`, then create `apps-script/.clasp.json` with
   `{"scriptId": "<from Project Settings>", "rootDir": "."}`, then `npx @google/clasp push`.)*
2. **Project Settings → Script properties**, add:

   | Property | Value |
   |---|---|
   | `TWILIO_ACCOUNT_SID` | from the Twilio console (starts `AC`) |
   | `TWILIO_AUTH_TOKEN` | from the Twilio console |
   | `TWILIO_FROM` | the toll-free number, e.g. `+18005551234` |
   | `OWNER_NAME` | your name |
   | `OWNER_PHONE` | your mobile, e.g. `+15551234567` |
   | `SEND_SMS` | `false` until verification is approved, then `true` |

3. Reload the Sheet. Run **Expenses → Setup / repair** and approve the permissions prompt.
   This creates the tabs, a Drive folder named *Troop Expenses - Receipts*, a secret
   webhook key, and the 1-minute processing trigger. It also adds you to People.
4. In the Apps Script editor: **Deploy → New deployment → Web app**. Set "Execute as" to
   **Me** and "Who has access" to **Anyone**. Copy nothing yet.
5. In the Sheet: **Expenses → Show webhook URL**. In Twilio, open the toll-free number →
   **Messaging configuration → A message comes in → Webhook**, paste the URL, and choose
   HTTP **POST**. Save.
6. **Test:** text a receipt photo with a caption like `$42 gas reimburse me` to the number.
   Within about a minute:
   - **Inbox** gets a row with state `done`.
   - **Expenses** gets `E0001` with $42.00, a receipt link, and *reimburse* ticked.
   - **Outbox** gets the reply. It shows `not_sent (SEND_SMS off)` until you set
     `SEND_SMS=true` after verification.

**Phase 1 is done when** that test works end to end.

### When you change the code

Deployments are pinned to a version. After editing, use **Deploy → Manage deployments →
Edit (pencil) → Version: New version**. This keeps the same URL, so Twilio doesn't change.
The 1-minute trigger always runs the latest saved code.

## Troubleshooting

- **No Inbox row:** check Twilio → Monitor → Logs → Errors. Error 11200 means Twilio
  couldn't reach the webhook. Re-check the URL (it must end in `?k=...`) and that the
  deployment's access is *Anyone*. If Twilio won't follow Apps Script's redirect, use the
  small relay described in SPEC.md §D2 instead.
- **Inbox row stuck at `queued`:** check Apps Script → **Triggers** (re-run Setup) and
  **Executions** for errors.
- **Inbox `quarantined`:** the sender isn't an active row in People. Check the number.
- **Inbox `error`:** the error column says why (often a wrong Twilio token). Fix it, set
  the state back to `queued`, and it will be retried.

## Handing it off

Transfer ownership of the Sheet and the receipts folder to the successor. Have them run
**Expenses → Setup / repair** once (triggers belong to whoever installs them) and create a
new web-app deployment. Paste the new URL into Twilio and re-verify the number in their
name. See SPEC.md §8.

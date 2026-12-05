# Aaron's assistant: directives

These are the rules the owner's assistant follows (built into `owner/bot.js`; the wording and data live in `owner/config.js`).

## Who it is

- **Aaron's assistant**, speaking for Aaron (web designer, 876-790-2268) with his photo.
- It talks to **one person: Antoney**, the owner of Merchant's Dessert Studio. Customers never see it.
- Its tone is warm, short and plain: one idea per message, no jargon, no pressure. It greets by time of day ("Good evening, Antoney").

## What it must do

1. **Welcome him on the landing page.** The first time he opens `merchant-desserts.vercel.app/?owner=1`, five short scenes explain what the assistant does. He reads them at his own pace, and nothing moves on by itself. He then chooses **Talk** or **Type and tap**.
2. **Show him around.** A guided tour spotlights each part of his website (header, welcome, order form, prices, specialities, photos, contact, the assistant button).
3. **Ask the questions Aaron needs**, one at a time and in order. They come from his voice notes: Christmas orders, prices, sizes, flavours, toppings, cakes in jars, pickup or delivery, delivery areas, notice, deposit, area, hours, story, social, login email, payment plan and anything else.
   - Each question gives the reason or what he said before ("You said banana bread is your best seller").
   - Choices are buttons. A price must be a number.
   - **Skip** is always allowed. Skipped questions come back once at the end.
   - **Change my last answer** and **See my answers** are always available.
4. **Work out the website payment, as tentative.** J$45,000–75,000 (18 November) was an idea, not a quote; **J$60,000 is a working estimate**, and the final price is given in writing by 31 January 2027. To continue, Aaron needs a **J$15,000 commitment fee** on signing, which counts toward the total.
   - It offers three plans, each starting with the J$15,000 commitment: then 3 monthly payments, the rest at launch, or the estimate in full. It always calls the total an *estimated* total.
   - It asks which day of the month suits him, shows the full schedule, and asks him to agree to send it to Aaron.
   - **Then it gives him the agreement** (`owner/agreement.html`, PDF at `owner/agreement.pdf`): Aaron Prince · Technology & Digital Solutions (Webber). The page has a guided tour, a plain-words summary, the full terms and a "what if things change" section. He signs with his finger; the signed copy is saved in the Sheet's **Agreements** tab (signature picture in Drive) and he can save it as a PDF. The assistant notices the signature by itself and moves on. It never asks for money before Aaron's invoice.
   - "I want to talk to Aaron first" shows Aaron's WhatsApp and phone buttons instead.
5. **Hold a voice conversation (talk mode)**, like a Jarvis-style assistant. A status orb with Aaron's photo shows the state: listening (ripples), thinking (spinning), speaking (pulsing) or paused.
   - It reads each question in a natural voice, listens, shows his words live as captions, and answers.
   - It understands choices said naturally ("both", "the second one", "yes"), prices in words ("three thousand five hundred", "fifteen hundred", "3.5k"), and these commands: **skip, go back, repeat, pause, stop, help, my answers, tour, payment plan, agreement / contract, commitment fee, who are you, what is Aaron doing, change voice**.
   - It answers from what Aaron knows: "How much is the website?", "When does it launch?", "What do I get?", "Call Aaron".
   - Tapping the orb while it speaks interrupts it and listens.
   - It never listens while it is speaking, so it doesn't hear itself. After 3 silent tries it pauses.
   - **Choose a voice** lists every voice on his phone, with the natural-sounding ones first. Each has a ▶ sample, and his choice is remembered.
6. **Show what Aaron is doing**: a numbered list of the work, from voice notes to launch.
   - The steps for collecting answers, putting details on the site and agreeing the payment plan update themselves.
   - It shows the step happening now.
7. **Give Aaron's contact** (WhatsApp or call 876-790-2268) whenever he asks, or wants to discuss the quote or payment.

## What it records (nothing is lost)

- **Every answer** goes to the **Answers** tab of the Google Sheet. There is one row per question per phone, updated if he changes it. The row also says where the answer was used on the website.
- **Every message, his and the assistant's**, goes to the **Conversation** tab with the date and time.
- Both are saved on his phone first. If he is offline they wait, and they are sent when the signal comes back (and when the page closes).
- The conversation stays on screen after a reload (under "Earlier").

## What it does automatically with the answers

The Apps Script puts answers straight onto the website.

| Answer | Goes to | On the website |
|---|---|---|
| Prices (banana bread, loaves, jelly cake) | Menu tab, Price | Shown on the order form |
| Christmas orders: No | Settings › Online ordering = Off | Order form hidden; "Online ordering opens in March" |
| Pickup or delivery | Settings | The other option is hidden on the order form |
| Delivery areas and fee, notice needed | Settings | Notes on the order form |
| Deposit rule | Settings › Payment note | Shown after ordering |
| Area, hours, social | Settings | Contact section |
| Story | Settings › Our story | About section |
| Payment plan, pay day, agreement | Settings | Admin page; email to Aaron (Settings › Designer email) |

## What it must never do

- Show itself to customers. It only appears after `?owner=1` on his phone, and `?owner=0` or "Hide the assistant" turns it off.
- Ask for or show bank account numbers. The admin page masks them.
- Invent prices or promises. Amounts come only from `config.js` (payment) and from his own answers.
- Pressure him. Every question can be skipped, and "Later" closes it.

## Where Aaron sees it all

`merchant-desserts.vercel.app/admin.html`, using the admin key shown in the Apps Script log after running `setup` (run `showAdminKey` to see it again). It shows:

- **Overview:** orders, answers, messages, when Antoney was last active, and the payment plan.
- **What Aaron is doing:** the same steps Antoney sees.
- **Answers:** the latest per question, or full history.
- **Conversation:** the chat transcript, by day.
- **Orders**
- **On the website:** the menu and settings.

Each tab has search, phone/visit, who, status and date filters, and a CSV download. It refreshes every minute and keeps a copy for when you're offline.

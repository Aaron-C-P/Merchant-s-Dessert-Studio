# Merchant's Dessert Studio

Custom desserts, made for you. The website for Merchant's Dessert Studio, Jamaica. It's live at https://merchant-desserts.vercel.app/ and deploys from `main`.

| File | What it is |
|---|---|
| `index.html`, `assets/` | The website, with the order form. Details the owner gives his assistant (area, hours, story, delivery, notice) appear on it automatically. |
| `owner/` | **Aaron's assistant**, for the owner only (`bot.js`, `bot.css`). Its questions, payment plan, contact, knowledge and work steps live in `config.js`. Its rules are in [`owner/DIRECTIVES.md`](owner/DIRECTIVES.md). |
| `admin.html` | Aaron's admin page: orders, answers, the full conversation, what's on the website, and progress. It has filters, CSV export and auto-refresh. |
| `assistant.html` | The old link; it now opens the welcome on the site |
| `apps-script/Code.gs` | The Google Apps Script. It records everything in the Google Sheet and puts answers onto the website. |

## The owner's link

**https://merchant-desserts.vercel.app/?owner=1**

The first time Antoney opens it, a short welcome plays on the website. He then chooses **Talk** or **Type and tap**. The link switches the assistant on for his phone only; `?owner=0` switches it off. Customers never see it.

## Where the data is stored

Everything is stored in **one Google Sheet**, which has these tabs:

- **Orders:** every order, with a **Status** column (New → Waiting for payment → Paid → Ready → Completed).
- **Answers:** the owner's answers. There is one row per question, updated if he changes it. The **Used on the website** column says where each answer went.
- **Conversation:** every message between Antoney and the assistant, with the time.
- **Menu:** items, prices and a Sold out tick box. His price answers are written here automatically.
- **Settings:** WhatsApp, bank details, the payment note, and these emails:
  - **Notify email:** gets an email for each new order.
  - **Designer email:** gets an email when the payment plan is agreed.

  It also holds the details from his answers that the website reads.

## Setup (once, and again after each update of `Code.gs`)

1. Open the Apps Script project. It can be attached to a Sheet or stand on its own at script.google.com. Replace the code with `apps-script/Code.gs` and save.
2. Choose **setup** and press **Run**. Accept the permissions. The **Execution log** shows the Sheet's link and the **admin key**. Run `showAdminKey` any time to see the key again.
3. Go to **Deploy → Manage deployments**, then edit the web app:
   - Version: **New version**
   - Execute as: **Me**
   - Who has access: **Anyone**

   Press **Deploy**. The URL stays the same.
4. In **Settings**:
   - Set **Website** to `https://merchant-desserts.vercel.app/`.
   - Add your email as **Designer email**.
   - The owner types in the bank details himself.
5. Open **https://merchant-desserts.vercel.app/admin.html** and enter the admin key.

## Changing the payment plan

The total and the plans are in `owner/config.js` under `payment`. They are currently J$60,000, inside the J$45,000–75,000 quote. Change them there and push.

Built with The Webber.

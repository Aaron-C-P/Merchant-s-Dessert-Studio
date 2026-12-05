# Merchant's Dessert Studio

Custom desserts, made for you. The website for Merchant's Dessert Studio, Jamaica.

| File | What it is |
|---|---|
| `index.html`, `assets/` | The website, with the order form |
| `assistant.html` | The owner's assistant: questions for the owner, answered in a chat on the phone |
| `apps-script/Code.gs` | The Google Apps Script that records orders and answers in a Google Sheet |

## Where the data is stored

Everything is stored in **one Google Sheet**: the one the Apps Script is attached to. It has four tabs:

- **Orders:** every order, with its reference, items, total and a **Status** column (New → Waiting for payment → Paid → Ready → Completed)
- **Answers:** the owner's answers from `assistant.html`
- **Menu:** items, prices, descriptions and a Sold out tick box. The website reads prices from here, so a change shows on the site straight away.
- **Settings:** WhatsApp number, the bank details shown after an order, the payment note, and an email to notify on each new order

## Setup (once)

1. Open the Google Sheet. Go to **Extensions → Apps Script**, replace the code with `apps-script/Code.gs`, and save.
2. Choose the function **setup** and press **Run**. Accept the permissions. The four tabs appear.
3. Go to **Deploy → Manage deployments**, then edit the web app:
   - Version: **New version**
   - Execute as: **Me**
   - Who has access: **Anyone**

   Press **Deploy**. The web app URL stays the same.
4. In the **Settings** tab, the owner types in the bank details. Add a **Notify email** to get an email for each order.
5. In the **Menu** tab, fill in the prices.

## Put the site online

In this repository on GitHub, go to **Settings → Pages**. Choose Source: **Deploy from a branch**, branch **main**, folder **/ (root)**.

- The site: `https://aaron-c-p.github.io/Merchant-s-Dessert-Studio/`
- The owner's assistant: `https://aaron-c-p.github.io/Merchant-s-Dessert-Studio/assistant.html`

Built with The Webber.

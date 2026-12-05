// The owner's assistant: who it is for, where answers are recorded, and the questions (written from the owner's voice notes).
window.MDS_ASSISTANT = {
  "inbox": "https://script.google.com/macros/s/AKfycbz3vD1w_YX2H81mrHbyB4JIVJnHR-_KDv_r-1Fl0m4lUpcM9c_gNng3BSctw4u2pAywWQ/exec",
  "owner": "Antoney",
  "designer": "Aaron",
  "business": "Merchant's Dessert Studio",
  // The assistant speaks for Aaron, with his photo.
  "name": "Aaron’s assistant",
  "avatar": "owner/aaron.jpg",
  // How to reach Aaron about the quote and payment.
  "contact": { "phone": "876-790-2268", "whatsapp": "18767902268", "message": "Hi Aaron, it’s Antoney. I’d like to talk about my website, the quote and the payment." },
  // What the assistant knows, from the voice notes and messages.
  "knowledge": {
    "quote": "On 18 November Aaron gave an idea of J$45,000 to J$75,000 for your website. J$60,000 is his working estimate, not the final price: he gives you the final price in writing once your menu and cake options are settled, by the end of January. To keep going, he needs a J$15,000 commitment fee when you sign the agreement, and it counts toward the total.",
    "commitment": "The commitment fee is J$15,000, due within 7 days of signing the agreement. It covers the setup already done and counts toward your total. Aaron sends an invoice first, so please wait for it before paying.",
    "contract": "Your website agreement explains the estimate, the J$15,000 commitment fee, what’s included, who owns what, and what happens if things change or you want to stop. You sign it on your phone, and you can save a copy as a PDF.",
    "launch": "Your website launches in March, for your anniversary. Christmas orders can start before that if you want them.",
    "included": "Your website with online ordering, your menu and prices, a Google Sheet with every order, your own login, a short tutorial, and later your own web address and reviews."
  },
  // What Aaron is doing. "auto" steps update themselves from the answers.
  "work": [
    { "t": "Listened to your voice notes", "d": "Everything you told me about your cakes, prices and customers", "status": "done" },
    { "t": "Built the first version of your website", "d": "Your photos, menu and story, in your colours", "status": "done" },
    { "t": "Set up online ordering", "d": "Every order goes into your Google Sheet with an order number", "status": "done" },
    { "t": "Collecting your answers", "d": "Prices, sizes, flavours, delivery and your story", "auto": "answers" },
    { "t": "Putting your prices and details on the site", "d": "Happens by itself as you answer", "auto": "live" },
    { "t": "Agreeing the payment plan", "d": "Right here in the chat (tentative until the final price)", "auto": "plan" },
    { "t": "Signing the agreement and the J$15,000 commitment fee", "d": "So Aaron can carry on", "auto": "contract" },
    { "t": "Full menu with cake options", "d": "Flavour, colour and topping, each with its price", "status": "next" },
    { "t": "Your own web address, reviews and final photos", "d": "January to February", "status": "later" },
    { "t": "Launch", "d": "March, for your anniversary", "status": "later" }
  ],
  // Answers to these questions change the website automatically (the Apps Script writes them into the Menu and Settings tabs).
  "live": ["christmas", "p_banana", "p_loaf", "p_jelly", "p_classic", "fulfil", "delivery", "notice", "deposit", "location", "hours", "story", "instagram"],
  // The website payment plan, chosen in the chat. It is TENTATIVE: "total" is the working estimate, and the payments after the
  // J$15,000 commitment fee are adjusted when the final price is set. Change the numbers here (and in owner/agreement.html) if needed.
  "payment": {
    "total": 60000,
    "commitment": 15000,
    "estimate": true,
    "currency": "J$",
    "how": "By bank transfer. Aaron sends you an invoice for each payment, with his bank details. The amounts after the commitment fee follow the estimate, and change to match the final price.",
    "plans": [
      { "label": "J$15,000 to commit, then 3 monthly payments", "parts": [["On signing", 15000, "Commitment fee: setup so far, and Aaron carries on"], ["January", 15000, "Full menu with prices and options for each cake"], ["February", 15000, "Your web address, reviews, final photos, testing on your phone"], ["March", 15000, "Launch for your anniversary"]] },
      { "label": "J$15,000 to commit, the rest at launch", "parts": [["On signing", 15000, "Commitment fee: setup so far, and Aaron carries on"], ["March", 45000, "When your website goes live"]] },
      { "label": "Pay the estimate in full", "parts": [["On signing", 60000, "Commitment fee included; adjusted to the final price"]] }
    ]
  },
  "questions": [
    {
      "id": "christmas",
      "kind": "choice",
      "ask": "Do you want to take Christmas orders on the website this year?",
      "context": "On 18 November you said maybe not, because people order last minute. The Christmas order page is ready if you want it.",
      "choices": [
        "Yes, switch it on",
        "No, wait for March"
      ],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "p_banana",
      "kind": "price",
      "ask": "How much is the banana bread?",
      "context": "You said banana bread is your best seller right now.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "p_loaf",
      "kind": "price",
      "ask": "How much is the strawberry cheesecake loaf?",
      "context": "The one with whipped cream from your photos.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "p_jelly",
      "kind": "price",
      "ask": "How much is the strawberry jelly cream cake?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "p_classic",
      "kind": "price",
      "ask": "How much is a classic cheesecake loaf?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "sizes",
      "kind": "long",
      "ask": "What sizes do your cakes come in, and what does each size cost?",
      "context": "",
      "choices": [],
      "placeholder": "e.g. 6 inch J$6,000, 8 inch J$8,500",
      "optional": false
    },
    {
      "id": "flavours",
      "kind": "long",
      "ask": "Which cake flavours can customers choose?",
      "context": "You said customers should pick the flavour, colour and topping, and you design the cake from that.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "toppings",
      "kind": "long",
      "ask": "Which colours and toppings do you offer? Do any cost extra?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "jars",
      "kind": "long",
      "ask": "Cakes in jars: which flavours, and how much each?",
      "context": "You mentioned adding cakes in jars to the menu.",
      "choices": [],
      "placeholder": "",
      "optional": true
    },
    {
      "id": "fulfil",
      "kind": "choice",
      "ask": "Do customers pick up, or do you deliver too?",
      "context": "You said customers should give a delivery day, time and location.",
      "choices": [
        "Pickup only",
        "Delivery only",
        "Both"
      ],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "delivery",
      "kind": "long",
      "ask": "Which areas do you deliver to, and what is the delivery fee?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": true
    },
    {
      "id": "notice",
      "kind": "text",
      "ask": "How many days’ notice do you need for an order?",
      "context": "You make about 3–4 cakes a week, so this helps customers plan.",
      "choices": [],
      "placeholder": "e.g. 3 days",
      "optional": false
    },
    {
      "id": "deposit",
      "kind": "choice",
      "ask": "Is a 50% deposit right for every order?",
      "context": "You said customers pay a 50% down payment.",
      "choices": [
        "Yes, 50% for every order",
        "Full payment for small items",
        "Something else (I’ll tell Aaron)"
      ],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "location",
      "kind": "text",
      "ask": "Which area or parish are you in? No full address needed.",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "hours",
      "kind": "text",
      "ask": "When can customers collect orders or reach you?",
      "context": "",
      "choices": [],
      "placeholder": "e.g. Mon–Sat, 9am–6pm",
      "optional": false
    },
    {
      "id": "story",
      "kind": "long",
      "ask": "Tell customers your story in a few lines.",
      "context": "You said you started baking in 2018, took a break, and reopened recently.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "instagram",
      "kind": "text",
      "ask": "Your Instagram, TikTok or Facebook name, if you have one.",
      "context": "",
      "choices": [],
      "placeholder": "@yourname",
      "optional": true
    },
    {
      "id": "email",
      "kind": "text",
      "ask": "Which email address should we use for your website login?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "plan",
      "kind": "plan",
      "ask": "Now, your website. How would you like to pay for it?",
      "context": "On 18 November Aaron gave an idea of J$45,000 to J$75,000. J$60,000 is the working estimate, not the final price: the final price comes in writing once your menu and options are settled. To carry on, Aaron needs a J$15,000 commitment fee, which counts toward the total. Every plan starts with it.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "pay_day",
      "kind": "choice",
      "needs": "plan",
      "ask": "After the commitment fee, which day of the month suits you for payments?",
      "context": "",
      "choices": [
        "The 1st",
        "The 15th",
        "The last day of the month",
        "Another day (I’ll tell Aaron)"
      ],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "agree",
      "kind": "agree",
      "needs": "plan",
      "ask": "Here is your plan. It’s tentative until the final price is set. Shall I send it to Aaron?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "contract",
      "kind": "contract",
      "needs": "plan",
      "ask": "Last step for the payment: your website agreement. Please read it and sign it on your phone.",
      "context": "It explains the estimate, the J$15,000 commitment fee, what’s included, who owns what, and what happens if things change. It takes about five minutes, and there’s a short guided tour.",
      "choices": [],
      "placeholder": "",
      "optional": false
    },
    {
      "id": "extra",
      "kind": "long",
      "ask": "Anything else you want on the website for the March launch?",
      "context": "",
      "choices": [],
      "placeholder": "",
      "optional": true
    }
  ]
};

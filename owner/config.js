// The owner's assistant: who it is for, where answers are recorded, and the questions (written from the owner's voice notes).
window.MDS_ASSISTANT = {
  "inbox": "https://script.google.com/macros/s/AKfycbz3vD1w_YX2H81mrHbyB4JIVJnHR-_KDv_r-1Fl0m4lUpcM9c_gNng3BSctw4u2pAywWQ/exec",
  "owner": "Antoney",
  "designer": "Aaron",
  "business": "Merchant's Dessert Studio",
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

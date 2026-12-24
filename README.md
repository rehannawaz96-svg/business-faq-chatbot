# Business FAQ chatbot

A website chatbot that answers customers from a business's own FAQs. When it doesn't know the answer, it asks for a name and number so the team can call back.

> Portfolio demo. The businesses and prices shown are fictional.

![Clinic chatbot answering questions about prices and payment](screenshots/chatbot-demo-clinic.png)

## What it does

- Answers only from the FAQ list, so it doesn't invent prices or timings
- Offers a call-back form when a question isn't covered
- Runs in two modes: free keyword matching, or natural answers from Claude
- Falls back to keyword matching if the Claude API fails
- Limits each visitor to 20 requests a minute, to protect the AI bill
- Needs no packages: one Node.js file and one HTML page

The screenshots were taken in keyword mode. The Claude mode has not been tested with a live API key yet.

## Run it

1. Install Node.js 18 or newer.
2. In this folder, run `node server.js`
3. Open http://localhost:3000

### Turn on Claude

Create an API key in the Claude Console. API use is billed separately from a Claude Pro plan.

```bash
# Mac or Linux
ANTHROPIC_API_KEY=your-key node server.js
```

```powershell
# Windows PowerShell
$env:ANTHROPIC_API_KEY="your-key"; node server.js
```

Never put the key in the code or on GitHub.

## Use it for another business

Edit `faqs.json`: `q` is the question, `a` is the answer, and `k` holds extra keywords for keyword mode. Change the name and colours in `public/index.html`, and the wording for clinics in `server.js`.

Two sample FAQ lists are in `examples`:

```bash
FAQ_FILE=examples/restaurant.json node server.js
```

| Restaurant | Gym |
|---|---|
| ![Restaurant chatbot showing the call-back form](screenshots/chatbot-demo-restaurant.png) | ![Gym chatbot answering questions about timings and a free trial](screenshots/chatbot-demo-gym.png) |

## Limits

- Keyword mode understands English only.
- Call-back requests are saved as plain text in `leads.jsonl`. A live site needs HTTPS, a database, a privacy notice, and rate limiting that works behind the host's proxy.

## Next

- Store call-back requests in Supabase with row-level security
- Test the Claude mode in Urdu and English

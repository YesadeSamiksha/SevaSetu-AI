<div align="center">

# Seva Setu AI

### Customer support that speaks your customer's language

*Seva Setu means "bridge of service".*

**[Live app](https://sevasetu-connect.vercel.app/)** · **[Try the chat, no login](https://sevasetu-connect.vercel.app/widget)** · **[Demo video](https://drive.google.com/file/d/1nx3Yp2X9GiQbX1e3QHCuctMOdLGlX76V/view)**

Sarvam Year-End Hackathon · Open Initiative track

<img src="docs/images/banner.png" alt="Seva Setu AI home page" width="900">

</div>

## The problem

A customer is charged twice and wants to explain it in Hindi. The support form is in English, the complaint reaches the wrong team, and they have to repeat the whole story.

## Our solution

Customers type or speak in their own language. Sarvam AI understands the complaint and replies, and a human agent takes over with the full history when needed.

| Who | What they get |
|---|---|
| **Customer** | Chat and voice input in 10 Indian languages plus English, and ticket tracking |
| **Support agent** | One shared inbox, AI-drafted replies, one-click summaries and private notes |
| **Business** | A chat widget added with one line of code, and live complaint trends |

## See it working

The same ticket, seen from both sides. The customer reads the reply in their chosen language, and the agent can read it in English.

<table>
  <tr>
    <th width="36%">Customer chat</th>
    <th width="64%">Agent inbox</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/images/widget.png" alt="A customer asks about a double charge in Hindi and gets a reply in Hindi"></td>
    <td valign="top"><img src="docs/images/inbox.png" alt="The support agent sees the same ticket with priority, language and AI tools"></td>
  </tr>
</table>

**Try it in 2 minutes**

1. Open the [chat widget](https://sevasetu-connect.vercel.app/widget), enter a name and email, and pick a language.
2. Type or say: *"मेरे ऑर्डर का पैसा दो बार कट गया है"* ("I was charged twice for my order").
3. To see the agent side, open the [login page](https://sevasetu-connect.vercel.app/login) and use the **Employee demo** button or the test account from our submission. Your ticket will be in the inbox.

## How we use Sarvam AI

Sarvam runs every AI step in the product.

| Sarvam model | In simple words | Where we use it |
|---|---|---|
| **Sarvam 105B** (`sarvam-105b`) | The brain | Answers customers, sorts portal complaints by topic and urgency, drafts agent replies, summarises chats |
| **Saaras** (`saaras:v4`) | The ears | Turns a customer's voice into text |
| **Mayura** (`mayura:v1`) | The translator | Translates replies and the customer dashboard |
| **Bulbul** (`bulbul:v4-flash`) | The voice | Reads replies aloud in the customer portal |

**Languages:** Hindi, Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Gujarati, Punjabi, Odia and English.

The code for all four is in [`apps/api/app/services/ai`](apps/api/app/services/ai).

## How it works

```mermaid
flowchart LR
    A["Customer types or speaks"] --> B["Saaras: voice to text"]
    A --> C
    B --> C["Sarvam 105B: understands and replies"]
    C --> D["Mayura: translates the reply"]
    D --> E["Customer reads it, or Bulbul speaks it"]
    C --> F["Ticket with topic and urgency"]
    F --> G["Human agent, helped by AI drafts"]
    G --> E
```

1. **Understand.** Each new conversation becomes a ticket with a category and priority.
2. **Route.** Portal tickets go to the best available agent by skill, language and workload. Widget tickets go to a shared queue.
3. **Hand over.** If a customer asks for a person, the ticket's priority goes up and agents see the full chat.

## What makes it different

- **Honest AI.** It is instructed never to invent a refund or order status. If it can't verify something, it offers a human.
- **AI helps people, not replaces them.** Agents review and send every AI-drafted reply.
- **Costs stay under control.** Daily limits, rate limits and saved translations prevent repeat AI calls.
- **Keeps working if AI fails.** Complaint sorting falls back to simple rules.

## Built with

| Part | Technology |
|---|---|
| Website and widget | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Server | Python, FastAPI |
| Database | MongoDB Atlas |
| AI | Sarvam AI |
| Hosting | Vercel and Render |

## Run it yourself

You need Python 3.10+, Node.js 20+, a MongoDB database and a [Sarvam API key](https://www.sarvam.ai/).

**1. Server** (Windows PowerShell)

```powershell
git clone https://github.com/YesadeSamiksha/SevaSetu-AI.git
cd SevaSetu-AI\apps\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

In `.env`, set `MONGODB_URI`, `JWT_SECRET_KEY` (32 or more random characters) and `SARVAM_API_KEY`, then run:

```powershell
uvicorn app.main:app --port 8000
```

**2. Website** (second terminal, from the `SevaSetu-AI` folder)

```powershell
cd apps\web
npm install
Set-Content .env.local "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000"
npm run dev
```

Open http://localhost:3000. API docs are at http://localhost:8000/docs.

**3. Tests:** run `python -m pytest` in `apps\api` (74 passing).

## Privacy and safety

- API keys stay on the server and are never sent to the browser.
- Passwords are hashed, and each role sees only its own workspace.
- AI usage logs store counts and timings, not customer messages.

## What's next

- Connect real order and payment systems, so the AI can check a refund itself
- Send resolution summaries by email, and add password reset
- WhatsApp support

## Team

Samiksha Yesade · Sujal Jadhav

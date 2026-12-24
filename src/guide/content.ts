import { CalendarDays, Users, CarFront, Wallet, CircleCheck, MessageCircle, Cloud, Coins } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type GuideFigure = {
  image: string;
  alt: string;
  labels: string[];
};
export type GuideStep = {
  id: string;
  title: string;
  shortTitle: string;
  icon: LucideIcon;
  intro: string;
  instructions: string[];
  tip?: string;
  figures: GuideFigure[];
};

// Content is independent of club state, auth and accounting. Keep labels in sync
// with CloudGate.tsx and App.tsx when the UI changes.
export const steps: GuideStep[] = [
  {
    id: "club-setup", title: "Set up your club", shortTitle: "Club setup", icon: Cloud,
    intro: "Start with a private club workspace, or join an existing club as a manager or treasurer.",
    instructions: [
      "On the sign-in screen, select **Create account**, enter your email and a password of at least 8 characters, then choose **Create account**. Confirm your email if prompted and return to **Sign in**.",
      "In **Club workspaces**, enter a **Club name** under **Create a club** and choose **Create club**. If you already have local records on this browser, tick **Import records saved on this browser into the new club** only if you want to bring them in.",
      "For an existing club, open its private WhatsApp invitation link or paste the link/code under **Join a club**. Sign in or register, choose **Review invitation**, confirm the club and role, then **Accept invitation**.",
      "Club owners: under **Your clubs**, choose **Manage**, select **Manager** or **Treasurer**, then **Create invitation** → **Share via WhatsApp** or **Copy link**. Links are single-use and expire after 48 hours. Owners can revoke pending invitations or remove active members."
    ],
    tip: "Use **Forgot password?** on the sign-in screen if you cannot remember your password. In local-only installations, you can use the app without signing in and set **Club name** in Overview.",
    figures: [
      {image:"signin",alt:"Actual sign-in screen with email, password, Sign in and Create account",labels:["Enter your email and password","Sign in","Create an account or reset your password"]},
      {image:"clubs",alt:"Club workspaces showing a fictional club and creation and invitation forms",labels:["Open an existing club or Manage its access","Create a club","Review and accept an invitation link or code"]}
    ]
  },
  {
    id:"fixture",title:"Create a match",shortTitle:"Match creation",icon:CalendarDays,
    intro:"Give your squad a single source of truth for match day.",
    instructions:[
      "Open the club and select **New match** from the left navigation (on mobile, open the menu first). You can also use the initial **Untitled fixture**.",
      "In **Overview** → **Fixture details**, fill in **Fixture / tournament**, **Opponent**, **Match date**, **Start time**, **Ground / venue**, **Meeting point / time**, **Kit / dress code** and optional **Match notes**.",
      "In **CricHeroes scorecard**, paste the WhatsApp share message or HTTPS scorecard link and choose **Attach scorecard**. Use **View full scorecard** to open it on CricHeroes. Owners and managers can replace or remove the link; treasurers can view it.",
      "Keep **Fixture status** as **Draft** until details are confirmed; then select **Confirmed**. Later you can use **Completed** or **Cancelled**.",
      "Use the **Weekly checklist** to jump to each task. Changes normally save automatically; check **Saved to cloud** (or **Saved locally**) before leaving, or select **Save** if enabled. Reopen matches under **MATCH FIXTURES**."
    ],
    tip:"Use **Delete fixture** only if you intend to permanently remove the fixture and its records. Creating a new match uses the saved roster but does not copy previous fees, cars or payments.",
    figures:[
      {image:"fixture",alt:"Fixture details for the fictional Sunday League match",labels:["Name the fixture and opponent","Set date, time and venue","Confirm the fixture status"]},
      {image:"overview",alt:"Match dashboard with weekly checklist, collection progress and match navigation",labels:["New match","Weekly checklist","Collection progress"]}
    ]
  },
  {
    id:"squad",title:"Build the squad and confirm availability",shortTitle:"Squad management",icon:Users,
    intro:"Track who is playing and who actually shares the match fee.",
    instructions:[
      "Open **Players** → **Squad & availability**. Choose **Import squad** to paste your own team’s names, one per line or separated by commas. Select **Preview squad**, review new names, existing roster matches and skipped duplicates, then choose **Import players**. Tick **Also add new names to saved club roster** only if you want those players preloaded into future fixtures. You can also use **Add player** for one name.",
      "Set each player's **Availability** to **Awaiting**, **Available**, **Maybe** or **Unavailable**. Available automatically includes the player in the fee split; Unavailable excludes them and resets travel to Undecided.",
      "Review **Share match fee** independently: tick **Included** only for actual fee participants, including agreed contributors who are not playing. Enter any **Notes** and use **Search players** or the availability filter.",
      "Select **Roster** to see the saved club roster. Removing a name there affects future matches only. The trash button beside a player removes that player from this fixture (and any car they own) after confirmation."
    ],
    tip:"Imported players start Awaiting, with no fee share, travel or payment. Existing payments, travel and reimbursements stay unchanged. Only owners and managers import. The scorecard link does not automatically fetch player names.",
    figures:[{image:"players",alt:"Squad and availability list showing synthetic players, status, fee participation and travel",labels:["Add player / Roster","Availability","Share match fee"]}]
  },
  {
    id:"travel",title:"Arrange cars and travel",shortTitle:"Travel management",icon:CarFront,
    intro:"Assign the actual travellers so only those using cars share the car costs.",
    instructions:[
      "Open **Travel**. In **Default car expense**, set **Default expense per new car (₹)** (initially ₹500). Changing this only affects newly added cars, not existing or past cars.",
      "In **Car assignments**, select **Choose owner** and **Add car**. The owner is assigned to that car automatically. Enter the actual **Car expense / reimbursement (₹)** and any **Pickup / car notes**.",
      "Use **Assign traveller…** on each car to add its passengers. Remove a rider with the × next to their name. Each player has one travel assignment; moving someone to another car changes that assignment.",
      "In **Travel list** or the Players tab set **Travel mode** / **Travel** to **Self travel**, a specific car or **Undecided**. Review **Actual travellers** and **Travel cost per traveller** before collecting."
    ],
    tip:"Car costs are pooled across all actual car travellers, including assigned owners. Self travel and Undecided do not pay any car share. If a car is deleted, its assigned travellers become Undecided.",
    figures:[{image:"travel",alt:"Two fictional cars, per-car expense, settlement and passenger assignments",labels:["Choose owner and Add car","Actual car expense and Settlement","Assign travellers"]}]
  },
  {
    id:"expenses",title:"Calculate match expenses",shortTitle:"Expense calculation",icon:Wallet,
    intro:"Let the app split the expenses according to the actual participants.",
    instructions:[
      "Open **Collections** → **Match expenses** and enter **Match fee (₹)** plus optional **Other expenses (₹)** such as refreshments or tournament fees.",
      "Verify **Match participants**, **Car travellers**, **Travel expenses** and **Total expenses**. Car expenses come from Travel automatically.",
      "Review **Settlement breakdown** and **Individual contributions**. The match fee plus other expenses is split across included fee participants; pooled car costs only across actual car travellers. Amounts are split to the nearest paise.",
      "If you see a warning that money **needs allocation**, return to Players or Travel and add the missing fee participants or actual travellers before collecting."
    ],
    figures:[{image:"expenses",alt:"Match expenses and settlement breakdown showing the fictional match totals",labels:["Enter Match fee and Other expenses","Check participants and travellers","Review Total contribution dues and Pending collections"]}]
  },
  {
    id:"reimbursements",title:"Settle car-owner reimbursements",shortTitle:"Reimbursements",icon:Coins,
    intro:"Give car owners credit for the expenses they paid without double counting.",
    instructions:[
      "In **Travel** → each car's **Settlement**, choose **Deduct from dues** to apply the expense as a credit against that owner's contribution (default).",
      "Choose **Pay separately** if the owner should pay their full contribution and receive the car expense back separately. Tick **Reimbursement paid** only after transferring the actual amount.",
      "In **Collections** → **Car-owner reimbursements**, review **Credited** or **Pending** / **Reimbursed**. If an owner's deducted credit exceeds their dues, the extra appears as **Residual payout after credit**; mark it **Paid** only after settlement."
    ],
    tip:"Pending reimbursements are separate from pending collections. The app tracks payments but does not transfer money.",
    figures:[{image:"reimbursements",alt:"Car-owner reimbursements showing one deducted credit and one separate pending reimbursement",labels:["Credit deducted from dues","Separate payment status"]}]
  },
  {
    id:"payments",title:"Track payment collections",shortTitle:"Payment tracking",icon:CircleCheck,
    intro:"Record real payments received from each participant, including partial amounts.",
    instructions:[
      "In **Collections** → **Individual contributions**, check **Match share**, **Car share**, **Owner credit** and **Net due**.",
      "When someone pays in full, click their **Pending** or **Partial** status to mark the full due as received. To record a part-payment, enter the exact amount in **Received**; the status becomes **Partial** and shows the balance.",
      "If you mark someone paid in error, clicking **Paid** resets their received amount to zero. You can also edit **Received** directly. Extra amounts appear as **Excess**.",
      "Check **Pending collections** and finish all outstanding reimbursements. If costs or participation change, received amounts remain unchanged; review recalculated balances. Use **Payment summary** to preview a collection update."
    ],
    figures:[{image:"payments",alt:"Individual contributions with paid, partial and pending examples",labels:["Net due after owner credit","Enter actual amount Received","Paid, Partial and Pending statuses"]}]
  },
  {
    id:"whatsapp",title:"Share the plan and payment updates",shortTitle:"WhatsApp sharing",icon:MessageCircle,
    intro:"Share the right update before and after every match without typing it by hand.",
    instructions:[
      "Before match day, choose **WhatsApp** → **Match plan** (or **Share summary** from Overview). Review available players, meeting details, kit, car assignments and self-travel.",
      "Choose **Copy WhatsApp message**, open your club WhatsApp group, paste the message and send it yourself. Nothing is sent automatically.",
      "After expenses and payments are entered, choose **Payments** for a contribution tracker with amounts due, paid, pending and reimbursements. Use **Update payments** to return to Collections.",
      "Once all collections and reimbursements are settled, change **Fixture status** to **Completed**, verify the saved status and share the final Payments summary. Start your next match using **New match**."
    ],
    tip:"Only share with the intended club group. Summaries contain player names and match/payment information; confirm them before sending.",
    figures:[
      {image:"match-plan",alt:"Generated WhatsApp match plan for the fictional Sunday League fixture",labels:["Select Match plan","Review the generated message","Copy WhatsApp message"]},
      {image:"payment-summary",alt:"Generated WhatsApp Payments summary for the fictional fixture",labels:["Select Payments","Review collected and pending amounts","Copy WhatsApp message"]}
    ]
  }
];

export const faqs = [
  {q:"Can I forward a WhatsApp club invitation?",a:"No. Anyone with an unused private link could claim it after signing in. Send it directly to the intended person, not a group. It expires after 48 hours and can be revoked by the owner."},
  {q:"Why can’t a manager edit car expenses?",a:"Managers organise travel; new cars added by a manager start at ₹0. The treasurer or owner enters the actual cost and settlement. Managers cannot remove rows containing financial records; ask the owner if needed."},
  {q:"Do players need their own account?",a:"No. A manager records availability, travel and payments for the club. Other people who need to manage the same workspace can create accounts and join with an owner-issued invitation; Managers edit fixtures, roster, availability and travel; treasurers edit expense amounts, settlement and payments. Both can view club records and share summaries. Only owners manage membership and rename the club."},
  {q:"Can I manage more than one club?",a:"Yes. Use Clubs in the workspace sidebar to return to Club workspaces and open, create or join a different club. Each cloud club has its own records."},
  {q:"Does the CricHeroes link automatically import players?",a:"No. Attach the share link to the fixture, open the scorecard yourself, copy your own team’s names, and paste them under Players → Import squad. Automatic retrieval requires an authorized CricHeroes integration."},
  {q:"Do I need to enter the squad for every match?",a:"No. Add player also saves the name to the club roster. New match preloads the saved roster with Awaiting availability and resets match-specific travel and payment data."},
  {q:"Why is a self-travelling player paying less?",a:"Car expenses are pooled only among players actually assigned to a car. Self-travelling and undecided players pay no car share, but still pay their match share if included."},
  {q:"How can I change the default ₹500 car expense?",a:"Open Travel → Default car expense → Default expense per new car (₹). Existing cars keep their own amount; edit Car expense / reimbursement (₹) on each car if necessary. Zero is allowed."},
  {q:"Why is a car owner's net due lower?",a:"With Deduct from dues, the owner's car expense is credited against their match and travel shares. If the credit exceeds their gross contribution, the remainder is a payout. With Pay separately, the owner contributes the full due and receives a separate reimbursement."},
  {q:"Can I record partial payments or change a payment?",a:"Yes. In Collections, edit Received directly. The app calculates the remaining balance or excess, and the status updates. Clicking Paid resets a positive-due contribution to zero; clicking Pending or Partial marks it fully received."},
  {q:"Why are expenses unallocated?",a:"Expenses cannot be split if no one is included in the match-fee split or if car expenses exist without assigned travellers. Check Share match fee and the Travel list first."},
  {q:"Will my records save automatically?",a:"Yes, after a short pause. Confirm Saved to cloud or Saved locally before closing. In cloud mode, clean workspaces check for updates every 15 seconds. If saving fails, Retry save; Export backup before Reload cloud records if you need to preserve unsaved changes."},
  {q:"Can I send payment requests or accept payments through the app?",a:"No. It calculates dues, tracks amounts you receive and generates WhatsApp-ready text. Use your usual payment method outside the app, then record it in Collections."},
  {q:"Is my club's data public?",a:"The How to Use page is public and uses fictional sample data only. Cloud club records are private to signed-in club members. Local-only records are stored in that browser; club members can see club records, but edits are restricted to their assigned role. Only owners can manage membership."},
  {q:"What if a match is cancelled?",a:"Set Fixture status to Cancelled. You can keep the fixture for reference. Review any expenses or payments that already occurred; changing the status alone does not reverse them."}
];


# Zinga's Marketing Hub

One place for franchise owners and their teams to find approved logos, job photos, videos and print files, order print and apparel, and check the brand rules.

Files live in **Google Drive**. The hub reads a single Drive folder and shows it as a searchable, browsable library, so the marketing team keeps working in Drive and the hub updates on its own. Everything else (video scripts, locations, people, announcements and links) is written and edited **in the hub itself**, on the HQ pages.

## What's in it

### For a location

| Page | What it's for |
|---|---|
| **Overview** (home) | "Hi, Zinga's of Vero Beach." The year-one plan, launch countdown, plan numbers, milestones, this month's videos, news and who has access |
| **Videos** | The scripts HQ wrote for the location, with the town and neighborhood filled in. A filming screen scrolls the script in large type. Uploads are marked talking head or B-roll and checked for sideways video, quiet sound and wrong length first. Play back clips, read HQ's note, then copy the caption and press **Posted it** when the finished video comes back |
| **Job photos** | Photos and clips without a script, tagged by product, town and before or after. Showing a home needs a tick that the homeowner said yes |
| **Questions and requests** | Ask the marketing team a question, or for a wrap, sign, local ad, design or print order. Each one shows the conversation, its status and who has it |
| **Calendar** | Filming, campaigns, home shows and print deadlines in one place |
| **Referral partners** | The territory's builders, designers and landscapers, with call notes and next steps |
| **Go-to-market fund** | Every sponsorship and local option the location has looked at, with costs. Tick the ones you choose and the page adds them up against the franchise minimum |
| **Spend against plan** | Planned and actual spend by month, split into Meta, Google, Simpli.fi, agency fees and other local, checked against the minimum |
| **Scorecard** | Leads, appointments, cost per appointment and sales by week, next to the goal |
| **Monthly report** | One page to read or print: spend, leads, videos posted, what's next |
| **Shared marketing fund** | The fund's balance, what it paid for and each location's share |
| **Ask the hub** | Ask in plain words. Answers come from the plan, scripts, brand guide and other hub pages, with the source shown |
| **Library** | The Drive folder by category, with the files made for the location (its own logo, sign, wrap and card files) in a section above it |
| **Search**, **Saved files** | Find files by name, product, setting or type. Save files to a list and download them as one zip |
| **Brand** | Logo do's and don'ts, logo downloads, colors with copyable HEX/RGB/CMYK, type, voice |
| **Vehicle wrap** | The one approved wrap, with its sign-off date. Older versions lock |
| **What works** | The best videos and offers from every location |
| **Vendors**, **Order & shop** | Approved vendors with price notes and what to send them, and every store link HQ has added |

### For HQ

| Page | What it's for |
|---|---|
| **Team tasks** | Who on the team has what across every launch, what's overdue or coming up, and what nobody is named on. A copy of the task list to look at; tasks are assigned where they live |
| **Video reviews** | Every location's clips for a month, script by script. Approve them or ask for a reshoot with a note |
| **Editing board** | Approved clips move from Approved to Editing, Ready and Posted. Each video has an owner, a due date and a caption |
| **Emails** | Every email the hub has written, waiting for someone to press Send |
| **Scripts** | Write the month's scripts for every location or only some. Drafts, reorder, duplicate, copy a month forward |
| **Announcements** | News for everyone, for locations that haven't launched, or for one location, with who has read it |
| **Locations** | Each location's status, launch date, territories, town, people, plan, documents and scripts |
| **People** | Everyone who can sign in, their role and when they were last here, plus requests for access. The sign-in log lists every visit by day, and **View as** shows the hub the way one person sees it |
| **Library names and tags** | Rename files, tag product and setting, and set an end date. Check AI's suggestions |
| **Spend tracker** | Every location on one page: what it has committed to and signed, whether it meets its minimum, the local pieces coming up and where their creative stands, the go-to-market tally, and each month's spend. The number beside it in the menu is how many locations need attention |
| **Franchise minimums** | What the franchise agreement says each location has to spend |
| **Links** | The stores, vendors and forms on Order & shop |
| **Database** | Where the hub's records are kept, how many there are, and the button that moves them out of Google Sheets |

Pages are reached from a left sidebar, which folds into a Menu button on a phone. A person without a location (like most of HQ) gets a general home page, and picks a location on the pages that need one.

### Roles

| Role | What they can do |
|---|---|
| **HQ admin** | Everything, for every location |
| **HQ reviewer** | Reviews clips, runs the editing board and answers requests for every location. No budgets, people or settings |
| **Video editor** | Only the editing board: approved clips from every location, and a place to upload finished videos. For an agency or freelancer |
| **Franchise owner** | Everything for their own location, including the budget |
| **Location manager** | Films, uploads, sends requests and keeps partners for one location. Can't see the budget, results or plan documents |
| **Read-only** | Can look at one location, including the budget, but can't change anything |

What each role may do is set in one file, `lib/permissions.ts`.

Previews: images show full size, videos play in the page, PDFs open in a viewer. Google Docs, Sheets and Slides download as PDF. Franchisees never need their own Drive access, because every file streams through the hub.

## Try it locally

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. With no credentials set, the hub runs on sample content that mirrors the real folder layout, so you can click around before anything is connected. A switcher at the top shows the hub as each role. Changes last until the server restarts.

```bash
npm test
```

The tests cover the fund and minimum math, clip checks, scorecard, library filters, Ask the hub's sources, and saving to Google Sheets (against a stand-in for Google in `tests/fake-google.ts`) and to the database (on PGlite, a Postgres that runs inside the tests). To run the database tests on a real server, set `TEST_DATABASE_URL` to an empty database. The tests erase its `hub` schema.

## How content works

### The Drive folder

The hub shows the **[Marketing Hub](https://drive.google.com/drive/folders/1fkT35ANGDzNExE8VSyEvRu1QbE87loDG)** folder. Its subfolders are the library categories, and anything nested inside them shows up as folders within that category:

```
Marketing Hub/
  Logos & Brand/          logo lockups (PNG, SVG, EPS, AI)
    Fonts/
  Photos/                 by product line
    Louvered Pergolas/  Pergolas with Screens/  Motorized Screens/
    Retractable Awnings/  Outdoor Kitchens/  Window Treatments/
  Video/                  same product lines as Photos
  Print/                  print-ready files
    Door Hangers/  Yard Signs/  Business Cards/  Brochures & Catalogs/
    Vehicle Wraps/  Home Shows & Events/
  Social Media/           ready-to-post graphics and captions, by month
  Templates/              editable files franchisees customize
    Print Templates/  Social Media Templates/  Email Templates/  Presentations/
  _Hub Settings           the settings sheet (hidden from the hub)
```

To add something, drop it in the right folder. To add a new category, make a new folder at the top level.

- **Folder descriptions show up in the hub.** In Drive, right-click a folder → *Folder information* → *Description*.
- **Use shortcuts to add existing folders without moving them.** Right-click a folder elsewhere in Drive → *Organize* → *Add shortcut*, and put the shortcut in the hub folder. The service account needs access to the original folder too.
- **Hide drafts.** Any file or folder whose name starts with `_` stays in Drive but doesn't appear in the hub.
- **The Brand page's shared logo downloads** come from the folder with "logo" in its name that holds the most images. Folders named for one location, like "Zingas of Omaha Logo Files", are skipped. Put a location's own logos on its page in the hub instead (HQ → Locations), because everything in this folder is visible to every location.
- **Category cover photos** come from the first JPG in each category, so put your best photo first, alphabetically.
- **Changes appear within 5 minutes** (set by `HUB_CACHE_SECONDS`).

Keep internal material (sales call transcripts, CRM exports, reports) out of this folder. Everything in it is visible to every franchisee.

### What HQ writes in the hub

All of this is under **HQ** in the sidebar. HQ sees a change right away. Locations see it within the cache window (5 minutes).

**Scripts**
- A new script is for every location, or only the ones you tick. Its month decides where it shows up. Next month's scripts show as soon as they're published, marked New.
- **Drafts** are only visible to HQ. Publish them one at a time, or the whole month at once.
- In the script, each line shows as its own paragraph. In the filming notes, each line becomes a bullet.
- You can change a title at any time; clips already uploaded stay with the script. Once a script has clips you can't move it to another month, because clips are filed by month. Duplicate it instead.
- **Blanks.** Type `[town]` or `[neighborhood]` in a script and each location sees its own. HQ sets both on the location's page. Without a neighborhood on file, the script says [your neighborhood]. Anything else in square brackets is left for the person filming.
- **Copy to another month** makes drafts, for the same locations or for one you pick.
- Deleting a script leaves its clips in Google Drive.

**People**
- Pick a role for each person (see [Roles](#roles)). Everyone but HQ and editors belongs to one location and sees only that one.
- Someone who isn't on the list can ask for access from the sign-in page. Their request waits at the top of the People page.
- Anyone at a domain in `HUB_ALLOWED_DOMAINS` can sign in to the general pages without being listed.
- **View as.** On **People**, an HQ admin can press **View as** beside anyone who isn't an HQ admin and see the hub as that person: their location, their pages, their saved files. It's only for looking. Until they press **Switch back** at the top right, nothing can be saved, sent or uploaded, in any tab of that browser. It counts as the admin's visit in the sign-in log, not the other person's.
- **Sign-in log.** One line per person per day: when they signed in, and when they were first and last in the hub. A Google sign-in lasts 30 days, so most days they go straight in. Only HQ admins see it. It needs the database, starts the day this version goes live, and leaves out previews.
- People in `HUB_ADMIN_EMAILS` are always admins and can only be changed in Vercel. You can't remove yourself or take away your own admin access.

**Announcements** go to everyone, to locations that haven't launched yet, or to one location. HQ sees who has marked each one read.

**A location's plan**: numbers are the tiles at the top (up to four), milestones list under "Coming up", and phases make the year-one bar. Each phase runs until the next one starts; the last one only marks where the bar ends.

**Status** is `Pre-launch`, `Open` or `Archived`. Archived locks the location's people out (HQ keeps access). Nothing is deleted.

### Go-to-market fund and franchise minimums

- HQ enters the minimums once, for a single territory, on **Franchise minimums**. Each one covers a stretch of months counted from launch: the launch month is 1 and the month before is 0. A location that launches after the 15th counts from the next month, so a location that opens March 20 is checked March through June. A minimum can be for the whole stretch or for each month, and can be split into paid media and local marketing.
- The page also holds what a second territory, and each one after that, adds to the minimum. The hub works out each location's own number from its launch date and territories, so both need to be set on the location's page.
- If a minimum is also a percent of net revenue, the larger of the two counts. The location or HQ types each month's net revenue on **Spend against plan**, and only months with a figure use the percent. The percent isn't reduced for extra territories.
- On **Go-to-market fund**, a location lists each option with its cost, one time or every month. Only ticked options count. HQ can mark an option as not counting toward the minimum, with a note that says why. An option is something they're looking at, committed to (ticked) or signed (it has the day its agreement was signed, and a link if there is one). **Ask for creative** on an option sends the marketing team a request for the ad, sign or print piece it needs. The request shows on **Questions and requests** and on the option, and HQ can add the link to its Cozee task there.
- **Spend against plan** adds paid media and what was really spent, by month. Meta, Google and Simpli.fi add up to paid media. Agency fees and other local add up to local marketing. People type these in; nothing is pulled from the ad accounts yet.
- **Spend tracker** flags a location when its launch window is short and has begun or begins next month, when one of the last three finished months was under its monthly minimum or hasn't been entered, or when this month is heading under. Within 10% of the minimum shows as close. The rules are in `lib/spend-watch.ts`.
- The numbers on these pages are HQ's working figures. The signed franchise agreement decides what a location owes. This repo has only made-up sample figures, so keep the real ones out of it.

### Where it's stored

The hub's records live in one of two places: the two Google Sheets described below, or a [database](#database). It starts on the sheets and stays there until an HQ admin moves it. The **Database** page says which one is in use.

The hub keeps what HQ writes in a Google Sheet called **_Hub Settings**, inside the Marketing Hub folder. You never need to open it. *File → Version history* undoes a mistake. The hub makes any tab or column it needs. The tabs and their columns are listed in `lib/tabs.ts`.

If you do edit the sheet by hand, keep the tab names and column order. Don't change a script's **Folder** value or a location's name, because they name the folders in Drive.

### Private records

Budgets, spend, scorecards, partners, requests, emails, access requests, file tags and the rest are kept in a second sheet, away from the library folder. The hub makes it the first time it's needed: a sheet called **_Hub Records** in the uploads Shared Drive. Its tabs are listed in `lib/tables.ts`.

The list on the **Team tasks** page is kept apart from those, as one file called **_Team tasks.csv** in the same Shared Drive. An HQ admin loads a new one at the bottom of the page and it replaces the old one (Drive keeps earlier versions). The first row names the columns: `Task`, `Launch`, `Person`, `Team`, `Workstream`, `Status`, `Due`, `Date note`, `Week`, `Link`, `As of`. `Task`, `Person`, `Status` and `Due` are required. `Week` is the number of weeks from the grand opening, shown when there's no due date. Finished tasks and milestones are left out. The page marks a list as old after 7 days.

- It needs `HUB_UPLOADS_FOLDER_ID`. To use a sheet of your own, share it with the service account as Editor and set `HUB_RECORDS_SHEET_ID`.
- The hub won't read or save to it if it's shared with anyone who has the link, or with the whole company. If that happens, the pages that need it say so.
- Franchisees never open the sheet. The hub shows each person only their own location's records.
- A removed record leaves an empty row marked "Removed". That's on purpose, so two people saving at once can't change each other's rows. Don't sort the sheet or delete rows while people are using the hub.

### Database

A Postgres database can take over from both sheets. Files stay in Google Drive.

**Why move:** changes show for everyone within seconds instead of 5 minutes, two people saving at once can't overwrite each other, the same person or location can't be added twice, and the hub stops running into Google's limit on how often a sheet can be read.

**To move:**

1. In Vercel, open the project → **Storage** → create a **Neon** Postgres database in the Washington, D.C. region (iad1), where the hub runs. Connect it to **Production** only. That sets `DATABASE_URL`.
2. Redeploy. The hub is still on the sheets at this point.
3. In the hub, open **HQ → Database**, check the row counts, and press **Move everything to the database**.

Saving pauses while the move runs, usually for less than a minute. The hub copies every row, reads it back, checks it against the sheets, and only then switches. If anything is off, it stays on the sheets and says why.

**After the move:**

- The sheets are left as they were that day. The hub doesn't read them, so changing them does nothing.
- **Don't roll Vercel back to a version from before the database was added** (or deploy an old branch). Those versions only know the sheets, so they'd show old records and save new ones in the wrong place.
- If the database can't be reached, the hub's pages fail until it's back. They don't fall back to the sheets, for the same reason.
- To undo a mistake, use Neon's restore. How far back it goes depends on the Neon plan. Try it on a branch first, because a restore takes every table back to that moment.
- Previews without `DATABASE_URL` keep using the sheets, if they have the Google settings.

**What's in it:** one table for each kind of record, in a schema called `hub`, plus `hub.state`, which says where the records live, and `hub.visits`, the sign-in log. Every field is a text column for now, the same as in the sheets, so cast dates and amounts when you query them. Each table also has `row_id` (which sets the order), `version`, `created_at` and `updated_at`. The hub makes any table or column it needs, and never removes one. Names come from `lib/tabs.ts` and `lib/tables.ts`, so if you rename something there, rename it in the database too.

### Video uploads and reviews

On the Videos page, franchisees see each script for the month next to an upload box. They can pick or drop as many videos and photos as they like per script, up to 10 GB each. Files upload in chunks with a progress bar and pick up where they left off after a dropped connection. They save to Google Drive here:

```
Franchisee Uploads (Shared Drive)/
  Omaha, NE/                      shared with everyone at that location
    2026-11 November/
      Afternoon glare, fixed/     one folder per script, named when it's created
        IMG_4021.MOV
```

- Folders are created automatically. Every morning (see `vercel.json`) the hub makes this month's folders for every location that isn't archived (and next month's once its scripts are posted), and it fills any gaps whenever someone opens the page.
- Each location folder is shared with that location's people (edit access, no email), so it appears under **Shared with me** in their Google Drive. They can add files from the Drive app too, and those show up in the hub. Set `HUB_SHARE_UPLOAD_FOLDERS=0` to turn sharing off.
- Franchisees can remove their own uploads, which moves them to the Drive trash.
- Admins get a location picker to see, or upload for, any location.
- **Talking head or B-roll.** One tap on upload says which it is, and it can be changed later. It's saved on the file in Drive.
- **Checks.** Before a video uploads, the browser looks for sideways video, very quiet sound and a length far from the script's. The owner can fix it or upload anyway. A file the browser can't open is uploaded without the checks.
- **Reviews.** On **Video reviews**, HQ approves each clip or asks for a reshoot with a short note (up to 100 characters). The location sees the note beside the clip, and the hub writes an email to the owner (see [Email](#email)).
- **Editing.** A script's first approved clip puts it on the **Editing board**. Editors download the approved clips and upload the finished video, which goes in a `_Finished videos` folder. When it's marked Ready, it shows on the location's Videos page with its caption.
- **Job photos** go in a `Job photos and B-roll` folder inside the location's folder, by month.

### Location documents

Each location's year-one marketing plan and other documents are private to that location. HQ uploads them on the location's page in the hub, and they're stored here:

```
Franchisee Uploads (Shared Drive)/
  _Location documents/            not shared with franchisees
    Vero Beach, FL/
      Year-one marketing plan.pdf
```

- The **pinned** document is shown as "Your marketing plan" at the top of the location's page. Pinning another one moves the pin.
- **Hide** keeps a file in Drive but off the location's page. Files whose names start with `_` are hidden too.
- Franchisees open documents through the hub, which checks they belong to that location. Google Docs, Sheets and Slides open as PDF.
- You can also drop files straight into the folder in Drive. To keep the documents somewhere else, set `HUB_LOCATION_DOCS_FOLDER_ID` to a folder the service account can edit. Don't put it inside the Marketing Hub folder, or the files would show in everyone's library.
- The uploads go into a **Shared Drive**, not a regular folder, because the hub's service account has no Drive storage of its own and can't own files in someone's My Drive. Files in a Shared Drive belong to Zinga's.

### Library names, tags and end dates

- **Library names and tags** changes what people see in the hub: a file's name, products, setting and end date. The file in Drive keeps its own name.
- A file past its end date leaves the library, search, saved lists and zips on its own. It stays in Drive, and HQ can still see it on the names and tags page.
- **Files made for one location** (its own logo, sign, wrap and card files) are added on that location's page, under HQ → Locations. They show under "Made for" and the location's name on the Library and Brand pages, apart from the shared files. Only that location and HQ see them. HQ picks which location to look at. They live in a `_Location shelf` folder in the uploads Shared Drive.
- **Vehicle wrap** always shows the wrap HQ signed off last. The files from older sign-offs lock, so only HQ can download them.
- Zips are limited to 1 GB.

### Email

The hub writes five kinds of email: new scripts, reshoots, monthly reports, new questions (to the marketing team) and answers (to the location). **Nothing goes out until HQ presses Send** on the Emails page, where each one can be read and changed first. HQ can also let a kind of email send itself, one kind at a time. That's off to start with.

Sending uses SendGrid. Until it's set up, emails only collect on the page.

1. In SendGrid, verify the address or domain the emails come from.
2. Make an API key that has only **Mail Send** access.
3. In Vercel, set `SENDGRID_API_KEY` and `HUB_EMAIL_FROM`, and `HUB_EMAIL_REPLY_TO` if replies should go somewhere else. Set `HUB_URL` to the hub's address so the links in emails are right.

For the question and answer emails to be useful, let those two kinds send themselves once SendGrid is set up. On the Questions and requests page, an HQ admin picks who gets new questions first. Until someone is picked, the email goes to every HQ admin and reviewer. An answer is due by the end of the next business day, and the page flags the ones that are late.

### Questions by email and Cozee

Locations can also ask by emailing the marketing address or writing in a Cozee channel. Each message shows up on **Questions and requests**, and a reply joins the question it's about. The team answers in the hub.

- **Who counts.** Emails from people on the People page who can send requests, plus anyone at a domain in `HUB_LOCATION_DOMAINS`. Everyone else's email is left in the inbox, and so is the team's own. Cozee sends a name and no email, so people are matched by the name on the People page.
- **People the hub doesn't know** still get a question, marked "location not known". Answers in the hub can't reach them.
- **Team replies in a Cozee thread** are saved as the answer. Replies sent from Gmail aren't seen by the hub.
- **Email:** set `HUB_INBOUND_SECRET`. A Zapier workflow watches a mailbox in the marketing group and posts each email to `/api/inbound/email` as JSON (`id`, `thread`, `from`, `fromName`, `subject`, `text`, `files`), with the header `Authorization: Bearer <the secret>`.
- **Cozee:** make an outgoing webhook to `/api/inbound/cozee` for `chat.activity`, limited to the one channel and to messages and thread replies. Then put its signing secret in `HUB_COZEE_SECRET` and redeploy. Until then only Cozee's test gets in.

Report emails for last month are written at the start of each month, for locations that are Open.

### AI

Two pages can use Claude, through the Claude API:

- **Ask the hub** answers from the hub's own pages and the location's pinned plan, and shows its sources. It only gets what the person asking is allowed to see. Without AI, it finds matching passages by keyword instead.
- **Library names and tags** can suggest a name, products and setting for photos and videos, a few at a time. HQ approves each one before anything changes.

To turn them on, make an API key in the [Claude Console](https://platform.claude.com/) and set `ANTHROPIC_API_KEY` and `HUB_AI_MODEL` (a model ID from [the list of models](https://platform.claude.com/docs/en/about-claude/models/overview)) in Vercel. Both are needed. Use is billed to that Console account. Questions, the hub text they're answered from, and the pictures being tagged are sent to the API. If the model declines a question, the API tries another Claude model before giving up.

## Setup

You need a Google Cloud project (free), and somewhere to host the app. These steps use Vercel, which has a free tier and deploys straight from this GitHub repo.

### 1. Google Cloud: service account (reads Drive and the sheet)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project (e.g. "Zinga's Marketing Hub").
2. **APIs & Services → Library**: enable **Google Drive API** and **Google Sheets API**.
3. **IAM & Admin → Service Accounts → Create service account**. Name it `marketing-hub`. No roles are needed.
4. Open the service account → **Keys → Add key → JSON**. Keep the downloaded file safe, because it grants read access to whatever you share with it.
5. Copy the service account's email (ends in `iam.gserviceaccount.com`). In Drive, **share the Marketing Hub folder with that email as Viewer**.
6. **Share the _Hub Settings sheet with that email as Editor.** This is where the hub saves what HQ writes.

### 2. Google Cloud: sign-in

1. **APIs & Services → OAuth consent screen**. If every hub user will have a `@zingashome.com` Google account, choose **Internal**. If franchisees will sign in with their own Gmail or other Google accounts, choose **External**. The hub only asks for name and email, so it doesn't need Google's app verification.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.**
   - Authorized redirect URI: `https://YOUR-DOMAIN/api/auth/callback/google`
   - For local testing, also add `http://localhost:3000/api/auth/callback/google`
3. Copy the client ID and client secret.

A franchisee without a Google account can make one for their existing email at [accounts.google.com/signup](https://accounts.google.com/signup) ("Use my current email address instead").

### 3. Shared Drive for video uploads and location documents

1. In Google Drive: **Shared drives → New**, name it `Franchisee Uploads`.
2. **Manage members**: add the service account email as **Manager**. Manager is needed so the hub can share each location's folder with that location.
3. If franchisees sign in with non-zingashome Google accounts: open the Shared Drive's settings and allow sharing with people outside Zinga's. Your Workspace admin settings must allow it as well.
4. Copy the Shared Drive's ID from its URL: `drive.google.com/drive/folders/THIS_PART`.

### 4. Deploy to Vercel

1. At [vercel.com](https://vercel.com), **Add New → Project**, import `Zingas/Marketing-Hub`. Vercel's GitHub app has to be installed on the Zingas organization first, by one of its owners. The defaults are right for Next.js.
2. Add the environment variables from `.env.example`:

| Variable | Value |
|---|---|
| `HUB_DRIVE_FOLDER_ID` | `1fkT35ANGDzNExE8VSyEvRu1QbE87loDG` (the Marketing Hub folder) |
| `HUB_SETTINGS_SHEET_ID` | `1w3fw_B5LXguyuGTK7LmwnROwxgsE3oSv-dOUkMRI9_4` (_Hub Settings) |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Contents of the JSON key file. Base64 is safest: `base64 -i key.json \| tr -d '\n'` |
| `AUTH_SECRET` | Output of `npx auth secret` or `openssl rand -base64 33` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | From step 2 |
| `HUB_ALLOWED_DOMAINS` | `zingashome.com` |
| `HUB_ADMIN_EMAILS` | `braden@zingashome.com` |
| `HUB_SUPPORT_EMAIL` | Where franchisees send questions |
| `HUB_UPLOADS_FOLDER_ID` | The Shared Drive's ID from step 3 |
| `CRON_SECRET` | Any long random string. Vercel sends it with the daily folder job so nobody else can trigger it |
| `HUB_LOCATION_DOCS_FOLDER_ID` | Optional. Where location documents go, if not `_Location documents` in the Shared Drive |
| `HUB_RECORDS_SHEET_ID` | Optional. A sheet of your own for [private records](#private-records) |
| `DATABASE_URL` | Optional. Set by Vercel when you connect a [database](#database) |
| `SENDGRID_API_KEY`, `HUB_EMAIL_FROM`, `HUB_EMAIL_REPLY_TO` | Optional. For [email](#email) |
| `HUB_INBOUND_SECRET`, `HUB_COZEE_SECRET`, `HUB_LOCATION_DOMAINS` | Optional. For [questions by email and Cozee](#questions-by-email-and-cozee) |
| `ANTHROPIC_API_KEY`, `HUB_AI_MODEL` | Optional. For [AI](#ai) |
| `HUB_URL` | The hub's address, like `https://hub.zingashome.com`, for links in emails |

3. Deploy. To use your own address, like `hub.zingashome.com`, add it under **Settings → Domains**, then update the redirect URI in step 2.

After that, Vercel deploys on its own. A push to the repository's default branch goes live, and a push to any other branch makes a private preview. If the live site ever uses a different branch, change it under **Settings → Environments → Production → Branch Tracking**. To undo a release, open **Deployments** in Vercel and roll back to an earlier one.

If the repository ever moves to another GitHub account, install Vercel's GitHub app there, then disconnect and connect the repository again under **Settings → Git**. That page can show the new name while Vercel is still using the old connection, and then pushes don't deploy.

Once a day, at the time set in `vercel.json`, Vercel calls `/api/cron/social-folders`. It gets the private records sheet (or the database's tables) ready, writes the monthly report emails at the start of the month, and makes the upload folders.

### 5. Before locations use the newer pages

1. On each location's page, set the launch date, number of territories, town and neighborhood.
2. On **Franchise minimums**, enter the figures from the franchise agreement.
3. On **Vehicle wrap**, sign off the current wrap.
4. Give reviewers, editors, managers and read-only people their roles **after** this version is live. An older version doesn't know these roles and treats them as franchisees.

## Project layout

```
app/(hub)/            signed-in pages, one folder each. actions.ts beside a page saves its forms
app/(hub)/admin/      HQ's pages
app/login/            sign-in page, and asking for access
app/api/files/        thumbnails and downloads streamed from Drive
app/api/social/       clip uploads, playback and job photos
app/api/videos/       finished videos
app/api/view-as/      an HQ admin starting or stopping viewing the hub as someone else
app/api/cron/         the daily job
components/           what the pages are built from
lib/permissions.ts    the roles and what each may do
lib/session.ts        who's signed in, and whether they're still allowed
lib/view-as.ts        an HQ admin looking at the hub as someone else; blocks every save while it's on
lib/place.ts          which location a page or a save is for
lib/drive.ts          reads the Drive folder tree into a cached index
lib/library.ts        the library as one person sees it: names, tags, end dates, locks
lib/tabs.ts           what HQ writes, tab by tab; settings.ts reads it
lib/tables.ts         the private records, tab by tab; records.ts reads and saves them
lib/sheet-write.ts    saves to the sheets, or the database once the records have moved
lib/records-home.ts   says which of the two is in use
lib/db.ts             the database connection, and making its tables; db-store.ts reads and saves rows
lib/visits.ts         the sign-in log: who has been in the hub, and when
lib/move.ts           the one-time move from the sheets to the database
lib/fund.ts           the go-to-market fund and franchise minimum math
lib/spend-watch.ts    which locations need attention on their minimums
lib/uploads.ts        upload folders, resumable uploads to Drive, reviews
lib/videos.ts         the editing board and finished videos
lib/outbox.ts         emails waiting to be sent; mailer.ts sends them
lib/ai.ts             calls to the Claude API; ask.ts and suggest.ts use it
lib/demo*.ts          sample content for local previews
tests/                npm test
auth.ts               Google sign-in (Auth.js)
```

Built with Next.js 15, Auth.js, the Google Drive and Sheets APIs, Postgres, SendGrid and the Claude API.

## What's next

- **Localized templates.** Franchisees fill in their phone number and territory, and the hub produces a print-ready PDF.
- **Scorecard numbers that fill themselves in**, from the CRM and call tracking. Today they're typed or pasted.
- **Usage tracking**, to see which files get used and by which locations.

# Zinga's Marketing Hub

One place for franchise owners and their teams to find approved logos, job photos, videos and print files, order print and apparel, and check the brand rules.

Files live in **Google Drive**. The hub reads a single Drive folder and shows it as a searchable, browsable library, so the marketing team keeps working in Drive and the hub updates on its own. Everything else (video scripts, locations, people, announcements and links) is written and edited **in the hub itself**, on the HQ pages.

## What's in it

| Page | What franchisees do there |
|---|---|
| **Overview** (home) | Their own location page: "Hi, Zinga's of Vero Beach." Their year-one marketing plan, launch countdown, plan numbers and milestones, this month's videos, and who has access |
| **Videos** | Read the video scripts HQ wrote for their location, month by month, and upload clips under each script. Next month's scripts show up as soon as they're posted, marked New |
| **Library** | Browse the Drive folder by category, preview files, download them |
| **Search** | Find files by name, product or folder, filtered by type (images, videos, PDFs, design files, documents) |
| **Brand** | Logo do's and don'ts, logo downloads, colors with copyable HEX/RGB/CMYK, type, voice |
| **Order & shop** | Every link HQ has added: print store, merch store, vendors, design requests |

Pages are reached from a left sidebar. Library and Brand expand to show their folders and sections, and Videos expands to show its months. On a phone the sidebar folds into a Menu button.

HQ (admins) also get:

| Page | What it's for |
|---|---|
| **Scripts** | Write the month's video scripts for every location, or only the ones you pick, with a live preview. Save drafts, publish, reorder, duplicate, or copy a whole month forward |
| **Locations** | Every location with its status, launch date, people, documents and scripts. Add a location here |
| **A location's page** | Add or remove the people (emails) who can see it, edit the plan numbers, milestones and phases, upload the year-one plan and other documents, see its scripts, edit the display name and launch date, view the page as they see it, archive it |
| **Video reviews** | Every location's clips for a month, script by script. Play them, approve them or ask for a reshoot with a note. The location sees the review under the clip |
| **People** | Everyone who can sign in. Add or remove HQ admins and franchisees |
| **Announcements** | The news on every location's page |
| **Links** | The stores, vendors and forms on Order & shop |

A person without a location (like most of HQ) gets the general home page instead of a location overview.

Previews: images show full size, videos play in the page, PDFs open in a viewer. Google Docs, Sheets and Slides download as PDF. Franchisees never need their own Drive access, because every file streams through the hub.

## Try it locally

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. With no credentials set, the hub runs on sample content that mirrors the real folder layout, so you can click around before anything is connected.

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
- **The Brand page's logo downloads** come from the first folder with "logo" in its name.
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
- **Copy to another month** makes drafts, for the same locations or for one you pick.
- Deleting a script leaves its clips in Google Drive.

**People**
- **HQ admin** gets every HQ page and every location, plus an *Open in Drive* button on previews. **Franchisee** sees only their own location. Whoever reviews videos needs to be an admin.
- Anyone at a domain in `HUB_ALLOWED_DOMAINS` can sign in to the general pages without being listed.
- People in `HUB_ADMIN_EMAILS` are always admins and can only be changed in Vercel. You can't remove yourself or take away your own admin access.

**A location's plan**: numbers are the tiles at the top (up to four), milestones list under "Coming up", and phases make the year-one bar. Each phase runs until the next one starts; the last one only marks where the bar ends.

**Status** is `Pre-launch`, `Open` or `Archived`. Archived locks the location's people out (HQ keeps access). Nothing is deleted.

### Where it's stored

The hub keeps these records in a Google Sheet called **_Hub Settings**, inside the Marketing Hub folder. You never need to open it. It's there so there's no database to run, and so you have a copy with version history (*File → Version history* undoes a mistake). The hub makes any tab or column it needs. The tabs and their columns are listed in `lib/tabs.ts`.

If you do edit the sheet by hand, keep the tab names and column order. Don't change a script's **Folder** value or a location's name, because they name the folders in Drive.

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
- **Reviews.** On **Video reviews**, HQ approves each clip or asks for a reshoot with a short note (up to 100 characters). The review is saved on the file in Drive and shows under the clip on the location's Videos page, and each script shows To film, Uploaded, Approved or Reshoot requested. Nobody is emailed.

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

1. At [vercel.com](https://vercel.com), **Add New → Project**, import `zingas-lab/marketing-hub`. The defaults are right for Next.js.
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

3. Deploy. To use your own address, like `hub.zingashome.com`, add it under **Settings → Domains**, then update the redirect URI in step 2.

## Project layout

```
app/(hub)/            signed-in pages: home (location overview), videos, library, search, brand, shop
app/(hub)/admin/      HQ pages: scripts, locations, video reviews, people, announcements, links
app/login/            sign-in page
app/api/files/[id]/   thumbnail and download streaming from Drive
lib/drive.ts          reads the Drive folder tree into a cached index; search
lib/tabs.ts           the tabs and columns of the settings sheet
lib/settings.ts       reads the settings sheet
lib/uploads.ts        video upload folders, resumable uploads to Drive, reviews
lib/locations.ts      locations, their people, plan rows and scripts
lib/location-files.ts each location's private documents
lib/sheet-write.ts    saves to the settings sheet
lib/script-admin.ts   the rules for saving scripts (also user-admin, content-admin, location-admin)
lib/demo-sheet.ts     in-memory stand-in for the sheet in demo mode
components/Sidebar.tsx       left navigation
components/LocationOverview.tsx   "Hi, Zinga's of …" page
components/UploadPanel.tsx   multi-file chunked uploader
lib/session.ts        who's signed in, and whether they're still allowed
lib/demo.ts           sample content for local previews
auth.ts               Google sign-in (Auth.js)
```

Built with Next.js 15, Auth.js and the Google Drive and Sheets APIs. There's no database.

## What's next

The hub is built to grow into the rest of the plan:

- **Localized templates.** Franchisees fill in their phone number and territory, and the hub produces a print-ready PDF (Canva brand templates, or the Adobe connector).
- **Campaign kits and a marketing calendar.** A Campaigns page for HQ, each campaign pointing to a Drive folder.
- **Photo submissions.** Techs upload job photos from the field into an `_Inbox` folder for approval.
- **Usage tracking.** Log downloads to a sheet to see which assets get used and by which territories.
- **Territory dashboards.** Leads, calls and reviews per location, from Improveit 360 and Google Business Profile.
- **Zip download** of a whole folder.

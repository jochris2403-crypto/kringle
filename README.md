# Secret Elf — Secret Santa Tasks

A minimal, Christmas-themed web app for groups. Create or join rooms, give each other tasks anonymously, chat, and get notified. Works on phone and desktop.

- **Frontend:** React + Vite (static files, no server of your own).
- **Backend:** [Supabase](https://supabase.com) free tier (Postgres, login, live updates).
- **Hosting:** GitHub Pages (free). Nothing here deploys to Netlify.

## What it does

| Requirement | How |
|---|---|
| Sign in with a unique name | Username + password. The name is checked live: "available" or "taken". Database enforces uniqueness (case-insensitive). |
| Share link | **Share link** in a room copies (or shares) a link like `…/kringle/#join=ABC-1234`. Opening it asks signed-out people to sign in or create an account, then joins the room automatically. Signed-in people join straight away. |
| Rooms | Create a room (gets a code like `ABC-1234`) or join with a code. Once joined, members cannot leave; they can go back to the room list and open other rooms. |
| Tasks, anyone to anyone | Pick a person and write the task yourself. Never random. |
| Task panel + filters | All tasks, For me, By me, Others. |
| "To" is always shown | Every card shows who it is for. |
| "From" is anonymous | Shows "Anonymous", or "You" if you gave it. See below. |
| Chat | Live room chat. |
| Upload task video | The owner enters a Google Drive link once when creating the room. It cannot be edited. Members see only an **Upload task video** button; the link is fetched only when it is clicked and is never in the page. |
| Complete a task | The receiver taps **Mark as complete**; the giver gets a notification. |
| New-task notification | The receiver is notified, without the giver's name. |

### How anonymity is enforced
The giver is **not stored on the task**. It lives in a separate table (`task_givers`) that the database only lets the giver read. Other users, including the receiver and the room owner, cannot query it from the browser. (Whoever owns the Supabase project can still see it in the dashboard.)

## Set up (about 10 minutes, free)

1. Create a free project at <https://supabase.com>.
2. **SQL Editor → New query**, paste all of `supabase/schema.sql`, and press **Run**.
3. **Authentication → Sign In / Providers → Email**: keep Email enabled and turn **Confirm email OFF**. (Usernames are turned into a private placeholder email; no real emails are used or sent.)
4. **Project Settings → API**: copy the *Project URL* and the *anon public* key.

## Run on your computer

```bash
cp .env.example .env     # paste your URL and anon key
npm install
npm run dev              # http://localhost:5173
```

Open a second private window and create a second account to try tasks, notifications and chat between two people.

## Put it on GitHub Pages (free)

1. Push this folder to a GitHub repository (this folder as the repo root, or adjust the workflow path).
2. Repository **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → New repository secret**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Push to `main`. `.github/workflows/deploy.yml` builds and publishes the site.

The anon key is safe to ship in a public site: access is protected by the row-level-security rules in `schema.sql`.

## Install it on a phone (no app store, free)

Open the site link on the phone:
- **iPhone:** in **Safari**, tap Share, then **Add to Home Screen**.
- **Android:** in **Chrome**, tap the menu, then **Install app** (or **Add to Home screen**).

It then opens full-screen with its own icon, like a normal app, and updates automatically.

## Good to know

- **No password reset** (there is no email). A forgotten password means a new account.
- **Free-tier pause:** Supabase pauses free projects after about a week with no activity. Open the dashboard and press *Restore* if that happens.
- **Not tested against a live Supabase project yet.** The app builds cleanly, but run through the steps above once and check: sign up, create room, second user joins, give a task, complete it, chat.
- Rooms cannot be left or deleted in this version.

## Files

```
supabase/schema.sql   Tables, security rules, and the functions the app calls
src/App.jsx           Session, header, notifications, navigation
src/SignIn.jsx        Create account / sign in with live username check
src/Home.jsx          Room list, join and create
src/Room.jsx          Tasks, chat, members, video button
src/Alerts.jsx        Notifications
src/styles.css        Christmas theme, responsive (bottom tab bar on phones)
```

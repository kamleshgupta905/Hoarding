# 🚀 Deploy Steps — Security Fixes Live Karne Ke Liye

> **Apps Script deployment is now automatic after a backend change reaches `main`.**
> The `Deploy Apps Script` workflow validates the code, backs up the current project,
> creates a version and updates the existing web app URL. See
> [automatic deployment setup and recovery](APPS_SCRIPT_AUTO_DEPLOY.md).
> The Apps Script editor steps below are only for manual recovery. For this workflow,
> use `npm run script:setup` for connection; the older `google:connect` flow is not required.

Do kaam karne hain. Dono ke bina fixes active nahi honge.

---

## 1️⃣ Vercel Environment Variables

### Kya karna hai
Vercel dashboard kholo → apna project (`hoarding-hd9a`) → **Settings** → **Environment Variables** → apni nayi Gemini key ko `GEMINI_API_KEY` ke naam se add karo. Extra keys ke liye `GEMINI_API_KEY_1` se `GEMINI_API_KEY_4` tak names use kar sakte ho.

Har ek ke liye **Production, Preview, Development** teeno checkbox tick karna.

**Add karne ke baad ek naya deployment trigger karna padega** — env vars purane build me automatically nahi jaate. Deployments tab → latest deployment ke `...` menu → **Redeploy**.

### Verify kaise karein
Redeploy ke baad site kholo → Admin Dashboard → koi AI feature chalao (PPT import ya daily photo match). Agar chal gaya to keys sahi lagi hain.

### CLI se karna ho to
```bash
npx vercel login
npx vercel link
npx vercel env add GEMINI_API_KEY production
# (value paste karo jab poochhe)
npx vercel --prod
```

> Maine ye khud nahi kar paaya kyunki is sandbox me aapka Vercel account logged-in nahi hai
> (koi `VERCEL_TOKEN` ya `~/.vercel` credentials nahi the). GitHub ka access tha isliye
> code push kar diya, par Vercel ka nahi.

---

## 2️⃣ Google Apps Script Deploy

### File kahan hai
**`google_apps_script/Code.gs`** — bas yahi ek file hai. Yahi single source of truth hai
aur yahi `npm run script:push` deploy karta hai.

> ℹ️ **Pehle ye do jagah thi** (`GOOGLE_APPS_SCRIPT_FINAL.js` repo root me bhi). Dono chupchaap
> alag ho gayi thi — `Code.gs` purana tha jisme security bug abhi bhi tha, aur push script
> *usi* ko prefer karta tha. Root wali duplicate ab **delete** kar di hai aur push script ka
> fallback bhi hata diya, taaki ye dobara na ho.

### Option A — Manual recovery

1. Apna Apps Script project kholo: https://script.google.com → apna project
2. Left sidebar me **`Code.gs`** pe click karo
3. Editor me **saara purana code select karo** (Ctrl+A) aur delete karo
4. Repo se `google_apps_script/Code.gs` ka **pura content copy** karke paste karo
5. **Save** (Ctrl+S)
6. Upar right me **Deploy** → **Manage deployments**
7. Existing deployment ke saamne **pencil (Edit)** icon pe click karo
8. **Version** dropdown → **New version** select karo
9. **Deploy** dabao

> **Important:** "New deployment" mat banana — usse **URL badal jaayega** aur app ka
> `APPS_SCRIPT_URL` toot jaayega. Hamesha existing deployment ko **Edit** karke
> new version deploy karna.

### Option B — CLI se
```bash
npm run script:push
```
Ye safe deploy command Apps Script-only OAuth connection use karti hai. One-time setup:
```bash
npm run script:setup -- "path/to/downloaded-client.json" --github
```
Uske baad backend changes `main` par push/merge karne par GitHub Actions deployment karega.

---

## 3️⃣ Deploy Ke Baad — Zaroori

### Logout / Login karo
Purane session tokens ab **invalid** hain (kyunki backend ab properly validate karta hai).
Dashboard me ho to logout karo, phir dobara login karo.

Agar dashboard atak jaaye to browser console me:
```js
localStorage.clear(); sessionStorage.clear(); location.reload();
```

### Staff link dobara bhejo
Purana staff token (`'staff-token'`) ab kaam nahi karega. Naya lene ke liye:
1. Admin Dashboard me login karo
2. Staff upload link generate karo (jahan pehle karte the)
3. Naya link staff ko WhatsApp pe bhejo — wo ek baar kholenge, device yaad rakh lega

### Admin credentials set hain na?
Agar `ADH_ADMIN_ID` / `ADH_ADMIN_HASH` set nahi hain to login fail hoga
("Admin security is not configured"). Apps Script editor me ek baar chalao:
```js
setAdminCredentials('your-admin-id', 'your-password')
```

---

## ✅ Sab Theek Hai Ya Nahi — Check List

| Test | Expected |
|---|---|
| Bina login `/admin/dashboard` kholo | Login page pe redirect ho |
| Console me `localStorage.isAdminAuthenticated='true'` → reload | **Phir bhi login maange** (pehle ghus jaata tha) |
| Sahi ID/password se login | Dashboard khule |
| `/staff/upload` bina token kholo | "Access Link Required" screen |
| Token wala staff link kholo | Camera khule |
| Public page pe right-click | **Kaam kare** (pehle block tha) |
| Admin page pe right-click | Block rahe |
| AI feature chalao | Kaam kare (env vars set hone ke baad) |

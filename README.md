# Muscle Mania Gym Website + Member Platform

**Muscle Mania edition (v2):** this project is branded for Musclemania Unisex Gym in Machhiwara Sahib. It includes a redesigned public homepage, the logo and promotional poster already present in the uploaded project, actual gym photos discovered on the public listing, English/Punjabi switching for the homepage and main navigation, and a live-preview homepage editor under **Admin → Editor**. The visual editor currently supports the homepage headline, intro and hero image; other sections are managed under **Admin → Content**.

The gym's actual membership prices, opening hours, trainer names and owner profile have not been confirmed, so the site does not invent them. Add verified information from Admin before launch. No QR or attendance system is included. See `public/IMAGE_SOURCES.md` for image provenance and permission notes.

---

# Your Gym Website: Owner's Guide

**You do not need to know anything about computers or coding to use this.**
This guide is written for the gym owner. Read it once, then keep it handy.

---

## Muscle Mania upgrade — current build

This project is being upgraded for Muscle Mania, Machhiwara Sahib. The current development pass adds member fitness tools and admin management while preserving the existing Express/EJS application.

### Added in this build
- Member fitness dashboard with profile details, assigned workout plans, progress measurements, referral codes, purchase history and dashboard notifications.
- Owner/staff admin pages for registered members, workout assignments, progress records and referral tracking.
- Dashboard analytics for registered members and memberships expiring within seven days.
- Scheduled dashboard notifications for birthdays and membership expiry (7, 3, 1 and 0 days before/at expiry).
- Optional date of birth and phone fields on member registration/profile.
- Database migrations add the new fields/tables without deleting existing gym records.
- **No attendance, QR check-in, scanner or check-in/check-out system is included.**

### Remaining planned work
Full Punjabi translation of inner pages and member/admin portals, trainer-specific accounts and permissions, full visual editing for every page section, WhatsApp Business API delivery, offline payment recording, and complete automated renewal/payment workflows remain future implementation work. Birthday and expiry notifications currently appear inside the member dashboard; they are not WhatsApp/SMS messages.

## What you get

A gym website and a private control panel where **the owner** can manage the public site and member operations:

| Customers see | You control (Admin panel) |
|---|---|
| A bold, modern website: Home, About, Programs, Trainers, Membership, Shop, Contact | Your gym name, logo, browser-tab icon, colours |
| Membership plans and products with prices | Every headline, photo, program, trainer and price |
| A form to ask about joining | Every message people send you, with status and notes |
| Safe online payment (cards, UPI, net banking) | Your Razorpay payment account, set up with a few clicks |
| Their own login to see purchases, membership dates, workouts and progress | Orders, members, staff accounts, workout assignments, referrals, refunds |

---

## Start the website (3 steps)

**Windows**
1. **Double-click `START_WEBSITE_double_click_me.bat`.**
2. **Wait.** The first time, it installs what it needs and downloads a few files. This needs internet and takes 1 to 3 minutes. Windows may ask permission, so click **Yes**.
3. **Your web browser opens by itself** and shows your website.

**Mac:** double-click `START_WEBSITE_mac_or_linux.command` instead.

> **Windows says "Windows protected your PC"?** This is normal for any new file. Click **More info**, then **Run anyway**.
>
> **Important:** a black window stays open while the website is running. **Keep it open.** Closing it stops the website. To start it again, double-click the same file.

### The very first time: the welcome screen
You will see a short **"Set up your website"** page. Type your gym name, your name, your email and a password, then click **Create my website**.
Keep the ticked box "Add Muscle Mania starter text" for the prepared Muscle Mania copy. Membership prices, trainer details and unsupported achievement claims are intentionally left blank until the owner supplies verified information.

You are now logged in. To come back later, go to **your website address + /login** (for example `http://localhost:3000/login`) and use the email and password you just chose.

---

## Your first 10 minutes (do these in order)

Click **Admin** at the top of the site, then **Settings** on the left.

1. **Your gym:** type your gym name and tagline. **Upload your logo.** It appears in the menu, and it also becomes the **small icon on the browser tab** (the favicon). To use a different tab icon, upload one in the "Browser tab icon" box. Pick your **main colour**.
2. **Contact and social media:** address, phone, email, opening hours, Instagram/Facebook/YouTube links, WhatsApp number. These show on the Contact page and at the bottom of every page.
3. Click **Save settings** at the bottom of the form.
4. Open **Plans** and set your real memberships and prices.
5. Open **Content** and replace the sample headlines, programs and trainers (see the table below).
6. Open the website in a private window and look at every page.

---

## Changing what your website says (the Content tab)

Open **Admin, then Editor** to click the homepage headline, intro or hero image in the live preview and edit it. For other sections, open **Admin, then Content**. Pick **where it should appear**, fill in the boxes, click **Add**.

| If you pick... | Put in "Heading" | Put in "Text" |
|---|---|---|
| **Home: big headline** | The big words (a new line makes the last line green) | The small sentence under it |
| **Home: hero background photo** | (nothing) | Upload one wide photo of your gym |
| **Programs: program cards** | Program name, e.g. Strength | One short description |
| **Trainers: trainer cards** | The coach's name | Their role, plus **upload their photo** |
| **About: stat cards** | A number, e.g. 12+ | What it means, e.g. Years coaching |
| **About: story text and photos** | A title (optional) | Your story, or upload photos |
| **Other pages: headline and intro** | The big title | The intro sentence |
| **Footer** | (optional) | Small text at the bottom of every page |

You can upload **as many photos as you like** at once. Each one appears in the place you chose. Use the **Order** number to arrange things (1 comes before 2).
To change or delete anything later, open it in the list, then **Save changes** or **Delete**.

---

## Plans and products

- **Plans:** name, price, how long it lasts (1 month, 3 months, 1 year), and what is included (one benefit per line).
  If you change a price later, it only affects **new** buyers. People who already paid keep what they bought.
- **Products:** name, description, price, photos and extra details (one per line, like `Size: Large`). Untick **Visible in shop** to hide a product without deleting it.
- **Renewals:** a member renews by buying the plan again. The new time is added to the end of their current plan.

---

## Taking payments with Razorpay

You only need this to sell online. Everything else works without it.
**You never type payment details into any file.** Everything is done in **Admin, then Settings, then "Take payments (Razorpay)"**.

1. Create a free account at **razorpay.com**. Stay in **Test Mode** at first.
2. In Razorpay open **Account & Settings, then API Keys, then Generate Key**.
3. Copy the **Key ID** (starts with `rzp_test_`) and the **Key Secret** into the two boxes in Settings. Click **Save settings**.
4. **Try a test purchase:** open the site in a private window, create a customer account, choose a plan, and pay with the UPI address `success@razorpay` (Razorpay's test address, no real money). You should see a green "Payment received" message, and the order appears under **Admin, then Orders**.
5. **Going live:** finish Razorpay's business verification (they will ask for your PAN and bank details). Generate **Live** keys (they start with `rzp_live_`) and paste them into Settings. Add your PAN and business name in section 4 of Settings.

Your saved keys and PAN are stored **encrypted** and shown hidden. To keep a saved secret, leave its box empty when you save.
**Refunds:** Admin, then Orders, then **Refund** (owner only).

---

## Removing things

Every list has a **Remove** or **Delete** button, and each one asks "Are you sure?" first.

| To remove... | Go to... |
|---|---|
| A headline, photo, program, trainer or story text | Admin, **Content**, open it, **Delete** |
| A product or a plan | Admin, **Products** or **Plans**, open it, **Delete** |
| An enquiry from a visitor | Admin, **Inquiries**, open it, **Remove inquiry** |
| An order record or a member | Admin, **Orders**, **Remove** (this does not refund money) |
| Your logo or browser-tab icon | Admin, **Settings**, bottom box "Remove saved things" |
| Saved Razorpay keys, PAN, business details | Admin, **Settings**, bottom box "Remove saved things" |
| A staff member | Admin, **Settings**, "Staff accounts", **Remove** |

---

## Staff

Under **Settings, then Staff accounts, then Add a staff member** you can give a receptionist their own login.
Staff can edit content, products, plans and inquiries. They **cannot** open Settings, see payment keys, or refund money. Only the owner can.

---

## Keep your data safe (please read)

Everything you create (customers, orders, photos, settings) lives in **one folder called `data`**, next to the start file.

- **Backup:** once a week, **copy the whole `data` folder** to a USB drive or Google Drive.
- **Moving to a new computer:** copy the whole website folder, including `data`, and double-click the start file there.
- **Never delete the `data` folder.** That would erase your website's information.

---

## Who can see my website?

Started this way, the website runs **on your computer** and is visible **only on that computer**, which is perfect for setting it up and trying it out.
To let the public visit it, it must be put on an internet hosting service. This is a one-time job for a developer: give them `DEVELOPER_NOTES.md`.
Customers can only pay online once the site is on the internet.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| The black window closed and the site stopped | Double-click the start file again |
| "Node.js is needed" | Let the installer finish. If it asks, install from nodejs.org, then double-click the start file again |
| "Something went wrong while downloading" | Check your internet and double-click the start file again |
| Browser says "can't reach this site" | Check the black window is still open. Use the address it shows (usually `http://localhost:3000`) |
| The site looks old or plain after an update | Press **Ctrl + F5** in the browser |
| "Payments are not set up yet" | Add your Razorpay keys in Admin, Settings |
| You forgot your password (online site) | In Render open your service, then **Environment**, change `ADMIN_PASSWORD`, save. The site restarts and the new password works |
| You forgot your password (on your own computer) | Ask your developer |
| Anything else | Take a photo of the black window and send it to your developer |

---

## Words used in this guide

- **Admin panel:** the private control area, only for you and your staff.
- **Razorpay:** the company that safely handles online card/UPI payments. Customers' card details never touch your website.
- **Favicon:** the tiny icon on the browser tab. Your logo is used automatically.
- **PAN / GSTIN:** Indian tax numbers that Razorpay may ask for.
- **Webhook:** an optional automatic message from Razorpay for refunds and failed payments. Only needed once the site is online (see the "Advanced" box in Settings).

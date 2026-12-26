# D'Mayra Layer Cake ordering system

| Page | Who it is for |
|---|---|
| `index.html` | Customers: choose cakes, see the total, send an order |
| `pesanan.html` | Customers: check one order, using its private link |
| `admin.html` | You (in Malay): orders, payments, delivery, baking list, cakes and prices, recipes, cost calculator, settings |
| `dokumen.html` | Invoice or receipt, to print or save as PDF |

The site starts in **demo mode** (yellow bar at the top). Orders made in demo mode stay in that one browser.
**Do not share the link with customers until you finish Part 2 and the yellow bar is gone.**

## Part 1: Put the site on GitHub

1. The files are already in this repository.
2. Free GitHub Pages only works with a **public** repository. Customer details, recipes and costs are never stored here.
3. Go to **Settings > Pages**. Under "Deploy from a branch", choose `main` and `/ (root)`. Save.
4. After a few minutes your link appears there. Add `admin.html` to the end of the link for the admin page.

## Part 2: Connect the database (Supabase)

1. Create a free account at supabase.com and a new project. Choose the Singapore region. Save the database password.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and press **Run**. This creates the database and adds your cakes.
3. Open **Authentication > Users > Add user**. Enter your email and a strong password, and tick auto-confirm. This is your admin login.
4. Back in **SQL Editor**, run this line with your own email:
   ```sql
   insert into public.admins select id from auth.users where email = 'YOUR-EMAIL';
   ```
5. In **Project Settings**, find the **Project URL** and the **publishable key** (or "anon" key).
6. On GitHub, open `js/config.js`, press the pencil, and paste both between the quotes. Commit.
   Never paste the **secret** or **service_role** key. The publishable key is safe to show.
7. Wait a few minutes, reload your site, and check that the yellow bar is gone.
8. Open `admin.html`, sign in, and fill in **Tetapan** (settings), especially your bank details. Then send yourself a test order.

Supabase menu names change sometimes; if one looks different, search for the nearest match.

## Good to know

- Customers' names, phones and addresses, and your recipes and costs, are in Supabase, not on GitHub. Only an admin login can read recipes and costs.
- An order link opens that customer's order, invoice and receipts, so it should only go to that customer.
- Changing a price does not change past orders.
- Stock: an order takes from it, and cancelling the order puts it back. A size with an empty stock box is made to order and never runs out.
- Free Supabase projects can pause after about a week without use. If that happens, press **Restore** in Supabase. Check this before each festive season.
- The free plan has no automatic backups. In Supabase, open **Table Editor** and export `orders`, `payments`, `recipes`, `ingredients` and `costings` after each season.

## For developers

Plain HTML, CSS and JavaScript with no build step. Serve the folder with any web server (opening the files directly will not work).
All rules and totals live in `supabase/schema.sql`. To test them: `cd tests && npm install && npm test`.

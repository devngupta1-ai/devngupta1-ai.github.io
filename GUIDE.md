# NEET Cracker: Step by Step Guide

Button ke naam websites par thode alag ho sakte hain.

## Step 0: Laptop par ZIP kholo
neet-cracker.zip par right click > Extract All. `index.html` seedha double click karne se app NAHI chalega. Pehle GitHub par daalo (Step 1).

## Step 1: GitHub par app live karo (pehle demo mode)
1. github.com par `devngupta1@gmail.com` se free account banao.
2. New repository. Naam: `TUMHARA-USERNAME.github.io`. Public rakho. Create.
   - Agar ye naam pehle se kisi project mein use ho raha hai, to mujhe batao.
3. "uploading an existing file" par click karo. `neet-cracker` folder ke ANDAR ki saari files aur `admin` folder drag karo. Commit changes.
4. Check karo ki `.nojekyll` naam ki file repo mein hai. Nahi hai to Add file > Create new file > naam `.nojekyll` > Commit.
5. Settings > Pages > Source: Deploy from a branch > `main`, `/ (root)` > Save.
6. 2-5 minute baad kholo:
   - App: `https://USERNAME.github.io/`
   - Admin: `https://USERNAME.github.io/admin/`

## Step 2: Firebase project
1. console.firebase.google.com par `devngupta1@gmail.com` se login > Create project > naam `neet-cracker`. Analytics band rakho. Free **Spark** plan hi rakho.
2. Project mein Web app add karo (`</>` icon) > naam do > Register.
3. Jo `firebaseConfig` dikhe, uski 6 values copy karo.
4. GitHub par `firebase-config.js` kholo > pencil icon > har `PASTE_HERE` ki jagah apni value > Commit.
   (Ye config secret nahi hoti. Suraksha Step 4 ke rules se hoti hai.)

## Step 3: Aapka admin login
1. Firebase > Authentication > Get started > Email/Password > Enable > Save.
2. Users tab > Add user > email `devngupta1@gmail.com` aur ek naya strong password (Gmail wala password mat rakhna).
3. Us user ki **User UID** copy karo.
4. Password kisi ko mat do, aur GitHub ki kisi file mein mat likho.

## Step 4: Database aur security rules (sabse zaroori)
1. Firebase > Firestore Database > Create database > location `asia-south1 (Mumbai)` > **Production mode**.
2. Rules tab > sab kuch hata ke `firestore.rules` file ka poora text paste karo.
3. `PASTE_YOUR_ADMIN_UID` ki jagah apni UID likho (quotes ke andar) > **Publish**.

## Step 5: Questions daalo
1. Admin link kholo (refresh karo) > login.
2. Bulk add tab > Subject, Chapter chuno > is format mein paste karo:

```
Q: How many chromosomes does a human gamete have?
A) 46
B) 23
C) 92
D) 22
ANS: B
EXP: Gametes are haploid.
```
Har question ke beech ek khali line. PYQ ho to year bharo.
3. Notes aur Tricks tab: subject, chapter chuno, title aur text likho. `# ` se heading, `- ` se point, `**shabd**` se bold.
4. Tests tab se mock test banao. PYQ ke liye question mein year bharo.
5. Phone par app kholo (ya Profile > Help & Support > Update content). Demo questions ki jagah aapke questions dikhenge.
6. Ek question report karke admin ke Reports tab mein check karo (page refresh karo).

## Step 6: Phone par test
Chrome mein app link kholo > menu (⋮) > Add to Home screen / Install app.

## Step 7: Android app, AdMob aur Play Store (jab web app final ho)
AdMob ABHI JUDA NAHI HAI. App mein sirf khali ad box hai.
AdMob ke liye app ko **Capacitor** se Android app banana hoga. Is step ki code aur poori guide us waqt banegi.

Tab tak ye taiyari karo (sab `devngupta1@gmail.com` se):
1. admob.google.com par account.
2. Play Console account: one-time $25, ID verification.
3. Kam se kam 12 testers dhoondho. Naye personal account par 14 din lagatar closed testing chahiye.
4. Kaafi saare sahi, check kiye hue questions daalo.

Ads judne se pehle privacy policy, Play ka Data safety form aur ads declaration update karne honge. Students 18 se kam umar ke ho sakte hain, to ad settings uske hisaab se rakhni hongi.

Apni asli ad par khud kabhi click mat karna. Testing sirf test ad IDs se.

## Free limits
- Firestore free plan: lagbhag 50,000 reads aur 20,000 writes per day.
- Naya student pehli baar saare questions download karta hai (1 question = 1 read). Jaise 5,000 questions ho to ek din mein lagbhag 10 naye students hi. Baad mein sirf naye/badle questions download hote hain.
- Users badhne se pehle mujhse ye part upgrade karwa lena (questions ko file bana kar dena).

## Dhyan rahe
- GitHub repo public hai, to code sab dekh sakte hain. Admin page bhi khul sakta hai, lekin login aur badlav sirf aapki UID kar sakti hai.
- Report bina login ke aati hai, isliye koi spam bhej sakta hai. Baad mein Firebase App Check laga sakte hain.
- Student ka streak, saved questions sirf usi phone mein rehte hain.

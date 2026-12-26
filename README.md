# Love Carousel + Mobile-First Admin Studio

Built with plain HTML, CSS, JavaScript (ES modules), **Firebase** (`love-carousel-saas-a6a1b`), and **Cloudinary** (`oio2efzd` / `Love Carousel Saas`). Zero build step!

## Key Features
- **Public Site (`public/index.html`)**: Permanent Night Mode, notch safe-area support, phone/tablet/landscape responsive, separate swipe vs tap, thumb-reachable bottom music button on mobile, dynamic slide count (1–30), Fireworks above Proposal Overlay, interactive **`Yes! 💕`** celebration, and secret **7-click footer trigger** to open Admin Studio.
- **Mobile-First Admin Studio (`public/admin.html`)**: Dark purple rounded cards, hot pink pill buttons, **bottom 5-tab navigation** (`Home`, `Photos`, `Song`, `Text`, `Style`), **44px+ touch targets**, **16px inputs** (no iOS zoom), zero side-scroll on 360px phones, Forgot Password + Email/Password + Google Sign-In, Publish confirm sheet + **confetti**, Save **mini heart**, Photo bottom sheet + **Undo** toast, Song pre-upload size warning, Text **accordions** + char count + auto-save, Ready theme presets (**Lavender, Rose, Midnight**), and real-time **Live Preview**.

## Setup Steps
1. Enable **Email/Password** and **Google** in Firebase Console → Authentication → Sign-in method.
2. Deploy Firestore rules (`firestore.rules`) and Hosting:
   ```bash
   firebase deploy --only firestore:rules,hosting --project love-carousel-saas-a6a1b
   ```
3. (Optional) Place your `song.mp3` (recommended 128 kbps ~4.3 MB) in `public/song.mp3` or upload it directly inside **Admin → Song**.

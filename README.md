# Mehfil-e-Mangni — 3D invitation

A 3D engagement invitation website for **Mohammed Owaisuddin & Rumaisa Ali**, sent from the groom's side.
Thursday, 7 January 2027, 9:00 PM, Rhodium 7 Convention Hall, Pillar No. 245, Rajendra Nagar, Hyderabad.

Static site: plain HTML, CSS and ES modules, with no build step. three.js r187 and GSAP 3.15.1 are vendored in `vendor/`.

## Run locally

ES modules need a web server (opening `index.html` from disk will not work):

```
npx serve .
# or
python -m http.server 5173
```

Useful URL parameters while developing:
- `?s=venue` skips the envelope and jumps to a station (`hero`, `invite`, `date`, `countdown`, `venue`, `dua`, `final`)
- `?open=1` opens the envelope automatically
- `?flat` forces the no-WebGL fallback (a plain scrolling page)

## How it works

1. **Envelope gate** (`js/envelope.js`): a full-screen ivory envelope with embossed florals and a wax seal stamped with the Bismillah (﷽ in Markazi Text, gold). The pointer tilts it and moves a raking light over the embossing. Tapping, scrolling or swiping opens it: the seal glows and bursts into gold sparks, the four flaps swing open like doors, and the camera flies into the courtyard.
2. **Courtyard** (`js/world.js`): a procedural Mughal courtyard at golden hour. It has a scalloped-arch colonnade (instanced), a gateway, a reflecting pool (`Reflector` with a ripple shader), lanterns, cypress trees, and a domed pavilion with minarets. Petals and gold dust drift through it.
3. **Journey** (`js/main.js`): scroll, swipe, the arrow keys or the bead thread on the right move the camera along a Catmull-Rom path, snapping to 7 stations.
4. **Cards** (`js/cards.js`): each station is a real HTML `<section>` from `index.html`, placed in 3D with `CSS3DRenderer`. Side cards hang from gold chains inside the arches. Cards fade in when you arrive and fade out before the camera can pass through them.

Stations: Welcome → Invitation (arch-shaped card, with the in-loving-memory line) → The date (scratch to reveal) → Countdown → Venue (map and directions) → Dua → Best compliments (call, save the date, share, start again).

## Music

When the envelope opens, 3:15 to 4:00 of "Bismillah" (Salim-Sulaiman, Kailash Kher, Munawar Masoom, Coke Studio @ MTV Season 3) plays on a loop, streamed from the official Coke Studio India upload through YouTube's player, which is kept out of sight. The gold button at the top right pauses and plays it. The video and times are in `SONG` at the top of `js/music.js`. Phones may not let sound start on their own (iPhones especially); there the guest taps the music button.

## Editing the content

All text is in `index.html`. Event date, time and location for the calendar button and countdown are in `EVENT` at the top of `js/cards.js`. Station positions and camera distances are in `STATIONS` in `js/main.js`.

## Status

Checked in headless Chrome at 390×844 (phone) and 1440×900 (desktop): the sealed envelope, the opening animation, the camera journey through all 8 stations, every card, the scratch cards, the countdown, the map, save the date / start again, and the `?flat` fallback. `assets/og-image.jpg` (1200×630) is made from the Welcome scene.

Not yet checked:
- Performance and touch feel on a real phone (the scene is about 21 draw calls and 200k triangles at phone quality)
- The map on a real high-DPI phone. Headless Chrome screenshots draw every cross-origin iframe at the wrong size at 2× pixel density, so they cannot show it.

Still to do:
- Turn on GitHub Pages (Settings → Pages → deploy from `main`, root). The `og:image` URL assumes `https://mohammadmushraf04-creator.github.io/Engagement_Design/`

# Sora Drift

An anime skateboarding game that runs in the browser: **[play it here](https://somnath-07.github.io/sora-drift/)**

| key | |
| --- | --- |
| ← → | steer |
| ↑ | speed up |
| Space | slide in corners |
| J | jump |
| Esc | pause |
| E or Shift | surge, on the Sky circuit with a full ring |
| hold J | fly, on the Sky circuit with a full ring |

On a phone the buttons are on the screen. If a wheel crosses the white line, you fall.

To run it on your own computer, serve this folder with any web server and open `index.html`. There is nothing to build.

## Ride with friends

Press **Ride with friends** and send the invite link. Up to three people can race together.

The players' browsers talk to each other directly (WebRTC), so there is no game server in between. Directly connected players' browsers can see each other's IP address. The browsers find each other through free public services: the [PeerJS](https://peerjs.com) server, the public MQTT servers of [EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) and [ThingsBoard TBMQ](https://thingsboard.io/docs/mqtt-broker/installation/live-demo/), and the STUN servers of Google and Cloudflare. If a network blocks direct connections, the race goes encrypted through the MQTT servers, with a higher ping.

## Credits

- 3D engine: [three.js](https://threejs.org) r170, MIT licence.
- Skaters: bodies and skins from [MakeHuman](https://static.makehumancommunity.org) and its asset packs, CC0. Heads and hair from the CC0 sample avatars of [VRoid Studio](https://opengameart.org/content/vroid-studio-cc0-models), reworked. Clothes were made for this game.
- Vehicles: models by Mint, [mint.gg](https://mint.gg/free-3d-models), CC0.
- Asphalt and rock pictures: [Poly Haven](https://polyhaven.com), CC0, by eye-candy.xyz, Rob Tuytel and Amal Kumar.
- Sounds: cut from recordings on [freesound.org](https://freesound.org), all CC0, by 13GPanska_Kubinova_Karolina, 1bob, 21100495, AlaskaRobotics, Alcappuccino, alexo400, android_lime, AnthonyRamirez, Artem_Zaitsev, Bird_man, BlackNeon1234, BlondPanda, Brentanamo, Breviceps, Bruno_Garcez, bspiller5, C-V, CamoMano, ChristopherJngs, courtneyeck, discofield, dslrguide, DuranBurrus, el_boss, elonen, F3ather, florianreichelt, Galbenshire, hinzebeat, HoBoTrails, IENBA, ihitokage, jackmichaelking, Jamitch2, Joao_Janz, JPBILLINGSLEYJR, Jummit, Kastenfrosch, keirofinch, Kostrava, kyles, launemax, Lemato, leonelmail, macdaddyno1, magnuswaker, mbezzola, morganpurkis, NIKOKnecht, nolimitkid, Pixanaut, PLukx, qubodup, Robo9418, SamuelGremaud, Sheyvan, squareal, Stereo Surgeon, takeabeat, ThanksForTheInspiration, trexlasso, TRP, usproinfo, visionear, WolfpackBrickfilms, yfjesse. The music and the small chimes are made in the browser.
- Fonts: Dela Gothic One and M PLUS Rounded 1c, from Google Fonts, Open Font License.
